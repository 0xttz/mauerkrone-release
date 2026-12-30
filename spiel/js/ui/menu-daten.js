// Alle Spieldaten, die das Menü zeigt, an einer Stelle. Fehlt eine Datei, bleibt die betreffende Seite schlicht statt kaputt.
const hol = p => import(p).catch(e => { console.warn('Menü ohne ' + p + ': ' + e.message); return {}; });
const [lords, maps, camp, lines, texts, karte] = await Promise.all(['../data/lords.js', '../data/maps.js', '../data/campaign.js', '../data/lines.js', '../data/texts.js', './mapimg.js'].map(hol));
export const D = { lords, maps, camp, lines, texts, karte };
export const LORDS = lords.LORDS || {}, LINES = lines.LINES || {}, TIPS = texts.TIPS || [], GUIDE = texts.GUIDE || [], drawMap = karte.drawMap || null;
export const tipp = () => TIPS[Math.floor(Math.random() * TIPS.length)] || '';
export const spruch = (id, anlass, n = 0) => { const L = LINES[id]?.[anlass]; if (!L?.length) return ''; const s = L[n % L.length]; return typeof s === 'string' ? s : s.txt; };

// Schwierigkeit für Kampagne und Aufträge. In der Partie wirkt sie über Startwerte, Einkommen und Können der Gegner (siehe menu-partie.js)
export const STUFEN = [{ id: 1, n: 'Gemächlich', d: 'Volle Truhe, späte Feinde. Man kommt zum Schauen.' }, { id: 2, n: 'Ritterlich', d: 'So wie es gedacht ist.' }, { id: 3, n: 'Grimmig', d: 'Leere Truhe, wache Nachbarn. Selbst schuld.' }];

// Wer spricht: Burgherren, Beraterin und Nebenfiguren (CAST in lines.js)
export const wer = id => { const c = lines.CAST?.[id], l = LORDS[id]; return { id: c?.bild || (l || c ? id : 'beraterin'), n: c?.kurz && l ? l.n : c?.n || l?.n || id, kurz: c?.kurz || l?.kurz || c?.n || id, rolle: c?.rolle || l?.d || '' }; };
export const LORD_IDS = Object.keys(LORDS), LVL = lords.AI_LEVELS || [null, { n: 'Gemächlich' }, { n: 'Rechtschaffen' }, { n: 'Gewieft' }, { n: 'Unerbittlich' }];
// Eintrag eines Burgherrn für setup.players
export const gegner = (lord, lvl, o = {}) => (lords.aiPlayer ? lords.aiPlayer(lord, lvl, o) : { name: LORDS[lord].n, sex: LORDS[lord].sex, lord, color: LORDS[lord].color, arms: LORDS[lord].arms, preset: 'normal', ...o, ai: { lord, lvl } });

// Karten: [{ id, n, d, gen | map, platz (Burgen), size, season, wo (Landschaft) }]
const { TEMPLATES } = await import('../sim/mapgen.js').catch(() => ({ TEMPLATES: {} }));
export const LANDSCHAFT = TEMPLATES; export const JAHR = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
const liste = maps.MAPS ? (Array.isArray(maps.MAPS) ? maps.MAPS : Object.entries(maps.MAPS).map(([id, o]) => ({ id, ...o }))) : Object.entries(TEMPLATES).map(([t, o], i) => ({ id: t, n: o.n, d: o.d, gen: { name: o.n, template: t, size: [128, 160, 160, 192][i % 4], seed: 11 + i, players: [2, 4, 4, 6][i % 4], season: i % 4 } }));
export const KARTEN = liste.map(k => { const gen = k.gen || k.map?.gen || (k.template ? { ...k, name: k.n } : null); return { ...k, id: k.id, n: k.n || k.name || gen?.name, d: k.d || k.txt || TEMPLATES[gen?.template]?.d || '', gen, map: gen ? null : k.map, platz: (typeof k.players === 'number' ? k.players : 0) || gen?.players || k.map?.starts?.length || 2, size: gen?.size || k.map?.N || 128, season: gen?.season || 0, wo: TEMPLATES[gen?.template]?.n || '' }; });

// Kampagne: KAPITEL [{ n, sub, missionen: [Mission] }], dazu AUFTRAEGE (Friedliche Jahre) und WEG (Der Lange Weg) als [Mission]
export const KAPITEL = camp.CAMPAIGN || [], AUFTRAEGE = camp.ECO || [], WEG = camp.TRAIL || [];
