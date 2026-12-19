// Odczyt zapisu kariery FC 24 (PC, plik ManagerCareer…) i dopasowanie go do danych aplikacji. Bez DOM; plik gry jest tylko czytany.
const SL = typeof module !== 'undefined' ? require('./logic.js') : { apps };

// Pozycje z gry (0–27) → pozycje aplikacji.
const GAME_POS = ['GK', 'CB', 'RWB', 'RB', 'CB', 'CB', 'CB', 'LB', 'LWB', 'CDM', 'CDM', 'CDM', 'RM', 'CM', 'CM', 'CM', 'LM', 'CAM', 'CAM', 'CAM', 'CF', 'CF', 'CF', 'RW', 'ST', 'ST', 'ST', 'LW'];
const UEFA = ['C223', 'C232']; // Liga Mistrzów i Superpuchar Europy

// Zwraca { season, date, clubId, club, games, totals, names }.
//   games:  mecze klubu z wynikiem; log = występy { pid, min, r, g, pos, start } (gra trzyma 5 ostatnich meczów na rozgrywki)
//   totals: sumy sezonu zawodnika w rozgrywkach { pid, comp, apps, min, g, a, yc, rc, cs }
function parseSave(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const txt = new TextDecoder('latin1').decode(u8), u16 = o => dv.getUint16(o, true), u32 = o => dv.getUint32(o, true), i32 = o => dv.getInt32(o, true);
  if (!txt.startsWith('FBCHUNKS')) throw new Error('to nie jest plik zapisu gry');

  // --- bazy danych: tabela = nagłówek, opis pól, rekordy upakowane bitowo ---
  const tables = {};
  let end = 0;
  for (let o = txt.indexOf('DB\0\x08\0\0\0\0'); o >= 0; o = txt.indexOf('DB\0\x08\0\0\0\0', end)) {
    const n = u32(o + 16);
    for (let i = 0; i < n; i++) tables[txt.substr(o + 24 + i * 8, 4)] = o + 28 + n * 8 + u32(o + 28 + i * 8);
    end = o + Math.max(8, u32(o + 8));
  }
  const bits = (p, off, n) => { let v = 0; for (let i = 0; i < n; i++) if (u8[p + ((off + i) >> 3)] >> ((off + i) & 7) & 1) v += 2 ** i; return v; };
  const read = (name, want) => { // want: { klucz: [kod pola, wartość minimalna] }
    const t = tables[name];
    if (t == null) throw new Error('brak tabeli ' + name);
    const size = u32(t + 4), count = u16(t + 18), nf = u8[t + 24], f = {};
    for (let i = 0; i < nf; i++) { const q = t + 36 + i * 16; f[txt.substr(q + 8, 4)] = { str: u32(q) === 0, off: u32(q + 4), n: u32(q + 12) }; }
    return Array.from({ length: count }, (_, r) => {
      const p = t + 36 + nf * 16 + r * size, d = {};
      for (const [k, [code, lo = 0]] of Object.entries(want)) {
        const x = f[code];
        if (!x) throw new Error(`brak pola ${code} w tabeli ${name}`);
        d[k] = x.str ? new TextDecoder().decode(u8.subarray(p + x.off / 8, p + (x.off + x.n) / 8)).split('\0')[0] : bits(p, x.off, x.n) + lo;
      }
      return d;
    });
  };
  const user = read('mPrV', { club: ['NTyS', -1], league: ['XGBd'] })[0];
  const cal = read('GJUr', { start: ['KNVN', 20080101], now: ['aLZZ', 20080101] })[0];
  const teams = Object.fromEntries(read('lyxL', { id: ['mCXg', 1], name: ['AUsv'] }).map(t => [t.id, t.name]));
  const names = Object.fromEntries(read('nQVU', { id: ['ykFq'], first: ['HdeP'], last: ['rREd'], common: ['xnfZ'] }).map(p => [p.id, p.common || `${p.first} ${p.last}`.trim()]));

  // --- bloki poza bazami: nazwa stoi za blokiem, blok = 1 bajt + rekordy stałej długości ---
  const tagAt = name => { const i = txt.indexOf(String.fromCharCode(name.length) + '\0\0\0' + name, end); if (i < 0) throw new Error('brak sekcji ' + name); return i; };
  const block = (prev, name, size) => {
    const a = tagAt(prev) + 4 + prev.length + 1, n = (tagAt(name) - a) / size, out = [];
    if (!(n > 0) || n % 1) throw new Error('inny układ danych – obsługuję tylko zapisy z FC 24 na PC');
    for (let i = 0; i < n; i++) if (u8[a + i * size] === 1) out.push(a + i * size);
    return out;
  };
  const comps = Object.fromEntries(block('compavg', 'compobj', 50).map(o => [u16(o + 4), txt.substr(o + 9, 7).split('\0')[0]]));
  const slots = Object.fromEntries(block('stagadv', 'stndgs', 23).map(o => [u16(o + 1), i32(o + 6)]));

  const logs = {}, totals = [];
  for (const o of block('stndgs', 'stats', 90)) {
    const pid = i32(o + 9), comp = u16(o + 13);
    if (i32(o + 5) !== user.club || pid <= 0) continue;
    // Kartki gra zapisuje podwójnie (2 = jedna kartka).
    totals.push({ pid, comp, min: u16(o + 15), g: u8[o + 19], yc: Math.round(u8[o + 20] / 2), rc: Math.round(u8[o + 22] / 2), apps: u8[o + 23], a: u8[o + 24], cs: u8[o + 28] });
    for (let e = o + 29; e < o + 89; e += 12) {
      const date = u32(e), min = u8[e + 5];
      // Kto zaczął mecz: gra podaje mu minutę zejścia (> minut gry); rezerwowym – czas od wejścia.
      if (date && min) (logs[date] ??= []).push({ pid, min, r: u8[e + 6] / 10, g: u8[e + 7], pos: GAME_POS[u8[e + 8]] || 'CM', start: u8[e + 9] > min || min >= 88 });
    }
  }
  const type = c => (c === user.league ? 'league' : UEFA.includes(comps[c]) ? 'ucl' : /^C\d+$/.test(comps[c] || '') && comps[c] !== 'C990' ? 'cup' : 'friendly');
  const games = block('teams', 'fixture', 23).filter(o => u8[o + 21] >= 1 && u8[o + 21] <= 3).map(o => {
    const h = slots[u16(o + 13)], a = slots[u16(o + 17)], home = h === user.club;
    if (!home && a !== user.club) return null;
    const date = u32(o + 7), log = logs[date] || [], [gf, ga] = home ? [u8[o + 15], u8[o + 19]] : [u8[o + 19], u8[o + 15]], opp = home ? a : h;
    return { date, comp: u16(o + 4), type: type(u16(o + 4)), venue: home ? 'H' : 'A', opp: teams[opp] || `Drużyna ${opp}`, gf, ga, et: u8[o + 21] === 2 || log.some(x => x.min > 95), log };
  }).filter(Boolean).sort((x, y) => x.date - y.date);
  const y = Math.floor(cal.start / 10000);
  return { season: `${y}/${y + 1}`, date: cal.now, clubId: user.club, club: teams[user.club] || '', games, totals, names };
}

// Podobieństwo nazw 0–1 (wspólne pary liter): „Wolves” ~ „Wolverhampton Wanderers”, „Burlney” ~ „Burnley”.
function similar(a, b) {
  const grams = s => { const w = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ''); return new Set([...w].map((_, i) => w.slice(i, i + 2)).filter(x => x.length === 2 && !x.includes(' '))); };
  const x = grams(a), y = grams(b), n = Math.min(x.size, y.size);
  return n ? [...x].filter(g => y.has(g)).length / n : 0;
}

// Mecz z gry ↔ mecz wpisany ręcznie: po dacie (z wcześniejszego importu), a bez niej po wyniku, miejscu i nazwie rywala.
function pairGames(save, matches) {
  const pairs = new Map(), used = new Set(), cand = [], ms = matches.filter(m => m.season === save.season);
  for (const g of save.games) { const m = ms.find(x => x.date === g.date); if (m) { pairs.set(g, m); used.add(m); } }
  save.games.forEach((g, i) => ms.forEach((m, j) => {
    if (pairs.has(g) || m.date || m.venue !== g.venue || m.gf !== g.gf || m.ga !== g.ga || (m.type === 'friendly') !== (g.type === 'friendly')) return;
    const s = similar(m.opp, g.opp);
    if (s >= 0.4) cand.push({ g, m, s: s + (m.type === g.type ? 0.5 : 0) - Math.abs(i - j) / 1000 });
  }));
  for (const c of cand.sort((a, b) => b.s - a.s)) if (!pairs.has(c.g) && !used.has(c.m)) { pairs.set(c.g, c.m); used.add(c.m); }
  return pairs;
}

// ID z gry → zawodnik aplikacji: zapamiętane (p.gid) albo odgadnięte po tych samych ocenach, golach i minutach w sparowanych meczach.
function mapPlayers(pairs, players) {
  const map = {}, votes = {}, taken = new Set();
  for (const p of players) if (p.gid) { map[p.gid] = p.id; taken.add(p.id); }
  for (const [g, m] of pairs) for (const a of SL.apps(m)) for (const e of g.log) {
    if (taken.has(a.id) || map[e.pid] || a.r == null || Math.abs(a.r - e.r) > 0.051 || a.g !== e.g) continue;
    const v = (votes[a.id] ??= {});
    v[e.pid] = (v[e.pid] || 0) + (Math.abs(a.min - e.min) <= 5 ? 2 : 1);
  }
  const all = Object.entries(votes).flatMap(([id, v]) => Object.entries(v).map(([pid, n]) => ({ id, pid, n }))).sort((a, b) => b.n - a.n);
  for (const c of all) {
    if (taken.has(c.id) || map[c.pid]) continue;
    const rival = all.some(x => x !== c && x.n >= c.n && (x.id === c.id ? !map[x.pid] : x.pid === c.pid && !taken.has(x.id)));
    if (c.n >= 2 && !rival) { map[c.pid] = c.id; taken.add(c.id); }
  }
  return map;
}

// Mecz aplikacji z meczu w grze. Pary zmian są dobierane po minucie i pozycji – gra ich nie zapisuje.
function buildMatch(g, map, season) {
  const T = g.et ? 120 : 90, L = g.log.filter(e => map[e.pid]), id = e => map[e.pid];
  const offs = L.filter(e => e.start && e.min < T - 2), ons = L.filter(e => !e.start), cand = [], done = new Set(), subs = [];
  for (const x of offs) for (const y of ons) { const d = Math.abs(x.min - Math.max(1, T - y.min)); if (d <= 12) cand.push({ x, y, s: d * 10 + (x.pos === y.pos ? 0 : 1) }); }
  for (const { x, y } of cand.sort((a, b) => a.s - b.s)) if (!done.has(x) && !done.has(y)) { done.add(x).add(y); subs.push({ off: id(x), on: id(y), min: x.min }); }
  for (const x of offs) if (!done.has(x)) subs.push({ off: id(x), on: null, min: x.min });
  for (const y of ons) if (!done.has(y)) subs.push({ off: null, on: id(y), min: Math.max(1, T - y.min) });
  return { season, type: g.type, date: g.date, comp: g.comp, opp: g.opp, venue: g.venue, gf: g.gf, ga: g.ga, et: g.et, poss: null, xg: null, xga: null, sh: null, sha: null,
    starters: L.filter(e => e.start).map(id), subs: subs.sort((a, b) => a.min - b.min),
    ps: Object.fromEntries(L.map(e => [id(e), { g: e.g, a: 0, yc: 0, rc: false, rcMin: null, xg: 0, r: e.r }])) };
}

// Sumy z aplikacji dla zawodnika w rozgrywkach (tylko sparowane mecze, opcjonalnie po dacie).
function recorded(pairs, pid, map, comp, after = 0) {
  const t = { apps: 0, g: 0, a: 0, yc: 0, rc: 0 };
  for (const [g, m] of pairs) if (g.comp === comp && g.date > after) { const x = SL.apps(m).find(a => a.id === map[pid]); if (x) { t.apps++; for (const k of ['g', 'a', 'yc', 'rc']) t[k] += x[k]; } }
  return t;
}

// Asysty i kartki gra zna tylko jako sumy sezonu. Przypisujemy je do nowego meczu, gdy wynika to z różnicy względem
// poprzedniego importu (snap) i zawodnik zagrał od tego czasu w tych rozgrywkach dokładnie raz (licznik występów obejmuje też mecze, których składu gra już nie trzyma). Zwraca mecze wymagające ręcznego uzupełnienia.
function fillFromTotals(save, fresh, pairs, map, snap) {
  const old = snap?.season === save.season ? snap : { date: 0, totals: {} }, open = new Set();
  for (const t of save.totals) {
    const inG = [...fresh.keys()].filter(g => g.comp === t.comp && g.log.some(e => e.pid === t.pid)), was = old.totals[`${t.pid}-${t.comp}`] || {}, rec = recorded(pairs, t.pid, map, t.comp, old.date);
    const once = inG.length === 1 && t.apps - (was.apps || 0) - rec.apps === 1;
    for (const k of ['a', 'yc', 'rc']) {
      const left = t[k] - (was[k] || 0) - rec[k], p = once && fresh.get(inG[0]).ps[map[t.pid]];
      if (left <= 0) continue;
      if (p && left <= (k === 'a' ? inG[0].gf : k === 'yc' ? 2 : 1)) p[k] = k === 'rc' ? true : left;
      else inG.forEach(g => open.add(g));
    }
  }
  for (const [g, m] of fresh) {
    const ps = Object.values(m.ps);
    if (ps.reduce((s, p) => s + p.a, 0) > g.gf) { ps.forEach(p => (p.a = 0)); open.add(g); } // więcej asyst niż goli = braki w starszych meczach
  }
  return open;
}
const snapshot = save => ({ season: save.season, date: save.date, totals: Object.fromEntries(save.totals.map(t => [`${t.pid}-${t.comp}`, { apps: t.apps, a: t.a, yc: t.yc, rc: t.rc }])) });

// Różnice między aplikacją a grą w meczach, które są po obu stronach.
function compareSave(save, pairs, map) {
  const out = { sums: [], minutes: [], ratings: [] };
  for (const t of save.totals) {
    const all = save.games.filter(g => g.comp === t.comp);
    if (!map[t.pid] || !all.every(g => pairs.has(g))) continue; // brakujący mecz sam tłumaczyłby różnicę
    const rec = recorded(pairs, t.pid, map, t.comp);
    for (const k in rec) if (rec[k] !== t[k]) out.sums.push({ id: map[t.pid], type: all[0]?.type, k, app: rec[k], game: t[k] });
  }
  for (const [g, m] of pairs) for (const a of SL.apps(m)) {
    const e = g.log.find(x => map[x.pid] === a.id);
    if (!e) continue;
    if (Math.abs(e.min - a.min) > 5) out.minutes.push({ id: a.id, m, app: a.min, game: e.min });
    if (a.r == null || Math.abs(e.r - a.r) > 0.051) out.ratings.push({ id: a.id, m, app: a.r, game: e.r });
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { parseSave, similar, pairGames, mapPlayers, buildMatch, fillFromTotals, snapshot, compareSave };
