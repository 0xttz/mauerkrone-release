// Stimmen: Rufe der Truppen, Alarm der Wache, Leute im Dorf und alles, was in der Sprechblase steht.
//   Gibt es eine Aufnahme (assets/stimmen/, gemacht mit tools/stimmen.mjs), spielt sie. Sonst liest auf Wunsch die Rechnerstimme (Einstellungen, Ton), sonst bleibt es still. Der Text steht immer da.
//   ruf(figur, anlass)    Truppe antwortet; true = erledigt, false = keine Aufnahme, dann murmelt sie wie bisher (js/audio/audio.js)
//                         Jede zweite Einheit spricht mit der zweiten Stimme ihrer Truppe. Beim Burgherrn entscheidet das Geschlecht des Spielers: lord oder lord2
//   alarm(meldung)        Wache ruft;  volk(w, v, dt)  ab und zu ein Satz im Dorf, nur aus der Nähe
//   sprich(wer, text)     Sprechblase;  folge([{ who, txt }])  mehrere nacheinander (Einsatzbesprechung);  hat(wer, text)  gibt es eine Aufnahme?
// Es spricht immer nur einer, und jeder redet aus. Rang: Sprechblase 3, Alarm 2, Truppe 1, Volk 0. Wer niedriger steht, verzichtet. Wer höher steht, wartet das Satzende ab und kommt nach kurzem Atemholen dran.
// Abgebrochen wird nur, wenn der Spieler selbst weiterklickt oder die Partie verlässt. Rufe kommen von dort, wo der Rufende steht: Richtung, Entfernung, etwas Hall. Ratgeber sprechen nah und trocken.
import { troopLines, villagerLines, withheldCampaignLines } from './data/voice-lines.js';
import { ALARM, PEGEL, RUFE, satz, troopVoices } from './data/rufe.js';
import { BERUF, ERSATZ, FRAUEN, LAGE, TUN, gehoert, stimmfigur, villagerVoices } from './data/volk.js';
import { UNITS } from './data/units.js';
import { istPerson, name } from './sim/person.js';
import { FOODS } from './data/goods.js';
const ORT = new URL('../assets/stimmen/', import.meta.url), jetzt = () => performance.now() / 1000, { min, max, hypot, random } = Math;
const NAME = { woodcutter: 'Holzfäller', forester: 'Förster', quarryman: 'Steinbrecher', ironminer: 'Bergmann', pitchman: 'Pechsieder', carter: 'Fuhrmann', trader: 'Händler', farmer: 'Bauer', farmerF: 'Bäuerin', dairymaid: 'Milchmagd', swineherd: 'Schweinehirt', shepherd: 'Schäfer', hunter: 'Jäger', fisher: 'Fischer', miller: 'Müller', baker: 'Bäcker', brewer: 'Brauer', innkeeper: 'Wirt', bowyer: 'Bogner', shafter: 'Schäfter', tanner: 'Gerber', smith: 'Schmied', armourer: 'Plattner', weaver: 'Weberin', beekeeper: 'Imker', chandler: 'Kerzenzieher', vintner: 'Winzer', presser: 'Kelterer', fireman: 'Löschmann', healer: 'Heilerin', bather: 'Baderin', priest: 'Priester', nightman: 'Grubenräumer', ratcatcher: 'Rattenfängerin', guard: 'Büttel', judge: 'Richter', guildmaster: 'Zunftmeister', cook: 'Koch', lady: 'Hofdame', jester: 'Narr', minstrel: 'Spielmann', groom: 'Stallknecht', steward: 'Verwalter' };
const GERAET = new Set(Object.keys(UNITS).filter(u => UNITS[u].engine)), LAUNE = { pick: 'select' }, RUHE = { select: 1.6, move: 4.5, attack: 3, stop: 3 }, SELBE = 5, ATEM = 0.28; // Schweigen (s) nach dem letzten Ruf; SELBE: solange antwortet dieselbe Truppe beim Anklicken nicht noch einmal; ATEM: Pause zwischen zwei Sprechern
const BAUWERK = /Mauer|Bresche/, WETTER = /Wetter|Sonne|Gewitter/, STUMM = new Set(['child', 'thief', 'oxcart', 'courtier']), ARBEIT = new Set(['chop', 'saw', 'hammer', 'dig', 'pick', 'sow', 'reap', 'pluck', 'milk', 'shear', 'stir', 'knead', 'sew', 'fish', 'pour', 'pray', 'bless', 'sweep', 'juggle', 'lute', 'talk', 'dance']); // solche Sätze kommen nur, wenn es sie gerade gibt
const ART = { // Geschlecht, Tonhöhe, Tempo
  beraterin: ['w', 1, 1.02], burgwart: ['m', 0.75, 0.92], vater: ['m', 0.8, 0.94], herzog: ['m', 0.9, 0.86], moench: ['m', 1.05, 0.9], raeuberin: ['w', 0.88, 1.1], kaufmann: ['m', 1.12, 1.12],
  meinloh: ['m', 1.3, 1], zwiesel: ['m', 1, 1.1], ortlieb: ['m', 1.2, 0.9], hiltrud: ['w', 0.7, 0.92], adelheid: ['w', 1.12, 0.92], richenza: ['w', 1.02, 1.06], volkmar: ['m', 0.68, 0.86], gerwig: ['m', 0.92, 1.14], eberwin: ['m', 0.55, 0.82], irmhild: ['w', 0.86, 0.82], spieler: ['m', 1, 1], spielerin: ['w', 1, 1],
  winrich: ['m', 0.74, 0.86], herkus: ['m', 0.94, 1], kestutis: ['m', 0.84, 0.92], jagiello: ['m', 0.92, 0.84], niederhof: ['m', 1.08, 1.06], // Anführer der Parteien
};
const FRAU = /anna|petra|helena|sandy|shelley|flo\b|grandma|martina|katja|hedda|vicki|marlene|amala|seraphina|louisa|tanja|female|weiblich/i, MANN = /markus|viktor|yannick|eddy|reed|rocko|grandpa|martin\b|stefan|conrad|killian|florian|hans|daniel|bernd|ralf|male|männlich/i;
const guete = v => (/premium/i.test(v.name) ? 4 : /enhanced|erweitert|natural|siri/i.test(v.name) ? 3 : /anna|petra|markus|viktor|yannick|helena/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);

export class Stimme {
  constructor(game) {
    this.game = game; this.V = null; this.puffer = new Map(); this.beutel = new Map(); this.an = null; this.nr = 0; this.naechst = null; this.pauseBis = 0; this.klick = { k: '', t: -9, n: 0 }; this.letzt = -9; this.alarmT = -99; this.volkT = 20;
    this.bereit = fetch(new URL('verzeichnis.json', ORT)).then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(V => { this.V = V; });
    game.on('gesagt', e => this.sprich(e.id, e.txt)); game.on('quit', () => this.still()); globalThis.addEventListener?.('pagehide', () => this.still());
    this.syn = globalThis.speechSynthesis; if (!this.syn || typeof SpeechSynthesisUtterance === 'undefined') { this.syn = null; return; }
    this.wahl = new Map(); this.laden(); this.syn.addEventListener?.('voiceschanged', () => this.laden()); game.on('settings', s => { if (!s.speech) this.syn.cancel(); });
  }
  // ---------- Aufnahmen ----------
  speaker(role) { return role === 'spieler' && (this.game?.world?.pl?.[this.game.me] ?? this.game?.p)?.sex === 'f' ? 'spielerin' : role; }
  recording(role, text) {
    const key = this.speaker(role) + '|' + text;
    const mission = this.game?.world?.mission?.id ?? this.game?.setup?.mission?.id;
    return withheldCampaignLines[mission] === key ? undefined : this.V?.[key];
  }
  hat(wer, txt) { return !!this.recording(wer, txt); }
  get ton() { const a = this.game.audio, v = this.game.settings.vol || {}; return a?.B?.voice && a.ctx.state === 'running' && (v.voice ?? 1) > 0 && (v.master ?? 1) > 0 ? a : null; }
  hol(f) { let p = this.puffer.get(f); if (!p) { p = fetch(new URL(f + '.m4a', ORT)).then(r => { if (!r.ok) throw new Error('Datei fehlt'); return r.arrayBuffer(); }).then(b => this.game.audio.ctx.decodeAudioData(b)); p.catch(e => { this.puffer.delete(f); console.warn('Stimme ' + f + ': ' + e.message); }); this.puffer.set(f, p); if (this.puffer.size > 160) this.puffer.delete(this.puffer.keys().next().value); } return p; }
  // Redet gerade jemand? Bleibt das Ende aus (Reiter im Hintergrund, Datei fehlt), gilt der Platz nach einer Sekunde als frei
  get redner() { const s = this.an; if (s && !this.halt && jetzt() > s.bis + (s.q ? 1 : 5)) { this.schweig(); this.luft(); } return this.an || (this.syn?.speaking || this.syn?.pending ? { rang: 3, bis: Infinity } : null); }
  // tu() sofort oder nach dem laufenden Satz. Es wartet höchstens einer, und nur wer wichtiger ist als der Redner (oder darf = true). Zurück kommt die Wartezeit in s, -1 = kommt nicht dran
  dran(rang, tu, darf = false) { const s = this.redner, n = this.naechst; if (n && n.rang >= rang) return -1; if (!s && !n && jetzt() >= this.pauseBis) { tu(); return 0; } if (s && s.rang >= rang && !darf) return -1; this.naechst = { rang, tu }; const w = max(0, (s ? s.bis : jetzt()) - jetzt()) + ATEM; if (!s) this.luft(); return w; }
  luft(rest = ATEM) { clearTimeout(this.uhr); this.pauseBis = (this.halt?.seit ?? jetzt()) + rest; if (this.halt) return; this.uhr = setTimeout(() => { if (this.redner) return; const n = this.naechst; this.naechst = null; this.pauseBis = 0; n?.tu(); }, rest * 1000); }
  aus(s) { if (this.an !== s) return; this.an = null; s.leise?.sprechen(false); if (s.weiter) { clearTimeout(this.uhr); this.uhr = setTimeout(s.weiter, 450); } else this.luft(); }
  schweig(weich = 0.05) { const s = this.an; this.an = null; this.nr++; s?.leise?.sprechen(false); if (!s?.q) return; const t = s.ctx.currentTime; try { if (weich) s.v.gain.setTargetAtTime(0, t, weich); s.q.stop(t + weich * 6); } catch { /* schon still */ } }
  dauer(wer, txt) { return this.ton && this.recording(wer, txt)?.[1] || 0; }
  // Nur die Stimme der Szene anhalten. Der Audiokontext gehört auch der Umgebung.
  // Die Quelle ist einmalig, der Satz samt dekodiertem Puffer bleibt derselbe.
  szenenpause(an) {
    if (!this.game.szene || an === !!this.halt) return;
    const s = this.an, t = jetzt();
    if (an) {
      const syn = this.syn && !this.syn.paused && (this.syn.speaking || this.syn.pending);
      this.halt = { seit: t, syn };
      clearTimeout(this.uhr);
      if (s?.q) {
        const q = s.q;
        s.versatz = max(0, s.ctx.currentTime - s.startedAt) * q.playbackRate.value;
        s.q = null; // Das alte onended darf den Satz nicht beenden.
        q.stop();
      }
      if (syn) this.syn.pause();
      return;
    }
    const { seit, syn } = this.halt;
    this.halt = null;
    if (s) {
      s.bis += t - seit;
      try { s.fortsetzen?.(); } catch { this.aus(s); }
    } else if (this.pauseBis) this.luft(max(0, this.pauseBis - seit));
    if (syn) this.syn.resume();
  }
  // Nur über dran() rufen. ort: { x, z, id }; id gibt jedem Mann eine etwas andere Stimmlage
  spiel(wer, txt, rang, { vol = 1, ort, zeig } = {}) {
    const a = this.ton, spk = this.speaker(wer), e = this.recording(wer, txt); if (!a || !e) return 0; this.schweig(); const nr = this.nr, r = ort ? 1 + (((ort.id || 0) * 7919 % 101) / 100 - 0.5) * 0.08 : 1, d = (e[1] || 2) / r, s = (this.an = { rang, bis: jetzt() + d + 0.3, ctx: a.ctx });
    if (rang === 3 && this.game.szene) s.lineKey = spk + '|' + txt;
    const starte = (b, ab = 0) => {
      if (nr !== this.nr || this.an !== s) return; const C = a.ctx, q = (s.q = C.createBufferSource()), v = (s.v = C.createGain()), t = C.currentTime, K = [q, v]; q.buffer = b; q.playbackRate.value = r; let z = q, k = 1; const P = ort && a._ort?.(ort.x, ort.z, rang > 1 ? 2.6 : 1.5);
      if (P) { k = max(rang ? 0.45 : 0, min(1, P.g)); const f = C.createBiquadFilter(), p = C.createStereoPanner(), h = C.createGain(); f.type = 'lowpass'; f.frequency.value = max(rang ? 2600 : 900, P.tief); p.pan.value = P.pan * 0.8; h.gain.value = min(0.5, 0.07 + P.D / 160) * k; z.connect(f); f.connect(p); z = p; if (a.hall) { p.connect(h); h.connect(a.hall); } K.push(f, p, h); }
      v.gain.value = (PEGEL[spk] ?? PEGEL[wer] ?? PEGEL[rang ? 'truppe' : 'volk']) * vol * k; z.connect(v); v.connect(a.B.voice);
      q.onended = () => { for (const n of K) n.disconnect(); if (s.q === q) this.aus(s); };
      q.start(t, ab);
      s.startedAt = t - ab / r; // Die Lippen lesen die Zeit seit Satzbeginn.
      s.bis = jetzt() + (b.duration - ab) / r;
      if (s.leise) return;
      if (rang && a.sprechen) { a.sprechen(true, { rest: rang > 2 ? 0.4 : 0.6 }); s.leise = a; } else if (rang) a.duck?.(rang > 2 ? 0.4 : 0.6, b.duration / r + 0.2);
    };
    this.hol(e[0]).then(b => {
      if (this.game.szene) s.fortsetzen = () => starte(b, s.versatz);
      if (!this.halt) starte(b);
    }).catch(() => this.aus(s));
    if (zeig) this.game.emit('ruf', { n: zeig, txt, d }); return d;
  }
  // Reihum aus einem gemischten Beutel, damit nichts zweimal hintereinander kommt
  zieh(k, L) { let B = this.beutel.get(k); if (!B?.length) { const alt = B?.alt; B = [...L]; for (let i = B.length - 1; i > 0; i--) { const j = random() * (i + 1) | 0; [B[i], B[j]] = [B[j], B[i]]; } if (B.length > 1 && B.at(-1) === alt) B.unshift(B.pop()); this.beutel.set(k, B); } const s = B.pop(); B.alt = s; return s; }
  auswahl(wer, k, S, anlass, geht) { const L = (S || []).map(s => satz(s, anlass).txt).filter(t => this.hat(wer, t) && (!geht || geht(t))); return L.length ? this.zieh(k, L) : null; }
  // Antwort einer Truppe. u = die Figur, die antwortet. Nicht jeder Klick und nicht jeder Befehl bekommt eine Antwort, sonst wird es Geplapper
  ruf(figur, laune, u) {
    const wer = GERAET.has(figur) ? 'engineer' : figur, R = RUFE[wer], K = this.klick, t = jetzt(); const heim = laune === 'zurueck'; let m = heim ? 'move' : LAUNE[laune] || laune; if (!this.ton) return false; if (!R) return !!this.redner; // ohne Aufnahme murmelt sie, aber nicht dazwischen
    if (m === 'select') { K.n = K.k === figur && t - K.t < 2.5 ? K.n + 1 : 1; K.k = figur; K.t = t; if (K.n >= 7) { K.n = 0; m = 'no'; } } if (!R[m]?.some(s => this.hat(wer, satz(s, m).txt))) return !!this.redner;
    const s = this.redner, folgt = m !== 'select' && m !== 'no' && this.art === 'select'; if (s ? !(folgt && s.rang === 1) : m !== 'no' && t - this.letzt < (folgt ? 0 : m === 'select' && this.wer === figur ? SELBE : RUHE[m])) return true;
    const lines = id => (troopLines[id] || R)[m];
    this.dran(1, () => {
      const pair = troopVoices(wer, this.game.p?.partei, id => lines(id).some(s => this.hat(id, satz(s, m).txt)));
      const frau = wer === 'lord' && (this.game.world?.pl[u?.pl] ?? this.game.p)?.sex === 'f', z = (wer === 'lord' ? pair.find(id => id === (frau ? 'lord2' : 'lord')) : pair[u?.id & 1]) || pair[0], txt = this.auswahl(z, z + (heim ? 'heim' : m), lines(z), m, ...(heim ? [t => !/\bvor|voran|Vorw|Folgt|nach!|nach\.|Marsch|Stellung/.test(t)] : [])), d = txt && this.spiel(z, txt, 1, { zeig: frau ? 'Burgherrin' : UNITS[wer]?.n, ort: u && { x: u.x, z: u.z, id: u.id } }); if (d) { this.art = m; this.wer = figur; this.letzt = jetzt() + d; } }, true); return true;
  }
  alarm(id, x, z) {
    const g = this.game, w = g.world, t = jetzt(); if (!ALARM[id] || !w || !this.ton || t - this.alarmT < 30) return; const mauer = w.wk.some((k, i) => k && w.wown[i] === g.me), tor = w.blds.some(b => b.pl === g.me && b.gate), geht = s => (mauer || !BAUWERK.test(s)) && (tor || id === 'gateLost' || id === 'torBruch' || !/Tor/.test(s));
    if (this.dran(2, () => { const txt = this.auswahl('wache', 'alarm' + id, ALARM[id], 'alarm', geht); if (txt) this.spiel('wache', txt, 2, { zeig: 'Wache', ort: x === undefined ? null : { x, z } }); }, (this.redner?.bis ?? 0) - t < 2.5) >= 0) this.alarmT = t;
  }
  // ---------- Leute im Dorf ----------
  // Was tut u gerade? Zustand aus js/data/volk.js; Beruf und Bewegung liefert die Simulation
  zustand(w, u) {
    const p = w.pl[u.pl]; if (u.leave) return 'fort'; if (u.sick) return 'krank'; if (w.t < u.scare || u.scare === 1) return 'angst'; const r = random(), x = w.flags.wx; if (!FOODS.some(g => p.goods[g] > 0) && r < 0.6) return 'hunger'; if (x && x.k !== 'clear' && x.k !== 'snow' && x.k !== 'fog' && x.a > 0.3 && r < 0.3) return 'regen'; if (w.time().season === 3 && r < 0.25) return 'winter';
    if (p.pop < 50 && r < 0.6) return 'schlecht'; if (!u.job) return r < 0.6 ? 'frei' : p.pop > 65 ? 'gut' : 'frei'; if (!BERUF[stimmfigur(u)] || (p.pop > 70 && r > 0.85)) return 'gut'; return ARBEIT.has(u.anim) ? 'arbeit' : u.carry || u.anim === 'walk' || u.anim === 'carry' || u.anim === 'run' ? 'weg' : 'pause';
  }
  // Sätze dieses Menschen zu diesem Zustand, mit seiner eigenen Stimme
  worte(u, z) {
    const figur = stimmfigur(u), f = FRAUEN.has(figur);
    for (const speaker of villagerVoices(figur, u.id)) {
      const lines = villagerLines[speaker]?.[z] || (TUN.includes(z)
        ? (BERUF[figur]?.[u.id & 1] || []).filter((t, i) => TUN[i] === z)
        : (LAGE[f ? 'w' : 'm'][z] || []).filter((t, i) => gehoert(speaker, i)));
      if (lines.some(text => this.hat(speaker, text))) return [speaker, lines];
    }
    const e = f ? 'frau' : 'mann'; return [e, ERSATZ[e][z] || (z === 'frei' || TUN.includes(z) || z === 'regen' ? ERSATZ[e].gut : [])];
  }
  // Gesprochen wird selten, nur aus der Nähe und nur in Ruhe. Wer um sein Leben rennt, darf immer rufen. Jeder schweigt danach eine ganze Weile
  volk(w, v, dt, kampf = 0) {
    if ((this.volkT -= dt) > 0 || v.dist > 38 || !this.ton || this.redner || this.game.paused) return; this.volkT = 2; const h = this.game.stage?.hour ?? 12, t = jetzt(), R = 5 + v.dist * 0.16, M = (this.gesagt ||= new Map()); if (t - this.letzt < 6) return; const unruhe = kampf > 0.08 || t - this.alarmT < 45;
    const N = w.units.filter(u => u.u === 'civ' && u.pl === this.game.me && !STUMM.has(u.kind) && !u.inside && hypot(u.x - v.x, u.z - v.z) < R && t - (M.get(u.id) ?? -999) > 90); if (!N.length || h < 5.5 || h > 21.5) return; N.sort((a, b) => hypot(a.x - v.x, a.z - v.z) - hypot(b.x - v.x, b.z - v.z)); const u = N[random() * random() * N.length | 0], z = this.zustand(w, u); if (unruhe && z !== 'angst' && z !== 'fort') return;
    const nass = w.flags.wx && w.flags.wx.k !== 'clear', [s, L] = this.worte(u, z); this.dran(0, () => { const txt = this.auswahl(s, s + u.kind + z, L, z, q => !(nass && WETTER.test(q)) && !(w.time().season === 3 && /Korn steht|Wetter/.test(q))); if (!txt || !this.spiel(s, txt, 0, { vol: z === 'angst' ? 1.25 : 1, ort: { x: u.x, z: u.z, id: u.id }, zeig: istPerson(u) ? name(w, u) : NAME[u.kind] || (FRAUEN.has(u.kind) ? 'Frau im Dorf' : 'Mann im Dorf') })) return; M.set(u.id, jetzt()); if (M.size > 300) M.clear(); this.volkT = (v.dist < 18 ? 12 : 22) + random() * 25; });
  }
  folge(lines, done = () => {}, immediate = false) {
    this.still(immediate);
    this.reading = done;
    const next = index => {
      const line = lines[index];
      if (line && this.spiel(line.who, line.txt, 3)) this.an.weiter = () => next(index + 1);
      else this.stopReading();
    };
    next(0);
  }
  stopReading() { if (this.reading) this.still(); }
  // ---------- Rechnerstimme ----------
  laden() { const L = this.syn.getVoices().filter(v => /^de/i.test(v.lang)); this.wahl.clear(); this.da = { w: L.filter(v => FRAU.test(v.name) && !MANN.test(v.name.replace(FRAU, ''))), m: L.filter(v => MANN.test(v.name) && !FRAU.test(v.name)), x: L }; for (const k of ['w', 'm', 'x']) this.da[k].sort((a, b) => guete(b) - guete(a) || (a.name < b.name ? -1 : 1)); }
  // Gute Stimmen zuerst und reihum, damit nicht alle gleich klingen
  fuer(id) { if (this.wahl.has(id)) return this.wahl.get(id); const g = ART[id]?.[0] || 'w', L = this.da[g].length ? this.da[g] : this.da.x, G = Object.keys(ART).filter(k => ART[k][0] === g), v = L[Math.max(0, G.indexOf(id)) % Math.min(L.length, 4)] || null; this.wahl.set(id, v); return v; }
  sprich(id, txt) {
    const g = this.game; if ((this.redner?.rang ?? 0) > 2) this.still(); if (this.naechst?.rang > 2) this.naechst = null; g.redetBis = 0; if (!txt) return; const d = this.dauer(id, txt); if (!d && !(this.syn && g.settings.speech)) return; // nächste Blase: Der Text ist schon da, die Stimme kommt nach dem Satz, der gerade läuft
    const w = this.dran(3, () => (d ? this.spiel(id, txt, 3) : this.lies(id, txt))); if (w >= 0 && d) g.redetBis = performance.now() + (w + d) * 1000 + 900;
  }
  lies(id, txt) {
    const { game: g, syn } = this; const v = this.fuer(id); if (!v) return; const [, h, t] = ART[id] || ['w', 1, 1], V = g.settings.vol || {}, laut = Math.min(1, (V.master ?? 0.8) * (V.voice ?? 0.9) * 1.25); if (laut < 0.02) return;
    // Die Zwieselbrüder reden abwechselnd: jeder Satz zwischen Gedankenstrichen gehört dem anderen
    const T = (id === 'zwiesel' ? txt.split(/\s*[–—]\s*/) : [txt]).map(s => s.replace(/[„“”"»«]/g, '').trim()).filter(Boolean), L = this.da.m;
    T.forEach((s, i) => { const u = new SpeechSynthesisUtterance(s); u.lang = 'de-DE'; u.voice = id === 'zwiesel' && i % 2 && L.length > 1 ? L[(L.indexOf(v) + 1) % L.length] : v; u.pitch = id === 'zwiesel' ? (i % 2 ? 0.75 : 1.2) : h; u.rate = t; u.volume = laut; if (!i) u.onstart = () => g.audio?.duck?.(0.5, Math.min(12, 1 + txt.length * 0.07)); syn.speak(u); });
  }
  still(immediate = false) { this.naechst = null; clearTimeout(this.uhr); this.pauseBis = 0; this.schweig(immediate ? 0 : undefined); if (this.syn?.speaking || this.syn?.pending) this.syn.cancel();
    if (this.halt?.syn) this.syn.resume(); // erst verwerfen, dann die Rechnerstimme wieder freigeben
    this.halt = null;
    const done = this.reading;
    this.reading = null;
    done?.();
  }
}
