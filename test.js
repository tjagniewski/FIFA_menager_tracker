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

console.log('OK – wszystkie testy przeszły');
