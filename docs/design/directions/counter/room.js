// Shijiri Demo room, as Admin stores it (units: 1 = 10cm). Every surface draws from this one object:
// the guest plan, the host floor and the Admin editor.
window.ROOM = {
  name: "Shijiri Demo",
  w: 76, h: 50,
  areas: [
    { id: "dining", label: "Dining room", x: 0, y: 0, w: 58, h: 50, seats: 26 },
    { id: "patio", label: "Patio", x: 60, y: 0, w: 16, h: 36, seats: 4 },
  ],
  entrance: { x: 22, y: 50, w: 10 },
  tables: [
    { id: "T1", area: "dining", x: 3,  y: 3,  w: 12, h: 10, min: 1, max: 2 },
    { id: "T2", area: "dining", x: 16.5, y: 3, w: 12, h: 10, min: 1, max: 2 },
    { id: "T3", area: "dining", x: 30, y: 3,  w: 12, h: 10, min: 1, max: 2 },
    { id: "T4", area: "dining", x: 43.5, y: 3, w: 12, h: 10, min: 1, max: 2 },
    { id: "T5", area: "dining", x: 3,  y: 18, w: 15, h: 11, min: 2, max: 4 },
    { id: "T6", area: "dining", x: 25.5, y: 18, w: 15, h: 11, min: 2, max: 4 },
    { id: "T7", area: "dining", x: 40.5, y: 18, w: 15, h: 11, min: 2, max: 4 },
    { id: "T8", area: "dining", x: 15, y: 34, w: 28, h: 10, min: 4, max: 6 },
    { id: "P1", area: "patio",  x: 62, y: 3,  w: 12, h: 12, min: 1, max: 2, round: true },
    { id: "P2", area: "patio",  x: 62, y: 19, w: 12, h: 12, min: 1, max: 2, round: true },
  ],
  combos: [["T6", "T7"]],
};

// Guest plan: ash shapes on stone, no table names, the chosen area a step darker.
window.drawGuestPlan = function (el, opts = {}) {
  const R = window.ROOM, s = opts.scale || 4.6, pad = 1;
  const W = (R.w + pad * 2) * s, H = (R.h + pad * 2 + 4) * s;
  const X = (v) => (v + pad) * s, Y = (v) => (v + pad) * s;
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMinYMin meet" role="img" aria-label="Plan of ${R.name}: dining room with 8 tables and a patio with 2 round tables. Entrance at the front.">`;
  for (const a of R.areas) {
    const on = opts.area === a.id;
    svg += `<rect class="plan-area${on ? " is-on" : ""}" x="${X(a.x)}" y="${Y(a.y)}" width="${a.w * s}" height="${a.h * s}" rx="2"/>`;
  }
  for (const t of R.tables) {
    if (t.round) svg += `<circle class="plan-table" cx="${X(t.x + t.w / 2)}" cy="${Y(t.y + t.h / 2)}" r="${(t.w / 2) * s}"/>`;
    else svg += `<rect class="plan-table" x="${X(t.x)}" y="${Y(t.y)}" width="${t.w * s}" height="${t.h * s}" rx="2"/>`;
  }
  // entrance: a gap in the front wall
  const e = R.entrance;
  svg += `<line class="plan-door" x1="${X(e.x)}" y1="${Y(e.y)}" x2="${X(e.x + e.w)}" y2="${Y(e.y)}"/>`;
  svg += `<text class="plan-label" x="${X(e.x + e.w / 2)}" y="${Y(e.y) + 4.2 * s}" text-anchor="middle">Entrance</text>`;
  for (const a of R.areas) {
    svg += `<text class="plan-label" x="${X(a.x) + 2 * s}" y="${Y(a.y + a.h) - 2 * s}">${a.label}</text>`;
  }
  svg += `</svg>`;
  el.innerHTML = svg;
};
