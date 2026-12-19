// Uruchom: node test.js
const assert = require('node:assert');
const L = require('./logic.js');

// Zmiana zmiennika (a→d w 60', d→e w 80'), czerwona kartka b w 70', liczby wpisane jako tekst z przecinkiem.
const m1 = { type: 'league', gf: 2, ga: 0, et: false, created: 2, starters: ['a', 'b', 'c'],
  subs: [{ off: 'd', on: 'e', min: 80 }, { off: 'a', on: 'd', min: 60 }],
  ps: { a: { g: 1, r: 7.5 }, b: { a: 1, r: 8.1, rc: true, rcMin: 70 }, c: { g: '1', xg: '0,6', r: '6,9' }, d: { r: 6.5 }, e: {} } };
const A = Object.fromEntries(L.apps(m1).map(x => [x.id, x]));
assert.deepStrictEqual([A.a.min, A.d.min, A.e.min, A.b.min, A.c.min], [60, 20, 10, 70, 90]);
assert.deepStrictEqual([A.c.g, A.c.xg, A.c.r, A.e.r, A.d.start], [1, 0.6, 6.9, null, false]);
assert.strictEqual(L.mvp(L.apps(m1)), 'b');

const m2 = { type: 'cup', gf: 1, ga: 1, et: true, created: 3, starters: ['a', 'b'], subs: [{ off: 'b', on: 'c', min: 100 }], ps: { a: { r: 7 } } };
assert.strictEqual(L.apps(m2).find(x => x.id === 'a').min, 120, 'dogrywka = 120 minut');
const m3 = { type: 'league', gf: 0, ga: 1, created: 4, starters: ['a'], subs: [], ps: { a: { r: 5 } } };

const t = L.team([m1, m2, m3]);
assert.deepStrictEqual([t.W, t.D, t.L, t.pts, t.cs, t.gf, t.ga], [1, 1, 1, 4, 1, 3, 2]);
const st = L.streaks([m1, m1, m2, m3]);
assert.deepStrictEqual([st.bestWin, st.bestUnbeaten, st.unbeaten, st.last, st.lastN], [2, 3, 0, 'L', 1]);

const players = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id, pos: id === 'a' ? 'ST' : 'CB', role: 1, added: 1 }));
const S = L.playerStats([m1, m2, m3], players);
assert.deepStrictEqual([S.a.min, S.a.g, S.a.starts, S.a.motm], [270, 1, 3, 2]);
assert.ok(Math.abs(S.a.g90 - 1 / 3) < 1e-9 && Math.abs(S.a.share - 0.9) < 1e-9);
assert.deepStrictEqual([S.c.cs, S.b.motm, S.e.apps, S.e.first], [1, 1, 1, 0]); // c w m2 grał 20 min – bez czystego konta
for (const s of Object.values(S)) assert.ok(s.value == null || (s.value >= 0 && s.value <= 100));
assert.ok(S.a.value > 0 && S.e.value == null, 'indeks tylko od 90 minut');

const rc = L.roleCheck(players[0], [m1, m2, m3]);
assert.ok(Math.abs(rc.share - 0.9) < 1e-9 && rc.low === false);
assert.strictEqual(L.roleCheck(players[4], [m1, m2, m3]).low, true);
assert.strictEqual(L.roleCheck({ ...players[0], added: 5 }, [m1, m2, m3]), null, 'mecze sprzed dołączenia nie liczą się');
assert.deepStrictEqual(L.bestXI(S, [m1, m2, m3]).map(r => r.map(s => s.p.id)), [['a'], [], ['b', 'c'], []]);

// ---------- import z zapisu gry ----------
const V = require('./save.js');
// Miniaturowy zapis FC 24: baza z 4 tabelami i bloki o układzie takim jak w grze. Klub 10, liga 5.
function fakeSave({ fixtures, stats }) {
  const u16 = v => [v & 255, v >> 8 & 255], u32 = v => [...u16(v & 65535), ...u16(v >>> 16)], str = (s, n = s.length) => Array.from({ length: n }, (_, i) => s.charCodeAt(i) || 0);
  const table = (fields, rows) => { // pola: [kod, bity (0 = tekst 16 B)]
    let off = 0;
    const F = fields.map(([c, n]) => { if (!n) off = Math.ceil(off / 8) * 8; const f = { c, n, off }; off += n || 128; return f; }), size = Math.ceil(off / 8);
    const head = [...u32(0), ...u32(size), ...u32(0), ...u32(0), ...u16(rows.length), ...u16(rows.length), ...u32(0), F.length, ...Array(11).fill(0)];
    const recs = rows.flatMap(r => { const b = Array(size).fill(0); F.forEach((f, k) => { if (!f.n) str(r[k], 16).forEach((ch, i) => (b[f.off / 8 + i] = ch)); else for (let i = 0; i < f.n; i++) if (r[k] >> i & 1) b[f.off + i >> 3] |= 1 << (f.off + i & 7); }); return b; });
    return [...head, ...F.flatMap(f => [...u32(f.n ? 3 : 0), ...u32(f.off), ...str(f.c), ...u32(f.n || 128)]), ...recs];
  };
  const T = { mPrV: table([['NTyS', 18], ['XGBd', 11]], [[11, 5]]), GJUr: table([['KNVN', 19], ['aLZZ', 19]], [[20290701 - 20080101, 20290901 - 20080101]]),
    lyxL: table([['mCXg', 18], ['AUsv', 0]], [[9, 'Moi'], [19, 'Wolverhampton'], [29, 'Burnley']]), nQVU: table([['ykFq', 19], ['HdeP', 0], ['rREd', 0], ['xnfZ', 0]], [[101, 'Jan', 'Nowy', '']]) };
  let at = 0; const dir = [], body = [];
  for (const [k, v] of Object.entries(T)) { dir.push(...str(k), ...u32(at)); at += v.length; body.push(...v); }
  const n = Object.keys(T).length, db = [...str('DB\0\x08\0\0\0\0'), ...u32(28 + n * 8 + at), ...u32(0), ...u32(n), ...u32(0), ...dir, ...u32(0), ...body];
  const blk = (name, recs) => [1, ...recs.flat(), ...u32(name.length), ...str(name)], tag = name => [...u32(name.length), ...str(name)];
  return new Uint8Array([...str('FBCHUNKS'), ...db, ...tag('compavg'),
    ...blk('compobj', [[5, 'C13'], [6, 'C223']].map(([id, c], i) => [1, ...u16(i), 255, ...u16(id), 3, ...u16(0), ...str(c, 7), ...str('', 33), 1])), ...tag('teams'),
    ...blk('fixture', fixtures.map(([comp, date, h, hg, a, ag, st], i) => [1, ...u16(i), 255, ...u16(comp), 1, ...u32(date), ...u16(1500), ...u16(h), hg, 255, ...u16(a), ag, 255, st, 1])), ...tag('stagadv'),
    ...blk('stndgs', [10, 20, 30].map((t, i) => [1, ...u16(i), 255, ...u16(1), ...u32(t), 0, ...Array(12).fill(0)])),
    ...blk('stats', stats.map(([pid, comp, g, yc2, ap, a, log], i) => [1, ...u16(i), 255, 1, ...u32(10), ...u32(pid), ...u16(comp), ...u16(0), ...u16(0), g, yc2, 0, 0, ap, a, 0, 0, 0, 0,
      ...Array.from({ length: 5 }, (_, k) => (log[k] ? [...u32(log[k][0]), 16, ...log[k].slice(1), 255, 255] : Array(12).fill(0))).flat(), 1]))]);
}
// log: [data, minuty, ocena×10, gole, pozycja, minuta zejścia]
const D1 = 20290810, D2 = 20290820, sv = V.parseSave(fakeSave({
  fixtures: [[5, D1, 0, 2, 1, 1, 1], [5, D2, 2, 0, 0, 3, 1], [6, 20290910, 0, 255, 1, 255, 0]],
  stats: [[101, 5, 3, 2, 2, 2, [[D1, 90, 75, 1, 25, 93], [D2, 60, 81, 2, 25, 62]]], [102, 5, 2, 0, 2, 1, [[D1, 90, 68, 1, 5, 93], [D2, 90, 70, 1, 5, 93]]], [103, 5, 0, 0, 1, 0, [[D2, 32, 64, 0, 25, 31]]]] }));
assert.deepStrictEqual([sv.season, sv.date, sv.club, sv.names[101]], ['2029/2030', 20290901, 'Moi', 'Jan Nowy']);
assert.deepStrictEqual(sv.games.map(g => [g.date, g.type, g.venue, g.opp, g.gf, g.ga]), [[D1, 'league', 'H', 'Wolverhampton', 2, 1], [D2, 'league', 'A', 'Burnley', 3, 0]], 'tylko rozegrane mecze');
assert.throws(() => V.parseSave(new Uint8Array(64)), /to nie jest plik zapisu/);
assert.ok(V.similar('Wolves', 'Wolverhampton Wanderers') >= 0.4 && V.similar('Burlney', 'Burnley') >= 0.4 && V.similar('Cardiff', 'Juventus') < 0.4);

const mine = { id: 'm', season: '2029/2030', type: 'league', opp: 'Wolves', venue: 'H', gf: 2, ga: 1, et: false, starters: ['x', 'y'], subs: [], ps: { x: { g: 1, a: 1, yc: 1, r: 7.5 }, y: { g: 1, r: 6.8 } } };
const kadra = [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }, { id: 'z', name: 'Z', gid: 103 }];
const pr = V.pairGames(sv, [mine]), mp = V.mapPlayers(pr, kadra);
assert.deepStrictEqual([[...pr.values()].length, mp], [1, { 101: 'x', 102: 'y', 103: 'z' }]);
const g2 = sv.games[1], nm = V.buildMatch(g2, mp, sv.season), fr = new Map([[g2, nm]]);
assert.deepStrictEqual([nm.starters, nm.subs], [['x', 'y'], [{ off: 'x', on: 'z', min: 60 }]]);
assert.deepStrictEqual(L.apps(nm).map(x => [x.id, x.min, x.g, x.r]), [['x', 60, 2, 8.1], ['y', 90, 1, 7], ['z', 30, 0, 6.4]]);
assert.strictEqual(V.fillFromTotals(sv, fr, pr, mp).size, 0);
assert.deepStrictEqual([nm.ps.x.a, nm.ps.y.a, nm.ps.x.yc], [1, 1, 0], 'asysty z różnicy sum, kartka już wpisana (2 w grze = 1 żółta)');
// z punktem odniesienia po pierwszym meczu stary brak (y bez asysty) nie trafia do nowego meczu
const nm2 = V.buildMatch(g2, mp, sv.season);
V.fillFromTotals(sv, new Map([[g2, nm2]]), pr, mp, { season: sv.season, date: D1, totals: { '101-5': { apps: 1, a: 1, yc: 1 }, '102-5': { apps: 1, a: 1 } } });
assert.deepStrictEqual([nm2.ps.x.a, nm2.ps.y.a], [1, 0]);
// występ w meczu, którego składu gra już nie trzyma: asysta mogła paść tam, więc nie zgadujemy
const nm3 = V.buildMatch(g2, mp, sv.season), more = { ...sv, totals: sv.totals.map(t => (t.pid === 102 ? { ...t, apps: 3 } : t)) };
assert.deepStrictEqual([V.fillFromTotals(more, new Map([[g2, nm3]]), pr, mp).size, nm3.ps.x.a, nm3.ps.y.a], [1, 1, 0]);
pr.set(g2, { ...nm2, date: D2 });
assert.deepStrictEqual(V.compareSave(sv, pr, mp).sums, [{ id: 'y', type: 'league', k: 'a', app: 0, game: 1 }]);
assert.strictEqual(V.pairGames(sv, [{ ...nm2, gf: 9 }]).size, 1, 'mecz z datą paruje się mimo poprawionego wyniku');

// ---------- ekrany statystyk ----------
const K = require('./ekran.js');
const T0 = 1e12, pod = Array(17).fill(0), strz = [1, 0.8, 3, 2, 1, 0, 67, 0, 0, 0, 0], T15 = [40, 15, 12, 4.6, 54, 15, 6, 6, 0, 0, 0, 4, 1, 0, 0];
const dr = (id, min, zegar, zakl, a, b, x = {}) => ({ id, t: T0 + min * 6e4, kto: 'druzyna', nazwy: ['LEEDS UNITED', 'WREXHAM'], zegar, zakl, a, b, ...x });
const gr = (id, min, imie, zakl, liczby, x = {}) => ({ id, t: T0 + min * 6e4, kto: 'gracz', druzyna: 'WREXHAM', zakl, imie, liczby, lista: [{ n: 'C. Santos', r: 7.1, g: 1, a: 0 }, { n: 'A. Wilk', r: null, g: 0, a: 0 }], mapka: '', ...x });
const [c1, c2, ...rest] = K.collect([
  dr('1', 0, '45:00', 'pod', T15, T15), gr('2', 1, 'C. Santos', 'pod', pod.map(() => 9)), // do przerwy
  dr('3', 4, '92:10', 'pod', T15, T15.map(v => v + 1)), dr('4', 4.1, '92:10', 'obr', Array(16).fill(0), Array(16).fill(1), { mapki: [[[1, 1]], [[2, 2]]] }),
  gr('5', 5, 'C. Santos', 'pod', pod), gr('6', 5.1, 'C. Sântos', 'str', strz, { mapka: [[500, 100]] }), gr('7', 5.2, 'A. Santos', 'str', strz.with(2, 9)), gr('8', 5.3, 'A. Santos', 'pod', pod.with(0, null)),
  gr('9', 6, 'J. Rywal', 'pod', pod, { druzyna: 'LEEDS UNITED' }), gr('a', 6.1, 'A. Santos', 'pod', pod), gr('b', 6.2, 'C. Santos', null, undefined),
  dr('c', 20, '90:00', 'pod', T15, T15, { nazwy: ['BARNSLEY', 'YORK CITY'] }),
], 'Wrexham AFC');
assert.strictEqual(rest.length, 0);
assert.deepStrictEqual([c1.ids.length, c1.own, c1.venue, c1.opp, c1.zegar], [11, 1, 'A', 'LEEDS UNITED', '92:10'], 'stan po przerwie zastępuje wcześniejszy, zrzuty razem');
assert.deepStrictEqual([c1.team.pod[0][0], c1.team.pod[1][0], c1.maps.obr], [41, 40, [[[2, 2]], [[1, 1]]]], 'nasza drużyna zawsze pierwsza');
assert.deepStrictEqual(c1.players.map(p => [p.n, Object.keys(p.t)]), [['C. Santos', ['pod', 'str']], ['A. Santos', ['pod']]], 'bez rywali; nazwisko z literówką OCR to ten sam zawodnik');
assert.deepStrictEqual([c1.players[0].t.pod[0], c1.players[0].m.str, c1.lista.map(x => x.n)], [0, [[500, 100]], ['C. Santos']]);
assert.deepStrictEqual(c1.zle.map(z => z.id), ['7'], 'błędna suma zgłoszona, a ekran 8 poprawiony przez a');
assert.deepStrictEqual([c2.own, c2.opp], [null, ''], 'mecz innego klubu');
// Cofnięcie się po brakujące ekrany: po długiej przerwie zgodne oceny łączą je z tym samym meczem, a inne oceny zaczynają nowy.
const oc = d => ['A. Jeden', 'B. Dwa', 'C. Trzy', 'D. Cztery'].map((n, i) => ({ n, r: Math.round((6 + i / 2 + d) * 10) / 10, g: 0, a: 0 }));
const back = K.collect([dr('1', 0, '92:10', 'pod', T15, T15), gr('2', 1, 'A. Jeden', 'pod', pod, { lista: oc(0) }), gr('3', 25, 'B. Dwa', 'pod', pod, { lista: oc(0) }), dr('4', 40, '92:10', 'obr', Array(16).fill(0), Array(16).fill(1)), gr('5', 60, 'A. Jeden', 'pod', pod, { lista: oc(0.7) })], 'Wrexham AFC');
assert.deepStrictEqual(back.map(m => [m.ids.join(''), m.players.length, m.solo]), [['1234', 2, false], ['5', 1, true]]);
assert.strictEqual(K.collect([dr('1', 0, '90:00', 'pod', T15, T15), dr('2', 30, '93:00', 'pod', T15, T15)], 'Wrexham AFC').length, 2, 'rewanż z tym samym rywalem nie kasuje skończonego meczu');
// Wydarzenia: nasze i rywala, bez powtórek z dwóch ekranów; herby zawsze w kolejności: my, rywal.
const wyd = K.collect([dr('1', 0, '92:10', 'wyd', [], [], { logos: ['leeds', 'my'], ev: [{ m: 57, dod: 0, s: 1, t: 's', n: 'E. Pięć', off: 'A. Jeden' }, { m: 20, dod: 0, s: 0, t: 'g', n: 'X. Rywal', off: '' }] }),
  dr('2', 0.1, '92:10', 'wyd', [], [], { ev: [{ m: 57, dod: 0, s: 1, t: 's', n: 'E. Pięc', off: 'A. Jeden' }] })], 'Wrexham AFC')[0];
assert.deepStrictEqual([wyd.ev.map(e => [e.m, e.t, e.me]), wyd.logos], [[[20, 'g', false], [57, 's', true]], ['my', 'leeds']]);
const mn = K.matchNames([{ n: 'H. Correa', r: 6.1, g: 0 }, { n: 'M. Correia', r: 7, g: 0 }, { n: 'Héctor Fort', r: 6.8, g: 0 }, { n: 'Ktoś Inny', r: 6, g: 0 }],
  [{ id: 1, name: 'M. Correia', r: 7, g: 0 }, { id: 2, name: 'H. Correa', r: 6.1, g: 0 }, { id: 3, name: 'H. Fort', r: 6.8, g: 0 }, { id: 4, name: 'P. Moore', r: 6, g: 0 }]);
assert.deepStrictEqual([...mn], [['H. Correa', 2], ['Héctor Fort', 3], ['M. Correia', 1]].sort((x, y) => [...mn.keys()].indexOf(x[0]) - [...mn.keys()].indexOf(y[0])));

// Sprzątanie meczu z czytnika: tło zamiast plamy znika, „gol” rywala ponad wynik przy zmianie w tej samej minucie staje się zmianą.
const brud = K.tidyScr({ ga: 1, ps: { a: { scr: { t: {}, m: { pod: '0120', pos: '0190', str: [[1, 2]], obr: [] } } }, b: {} }, scr: { t: {}, m: { str: [[], []], pos: ['', '09'] }, ev: [
  { m: 10, t: 'g', me: false, n: 'Gol' }, { m: 55, t: 'g', me: false, n: 'Zmiana' }, { m: 55, t: 's', me: false, n: 'X', off: 'Y' }, { m: 60, t: 'g', me: true, n: 'Nasz' }] } });
assert.deepStrictEqual(Object.keys(brud.ps.a.scr.m), ['pos', 'str']);
assert.deepStrictEqual(Object.keys(brud.scr.m), ['pos']);
assert.deepStrictEqual(brud.scr.ev.map(e => e.t).join(''), 'gssg');

console.log('OK – wszystkie testy przeszły');
