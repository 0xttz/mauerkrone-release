// Gemeinsame Gestalt aller Figuren: jedes Feld ist von Anfang an da (schnellere Zugriffe), gespeichert wird nur, was vom Ruhewert abweicht.
// Als Konstruktor statt als { ... }: Ein Literal mit mehr als 128 Feldern legt V8 so ab, dass schon das nächste nachgetragene Feld die ganze Figur in eine Nachschlagetabelle verwandelt, und dann ist jeder Zugriff auf sie um ein Mehrfaches langsamer.
// Das traf in der Schlacht jeden, der einmal nachgesetzt hatte. So liegen alle Felder in der Figur selbst, und es ist Platz für weitere. Für alle anderen bleibt es ein gewöhnliches Objekt. Prüfung: tests/figurform.mjs
function Figur() {
  this.id = 0; this.u = 'civ'; this.kind = 'peasant'; this.pl = -1; this.x = 0; this.z = 0; this.y = 0; this.ox = 0; this.oy = 0; this.oz = 0; this.yaw = 0; this.anim = 'idle'; this.at = 0; this.hp = 40; this.mhp = 40; this.rm = 0; this.up = 0; this.carry = null; this.cn = 0;
  this.path = null; this.bahn = null; this.pi = 0; this.goal = -1; this.ers = 0; this.wy = null; this.tx = 0; this.tz = 0; this.sy = 0; this.sl = 1; this.ty = -1; this.lift = 0; this.lk = 0; this.ls = -1; this.rw = 0; this.off = 0; this.of2 = 0; this.sd = 0; this.pathT = 0; this.qx = 0; this.qz = 0; this.raus = -1; this.wz = 0; this.eng = null; this.kar = null; this.aus = null; this.an = 0; // Bewegung; qx, qz = Schub im Gedraenge je Takt
  this.lf = null; // Bewegungsschicht (js/sim/lauf.js)
  this.mil = 0; this.st = ''; this.cd = 0; this.wcd = 0; this.o = null; this.oq = null; this.tg = 0; this.hx = 0; this.hz = 0; this.hu = 0; this.run = 0; this.pw = 0; this.pf = 0; this.pz = 0; this.stk = 0; this.lx = -9; this.lz = -9; this.slot = -1; this.sv = -1; this.sn = -1; this.su = 0; this.stT = null; this.fill = -1; this.fillT = 0; this.cl = null; this.til = 0; // Truppe
  this.hinter = null; this.linie = null; this.folgt = null; this.vo = null; this.flT = -1; this.flV = 1; this.flQ = 0; this.flW = 0; this.flD = 0; this.flx = 0; this.flz = 0; this.flu = 0; this.flv = 0; // Marschfluss & Befehls-Ausrichtung
  this.inc = 0; this.mc = 0; this.mcT = 0; this.hb = 0; this.hbp = -1; this.ht = 0; this.sT = 0; this.bfT = 0; this.bf = 1; this.dfT = 0; this.df = 1; this.cv = 0; this.fa = 0; this.crew = 0; this.cw = null; this.ammo = 0; this.roll = 0; this.mv = -9999; this.sh = -9999; this.said = 0; this.aim = null; this.dock = null; this.under = 0; this.tn = null; this.kb = 0; this.life = 1e15;
  this.base = 'peasant'; this.nm = 0; this.fem = 0; this.sex = null; this.job = 0; this.wi = 0; this.q = null; this.wait = 0; this.tree = -1; this.inb = 0; this.inside = 0; this.fail = 0; this.bl = 0; this.vis = 0; this.lastV = 0; this.round = 0; this.bag = 0; this.scare = 0; this.sick = 0; this.leave = 0; this.crim = 0; this.crT = 0; this.loot = 0; this.st2 = 0; this.dev = 0; this.seat = -1; this.court = 0; this.by = 0; this.r = 0; this.tr = 0; // Volk
  this.da = -1; this.fam = null; this.ch = null; this.vor = 0; this.tag = null; // wer jemand ist: Ankunft, Familie, Lebenslauf, erste Nummer, Tageswerk (js/sim/person.js)
  this.heim = 0; this.pause = ''; this.pauseT = 0; this.seit = 0; this.alt = 0; this.vn = 0; this.sz = 0; this.gz = null; this.zi = null; // Tageslauf
  this.siteJob = null; this.tw = 0; this.hier = 0; this.hw = 0; this.wa = 0; this.wn = 0; this.nb = 0; this.al = 0; this.fu = null;
  this.vb = 0; this.vs = -1; this.vt = 0; this.vf = 0; // Verband, Platz im Verband, Takt der letzten Tat, von der Leine bis Takt (js/sim/verband.js)
  this.eim = 0; // Arbeit nach dem Regiebuch (Platz des Löscheimers, jobs.js)
  this.wt = 0; this.flee = 0; this.stop = 0; this.hunt = 0; // Wild
  this.xp = 0; this.gr = 0; this.sc = 0; this.bn = 0; this.bt = 0; this.bi = 0; this.bv = 0; this.bk = 0; this.bo = null; this.ri = 0; this.np = 0; this.kl = 0; this.kt = null; this.nam = null; this.bei = null; this.tat = null; this.dp = 0; this.dl = 0; this.dg = 0; this.sp = 0; this.sq = 0; this.wd = null; // Rang, Kampfschule, vorgemerkter Angriff, Taten, Lehrgeld, Wunden (js/sim/drill.js)
  this.vip = null; this.alT = 0; this.alS = 0; this.treppe = 0; this.trb = 0; this.trp = 0; this.trd = 0; this.trSide = 0; this.leibHerr = 0; this.inKeep = 0; // Besonderes Gefolge, Alarm unter Fernbeschuss, Wendeltreppe, Leibgarde, Zuflucht im Bergfried
}
Figur.prototype = Object.prototype;
export const blank = () => new Figur();
const B = blank();
export const pack = u => { const r = {}; for (const k in u) if (k[0] !== '_' && u[k] !== B[k]) r[k] = u[k]; return r; };
export const unpack = o => Object.assign(blank(), o);
// Abstand; schneller und auf jedem Rechner bitgleich
export const hyp = (a, b) => Math.sqrt(a * a + b * b);
