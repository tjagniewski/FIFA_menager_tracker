// Połączenie z czytnikiem (czytnik.cmd): odbiera ekrany statystyk, zapisuje je przy meczu i każe skasować zrzuty. Do tego widoki tych statystyk.
let cz = null, czBusy = false, czSeen = '';          // cz = { url, klucz } działającego czytnika
const czScr = new Map();                             // id zrzutu → odczytany ekran
const czApi = async (path, opt) => { const r = await fetch(`${cz.url}${path}?k=${cz.klucz}`, opt); if (!r.ok) throw new Error('czytnik odpowiedział: ' + r.status); return r; };
const czGroups = () => collect([...czScr.values()], db.club);

function czConnect() { // adres i klucz zostawia czytnik w pliku zrzuty/czytnik.js
  return new Promise(ok => {
    const s = document.createElement('script'), end = () => { s.remove(); cz = window.CZYTNIK || null; ok(); };
    window.CZYTNIK = null; s.src = 'zrzuty/czytnik.js?' + Date.now(); s.onload = s.onerror = end; document.head.append(s);
  });
}
async function czPixels(id) {
  const bmp = await createImageBitmap(await (await czApi('obraz/' + id)).blob()), c = document.createElement('canvas');
  c.width = 1920; c.height = 1080;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, 1920, 1080); bmp.close();
  return { data: g.getImageData(0, 0, 1920, 1080).data, w: 1920, h: 1080 };
}
// Wycina postać lub herb z ekranu na przezroczystym tle; null, gdy maska wygląda na nieudaną.
function cutOut(img, box, limit) {
  const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, m = matte(img, box, limit), d = new ImageData(w, h), c = document.createElement('canvas');
  const fill = m.reduce((s, v) => s + v, 0) / 255 / m.length;
  if (fill < 0.12 || fill > 0.92) return null;
  for (let i = 0; i < m.length; i++) { const p = ((((i / w) | 0) + y0) * img.w + (i % w) + x0) * 4; d.data.set(img.data.subarray(p, p + 3), i * 4); d.data[i * 4 + 3] = m[i]; }
  c.width = w; c.height = h; c.getContext('2d').putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.88);
}
const czFaces = new Map(); // nazwisko z ekranu → twarz, wycinana raz
function czRead(e, px) {
  const r = { ...readScreen(e, px), id: e.id, t: e.t };
  if (r.kto === 'gracz' && r.imie) { const k = r.druzyna + r.imie; if (!czFaces.has(k)) czFaces.set(k, cutOut(px, FACE, 26)); r.face = czFaces.get(k); }
  if (r.kto === 'druzyna' && r.nazwy?.some(n => n && !crestSrc(n))) r.logos = LOGO.map(b => cutOut(px, b, 70));
  return r;
}
async function czTick() {
  let wait = 3000;
  if (!document.hidden && !czBusy) {
    try {
      if (!cz) await czConnect();
      if (!cz) wait = 8000;
      else {
        const { ekrany } = await (await czApi('stan')).json(), ids = new Set(ekrany.map(e => e.id));
        for (const id of czScr.keys()) if (!ids.has(id)) czScr.delete(id);
        for (const e of ekrany) if (!czScr.has(e.id)) { const px = await czPixels(e.id); czScr.set(e.id, czRead(e, px)); }
      }
    } catch { cz = null; czScr.clear(); wait = 8000; }
    czRender();
  }
  setTimeout(czTick, wait);
}

// ---------- pasek z odczytanym meczem ----------
const CZ_TABS = ['pod', 'pos', 'str', 'pdn', 'obr']; // zawodnik; drużyna ma jeszcze „Wydarzenia”
function czRender() {
  const html = !cz ? '' : czGroups().map((g, i) => {
    const miss = CZ_TABS.filter(k => !g.team[k] && !g.maps[k]).map(k => DRUZYNA[k]?.[0] || 'Posiadanie');
    if (!g.ev.length) miss.push('Wydarzenia');
    const seen = [...g.players, ...g.lista.filter(x => !g.players.some(p => samePlayer(p.n, x.n))).map(x => ({ n: x.n, t: {} }))];
    const ps = seen.map(p => { const no = CZ_TABS.filter(k => !p.t[k]); return `<span class="badge${no.length ? ' part' : ''}" data-t="${esc(no.length ? 'Brakuje: ' + no.map(k => GRACZ[k][0]).join(', ') : 'Komplet zakładek')}">${esc(p.n)} ${CZ_TABS.length - no.length}/5</span>`; }).join('');
    const blank = g.players.filter(p => p.t.pod && !p.m.pod).length; // ustawianie się ma każdy, kto grał
    return `<section class="card reader"><h2>📷 Z czytnika: ${g.nazwy ? g.nazwy.map(esc).join(' – ') : 'uzupełnienie zawodników'} <small>${esc(g.zegar)} · ${g.ids.length} ${plural(g.ids.length, 'ekran', 'ekrany', 'ekranów')}</small></h2>
      ${g.own == null ? `<p class="callout">To nie wygląda na mecz klubu „${esc(db.club)}”, więc nie ma go gdzie zapisać.</p>` : g.solo ? '<p>Same ekrany zawodników – dopiszę je do meczu, w którym zgadzają się oceny.</p>' : `<p>Drużyna: <b>${6 - miss.length}/6</b> zakładek${miss.length ? ` <span class="muted">(brakuje: ${miss.join(', ')})</span>` : ' ✓'} · zawodnicy: <b>${g.players.length}</b>${g.lista.length ? ` z ${seen.length}` : ''}</p>`}
      ${ps ? `<div class="names">${ps}</div>` : ''}
      ${blank ? `<p class="warn"><span>⚠ Nie widzę mapek u ${blank} ${plural(blank, 'zawodnika', 'zawodników', 'zawodników')} – liczby są w porządku. Zrób w grze zrzut Steam (F12) takiego ekranu, to poprawimy odczyt.</span></p>` : ''}
      ${g.zle.length ? `<p class="warn">${g.zle.map(z => `<span>⚠ ${esc(z.why)} – wejdź na ten ekran jeszcze raz</span>`).join('')}</p>` : ''}
      <div class="form-actions">${g.own == null ? '' : `<button class="primary" data-act="czSave" data-i="${i}">Zapisz mecz</button>`}<button data-act="czDrop" data-i="${i}">Odrzuć i skasuj zrzuty</button></div></section>`;
  }).join('') || '<div class="nag">📷 Czytnik działa – po meczu przejrzyj statystyki w grze (czyta sam albo na F9), a pojawią się tutaj.</div>';
  statusBar();
  if (html !== czSeen) { czSeen = html; $('#reader').innerHTML = html; }
}
async function czDelete(ids) {
  await czApi('usun', { method: 'POST', body: ids.join(',') });
  ids.forEach(id => czScr.delete(id)); czRender();
}
// Mecz w aplikacji, do którego należą ekrany (najnowszy pasujący). Mecz, który ma już statystyki z czytnika, można uzupełnić,
// ale tylko gdy to na pewno ten sam: zgodne oceny albo ten sam zegar końcowy.
function czFind(g) {
  for (const m of [...db.matches].reverse()) {
    if (!g.solo && (m.venue !== g.venue || similar(m.opp, g.opp) < 0.4)) continue;
    const cand = apps(m).map(x => ({ id: x.id, name: P(x.id).name, r: x.r, g: x.g })), map = matchNames(g.lista, cand);
    const cmp = g.lista.filter(x => map.has(x.n)).map(x => Math.abs(x.r - (cand.find(c => c.id === map.get(x.n)).r ?? -9)) < 0.051);
    const hit = cmp.filter(Boolean).length, sure = hit >= 4 && hit >= 0.8 * g.lista.length;
    if ((m.scr || g.solo) && !sure && !(m.scr?.z && m.scr.z === g.zegar)) continue;
    if (g.lista.length >= 5 && hit < 0.6 * g.lista.length) continue; // inny mecz z tym samym rywalem
    return { m, cand };
  }
  return null;
}
// Poprawia pary i minuty zmian według wydarzeń z gry.
function fixSubs(m) {
  for (const e of m.scr.ev) {
    if (e.t !== 's' || !e.me || !e.id || !e.offId) continue;
    const a = m.subs.find(s => s.on === e.id), b = m.subs.find(s => s.off === e.offId);
    if (!a) continue;
    if (b && b !== a) b.off = a.off;
    a.off = e.offId; a.min = Math.min(e.m, len(m) - 1);
  }
  m.subs.sort((a, b) => a.min - b.min);
}
// Dopisuje statystyki z ekranów do meczu. Zwraca uwagi dla użytkownika.
function czAttach(m, g, cand) {
  const notes = [], rated = n => g.lista.find(x => samePlayer(x.n, n)), all = matchNames(g.lista, cand), map = matchNames(g.players.map(p => ({ ...rated(p.n), n: p.n })), cand);
  m.scr = { z: g.zegar || m.scr?.z, t: { ...m.scr?.t, ...g.team }, m: { ...m.scr?.m, ...g.maps } };
  // wydarzenia: dokładne minuty i pary zmian (zapis gry ich nie ma, więc import je tylko dobierał)
  const who = n => matchNames([{ n }], cand).get(n), ev = g.ev.map(e => ({ m: e.m, dod: e.dod, t: e.t, me: e.me, n: e.n, off: e.off, ...(e.me ? { id: who(e.n), offId: e.off ? who(e.off) : undefined } : {}) }));
  m.scr.ev = [...(m.scr.ev || []), ...ev].filter((e, i, a) => a.findIndex(x => x.m === e.m && x.t === e.t && x.n === e.n) === i).sort((a, b) => a.m - b.m || a.dod - b.dod);
  fixSubs(m); tidyScr(m);
  if (g.logos) { db.crests ??= {}; if (g.logos[0] && !crestSrc(db.club)) db.crests[db.club] = g.logos[0]; if (g.logos[1] && !crestSrc(m.opp)) db.crests[m.opp] = g.logos[1]; crestMemo.clear(); }
  const t = g.team.pod;
  if (t) { m.poss ??= t[0][0]; m.xg ??= t[0][3]; m.xga ??= t[1][3]; m.sh ??= t[0][2]; m.sha ??= t[1][2]; }
  for (const x of g.lista) { // lista na ekranie ma asysty z tego meczu – pewniejsze niż różnica sum z zapisu gry
    const p = m.ps[all.get(x.n)];
    if (!p) { notes.push(`${x.n}: nie wiem, kto to w Twojej kadrze`); continue; }
    if (x.a != null) p.a = x.a;
    if (x.g != null && x.g !== int(p.g)) notes.push(`${x.n}: na ekranie ${x.g} ${plural(x.g, 'gol', 'gole', 'goli')}, w aplikacji ${int(p.g)}`);
  }
  for (const x of g.players) {
    const p = m.ps[map.get(x.n)], pl = db.players.find(q => q.id === map.get(x.n));
    if (pl) { if (x.face && !pl.face) pl.face = x.face; if (x.ovr) pl.ovr = x.ovr; } // twarz raz, OVR zawsze najnowszy
    if (!p) { if (!rated(x.n)) notes.push(`${x.n}: nie ma go w składzie tego meczu`); continue; }
    p.scr = { t: { ...p.scr?.t, ...x.t }, m: { ...p.scr?.m, ...x.m } };
    if (x.t.pod) p.a = x.t.pod[1];
    if (x.t.str && !num(p.xg)) p.xg = x.t.str[1];
  }
  return notes;
}
async function czSave(i) {
  const g = czGroups()[i];
  if (!g || czBusy) return;
  czBusy = true;
  try {
    // 1. skład, minuty i gole z najnowszego zapisu kariery
    const r = await fetch(`${cz.url}zapis?k=${cz.klucz}`);
    if (r.ok) {
      const save = parseSave(await r.arrayBuffer());
      if (within(save.club, db.club) >= 0.6) {
        const pairs = pairGames(save, db.matches), map = mapPlayers(pairs, db.players), games = save.games.filter(x => !pairs.has(x) && x.log.length >= 11);
        if (games.some(x => x.log.some(e => !map[e.pid]))) { imp = { save, pairs, map }; saveDialog(); return flash('Wskaż nowych zawodników i kliknij Importuj, a potem jeszcze raz „Zapisz mecz”.'); }
        if (games.length && !applyImport(save, pairs, map, games, JSON.stringify(db))) return;
      }
    }
    // 2. statystyki z ekranu
    const f = czFind(g);
    if (!f) return alert(`${g.solo ? 'Nie znalazłem meczu z takimi ocenami zawodników.' : `Nie mam jeszcze składu z meczu z: ${g.opp}.`}\n\nZapisz karierę w grze i kliknij „Zapisz mecz” jeszcze raz. Zrzuty czekają.`);
    const before = JSON.stringify(db), more = !!f.m.scr, notes = czAttach(f.m, g, f.cand);
    if (!persist()) { db = JSON.parse(before); return; }
    // 3. zrzuty kasujemy dopiero, gdy mecz naprawdę jest zapisany; nieodczytane zostają
    if (!JSON.parse(localStorage.getItem(KEY)).matches.some(m => m.id === f.m.id && m.scr)) throw new Error('mecz się nie zapisał, zrzuty zostają');
    const bad = new Set(g.zle.map(z => z.id)), ids = g.ids.filter(id => !bad.has(id));
    let gone = true;
    try { await czDelete(ids); } catch { gone = false; }
    F.season = f.m.season; go('hist'); matchDialog(f.m.id);
    flash(gone ? `${more ? 'Mecz uzupełniony' : 'Mecz zapisany'} ✓ Skasowane zrzuty: ${ids.length}${bad.size ? `, do sprawdzenia: ${bad.size}` : ''}` : 'Mecz zapisany ✓, ale czytnik nie odpowiada i zrzuty zostały.');
    if (notes.length) alert('Mecz zapisany, ale sprawdź:\n\n' + notes.map(n => '• ' + n).join('\n'));
  } catch (e) { alert('Nie udało się zapisać meczu z czytnika: ' + e.message); } finally { czBusy = false; }
}
async function czDrop(i) {
  const g = czGroups()[i];
  if (!g || !confirm(`Skasować ${g.ids.length} ${plural(g.ids.length, 'zrzut', 'zrzuty', 'zrzutów')} bez zapisywania?`)) return;
  try { await czDelete(g.ids); } catch (e) { alert('Nie udało się skasować zrzutów: ' + e.message); }
}

// ---------- widoki ----------
// Boisko: plama (jedna barwa, mocniej = częściej) albo punkty; atak w górę. half = tylko połowa z bramką.
function pitch({ heat: h = '', pts = [], half = false, title, max = 9 }) {
  const H = half ? 67 : 133, cw = 100 / HEAT_W, ch = 133 / HEAT_H, vals = Array.isArray(h) ? h : [...h].map(Number);
  const cells = vals.map((v, i) => (v > 0 ? `<rect x="${r1((i % HEAT_W) * cw)}" y="${r1(Math.floor(i / HEAT_W) * ch)}" width="${r1(cw + 0.1)}" height="${r1(ch + 0.1)}" fill-opacity="${(0.12 + (0.88 * v) / max).toFixed(2)}"/>` : '')).join('');
  const marks = pts.map(([x, y]) => `<circle cx="${x / 10}" cy="${r1(y * 0.133)}" r="2.6"/>`).join('');
  const box = (y, d) => `<path d="M20,${y}v${16 * d}h60v${-16 * d}M36,${y}v${5.5 * d}h28v${-5.5 * d}"/>`;
  return `<figure class="pitch0"><svg viewBox="-1 -1 102 ${H + 2}" role="img" aria-label="${esc(title)}" data-t="${esc(title)} · atak w górę"><g class="heat">${cells}</g><g class="lines"><rect width="100" height="${H}"/>${box(0, 1)}${half ? '<path d="M36,66.5a14,14 0 0 1 28,0"/>' : `${box(133, -1)}<path d="M0,66.5h100"/><circle cx="50" cy="66.5" r="14"/>`}</g><g class="dots">${marks}</g></svg><figcaption>${esc(title)}</figcaption></figure>`;
}
const rowNames = (T, k) => T[k][1].filter(Boolean);
const fmtN = (v, name = '') => (v == null ? '—' : Number.isInteger(v) && !/Oczekiwane|xG|km\)/.test(name) ? v : fx(v));
const MAPNAMES = { pod: 'Ustawianie się', pos: 'Z piłką', str: 'Strzały', pdn: 'Podania', obr: 'Odbiory', br: 'Strzały rywali' };
const playerMaps = m => Object.entries(MAPNAMES).filter(([k]) => m[k]?.length).map(([k, t]) => pitch(typeof m[k] === 'string' ? { heat: m[k], title: t } : { pts: m[k], title: t, half: k === 'br' })).join('');

// Okno meczu: pełne statystyki obu drużyn.
function teamStats(m) {
  if (!m.scr) return '';
  const { t, m: maps } = m.scr;
  const sec = (k, f) => {
    const mp = f && maps[k] ? [0, 1].map(i => pitch({ ...f(maps[k][i]), title: i ? m.opp : db.club })).join('') : '';
    if (!t[k] && !mp) return '';
    const rows = t[k] ? rowNames(DRUZYNA, k).map((n, i) => { const [a, b] = [t[k][0][i], t[k][1][i]]; return `<tr><td class="num">${a > b ? `<b>${fmtN(a, n)}</b>` : fmtN(a, n)}</td><td>${n}</td><td>${b > a ? `<b>${fmtN(b, n)}</b>` : fmtN(b, n)}</td></tr>`; }).join('') : '';
    return `<details${k === 'pod' ? ' open' : ''}><summary>${DRUZYNA[k]?.[0] || 'Posiadanie piłki'}</summary>${mp ? `<div class="pitches">${mp}</div>` : ''}${rows ? `<table class="t vs"><tbody>${rows}</tbody></table>` : ''}</details>`;
  };
  return `<section><h2>Statystyki z gry <small>po lewej ${esc(db.club)}, po prawej ${esc(m.opp)}</small></h2>${sec('pod')}${sec('pos', h => ({ heat: h }))}${sec('str', p => ({ pts: p, half: true }))}${sec('pdn')}${sec('obr', p => ({ pts: p }))}</section>`;
}
// Okno zawodnika w jednym meczu.
function perfDialog(mid, id) {
  const m = db.matches.find(x => x.id === mid), s = m?.ps[id]?.scr;
  if (!s) return;
  const tabs = Object.keys(GRACZ).filter(k => s.t[k] && (k !== 'br' || P(id).pos === 'GK')).map(k => `<div><h4>${GRACZ[k][0]}</h4><table class="t"><tbody>${rowNames(GRACZ, k).map((n, i) => `<tr class="${s.t[k][i] ? '' : 'idle'}"><td>${n.replace(/ wzgl(ędem|\.) śr\. zespołu/, '')}</td><td class="num">${fmtN(s.t[k][i], n)}</td></tr>`).join('')}</tbody></table></div>`).join('');
  openDlg(`<header class="dlg-h"><div><h3>${esc(P(id).name)} ${rBadge(num(m.ps[id].r))}</h3><span class="muted">${esc(mLabel(m))} · ${TYPES[m.type]} · ${esc(m.season)}</span></div><button class="x" data-act="close" aria-label="Zamknij">✕</button></header>
    <div class="pitches">${playerMaps(s.m)}</div><div class="perf">${tabs}</div>
    <div class="dlg-actions"><button data-act="match" data-id="${m.id}">Wróć do meczu</button><button data-act="player" data-id="${id}">Karta zawodnika</button></div>`);
}
// Karta zawodnika: suma szczegółowych statystyk z wybranych meczów. Wiersz: [nazwa, zakładka, liczba, udane].
const DETAILS = [
  ['Obronione strzały', 'br', 'Strzały celne', 'Obrony'], ['Strzały celne', 'str', 'Strzały', 'Strzały celne'], ['xG', 'str', 'Oczekiwane bramki (bez karnych)'],
  ['Podania celne', 'pdn', 'Podania', 'Celne'], ['Kluczowe podania', 'pdn', 'Kluczowe podania'], ['Oczekiwane asysty (xA)', 'pdn', 'Oczekiwane asysty'], ['Udane dośrodkowania', 'pdn', 'Próby dośrodkowań', 'Udane dośrodkowania'],
  ['Udane dryblingi', 'pos', 'Dryblingi', 'Udane dryblingi'], ['Wygrane pojedynki ofensywne', 'obr', 'Pojedynki ofensywne', 'Wygrane pojedynki ofensywne'], ['Wygrane pojedynki defensywne', 'obr', 'Pojedynki defensywne', 'Wygrane pojedynki defensywne'],
  ['Udane odbiory', 'obr', 'Odbiory tradycyjne', 'Udane odbiory tradycyjne'], ['Przechwyty', 'obr', 'Przechwyty'], ['Wybicia', 'obr', 'Wybicia'], ['Wywalczone piłki', 'pod', 'Wywalczone piłki'], ['Straty piłki', 'pod', 'Straty piłki'],
  ['Dystans (km)', 'pod', 'Pokonana odl. wzgl. śr. zespołu (km)'], ['Sprinty (km)', 'pod', 'Dł. sprintów względem śr. zespołu (km)'],
];
function detailStats(ms, id) {
  const L = ms.map(m => m.ps[id]?.scr).filter(Boolean), gk = P(id).pos === 'GK';
  if (!L.length) return '';
  const rows = DETAILS.filter(d => gk || d[1] !== 'br').map(([label, k, a, b]) => {
    const X = L.filter(x => x.t[k]), tot = n => r1(sum(X, x => x.t[k][rowNames(GRACZ, k).indexOf(n)])), all = tot(a);
    return X.length ? `<tr><td>${label}</td><td class="num">${b ? `${fmtN(tot(b))} / ${fmtN(all)}` : fmtN(all, a)}</td><td class="num">${b ? (all ? pct(tot(b) / all) : '—') : ''}</td><td class="num">${fx((b ? tot(b) : all) / X.length)}</td></tr>` : '';
  }).join('');
  const maps = ['pod', 'pos', gk ? 'br' : 'str', 'obr'].map(k => {
    const v = L.map(x => x.m[k]).filter(x => x?.length);
    if (!v.length) return '';
    if (typeof v[0] !== 'string') return pitch({ pts: v.flat(), title: MAPNAMES[k], half: k === 'br' });
    const s = Array.from({ length: HEAT_W * HEAT_H }, (_, i) => sum(v, h => +h[i]));
    return pitch({ heat: s, max: Math.max(...s), title: MAPNAMES[k] });
  }).join('');
  return `<section><h2>Szczegółowo <small>z ekranów gry · ${nM(L.length)}</small></h2><div class="pitches">${maps}</div><table class="t"><thead><tr><th></th><th class="num">Razem</th><th class="num">Skuteczność</th><th class="num">Na mecz</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

Object.assign(ACT, { czSave: el => czSave(+el.dataset.i), czDrop: el => czDrop(+el.dataset.i), perf: el => perfDialog(el.dataset.m, el.dataset.id) });
czTick();
