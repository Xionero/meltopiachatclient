// pixel_skills.js

window.PixelSkills = (function () {
  const GRID = 20;
  const iconCache = new Map();
  const projCache = new Map();

  const SKILL_ICONS = window.GameData.skillIcons;

  const PROJECTILE_DEFS = window.GameData.projectiles;

  function renderRowsToCanvas(def) {
    const cv = document.createElement("canvas");
    cv.width = GRID;
    cv.height = GRID;
    const c = cv.getContext("2d");
    for (let y = 0; y < GRID; y++) {
      const row = def.rows[y];
      for (let x = 0; x < GRID; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        const col = def.palette[ch];
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }

  function getIconCanvas(id) {
    if (!SKILL_ICONS[id]) return null;
    if (!iconCache.has(id)) {
      iconCache.set(id, renderRowsToCanvas(SKILL_ICONS[id]));
    }
    return iconCache.get(id);
  }

  function getProjectileCanvas(id) {
    if (!PROJECTILE_DEFS[id]) return null;
    if (!projCache.has(id)) {
      projCache.set(id, renderRowsToCanvas(PROJECTILE_DEFS[id]));
    }
    return projCache.get(id);
  }

  function drawIcon(ctx, id, x, y, size) {
    const cv = getIconCanvas(id);
    if (!cv) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
    ctx.restore();
    return true;
  }

  return {
    drawIcon,
    getIconCanvas,
    getProjectileCanvas,
    hasIcon: (id) => !!SKILL_ICONS[id],
    hasProjectile: (id) => !!PROJECTILE_DEFS[id],
  };
})();
