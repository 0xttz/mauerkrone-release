// The last files of a deep front can lie under the command bar. Project
// the whole plan into the label, in the same orientation as the ground.
export function drawFrontInset(canvas, plan, screen) {
  const ctx = canvas.getContext('2d');
  const groups = new Map([...plan.vb, ...plan.los].map(g => [g.id, g]));
  const sin = Math.sin(plan.yaw), cos = Math.cos(plan.yaw);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  function corner(row, side, depth) {
    const [x, y] = screen(row.x - side * cos - depth * sin, row.z + side * sin - depth * cos);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    return [x, y];
  }
  const shapes = plan.A.map(row => {
    const v = groups.get(row.id);
    const half = v.ab * (row.W - 0.15) / 2, front = -v.gl * 0.45, back = v.gl * (row.glieder - 0.55);
    return {
      corners: [corner(row, -half, front), corner(row, half, front), corner(row, half, back), corner(row, -half, back)],
      color: v.g === 'reiter' ? '#ffc23a' : row.rear ? '#b9daef' : '#549de7'
    };
  });
  const w = canvas.width, h = canvas.height;
  const scale = Math.min((w - 16) / Math.max(1, maxX - minX), (h - 14) / Math.max(1, maxY - minY));
  const dx = (w - scale * (minX + maxX)) / 2, dy = (h - scale * (minY + maxY)) / 2;
  ctx.fillStyle = '#211c16';
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = ctx.fillStyle;
  for (const shape of shapes) {
    ctx.fillStyle = shape.color;
    ctx.beginPath();
    for (const [x, y] of shape.corners) ctx.lineTo(x * scale + dx, y * scale + dy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}
