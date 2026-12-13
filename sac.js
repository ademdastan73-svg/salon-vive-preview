// Salon Vive — balyaj saç teli sahnesi (koyu zemin). Kaydırma ilerlemesi saç tipini sürer.
import * as THREE from "three";

const cv = document.getElementById("hair");
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
R.setClearColor(0x000000, 0);
const S = new THREE.Scene();
const C = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
C.position.set(0, 0, 19);

const isNarrow = () => innerWidth < 760;
const N = isNarrow() ? 700 : 1700;
const SEG = isNarrow() ? 90 : 130;

const vCount = N * (SEG + 1) * 2;
const aT = new Float32Array(vCount), aSide = new Float32Array(vCount), aSeed = new Float32Array(vCount * 4);
const idx = new Uint32Array(N * SEG * 6);
let v = 0, ii = 0;
for (let s = 0; s < N; s++) {
  const sx = (Math.random() - 0.5) * 2, sz = (Math.random() - 0.5) * 2;
  const phase = Math.random() * Math.PI * 2, tone = Math.random();
  const base = v;
  for (let i = 0; i <= SEG; i++) {
    for (let k = 0; k < 2; k++) {
      aT[v] = i / SEG; aSide[v] = k ? 1 : -1;
      aSeed.set([sx, sz, phase, tone], v * 4); v++;
    }
    if (i < SEG) { const a = base + i * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], ii); ii += 6; }
  }
}
const G = new THREE.BufferGeometry();
G.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
G.setAttribute("aT", new THREE.BufferAttribute(aT, 1));
G.setAttribute("aSide", new THREE.BufferAttribute(aSide, 1));
G.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
G.setIndex(new THREE.BufferAttribute(idx, 1));
G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);

const U = {
  uTime: { value: 0 }, uCurl: { value: 2 }, uFrizz: { value: 1 },
  uMouse: { value: new THREE.Vector3(99, 99, 0) }, uPush: { value: 0 },
  uWidth: { value: 0.017 }, uSpread: { value: new THREE.Vector2(3.2, 1.0) },
  uLen: { value: 8.6 }, uTop: { value: 5.2 }, uGlow: { value: 1 },
};

const vert = /* glsl */`
  uniform float uTime, uCurl, uFrizz, uPush, uWidth, uLen, uTop;
  uniform vec3 uMouse; uniform vec2 uSpread;
  attribute float aT, aSide; attribute vec4 aSeed;
  varying float vT, vTone, vShine, vEdge, vRim;
  float h(float n){ return fract(sin(n)*43758.5453); }
  vec3 strand(float t){
    float sx = aSeed.x, sz = aSeed.y, ph = aSeed.z;
    vec3 p = vec3(sx * uSpread.x * (0.5 + 0.5*t), uTop - t * uLen * (0.86 + 0.14*h(ph*7.1)), sz * uSpread.y);
    p.x += sx * t * t * 0.9 * (uSpread.x / 3.2);
    float c = uCurl;
    float freq = mix(0.0, 1.5, clamp(c,0.,1.)) + max(c-1.,0.)*1.5 + max(c-2.,0.)*4.4;
    float rad  = mix(0.0, 0.24, clamp(c,0.,1.)) + max(c-1.,0.)*0.13 - max(c-2.,0.)*0.2;
    float onset = smoothstep(0.06, 0.32, t);
    float clump = (1.0 - uFrizz) * 0.93;
    float cid = floor((sx*0.5+0.5)*38.0) + floor((sz*0.5+0.5)*3.0)*41.0;
    float a2 = mix(t*uLen*freq*1.15 + ph, t*uLen*freq*1.15 + h(cid)*6.2831, clump);
    float rr = rad * onset * mix(1.0 + 0.3*h(ph), 0.9 + 0.2*h(ph), clump);
    p.x += cos(a2) * rr; p.z += sin(a2) * rr;
    float fz = uFrizz * (0.06 + 0.16 * clamp(c,0.,3.)/3.0) * onset;
    p.x += (sin(t*41.0 + ph*13.0 + uTime*0.7) + sin(t*23.0+ph*5.0)) * fz;
    p.z += cos(t*37.0 + ph*9.0) * fz;
    p.x += sx * uFrizz * 0.28 * t * clamp(c,0.,3.)/3.0;
    p.x += sin(uTime*0.6 + ph + t*2.0) * 0.06 * t;
    p.z += cos(uTime*0.5 + ph) * 0.05 * t;
    vec2 d = p.xy - uMouse.xy; float dl = length(d);
    float f = uPush * smoothstep(1.8, 0.0, dl) * smoothstep(0.03, 0.4, t);
    p.xy += normalize(d + 1e-4) * f * 0.95; p.z += f * 0.5;
    return p;
  }
  void main(){
    float t = aT;
    vec3 p = strand(t), q = strand(min(t+0.01,1.0)), r0 = strand(max(t-0.01,0.0));
    vec3 tg = normalize(q - r0);
    vec3 wp = (modelMatrix * vec4(p,1.)).xyz;
    vec3 view = normalize(cameraPosition - wp);
    vec3 side = normalize(cross(tg, view));
    float wdt = uWidth * (1.0 - 0.75*t*t) * (0.7 + 0.6*fract(aSeed.z*3.1));
    wp += side * aSide * wdt;
    vec3 H = normalize(view + vec3(0.5,0.9,0.4));
    float th = dot(tg, H);
    vShine = pow(sqrt(max(0.0, 1.0 - th*th)), 70.0);
    vec3 H2 = normalize(view + vec3(-0.8,0.2,-0.6));
    float th2 = dot(tg, H2);
    vRim = pow(sqrt(max(0.0, 1.0 - th2*th2)), 18.0);
    vT = t; vTone = aSeed.w; vEdge = aSide;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp,1.);
  }`;

const frag = /* glsl */`
  uniform float uGlow;
  varying float vT, vTone, vShine, vEdge, vRim;
  void main(){
    vec3 root = vec3(0.10,0.055,0.04), mid = vec3(0.36,0.18,0.10), car = vec3(0.74,0.47,0.25), honey = vec3(0.97,0.80,0.55);
    float t = vT + (vTone-0.5)*0.18;
    vec3 col = mix(root, mid, smoothstep(0.02, 0.4, t));
    col = mix(col, car, smoothstep(0.35, 0.72, t) * (0.55 + 0.45*vTone));
    col = mix(col, honey, smoothstep(0.7, 1.0, t) * vTone);
    col *= 0.8 + 0.4*vTone;
    col += vShine * mix(vec3(0.6,0.4,0.25), vec3(1.0,0.92,0.78), t) * 1.1 * uGlow;
    col += vRim * vec3(0.95,0.35,0.30) * 0.22 * uGlow * smoothstep(0.15,0.9,t);
    float a = (1.0 - abs(vEdge)*0.35) * smoothstep(1.0, 0.93, vT) * smoothstep(0.0, 0.12, vT);
    gl_FragColor = vec4(col, a);
  }`;

const hair = new THREE.Mesh(G, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, transparent: true, side: THREE.DoubleSide }));
S.add(hair);

function size() {
  const w = cv.clientWidth, hh = cv.clientHeight;
  R.setSize(w, hh, false);
  C.aspect = w / hh; C.updateProjectionMatrix();
  if (isNarrow()) { U.uSpread.value.set(1.6, 0.7); U.uLen.value = 7.6; U.uTop.value = 4.6; }
  else { U.uSpread.value.set(3.0, 1.0); U.uLen.value = 8.4; U.uTop.value = 4.4; }
}
addEventListener("resize", size); size();

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
let pushT = 0, lastMove = 0;
addEventListener("pointermove", (e) => {
  const r = cv.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom) { pushT = 0; return; }
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, C);
  if (ray.ray.intersectPlane(plane, hit)) { U.uMouse.value.set(hit.x - hair.position.x, hit.y, 0); pushT = 1; lastMove = performance.now(); }
}, { passive: true });

let curlT = 2, frizzT = 1, xT = 0;
window.__hair = {
  set(curl, frizz) { curlT = curl; if (frizz !== undefined) frizzT = frizz; },
  setX(x) { xT = x; },
};
setTimeout(() => { frizzT = 0; window.__onDefined && window.__onDefined(); }, 1700);

let vis = true;
new IntersectionObserver((e) => (vis = e[0].isIntersecting)).observe(cv);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = new THREE.Clock();
(function loop() {
  requestAnimationFrame(loop);
  if (!vis) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  U.uTime.value += reduce ? 0 : dt;
  U.uCurl.value += (curlT - U.uCurl.value) * Math.min(1, dt * 3.4);
  U.uFrizz.value += (frizzT - U.uFrizz.value) * Math.min(1, dt * 2.2);
  if (performance.now() - lastMove > 900) pushT = 0;
  U.uPush.value += (pushT - U.uPush.value) * Math.min(1, dt * 6);
  hair.position.x += ((isNarrow() ? 0 : xT) - hair.position.x) * Math.min(1, dt * 3);
  hair.rotation.y = Math.sin(U.uTime.value * 0.25) * 0.14;
  R.render(S, C);
})();
