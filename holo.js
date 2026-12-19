// Warstwa wizualna: żywe tło (WebGL), orbita sezonu (3D na canvasie), pochylane karty, odliczanie liczb, ekran startowy.
// Wszystko zwalnia do zera, gdy okno aplikacji nie jest aktywne – żeby nie zabierać mocy grze.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const awake = () => !calm && !document.hidden && document.hasFocus();
const mouse = { x: 0, y: 0 }; // -1…1 względem środka okna
addEventListener('pointermove', e => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

// ---------- tło: mgławica nad neonową płytą ----------
const SKY = `#version 300 es
precision highp float; uniform vec2 r, m; uniform float t; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
void main(){
  vec2 u = (gl_FragCoord.xy * 2. - r) / r.y; u += m * vec2(-.03, .02);
  vec3 red = vec3(.89, .15, .21), grn = vec3(.14, .82, .56), c = vec3(.022, .028, .038);
  float hz = -.28, d = u.y - hz;
  float f = fbm(u * 1.5 + vec2(t * .02, -t * .012) + fbm(u * 2.4 - t * .015) * 1.1);
  c += red * pow(f, 3.2) * 1.15 * exp(-abs(u.x) * .45) * smoothstep(-.4, .9, d + .35);
  c += grn * pow(fbm(u * 1.2 + vec2(-t * .014, 4.)), 4.) * .75 * smoothstep(.2, 2.2, abs(u.x + .35));
  vec2 sg = floor(gl_FragCoord.xy / 2.); float st = h(sg); c += step(.9985, st) * (.35 + .35 * sin(t * 1.5 + st * 900.)) * smoothstep(.0, .5, d);
  c += red * .30 * exp(-abs(d) * 11.) * exp(-u.x * u.x * .35);                      // linia horyzontu
  if (d < 0.) {                                                                     // płyta w perspektywie
    float z = .22 / -d; vec2 p = vec2(u.x * z * 2.6, z * 2.6 + t * .10), w = fwidth(p), g = abs(fract(p - .5) - .5) / w;
    float line = 1. - min(min(g.x, g.y), 1.), fade = exp(-z * .42);
    c += mix(red, grn, smoothstep(.6, 2., abs(u.x))) * line * fade * .34;
    c += red * exp(-pow(length(vec2(u.x * .9, (d + .42) * 2.2)), 2.) * 2.2) * .13;   // odbicie światła
  }
  c *= 1. - .38 * dot(u * vec2(.42, .6), u * vec2(.42, .6)); c += (h(gl_FragCoord.xy + t) - .5) * .014;
  o = vec4(max(c, 0.) * .78, 1.);
}`;
const sky = (() => {
  const cv = document.createElement('canvas'); cv.id = 'sky'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  const drop = () => { cv.remove(); document.body.classList.add('nosky'); return null; }; // bez WebGL zostaje tło z CSS
  if (!gl) return drop();
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, SKY)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return drop();
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const U = k => gl.getUniformLocation(p, k), r = U('r'), t = U('t'), m = U('m');
  let mx = 0, my = 0;
  const draw = s => {
    const w = Math.round(innerWidth * 0.6), h = Math.round(innerHeight * 0.6);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    mx += (mouse.x - mx) * 0.06; my += (mouse.y - my) * 0.06;
    gl.uniform2f(r, w, h); gl.uniform1f(t, s); gl.uniform2f(m, mx, -my); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener('resize', () => requestAnimationFrame(() => draw(clock)));
  cv.addEventListener('webglcontextlost', drop);
  return draw;
})();

// ---------- orbita sezonu ----------
// Pierścień meczów: słup czerwony = nasze gole, zielony = stracone, obręcz herbu = wynik. Kółko i przeciąganie obracają, klik otwiera raport.
const orbit = { a: 0.9, tilt: 0.30, v: 0, hover: -1, cv: null, items: [], mid: null, seen: true };
const ORB = { W: '36,209,143', D: '212,175,55', L: '255,77,92' };
const pics = new Map();
const pic = src => { if (!src) return null; let i = pics.get(src); if (!i) { i = new Image(); i.onload = () => orbitDraw(); i.src = src; pics.set(src, i); } return i.complete && i.naturalWidth ? i : null; };
const orbSeen = new IntersectionObserver(es => { for (const e of es) if (e.target === orbit.cv) { orbit.seen = e.isIntersecting; orbitDraw(); } });

function orbitMount(cv, items, mid) { // items: [{ id, gf, ga, res, label, sub, logo }]
  orbSeen.disconnect(); Object.assign(orbit, { cv, items, mid, hover: -1, seen: true });
  orbSeen.observe(cv);
  let drag = null;
  const at = e => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, d = 1e9; for (const p of orbit.pos || []) { const q = Math.hypot(p.x - x, p.y - y) - p.s * 26; if (q < 8 && p.z < d) { d = p.z; best = p.i; } } return best; };
  const tip = (i, x, y) => { const it = orbit.items[i]; it ? showTip(`<b>${it.label}</b><div>${it.sub}</div>`, x, y) : hideTip(); };
  cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); orbit.a += dx * 0.006; orbit.v = dx * 0.3; orbit.tilt = Math.max(0.12, Math.min(0.95, orbit.tilt + dy * 0.004)); drag.x = e.clientX; drag.y = e.clientY; if (drag.moved > 4) hideTip(); orbitDraw(); return; }
    const i = at(e); cv.style.cursor = i >= 0 ? 'pointer' : 'grab'; if (i !== orbit.hover) { orbit.hover = i; orbitDraw(); } tip(i, e.clientX, e.clientY); e.stopPropagation();
  };
  cv.onpointerup = e => { const click = drag && drag.moved < 5 ? at(e) : -1; drag = null; if (click >= 0) { hideTip(); matchDialog(orbit.items[click].id); } };
  cv.onpointercancel = () => (drag = null);
  cv.onpointerleave = () => { if (!drag && orbit.hover >= 0) { orbit.hover = -1; hideTip(); orbitDraw(); } };
  cv.onkeydown = e => {
    const n = orbit.items.length, d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); orbit.hover = orbit.hover < 0 ? n - 1 : (orbit.hover + d + n) % n; orbit.v = 0; orbit.a = -angle(orbit.hover); orbitDraw(); const p = orbit.pos.find(q => q.i === orbit.hover), b = cv.getBoundingClientRect(); tip(orbit.hover, b.left + p.x, b.top + p.y); }
    else if (e.key === 'Enter' && orbit.hover >= 0) matchDialog(orbit.items[orbit.hover].id);
  };
  cv.onblur = () => { orbit.hover = -1; hideTip(); orbitDraw(); };
  orbitDraw();
}
const angle = i => (i / Math.max(8, orbit.items.length + 2)) * Math.PI * 2; // przerwa w pierścieniu = początek i koniec sezonu
function orbitDraw() {
  const { cv, items, a, tilt } = orbit;
  if (!cv?.isConnected) return;
  const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(devicePixelRatio || 1, 1.5, 2400 / Math.max(W, 1));
  if (!W || !H) return;
  if (cv.width !== Math.round(W * k)) cv.width = Math.round(W * k);
  if (cv.height !== Math.round(H * k)) cv.height = Math.round(H * k);
  const g = cv.getContext('2d'), R = Math.min(W * 0.36, H * 0.80), D = R * 3.1, cx = W / 2, cy = H * 0.54, ct = Math.cos(tilt), sn = Math.sin(tilt), unit = Math.min(14, H / 42);
  const P = (x, y, z) => { const y2 = y * ct - z * sn, z2 = y * sn + z * ct, s = D / (D + z2); return { x: cx + x * s, y: cy + y2 * s, s, z: z2 }; };
  const on = (i, rad, y = 0) => { const q = angle(i) + a - Math.PI / 2; return P(Math.cos(q) * rad, y, Math.sin(q) * rad); };
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  // płyta: obręcze, podziałka, promienie
  const hoop = (rad, style, lw, from = 0, to = Math.PI * 2) => { g.beginPath(); for (let j = 0; j <= 96; j++) { const q = from + ((to - from) * j) / 96, p = P(Math.cos(q) * rad, 0, Math.sin(q) * rad); j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.strokeStyle = style; g.lineWidth = lw; g.stroke(); };
  hoop(R * 1.14, 'rgba(227,38,54,.10)', 12); hoop(R * 1.14, 'rgba(255,90,104,.75)', 1.4, clock * 0.12, clock * 0.12 + 4.4); hoop(R * 1.06, 'rgba(140,170,200,.22)', 1);
  hoop(R * 0.62, 'rgba(36,209,143,.08)', 9); hoop(R * 0.62, 'rgba(36,209,143,.6)', 1.2, -clock * 0.16, -clock * 0.16 + 3.6); hoop(R * 0.34, 'rgba(255,90,104,.45)', 1);
  for (const big of [0, 1]) { // podziałka: dwie ścieżki zamiast 120 osobnych kresek
    g.beginPath();
    for (let j = 0; j < 120; j++) if (!(j % 10) === !!big) { const q = (j / 120) * Math.PI * 2 + a, r0 = R * (big ? 1.06 : 1.085), p = P(Math.cos(q) * r0, 0, Math.sin(q) * r0), e = P(Math.cos(q) * R * 1.11, 0, Math.sin(q) * R * 1.11); g.moveTo(p.x, p.y); g.lineTo(e.x, e.y); }
    g.strokeStyle = big ? 'rgba(255,255,255,.5)' : 'rgba(140,170,200,.22)'; g.lineWidth = 1; g.stroke();
  }
  const pool = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.9); pool.addColorStop(0, 'rgba(227,38,54,.26)'); pool.addColorStop(1, 'rgba(227,38,54,0)');
  g.save(); g.translate(cx, cy); g.scale(1, Math.max(0.15, sn)); g.translate(-cx, -cy); g.fillStyle = pool; g.fillRect(cx - R, cy - R, R * 2, R * 2); g.restore();
  // wstęga łącząca kolejne mecze
  g.beginPath(); items.forEach((it, i) => { const p = on(i, R, -it.gf * unit); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }); g.strokeStyle = 'rgba(255,90,104,.20)'; g.lineWidth = 1.2; g.stroke();

  const beam = (p0, p1, rgb, w, f) => { // snop światła: szeroka poświata i ostry rdzeń
    const gr = g.createLinearGradient(p0.x, p0.y, p1.x, p1.y); gr.addColorStop(0, `rgba(${rgb},${0.9 * f})`); gr.addColorStop(1, `rgba(${rgb},${0.45 * f})`);
    g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.strokeStyle = `rgba(${rgb},${0.16 * f})`; g.lineWidth = w * 4; g.stroke(); g.strokeStyle = gr; g.lineWidth = w; g.stroke(); g.strokeStyle = `rgba(255,255,255,${0.35 * f})`; g.lineWidth = Math.max(0.6, w * 0.22); g.stroke();
  };
  const core = { x: cx, z: 0 }, list = items.map((it, i) => ({ it, i, base: on(i, R) })), far = (z) => Math.max(0.3, Math.min(1, 0.72 - (z / R) * 0.42));
  orbit.pos = [];
  const all = [...list.map(q => ({ z: q.base.z, f: () => one(q) })), { z: core.z, f: centre }].sort((p, q) => q.z - p.z);
  function one({ it, i, base }) {
    const hot = i === orbit.hover, f = hot ? 1 : far(base.z), s = base.s, top = on(i, R, -it.gf * unit - 4), side = on(i + 0.26, R), sideTop = on(i + 0.26, R, -it.ga * unit - 2), head = on(i, R, -it.gf * unit - 34);
    g.globalCompositeOperation = 'lighter';
    const c = ORB[it.res]; g.beginPath(); g.ellipse(base.x, base.y, 13 * s, 13 * s * Math.max(0.2, sn), 0, 0, 7); g.fillStyle = `rgba(${c},${0.22 * f})`; g.fill(); g.strokeStyle = `rgba(${c},${0.9 * f})`; g.lineWidth = 1.2; g.stroke();
    if (it.ga) beam(side, sideTop, ORB.W, 3.2 * s, f * 0.9);
    beam(base, top, '227,38,54', 6 * s, f);
    beam(base, on(i, R, it.gf * unit * 0.35), '227,38,54', 5 * s, f * 0.13); // odbicie w płycie
    g.globalCompositeOperation = 'source-over';
    const rr = (hot ? 27 : 20) * s * Math.max(0.55, Math.min(1, R / 420)); // na małym ekranie mniejsze herby g.globalAlpha = f;
    g.beginPath(); g.arc(head.x, head.y, rr, 0, 7); g.fillStyle = it.logo ? '#dbe3ea' : '#0b1016'; g.fill(); g.strokeStyle = `rgb(${c})`; g.lineWidth = hot ? 4 : 2.6; g.stroke();
    const im = pic(it.logo);
    if (im) { const q = (rr * 1.34) / Math.max(im.naturalWidth, im.naturalHeight); g.drawImage(im, head.x - (im.naturalWidth * q) / 2, head.y - (im.naturalHeight * q) / 2, im.naturalWidth * q, im.naturalHeight * q); }
    else { g.fillStyle = '#f5f7fa'; g.font = `700 ${Math.round(rr * 0.85)}px Rajdhani, Bahnschrift, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.abbr, head.x, head.y + 1); }
    if (base.z < -R * 0.45 || hot) { g.font = `700 ${Math.round((hot ? 19 : 15) * s)}px Rajdhani, Bahnschrift, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = `rgba(245,247,250,${f})`; g.fillText(`${it.gf}:${it.ga}`, head.x, head.y - rr - 6); }
    g.globalAlpha = 1; orbit.pos.push({ i, x: head.x, y: head.y, s, z: base.z });
  }
  function centre() { // herb klubu w stożku światła
    const im = pic(orbit.mid?.logo), up = H * 0.30 + Math.sin(clock * 1.1) * 5, y = cy - up * ct, size = Math.min(170, H * 0.32), turn = calm ? 1 : 0.9 + 0.1 * Math.cos(clock * 0.7);
    g.globalCompositeOperation = 'lighter';
    const cone = g.createLinearGradient(0, cy, 0, y - size * 0.3); cone.addColorStop(0, 'rgba(255,90,104,.11)'); cone.addColorStop(1, 'rgba(227,38,54,0)'); g.fillStyle = cone;
    for (let j = 1; j <= 7; j++) { const q = j / 7; g.beginPath(); g.moveTo(cx - R * 0.10 * q, cy); g.lineTo(cx - size * 0.8 * q, y - size * 0.3); g.lineTo(cx + size * 0.8 * q, y - size * 0.3); g.lineTo(cx + R * 0.10 * q, cy); g.fill(); } // nakładane stożki = miękkie brzegi
    const halo = g.createRadialGradient(cx, y, 0, cx, y, size); halo.addColorStop(0, 'rgba(227,38,54,.42)'); halo.addColorStop(1, 'rgba(227,38,54,0)'); g.fillStyle = halo; g.fillRect(cx - size, y - size, size * 2, size * 2);
    g.globalCompositeOperation = 'source-over';
    if (im) { const q = size / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * q * turn, h = im.naturalHeight * q; g.drawImage(im, cx - w / 2, y - h / 2, w, h); }
    else { g.fillStyle = '#fff'; g.font = `700 ${Math.round(size * 0.6)}px Rajdhani, Bahnschrift, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(orbit.mid?.abbr || '', cx, y); }
  }
  for (const q of all) q.f();
}

// ---------- wspólny zegar: tło i orbita ok. 30 klatek na sekundę, orbita 60 przy obracaniu ----------
let clock = 0, lastT = 0, skyT = 0;
function beat(now) {
  requestAnimationFrame(beat);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!awake()) return;
  clock += dt;
  const slow = now - skyT > 32;
  if (slow) { skyT = now; sky?.(clock); }
  if (orbit.cv?.isConnected && orbit.seen && !document.querySelector('dialog[open]')) { orbit.v += (0.07 * (orbit.hover >= 0 ? 0 : 1) - orbit.v) * Math.min(1, dt * 2.4); orbit.a += orbit.v * dt; if (slow || Math.abs(orbit.v) > 0.15) orbitDraw(); }
}
sky?.(0); requestAnimationFrame(beat);

// ---------- drobne efekty ----------
// Liczby w [data-cnt] dobijają do wartości; działa też na „2,36”, „66%” i „+3”.
function countUp(root) {
  if (calm || !document.hasFocus()) return;
  for (const el of root.querySelectorAll('[data-cnt]')) {
    const full = el.textContent, q = full.match(/^([^\d]*)(\d+)(?:,(\d+))?(.*)$/);
    if (!q) continue;
    const to = parseFloat(`${q[2]}.${q[3] || 0}`), d = (q[3] || '').length, t0 = performance.now();
    const step = t => { const k = Math.min(1, (t - t0) / 700), v = to * (1 - (1 - k) ** 3); el.textContent = k < 1 ? q[1] + v.toFixed(d).replace('.', ',') + q[4] : full; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}
// Światło pod kursorem na panelach i pochylanie kart zawodników.
addEventListener('pointermove', e => {
  const c = e.target.closest?.('.card, .hcard');
  if (!c) return;
  const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
  c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  if (!calm && c.classList.contains('hcard')) { c.style.setProperty('--rx', ((0.5 - y) * 16).toFixed(1) + 'deg'); c.style.setProperty('--ry', ((x - 0.5) * 20).toFixed(1) + 'deg'); }
}, { passive: true });
addEventListener('pointerout', e => { const c = e.target.closest?.('.hcard'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); } });

// Ekran startowy: raz na otwarcie karty, znika sam albo po kliknięciu.
function boot(logo, lines) {
  if (calm || sessionStorage.getItem('fct-boot')) return;
  sessionStorage.setItem('fct-boot', '1');
  const d = document.createElement('div'); d.id = 'boot';
  d.innerHTML = `<div class="bring"></div>${logo}<ul>${lines.map((l, i) => `<li style="animation-delay:${0.25 + i * 0.22}s">${l}</li>`).join('')}</ul>`;
  const off = () => { d.classList.add('off'); setTimeout(() => d.remove(), 600); };
  d.onclick = off; document.body.append(d); setTimeout(off, 1500);
}
