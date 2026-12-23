// pixel_weapons.js — อาวุธ Pixel Art 20x20 วาดด้วยโค้ด 100% (+ คันธนูแบบซ่อนสายสำหรับถือ 2 มือ)
window.PixelWeapons = (function () {
  const GRID = 20;
  const cache = new Map();
  const cacheNoString = new Map();

  const DEFS = window.GameData.weapons;

  function renderDef(def, skipString) {
    const cv = document.createElement("canvas");
    cv.width = GRID;
    cv.height = GRID;
    const c = cv.getContext("2d");
    for (let y = 0; y < def.rows.length; y++) {
      const row = def.rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (skipString && ch === "s") continue;
        const col = def.palette[ch];
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }

  function getCanvas(id) {
    if (!id || !DEFS[id]) return null;
    if (!cache.has(id)) cache.set(id, renderDef(DEFS[id], false));
    return cache.get(id);
  }

  function getCanvasNoString(id) {
    if (!id || !DEFS[id]) return null;
    if (DEFS[id].type !== "bow") return getCanvas(id);
    if (!cacheNoString.has(id)) cacheNoString.set(id, renderDef(DEFS[id], true));
    return cacheNoString.get(id);
  }

  function drawWeapon(ctx, id, x, y, size) {
    const cv = getCanvas(id);
    if (!cv) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
    ctx.restore();
    return true;
  }

  return { getCanvas, getCanvasNoString, drawWeapon, has: (id) => !!DEFS[id], GRID };
})();