// Logika statystyk (bez DOM) – używana przez app.js w przeglądarce i test.js w Node.
const POS = [ // [kod, nazwa, formacja]
  ['GK', 'Bramkarz', 'BR'],
  ['RB', 'Prawy obrońca', 'OBR'], ['CB', 'Środkowy obrońca', 'OBR'], ['LB', 'Lewy obrońca', 'OBR'],
  ['RWB', 'Prawy wahadłowy', 'OBR'], ['LWB', 'Lewy wahadłowy', 'OBR'],
  ['CDM', 'Defensywny pomocnik', 'POM'], ['CM', 'Środkowy pomocnik', 'POM'], ['CAM', 'Ofensywny pomocnik', 'POM'],
  ['RM', 'Prawy pomocnik', 'POM'], ['LM', 'Lewy pomocnik', 'POM'],
  ['RW', 'Prawy skrzydłowy', 'NAP'], ['LW', 'Lewy skrzydłowy', 'NAP'], ['CF', 'Cofnięty napastnik', 'NAP'], ['ST', 'Napastnik', 'NAP'],
];
const GROUP = Object.fromEntries(POS.map(p => [p[0], p[2]]));
const POS_IDX = Object.fromEntries(POS.map((p, i) => [p[0], i]));
const ROLES = [null, 'Kluczowy', 'Ważny', 'Rotacyjny', 'Sporadyczny', 'Perspektywiczny'];
// shortcut: progi czasu gry dla ról są szacunkowe (gra ich nie podaje) – popraw, jeśli morale w grze zachowuje się inaczej.
const ROLE_MIN = [null, 0.7, 0.5, 0.3, 0.1, 0.1];
const TYPES = { league: 'Liga', ucl: 'Liga Mistrzów', cup: 'Puchar', friendly: 'Towarzyski' };

const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const clamp = v => Math.min(1, Math.max(0, v));
const len = m => (m.et ? 120 : 90);
const res = m => (m.gf > m.ga ? 'W' : m.gf < m.ga ? 'L' : 'D');
const pts = m => ({ W: 3, D: 1, L: 0 })[res(m)];
const roll = (a, k = 5) => a.map((_, i) => avg(a.slice(Math.max(0, i - k + 1), i + 1)));
const cum = a => { let s = 0; return a.map(v => (s += v || 0)); };

// Występy w meczu. Minuty wynikają ze składu, zmian (minuta zmiany) i czerwonych kartek.
function apps(m) {
  const end = len(m), t = {};
  for (const id of m.starters) t[id] = { start: true, on: 0, off: end };
  for (const s of [...m.subs].sort((a, b) => a.min - b.min)) {
    if (t[s.off]) t[s.off].off = Math.min(t[s.off].off, s.min);
    if (s.on && !t[s.on]) t[s.on] = { start: false, on: s.min, off: end };
  }
  return Object.entries(t).map(([id, x]) => {
    const p = m.ps[id] || {}, rm = num(p.rcMin);
    const off = p.rc && rm > 0 ? Math.min(x.off, rm) : x.off;
    return { id, start: x.start, on: x.on, off, min: Math.max(0, off - x.on),
      g: num(p.g) || 0, a: num(p.a) || 0, yc: num(p.yc) || 0, rc: p.rc ? 1 : 0, xg: num(p.xg) || 0, r: num(p.r) };
  });
}

// Zawodnik meczu = najwyższa ocena (remis rozstrzyga G+A).
const mvp = A => A.filter(x => x.r != null).sort((x, y) => y.r - x.r || (y.g + y.a) - (x.g + x.a))[0]?.id;

function team(ms) {
  const s = { n: ms.length, W: 0, D: 0, L: 0, gf: 0, ga: 0, pts: 0, cs: 0 };
  for (const m of ms) { s[res(m)]++; s.gf += m.gf; s.ga += m.ga; s.pts += pts(m); if (!m.ga) s.cs++; }
  s.ppg = s.n ? s.pts / s.n : null;
  for (const k of ['poss', 'xg', 'xga', 'sh', 'sha']) s[k] = avg(ms.map(m => m[k]));
  return s;
}

function streaks(ms) {
  let w = 0, u = 0, bestWin = 0, bestUnbeaten = 0, lastN = 0;
  for (const m of ms) {
    w = res(m) === 'W' ? w + 1 : 0; u = res(m) !== 'L' ? u + 1 : 0;
    bestWin = Math.max(bestWin, w); bestUnbeaten = Math.max(bestUnbeaten, u);
  }
  const last = ms.length ? res(ms[ms.length - 1]) : null;
  while (lastN < ms.length && res(ms[ms.length - 1 - lastN]) === last) lastN++;
  return { bestWin, bestUnbeaten, unbeaten: u, last, lastN };
}

// „Liczby” w indeksie wartości: G+A/90 względem normy formacji; obrońcy i bramkarze także za czyste konta.
const CONTRIB = {
  BR: s => clamp(s.csRate / 0.5),
  OBR: s => 0.6 * clamp(s.csRate / 0.5) + 0.4 * clamp(s.ga90 / 0.2),
  POM: s => clamp(s.ga90 / 0.5),
  NAP: s => clamp(s.ga90 / 0.8),
};

function playerStats(ms, players) {
  const S = {};
  for (const p of players) S[p.id] = { p, apps: 0, starts: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0, xg: 0, rs: [], cs: 0, n60: 0, motm: 0, hat: 0, stP: 0, first: -1, log: [] };
  ms.forEach((m, i) => {
    const A = apps(m), best = mvp(A);
    for (const x of A) {
      const s = S[x.id];
      if (!s) continue;
      if (s.first < 0) s.first = i;
      s.apps++; s.min += x.min; s.g += x.g; s.a += x.a; s.yc += x.yc; s.rc += x.rc; s.xg += x.xg;
      if (x.start) { s.starts++; s.stP += pts(m); }
      if (x.r != null) s.rs.push(x.r);
      if (x.min >= 60) { s.n60++; if (!m.ga) s.cs++; }
      if (best === x.id) s.motm++;
      if (x.g >= 3) s.hat++;
      s.log[i] = { ...x, motm: best === x.id };
    }
  });
  for (const s of Object.values(S)) {
    const p90 = v => (s.min ? (v * 90) / s.min : 0);
    s.g90 = p90(s.g); s.a90 = p90(s.a); s.ga90 = p90(s.g + s.a); s.xg90 = p90(s.xg);
    s.avgR = avg(s.rs); s.form = avg(s.rs.slice(-5));
    s.formDelta = s.rs.length >= 3 ? s.form - s.avgR : null;
    s.csRate = s.n60 ? s.cs / s.n60 : 0;
    const avail = s.first < 0 ? 0 : ms.slice(s.first).reduce((t, m) => t + len(m), 0);
    s.share = avail ? s.min / avail : 0;
    s.value = null;
    if (s.min >= 90 && s.avgR != null) {
      s.vq = clamp((s.avgR - 5) / 4); s.vu = clamp(s.share); s.vc = (CONTRIB[GROUP[s.p.pos]] || CONTRIB.POM)(s);
      s.value = Math.round(100 * (0.55 * s.vq + 0.25 * s.vu + 0.2 * s.vc));
    }
  }
  return S;
}

// Czas gry w ostatnich 10 meczach o punkty (od dołączenia do kadry) względem oczekiwań roli.
function roleCheck(p, all) {
  const ms = all.filter(m => m.type !== 'friendly' && (m.created || 0) >= (p.added || 0)).slice(-10);
  if (ms.length < 3) return null;
  const min = ms.reduce((t, m) => t + (apps(m).find(x => x.id === p.id)?.min || 0), 0);
  const share = min / ms.reduce((t, m) => t + len(m), 0), need = ROLE_MIN[p.role];
  return { share, need, n: ms.length, low: share < need };
}

// Jedenastka 4-3-3 z najwyższą średnią oceną (min. 30% możliwych minut).
function bestXI(S, ms) {
  const minMin = 0.3 * ms.reduce((t, m) => t + len(m), 0);
  const pool = Object.values(S).filter(s => s.avgR != null && s.min >= minMin).sort((a, b) => b.avgR - a.avgR);
  return [['NAP', 3], ['POM', 3], ['OBR', 4], ['BR', 1]].map(([g, k]) => pool.filter(s => (GROUP[s.p.pos] || 'POM') === g).slice(0, k));
}

if (typeof module !== 'undefined') module.exports = { apps, mvp, team, streaks, playerStats, roleCheck, bestXI, num, avg, roll, cum, res, pts };
