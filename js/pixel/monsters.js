// pixel_monsters.js

window.PixelMonsters = (function () {
  const cache = new Map();

  const CUBE_DEFS = window.GameData.monsters;

  function buildCanvas(id) {
    const def = CUBE_DEFS[id] || CUBE_DEFS.slime;
    const GRID = def.rows.length; // รองรับทั้ง 24x24 และ 48x48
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

  function getCanvas(id) {
    if (!cache.has(id)) {
      cache.set(id, buildCanvas(id));
    }
    return cache.get(id);
  }

  function drawMonster(ctx, mob, cx, drawBottomY, size) {
    const cv = getCanvas(mob.id);
    if (!cv) return false;

    const isMoving = Math.abs(mob.vx) > 0.5 || Math.abs(mob.vy) > 0.5;
    const p = mob.bobPhase || 0;

    let stretchX = 1.0;
    let stretchY = 1.0;

    if (isMoving) {
      const jumpWave = Math.sin(p);
      if (jumpWave > 0) {
        stretchY = 1.0 + jumpWave * 0.22;
        stretchX = 1.0 - jumpWave * 0.12;
      } else {
        const landSquash = Math.abs(jumpWave);
        stretchY = 1.0 - landSquash * 0.18;
        stretchX = 1.0 + landSquash * 0.15;
      }
    } else {
      const idle = Math.sin(p * 0.8);
      stretchY = 1.0 + idle * 0.05;
      stretchX = 1.0 - idle * 0.04;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(cx, drawBottomY);

    ctx.scale((mob.facingRight ? -1 : 1) * stretchX, stretchY);

    if (mob.flashTimer > 0) {
      ctx.filter = "brightness(3.2)";
    } else if (mob.slowTimer > 0) {
      ctx.filter = "hue-rotate(180deg) saturate(1.8)";
    }

    const drawW = Math.round(size);
    const drawH = Math.round(size);
    ctx.drawImage(cv, -Math.round(drawW / 2), -drawH, drawW, drawH);
    ctx.restore();
    return true;
  }

  function has(id) {
    return !!CUBE_DEFS[id];
  }


  return { getCanvas, drawMonster, has };
})();
