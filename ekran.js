// Odczyt ekranów statystyk FC 24 (zrzuty z czytnika): liczby, zaznaczony zawodnik, mapki. Bez DOM – dostaje piksele obrazu.
// Wszystkie współrzędne są w układzie 1920x1080. Listy nie są przewijane, więc każdy wiersz jest zawsze w tym samym miejscu.
// Zakładka: [nazwa, wiersze (null = nagłówek/pusty), nazwy do rozpoznania]. Kolejność wierszy = kolejność zapisanych liczb – nie zmieniaj jej.
const GRACZ = {
  pod: ['Podsumowanie', ['Bramki', 'Asysty', 'Strzały', 'Celność strzałów (%)', 'Podania', 'Dokładność podań (%)', 'Dryblingi', 'Skuteczność dryblingów (%)', 'Odbiory', 'Udane odbiory (%)', 'Spalone', 'Popełnione faule', 'Wywalczone piłki', 'Straty piłki', 'Minuty na boisku względem śr. zespołu', 'Pokonana odl. wzgl. śr. zespołu (km)', 'Dł. sprintów względem śr. zespołu (km)']],
  pos: ['Posiadanie', [null, 'Posiadanie piłki', 'Dryblingi', 'Udane dryblingi', 'Skuteczność dryblingów (%)', 'Dystans dryblingów (km)', 'Próby odbioru piłki przez przeciwnika', 'Rzuty rożne', 'Faule rywali', 'Uzyskane karne', 'Asysty przez przepuszczenie', 'Zwykły drybling (%)', 'Drybling z osłanianiem piłki (%)', 'Drybling w bok (%)', 'Zwinny drybling (%)']],
  str: ['Strzały', [null, 'Zdobyte bramki (bez karnych)', 'Oczekiwane bramki (bez karnych)', 'Strzały', 'Strzały celne', 'Strzały niecelne', 'Zablokowane strzały', 'Celność strzałów (%)', 'Bramki z rzutów wolnych', 'Bramki z rzutów karnych', 'Bramki z turnieju rzutów karnych', 'Asysty ze strzałów']],
  pdn: ['Podania', [null, 'Asysty', 'Oczekiwane asysty', 'Asysty 2. stopnia', 'Kluczowe podania', 'Zawodnicy ominięci podaniem', 'Podania', 'Celne', 'Przechwycone', 'Dokładność podań (%)', 'Podania na pozycję spaloną', 'Próby dośrodkowań', 'Udane dośrodkowania', 'Zablokowane dośrodkowania', 'Skuteczność dośrodkowań (%)', 'Wszystkie podania pod presją', 'Udane podania pod presją']],
  obr: ['Obrona', [null, 'Odbiory tradycyjne', 'Udane odbiory tradycyjne', 'Udane odbiory tradycyjne (%)', 'Wślizgi', 'Udane wślizgi', 'Udane wślizgi (%)', 'Przechwyty', 'Bloki', 'Wybicia', 'Spalone podania', 'Pojedynki ofensywne', 'Wygrane pojedynki ofensywne', 'Wygrane pojedynki ofensywne (%)', 'Pojedynki defensywne', 'Wygrane pojedynki defensywne', 'Wygrane pojedynki defensywne (%)']],
  br: ['Gra na bramce', [null, 'Strzały rywala', 'Strzały celne', 'Obrony', 'Stracone bramki', 'Obronione strzały (%)', 'Obrony piąstkowaniem', 'Obrony szarżą', 'Obronione karne', 'Bramki stracone z karnych', 'Obronione karne w konkursie rz. k.', 'Bramki stracone w konkursie rz. k.']],
};
const DRUZYNA = {
  pod: ['Podsumowanie', ['Posiadanie piłki', 'Czas odzyskania piłki (sek.)', 'Strzały', 'Oczekiwane bramki', 'Podania', 'Odbiory', 'Udane odbiory', 'Przechwyty', 'Obrony', 'Popełnione faule', 'Spalone', 'Rzuty rożne', 'Rzuty wolne', 'Rzuty karne', 'Żółte kartki'], 271, 49.05],
  str: ['Strzały', [null, 'Oddane strzały', 'Celne', 'Niecelne', 'Zablokowane', null, 'Normalne', 'Finezyjne', 'Główki', 'Mocne', 'Z woleja', 'Podcinki', 'Ze stałych fragmentów', null, 'W szesnastce', 'Spoza szesnastki', null, 'Krótki słupek', 'Długi słupek'], 261, 38],
  pdn: ['Podania', [null, 'Wszystkie', 'Celne', 'Przechwycone', 'Spalone', 'Inne', null, 'Po ziemi', 'Wrzutki', 'Prostopadłe', 'Prostopadłe górą', 'Dośrodkowania', 'Ze stałych fragmentów', null, 'Kluczowe', 'Z pierwszej piłki', 'Rozegranie z klepki', 'Wzdłuż linii bocznej', 'Na dobieg'], 261, 38],
  obr: ['Obrona', [null, 'Odbiory tradycyjne', 'Udane odbiory tradycyjne', 'Wślizgi', 'Udane wślizgi', 'Przechwyty', 'Bloki', 'Obrony', 'Wybicia', 'Wygrane pojedynki ofensywne', 'Wygrane pojedynki defensywne', 'Wygrane pojedynki powietrzne', 'Przegrane pojedynki', null, 'Popełnione faule', 'Sprokurowane karne', 'Żółte kartki', 'Czerwone kartki'], 262.5, 40],
};
const GRACZ_Y = 306.5, GRACZ_DY = 39.07, LISTA_Y = 379, LISTA_DY = 49;

// ---------- tekst z OCR ----------
const parseLines = t => t.split('\n').filter(Boolean).map(l => { const [x, y, w, h, ...s] = l.split(','); return { x: +x, y: +y, w: +w, h: +h, s: s.join(',') }; });
const plain = s => s.toLowerCase().replace(/ł/g, 'l').replace(/ø/g, 'o').normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim();
function alike(a, b) { // 0–1, wspólne pary liter względem dłuższego napisu
  const g = s => { const p = ` ${plain(s)} `, o = []; for (let i = 0; i < p.length - 1; i++) o.push(p.slice(i, i + 2)); return o; };
  const x = g(a), y = g(b), rest = [...y]; let n = 0;
  for (const q of x) { const i = rest.indexOf(q); if (i >= 0) { n++; rest.splice(i, 1); } }
  return n / Math.max(x.length, y.length);
}

// ---------- piksele: img = { data (RGBA), w, h } o rozmiarze 1920x1080 ----------
// Wycinek jako „pokrycie” 0–1: ile koloru napisu jest w pikselu. Na zaznaczonym (białym) wierszu napis jest ciemny.
function cover(img, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0, v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * img.w + x + x0) * 4; v[y * w + x] = Math.max(img.data[i], img.data[i + 1], img.data[i + 2]); }
  const bg = Float32Array.from(v).sort()[v.length >> 1], inv = bg > 200;
  let peak = 0;
  for (let i = 0; i < v.length; i++) { v[i] = Math.max(0, inv ? bg - v[i] : v[i] - bg); peak = Math.max(peak, v[i]); }
  if (peak < 60) return null;
  for (let i = 0; i < v.length; i++) v[i] = Math.min(1, v[i] / (peak * 0.95));
  return { v, w, h };
}
// Osobne znaki od lewej: spójne plamy napisu, każda sprowadzona do siatki 8x12.
function glyphs(c) {
  const { v, w, h } = c, seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < v.length; s++) {
    if (seen[s] || v[s] < 0.5) continue;
    const st = [s], px = []; seen[s] = 1;
    while (st.length) { const p = st.pop(), x = p % w, y = (p / w) | 0; px.push(p); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, q = Y * w + X; if (X >= 0 && X < w && Y >= 0 && Y < h && !seen[q] && v[q] >= 0.5) { seen[q] = 1; st.push(q); } } }
    if (px.length < 5) continue;
    const xs = px.map(p => p % w), ys = px.map(p => (p / w) | 0), a = Math.min(...xs), b = Math.max(...xs) + 1, t = Math.min(...ys), d = Math.max(...ys) + 1;
    out.push({ x: a, y: t, w: b - a, h: d - t, edge: t === 0 || d === h, grid: shape(c, a, t, b, d) });
  }
  return out.sort((p, q) => p.x - q.x);
}
function shape({ v, w }, a, t, b, d) {
  const g = new Float32Array(96);
  for (let j = 0; j < 12; j++) for (let i = 0; i < 8; i++) {
    let s = 0;
    for (let k = 0; k < 4; k++) for (let l = 0; l < 4; l++) s += v[Math.min(d - 1, (t + ((j + (k + 0.5) / 4) / 12) * (d - t)) | 0) * w + Math.min(b - 1, (a + ((i + (l + 0.5) / 4) / 8) * (b - a)) | 0)];
    g[j * 8 + i] = s / 16;
  }
  return g;
}
// Wzorce cyfr z ekranów gry: cyfra → [proporcja szer./wys., 96 pól 0–9].
const DIGITS = {
  0: [0.827, '037997302798897259722795883003888820018997100179971001798710017988300388697227962798897203799830'],
  1: [0.395, '001258864557998768999987234589870002898700028987000289870002898700028987000289870002898700028887'],
  2: [0.715, '137998413898898369622797562003990000059800002894000289610028961002796100389721116998777768988888'],
  3: [0.756, '147887303897798269512795241005960012378300278961002779830001269613000398784115975986688415899851'],
  4: [0.81, '000058400003895000189950016969500496395027813950784139519977798699999999222249620000395000003850'],
  5: [0.734, '278888712898887138622210385121003965763149888983155116970000039813100298794116974886688314788841'],
  6: [0.772, '026887512797788448722575784111108834653088588872897337968940038878300288586225972787688413788851'],
  7: [0.693, '888888877888889822222796000049720001784000039710001793000039810001695000028920000498100015860000'],
  8: [0.721, '137887412897798359711696596105963874378416988971388668846951149879400298696225983787788413677741'],
  9: [0.793, '047887303897797259622785794003976940049859733798168985880245438801110387585127843886787214899730'],
};
const isComma = g => g.h <= 8 && g.w <= 6;
function digit(g) {
  let best = [1e9], second = 1e9;
  for (const [d, [ratio, s]] of Object.entries(DIGITS)) {
    let e = 25 * (g.w / g.h - ratio) ** 2;
    for (let i = 0; i < 96; i++) e += (g.grid[i] - s.charCodeAt(i) / 9 + 48 / 9) ** 2;
    if (e < best[0]) { second = best[0]; best = [e, d]; } else if (e < second) second = e;
  }
  return best[0] < 14 && second > best[0] * 1.35 ? best[1] : null;
}
// Liczba z pola o środku w wierszu y; null = pola nie da się pewnie odczytać.
// side: przy liczbie bywa ikona piłki z liczbą goli, więc liczy się tylko grupa znaków od zewnętrznej strony ('l' lewa kolumna, 'r' prawa).
function readNumber(img, x0, x1, y, side) {
  const c = cover(img, x0, Math.round(y - 15), x1, Math.round(y + 15));
  if (!c) return null;
  let gs = glyphs(c);
  if (side && gs.length) {
    const g = [[gs[0]]];
    for (let i = 1; i < gs.length; i++) { const p = gs[i - 1]; if (gs[i].x - p.x - p.w > 8) g.push([]); g.at(-1).push(gs[i]); }
    gs = side === 'l' ? g[0] : g.at(-1);
  }
  let s = '';
  for (const g of gs) { const d = isComma(g) ? '.' : g.edge || g.h < 11 ? null : digit(g); if (d == null) return null; s += d; }
  return /^\d{1,3}(\.\d)?$/.test(s) ? +s : null;
}

// ---------- mapki ----------
const WHITE = [255, 255, 255], GOAL = [43, 140, 50];
// Kolor plam i kropek zależy od trybu gry, więc bierzemy go z ekranu: najczęstsza żywa barwa na boisku (tło jest przyciemnione). null = nic nie narysowano.
function accent(img, [x0, y0, x1, y1]) {
  const at = (x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  const live = c => Math.max(...c) >= 170 && Math.max(...c) - Math.min(...c) >= 110;
  const bins = Array.from({ length: 24 }, () => []);
  for (let y = y0 + 4; y < y1 - 4; y += 2) for (let x = x0 + 4; x < x1 - 4; x += 2) {
    const c = at(x, y);
    if (!live(c) || ![[3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => live(at(x + a, y + b)))) continue; // cienkie linie strzałów odpadają
    const [r, g, b] = c, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b), h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    bins[Math.floor(h * 4) % 24].push([d, c]);
  }
  const near = i => [...bins[(i + 23) % 24], ...bins[i], ...bins[(i + 1) % 24]], best = bins.map((_, i) => near(i)).sort((a, b) => b.length - a.length)[0];
  if (best.length < 20) return null;
  const top = best.sort((a, b) => b[0] - a[0]).slice(0, Math.ceil(best.length / 4));
  return [0, 1, 2].map(k => top.reduce((s, [, c]) => s + c[k], 0) / top.length);
}
const PITCH = { gracz: [741, 299, 1197, 907], bramka: [741, 601, 1197, 906], a: [193, 481, 497, 888], b: [1415, 481, 1719, 888], halfA: [133, 532, 565, 820], halfB: [1353, 532, 1785, 820] };
const HEAT_W = 20, HEAT_H = 27;
// Plama: siatka 20x27 z wartościami 0–9 (pusta mapka = '').
function heat(img, box) {
  const color = accent(img, box);
  if (!color) return '';
  const [x0, y0, x1, y1] = box, avg = (color[0] + color[1] + color[2]) / 3, k = color.map(c => c - avg); // ile tej barwy jest w pikselu, bez względu na jasność
  const diff = (r, g, b) => r * k[0] + g * k[1] + b * k[2], full = diff(...color), v = [], marker = [];
  for (let j = 0; j < HEAT_H; j++) for (let i = 0; i < HEAT_W; i++) {
    const a = Math.round(x0 + (i * (x1 - x0)) / HEAT_W), b = Math.round(x0 + ((i + 1) * (x1 - x0)) / HEAT_W), c = Math.round(y0 + (j * (y1 - y0)) / HEAT_H), d = Math.round(y0 + ((j + 1) * (y1 - y0)) / HEAT_H);
    let t = 0, n = 0, white = 0;
    for (let y = c; y < d; y += 2) for (let x = a; x < b; x += 2) { const p = (y * img.w + x) * 4, r = img.data[p], g = img.data[p + 1], l = img.data[p + 2]; t += diff(r, g, l); n++; if (r > 200 && g > 200 && l > 200) white++; }
    v.push(Math.max(0, Math.min(9, ((t / n / full - 0.22) / 0.78) * 9))); marker.push(white > 0.25 * n);
  }
  // Pod znacznikiem zawodnika plamy nie widać – bierzemy średnią z odsłoniętych pól dookoła.
  const around = (i, r) => { const o = [], x = i % HEAT_W, y = (i / HEAT_W) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (x + dx >= 0 && x + dx < HEAT_W && y + dy >= 0 && y + dy < HEAT_H) o.push(i + dy * HEAT_W + dx); return o; };
  const hidden = v.map((_, i) => around(i, 1).some(q => marker[q]));
  const s = v.map((c, i) => { const o = hidden[i] ? around(i, 2).filter(q => !hidden[q]) : []; return Math.round(o.length ? Math.max(c, o.reduce((t, q) => t + v[q], 0) / o.length) : c); }).join('');
  return /[1-9]/.test(s) ? s : '';
}
// Punkty (strzały, podania, odbiory): środki kółek jako [x, y] w promilach boiska. half = na ekranie jest tylko połowa boiska.
// Kółka często na siebie nachodzą, więc po kolei zdejmujemy to, które tłumaczy najwięcej jeszcze nieprzypisanych pikseli.
const DISC = []; for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 76) DISC.push([x, y]);
function dots(img, [x0, y0, x1, y1], colors, half) {
  const w = x1 - x0, h = y1 - y0, m = new Uint8Array(w * h), out = [];
  let cand = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = ((y + y0) * img.w + x + x0) * 4;
    if (colors.some(c => Math.abs(img.data[p] - c[0]) + Math.abs(img.data[p + 1] - c[1]) + Math.abs(img.data[p + 2] - c[2]) < (c === GOAL ? 45 : 110))) m[y * w + x] = 1;
  }
  const count = (x, y) => { let n = 0; for (const [dx, dy] of DISC) if (m[(y + dy) * w + x + dx] === 1) n++; return n; };
  for (let y = 9; y < h - 9; y++) for (let x = 9; x < w - 9; x++) if (m[y * w + x] && m[y * w + x - 5] + m[y * w + x + 5] + m[(y - 5) * w + x] + m[(y + 5) * w + x] >= 3 && count(x, y) >= 0.8 * DISC.length) cand.push([x, y]);
  while (cand.length && out.length < 150) {
    let best = null, top = 0.13 * DISC.length;
    for (const c of cand) { const n = count(...c); if (n > top) { top = n; best = c; } }
    if (!best) break;
    for (const [dx, dy] of DISC) m[(best[1] + dy) * w + best[0] + dx] = 2; // już wytłumaczone
    for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) { const q = (best[1] + y) * w + best[0] + x; if (x * x + y * y <= 92 && q >= 0 && q < m.length && m[q]) m[q] = 2; } // rozmyty brzeg
    cand = cand.filter(([x, y]) => (x - best[0]) ** 2 + (y - best[1]) ** 2 > 20);
    out.push(best);
  }
  return out.map(([x, y]) => [Math.round(((x + 0.5) / w) * 1000), Math.round(((y + 0.5) / h) * (half ? 500 : 1000))]);
}

// ---------- twarze, herby, wydarzenia ----------
const FACE = [155, 184, 264, 313], LOGO = [[778, 34, 872, 120], [1050, 34, 1144, 120]];
// Maska wycinka (0–255): idziemy od brzegów do środka, dopóki kolor zmienia się łagodnie jak tło; ostra zmiana = początek postaci.
function matte(img, [x0, y0, x1, y1], limit) {
  const w = x1 - x0, h = y1 - y0, at = (x, y) => { const i = ((y + y0) * img.w + x + x0) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  const walk = (n, get) => { let c = get(0), k = 1; for (; k < n; k++) { const p = get(k); if (Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) > limit) break; c = c.map((v, j) => (v + p[j]) / 2); } return k; };
  const L = [], R = [], T = [], med = (a, i) => { const s = a.slice(Math.max(0, i - 3), i + 4).sort((p, q) => p - q); return s[s.length >> 1]; };
  for (let y = 0; y < h; y++) { L.push(walk(w, k => at(k, y))); R.push(walk(w, k => at(w - 1 - k, y))); }
  for (let x = 0; x < w; x++) T.push(walk(h, k => at(x, k)));
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const l = med(L, y), r = w - 1 - med(R, y); for (let x = l; x <= r; x++) if (y >= med(T, x)) m[y * w + x] = 255; }
  return Uint8Array.from(m, (v, i) => { const x = i % w, y = (i / w) | 0; let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) { s += m[(y + dy) * w + x + dx]; n++; } return s / n; }); // miękki brzeg
}
// Zakładka „Wydarzenia”: { m, dod, s: 0 gospodarz / 1 gość, t: 'g' gol | 's' zmiana | 'y' | 'r' kartki, n, off }.
function readEvents(L, img) {
  const names = L.filter(l => l.y > 330 && l.y < 960 && /[a-zà-ž]{2}/i.test(l.s) && ((l.x >= 480 && l.x + l.w <= 870) || (l.x >= 1040 && l.x < 1400))), out = [];
  for (const a of names) {
    const s = a.x > 960 ? 1 : 0, yc = a.y + a.h / 2, same = names.filter(b => b !== a && (b.x > 960 ? 1 : 0) === s);
    if (same.some(b => a.y - b.y > 38 && a.y - b.y < 78)) continue; // druga linia zmiany: schodzący
    const off = same.find(b => b.y - a.y > 38 && b.y - a.y < 78), txt = L.find(l => l.x > 900 && l.x + l.w < 1030 && Math.abs(l.y + l.h / 2 - yc) < 20 && /^\d/.test(l.s))?.s.match(/^(\d{1,3})(?:\s*\+\s*(\d))?/);
    let m = txt ? +txt[1] : null;
    if (m == null) { const c = cover(img, 932, Math.round(yc - 14), 990, Math.round(yc + 14)), d = c ? glyphs(c).filter(g => g.h >= 11).map(digit) : []; if (d.length && d.length <= 3 && d.every(x => x != null)) m = +d.join(''); }
    if (m == null || m > 130) continue;
    let y = 0, r = 0, z = 0;
    for (let j = Math.round(yc - 16); j < yc + 16; j++) for (let i = s ? 1005 : 855; i < (s ? 1065 : 915); i++) { const p = (j * img.w + i) * 4, [R, G, B] = [img.data[p], img.data[p + 1], img.data[p + 2]]; if (R > 190 && G > 150 && B < 90) y++; else if (R > 180 && G < 70 && B < 90) r++; else if (G > 110 && G - R > 55 && G - B > 40) z++; }
    out.push({ m, dod: txt?.[2] ? +txt[2] : 0, s, t: off || z > 25 ? 's' : y > 60 ? 'y' : r > 60 ? 'r' : 'g', n: a.s, off: off?.s || '' });
  }
  return out;
}

// ---------- cały ekran ----------
// Która zakładka: porównujemy napisy z OCR z listą wierszy w oczekiwanych miejscach. Przewinięta lista nie pasuje do żadnej.
function whichTab(lines, tabs, x0, x1, pos) {
  let best = null;
  for (const [k, [, rows, y0, dy]] of Object.entries(tabs)) {
    let n = 0, ok = 0;
    rows.forEach((r, i) => {
      if (!r) return;
      n++;
      const y = pos(i, y0, dy);
      if (lines.some(l => l.x >= x0 && l.x < x1 && Math.abs(l.y + l.h / 2 - y) < 14 && alike(l.s, r) > 0.6)) ok++;
    });
    if (!best || ok / n > best.f) best = { k, f: ok / n };
  }
  return best.f >= 0.6 ? best.k : null;
}
// Zwraca { kto:'gracz', druzyna, zakl, imie, lista, liczby, zespol?, mapki } albo { kto:'druzyna', nazwy, zegar, zakl, a, b, mapki }; zakl = null: ekran bez danych dla nas.
function readScreen(e, img) {
  const L = parseLines(e.linie);
  if (e.kto === 'gracz') {
    const pos = i => GRACZ_Y + i * GRACZ_DY, zakl = whichTab(L, GRACZ, 1270, 1700, pos);
    const druzyna = L.filter(l => l.y > 60 && l.y < 115 && l.x > 1200).map(l => l.s).sort((a, b) => b.length - a.length)[0] || '';
    const lista = [];
    let sel = null;
    for (let i = 0; i < 12; i++) {
      const y = LISTA_Y + i * LISTA_DY, nm = L.find(l => l.x > 165 && l.x < 230 && Math.abs(l.y + l.h / 2 - y) < 14), p = (Math.round(y - 16) * img.w + 160) * 4;
      const on = img.data[p] > 200 && img.data[p + 1] > 200 && img.data[p + 2] > 200;
      if (nm) { const r = { n: nm.s, r: readNumber(img, 414, 474, y), g: readNumber(img, 505, 545, y), a: readNumber(img, 586, 625, y) }; lista.push(r); if (on) sel = r; }
    }
    const ovr = L.find(l => l.x > 80 && l.x < 110 && l.y > 200 && l.y < 230 && /^\d{2}$/.test(l.s)), out = { kto: 'gracz', druzyna, zakl, imie: sel?.n || '', ovr: ovr ? +ovr.s : null, lista };
    if (!zakl) return out;
    const rows = GRACZ[zakl][1], col = (a, b) => rows.flatMap((r, i) => (r ? [readNumber(img, a, b, pos(i))] : []));
    out.liczby = zakl === 'pod' ? col(1708, 1760) : col(1762, 1812);
    if (zakl === 'pod') out.zespol = col(1762, 1812);
    out.mapka = zakl === 'pod' || zakl === 'pos' ? heat(img, PITCH.gracz) : dots(img, zakl === 'br' ? PITCH.bramka : PITCH.gracz, [WHITE], zakl === 'br');
    return out;
  }
  const top = L.filter(l => l.y > 50 && l.y < 100), a = top.filter(l => l.x + l.w < 800).map(l => l.s).join(' '), b = top.filter(l => l.x > 1120).map(l => l.s).join(' ');
  const zakl = whichTab(L, DRUZYNA, 780, 1140, (i, y0, dy) => y0 + i * dy), out = { kto: 'druzyna', nazwy: [a, b], zegar: L.find(l => l.y > 105 && l.y < 140 && /^\d+:\d\d$/.test(l.s))?.s || '', zakl };
  if (zakl) {
    const [, rows, y0, dy] = DRUZYNA[zakl], col = (x0, x1, side) => rows.flatMap((r, i) => (r ? [readNumber(img, x0, x1, y0 + i * dy, side)] : [])), spots = (box, half) => dots(img, box, [accent(img, box), half && GOAL].filter(Boolean), half);
    out.a = col(664, 709, 'l'); out.b = col(1200, 1256, 'r');
    if (zakl === 'str') out.mapki = [spots(PITCH.halfA, true), spots(PITCH.halfB, true)];
    if (zakl === 'obr') out.mapki = [spots(PITCH.a), spots(PITCH.b)];
  } else if (L.some(l => l.y > 415 && l.y < 450 && alike(l.s, 'Posiadanie piłki ogółem') > 0.6)) { out.zakl = 'pos'; out.a = []; out.b = []; out.mapki = [heat(img, PITCH.a), heat(img, PITCH.b)]; }
  else { const ev = readEvents(L, img); if (ev.length) { out.zakl = 'wyd'; out.a = []; out.b = []; out.ev = ev; } }
  return out;
}

// ---------- składanie ekranów w mecz ----------
// Jak alike(), ale względem krótszej nazwy: „WREXHAM” = „Wrexham AFC”.
function within(a, b) {
  const g = s => new Set(plain(s).split(/\s+/).flatMap(w => Array.from({ length: Math.max(0, w.length - 1) }, (_, i) => w.slice(i, i + 2)))), x = g(a), y = g(b), n = Math.min(x.size, y.size);
  return n ? [...x].filter(q => y.has(q)).length / n : 0;
}
const samePlayer = (a, b) => alike(a, b) >= 0.75 && plain(a)[0] === plain(b)[0];
// Czy dwie listy ocen są z tego samego meczu: odsetek zgodnych ocen i goli u tych samych zawodników (null = za mało wspólnych).
function sameRatings(a, b) {
  let n = 0, ok = 0;
  for (const r of b) { const x = r.r != null && a.find(q => q.r != null && samePlayer(q.n, r.n)); if (x) { n++; if (Math.abs(x.r - r.r) < 0.051 && (x.g ?? 0) === (r.g ?? 0)) ok++; } }
  return n >= 4 ? ok / n : null;
}
// Suma kontrolna: liczby, które w grze muszą się zgadzać. Zwraca opis niezgodności albo ''.
function checkNumbers(zakl, v, kto) {
  if (v.some(x => x == null)) return 'nieodczytana liczba';
  if (zakl === 'str') { const [all, ...p] = kto === 'gracz' ? v.slice(2, 6) : v.slice(0, 4); if (p.reduce((s, x) => s + x, 0) !== all) return 'strzały się nie sumują'; }
  if (kto === 'druzyna' && zakl === 'pdn' && v[1] + v[2] + v[3] + v[4] !== v[0]) return 'podania się nie sumują';
  return '';
}
// scr = wyniki readScreen() z id i t (czas). Zwraca mecze: { ids, zle, nazwy, zegar, venue, opp, own, team, maps, players, lista }.
function collect(scr, club) {
  const out = [];
  let cur = null;
  const start = old => { cur = { ids: [], scr: [], nazwy: null, zegar: '', listy: {} }; if (old) { cur.ids.push(...old.ids); out.splice(out.indexOf(old), 1); } out.push(cur); };
  for (const s of [...scr].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) {
    const teams = cur?.nazwy && s.nazwy?.[0] ? alike(cur.nazwy[0], s.nazwy[0]) >= 0.6 && alike(cur.nazwy[1], s.nazwy[1]) >= 0.6 : null, key = plain(s.druzyna || '');
    const rated = s.lista && cur ? sameRatings(cur.listy[key] || [], s.lista) : null, pause = cur && s.t - cur.t > 4 * 60000;
    // Po dłuższej przerwie ekran należy do tego samego meczu tylko, gdy zgadzają się drużyny i zegar albo oceny zawodników.
    if (!cur || teams === false) start();
    else if (teams && s.zegar && cur.zegar && s.zegar !== cur.zegar) start(parseInt(cur.zegar) < 90 ? cur : null); // po przerwie meczu stare odczyty wypadają
    else if (pause && !(teams && s.zegar === cur.zegar) && !(rated >= 0.8)) start();
    cur.t = s.t; cur.ids.push(s.id); cur.scr.push(s);
    if (s.lista) { const l = (cur.listy[key] ??= []); for (const r of s.lista) if (r.r != null && !l.some(x => samePlayer(x.n, r.n))) l.push(r); }
    if (s.nazwy?.[0] && s.nazwy[1]) cur.nazwy ??= s.nazwy;
    if (s.zegar) cur.zegar = s.zegar;
  }
  return out.map(g => {
    const score = (g.nazwy || []).map(n => within(n, club)), solo = !g.nazwy && g.scr.some(s => within(s.druzyna || '', club) >= 0.6); // same ekrany zawodników, np. dorobione później
    const own = g.nazwy && Math.max(...score) >= 0.6 ? (score[0] >= score[1] ? 0 : 1) : solo ? 0 : null;
    const m = { ids: g.ids, zle: [], nazwy: g.nazwy, zegar: g.zegar, own, solo, venue: own === 1 ? 'A' : 'H', opp: own == null || solo ? '' : g.nazwy[1 - own], team: {}, maps: {}, ev: [], players: [], lista: [] };
    const bad = (s, why) => { if (why) m.zle.push({ id: s.id, why: `${s.imie || 'drużyna'}, ${(s.kto === 'gracz' ? GRACZ : DRUZYNA)[s.zakl]?.[0] || s.zakl}: ${why}` }); return !!why; };
    for (const s of g.scr) {
      if (s.kto === 'druzyna') {
        if (s.logos && own != null) m.logos ??= own ? [s.logos[1], s.logos[0]] : s.logos;
        if (!s.zakl || own == null) continue;
        const ord = x => (own ? [x[1], x[0]] : x);
        if (s.mapki) m.maps[s.zakl] = ord(s.mapki);
        for (const e of s.ev || []) if (!m.ev.some(x => x.m === e.m && x.t === e.t && alike(x.n, e.n) >= 0.75)) m.ev.push({ ...e, me: e.s === own });
        if (s.a.length && !bad(s, checkNumbers(s.zakl, s.a, 'druzyna') || checkNumbers(s.zakl, s.b, 'druzyna'))) m.team[s.zakl] = ord([s.a, s.b]);
        continue;
      }
      if (own == null || solo ? within(s.druzyna, club) < 0.6 : within(s.druzyna, g.nazwy[own]) <= within(s.druzyna, g.nazwy[1 - own])) continue; // zawodnik rywala
      for (const r of s.lista) if (r.r != null) { const i = m.lista.findIndex(x => samePlayer(x.n, r.n)); if (i < 0) m.lista.push(r); else m.lista[i] = r; }
      if (!s.zakl || !s.imie) continue;
      let p = m.players.find(x => samePlayer(x.n, s.imie));
      if (!p) m.players.push((p = { n: s.imie, t: {}, m: {} }));
      if (s.ovr) p.ovr = s.ovr;
      if (s.face) p.face ??= s.face;
      if (bad(s, checkNumbers(s.zakl, s.liczby, 'gracz'))) continue;
      p.t[s.zakl] = s.liczby;
      if (s.mapka?.length) p.m[s.zakl] = s.mapka; else delete p.m[s.zakl];
    }
    m.ev.sort((a, b) => a.m - b.m || a.dod - b.dod);
    // Ten sam błąd poprawiony przez późniejszy ekran nie jest już problemem.
    m.zle = m.zle.filter(z => { const s = g.scr.find(x => x.id === z.id); return s.kto === 'druzyna' ? !m.team[s.zakl] : !m.players.find(x => samePlayer(x.n, s.imie))?.t[s.zakl]; });
    return m;
  });
}
// Sprząta w meczu z czytnika: plamy bez wyraźnego środka to samo tło menu, a „gole” rywala ponad wynik to zmiany, przy których nie odczytało się nazwisko schodzącego.
function tidyScr(m) {
  if (!m.scr) return m;
  const ok = v => (typeof v === 'string' ? /[3-9]/.test(v) : v?.length > 0);
  for (const p of Object.values(m.ps)) for (const k of Object.keys(p.scr?.m || {})) if (!ok(p.scr.m[k])) delete p.scr.m[k];
  for (const k of Object.keys(m.scr.m || {})) if (!m.scr.m[k].some(ok)) delete m.scr.m[k];
  const ev = m.scr.ev || [];
  let extra = ev.filter(e => e.t === 'g' && !e.me).length - m.ga;
  for (const e of ev) if (extra > 0 && e.t === 'g' && !e.me && ev.some(x => x.t === 's' && !x.me && x.m === e.m)) { e.t = 's'; extra--; }
  return m;
}
// Nazwiska z ekranu → zawodnicy aplikacji. cand = [{ id, name, r, g }] z meczu (ocena i gole z zapisu gry rozstrzygają wątpliwości).
function matchNames(list, cand) {
  const last = s => plain(s).split(/\s+/).pop() || '', pairs = [];
  for (const x of list) for (const c of cand) {
    const nm = Math.max(alike(x.n, c.name), 0.95 * alike(last(x.n), last(c.name))) - (/^\S\.? /.test(x.n) && plain(x.n)[0] !== plain(c.name)[0] ? 0.35 : 0);
    const s = nm + (x.r != null && c.r != null ? (Math.abs(x.r - c.r) < 0.051 ? 0.6 : -0.3) : 0) + (x.g != null && x.g === c.g ? 0.1 : 0);
    if (s >= 0.75 && nm >= 0.25) pairs.push([s, x.n, c.id]);
  }
  const map = new Map(), used = new Set();
  for (const [, n, id] of pairs.sort((a, b) => b[0] - a[0])) if (!map.has(n) && !used.has(id)) { map.set(n, id); used.add(id); }
  return map;
}

if (typeof module !== 'undefined') module.exports = { GRACZ, DRUZYNA, alike, within, samePlayer, readNumber, heat, dots, readScreen, checkNumbers, sameRatings, readEvents, matte, FACE, LOGO, collect, tidyScr, accent, matchNames, HEAT_W, HEAT_H };
