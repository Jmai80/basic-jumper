'use strict';
/* Basic Jumper: hoppa uppåt på slumpade plattformar.
   Världen är 400 enheter bred. y växer nedåt, så högre upp = mindre y. Marken ligger på y = 0. */
const $ = id => document.getElementById(id);
const cv = $('c'), g = cv.getContext('2d');

/* ---------- inställningar, ändra känslan här ---------- */
const B = 400, KUB = 34, PX_PER_M = 40;
const GRAV = 2000, HOPP = 900, FART = 310, ACC = 2600, STUDS = 1450, RAKET = 1150, RAKET_TID = 1.7;
const ZONER = [
  { m:0,   namn:'Ängen',      topp:[96,182,222],  bott:[190,232,240] },
  { m:80,  namn:'Molnen',     topp:[92,152,216],  bott:[214,234,246] },
  { m:180, namn:'Skymningen', topp:[74,48,112],   bott:[243,150,104] },
  { m:300, namn:'Rymden',     topp:[13,12,36],    bott:[42,32,92] },
];
const BLEK = '#1d1b3a';
const lugn = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- lagring ---------- */
const lager = {
  las(k, d){ try { const v = localStorage.getItem('basicjumper_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  skriv(k, v){ try { localStorage.setItem('basicjumper_' + k, JSON.stringify(v)); } catch (e) {} }
};
let rekord = lager.las('rekord', 0), rekordM = lager.las('rekordM', 0), tyst = lager.las('tyst', false);

/* ---------- ljud ---------- */
let ac = null;
function vackLjud(){ if (tyst) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
function ton(f, f2, tid, typ = 'square', vol = .06, nar = 0){
  if (tyst || !ac) return;
  const t = ac.currentTime + nar, o = ac.createOscillator(), v = ac.createGain();
  o.type = typ; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + tid);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + tid);
  o.connect(v).connect(ac.destination); o.start(t); o.stop(t + tid + .02);
}
const ljud = {
  hopp:() => ton(230, 470, .13), studs:() => ton(200, 1100, .3, 'triangle', .16),
  stjarna:() => { ton(990, 990, .07); ton(1320, 1320, .14, 'square', .06, .07); },
  knak:() => ton(170, 70, .16, 'sawtooth', .07), raket:() => ton(90, 640, 1.5, 'sawtooth', .07),
  zon:() => [523,659,784].forEach((f,i) => ton(f, f, .16, 'triangle', .13, i * .1)),
  slut:() => [392,330,262,196].forEach((f,i) => ton(f, f * .97, .2, 'square', .06, i * .14))
};

/* ---------- vy ---------- */
let skala = 1, VB = 400, VH = 680, ox = 0;
function matt(){
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const s = Math.min(w / B, h / 680); VB = w / s; VH = h / s; ox = (VB - B) / 2; skala = s * d;
}
addEventListener('resize', matt); matt();

/* ---------- läge ---------- */
const slump = (a, b) => a + Math.random() * (b - a);
const klamp = (v, a, b) => Math.max(a, Math.min(b, v));
let fas = 'start';               // start | spel | paus | slut
let S;                           // allt som hör till en runda
function nyRunda(){
  S = { x:B/2 - KUB/2, y:-KUB, fy:-KUB, vx:0, vy:0, mark:null, koy:0, buf:0, haller:false, riktning:1, plat:0, raket:0, svav:false,
    cam:-VH * .72, rull:false, topp:0, stj:0, tid:0, zon:0, plattor:[], saker:[], part:[], hy:0, hx:B/2, forraSpro:false, sedanRaket:0, blink:2 };
  S.plattor.push({ x:-2000, y:0, w:4400, typ:'mark', t:0 });
  fyllPa();
}

/* Svårighet 0..1, full vid 380 meter */
const svar = y => klamp(-y / PX_PER_M / 380, 0, 1);

/* Huvudvägen: varje ny plattform går alltid att nå från den förra. Extra plattformar läggs bredvid. */
function fyllPa(){
  while (S.hy > S.cam - 300){
    const s = svar(S.hy), gap = slump(78 + s * 34, 112 + s * 44), w = slump(104 - s * 34, 122 - s * 34);
    const y = S.hy - gap;
    // Tid i luften tills kuben faller ner på den nya höjden, minus marginal för att reagera
    const luft = (HOPP + Math.sqrt(HOPP * HOPP - 2 * GRAV * gap)) / GRAV;
    const rack = Math.min(luft * FART * .62, 215);
    let x, mitt, f = 0;
    do { mitt = klamp(S.hx + slump(-rack, rack), w / 2 + 4, B - w / 2 - 4); } while (Math.abs(mitt - S.hx) < 45 && ++f < 8);
    x = mitt - w / 2;
    let typ = 'vanlig'; const r = Math.random();
    if (s > .04 && r < .1 + s * .26) typ = 'ror';
    else if (s > .1 && !S.forraSpro && r > .9 - s * .26) typ = 'spro';
    S.forraSpro = typ === 'spro';
    const p = { x, y, w, typ, t:slump(0, 6), bas:x, amp:0, v:0, borta:0, fjader:false, vag:true };
    if (typ === 'ror'){ p.amp = Math.min(40 + s * 45, x - 4, B - w - x - 4); if (p.amp < 18) { p.typ = 'vanlig'; p.amp = 0; } p.v = 1 + s * .9; }
    if (p.typ === 'vanlig' && Math.random() < .09 && y < -400) p.fjader = true;
    S.plattor.push(p);
    // Bonus: stjärna ovanför, eller en sällsynt raket
    if (y < -3200 && S.sedanRaket > 34 && Math.random() < .12 && !p.fjader){ S.saker.push({ typ:'raket', p, dx:w / 2, dy:-30 }); S.sedanRaket = 0; }
    else if (!p.fjader && Math.random() < .3) S.saker.push({ typ:'stjarna', p, dx:w / 2, dy:-34 });
    S.sedanRaket++;
    // Sidoplattform på fri plats, ofta med en stjärna som lockar
    if (Math.random() < .42 - s * .12){
      const w2 = slump(56, 78), x2 = mitt < B / 2 ? slump(Math.max(x + w + 26, B / 2), B - w2 - 6) : slump(6, Math.min(x - w2 - 26, B / 2 - w2));
      const fri = p.amp + 12;
      if (x2 > 4 && x2 + w2 < B - 4 && (x2 > x + w + fri || x2 + w2 < x - fri)){
        const q = { x:x2, y:y + slump(-26, 26), w:w2, typ:s > .1 && Math.random() < .45 ? 'spro' : 'vanlig', t:0, bas:x2, amp:0, v:0, borta:0, fjader:false };
        S.plattor.push(q);
        if (Math.random() < .6) S.saker.push({ typ:'stjarna', p:q, dx:w2 / 2, dy:-34 });
      }
    }
    S.hy = y; S.hx = mitt;
  }
  const botten = S.cam + VH + 200;
  S.plattor = S.plattor.filter(p => p.y < botten); S.saker = S.saker.filter(o => !o.tagen && o.p.y < botten);
}

function damm(x, y, n, farg, kraft = 1){
  for (let i = 0; i < n && S.part.length < 160; i++) S.part.push({ x, y, vx:slump(-130, 130) * kraft, vy:slump(-150, 10) * kraft, l:slump(.3, .6), s:slump(3, 7), farg });
}

/* ---------- styrning ---------- */
const tryck = { v:false, h:false, upp:false }, finger = { v:false, h:false, upp:false };
const KARTA = { ArrowLeft:'v', KeyA:'v', ArrowRight:'h', KeyD:'h', ArrowUp:'upp', KeyW:'upp', Space:'upp' };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyP' || e.code === 'Escape'){ if (!$('topp').hidden) stangTopp(); else if (fas === 'spel') pausa(); else if (fas === 'paus') fortsatt(); return; }
  if (e.code === 'KeyM' && !e.repeat){ vaxlaLjud(); return; }
  const k = KARTA[e.code]; if (!k || fas !== 'spel') return;
  e.preventDefault(); if (k === 'upp' && !e.repeat) S.buf = .12; tryck[k] = true;
});
addEventListener('keyup', e => { const k = KARTA[e.code]; if (k) tryck[k] = false; });
function slapp(){ for (const o of [tryck, finger]) o.v = o.h = o.upp = false; }

/* Mobilen spelas som Doodle Jump: luta för att styra, kuben studsar själv och kanterna hänger ihop.
   Saknas lutningssensor, eller vill man hellre, styr man genom att hålla på skärmens vänstra eller högra halva. */
let arTouch = matchMedia('(pointer:coarse)').matches, mobil = false, lutning = null;
addEventListener('touchstart', () => { if (!arTouch){ arTouch = true; tipsText(); } }, { passive:true });
function skarmvinkel(){ const a = screen.orientation?.angle ?? window.orientation ?? 0; return (a + 360) % 360; }
addEventListener('deviceorientation', e => {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, c = e.gamma * Math.PI / 180, a = skarmvinkel();
  // Hur mycket skärmens högra kant pekar nedåt (sinus av vinkeln), oavsett hur telefonen hålls
  lutning = a === 90 ? Math.sin(b) : a === 270 ? -Math.sin(b) : (a === 180 ? -1 : 1) * Math.cos(b) * Math.sin(c);
});
const LUT_FULL = Math.sin(20 * Math.PI / 180), LUT_DOD = .02;   // full fart vid 20 graders lutning
function lutfart(){ if (lutning == null) return 0; const u = Math.max(0, Math.abs(lutning) - LUT_DOD) / (LUT_FULL - LUT_DOD); return Math.sign(lutning) * Math.min(1, u); }
async function fragaLutning(){   // iPhone kräver att man godkänner, och frågan måste komma från ett tryck
  const D = window.DeviceOrientationEvent;
  if (arTouch && lutning == null && D && D.requestPermission) try { await D.requestPermission(); } catch (e) {}
}
{
  let id = null;
  const las = e => { finger.v = e.clientX < innerWidth / 2; finger.h = !finger.v; };
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || fas !== 'spel') return; id = e.pointerId; las(e); });
  cv.addEventListener('pointermove', e => { if (e.pointerId === id) las(e); });
  for (const n of ['pointerup','pointercancel']) addEventListener(n, e => { if (e.pointerId === id){ id = null; finger.v = finger.h = false; } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
}
screen.orientation?.addEventListener?.('change', () => pausa());
// Man rör inte skärmen när man lutar, så håll den tänd
let vaken = null;
async function hallVaken(pa){ try { if (pa && mobil) vaken = await navigator.wakeLock?.request('screen'); else { await vaken?.release(); vaken = null; } } catch (e) {} }

/* ---------- ett steg i spelet ---------- */
// Avstånd i sidled från kubens mitt. På mobil hänger kanterna ihop.
function avst(x){ const d = Math.abs(x - S.x - KUB / 2); return mobil ? Math.min(d, B - d) : d; }
const over = p => p.typ === 'mark' || avst(p.x + p.w / 2) <= p.w / 2 + KUB / 2 - 5;
function steg(dt){
  S.tid += dt;
  const v = tryck.v || finger.v, h = tryck.h || finger.h, upp = tryck.upp || mobil;
  // plattformar
  for (const p of S.plattor){
    p.t += dt;
    if (p.typ === 'ror'){ const nx = p.bas + Math.sin(p.t * p.v) * p.amp; if (S.mark === p) S.x += nx - p.x; p.x = nx; }
    if (p.typ === 'spro' && p.borta){
      p.borta += dt;
      if (p.borta > .45 && !p.trasig){ p.trasig = true; damm(p.x + p.w / 2, p.y + 6, 10, '#8a6a55'); ljud.knak(); if (S.mark === p){ S.mark = null; S.koy = .08; } }
      if (p.borta > 2.6){ p.borta = 0; p.trasig = false; }   // växer tillbaka, så att man aldrig fastnar
    }
  }
  // sidled
  const mal = (h || v ? (h ? 1 : 0) - (v ? 1 : 0) : mobil ? lutfart() : 0) * FART * (mobil ? 1.15 : 1);
  if (mal) S.riktning = Math.sign(mal);
  const d = ACC * (S.mark ? 1.3 : 1) * dt; S.vx += klamp(mal - S.vx, -d, d);
  S.x += S.vx * dt;
  if (mobil){ if (S.x < -KUB / 2) S.x += B; else if (S.x > B - KUB / 2) S.x -= B; }
  else if (S.x < 0){ S.x = 0; S.vx = 0; }
  else if (S.x > B - KUB){ S.x = B - KUB; S.vx = 0; }
  // hopp: liten nåd efter kanten (koy) och före landning (buf); håll inne för att fortsätta studsa
  S.buf = Math.max(0, S.buf - dt); S.koy = S.mark ? .09 : Math.max(0, S.koy - dt);
  if ((S.buf > 0 || (upp && S.mark)) && S.koy > 0 && S.raket <= 0){
    S.vy = -HOPP; S.haller = true; S.mark = null; S.koy = S.buf = 0; S.plat = -.22; damm(S.x + KUB / 2, S.y + KUB, 5, '#fff', .6); ljud.hopp(); S.rull = true;
  }
  if (S.haller && !upp && S.vy < -380){ S.vy = -380; S.haller = false; }   // kort tryck = lågt hopp
  S.fy = S.y;
  if (S.raket > 0){
    S.raket -= dt; S.vy = S.raket > 0 ? -RAKET : -620; S.haller = false; S.mark = null; S.svav = true;   // svävar ner mjukt tills den landat
    if (Math.random() < .5) S.part.push({ x:S.x + slump(8, 26), y:S.y + KUB + 12, vx:slump(-30, 30), vy:slump(150, 300), l:.35, s:slump(5, 10), farg:Math.random() < .5 ? '#ffd23f' : '#ff8a1f' });
  } else S.vy = Math.min(S.vy + GRAV * dt, S.svav ? 230 : 1100);
  S.y += S.vy * dt;
  // landning, bara uppifrån
  if (S.mark){
    const p = S.mark;
    if (!over(p)) S.mark = null; else { S.y = p.y - KUB; S.vy = 0; }
  }
  if (!S.mark && S.vy >= 0){
    for (const p of S.plattor){
      if (p.trasig || !over(p)) continue;
      if (S.fy + KUB <= p.y + 1 && S.y + KUB >= p.y){
        S.y = p.y - KUB;
        if (p.fjader && avst(p.x + p.w / 2) < 34){ S.vy = -STUDS; S.svav = false; S.haller = false; p.tryckt = .25; S.plat = -.3; ljud.studs(); damm(S.x + KUB / 2, p.y, 10, '#ffd23f'); S.rull = true; }
        else {
          if (S.vy > 250){ S.plat = klamp(S.vy / 2600, .1, .34); damm(S.x + KUB / 2, p.y, 4, '#fff', .7); }
          S.mark = p; S.vy = 0; S.svav = false; if (p.typ === 'spro' && !p.borta) p.borta = .001;
        }
        break;
      }
    }
  }
  for (const p of S.plattor) if (p.tryckt > 0) p.tryckt -= dt;
  // stjärnor och raketer
  for (const o of S.saker){
    const sx = o.p.x + o.dx, sy = o.p.y + o.dy;
    if (avst(sx) < 31 && Math.abs(sy - S.y - KUB / 2) < 33){
      o.tagen = true;
      if (o.typ === 'stjarna'){ S.stj++; ljud.stjarna(); damm(sx, sy, 7, '#ffd23f'); }
      else { S.raket = RAKET_TID; ljud.raket(); }
    }
  }
  if (S.saker.some(o => o.tagen)) S.saker = S.saker.filter(o => !o.tagen);
  S.plat += -S.plat * Math.min(1, dt * 13);
  for (const p of S.part){ p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; }
  S.part = S.part.filter(p => p.l > 0);
  // höjd, zoner och kamera
  S.topp = Math.max(S.topp, Math.floor(-(S.y + KUB) / PX_PER_M));
  const z = ZONER.findLastIndex ? ZONER.findLastIndex(q => S.topp >= q.m) : ZONER.reduce((a, q, i) => S.topp >= q.m ? i : a, 0);
  if (z > S.zon){ S.zon = z; visaZon(ZONER[z].namn); ljud.zon(); }
  const onskad = S.y - VH * .42;
  if (onskad < S.cam) S.cam += (onskad - S.cam) * Math.min(1, dt * 9);
  if (S.rull && S.topp >= 3 && !S.svav) S.cam -= rullfart() * dt;
  fyllPa();
  if (S.y > S.cam + VH + 30) slut();
}
/* Kameran kryper uppåt av sig själv, fortare ju högre man är */
const rullfart = () => 26 + 74 * Math.min(1, S.topp / 380) + Math.max(0, S.topp - 380) * .035;
const poang = () => S.topp + S.stj * 10;

/* ---------- rita ---------- */
const bl = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = a => `rgb(${a})`;
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
function himmel(m){
  let i = ZONER.length - 1; while (i > 0 && m < ZONER[i].m) i--;
  const a = ZONER[i], b = ZONER[i + 1]; if (!b) return a;
  const t = klamp((m - (b.m - 35)) / 45, 0, 1); return { topp:bl(a.topp, b.topp, t), bott:bl(a.bott, b.bott, t) };
}
function kvadratMoln(x, y, s, farg){ g.fillStyle = farg; g.fillRect(x, y, s * 3, s); g.fillRect(x + s * .6, y - s * .7, s * 1.5, s); g.fillRect(x - s * .6, y + s * .35, s * 4.3, s * .65); }
function bakgrund(){
  const mitt = -(S.cam + VH * .5) / PX_PER_M, h = himmel(mitt);
  const gr = g.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, rgb(h.topp)); gr.addColorStop(1, rgb(h.bott));
  g.fillStyle = gr; g.fillRect(0, 0, VB, VH);
  // stjärnhimmel
  const natt = klamp((mitt - 215) / 90, 0, 1);
  if (natt > 0){
    g.fillStyle = '#fff'; const p = -S.cam * .06, ant = Math.ceil(VB * VH / 5200);
    for (let i = 0; i < ant; i++){ const s = hash(i + 9) < .85 ? 2 : 4; g.globalAlpha = natt * (.35 + .6 * hash(i + 77)); g.fillRect(hash(i) * VB, (hash(i + 500) * VH + p * (s / 2)) % VH, s, s); }
    g.globalAlpha = 1;
    // fyrkantig planet som sakta glider förbi
    const py = -120 + (mitt - 300) * 1.6, pv = VH + 300, yy = ((py % pv) + pv) % pv - 150;
    if (mitt > 290){ const px = VB * .72; g.fillStyle = '#e0a458'; g.fillRect(px, yy, 86, 86); g.fillStyle = '#c17f3a'; g.fillRect(px, yy + 20, 86, 12); g.fillRect(px, yy + 52, 86, 18); g.fillStyle = '#f3d6a0'; g.fillRect(px - 26, yy + 40, 138, 7); }
  }
  // sol som går ner i skymningen
  if (mitt < 290){ const sy = 90 + klamp((mitt - 120) / 150, 0, 1) * (VH + 60), k = klamp((mitt - 120) / 80, 0, 1); g.fillStyle = rgb(bl([255,226,110], [255,112,72], k)); g.fillRect(VB * .74, sy, 64, 64); }
  // moln i två djup
  const m1 = klamp((mitt + 30) / 60, .35, 1) * klamp((275 - mitt) / 60, 0, 1);
  if (m1 > 0) for (const [fart, st, a, n] of [[.18, 20, .45, 5], [.4, 32, .75, 4]]){
    g.globalAlpha = a * m1; const hj = VH + 260;
    for (let i = 0; i < n; i++){
      const rad = i * hj / n - S.cam * fart, varv = Math.floor(rad / hj), y = ((rad % hj) + hj) % hj - 130;
      const x = hash(i * 7 + varv * 31 + st) * (VB + 120) - 110;
      kvadratMoln(x, y, st, rgb(bl([255,255,255], [255,186,160], klamp((mitt - 160) / 50, 0, 1))));
    }
  }
  g.globalAlpha = 1;
  // kullar av block vid ängen
  if (S.cam > -VH - 700) for (const [f, farg, hojd, bredd] of [[.45, '#9cd08a', 150, 74], [.7, '#6fb767', 86, 52]]){
    g.fillStyle = farg; const y0 = -S.cam * f + VH * .72 * (1 - f);
    for (let i = -1; i < VB / bredd + 1; i++){ const hh = hojd * (.45 + .55 * hash(i * 3 + bredd)); g.fillRect(i * bredd, y0 - hh, bredd + 1, hh + 400); }
  }
}
function ritaPlatta(p){
  const x = p.x, y = p.y, w = p.w, m = -y / PX_PER_M;
  if (p.typ === 'mark'){
    g.fillStyle = '#4f9c4a'; g.fillRect(-ox - 10, 0, VB + 20, 18); g.fillStyle = '#8a5a35'; g.fillRect(-ox - 10, 18, VB + 20, 600);
    g.fillStyle = '#6f4527'; for (let i = 0; i < 26; i++) g.fillRect(-ox + hash(i) * VB, 34 + hash(i + 40) * 180, 14, 14);
    g.fillStyle = '#3f8340'; for (let i = -Math.ceil(ox / 28); i < (B + ox) / 28; i++) g.fillRect(i * 28 + hash(i + 3) * 14, -7, 5, 8);
    return;
  }
  if (p.trasig){
    if (p.borta > 1.9){ g.globalAlpha = (p.borta - 1.9) / 1.4; g.fillStyle = '#b08d74'; g.fillRect(x, y, w, 14); g.globalAlpha = 1; } return;
  }
  const z = m < 80 ? 0 : m < 180 ? 1 : m < 300 ? 2 : 3, kant = z === 3 ? '#f4f6fb' : BLEK;   // ljus kant i rymden, annars syns inget
  let sx = 0, sy = 0; if (p.borta && !lugn){ sx = slump(-1.5, 1.5); sy = slump(0, 1.5); }
  g.save(); g.translate(x + sx, y + sy);
  if (p.typ === 'spro'){
    // sprucken skiva i tre bitar
    g.fillStyle = kant; g.fillRect(-3, -3, w + 6, 20); g.fillStyle = '#c9a184'; g.fillRect(0, 0, w, 14); g.fillStyle = '#e2c2a8'; g.fillRect(0, 0, w, 4);
    g.strokeStyle = kant; g.lineWidth = 3; g.beginPath(); for (const k of [.32, .68]){ g.moveTo(w * k - 4, -2); g.lineTo(w * k + 4, 5); g.lineTo(w * k - 3, 9); g.lineTo(w * k + 3, 16); } g.stroke();
  } else {
    const [a, b2] = [['#5fb457','#8a5a35'],['#ffffff','#b9d6ea'],['#ffc48a','#8d4a6e'],['#8be0e8','#4a4f8f']][z];
    g.fillStyle = kant; g.fillRect(-3, -3, w + 6, 24); g.fillStyle = b2; g.fillRect(0, 0, w, 18); g.fillStyle = a; g.fillRect(0, 0, w, 8);
    if (z === 0) for (let i = 6; i < w - 6; i += 17) g.fillRect(i, 7, 8, 4);
    if (p.typ === 'ror'){ // pilar visar att den rör sig
      g.fillStyle = '#ffd23f'; g.fillRect(0, 8, w, 10); g.fillStyle = BLEK; const c = w / 2;
      g.beginPath(); g.moveTo(c - 8, 9); g.lineTo(c - 8, 17); g.lineTo(c - 16, 13); g.moveTo(c + 8, 9); g.lineTo(c + 8, 17); g.lineTo(c + 16, 13); g.fill();
    }
  }
  if (p.fjader){
    const h = p.tryckt > 0 ? 20 : 11, c = w / 2;
    g.strokeStyle = kant; g.lineWidth = 3; g.beginPath(); g.moveTo(c - 11, -3); for (let i = 1; i <= 3; i++) g.lineTo(c + (i % 2 ? 11 : -11), -3 - h * i / 3); g.stroke();
    g.fillStyle = kant; g.fillRect(c - 19, -h - 11, 38, 10); g.fillStyle = '#ff5fa2'; g.fillRect(c - 16, -h - 8, 32, 4);
  }
  g.restore();
}
function ritaSak(o, t){
  const x = o.p.x + o.dx, y = o.p.y + o.dy + (lugn ? 0 : Math.sin(t * 3 + o.p.y) * 3);
  g.save(); g.translate(x, y);
  if (o.typ === 'stjarna'){
    g.beginPath(); for (let i = 0; i < 10; i++){ const r = i % 2 ? 6 : 13, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath();
    g.lineWidth = 6; g.lineJoin = 'miter'; g.strokeStyle = BLEK; g.stroke(); g.fillStyle = '#ffd23f'; g.fill();
  } else ritaRaket();
  g.restore();
}
function ritaRaket(){
  g.lineJoin = 'miter'; g.beginPath(); g.moveTo(0, -22); g.lineTo(10, -8); g.lineTo(10, 14); g.lineTo(-10, 14); g.lineTo(-10, -8); g.closePath();
  g.lineWidth = 6; g.strokeStyle = BLEK; g.stroke(); g.fillStyle = '#f4f6fb'; g.fill();
  g.fillStyle = '#ff8a1f'; g.fillRect(-10, 6, 20, 8); g.fillStyle = '#4aa3e0'; g.fillRect(-4, -6, 8, 8);
}
function ritaKub(t){
  const fall = S.vy > 520 && !S.mark, risk = S.y > S.cam + VH * .8, sp = S.plat;
  const b = KUB * (1 + sp * .8 + (S.vy < -300 ? -.07 : 0)), h = KUB * (1 - sp + (S.vy < -300 ? .09 : 0));
  g.save(); g.translate(S.x + KUB / 2, S.y + KUB);
  if (S.raket > 0) for (const k of [-1, 1]){ g.save(); g.translate(k * 27, -14); g.scale(.8, .8); ritaRaket(); g.restore(); }
  if (S.svav && S.raket <= 0){ // litet fallskärmssegel
    g.fillStyle = BLEK; g.fillRect(-29, -h - 33, 58, 15); g.fillRect(-26, -h - 20, 3, 22); g.fillRect(23, -h - 20, 3, 22);
    for (let i = 0; i < 4; i++){ g.fillStyle = i % 2 ? '#fff' : '#ffd23f'; g.fillRect(-26 + i * 13, -h - 30, 13, 9); }
  }
  if (!lugn) g.transform(1, 0, -S.vx / FART * .1, 1, 0, 0);
  g.fillStyle = BLEK; g.fillRect(-b / 2 - 3, -h - 3, b + 6, h + 6);
  g.fillStyle = '#e8362e'; g.fillRect(-b / 2, -h, b, h); g.fillStyle = '#ff6a5c'; g.fillRect(-b / 2, -h, b, 5);
  // ansiktet är hela personligheten: glad på marken, spänd uppåt, rädd när det går utför
  const tx = klamp(S.vx / FART, -1, 1) * 3.5, ty = -h * .62, blink = !fall && !risk && S.blink < .12;
  const oh = blink ? 2 : fall || risk ? 12 : 9;
  g.fillStyle = '#fff'; for (const k of [-1, 1]) g.fillRect(k * 8 - 4 + tx, ty - oh / 2, 8, oh);
  if (!blink){ g.fillStyle = BLEK; const px = klamp(S.vx / FART, -1, 1) * 2, py = S.vy < -200 ? -2.5 : fall ? 2.5 : 0; for (const k of [-1, 1]) g.fillRect(k * 8 - 2 + tx + px, ty - 2 + py, 4, 5); }
  g.fillStyle = BLEK; g.strokeStyle = BLEK; g.lineWidth = 3; const my = -h * .27;
  if (fall || risk) g.fillRect(-4 + tx, my - 3, 8, 8);
  else if (S.raket > 0){ g.fillRect(-7 + tx, my - 3, 14, 7); }
  else if (S.vy < -200) g.fillRect(-5 + tx, my, 10, 3);
  else { g.beginPath(); g.moveTo(-7 + tx, my - 2); g.lineTo(-4 + tx, my + 2); g.lineTo(4 + tx, my + 2); g.lineTo(7 + tx, my - 2); g.stroke(); }
  g.restore();
}
function rita(t){
  g.setTransform(skala, 0, 0, skala, 0, 0);
  bakgrund();
  g.save(); g.translate(ox, -S.cam);
  if (rekordM > 5 && fas !== 'start'){
    const y = -rekordM * PX_PER_M;
    if (y > S.cam - 20 && y < S.cam + VH){ g.fillStyle = '#fff'; g.globalAlpha = .85; for (let x = 0; x < B; x += 24) g.fillRect(x, y, 14, 3); g.globalAlpha = 1; g.font = '700 14px Rubik,sans-serif'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = BLEK; g.strokeText('Ditt högsta: ' + rekordM + ' m', 6, y - 8); g.fillText('Ditt högsta: ' + rekordM + ' m', 6, y - 8); }
  }
  for (const p of S.plattor) if (p.y > S.cam - 40 && (fas !== 'start' || p.typ === 'mark')) ritaPlatta(p);
  for (const o of S.saker) if (fas !== 'start' && o.p.y > S.cam - 80 && !o.p.trasig) ritaSak(o, t);
  for (const p of S.part){ g.globalAlpha = Math.min(1, p.l * 3); g.fillStyle = p.farg; g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); } g.globalAlpha = 1;
  if (mobil && (S.x < 0 || S.x > B - KUB)){ // halva kuben på varje sida
    g.save(); g.beginPath(); g.rect(0, S.cam, B, VH); g.clip(); ritaKub(t);
    const x = S.x; S.x += x < 0 ? B : -B; ritaKub(t); S.x = x; g.restore();
  } else ritaKub(t);
  g.restore();
  // väggarna vid sidan av banan på breda skärmar
  if (ox > 2 && fas !== 'start'){ g.fillStyle = 'rgba(29,27,58,.42)'; g.fillRect(0, 0, ox, VH); g.fillRect(ox + B, 0, ox + 2, VH); }
}

/* ---------- slinga med fast tidssteg, lika snabbt på alla skärmar ---------- */
const DT = 1 / 120; let forra = 0, rest = 0, vilat = 0;
function slinga(ms){
  requestAnimationFrame(slinga);
  const d = Math.min((ms - forra) / 1000, .1); forra = ms;
  S.blink -= d; if (S.blink < 0) S.blink = slump(2, 5);
  if (fas === 'spel'){
    rest += d; while (rest >= DT && fas === 'spel'){ rest -= DT; steg(DT); }
    $('poang').textContent = poang(); $('hojd').textContent = S.topp + ' m';
  } else if (fas === 'start'){
    // kuben småhoppar på startskärmen
    if (!lugn){ vilat += d; const c = vilat % 1.5; S.y = -KUB - (c < .55 ? Math.sin(c / .55 * Math.PI) * 46 : 0); S.vy = c < .27 ? -400 : 0; S.plat = c > .55 && c < .68 ? .2 : 0; }
  }
  rita(ms / 1000);
}

/* ---------- skärmar ---------- */
function visaZon(namn){ const e = $('zon'); e.textContent = namn; e.classList.remove('pa'); void e.offsetWidth; e.classList.add('pa'); }
let tipsTid = 0;
function tips(text){ const e = $('tips2'); clearTimeout(tipsTid); e.textContent = text; e.hidden = !text; if (text) tipsTid = setTimeout(() => { e.hidden = true; }, 5000); }
async function borja(){
  vackLjud(); await fragaLutning(); mobil = arTouch; nyRunda(); slapp(); rest = 0; fas = 'spel';
  for (const id of ['start','slut','pausruta','topp']) $(id).hidden = true;
  $('hud').hidden = false; document.activeElement?.blur(); visaZon(ZONER[0].namn); hallVaken(true); tips('');
  if (mobil) setTimeout(() => { if (fas === 'spel') tips(lutning == null ? 'Håll på skärmens vänstra eller högra sida för att styra' : 'Luta telefonen för att styra'); }, 500);
}
function pausa(){ if (fas !== 'spel') return; fas = 'paus'; slapp(); $('pausruta').hidden = false; hallVaken(false); $('fortsatt').focus(); }
function fortsatt(){ if (fas !== 'paus') return; vackLjud(); fas = 'spel'; rest = 0; $('pausruta').hidden = true; hallVaken(true); document.activeElement?.blur(); }
addEventListener('blur', () => { slapp(); pausa(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pausa(); });

let runda = null;
function slut(){
  fas = 'slut'; slapp(); ljud.slut();
  const p = poang(), nytt = p > rekord;
  runda = { score:p, meters:S.topp, stars:S.stj, seconds:Math.max(1, Math.ceil(S.tid)) };
  if (nytt){ rekord = p; lager.skriv('rekord', p); }
  if (S.topp > rekordM){ rekordM = S.topp; lager.skriv('rekordM', rekordM); }
  $('hud').hidden = true; tips(''); hallVaken(false);
  $('slutRubrik').textContent = nytt && p > 0 ? 'Nytt rekord!' : 'Du ramlade';
  $('slutPoang').textContent = p;
  $('slutInfo').textContent = `${S.topp} meter och ${S.stj} ${S.stj === 1 ? 'stjärna' : 'stjärnor'}.` + (nytt ? '' : ` Ditt rekord är ${rekord}.`);
  $('sparform').hidden = p < 1; $('sparform').querySelector('button').disabled = false; $('namn').value = lager.las('namn', '');
  $('sparText').textContent = ''; $('slutLista').replaceChildren();
  setTimeout(() => { $('slut').hidden = false; $('slut').focus({ preventScroll:true }); }, 450);
}

/* ---------- topplistan (Supabase-projektet cityguess, se supabase/basicjumper_highscores.sql) ---------- */
const TABELL = 'https://jisleyrtpojsfjtlbplp.supabase.co/rest/v1/basicjumper_highscores';
const NYCKEL = 'sb_publishable_ts0hUrMnRc00kDfzeAZXsg_SZBQeETG';   // publik nyckel
async function anrop(q, opt = {}){
  const a = new AbortController(), t = setTimeout(() => a.abort(), 9000);
  try { const r = await fetch(TABELL + q, { ...opt, signal:a.signal, headers:{ apikey:NYCKEL, 'Content-Type':'application/json', ...opt.headers } }); if (!r.ok) throw new Error(r.status); return r.json(); }
  finally { clearTimeout(t); }
}
const hamtaTopp = n => anrop(`?select=id,name,score,meters&order=score.desc,created_at.asc&limit=${n}`);
function fyllLista(el, rader, jag){
  el.replaceChildren(...rader.map((r, i) => {
    const li = document.createElement('li'); if (r.id === jag) li.className = 'jag';
    for (const [t, k] of [[i + 1 + '.', ''], [r.name, 'n'], [r.score, '']]){ const s = document.createElement('span'); s.textContent = t; s.className = k; li.append(s); } return li;
  }));
}
$('sparform').onsubmit = async e => {
  e.preventDefault(); const namn = $('namn').value.trim(), denna = runda;
  if (!namn){ $('sparText').textContent = 'Skriv ditt namn först.'; $('namn').focus(); return; }
  const kn = $('sparform').querySelector('button'); kn.disabled = true; lager.skriv('namn', namn); $('sparText').textContent = 'Sparar …';
  try {
    const [rad] = await anrop('', { method:'POST', headers:{ Prefer:'return=representation' }, body:JSON.stringify({ name:namn, ...denna }) });
    if (denna !== runda) return; $('sparform').hidden = true; $('sparText').textContent = 'Sparat i topplistan.';
    const t = await hamtaTopp(5); if (denna !== runda) return; fyllLista($('slutLista'), t, rad.id);
    if (!t.some(r => r.id === rad.id)) $('sparText').textContent = 'Sparat. Här är de fem bästa:';
  } catch (f) { if (denna === runda && !$('sparform').hidden){ kn.disabled = false; $('sparText').textContent = 'Resultatet gick inte att spara. Kolla nätet och försök igen.'; } }
};
async function visaTopp(){
  $('topp').hidden = false; $('start').hidden = true; $('toppLista').replaceChildren(); $('toppText').textContent = 'Hämtar …'; $('stang').focus();
  try { const t = await hamtaTopp(10); fyllLista($('toppLista'), t); $('toppText').textContent = t.length ? '' : 'Ingen har sparat ett resultat än. Bli först!'; }
  catch (e) { $('toppText').textContent = 'Topplistan gick inte att hämta. Kolla nätet och försök igen.'; }
}
function stangTopp(){ $('topp').hidden = true; $('start').hidden = false; $('visaTopp').focus(); }

function vaxlaLjud(){ tyst = !tyst; lager.skriv('tyst', tyst); if (tyst) ac?.suspend(); else vackLjud(); ljudIkon(); }
function ljudIkon(){
  $('ljud').setAttribute('aria-label', tyst ? 'Slå på ljudet' : 'Stäng av ljudet');
  $('ljud').innerHTML = `<svg viewBox="0 0 20 20"><path d="M2 7h4l5-4v14l-5-4H2z"/><path d="${tyst ? 'M13 7l5 6M18 7l-5 6' : 'M13.5 7v6M16.5 5v10'}" stroke="currentColor" stroke-width="2" fill="none"/></svg>`;
}
$('spela').onclick = $('igen').onclick = $('omP').onclick = borja;
$('fortsatt').onclick = fortsatt; $('paus').onclick = pausa; $('visaTopp').onclick = visaTopp; $('stang').onclick = stangTopp;
$('ljud').onclick = () => { vaxlaLjud(); $('ljud').blur(); };
function tipsText(){
  $('tipsText').textContent = arTouch ? 'Luta telefonen för att styra. Kuben hoppar själv, och åker du ut på ena sidan kommer du in på den andra.'
    : 'Styr med piltangenterna eller A och D. Hoppa med mellanslag, håll inne för att hoppa högre.';
}
tipsText(); ljudIkon(); nyRunda(); requestAnimationFrame(slinga);
