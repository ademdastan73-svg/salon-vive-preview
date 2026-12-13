// Salon Vive — hero: binlerce balyaj saç teli. Fare ile taranır, kaydırıcı ile düz → dalgalı → kıvırcık → kıvır.
import * as THREE from "three";

const cv = document.getElementById("hair");
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
const S = new THREE.Scene();
const C = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
C.position.set(0, 0, 14);

const narrow = () => cv.clientWidth < 760;
const N = narrow() ? 520 : 1100;   // tel sayısı
const SEG = 72;                     // tel başına parça

// ---- geometri: her tel kameraya dönük ince bir şerit ----
const vCount = N * (SEG + 1) * 2;
const aT = new Float32Array(vCount), aSide = new Float32Array(vCount), aSeed = new Float32Array(vCount * 4);
const idx = [];
let v = 0;
for (let s = 0; s < N; s++) {
  // kökler: kafa tepesini andıran yay üzerinde, biraz derinlikli
  const u = Math.random(), w = Math.random();
  const sx = (u - 0.5) * 2;             // -1..1
  const sz = (w - 0.5) * 2;
  const phase = Math.random() * Math.PI * 2;
  const tone = Math.random();
  const base = v;
  for (let i = 0; i <= SEG; i++) {
    for (let k = 0; k < 2; k++) {
      aT[v] = i / SEG; aSide[v] = k ? 1 : -1;
      aSeed[v * 4] = sx; aSeed[v * 4 + 1] = sz; aSeed[v * 4 + 2] = phase; aSeed[v * 4 + 3] = tone;
      v++;
    }
    if (i < SEG) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
}
const G = new THREE.BufferGeometry();
G.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3)); // shader hesaplar
G.setAttribute("aT", new THREE.BufferAttribute(aT, 1));
G.setAttribute("aSide", new THREE.BufferAttribute(aSide, 1));
G.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
G.setIndex(idx);
G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

const U = {
  uTime: { value: 0 },
  uCurl: { value: 0 },        // 0 düz · 1 dalgalı · 2 kıvırcık · 3 kıvır
  uFrizz: { value: 1 },       // 1 kabarık (önce) · 0 tanımlı (Vive sonrası)
  uMouse: { value: new THREE.Vector3(99, 99, 0) },
  uPush: { value: 0 },
  uWidth: { value: 0.016 },
  uSpread: { value: new THREE.Vector2(3.0, 1.0) },
  uLen: { value: 7.2 },
  uTop: { value: 3.7 },
  uLight: { value: new THREE.Vector3(0.5, 0.8, 0.6).normalize() },
};

const vert = /* glsl */`
  uniform float uTime, uCurl, uFrizz, uPush, uWidth, uLen, uTop;
  uniform vec3 uMouse; uniform vec2 uSpread;
  attribute float aT, aSide; attribute vec4 aSeed;
  varying float vT, vTone, vShine, vEdge;
  float h(float n){ return fract(sin(n)*43758.5453); }
  vec3 strand(float t){
    float sx = aSeed.x, sz = aSeed.y, ph = aSeed.z, tone = aSeed.w;
    // kök: üstte geniş bir yay (kafa tacı), uçlar omuzlara doğru açılır
    vec3 p = vec3(sx * uSpread.x * (0.55 + 0.45*t), uTop - t * uLen * (0.88 + 0.12*h(ph*7.1)), sz * uSpread.y);
    p.x += sx * t * t * 0.9 * (uSpread.x / 2.6);                      // uçlar dışa düşer
    // kıvrım: tip arttıkça sıklık ve yarıçap değişir
    float c = uCurl;
    float freq = mix(0.0, 1.6, clamp(c,0.,1.)) + max(c-1.,0.)*1.5 + max(c-2.,0.)*4.4;
    float rad  = mix(0.0, 0.22, clamp(c,0.,1.)) + max(c-1.,0.)*0.13 - max(c-2.,0.)*0.2;
    float onset = smoothstep(0.08, 0.35, t);      // kökler düz, kıvrım aşağıda başlar
    float ang = t * uLen * freq * 1.15 + ph;
    // kümeler: komşu teller aynı bukleyi paylaşır (tanımlı bukle hissi)
    float clump = (1.0 - uFrizz) * 0.93;
    float cid = floor((sx*0.5+0.5)*34.0) + floor((sz*0.5+0.5)*3.0)*37.0;
    float cph = h(cid) * 6.2831;
    float a2 = mix(ang, t * uLen * freq * 1.15 + cph, clump);
    float rr = rad * onset * mix(1.0 + 0.3*h(ph), 0.9 + 0.2*h(ph), clump);
    p.x += cos(a2) * rr;
    p.z += sin(a2) * rr;
    // kabarma (frizz): rastgele, yüksek frekanslı sapma — kıvırcık tiplerde daha belirgin
    float fz = uFrizz * (0.06 + 0.16 * clamp(c,0.,3.)/3.0) * onset;
    p.x += (sin(t*41.0 + ph*13.0 + uTime*0.7) + sin(t*23.0+ph*5.0)) * fz;
    p.z += cos(t*37.0 + ph*9.0) * fz;
    p.x += sx * uFrizz * 0.25 * t * clamp(c,0.,3.)/3.0;  // kabarık hacim
    // hafif esinti
    p.x += sin(uTime*0.6 + ph + t*2.0) * 0.05 * t;
    p.z += cos(uTime*0.5 + ph) * 0.04 * t;
    // fare: telleri tarar (iter)
    vec2 d = p.xy - uMouse.xy; float dl = length(d);
    float f = uPush * smoothstep(1.5, 0.0, dl) * smoothstep(0.03, 0.4, t);
    p.xy += normalize(d + 1e-4) * f * 0.85;
    p.z += f * 0.4;
    return p;
  }
  void main(){
    float t = aT;
    vec3 p = strand(t), q = strand(min(t + 0.01, 1.0)), r0 = strand(max(t - 0.01, 0.0));
    vec3 tg = normalize(q - r0);
    vec3 wp = (modelMatrix * vec4(p,1.)).xyz;
    vec3 view = normalize(cameraPosition - wp);
    vec3 side = normalize(cross(tg, view));
    float wdt = uWidth * (1.0 - 0.75*t*t) * (0.7 + 0.6*fract(aSeed.z*3.1));
    wp += side * aSide * wdt;
    // Kajiya-Kay tarzı parlama bandı
    vec3 H = normalize(view + vec3(0.4,0.9,0.5));
    float th = dot(tg, H);
    vShine = pow(sqrt(max(0.0, 1.0 - th*th)), 60.0);
    vT = t; vTone = aSeed.w; vEdge = aSide;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp,1.);
  }`;

const frag = /* glsl */`
  varying float vT, vTone, vShine, vEdge;
  void main(){
    // balyaj: koyu espresso kök → kestane → karamel → bal uç
    vec3 root = vec3(0.13,0.075,0.055), mid = vec3(0.36,0.19,0.11), car = vec3(0.70,0.45,0.25), honey = vec3(0.93,0.76,0.52);
    float t = vT + (vTone-0.5)*0.18;
    vec3 col = mix(root, mid, smoothstep(0.0, 0.38, t));
    col = mix(col, car, smoothstep(0.35, 0.72, t) * (0.55 + 0.45*vTone));
    col = mix(col, honey, smoothstep(0.7, 1.0, t) * vTone);
    col *= 0.78 + 0.35*vTone;
    col += vShine * mix(vec3(0.55,0.38,0.24), vec3(1.0,0.9,0.75), t) * 0.85;
    float a = (1.0 - abs(vEdge)*0.35) * smoothstep(1.0, 0.92, vT);
    gl_FragColor = vec4(col, a);
  }`;

const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: true, side: THREE.DoubleSide });
const hair = new THREE.Mesh(G, mat);
S.add(hair);

// ---- boyut / yerleşim ----
function size() {
  const w = cv.clientWidth, hh = cv.clientHeight;
  R.setSize(w, hh, false);
  C.aspect = w / hh; C.updateProjectionMatrix();
  if (narrow()) {
    U.uSpread.value.set(1.45, 0.7); U.uLen.value = 6.6; U.uTop.value = 3.9; hair.position.set(0, 0, 0);
  } else {
    U.uSpread.value.set(2.6, 0.9); U.uLen.value = 7.6; U.uTop.value = 4.1; hair.position.set(C.aspect > 1.5 ? 3.15 : 2.2, 0, 0);
  }
}
addEventListener("resize", size); size();

// ---- fare: dünya düzlemine iz düşüm ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
let pushT = 0, lastMove = 0;
function point(cx, cy) {
  const r = cv.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, C);
  if (ray.ray.intersectPlane(plane, hit)) { U.uMouse.value.set(hit.x - hair.position.x, hit.y, 0); pushT = 1; lastMove = performance.now(); }
}
const hero = cv.closest("section") || document.body;
hero.addEventListener("pointermove", (e) => point(e.clientX, e.clientY));
hero.addEventListener("pointerleave", () => (pushT = 0));

// ---- kontrol: saç tipi ve önce/sonra ----
const TYPES = [
  { k: "Straight", c: 0.0 },
  { k: "Wavy", c: 1.0 },
  { k: "Curly", c: 2.0 },
  { k: "Coily", c: 2.85 },
];
let curlT = 2.0, frizzT = 1.0;
window.__hair = {
  setType(i) { curlT = TYPES[i].c; },
  setDefined(on) { frizzT = on ? 0 : 1; },
};
// açılışta: önce kabarık kıvırcık, sonra "Vive dokunuşu" ile tanımlanır
U.uCurl.value = 2.0;
setTimeout(() => { frizzT = 0; window.__onDefined && window.__onDefined(); }, 1400);

// ---- görünürlük: ekranda değilse çizme ----
let vis = true;
new IntersectionObserver((e) => (vis = e[0].isIntersecting), { threshold: 0 }).observe(cv);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  if (!vis) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  U.uTime.value += reduce ? 0 : dt;
  U.uCurl.value += (curlT - U.uCurl.value) * Math.min(1, dt * 3.2);
  U.uFrizz.value += (frizzT - U.uFrizz.value) * Math.min(1, dt * 2.2);
  if (performance.now() - lastMove > 900) pushT = 0;
  U.uPush.value += (pushT - U.uPush.value) * Math.min(1, dt * 6);
  hair.rotation.y = Math.sin(U.uTime.value * 0.25) * 0.12;
  R.render(S, C);
}
loop();
