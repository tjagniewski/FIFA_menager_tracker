// FC Career Tracker – interfejs: zakładki, formularz meczu, statystyki i wykresy.
// Dane trzymane są w localStorage tej przeglądarki; kopię zapasową robisz w zakładce Kadra.
const KEY = 'fct-data-v1', DRAFT_KEY = 'fct-draft-v1';
const C = { s1: '#e32636', s2: '#24d18f', s3: '#d4af37', good: '#24d18f', crit: '#e32636', draw: '#d4af37', muted: '#8c99a6', ink: '#dfe7ee', surface: '#10151b' }; // s1 = my, s2 = rywal lub porównanie
const RES = { W: ['Z', 'zwycięstwo', C.good], D: ['R', 'remis', C.draw], L: ['P', 'porażka', C.crit] };
const GCOL = { BR: C.muted, OBR: C.s2, POM: C.s3, NAP: C.s1 };
const GNAME = { BR: 'Bramkarze', OBR: 'Obrońcy', POM: 'Pomocnicy', NAP: 'Napastnicy' };
const COMPS = {
  all: ['Wszystkie rozgrywki', () => true],
  official: ['Oficjalne (bez towarzyskich)', m => m.type !== 'friendly'],
  ...Object.fromEntries(Object.entries(TYPES).map(([k, l]) => [k, [l, m => m.type === k]])),
};

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fx = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));
const pct = v => (v == null || !Number.isFinite(v) ? '—' : Math.round(v * 100) + '%');
const sgn = (v, d = 1) => { const r = +v.toFixed(d) || 0; return (r > 0 ? '+' : '') + fx(r, d); }; // bez „-0,0”
const int = v => Math.max(0, Math.round(num(v) || 0));
const r1 = v => Math.round(v * 10) / 10;
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const nM = n => `${n} ${plural(n, 'mecz', 'mecze', 'meczów')}`;
const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
const range = (vals, lo, hi) => { const v = vals.filter(x => x != null); return [Math.min(lo, Math.floor(Math.min(...v, lo))), Math.max(hi, Math.ceil(Math.max(...v, hi)))]; };
const surname = n => n.trim().split(/\s+/).pop();
const byPos = (a, b) => (POS_IDX[a.pos] ?? 99) - (POS_IDX[b.pos] ?? 99) || a.role - b.role || a.name.localeCompare(b.name, 'pl');
const P = id => db.players.find(p => p.id === id) || { id, name: id ? '(usunięty)' : '—', pos: '?', role: 3 };
const mLabel = m => `${m.opp} (${m.venue === 'A' ? 'W' : 'D'}) ${m.gf}:${m.ga}`;
const order = (x, y) => y.start - x.start || (x.start ? (POS_IDX[P(x.id).pos] ?? 99) - (POS_IDX[P(y.id).pos] ?? 99) : x.on - y.on);

// ---------- zapis ----------
function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try { const d = JSON.parse(raw); d.matches.forEach(tidyScr); return d; } catch {
      localStorage.setItem(KEY + '-uszkodzone-' + Date.now(), raw);
      alert('Zapisane dane są uszkodzone – odłożyłem ich kopię w pamięci przeglądarki i zaczynam od zera.');
    }
  }
  return { club: 'Mój klub', players: [], matches: [], backup: { at: 0, n: 0 } };
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) {
    alert('Nie udało się zapisać danych (' + e.message + '). Zrób eksport kopii w zakładce Kadra!');
    return false;
  }
}
const newDraft = () => ({ id: null, season: db.matches.at(-1)?.season || '', type: 'league', opp: '', venue: 'H', gf: 0, ga: 0, et: false,
  poss: '', xg: '', xga: '', sh: '', sha: '', starters: [], subs: [], ps: {} });
function loadDraft() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || newDraft(); } catch { return newDraft(); } }
const saveDraft = () => localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
const dropDraft = () => { draft = newDraft(); localStorage.removeItem(DRAFT_KEY); };
const dirty = () => draft.opp.trim() || draft.starters.length;

function importRoster(silent) {
  if (typeof PLAYERS === 'undefined') return silent || alert('Nie udało się wczytać players.js – sprawdź przecinki i cudzysłowy (błąd pokaże konsola przeglądarki).');
  const have = new Set(db.players.map(p => p.name.toLowerCase())), bad = [];
  let n = 0;
  for (const row of PLAYERS) {
    const [name, pos, age, role] = Array.isArray(row) ? row : [];
    const nm = String(name || '').trim(), ps = String(pos || '').toUpperCase();
    if (!nm || !GROUP[ps] || !(role >= 1 && role <= 5)) { bad.push(nm || '?'); continue; }
    if (have.has(nm.toLowerCase())) continue;
    db.players.push({ id: uid(), name: nm, pos: ps, age: int(age) || null, role: +role, active: true, added: Date.now() });
    have.add(nm.toLowerCase()); n++;
  }
  if (n) persist();
  if (bad.length) alert('Pominięto w players.js (zła pozycja lub rola): ' + bad.join(', '));
  if (!silent) flash(n ? `Dodano ${n} zawodników z players.js.` : 'Brak nowych zawodników w players.js.');
}

// ---------- renderowanie ----------
const VIEWS = { duel: viewDuel, dash: viewDash, add: viewForm, hist: viewHist, players: viewPlayers, squad: viewSquad };
function go(t) { tab = t; render(); scrollTo(0, 0); const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); countUp(v); }
function render() {
  $('#club').textContent = db.club; $('#crest').innerHTML = crest();
  $('#clubSub').textContent = db.matches.length ? `Sezon ${db.matches.at(-1).season} · ${nM(db.matches.length)} w bazie · ${db.players.filter(p => p.active).length} zawodników w kadrze` : 'Tryb kariery EA FC';
  statusBar();
  document.querySelectorAll('nav [data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'); });
  $('nav [data-tab="add"] span').textContent = draft.id ? 'Edycja meczu' : 'Dodaj mecz';
  $('#filters').innerHTML = filterBar();
  $('#backup').innerHTML = backupNag();
  $('#view').innerHTML = VIEWS[tab]();
  if (tab === 'dash') mountOrbit();
}
// Pasek nad zakładką: tytuł, skrót danych i filtry.
const HEADS = { dash: ['Centrum dowodzenia', 'pulpit sezonu'], hist: ['Archiwum spotkań', 'historia meczów'], players: ['Squad matrix', 'statystyki zawodników'], duel: ['Pojedynek', 'kto jest lepszy'], squad: ['Kadra', 'zawodnicy i dane klubu'], add: ['Centrum meczowe', 'nowy mecz'] };
function filterBar() {
  const seasons = [...new Set(db.matches.map(m => m.season))], [a, b] = HEADS[tab];
  if (!seasons.includes(F.season)) F.season = 'all';
  const title = `<h2>${a} ${SEP} ${tab === 'add' && draft.id ? 'edycja meczu' : b}</h2>`;
  if (!['dash', 'hist', 'players', 'duel'].includes(tab)) return `<div>${title}</div>`;
  const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`, ms = filtered(), t = team(ms), here = db.matches.filter(m => F.season === 'all' || m.season === F.season);
  const comps = Object.entries(COMPS).filter(([k]) => ['all', 'official', F.comp].includes(k) || here.some(m => m.type === k));
  return `<div>${title}<p>${ms.length ? `Mecze: <b>${t.n}</b> · Bilans: <b>${t.W}-${t.D}-${t.L}</b> · Bramki: <b>${t.gf}:${t.ga}</b> · Punkty: <b>${t.pts}</b>` : 'Brak meczów w tym zakresie'}</p></div>
    <div class="ctl">${comps.map(([k, [l]]) => `<button class="fchip${k === F.comp ? ' on' : ''}" data-act="comp" data-k="${k}" aria-pressed="${k === F.comp}">${k === 'all' ? 'Wszystkie' : k === 'official' ? 'Oficjalne' : esc(l)}</button>`).join('')}<select data-filter="season" aria-label="Sezon">${opt('all', 'Wszystkie sezony', F.season)}${seasons.map(s => opt(s, 'Sezon ' + s, F.season)).join('')}</select></div>`;
}
// Prawa strona nagłówka: tylko prawdziwy stan aplikacji.
function statusBar() {
  const n = db.matches.length - (db.backup?.n || 0), on = typeof cz !== 'undefined' && cz;
  $('#status').innerHTML = `<span class="stat${on ? ' on' : ''}" data-t="${on ? 'Czytnik statystyk jest połączony' : 'Uruchom czytnik.cmd, żeby zczytywać statystyki z gry'}">Czytnik: <b>${on ? 'online' : 'offline'}</b></span><span class="stat${n > 0 ? ' wait' : ' on'}" data-t="${n > 0 ? 'Zrób eksport w zakładce Kadra' : 'Wszystkie mecze są w kopii'}">Kopia: <b>${n > 0 ? `${n} ${plural(n, 'nowy mecz', 'nowe mecze', 'nowych meczów')}` : 'aktualna'}</b></span>`;
}
const filtered = () => db.matches.filter(m => (F.season === 'all' || m.season === F.season) && COMPS[F.comp][1](m));
function backupNag() {
  const n = db.matches.length - (db.backup?.n || 0);
  return n >= 5 ? `<div class="nag">💾 Masz ${nM(n)} bez kopii zapasowej – gdy wyczyścisz dane przeglądarki, przepadną. <button data-act="export">Eksportuj kopię</button></div>` : '';
}

// ---------- drobne elementy ----------
const empty = (msg, t, label) => `<section class="card empty"><p>${msg}</p>${t ? `<button class="primary" data-act="tab" data-tab="${t}">${label}</button>` : ''}</section>`;
const resPill = m => `<span class="pill ${res(m)}" data-t="${esc(`${TYPES[m.type]}: ${mLabel(m)} – ${RES[res(m)][1]}`)}">${RES[res(m)][0]}</span>`;
const rBadge = r => (r == null ? '<span class="muted">—</span>' : `<span class="rb ${r >= 7 ? 'r-good' : r >= 6 ? 'r-mid' : r >= 5 ? 'r-weak' : 'r-bad'}">${fx(r)}</span>`);
const tile = (label, value, sub = '') => `<div class="tile"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
const meter = v => (v == null ? '<span class="muted">—</span>' : `<span class="meter"><b>${v}</b><i><i style="width:${v}%"></i></i></span>`);
const cards = x => '<i class="yc" title="Żółta kartka"></i>'.repeat(Math.max(0, x.yc | 0)) + (x.rc ? '<i class="rcard" title="Czerwona kartka"></i>' : '');
const legend = items => `<div class="legend">${items.map(s => `<span><i class="${s.type === 'bar' ? 'sw' : s.type === 'dot' ? 'dt' : 'lk'}" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
function spark(rs) {
  const v = rs.slice(-10);
  if (v.length < 2) return '';
  const lo = Math.min(...v, 6), hi = Math.max(...v, 8), w = 56, h = 18, X = i => 2 + (i * (w - 6)) / (v.length - 1), Y = r => h - 3 - ((r - lo) / (hi - lo)) * (h - 6);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${v.map((r, i) => `${r1(X(i))},${r1(Y(r))}`).join(' ')}"/><circle cx="${r1(X(v.length - 1))}" cy="${r1(Y(v.at(-1)))}" r="2.5"/></svg>`;
}
function formCell(s) {
  if (s.formDelta == null) return '<span class="muted">—</span>';
  const [ic, cl] = s.formDelta >= 0.25 ? ['▲', 'up'] : s.formDelta <= -0.25 ? ['▼', 'down'] : ['●', 'flat'];
  return `${spark(s.rs)} <span class="trend ${cl}">${ic}</span> ${fx(s.form)}`;
}

// ---------- wykresy (SVG) ----------
function niceStep(span) { const raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= raw - 1e-9); }
// Słupek: zaokrąglony koniec danych, płasko przy osi.
const barPath = (x, y0, y1, w) => { const r = Math.min(4, y0 - y1, w / 2); return `M${x},${y0}V${r1(y1 + r)}Q${x},${y1} ${r1(x + r)},${y1}H${r1(x + w - r)}Q${r1(x + w)},${y1} ${r1(x + w)},${r1(y1 + r)}V${y0}Z`; };

// Wykres pasmowy: oś X = kolejne mecze, serie 'bar' i linie. Najechanie / strzałki pokazują wartości meczu.
function chart({ labels, series, min = 0, max, step, w = 720, h = 220, title = '', legendItems }) {
  const n = labels.length;
  if (!n) return '<p class="muted">Brak danych.</p>';
  const vals = series.flatMap(s => s.data).filter(v => v != null), top = max ?? Math.max(min + 1, ...vals);
  step ??= niceStep(top - min);
  max ??= Math.ceil(top / step - 1e-9) * step;
  const L = 36, R = series.some(s => s.end) ? 44 : 12, T = 10, B = 24;
  const bw = (w - L - R) / n, X = i => L + bw * (i + 0.5), Y = v => T + (h - T - B) * (1 - (v - min) / (max - min));
  let g = '';
  for (let v = min; v <= max + 1e-9; v += step) g += `<line class="grid${Math.abs(v) < 1e-9 ? ' base' : ''}" x1="${L}" x2="${w - R}" y1="${r1(Y(v))}" y2="${r1(Y(v))}"/><text class="yl" x="${L - 6}" y="${r1(Y(v) + 4)}">${step < 1 ? fx(v) : Math.round(v)}</text>`;
  const every = Math.ceil(n / Math.max(1, Math.floor((w - L - R) / 36)));
  for (let i = 0; i < n; i += every) g += `<text class="xl" x="${r1(X(i))}" y="${h - 6}">${i + 1}</text>`;
  const bars = series.filter(s => s.type === 'bar'), bwid = Math.max(2, Math.min(24, (bw * 0.8) / Math.max(1, bars.length) - 2));
  bars.forEach((s, j) => s.data.forEach((v, i) => {
    if (!(v > 0)) return;
    const x = X(i) - (bars.length * (bwid + 2) - 2) / 2 + j * (bwid + 2);
    g += `<path fill="${s.colors?.[i] || s.color}" d="${barPath(r1(x), r1(Y(Math.max(min, 0))), r1(Y(v)), r1(bwid))}"/>`;
  }));
  g += `<line class="xh" x1="0" x2="0" y1="${T}" y2="${h - B}"/>`;
  const lines = series.filter(s => s.type !== 'bar');
  for (const s of lines) {
    const p = s.data.map((v, i) => (v == null ? null : `${r1(X(i))},${r1(Y(v))}`)).filter(Boolean);
    if (p.length > 1) g += `<polyline class="ln" stroke="${s.color}" points="${p.join(' ')}"/>`;
    if (s.dots || p.length === 1) s.data.forEach((v, i) => { if (v != null) g += `<circle cx="${r1(X(i))}" cy="${r1(Y(v))}" r="4" fill="${s.dotColors?.[i] || s.color}" stroke="${C.surface}" stroke-width="2"/>`; });
  }
  // Wartość na końcu linii – tylko gdy etykiety się nie nachodzą.
  const ends = lines.filter(s => s.end).map(s => { const i = s.data.findLastIndex(v => v != null); return i < 0 ? null : { x: X(i) + 8, y: Y(s.data[i]), t: (s.fmt || fx)(s.data[i]) }; }).filter(Boolean).sort((a, b) => a.y - b.y);
  if (ends.every((e, k) => !k || e.y - ends[k - 1].y >= 13)) g += ends.map(e => `<text class="el" x="${r1(e.x)}" y="${r1(e.y + 4)}">${esc(e.t)}</text>`).join('');
  const tip = { W: w, L, bw, n, labels, s: series.map(s => ({ name: s.name, c: s.color, v: s.tips || s.data.map(v => (v == null ? null : (s.fmt || fx)(v))) })) };
  const leg = legendItems || (series.length > 1 ? series : null);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" tabindex="0" role="img" aria-label="${esc(title)} – strzałki w lewo i w prawo pokazują kolejne mecze" data-tip="${esc(JSON.stringify(tip))}">${g}</svg>${leg ? legend(leg) : ''}`;
}

// Mapa kadry: oś X = % możliwych minut, oś Y = średnia ocena.
function squadScatter(list) {
  const pts = list.filter(s => s.avgR != null && s.min >= 90).sort((a, b) => a.min - b.min);
  if (pts.length < 3) return '<p class="muted">Wykres pojawi się, gdy co najmniej 3 zawodników rozegra po 90 minut.</p>';
  const w = 1180, h = 420, L = 48, R = 16, T = 16, B = 40, ys = pts.map(s => s.avgR), ym = avg(ys);
  const lo = Math.floor(Math.min(...ys) * 2) / 2 - 0.5, hi = Math.ceil(Math.max(...ys) * 2) / 2 + 0.5;
  const X = v => L + (w - L - R) * v, Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo));
  let g = '';
  for (let v = lo; v <= hi + 1e-9; v += 0.5) g += `<line class="grid" x1="${L}" x2="${w - R}" y1="${r1(Y(v))}" y2="${r1(Y(v))}"/><text class="yl" x="${L - 6}" y="${r1(Y(v) + 4)}">${fx(v)}</text>`;
  for (let v = 0; v <= 1; v += 0.25) g += `<line class="grid" x1="${r1(X(v))}" x2="${r1(X(v))}" y1="${T}" y2="${h - B}"/><text class="xl" x="${r1(X(v))}" y="${h - B + 16}">${v * 100}%</text>`;
  g += `<line class="mid" x1="${X(0.5)}" x2="${X(0.5)}" y1="${T}" y2="${h - B}"/><line class="mid" x1="${L}" x2="${w - R}" y1="${r1(Y(ym))}" y2="${r1(Y(ym))}"/>`;
  const q = (x, y, t, a = 'start') => `<text class="ql" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
  g += q(w - R - 8, T + 16, 'Filary', 'end') + q(L + 8, T + 16, 'Zasługują na więcej minut') + q(w - R - 8, h - B - 10, 'Dużo grają, słabsze oceny', 'end') + q(L + 8, h - B - 10, 'Rezerwa');
  g += `<text class="xl" x="${(L + w - R) / 2}" y="${h - 4}">% możliwych minut</text><text class="xl" transform="translate(12 ${(T + h - B) / 2}) rotate(-90)">średnia ocena</text>`;
  const label = {}, boxes = pts.map(s => ({ x0: X(Math.min(1, s.share)) - 6, x1: X(Math.min(1, s.share)) + 6, y0: Y(s.avgR) - 6, y1: Y(s.avgR) + 6 }));
  // etykiety: najpierw najwięcej minut; te, które nachodziłyby na inne, pomijamy (zostaje podpowiedź)
  for (const s of [...pts].reverse()) {
    const x = X(Math.min(1, s.share)), y = Y(s.avgR), tw = surname(s.p.name).length * 6.2, right = x > w - 140;
    const b = { x0: right ? x - 9 - tw : x + 9, x1: right ? x - 9 : x + 9 + tw, y0: y - 8, y1: y + 6 };
    if (!boxes.some(o => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1)) { boxes.push(b); label[s.p.id] = right; }
  }
  for (const s of pts) {
    const x = r1(X(Math.min(1, s.share))), y = r1(Y(s.avgR)), right = label[s.p.id];
    g += `<g class="pt" tabindex="0" data-act="player" data-id="${s.p.id}" data-t="${esc(`${s.p.name} (${s.p.pos}) · ${pct(s.share)} minut · ocena ${fx(s.avgR)} · ${s.g} G, ${s.a} A`)}">`
      + `<circle cx="${x}" cy="${y}" r="12" fill="transparent"/><circle class="dot" cx="${x}" cy="${y}" r="5" fill="${GCOL[GROUP[s.p.pos]] || C.s3}" stroke="${C.surface}" stroke-width="2"/>`
      + (right == null ? '' : `<text class="pl" x="${right ? x - 9 : x + 9}" y="${y + 4}" text-anchor="${right ? 'end' : 'start'}">${esc(surname(s.p.name))}</text>`) + '</g>';
  }
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Mapa kadry: procent minut a średnia ocena">${g}</svg>${legend(Object.keys(GNAME).map(k => ({ name: GNAME[k], color: GCOL[k], type: 'dot' })))}`;
}

// ---------- elementy HUD ----------
const SEP = '<i class="sl">//</i>';
// Herb: plik z folderu herby/ → wycięty z ekranu gry → tarcza z inicjałami.
const PLAIN_WORDS = new Set(['real', 'city', 'united', 'town', 'club', 'athletic', 'borussia', 'west', 'sporting', 'football', 'wanderers', 'albion', 'hove', 'forest', 'palace', 'villa']);
const crestMemo = new Map();
function crestSrc(name) {
  if (crestMemo.has(name)) return crestMemo.get(name);
  const words = s => plain(s).split(/\s+/).filter(w => w.length >= 4 && !PLAIN_WORDS.has(w)), mine = words(name);
  let best = null, top = 0;
  for (const [n, f] of Object.entries(window.HERBY || {})) {
    const s = alike(name, n), kin = words(n).some(w => mine.some(q => q.slice(0, 4) === w.slice(0, 4)));
    if ((kin || s >= 0.6) && s > top) { top = s; best = 'herby/' + encodeURIComponent(f); }
  }
  const own = db.crests?.[name], src = best || (own?.startsWith('data:image/') ? own : null);
  crestMemo.set(name, src);
  return src;
}
const initials = n => n.split(/\s+/).filter(w => !/^(afc|fc|cf|sc|as|the|de)$/i.test(w)).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'FC';
const crest = (name = db.club) => { const s = crestSrc(name); return s ? `<img class="crest" src="${esc(s)}" alt="">` : `<svg class="crest" viewBox="0 0 64 72" aria-hidden="true"><path class="c1" d="M32 2 60 12v26c0 16-12 26-28 32C16 64 4 54 4 38V12z"/><path class="c2" d="M32 9 54 17v21c0 12-9 20-22 25C19 58 10 50 10 38V17z"/><text x="32" y="43">${esc(initials(name))}</text></svg>`; };
// Twarz z gry (zapisuje ją czytnik przy pierwszym zczytaniu) albo siatka popiersia.
const face = p => (p.face?.startsWith('data:image/') ? `<img src="${esc(p.face)}" alt="">` : `<svg viewBox="0 0 109 129" aria-hidden="true"><g class="wire"><path d="M54 14c17 0 27 12 27 31 0 12-3 22-8 29-5 8-12 13-19 13s-14-5-19-13c-5-7-8-17-8-29 0-19 10-31 27-31z"/><path d="M42 84v13c-14 4-30 8-36 32h96c-6-24-22-28-36-32V84M27 45h54M30 62h48M54 14v73M38 18c-6 22-5 46 4 66M70 18c6 22 5 46-4 66"/></g><text x="54" y="122">${esc(initials(p.name))}</text></svg>`);
const avatar = (p, cls = '') => `<span class="av ${cls}${p.face ? '' : ' nof'}"${cls === 'big' && p.face ? ` style="--f:url(${esc(p.face)})"` : ''}>${face(p)}</span>`;
const mini = p => (p.face ? avatar(p, 'xs') : '');
function ring(v, label, text, color, tip) {
  const c = 2 * Math.PI * 26;
  return `<div class="ring" data-t="${esc(tip)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="rt" cx="32" cy="32" r="26"/>${v > 0 ? `<circle cx="32" cy="32" r="26" stroke="${color}" stroke-dasharray="${r1(c * Math.min(1, v))} ${r1(c)}" transform="rotate(-90 32 32)"/>` : ''}</svg><div><span>${label}</span><b data-cnt>${text}</b></div></div>`;
}
// Osie radaru: [nazwa, wartość, tekst wartości]; bramkarz i obrońcy mają czyste konta zamiast xG.
const AXES = g => [['Ocena', s => s.avgR, fx], ['Gole / 90', s => s.g90, v => fx(v, 2)], ['Asysty / 90', s => s.a90, v => fx(v, 2)], ['Minuty', s => s.share, pct], ['MVP', s => s.motm, v => v],
  ['BR', 'OBR'].includes(g) ? ['Czyste konta', s => s.csRate, pct] : ['xG / 90', s => s.xg90, v => fx(v, 2)]];
// Zawodnik (czerwony) na tle średniej kadry albo rywala w pojedynku (zielony); 100% osi = najlepszy wynik w kadrze.
function radar(s, list, other) {
  const pool = list.filter(x => x.min >= 90 && x.avgR != null), g = GROUP[s.p.pos], ax = AXES(other && GROUP[other.p.pos] !== g ? 'POM' : g), R = 100, n = ax.length;
  if (!pool.length || s.avgR == null || (other && other.avgR == null)) return '<p class="muted">Za mało danych na profil (min. 90 minut w kadrze).</p>';
  const scale = ax.map(([l, f]) => { const v = pool.map(f), b = other ? f(other) : avg(v), top = Math.max(...v, f(s), b), lo = l === 'Ocena' ? 5 : 0, k = x => (top > lo ? clamp((x - lo) / (top - lo)) : 0); return { me: k(f(s)), b: k(b) }; });
  const pt = (i, k) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [r1(190 + Math.cos(a) * R * k), r1(150 + Math.sin(a) * R * k)]; };
  const poly = f => scale.map((x, i) => pt(i, f(x)).join(',')).join(' ');
  const web = [0.25, 0.5, 0.75, 1].map(k => `<polygon class="web" points="${scale.map((_, i) => pt(i, k).join(',')).join(' ')}"/>`).join('') + scale.map((_, i) => `<path class="web" d="M190,150L${pt(i, 1).join(',')}"/>`).join('');
  const labels = ax.map(([l, f, t], i) => { const [x, y] = pt(i, 1.2), a = Math.abs(x - 190) < 5 ? 'middle' : x > 190 ? 'start' : 'end', dy = i === 0 ? -12 : i === 3 ? 10 : -2; return `<text class="rl" x="${x}" y="${y + dy}" text-anchor="${a}">${l}</text><text class="rv" x="${x}" y="${y + dy + 17}" text-anchor="${a}">${t(f(s))}${other ? ` <tspan class="rv2">${t(f(other))}</tspan>` : ''}</text>`; }).join('');
  const tip = ax.map(([l, f, t]) => `${l}: ${t(f(s))} (${other ? surname(other.p.name) : 'średnia kadry'} ${t(other ? f(other) : l === 'MVP' ? r1(avg(pool.map(f))) : avg(pool.map(f)))})`).join(' · ');
  return `<figure class="radar"><svg viewBox="0 0 380 305" role="img" aria-label="Profil: ${esc(s.p.name)}. ${esc(tip)}" data-t="${esc(tip)}">${web}<polygon class="rb2" points="${poly(x => x.b)}"/><polygon class="rb1" points="${poly(x => x.me)}"/>${scale.map((x, i) => { const [a, b] = pt(i, x.me); return `<circle class="rd" cx="${a}" cy="${b}" r="4"/>`; }).join('')}${labels}</svg>${legend([{ name: surname(s.p.name), color: C.s1, type: 'dot' }, { name: other ? surname(other.p.name) : 'średnia kadry', color: C.s2, type: 'dot' }])}</figure>`;
}
// Hologram: postać w stożku światła nad projektorem.
const projector = (p, side = '') => `<div class="proj ${side}"><div class="cone"></div>${avatar(p, 'big')}<svg class="platform" viewBox="0 0 600 130" aria-hidden="true"><ellipse cx="300" cy="65" rx="290" ry="56" class="p1"/><ellipse cx="300" cy="65" rx="250" ry="46" class="p2"/><ellipse cx="300" cy="65" rx="200" ry="35" class="p3"/><ellipse cx="300" cy="65" rx="140" ry="23" class="p4"/></svg></div>`;

// Rankingi: klucz → [nazwa, wartość, format, czy tylko grający regularnie]
const NXG = '<i class="nc">xG</i>';
const RANKS = {
  g: ['Strzelcy', s => s.g, v => v], a: ['Asystenci', s => s.a, v => v], ga: ['G+A', s => s.g + s.a, v => v], r: ['Oceny', s => s.avgR, v => fx(v, 2), true], val: ['Wartość', s => s.value, v => v],
  mvp: ['MVP', s => s.motm, v => v], xg: [NXG, s => s.xg, fx], gxg: [`Gole − ${NXG}`, s => s.g - s.xg, v => sgn(v)], g90: ['Gole / 90', s => s.g90, v => fx(v, 2), true], min: ['Minuty', s => s.min, v => v],
};
function rankTable(list, regular, starId) {
  const [label, key, f, reg] = RANKS[rank], top = list.filter(s => (!reg || regular(s)) && key(s) > 0).sort((a, b) => key(b) - key(a) || a.min - b.min).slice(0, 8), max = top.length ? key(top[0]) : 1;
  const tabs = Object.entries(RANKS).map(([k, [l]]) => `<button class="fchip${k === rank ? ' on' : ''}" data-act="rank" data-k="${k}" aria-pressed="${k === rank}">${l}</button>`).join('');
  const rows = top.map((s, i) => `<li class="${s.p.id === starId ? 'picked' : ''}" data-act="star" data-id="${s.p.id}"><i>${i + 1}</i>${avatar(s.p, 'sm')}<div><button class="link" data-act="star" data-id="${s.p.id}">${esc(s.p.name)}</button><span class="lbar"><i style="width:${r1((100 * key(s)) / max)}%"></i></span></div><small>${s.p.pos}<br>${nM(s.apps)}</small><b>${f(key(s))}</b></li>`).join('');
  return `<div class="fchips">${tabs}</div>${rows ? `<ol class="ranks" aria-label="${label.replace(/<[^>]+>/g, '')}">${rows}</ol>` : '<p class="muted">Jeszcze nikt.</p>'}`;
}
// Jedenastka na boisku w perspektywie: rzędy od ataku do bramkarza, w rzędzie od lewej do prawej.
const SIDE = { LB: 0, LWB: 0, LM: 0, LW: 0, RB: 2, RWB: 2, RM: 2, RW: 2 };
function holoXI(rows) {
  const Y = [15, 41, 66, 88], W = [52, 62, 78, 0];
  const men = rows.flatMap((row, i) => [...row].sort((a, b) => (SIDE[a.p.pos] ?? 1) - (SIDE[b.p.pos] ?? 1)).map((s, k) => `<button class="man" style="left:${r1(50 + (row.length > 1 ? (k / (row.length - 1) - 0.5) * W[i] * (row.length === 2 ? 0.55 : 1) : 0))}%;top:${Y[i]}%" data-act="star" data-id="${s.p.id}" data-t="${esc(`${s.p.name} (${s.p.pos}) · ocena ${fx(s.avgR, 2)} · ${nM(s.apps)}`)}">${s.p.face ? avatar(s.p, 'md') : ''}<b class="${s.p.face ? 'chipr' : ''}">${fx(s.avgR)}</b><span>${esc(surname(s.p.name))}</span></button>`)).join('');
  return `<div class="holo"><svg viewBox="0 0 400 380" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24d18f" stop-opacity=".03"/><stop offset="1" stop-color="#24d18f" stop-opacity=".2"/></linearGradient></defs><path class="slab" d="M8 368H392l-4 12H12z"/><path class="turf" d="M70 12H330L392 368H8z"/><path class="ln2" d="M40 182H360M139 12 134 60H266L261 12M112 368 121 308H279L288 368"/><ellipse class="ln2" cx="200" cy="182" rx="56" ry="34"/></svg>${men}</div>`;
}

// ---------- Pulpit ----------
function viewDash() {
  if (!db.players.length) return empty('Zacznij od kadry: wpisz zawodników w pliku <b>players.js</b>, dodaj ich w zakładce Kadra albo wczytaj zapis gry.', 'squad', 'Przejdź do kadry');
  const ms = filtered();
  if (!ms.length) return empty('Brak meczów w wybranym zakresie – czas zagrać pierwszy mecz!', 'add', 'Dodaj mecz');
  const t = team(ms), last5 = team(ms.slice(-5)), st = streaks(ms), S = playerStats(ms, db.players), list = Object.values(S).filter(s => s.apps);
  const labels = ms.map(mLabel), totalMin = sum(ms, len), regular = s => s.min >= 0.3 * totalMin;
  const link = s => `${mini(s.p)}<button class="link" data-act="player" data-id="${s.p.id}">${esc(s.p.name)}</button>`;
  const mlink = m => `<button class="link" data-act="match" data-id="${m.id}">${esc(mLabel(m))}</button>`;
  const shot = ms.filter(m => m.sh), sg = sum(shot, m => m.gf), ss = sum(shot, m => m.sh), up = last5.ppg >= t.ppg;

  const scene = `<section class="scene"><canvas id="orbit" tabindex="0" role="img" aria-label="Orbita sezonu: ${nM(Math.min(45, ms.length))}. Strzałki w lewo i w prawo wybierają mecz, Enter otwiera raport."></canvas>
    <div class="sc-l"><div class="mega"><b data-cnt>${fx(t.ppg, 2)}</b><span>punktów na mecz</span></div>
      <dl class="kv"><div><dt>Bilans</dt><dd>${t.W}-${t.D}-${t.L}</dd></div><div><dt>Punkty</dt><dd><span data-cnt>${t.pts}</span><small> / ${t.n * 3}</small></dd></div><div><dt>Bramki</dt><dd>${t.gf}:${t.ga}</dd></div><div><dt>Ostatnie 5</dt><dd>${fx(last5.ppg, 2)} <span class="trend ${up ? 'up' : 'down'}">${up ? '▲' : '▼'}</span></dd></div></dl>
      <div class="pills">${ms.slice(-10).map(resPill).join('')}</div></div>
    <div class="sc-r">${ring((t.poss ?? 0) / 100, 'Posiadanie', t.poss == null ? '—' : Math.round(t.poss) + '%', C.s1, 'Średnie posiadanie piłki')}${ring(t.W / t.n, 'Zwycięstwa', pct(t.W / t.n), C.s2, `${t.W} z ${t.n} meczów`)}${ring(ss ? sg / ss : 0, 'Gole ze strzałów', ss ? pct(sg / ss) : '—', C.s1, `${sg} goli z ${ss} strzałów`)}${ring(t.cs / t.n, 'Czyste konta', pct(t.cs / t.n), C.s2, `${t.cs} z ${t.n} meczów`)}</div>
    <div class="sc-b"><h2>Orbita sezonu</h2>${legend([{ name: 'nasze gole', color: C.s1, type: 'bar' }, { name: 'stracone', color: C.s2, type: 'bar' }, { name: 'obręcz: Z', color: C.good, type: 'dot' }, { name: 'R', color: C.draw, type: 'dot' }, { name: 'P', color: '#ff4d5c', type: 'dot' }])}<p class="muted">Przeciągnij, żeby obrócić. Kliknij herb, żeby otworzyć raport.</p></div></section>`;

  // hologram: wybrany zawodnik, domyślnie najcenniejszy
  const s1 = list.find(s => s.p.id === star) || [...list].sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.min - a.min)[0];
  const num1 = (v, l) => `<div><b data-cnt>${v}</b><span>${l}</span></div>`;
  const hero = `<section class="hud-star">${projector(s1.p)}<div class="who"><h2>${esc(s1.p.name)}</h2><p>${POS.find(x => x[0] === s1.p.pos)?.[1] || s1.p.pos}${s1.p.age ? ` · ${s1.p.age} ${plural(s1.p.age, 'rok', 'lata', 'lat')}` : ''} · ${ROLES[s1.p.role] || ''}${s1.p.ovr ? ` · OVR ${s1.p.ovr}` : ''}</p>
      <div class="nums">${num1(s1.g, 'Gole')}${num1(s1.a, 'Asysty')}${num1(s1.motm, 'MVP')}${num1(fx(s1.avgR, 2), 'Śr. ocena')}${num1(s1.value ?? '—', 'Wartość')}${num1(fx(s1.form), 'Forma')}</div>
      <div class="form-actions"><button class="primary" data-act="player" data-id="${s1.p.id}">Karta zawodnika</button><button data-act="duelWith" data-id="${s1.p.id}">Pojedynek</button></div></div>${radar(s1, list)}</section>`;

  const pair = (l, a, b, d) => `<tr><td class="num">${fx(a, d)}</td><td>${l}</td><td class="num">${fx(b, d)}</td></tr>`, L10 = ms.slice(-10);
  const teamCard = `<section class="card"><h2>Bramki ${SEP} ostatnie ${L10.length}</h2>${chart({ w: 520, h: 210, labels: L10.map(mLabel), step: 2, title: 'Bramki w ostatnich meczach', series: [{ name: db.club, type: 'bar', color: C.s1, data: L10.map(m => m.gf), fmt: v => fx(v, 0) }, { name: 'rywale', type: 'bar', color: C.s2, data: L10.map(m => m.ga), fmt: v => fx(v, 0) }] })}
    <table class="t vs"><thead><tr><th class="num">My</th><th></th><th>Rywale</th></tr></thead><tbody>${pair('Bramki na mecz', t.gf / t.n, t.ga / t.n, 2)}${pair('xG na mecz', t.xg, t.xga, 2)}${pair('Strzały na mecz', t.sh, t.sha, 1)}</tbody></table></section>`;
  const lastCard = `<section class="card"><h2>Ostatni mecz</h2><button class="lastm" data-act="match" data-id="${ms.at(-1).id}">${board(ms.at(-1))}</button><h4 class="gap">Serie</h4><ul class="facts"><li>Teraz: <b>${nM(st.unbeaten)}</b> bez porażki</li><li>Rekord: <b>${nM(st.bestUnbeaten)}</b> bez porażki</li><li>Rekord: <b>${st.bestWin} ${plural(st.bestWin, 'zwycięstwo', 'zwycięstwa', 'zwycięstw')}</b> z rzędu</li></ul></section>`;

  const formC = chart({ w: 860, h: 230, labels, min: 0, max: 3, step: 1, title: 'Forma drużyny',
    series: [{ name: 'Średnia punktów z 5 meczów', data: roll(ms.map(pts)), color: C.ink, dots: true, dotColors: ms.map(m => RES[res(m)][2]), fmt: v => fx(v, 2), tips: roll(ms.map(pts)).map((v, i) => `${fx(v, 2)} · ${RES[res(ms[i])][1]}`) }],
    legendItems: [{ name: 'średnia punktów z 5 meczów', color: C.ink }, ...Object.values(RES).map(([, w, c]) => ({ name: w, color: c, type: 'dot' }))] });
  const tr = ms.map(m => avg(apps(m).map(x => x.r))), [rlo, rhi] = range(tr, 5, 9);
  const rateC = chart({ w: 860, h: 230, labels, min: rlo, max: rhi, step: 1, title: 'Średnia ocena zespołu',
    series: [{ name: 'Średnia ocena w meczu', data: tr, color: C.s1, dots: true, fmt: v => fx(v, 2) }, { name: 'Średnia z 5 meczów', data: roll(tr), color: C.ink, fmt: v => fx(v, 2) }] });
  const xm = ms.filter(m => m.xg != null && m.xga != null), xl = xm.map(mLabel);
  const xC = (a, b, na, nb, title, ca, cb) => chart({ w: 860, h: 250, labels: xl, title, series: [{ name: na, data: cum(xm.map(a)), color: ca, end: true, fmt: v => fx(v, 0) }, { name: nb, data: cum(xm.map(b)), color: cb, end: true }] });
  const gfx = sum(xm, m => m.gf) - sum(xm, m => m.xg), gax = sum(xm, m => m.ga) - sum(xm, m => m.xga), noXg = '<p class="muted">Wpisuj xG w meczach albo używaj czytnika, żeby zobaczyć ten wykres.</p>';
  const atk = xm.length ? xC(m => m.gf, m => m.xg, 'Gole strzelone', 'xG', 'Gole a xG', C.s1, C.ink) + `<p class="note">Strzelamy <b>${fx(Math.abs(gfx))}</b> gola ${gfx >= 0 ? 'więcej' : 'mniej'} niż wynika z xG – ${gfx >= 0 ? 'wykańczamy ponad normę' : 'marnujemy sytuacje'}.</p>` : noXg;
  const def = xm.length ? xC(m => m.ga, m => m.xga, 'Gole stracone', 'xG rywali', 'Stracone a xG rywali', C.s2, C.ink) + `<p class="note">Tracimy <b>${fx(Math.abs(gax))}</b> gola ${gax <= 0 ? 'mniej' : 'więcej'} niż wynika z xG rywali – ${gax <= 0 ? 'obrona i bramkarz ratują wynik' : 'rywale są skuteczniejsi, niż powinni'}.</p>` : noXg;

  const split = rows => `<div class="scroll"><table class="t"><thead><tr><th></th><th class="num">M</th><th class="num">Z-R-P</th><th class="num">Bramki</th><th class="num">Pkt/mecz</th><th class="num">${NXG}/mecz</th><th class="num">Posiadanie</th></tr></thead><tbody>${rows.filter(r => r[1].length).map(([l, x]) => {
    const s = team(x);
    return `<tr><td>${l}</td><td class="num">${s.n}</td><td class="num">${s.W}-${s.D}-${s.L}</td><td class="num">${s.gf}:${s.ga}</td><td class="num">${fx(s.ppg, 2)}</td><td class="num">${fx(s.xg, 2)}</td><td class="num">${s.poss == null ? '—' : Math.round(s.poss) + '%'}</td></tr>`;
  }).join('')}</tbody></table></div>`;

  const fl = list.filter(s => s.rs.length >= 6);
  const fBox = arr => (arr.length ? `<ul class="facts">${arr.map(s => `<li>${link(s)} ${spark(s.rs)} <span class="muted">ostatnie 5: <b>${fx(s.form)}</b> (średnia ${fx(s.avgR)})</span></li>`).join('')}</ul>`
    : `<p class="muted">${fl.length ? 'Nikt wyraźnie nie odstaje od swojej średniej.' : 'Potrzeba co najmniej 6 ocen zawodnika.'}</p>`);
  const hot = [...fl].sort((a, b) => b.formDelta - a.formDelta).filter(s => s.formDelta >= 0.25).slice(0, 4);
  const cold = [...fl].sort((a, b) => a.formDelta - b.formDelta).filter(s => s.formDelta <= -0.25).slice(0, 4);
  const rw = db.players.filter(p => p.active).map(p => [p, roleCheck(p, db.matches)]).filter(([, c]) => c && c.low).sort((a, b) => a[0].role - b[0].role || a[1].share - b[1].share);
  const roleBox = rw.length ? `<ul class="facts">${rw.slice(0, 6).map(([p, c]) => `<li><span class="warn-ic">⚠</span> <button class="link" data-act="player" data-id="${p.id}">${esc(p.name)}</button> – ${ROLES[p.role]}: <b>${pct(c.share)}</b> minut <span class="muted">(oczekuje ok. ${pct(c.need)}+)</span></li>`).join('')}${rw.length > 6 ? `<li class="muted">…i jeszcze ${rw.length - 6} (zakładka Zawodnicy → % minut)</li>` : ''}</ul>`
    : '<p class="muted">Wszyscy grają tyle, ile oczekuje ich rola (albo jest za mało meczów o punkty).</p>';

  const diff = m => m.gf - m.ga;
  const bigW = ms.filter(m => diff(m) > 0).sort((a, b) => diff(b) - diff(a) || b.gf - a.gf)[0];
  const bigL = ms.filter(m => diff(m) < 0).sort((a, b) => diff(a) - diff(b) || b.ga - a.ga)[0];
  let bestP = null;
  const hats = [];
  for (const m of ms) for (const x of apps(m)) { if (x.r != null && (!bestP || x.r > bestP.x.r)) bestP = { x, m }; if (x.g >= 3) hats.push({ x, m }); }
  const recs = `<ul class="facts recs"><li><span>Najwyższe zwycięstwo</span>${bigW ? mlink(bigW) : '—'}</li><li><span>Najwyższa porażka</span>${bigL ? mlink(bigL) : '—'}</li>
    <li><span>Najlepszy występ</span>${bestP ? `<div>${mini(P(bestP.x.id))}${esc(P(bestP.x.id).name)} ${rBadge(bestP.x.r)} ${mlink(bestP.m)}</div>` : '—'}</li>
    <li><span>Hat-tricki</span>${hats.length ? `<div>${hats.slice(-4).reverse().map(x => `${esc(P(x.x.id).name)} (${x.x.g}) ${mlink(x.m)}`).join('<br>')}${hats.length > 4 ? `<br><span class="muted">…i ${hats.length - 4} wcześniej</span>` : ''}</div>` : 'jeszcze żadnego'}</li></ul>`;

  const V = {};
  for (const m of ms) (V[m.opp.toLowerCase()] ??= { name: m.opp, ms: [] }).ms.push(m);
  const h2h = Object.values(V).sort((a, b) => b.ms.length - a.ms.length || a.name.localeCompare(b.name, 'pl')).slice(0, 12).map(x => {
    const s = team(x.ms);
    return `<tr><td><span class="club">${crest(x.name)}${esc(x.name)}</span></td><td class="num">${s.n}</td><td class="num">${s.W}-${s.D}-${s.L}</td><td class="num">${s.gf}:${s.ga}</td><td class="num">${fx(s.ppg, 2)}</td><td>${x.ms.slice(-5).map(resPill).join('')}</td></tr>`;
  }).join('');

  return `${scene}
  <div class="hud"><section class="card"><h2>Jedenastka ${SEP} ${F.season === 'all' ? 'wszech czasów' : 'sezonu'} <small>najlepsze średnie ocen, min. 30% minut</small></h2>${holoXI(bestXI(S, ms))}</section>${hero}<section class="card"><h2>Rankingi ${SEP} liderzy</h2>${rankTable(list, regular, s1.p.id)}</section></div>
  <div class="grid3">${lastCard}${teamCard}<section class="card gold"><h2>Rekordy</h2>${recs}</section></div>
  <div class="grid2">
    <section class="card"><h2>Forma drużyny ${SEP} punkty <small>średnia z 5 ostatnich · kropka = wynik meczu</small></h2>${formC}</section>
    <section class="card"><h2>Oceny ${SEP} zespół <small>średnia wszystkich, którzy zagrali</small></h2>${rateC}</section>
    <section class="card"><h2>Atak ${SEP} gole a ${NXG} <small>narastająco</small></h2>${atk}</section>
    <section class="card"><h2>Obrona ${SEP} stracone a ${NXG} rywali <small>narastająco</small></h2>${def}</section>
  </div>
  <div class="grid3">
    <section class="card"><h2>W formie <small>ostatnie 5 ocen wyraźnie ponad średnią</small></h2>${fBox(hot)}</section>
    <section class="card"><h2>Bez formy <small>ostatnie 5 ocen wyraźnie poniżej średniej</small></h2>${fBox(cold)}</section>
    <section class="card"><h2>Czas gry a rola <small>ostatnie 10 meczów o punkty</small></h2>${roleBox}</section>
  </div>
  <div class="grid2">
    <section class="card"><h2>Rozgrywki</h2>${split(Object.entries(TYPES).map(([k, l]) => [l, ms.filter(m => m.type === k)]))}<h4 class="gap">Dom i wyjazd</h4>${split([['Dom', ms.filter(m => m.venue !== 'A')], ['Wyjazd', ms.filter(m => m.venue === 'A')]])}</section>
    <section class="card"><h2>Bilans z rywalami</h2><div class="scroll"><table class="t"><thead><tr><th>Rywal</th><th class="num">M</th><th class="num">Z-R-P</th><th class="num">Bramki</th><th class="num">Pkt/mecz</th><th>Ostatnie</th></tr></thead><tbody>${h2h}</tbody></table></div></section>
  </div>`;
}
function mountOrbit() {
  const cv = $('#orbit');
  if (cv) orbitMount(cv, filtered().slice(-45).map(m => ({ id: m.id, gf: m.gf, ga: m.ga, res: res(m), logo: crestSrc(m.opp), abbr: initials(m.opp), label: esc(mLabel(m)), sub: `${TYPES[m.type]} · ${RES[res(m)][1]}${m.xg != null ? ` · xG ${fx(m.xg)} : ${fx(m.xga)}` : ''}` })), { logo: crestSrc(db.club), abbr: initials(db.club) });
}

// ---------- Pojedynek: dwóch zawodników obok siebie ----------
function viewDuel() {
  const ms = filtered(), S = playerStats(ms, db.players), list = Object.values(S).filter(s => s.apps && s.avgR != null).sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  if (list.length < 2) return empty('Do pojedynku potrzeba dwóch zawodników z występami w wybranym zakresie.', 'add', 'Dodaj mecz');
  const a = list.find(s => s.p.id === duel[0]) || list[0], b = list.find(s => s.p.id === duel[1] && s !== a) || list.find(s => s !== a && GROUP[s.p.pos] === GROUP[a.p.pos]) || list.find(s => s !== a);
  duel = [a.p.id, b.p.id];
  const pickr = (cur, i) => `<select data-duel="${i}" aria-label="${i ? 'Drugi' : 'Pierwszy'} zawodnik">${[...list].sort((x, y) => byPos(x.p, y.p)).map(s => `<option value="${s.p.id}"${s === cur ? ' selected' : ''}>${s.p.pos} ${esc(s.p.name)}</option>`).join('')}</select>`;
  const rows = [['Wartość', s => s.value, v => v], ['Średnia ocena', s => s.avgR, v => fx(v, 2)], ['Forma', s => s.form, fx], ['Gole', s => s.g, v => v], ['Asysty', s => s.a, v => v], ['Gole + asysty na 90 min', s => s.ga90, v => fx(v, 2)], ['xG', s => s.xg, fx], ['MVP', s => s.motm, v => v], ['Czyste konta', s => s.cs, v => v], ['Minuty', s => s.min, v => v]];
  let wa = 0, wb = 0;
  const bars = rows.map(([l, f, t]) => { const x = f(a), y = f(b); if (x == null || y == null) return ''; if (x > y) wa++; else if (y > x) wb++; const m = Math.max(x, y) || 1; return `<div class="dr"><b class="${x > y ? 'win' : ''}">${t(x)}</b><span class="db l"><i style="width:${r1((100 * x) / m)}%"></i></span><em>${l}</em><span class="db"><i style="width:${r1((100 * y) / m)}%"></i></span><b class="${y > x ? 'win' : ''}">${t(y)}</b></div>`; }).join('');
  const who = (s, i) => `<div class="fighter f${i}">${projector(s.p, i ? 'green' : '')}<h2>${esc(s.p.name)}</h2><p class="muted">${POS.find(x => x[0] === s.p.pos)?.[1] || s.p.pos}${s.p.ovr ? ` · OVR ${s.p.ovr}` : ''}</p>${pickr(s, i)}</div>`;
  return `<section class="arena">${who(a, 0)}<div class="mid"><div class="vs0"><b>${wa}</b><span>${wa === wb ? 'remis' : `wygrywa ${esc(surname((wa > wb ? a : b).p.name))}`}</span><b>${wb}</b></div>${radar(a, list, b)}</div>${who(b, 1)}</section><section class="card"><h2>Porównanie ${SEP} ${nM(ms.length)} w zakresie</h2><div class="duel">${bars}</div></section>`;
}

// ---------- Dodaj / edytuj mecz ----------
function viewForm() {
  const d = draft, A = apps(d), inIds = new Set(A.map(x => x.id)), end = len(d);
  const pool = db.players.filter(p => p.active || inIds.has(p.id)).sort(byPos);
  if (!pool.length) return empty('Najpierw dodaj zawodników (players.js albo zakładka Kadra).', 'squad', 'Przejdź do kadry');
  const dl = (id, vals) => `<datalist id="${id}">${[...new Set(vals)].map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const radio = (f, v, label) => `<label class="seg"><input type="radio" name="${f}" data-f="${f}" value="${v}"${d[f] === v ? ' checked' : ''}><span>${label}</span></label>`;
  const field = (f, label, attrs = '') => `<label class="fld"><span>${label}</span><input data-f="${f}" value="${esc(d[f])}" ${attrs}></label>`;
  const chips = Object.keys(GNAME).map(g => {
    const ps = pool.filter(p => (GROUP[p.pos] || 'POM') === g);
    return ps.length ? `<div class="chips"><h4>${GNAME[g]}</h4>${ps.map(p => {
      const on = d.starters.includes(p.id);
      return `<button class="chip${on ? ' on' : ''}${d.subs.some(s => s.on === p.id) ? ' sub' : ''}" data-act="starter" data-id="${p.id}" aria-pressed="${on}"><b>${p.pos}</b>${esc(p.name)}<small title="${ROLES[p.role]}">${(ROLES[p.role] || '?')[0]}</small></button>`;
    }).join('')}</div>` : '';
  }).join('');
  const offs = A.filter(x => !d.subs.some(s => s.off === x.id)), bench = pool.filter(p => !inIds.has(p.id));
  const subs = d.subs.map((s, i) => [s, i]).sort((a, b) => a[0].min - b[0].min).map(([s, i]) => `<li><b class="num">${s.min}'</b><span><i class="sout">▼</i> ${esc(P(s.off).name)}</span><span><i class="sin">▲</i> ${esc(P(s.on).name)}</span><button class="x" data-act="delSub" data-i="${i}" aria-label="Usuń zmianę">✕</button></li>`).join('');
  const rows = [...A].sort(order).map(x => {
    const p = d.ps[x.id] || {}, v = (k, def = '') => esc(p[k] ?? def), pl = P(x.id);
    return `<tr data-id="${x.id}"><td><span class="pos">${pl.pos}</span>${esc(pl.name)}${x.start ? '' : ` <small class="muted"><i class="sin">▲</i> ${x.on}'</small>`}</td>
      <td class="num min">${x.min}'</td>
      <td><input type="number" min="0" max="9" data-ps="g" value="${v('g', 0)}" aria-label="Gole"></td>
      <td><input type="number" min="0" max="9" data-ps="a" value="${v('a', 0)}" aria-label="Asysty"></td>
      <td><input type="number" min="0" max="2" data-ps="yc" value="${v('yc', 0)}" aria-label="Żółte kartki"></td>
      <td><span class="rc"><input type="checkbox" data-ps="rc"${p.rc ? ' checked' : ''} aria-label="Czerwona kartka"><input type="number" min="1" max="${end}" data-ps="rcMin" value="${v('rcMin')}" placeholder="min" aria-label="Minuta czerwonej kartki"${p.rc ? '' : ' disabled'}></span></td>
      <td><input inputmode="decimal" data-ps="xg" value="${v('xg', 0)}" aria-label="xG"></td>
      <td><input inputmode="decimal" data-ps="r" value="${v('r')}" placeholder="6,5" aria-label="Ocena" class="${String(p.r ?? '').trim() ? '' : 'need'}"></td></tr>`;
  }).join('');
  return `${dl('seasons', db.matches.map(m => m.season))}${dl('opps', db.matches.map(m => m.opp))}
  <section class="card"><h2>${d.id ? 'Edycja meczu' : 'Nowy mecz <button data-act="pickSave">Wczytaj z zapisu gry</button>'}</h2>
    <div class="form-grid">
      ${field('season', 'Sezon', 'list="seasons" placeholder="np. 2025/26"')}
      ${field('opp', 'Przeciwnik', 'list="opps" placeholder="nazwa drużyny"')}
      <div class="fld wide"><span>Rozgrywki</span><div class="segs">${Object.entries(TYPES).map(([k, l]) => radio('type', k, l)).join('')}</div></div>
      <div class="fld"><span>Miejsce</span><div class="segs">${radio('venue', 'H', 'Dom')}${radio('venue', 'A', 'Wyjazd')}</div></div>
      <div class="fld"><span>Wynik (my : rywal)</span><div class="scorein"><input type="number" min="0" data-f="gf" value="${esc(d.gf)}" aria-label="Nasze gole"> : <input type="number" min="0" data-f="ga" value="${esc(d.ga)}" aria-label="Gole rywala"></div></div>
      <label class="fld chk"><input type="checkbox" data-f="et"${d.et ? ' checked' : ''}> Dogrywka (120 min)</label>
    </div>
    <div class="form-grid stats">
      ${field('poss', 'Posiadanie %', 'type="number" min="0" max="100"')}
      ${field('xg', '<i class="nc">xG</i>', 'inputmode="decimal"')}
      ${field('xga', '<i class="nc">xG</i> rywala', 'inputmode="decimal"')}
      ${field('sh', 'Strzały', 'type="number" min="0"')}
      ${field('sha', 'Strzały rywala', 'type="number" min="0"')}
    </div>
  </section>
  <section class="card"><h2>Wyjściowa jedenastka <span class="count${d.starters.length === 11 ? ' ok' : ''}">${d.starters.length}/11</span><button data-act="copyLast">Skład z ostatniego meczu</button></h2>${chips}</section>
  <section class="card"><h2>Zmiany <small>minuty na boisku liczą się same</small></h2>${subs ? `<ul class="subs">${subs}</ul>` : '<p class="muted" style="margin-bottom:12px">Brak zmian.</p>'}
    <div class="sub-add">
      <select id="subOff" aria-label="Schodzi"><option value="">▼ Schodzi…</option>${offs.map(x => `<option value="${x.id}">${esc(P(x.id).name)}</option>`).join('')}</select>
      <select id="subOn" aria-label="Wchodzi"><option value="">▲ Wchodzi…</option>${bench.map(p => `<option value="${p.id}">${p.pos} ${esc(p.name)}</option>`).join('')}</select>
      <input id="subMin" type="number" min="1" max="${end}" placeholder="minuta" aria-label="Minuta zmiany">
      <button data-act="addSub">Dodaj zmianę</button>
    </div></section>
  <section class="card"><h2>Statystyki zawodników <small>gole, asysty, kartki i xG domyślnie 0 · ocena z gry, np. 7,3</small></h2>
    ${rows ? `<div class="scroll"><table class="t form-t"><thead><tr><th>Zawodnik</th><th class="num">Min</th><th>Gole</th><th>Asysty</th><th>ŻK</th><th>CK + minuta</th><th><i class="nc">xG</i></th><th>Ocena</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Najpierw wybierz wyjściową jedenastkę.</p>'}
    <p class="warn" id="warn">${formWarnings()}</p>
  </section>
  <div class="form-actions"><button class="primary big" data-act="saveMatch">${d.id ? 'Zapisz zmiany' : 'Zapisz mecz'}</button><button data-act="resetForm">${d.id ? 'Anuluj edycję' : 'Wyczyść formularz'}</button></div>`;
}
function formWarnings() {
  const A = apps(draft), gf = int(draft.gf), w = [];
  const g = sum(A, x => x.g), a = sum(A, x => x.a), nr = A.filter(x => x.r == null).length;
  if (draft.starters.length !== 11) w.push(`W składzie ${draft.starters.length}/11 zawodników`);
  if (g > gf) w.push(`Zawodnicy mają ${g} ${plural(g, 'gola', 'gole', 'goli')}, a drużyna strzeliła ${gf}`);
  else if (g < gf) w.push(`Przypisane gole: ${g} z ${gf} (reszta to samobóje rywala?)`);
  if (a > gf) w.push(`Asyst (${a}) jest więcej niż goli (${gf})`);
  if (nr && A.length) w.push(`Bez oceny: ${nr}`);
  return w.map(x => `<span>⚠ ${esc(x)}</span>`).join('');
}
function refreshForm() { // bez przerysowania – kursor zostaje w polu
  if (tab !== 'add') return;
  for (const x of apps(draft)) { const c = $(`tr[data-id="${x.id}"] .min`); if (c) c.textContent = x.min + "'"; }
  document.querySelectorAll('tr[data-id] [data-ps="r"]').forEach(i => i.classList.toggle('need', !i.value.trim()));
  const w = $('#warn');
  if (w) w.innerHTML = formWarnings();
}
function toggleStarter(id) {
  const s = draft.starters;
  if (s.includes(id)) { draft.starters = s.filter(x => x !== id); draft.subs = draft.subs.filter(x => x.off !== id); }
  else if (draft.subs.some(x => x.on === id)) return flash('Ten zawodnik wchodzi z ławki – najpierw usuń tę zmianę.');
  else if (s.length >= 11) return flash('Masz już 11 zawodników – najpierw kogoś odznacz.');
  else s.push(id);
  saveDraft(); render();
}
function copyLast() {
  const last = db.matches.filter(m => m.id !== draft.id).at(-1);
  if (!last) return flash('Nie ma jeszcze poprzedniego meczu.');
  if (draft.subs.length && !confirm('Skopiowanie składu usunie wpisane zmiany. Kontynuować?')) return;
  draft.starters = last.starters.filter(id => db.players.some(p => p.id === id && p.active));
  draft.subs = [];
  saveDraft(); render();
  flash(`Skład z meczu ${mLabel(last)}: ${draft.starters.length} zawodników.`);
}
function addSub() {
  const off = $('#subOff').value, on = $('#subOn').value, min = int($('#subMin').value), x = apps(draft).find(a => a.id === off);
  if (!off || !on) return flash('Wybierz, kto schodzi i kto wchodzi.');
  if (!(min >= 1 && min <= len(draft))) return flash(`Podaj minutę zmiany (1–${len(draft)}).`);
  if (x && min <= x.on) return flash(`${P(off).name} wszedł dopiero w ${x.on}. minucie.`);
  draft.subs.push({ off, on, min });
  saveDraft(); render();
}
function saveMatch() {
  const d = draft;
  if (!String(d.season).trim()) return flash('Wpisz sezon, np. 2025/26.');
  if (!d.opp.trim()) return flash('Wpisz nazwę przeciwnika.');
  if (!d.starters.length) return flash('Wybierz wyjściową jedenastkę.');
  const old = db.matches.find(x => x.id === d.id); // dane z zapisu gry i z czytnika zostają przy meczu
  const m = { id: d.id || uid(), created: d.created || Date.now(), date: old?.date, comp: old?.comp, scr: old?.scr, season: String(d.season).trim(), type: d.type, opp: d.opp.trim(), venue: d.venue,
    gf: int(d.gf), ga: int(d.ga), et: !!d.et, poss: num(d.poss), xg: num(d.xg), xga: num(d.xga), sh: num(d.sh), sha: num(d.sha),
    starters: [...d.starters], subs: d.subs.map(s => ({ ...s })), ps: {} };
  const bad = [];
  for (const x of apps({ ...m, ps: d.ps })) {
    if (x.r != null && (x.r < 0 || x.r > 10)) bad.push(P(x.id).name);
    m.ps[x.id] = { g: int(x.g), a: int(x.a), yc: int(x.yc), rc: !!x.rc, rcMin: x.rc ? num(d.ps[x.id]?.rcMin) : null, xg: Math.max(0, x.xg), r: x.r == null ? null : r1(x.r), scr: old?.ps[x.id]?.scr };
  }
  if (bad.length) return alert('Ocena musi być w zakresie 0–10: ' + bad.join(', '));
  if (m.poss != null && (m.poss < 0 || m.poss > 100)) return alert('Posiadanie piłki musi być w zakresie 0–100%.');
  const warn = [];
  if (m.starters.length !== 11) warn.push(`W wyjściowym składzie jest ${m.starters.length} zawodników zamiast 11.`);
  const nr = Object.values(m.ps).filter(p => p.r == null).length;
  if (nr) warn.push(`${nr} ${plural(nr, 'zawodnik nie ma', 'zawodników nie ma', 'zawodników nie ma')} oceny.`);
  if (warn.length && !confirm(warn.join('\n') + '\n\nZapisać mimo to?')) return;
  const i = db.matches.findIndex(x => x.id === m.id);
  if (i >= 0) db.matches[i] = m; else db.matches.push(m);
  if (!persist()) return;
  dropDraft();
  F.season = m.season;
  go('hist'); matchDialog(m.id); flash('Mecz zapisany ✓');
}
function editMatch(id) {
  const m = db.matches.find(x => x.id === id);
  if (!m) return;
  if (dirty() && draft.id !== id && !confirm('Masz niezapisany formularz meczu. Porzucić go i edytować ten mecz?')) return;
  draft = JSON.parse(JSON.stringify(m));
  saveDraft(); $('#dlg').close(); go('add');
}
function delMatch(id) {
  const m = db.matches.find(x => x.id === id);
  if (!m || !confirm(`Usunąć mecz ${mLabel(m)}? Tego nie da się cofnąć.`)) return;
  db.matches = db.matches.filter(x => x.id !== id);
  persist();
  if (draft.id === id) dropDraft();
  $('#dlg').close(); render();
}

// ---------- Historia ----------
function viewHist() {
  const ms = filtered();
  if (!ms.length) return empty('Brak meczów w wybranym zakresie.', 'add', 'Dodaj mecz');
  const no = {}, cnt = {}, cur = ms.find(m => m.id === pick) || ms.at(-1), dates = ms.some(m => m.date), seasons = F.season === 'all';
  for (const m of db.matches) no[m.id] = cnt[m.season] = (cnt[m.season] || 0) + 1;
  const rows = [...ms].reverse().map(m => {
    const A = apps(m), b = mvp(A);
    return `<tr class="${m === cur ? 'picked' : ''}" data-act="pick" data-id="${m.id}"><td class="num muted">${no[m.id]}</td>${dates ? `<td>${m.date ? gDate(m.date) : '—'}</td>` : ''}${seasons ? `<td>${esc(m.season)}</td>` : ''}<td>${TYPES[m.type]}</td>
      <td><span class="club">${crest(m.opp)}<button class="link" data-act="pick" data-id="${m.id}">${esc(m.opp)}</button></span> <span class="muted">(${m.venue === 'A' ? 'W' : 'D'})</span>${m.scr ? ' <span class="full" data-t="Pełne statystyki z czytnika">●</span>' : ''}</td>
      <td class="num res">${m.gf} : ${m.ga}${m.et ? '<small class="muted"> d.</small>' : ''}</td><td class="num">${fx(m.xg)} : ${fx(m.xga)}</td>
      <td>${b ? mini(P(b)) + esc(P(b).name) : '—'}</td><td>${resPill(m)}</td></tr>`;
  }).join('');
  return `<div class="split2"><section class="card"><h2>Lista meczów ${SEP} wyniki <small>kliknij mecz, żeby zobaczyć raport</small></h2><div class="scroll"><table class="t pickable"><thead><tr><th class="num">#</th>${dates ? '<th>Data</th>' : ''}${seasons ? '<th>Sezon</th>' : ''}<th>Rozgrywki</th><th>Rywal</th><th class="num">Wynik</th><th class="num"><i class="nc">xG</i></th><th>MVP</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div></section>
    <section class="card report"><h2>Raport meczowy ${SEP} szczegóły</h2>${report(cur)}</section></div>`;
}
const cmpBar = (label, a, b, f) => (a == null || b == null ? '' : `<div class="cmp"><span>${f(a)}</span><div><em>${label}</em><div class="segbar"><i style="flex:${a}"></i><i style="flex:${b}"></i></div></div><span>${f(b)}</span></div>`);
const cmpStats = m => cmpBar('Posiadanie', m.poss, m.poss == null ? null : 100 - m.poss, v => Math.round(v) + '%') + cmpBar('xG', m.xg, m.xga, v => fx(v, 2)) + cmpBar('Strzały', m.sh, m.sha, v => v)
  + (m.scr?.t.str ? cmpBar('Strzały celne', m.scr.t.str[0][1], m.scr.t.str[1][1], v => v) : '') + (m.scr?.t.pdn ? cmpBar('Celne podania', m.scr.t.pdn[0][1], m.scr.t.pdn[1][1], v => v) : '');
// Tablica wyniku: gospodarz z lewej.
function board(m) {
  const home = m.venue !== 'A', [l, r] = home ? [[db.club, m.gf], [m.opp, m.ga]] : [[m.opp, m.ga], [db.club, m.gf]];
  return `<div class="board ${res(m)}"><small>${TYPES[m.type]} · ${esc(m.season)}${m.date ? ` · ${gDate(m.date)}` : ''} · ${home ? 'u siebie' : 'na wyjeździe'}${m.et ? ' · dogrywka' : ''}</small><div class="score"><span>${esc(l[0])}${crest(l[0])}</span><b>${l[1]} : ${r[1]}</b><span>${crest(r[0])}${esc(r[0])}</span></div></div>`;
}
// Oś czasu z zakładki „Wydarzenia” (tylko mecze z czytnika): nasze zdarzenia nad osią, rywala pod nią.
function timeline(m) {
  const ev = m.scr?.ev;
  if (!ev?.length) return '';
  const T = Math.max(len(m), ...ev.map(e => e.m)), X = e => 14 + (572 * Math.min(T, e.m)) / T, NAME = { g: 'gol', s: 'zmiana', y: 'żółta kartka', r: 'czerwona kartka' }, txt = e => `${e.m}${e.dod ? '+' + e.dod : ''}' ${NAME[e.t]}: ${e.n}${e.off ? ` za ${e.off}` : ''}`;
  const mark = e => { const x = r1(X(e)), y = e.me ? 26 : 54; return `<g data-t="${esc(txt(e))}" class="ev ${e.t} ${e.me ? 'me' : ''}"><path d="M${x},40V${y}"/>${e.t === 'g' ? `<circle cx="${x}" cy="${y}" r="8"/><circle class="in" cx="${x}" cy="${y}" r="3"/>` : e.t === 's' ? `<path class="ar" d="M${x - 5},${y + 2}l5,-6 5,6M${x - 5},${y + 7}l5,-6 5,6"/>` : `<rect x="${x - 4}" y="${y - 6}" width="8" height="12" rx="1.5"/>`}</g>`; };
  return `<section class="tline"><h4>Przebieg meczu</h4><svg viewBox="0 0 600 84" role="img" aria-label="${esc(ev.map(txt).join(', '))}"><path class="ax" d="M14,40H586"/>${[0, 45, 90, ...(T > 91 ? [120] : [])].filter(v => v <= T).map(v => `<text x="${r1(14 + (572 * v) / T)}" y="80">${v}'</text>`).join('')}${ev.map(mark).join('')}</svg>
    <ul class="facts evs">${ev.filter(e => e.t !== 's').map(e => `<li><b>${e.m}${e.dod ? '+' + e.dod : ''}'</b> <i class="evd ${e.me ? 'me' : ''}"></i>${esc(e.id ? P(e.id).name : e.n)} <span class="muted">${NAME[e.t]}${e.me ? '' : `, ${esc(m.opp)}`}</span></li>`).join('')}</ul></section>`;
}
function report(m) {
  const A = apps(m), b = A.find(x => x.id === mvp(A)), name = x => `<button class="link" data-act="player" data-id="${x.id}">${esc(P(x.id).name)}</button>`;
  const who = (k, l) => { const v = A.filter(x => x[k]).sort((x, y) => y[k] - x[k]); return `<div><h4>${l}</h4>${v.length ? `<ul class="facts">${v.map(x => `<li>${name(x)}${x[k] > 1 ? ` <b>×${x[k]}</b>` : ''}</li>`).join('')}</ul>` : '<p class="muted">—</p>'}</div>`; };
  const book = A.filter(x => x.yc || x.rc), st = cmpStats(m);
  return `${board(m)}<div class="rep2">${who('g', 'Strzelcy')}${who('a', 'Asysty')}<div><h4>MVP</h4>${b ? `<ul class="facts"><li>${name(b)} ${rBadge(b.r)}</li></ul>` : '<p class="muted">—</p>'}${book.length ? `<h4>Kartki</h4><ul class="facts">${book.map(x => `<li>${name(x)} ${cards(x)}</li>`).join('')}</ul>` : ''}</div></div>
    ${timeline(m)}${st ? `<div class="cmps"><div class="cmp-h"><span>${esc(db.club)}</span><span>${esc(m.opp)}</span></div>${st}</div>` : '<p class="muted">Brak statystyk drużynowych – dopiszesz je przez „Edytuj”.</p>'}
    <div class="dlg-actions"><button class="danger" data-act="delMatch" data-id="${m.id}">Usuń</button><button data-act="editMatch" data-id="${m.id}">Edytuj</button><button class="primary" data-act="match" data-id="${m.id}">Pełny raport</button></div>`;
}
function matchDialog(id) {
  const m = db.matches.find(x => x.id === id);
  if (!m) return;
  const A = apps(m).sort(order), best = mvp(A), end = len(m), stats = cmpStats(m);
  const rows = A.map(x => `<tr><td><span class="pos">${P(x.id).pos}</span>${mini(P(x.id))}<button class="link" data-act="player" data-id="${x.id}">${esc(P(x.id).name)}</button>${x.id === best ? ' <span class="star" title="Najwyższa ocena meczu">★</span>' : ''}</td>
    <td>${x.start ? '' : `<i class="sin">▲</i> ${x.on}' `}${x.off < end ? `<i class="sout">▼</i> ${x.off}'` : ''}</td><td class="num">${x.min}'</td><td class="num">${x.g || ''}</td><td class="num">${x.a || ''}</td><td>${cards(x)}</td><td class="num">${x.xg ? fx(x.xg, 2) : ''}</td><td class="num">${rBadge(x.r)}</td>${m.scr ? `<td>${m.ps[x.id]?.scr ? `<button data-act="perf" data-m="${m.id}" data-id="${x.id}">Szczegóły</button>` : ''}</td>` : ''}</tr>`).join('');
  openDlg(`<header class="dlg-h"><h3>Raport meczowy</h3><button class="x" data-act="close" aria-label="Zamknij">✕</button></header>
    ${board(m)}
    ${stats ? `<div class="cmps"><div class="cmp-h"><span>${esc(db.club)}</span><span>${esc(m.opp)}</span></div>${stats}</div>` : ''}
    <div class="scroll"><table class="t"><thead><tr><th>Zawodnik</th><th>Zmiany</th><th class="num">Min</th><th class="num">G</th><th class="num">A</th><th>Kartki</th><th class="num"><i class="nc">xG</i></th><th class="num">Ocena</th>${m.scr ? '<th></th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>
    ${timeline(m)}${teamStats(m)}
    <div class="dlg-actions"><button data-act="editMatch" data-id="${m.id}">Edytuj mecz</button><button class="danger" data-act="delMatch" data-id="${m.id}">Usuń</button></div>`);
}

// ---------- Zawodnicy ----------
// [klucz, nagłówek, wartość do sortowania, komórka (opcjonalnie), podpowiedź]
const COLS = [
  ['name', 'Zawodnik', s => s.p.name.toLowerCase(), s => `${mini(s.p)}<button class="link" data-act="player" data-id="${s.p.id}">${esc(s.p.name)}</button>${s.p.active ? '' : ' <span class="tag">odszedł</span>'}`],
  ['pos', 'Poz.', s => POS_IDX[s.p.pos] ?? 99, s => s.p.pos],
  ['age', 'Wiek', s => s.p.age],
  ['role', 'Rola', s => s.p.role, s => ROLES[s.p.role] || '?'],
  ['apps', 'Mecze', s => s.apps, s => `${s.apps} <small class="muted">(${s.starts})</small>`, 'Występy (w nawiasie: od pierwszej minuty)'],
  ['min', 'Minuty', s => s.min],
  ['share', '% minut', s => s.share, s => (s.apps ? pct(s.share) : '—'), 'Odsetek możliwych minut od pierwszego występu w wybranym zakresie'],
  ['g', 'G', s => s.g, null, 'Gole'],
  ['a', 'A', s => s.a, null, 'Asysty'],
  ['g90', 'G/90', s => s.g90, s => (s.min ? fx(s.g90, 2) : '—'), 'Gole na 90 minut'],
  ['ga90', 'G+A/90', s => s.ga90, s => (s.min ? fx(s.ga90, 2) : '—'), 'Gole + asysty na 90 minut'],
  ['xg', '<i class="nc">xG</i>', s => s.xg, s => fx(s.xg), 'Suma xG'],
  ['gxg', 'G−<i class="nc">xG</i>', s => s.g - s.xg, s => (s.apps ? sgn(s.g - s.xg) : '—'), 'Gole ponad xG (skuteczność)'],
  ['avgR', 'Ocena', s => s.avgR, s => rBadge(s.avgR), 'Średnia ocena meczowa'],
  ['form', 'Forma', s => s.form, formCell, 'Ostatnie 10 ocen; liczba = średnia z 5 ostatnich, strzałka = zmiana względem średniej'],
  ['cs', 'Cz. konta', s => s.cs, null, 'Czyste konta (min. 60 minut na boisku)'],
  ['motm', 'MVP', s => s.motm, null, 'Ile razy miał najwyższą ocenę w meczu'],
  ['cards', 'Kartki', s => s.yc + 3 * s.rc, s => `${s.yc} / ${s.rc}`, 'Żółte / czerwone'],
  ['value', 'Wartość', s => s.value, s => meter(s.value), 'Wartość dla klubu 0–100: ocena 55%, % minut 25%, liczby względem pozycji 20% (od 90 minut)'],
];
// Karta kolekcjonerska: złota od wartości 70, szkarłatna od 50.
const pCard = s => { const p = s.p, st = (v, l) => `<span><b>${v}</b>${l}</span>`; return `<button class="hcard ${s.value >= 70 ? 'gold' : s.value >= 50 ? 'red' : ''}${s.apps ? '' : ' idle'}" data-act="player" data-id="${p.id}"><span class="hc-in"><span class="hc-top"><b>${s.value ?? '—'}</b><i>${p.pos}</i>${p.ovr ? `<small>OVR ${p.ovr}</small>` : ''}</span>${crest()}${avatar(p, 'onc')}<strong>${esc(p.name)}</strong><span class="hc-st">${st(s.g, 'gole')}${st(s.a, 'asysty')}${st(fx(s.avgR), 'ocena')}${st(s.min, 'minuty')}</span><span class="hc-f">${s.rs.length > 1 ? spark(s.rs) : ''}<em>${ROLES[p.role] || ''}${p.active ? '' : ' · odszedł'}</em></span></span></button>`; };
const isNum = c => !['name', 'pos', 'role'].includes(c[0]);
function viewPlayers() {
  const ms = filtered(), S = playerStats(ms, db.players), list = Object.values(S).filter(s => s.apps || s.p.active);
  if (!list.length) return empty('Brak zawodników – dodaj ich w zakładce Kadra.', 'squad', 'Przejdź do kadry');
  const key = (COLS.find(c => c[0] === sort.key) || COLS.at(-1))[2];
  list.sort((a, b) => {
    const x = key(a), y = key(b);
    if (x == null || y == null) return x == null && y == null ? byPos(a.p, b.p) : x == null ? 1 : -1;
    return (x > y ? 1 : x < y ? -1 : 0) * sort.dir || byPos(a.p, b.p);
  });
  const modes = `<div class="fchips">${[['cards', 'Karty'], ['table', 'Tabela']].map(([k, l]) => `<button class="fchip${cardsOn === (k === 'cards') ? ' on' : ''}" data-act="mode" data-k="${k}" aria-pressed="${cardsOn === (k === 'cards')}">${l}</button>`).join('')}${cardsOn ? `<span class="muted">sortuj:</span>${[['value', 'Wartość'], ['avgR', 'Ocena'], ['form', 'Forma'], ['g', 'Gole'], ['a', 'Asysty'], ['min', 'Minuty']].map(([k, l]) => `<button class="fchip${sort.key === k ? ' on' : ''}" data-act="sortBy" data-k="${k}" aria-pressed="${sort.key === k}">${l}</button>`).join('')}` : ''}</div>`;
  if (cardsOn) return `${modes}<div class="hcards">${list.map(pCard).join('')}</div><section class="card"><h2>Mapa kadry ${SEP} minuty a ocena <small>linie: 50% minut i średnia kadry · kliknij zawodnika</small></h2>${squadScatter(list)}</section>`;
  const head = COLS.map(c => `<th class="${isNum(c) ? 'num' : ''}"${c[4] ? ` title="${esc(c[4])}"` : ''}><button class="th${sort.key === c[0] ? ' on' : ''}" data-act="sort" data-k="${c[0]}">${c[1]}${sort.key === c[0] ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('');
  const rows = list.map(s => `<tr class="${s.apps ? '' : 'idle'}">${COLS.map(c => `<td class="${isNum(c) ? 'num' : ''}">${c[3] ? c[3](s) : c[2](s) ?? '—'}</td>`).join('')}</tr>`).join('');
  return `${modes}<section class="card"><h2>Lista zawodników ${SEP} sezon <small>${nM(ms.length)} w zakresie · kliknij nagłówek, żeby sortować</small></h2><div class="scroll"><table class="t players"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></section>
  <section class="card"><h2>Mapa kadry ${SEP} minuty a ocena <small>% minut a średnia ocena · linie: 50% minut i średnia kadry · kliknij zawodnika</small></h2>${squadScatter(list)}</section>`;
}
function playerDialog(id) {
  const p = P(id), ms = filtered(), s = playerStats(ms, db.players)[id], t = team(ms), rc = roleCheck(p, db.matches);
  if (!s) return;
  const head = `<header class="dlg-h"><div class="withf">${avatar(p, 'lg')}<div><h3>${esc(p.name)}</h3><span class="muted">${p.pos} · ${POS.find(x => x[0] === p.pos)?.[1] || ''} · ${p.age ? `${p.age} ${plural(p.age, 'rok', 'lata', 'lat')}` : 'wiek ?'} · rola: ${ROLES[p.role]}${p.ovr ? ` · OVR ${p.ovr}` : ''}${p.active ? '' : ' · odszedł z klubu'}</span><br><button data-act="duelWith" data-id="${p.id}">Pojedynek z innym</button></div></div><button class="x" data-act="close" aria-label="Zamknij">✕</button></header>`;
  const role = rc ? `<p class="callout">${rc.low ? '<span class="warn-ic">⚠</span>' : '<span class="trend up">✓</span>'} Czas gry w ostatnich ${nM(rc.n)} o punkty: <b>${pct(rc.share)}</b>. Rola <b>${ROLES[p.role]}</b> oczekuje ok. ${pct(rc.need)}+${rc.low ? ' – ryzyko spadku morale.' : '.'}</p>` : '';
  if (!s.apps) return openDlg(head + role + '<p class="muted">Brak występów w wybranym zakresie (sezon / rozgrywki).</p>');
  const labels = ms.map(mLabel), log = i => s.log[i];
  const teamR = avg(ms.flatMap(m => apps(m).map(x => x.r))), teamGoals = sum(ms.filter((m, i) => log(i)), m => m.gf), without = t.n - s.starts;
  const tiles = [
    tile('Wartość dla klubu', s.value ?? '—', s.value == null ? 'potrzeba min. 90 minut' : `ocena ${Math.round(s.vq * 100)} · minuty ${Math.round(s.vu * 100)} · liczby ${Math.round(s.vc * 100)}`),
    tile('Mecze', s.apps, `${s.starts} od pierwszej minuty`),
    tile('Minuty', s.min, `${pct(s.share)} możliwych`),
    tile('Gole / asysty', `${s.g} / ${s.a}`, `${fx(s.ga90, 2)} G+A na 90 min`),
    tile('<i class="nc">xG</i>', fx(s.xg), `gole − xG: ${sgn(s.g - s.xg)}`),
    tile('Średnia ocena', fx(s.avgR), `średnia drużyny ${fx(teamR)}`),
    tile('Forma', fx(s.form), 'średnia 5 ostatnich ocen'),
    tile('MVP / czyste konta', `${s.motm} / ${s.cs}`),
    tile('Kartki', `${s.yc} / ${s.rc}`, 'żółte / czerwone'),
  ].join('');
  const impact = `<ul class="facts">
    <li>Gdy zaczyna mecz: <b>${fx(s.starts ? s.stP / s.starts : null, 2)} pkt/mecz</b> <span class="muted">(${nM(s.starts)})</span></li>
    <li>Gdy nie zaczyna: <b>${fx(without ? (t.pts - s.stP) / without : null, 2)} pkt/mecz</b> <span class="muted">(${nM(without)})</span></li>
    <li>Udział w golach drużyny: <b>${teamGoals ? pct((s.g + s.a) / teamGoals) : '—'}</b> <span class="muted">(G+A w meczach, w których grał)</span></li>
    <li>Minut na gola lub asystę: <b>${s.g + s.a ? Math.round(s.min / (s.g + s.a)) : '—'}</b></li></ul>`;
  const rData = ms.map((m, i) => log(i)?.r ?? null), rr = roll(s.rs);
  let k = 0;
  const rRoll = rData.map(v => (v == null ? null : rr[k++])), [lo, hi] = range(rData, 5, 9);
  const cR = chart({ w: 900, h: 200, labels, min: lo, max: hi, step: 1, title: 'Oceny meczowe',
    series: [{ name: 'Ocena', data: rData, color: C.s1, dots: true }, { name: 'Średnia z 5 występów', data: rRoll, color: C.ink, fmt: v => fx(v, 2) }] });
  const cM = chart({ w: 900, h: 150, labels, min: 0, max: ms.some(m => m.et) ? 120 : 90, step: 30, title: 'Minuty w meczach',
    series: [{ name: 'Minuty', type: 'bar', color: C.s1, data: ms.map((m, i) => log(i)?.min ?? null), colors: ms.map((m, i) => (log(i)?.start ? C.s1 : C.s2)),
      tips: ms.map((m, i) => (log(i) ? `${log(i).min}' ${log(i).start ? 'od pierwszej minuty' : `z ławki od ${log(i).on}'`}` : 'nie grał')) }],
    legendItems: [{ name: 'od pierwszej minuty', color: C.s1, type: 'bar' }, { name: 'z ławki', color: C.s2, type: 'bar' }] });
  const cG = s.g + s.a + s.xg > 0 ? chart({ w: 900, h: 150, labels, step: 1, title: 'Gole, asysty i xG', series: [
    { name: 'Gole', type: 'bar', color: C.s1, data: ms.map((m, i) => log(i)?.g ?? null), fmt: v => fx(v, 0) },
    { name: 'Asysty', type: 'bar', color: C.s2, data: ms.map((m, i) => log(i)?.a ?? null), fmt: v => fx(v, 0) },
    { name: 'xG', color: C.ink, dots: true, data: ms.map((m, i) => log(i)?.xg ?? null), fmt: v => fx(v, 2) }] }) : '';
  const comp = Object.entries(TYPES).map(([key, l]) => {
    const x = playerStats(ms.filter(m => m.type === key), [p])[id];
    return x.apps ? `<tr><td>${l}</td><td class="num">${x.apps}</td><td class="num">${x.min}</td><td class="num">${x.g}</td><td class="num">${x.a}</td><td class="num">${fx(x.ga90, 2)}</td><td class="num">${rBadge(x.avgR)}</td></tr>` : '';
  }).join('');
  const rows = ms.map((m, i) => [m, log(i)]).filter(([, x]) => x).reverse().map(([m, x]) => `<tr><td><button class="link" data-act="match" data-id="${m.id}">${esc(mLabel(m))}</button> <span class="muted">${TYPES[m.type]}</span></td><td class="num">${x.min}'${x.start ? '' : ' <small class="muted">(z ławki)</small>'}</td><td class="num">${x.g || ''}</td><td class="num">${x.a || ''}</td><td>${cards(x)}</td><td class="num">${x.xg ? fx(x.xg, 2) : ''}</td><td class="num">${rBadge(x.r)}${x.motm ? ' <span class="star" title="Najwyższa ocena meczu">★</span>' : ''}</td></tr>`).join('');
  openDlg(`${head}<div class="prof">${radar(s, Object.values(playerStats(ms, db.players)).filter(x => x.apps))}<div class="tiles">${tiles}</div></div>${role}
    <section><h2>Wpływ na wyniki</h2>${impact}</section>
    ${detailStats(ms, id)}
    <section><h2>Oceny <small>forma = średnia z 5 ostatnich występów</small></h2>${cR}</section>
    <section><h2>Minuty</h2>${cM}</section>
    ${cG ? `<section><h2>Gole, asysty i <i class="nc">xG</i></h2>${cG}</section>` : ''}
    <section><h2>Wg rozgrywek</h2><table class="t"><thead><tr><th></th><th class="num">Mecze</th><th class="num">Minuty</th><th class="num">G</th><th class="num">A</th><th class="num">G+A/90</th><th class="num">Ocena</th></tr></thead><tbody>${comp}</tbody></table></section>
    <section><h2>Mecze</h2><div class="scroll"><table class="t"><thead><tr><th>Mecz</th><th class="num">Min</th><th class="num">G</th><th class="num">A</th><th>Kartki</th><th class="num"><i class="nc">xG</i></th><th class="num">Ocena</th></tr></thead><tbody>${rows}</tbody></table></div></section>`);
}

// ---------- Kadra ----------
function viewSquad() {
  const cnt = {};
  for (const m of db.matches) for (const x of apps(m)) cnt[x.id] = (cnt[x.id] || 0) + 1;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${l}</option>`).join('');
  const posFull = POS.map(p => [p[0], `${p[0]} – ${p[1]}`]), posShort = POS.map(p => [p[0], p[0]]), roles = ROLES.slice(1).map((r, i) => [i + 1, `${i + 1}. ${r}`]);
  const rows = [...db.players].sort((a, b) => b.active - a.active || byPos(a, b)).map(p => `<tr data-id="${p.id}" class="${p.active ? '' : 'gone'}">
    <td><input data-pf="name" value="${esc(p.name)}" aria-label="Imię i nazwisko"></td>
    <td><select data-pf="pos" aria-label="Pozycja">${opts(posShort, p.pos)}</select></td>
    <td><input type="number" min="14" max="50" data-pf="age" value="${p.age ?? ''}" aria-label="Wiek" style="width:70px"></td>
    <td><select data-pf="role" aria-label="Rola">${opts(roles, p.role)}</select></td>
    <td class="num">${cnt[p.id] || 0}</td>
    <td class="acts"><button data-act="toggleActive">${p.active ? 'Odszedł z klubu' : 'Przywróć'}</button>${cnt[p.id] ? '' : '<button class="danger" data-act="delPlayer">Usuń</button>'}</td></tr>`).join('');
  const backup = db.backup?.at ? new Date(db.backup.at).toLocaleString('pl-PL') : 'nigdy';
  return `<div class="grid2">
    <section class="card"><h2>Dodaj zawodnika</h2><div class="form-grid">
      <label class="fld"><span>Imię i nazwisko</span><input id="npName" placeholder="Enter = dodaj"></label>
      <label class="fld"><span>Pozycja</span><select id="npPos">${opts(posFull, 'CM')}</select></label>
      <label class="fld"><span>Wiek</span><input id="npAge" type="number" min="14" max="50"></label>
      <label class="fld"><span>Rola w zespole</span><select id="npRole">${opts(roles, 3)}</select></label>
    </div><div class="form-actions"><button class="primary" data-act="addPlayer">Dodaj</button><button data-act="roster">Wczytaj z players.js</button><button data-act="ageUp">Nowy sezon: wiek +1</button></div></section>
    <section class="card"><h2>Klub i dane</h2>
      <label class="fld"><span>Nazwa klubu</span><input id="clubName" value="${esc(db.club)}"></label>
      <p class="note">Dane zapisują się w tej przeglądarce na tym komputerze. Ostatnia kopia zapasowa: <b>${backup}</b>.</p>
      <div class="form-actions"><button data-act="export">Eksportuj kopię (.json)</button><button data-act="import">Importuj kopię</button></div>
      <p class="note">FC 24 na PC: mecze, składy, gole i oceny wczytasz prosto z zapisu kariery – najnowszy plik <b>ManagerCareer…</b> z folderu <b>Dokumenty\\FC 24\\settings</b>. Plik gry jest tylko czytany.</p>
      <div class="form-actions"><button class="primary" data-act="pickSave">Wczytaj z zapisu gry</button></div></section>
  </div>
  <section class="card"><h2>Kadra <small>${db.players.filter(p => p.active).length} aktywnych · zmiany zapisują się od razu · zawodnika z występami nie da się usunąć, tylko oznaczyć, że odszedł</small></h2>
    ${rows ? `<div class="scroll"><table class="t squad"><thead><tr><th>Zawodnik</th><th>Poz.</th><th>Wiek</th><th>Rola</th><th class="num">Mecze</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Pusto. Dodaj zawodników powyżej albo wpisz ich w players.js.</p>'}
  </section>`;
}
function addPlayer() {
  const name = $('#npName').value.trim();
  if (!name) return flash('Wpisz imię i nazwisko.');
  if (db.players.some(p => p.name.toLowerCase() === name.toLowerCase()) && !confirm('Zawodnik o takim imieniu i nazwisku już jest. Dodać drugiego?')) return;
  db.players.push({ id: uid(), name, pos: $('#npPos').value, age: int($('#npAge').value) || null, role: +$('#npRole').value, active: true, added: Date.now() });
  persist(); render(); flash(`Dodano: ${name}`);
  $('#npName').focus();
}
function exportData() {
  db.backup = { at: Date.now(), n: db.matches.length };
  if (!persist()) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }));
  a.download = `fc-tracker-kopia-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  render();
}
async function importData(file) {
  try {
    const d = JSON.parse(await file.text());
    if (!Array.isArray(d.players) || !Array.isArray(d.matches) || !d.matches.every(m => Array.isArray(m.starters) && Array.isArray(m.subs) && m.ps)) throw new Error('to nie jest kopia FC Career Tracker');
    if (!confirm(`Zastąpić obecne dane (${db.players.length} zawodników, ${nM(db.matches.length)}) danymi z pliku (${d.players.length} zawodników, ${nM(d.matches.length)})?`)) return;
    db = d;
    db.club ??= 'Mój klub';
    if (!persist()) return;
    dropDraft();
    F.season = db.matches.at(-1)?.season ?? 'all';
    render(); flash('Wczytano kopię zapasową.');
  } catch (e) { alert('Nie udało się wczytać pliku: ' + e.message); }
}
function ageUp() {
  if (!confirm('Nowy sezon: zwiększyć wiek wszystkich aktywnych zawodników o 1 rok?')) return;
  db.players.forEach(p => { if (p.active && p.age) p.age++; });
  persist(); render(); flash('Wiek zaktualizowany.');
}

// ---------- import z zapisu gry (save.js) ----------
let imp = null; // { save, pairs, map } – otwarty podgląd importu
const gDate = d => `${d % 100}.${String(Math.floor(d / 100) % 100).padStart(2, '0')}.${Math.floor(d / 10000)}`;
async function openSave(file) {
  try {
    const save = parseSave(await file.arrayBuffer()), pairs = pairGames(save, db.matches);
    imp = { save, pairs, map: mapPlayers(pairs, db.players) };
    saveDialog();
  } catch (e) { alert('Nie udało się odczytać zapisu gry: ' + e.message); }
}
function saveDialog() {
  const { save, pairs, map } = imp, fresh = save.games.filter(g => !pairs.has(g)), cmp = compareSave(save, pairs, map);
  const name = id => esc(P(id).name), free = db.players.filter(p => !Object.values(map).includes(p.id)).sort(byPos);
  const lost = [...new Set(save.games.flatMap(g => g.log).map(e => e.pid))].filter(pid => !map[pid]);
  const rows = fresh.map(g => `<tr><td><input type="checkbox" data-imp="${save.games.indexOf(g)}"${g.log.length >= 11 ? ' checked' : ''} aria-label="Importuj mecz: ${esc(g.opp)}"></td><td>${gDate(g.date)}</td><td><span class="badge">${TYPES[g.type]}</span></td><td>${esc(g.opp)}</td><td>${g.venue === 'A' ? 'wyjazd' : 'dom'}</td><td class="num"><b>${g.gf}:${g.ga}</b></td><td>${g.log.length >= 11 ? `skład, minuty, gole i oceny (${g.log.length})` : '<span class="warn-ic">⚠</span> tylko wynik'}</td></tr>`).join('');
  const who = lost.map(pid => {
    const seen = save.games.flatMap(g => g.log.filter(e => e.pid === pid).map(e => `${g.opp}: ${e.pos}, ocena ${fx(e.r)}`));
    return `<tr><td>${esc(save.names[pid] || `Zawodnik ${pid}`)}<br><small class="muted">${esc(seen.slice(-2).join(' · '))}</small></td><td><select data-who="${pid}" aria-label="Kto to jest?"><option value="">wybierz…</option><option value="new"${free.length ? '' : ' selected'}>+ dodaj do kadry</option><option value="skip">pomiń</option>${free.map(p => `<option value="${p.id}">${p.pos} ${esc(p.name)}</option>`).join('')}</select></td></tr>`;
  }).join('');
  const K = { apps: 'występy', g: 'gole', a: 'asysty', yc: 'żółte kartki', rc: 'czerwone kartki' };
  const diff = [
    ...cmp.sums.map(x => [name(x.id), `${TYPES[x.type]} – ${K[x.k]} w sezonie`, x.app, x.game]),
    ...cmp.minutes.map(x => [name(x.id), `${esc(mLabel(x.m))} – minuty`, x.app, x.game]),
    ...cmp.ratings.map(x => [name(x.id), `${esc(mLabel(x.m))} – ocena`, fx(x.app), fx(x.game)]),
  ].map(([a, b, c, d]) => `<tr><td>${a}</td><td>${b}</td><td class="num">${c}</td><td class="num"><b>${d}</b></td></tr>`).join('');
  const strange = !pairs.size && db.matches.some(m => m.season === save.season);
  openDlg(`<header class="dlg-h"><div><h3>Zapis gry: ${esc(save.club)}</h3><span class="muted">sezon ${esc(save.season)} · stan na ${gDate(save.date)} · ${nM(save.games.length)} w zapisie, ${pairs.size} już w aplikacji</span></div><button class="x" data-act="close" aria-label="Zamknij">✕</button></header>
    ${strange ? '<p class="callout"><span class="warn-ic">⚠</span> Żaden mecz z tego sezonu nie pasuje do wpisanych – sprawdź, czy to zapis właściwej kariery.</p>' : ''}
    <section><h2>Nowe mecze</h2>${rows ? `<div class="scroll"><table class="t"><thead><tr><th></th><th>Data</th><th>Rozgrywki</th><th>Rywal</th><th>Miejsce</th><th class="num">Wynik</th><th>Co jest w zapisie</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">Składy i oceny gra trzyma tylko dla 5 ostatnich meczów w każdych rozgrywkach. Posiadania, strzałów i xG w zapisie nie ma – wpiszesz je przez „Edytuj”.</p>` : '<p class="muted">Wszystkie mecze z zapisu masz już w aplikacji.</p>'}</section>
    ${who ? `<section><h2>Kto to jest? <small>nie udało się dopasować samemu</small></h2><table class="t"><tbody>${who}</tbody></table></section>` : ''}
    <section><h2>Różnice w Twoich wpisach <small>import niczego tu nie zmienia</small></h2>${diff ? `<div class="scroll"><table class="t"><thead><tr><th>Zawodnik</th><th>Co</th><th class="num">U Ciebie</th><th class="num">W grze</th></tr></thead><tbody>${diff}</tbody></table></div>` : '<p class="muted">Brak różnic w porównywalnych danych.</p>'}</section>
    <div class="dlg-actions"><button class="primary" data-act="importSave">${rows ? 'Importuj zaznaczone' : 'Zapamiętaj powiązania'}</button><button data-act="close">Anuluj</button></div>`);
}
function importSave() {
  const { save, pairs } = imp, map = { ...imp.map }, who = [...document.querySelectorAll('[data-who]')];
  if (who.some(s => !s.value)) return flash('Wskaż, kim są niedopasowani zawodnicy (albo wybierz „pomiń”).');
  const picked = who.map(s => s.value).filter(v => v !== 'new' && v !== 'skip');
  if (new Set(picked).size !== picked.length) return flash('Ten sam zawodnik jest wybrany dwa razy.');
  const before = JSON.stringify(db), games = [...document.querySelectorAll('[data-imp]:checked')].map(c => save.games[c.dataset.imp]);
  for (const s of who) {
    const pid = s.dataset.who;
    if (s.value === 'new') {
      const id = uid(), pos = save.games.flatMap(g => g.log).findLast(e => e.pid === +pid).pos;
      db.players.push({ id, name: save.names[pid] || `Zawodnik ${pid}`, pos, age: null, role: 3, active: true, added: Date.now() });
      map[pid] = id;
    } else if (s.value !== 'skip') map[pid] = s.value;
  }
  const r = applyImport(save, pairs, map, games, before);
  if (!r) return;
  imp = null; $('#dlg').close(); F.season = save.season; go('hist');
  flash(r.fresh.size ? `Zaimportowano ${nM(r.fresh.size)} ✓` : 'Powiązania z grą zapisane ✓');
  if (r.open.size) alert('Uzupełnij ręcznie asysty i kartki (gra podaje tylko sumy sezonu, a z nich nie da się ich tu jednoznacznie przypisać):\n\n' + [...r.open].map(g => `• ${g.opp} ${g.gf}:${g.ga} (${gDate(g.date)})`).join('\n'));
}
// Dopisuje mecze z zapisu gry do bazy; before = stan do przywrócenia, gdyby zapis się nie udał (wtedy zwraca null).
function applyImport(save, pairs, map, games, before) {
  for (const [pid, id] of Object.entries(map)) { const p = db.players.find(x => x.id === id); if (p) p.gid = +pid; }
  for (const [g, m] of pairs) { m.date = g.date; m.comp = g.comp; }
  const fresh = new Map(games.map(g => [g, { id: uid(), created: Date.now(), ...buildMatch(g, map, save.season) }]));
  const open = fillFromTotals(save, fresh, pairs, map, db.snap);
  for (const m of fresh.values()) {
    const i = db.matches.findIndex(x => x.date > m.date);
    if (i < 0) db.matches.push(m); else { m.created = db.matches[i].created - 1; db.matches.splice(i, 0, m); }
  }
  // Punkt odniesienia dla asyst i kartek przesuwamy tylko wtedy, gdy żaden mecz nie został pominięty.
  if (save.games.length === pairs.size + fresh.size && save.date >= (db.snap?.date || 0)) db.snap = snapshot(save);
  if (!persist()) { db = JSON.parse(before); return null; }
  if (draft.id === null && !dirty()) dropDraft();
  return { fresh, open };
}

// ---------- okno, podpowiedzi, komunikaty ----------
function openDlg(html) {
  hideTip();
  $('#dlgBody').innerHTML = html;
  const d = $('#dlg');
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
// Otwarty <dialog> leży w warstwie „top layer” – podpowiedź i komunikat muszą być w nim, żeby były widoczne.
const host = el => { const h = $('#dlg').open ? $('#dlg') : document.body; if (el.parentElement !== h) h.append(el); return el; };
let hoverSvg = null, toastT;
function showTip(html, x, y) {
  const t = host($('#tip'));
  t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = (x + 16 + w > innerWidth ? x - 16 - w : x + 16) + 'px';
  t.style.top = Math.min(innerHeight - h - 8, Math.max(8, y - h / 2)) + 'px';
}
function hideTip() {
  $('#tip').hidden = true;
  if (hoverSvg) { hoverSvg.querySelector('.xh').style.opacity = 0; hoverSvg = null; }
}
function chartHover(svg, cx, i, cy) {
  const d = svg._d || (svg._d = JSON.parse(svg.dataset.tip)), r = svg.getBoundingClientRect(), k = r.width / d.W;
  if (i == null) i = Math.floor(((cx - r.left) / k - d.L) / d.bw);
  i = Math.max(0, Math.min(d.n - 1, i));
  if (hoverSvg && hoverSvg !== svg) hideTip();
  hoverSvg = svg; svg._i = i;
  const x = d.L + d.bw * (i + 0.5), xh = svg.querySelector('.xh');
  xh.setAttribute('x1', x); xh.setAttribute('x2', x); xh.style.opacity = 1;
  showTip(`<b>${i + 1}. ${esc(d.labels[i])}</b>${d.s.map(s => `<div><i style="background:${s.c}"></i><strong>${esc(s.v[i] ?? '—')}</strong>${esc(s.name)}</div>`).join('')}`, r.left + x * k, cy ?? r.top + r.height / 3);
}
function flash(msg) {
  const t = host($('#toast'));
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 3000);
}

// ---------- zdarzenia ----------
const ACT = {
  tab: el => go(el.dataset.tab),
  starter: el => toggleStarter(el.dataset.id),
  copyLast, addSub, saveMatch, addPlayer, ageUp,
  delSub: el => { draft.subs.splice(+el.dataset.i, 1); saveDraft(); render(); },
  resetForm: () => { if (dirty() && !confirm(draft.id ? 'Porzucić zmiany w tym meczu?' : 'Wyczyścić formularz?')) return; dropDraft(); render(); },
  match: el => matchDialog(el.dataset.id),
  comp: el => { F.comp = el.dataset.k; render(); },
  rank: el => { rank = el.dataset.k; render(); },
  duelWith: el => { duel = [el.dataset.id]; $('#dlg').close(); go('duel'); },
  mode: el => { cardsOn = el.dataset.k === 'cards'; render(); },
  sortBy: el => { sort = { key: el.dataset.k, dir: -1 }; render(); },
  star: el => { star = el.dataset.id; render(); countUp($('.hud-star')); },
  pick: el => { if (innerWidth <= 1360) return matchDialog(el.dataset.id); pick = el.dataset.id; render(); },
  player: el => playerDialog(el.dataset.id),
  editMatch: el => editMatch(el.dataset.id),
  delMatch: el => delMatch(el.dataset.id),
  sort: el => { const k = el.dataset.k; sort = sort.key === k ? { key: k, dir: -sort.dir } : { key: k, dir: ['name', 'pos', 'role', 'age'].includes(k) ? 1 : -1 }; render(); },
  export: exportData,
  import: () => $('#importFile').click(),
  pickSave: () => $('#saveFile').click(), importSave,
  roster: () => { importRoster(false); render(); },
  toggleActive: el => { const p = P(el.closest('tr').dataset.id); p.active = !p.active; persist(); render(); },
  delPlayer: el => {
    const id = el.closest('tr').dataset.id;
    if (!confirm(`Usunąć ${P(id).name} z kadry?`)) return;
    db.players = db.players.filter(p => p.id !== id);
    draft.starters = draft.starters.filter(x => x !== id);
    draft.subs = draft.subs.filter(s => s.off !== id && s.on !== id);
    saveDraft(); persist(); render();
  },
  close: () => $('#dlg').close(),
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el); });
document.addEventListener('input', e => {
  const el = e.target, d = el.dataset;
  if (d.f) { draft[d.f] = el.type === 'checkbox' ? el.checked : el.value; saveDraft(); refreshForm(); }
  else if (d.ps) {
    const p = (draft.ps[el.closest('tr').dataset.id] ??= {});
    p[d.ps] = el.type === 'checkbox' ? el.checked : el.value;
    if (d.ps === 'rc') { const mi = el.parentElement.querySelector('[data-ps="rcMin"]'); mi.disabled = !el.checked; if (el.checked) mi.focus(); }
    saveDraft(); refreshForm();
  }
});
document.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (d.filter) { F[d.filter] = el.value; render(); }
  else if (d.duel) { duel[d.duel] = el.value; render(); }
  else if (d.pf) {
    const p = P(el.closest('tr').dataset.id);
    p[d.pf] = d.pf === 'name' ? el.value.trim() || p.name : d.pf === 'pos' ? el.value : int(el.value) || null;
    persist();
  } else if (el.id === 'clubName') { db.club = el.value.trim() || 'Mój klub'; persist(); crestMemo.clear(); $('#club').textContent = db.club; $('#crest').innerHTML = crest(); }
  else if (el.id === 'importFile' && el.files[0]) { importData(el.files[0]); el.value = ''; }
  else if (el.id === 'saveFile' && el.files[0]) { openSave(el.files[0]); el.value = ''; }
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter') {
    if (el.id === 'subMin') addSub();
    else if (el.id === 'npName' || el.id === 'npAge') addPlayer();
    else if (el.matches?.('g[data-act]')) ACT[el.dataset.act](el);
  }
  const svg = el.closest?.('svg[data-tip]');
  if (svg && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); chartHover(svg, null, (svg._i ?? -1) + (e.key === 'ArrowRight' ? 1 : -1)); }
});
document.addEventListener('pointermove', e => {
  const svg = e.target.closest?.('svg[data-tip]');
  if (svg) return chartHover(svg, e.clientX, null, e.clientY);
  const t = e.target.closest?.('[data-t]');
  if (t) return showTip(esc(t.dataset.t), e.clientX, e.clientY);
  if (!$('#tip').hidden) hideTip();
});
document.addEventListener('focusin', e => {
  const el = e.target;
  if (el.matches?.('input[type=number], input[inputmode]')) el.select();
  if (el.matches?.('svg[data-tip]')) chartHover(el, null, el._i ?? 0);
  else if (el.dataset?.t) { const r = el.getBoundingClientRect(); showTip(esc(el.dataset.t), r.right, r.top + r.height / 2); }
});
document.addEventListener('focusout', hideTip);
document.addEventListener('scroll', hideTip, true);

// ---------- start ----------
let db = load();
if (!db.players.length) importRoster(true);
let draft = loadDraft(), tab = 'dash', sort = { key: 'value', dir: -1 }, star = null, rank = 'g', pick = null, duel = [], cardsOn = true; // star = zawodnik na pulpicie, pick = mecz w raporcie
const F = { season: db.matches.at(-1)?.season ?? 'all', comp: 'all' };
$('#dlg').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#dlg').addEventListener('close', hideTip);
navigator.storage?.persist?.().catch(() => {}); // prośba, by przeglądarka nie czyściła danych przy braku miejsca
render();
if (db.matches.length) boot(crest(), [`${nM(db.matches.length)} w bazie`, `${db.players.length} ${plural(db.players.length, 'zawodnik', 'zawodników', 'zawodników')}`, `sezon ${esc(db.matches.at(-1).season)}`]);
countUp($('#view'));
document.fonts?.ready.then(() => orbitDraw()); // podpisy na orbicie właściwą czcionką
