// Nur für die Anzeige. Aus dem Setup im Speicher lesen, ohne an alten Fächern
// zu schreiben oder die Welt, den Ablauf oder geheime Ziele weiterzureichen.
export function standbrief(s) {
  if (!s) return {};
  const m = s.mission, k = s.map?.gen;
  const land = { werkstatt: !!s.werkprobe || (!!s.map && !k), ref: m?.id || s.ref, kind: s.kind, template: k?.template, feld: m?.battlefield };
  if (s.kind === 'sturm' || s.kind === 'skirmish' || s.kind === 'sandbox') {
    land.leute = s.players?.slice(0, 6).map(p => ({
      name: p.name, lord: p.lord, herr: p.ai?.lord, partei: p.partei, arms: p.arms, sex: p.sex, team: p.team,
    }));
  }
  return { land, ...(m?.id === 'field' || m?.feldSchlacht ? { feldschlacht: true } : {}) };
}
