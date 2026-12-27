// เป้าเล็งแบบ pixel art ปรับแต่งได้ (บันทึกไว้ในเครื่องผู้เล่น)
window.Crosshair = (function () {
  const KEY = "rpg_crosshair", U = 2; // 1 พิกเซลอาร์ต = 2 px
  const STYLES = ["classic", "cross", "dot", "circle", "x", "bracket", "diamond", "arrow", "heart"];
  const NAMES = ["ดั้งเดิม", "กากบาท", "จุด", "วงกลม", "ตัว X", "กรอบมุม", "เพชร", "ลูกศร", "หัวใจ"];
  const COLORS = ["auto", "#ffffff", "#f87171", "#4ade80", "#22d3ee", "#facc15", "#f472b6", "#c084fc"];
  const RANGE = { size: [3, 9], thick: [1, 3], alpha: [30, 100] };
  const DEFAULTS = { style: "classic", color: "auto", size: 6, thick: 1, alpha: 90, outline: true, dot: false };

  let cfg = { ...DEFAULTS };
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) || {};
    if (STYLES.includes(s.style)) cfg.style = s.style;
    if (COLORS.includes(s.color)) cfg.color = s.color;
    for (const k in RANGE) if (Number.isFinite(s[k])) cfg[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], Math.round(s[k])));
    for (const k of ["outline", "dot"]) if (typeof s[k] === "boolean") cfg[k] = s[k];
  } catch (e) {}

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };
  const set = (k, v) => { cfg[k] = v; save(); };
  const setRatio = (k, t) => set(k, Math.round(RANGE[k][0] + t * (RANGE[k][1] - RANGE[k][0])));
  const ratio = (k) => (cfg[k] - RANGE[k][0]) / (RANGE[k][1] - RANGE[k][0]);
  const reset = () => { cfg = { ...DEFAULTS }; save(); };

  // คืนรายการพิกเซล (พิกัดเทียบจุดกึ่งกลาง) ของทรงที่เลือก
  function cells(style, s, th) {
    const out = new Set(), lo = -Math.floor((th - 1) / 2), hi = lo + th - 1;
    const R = s + th;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const ax = Math.abs(x), ay = Math.abs(y), d = Math.hypot(x, y);
      const band = (v) => v >= lo && v <= hi;
      const near = (v, t) => band(v - t);
      const plus = (from, to) => (band(y) && ax >= from && ax <= to) || (band(x) && ay >= from && ay <= to);
      let on = false;
      if (style === "classic") on = plus(2, s) || Math.abs(d - (s - 2)) < th * 0.5;
      else if (style === "cross") on = plus(2, s);
      else if (style === "dot") on = d <= s * 0.25 + th * 0.6;
      else if (style === "circle") on = Math.abs(d - s + 1) < th * 0.55 || d < 0.5;
      else if (style === "x") on = (band(ax - ay)) && ax >= 2 && ax <= s;
      else if (style === "bracket") on = (near(ax, s - 1) && ay >= s - 3 && ay <= s - 1 + hi) || (near(ay, s - 1) && ax >= s - 3 && ax <= s - 1 + hi);
      else if (style === "diamond") on = near(ax + ay, s) || d < 0.5;
      else if (style === "arrow") { // หัวลูกศร 4 ทิศชี้เข้ากลาง
        const a = Math.max(ax, ay), b = Math.min(ax, ay);
        on = a >= 2 && a <= s && b <= a - 2 && b >= a - 2 - th && b <= 3;
      } else if (style === "heart") {
        const hit = (px, py) => { const u = px / s, v = -py / s + 0.1; return Math.pow(u * u + v * v - 0.7, 3) - u * u * v * v * v <= 0; };
        on = hit(x, y) && [[th, 0], [-th, 0], [0, th], [0, -th]].some(([i, j]) => !hit(x + i, y + j));
      }
      if (on) out.add(`${x},${y}`);
    }
    if (cfg.dot && style !== "dot") for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++) out.add(`${x},${y}`);
    return [...out].map((k) => k.split(",").map(Number));
  }

  function draw(ctx, x, y, weaponType, style) {
    const color = cfg.color !== "auto" ? cfg.color : weaponType === "bow" ? "#4ade80" : weaponType === "wand" ? "#38bdf8" : "#fbbf24";
    const list = cells(style || cfg.style, cfg.size, cfg.thick);
    const ox = Math.round(x - U / 2), oy = Math.round(y - U / 2);
    ctx.save();
    ctx.globalAlpha *= cfg.alpha / 100;
    if (cfg.outline) {
      ctx.fillStyle = "#0a0f1c";
      list.forEach(([i, j]) => ctx.fillRect(ox + i * U - 1, oy + j * U - 1, U + 2, U + 2));
    }
    ctx.fillStyle = color;
    list.forEach(([i, j]) => ctx.fillRect(ox + i * U, oy + j * U, U, U));
    ctx.restore();
  }

  return { STYLES, NAMES, COLORS, get: () => cfg, set, setRatio, ratio, reset, draw };
})();
