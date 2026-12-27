// chibi_sprite.js — Thin Layered Compositor (matches hair_editor.html 100% pixel-for-pixel!)
window.ChibiSprite = (function () {
  const frameCache = new Map();
  const M = 32; // ขอบเผื่อรอบเฟรม 64x64 ให้ผมที่ล้นออกไปไม่โดนตัด

  function renderFrameCanvas(eq, isMoving, walkFrame, dir) {
    const Base = window.SpriteBase;
    const Hair = window.SpriteHair;
    const Clothes = window.SpriteClothes;

    const hairId = Hair.IDS.includes(eq.hair) ? eq.hair : "";
    const hairCol = eq.hair_color || "#efedf4";
    const clothesId = Clothes.IDS.includes(eq.clothes) ? eq.clothes : "";
    const eyeStyle = Base.EYE_STYLES.includes(eq.eye_style) ? eq.eye_style : "normal";
    const eyeCol = eq.eye_color || "";
    const skinCol = eq.skin_color || "#ffe7d5";

    const wf = isMoving ? (walkFrame % Clothes.WALK_STEPS.length) : 0;
    const key = [hairId, hairCol, clothesId, eyeStyle, eyeCol, skinCol, isMoving ? 1 : 0, wf, dir === "north" || dir === "south" ? 1 : 0].join("|");
    if (frameCache.has(key)) return frameCache.get(key);
    if (frameCache.size > 260) frameCache.delete(frameCache.keys().next().value);

    const cv = document.createElement("canvas");
    cv.width = Base.SIZE + M * 2;
    cv.height = Base.SIZE + M * 2;
    const ctx = cv.getContext("2d");
    ctx.translate(M, M);
    ctx.imageSmoothingEnabled = false;

    const hp = Base.makeHairPal(hairCol);
    const sp = Base.makeSkinPal(skinCol);
    const ep = Base.makeEyePal(eyeCol);
    const step = isMoving
      ? Clothes.getWalkStep(wf, dir)
      : { hop: 0, armSwing: 0 };

    // 1. ผมหลัง -> 2. ผ้าคลุม -> 3. ขา -> 4. ลำตัว -> 5. แขน -> 6. หัวกลมมีหู (เหมือนใน hair_editor 100%) -> 7. ผมหน้า -> 8. ตา
    ctx.translate(0, -Clothes.getLift(clothesId));
    ctx.save();
    ctx.translate(0, step.hop);
    Hair.drawBack(ctx, hairId, hp, eq.hair_color, sp);
    Clothes.drawBack(ctx, clothesId);
    ctx.restore();
    Clothes.drawLegs(ctx, clothesId, sp, step, isMoving);
    ctx.save();
    ctx.translate(0, step.hop); // เด้งเฉพาะช่วงบน เท้าติดพื้น
    Clothes.drawTorso(ctx, clothesId, sp);
    Clothes.drawArms(ctx, clothesId, sp, step.armSwing);
    Base.drawHeadBase(ctx, sp, clothesId ? 37 : 41);
    Hair.drawFront(ctx, hairId, hp, eq.hair_color, sp);
    Base.drawEyesAndMouth(ctx, sp, ep, eyeStyle);
    Hair.drawStrands(ctx, hairId, eq.hair_color);
    ctx.restore();

    frameCache.set(key, cv);
    return cv;
  }

  function draw(ctx, dx, dy, dw, dh, opts = {}) {
    const Base = window.SpriteBase;
    const Clothes = window.SpriteClothes;
    const eq = opts.equipped || {};
    const isMoving = !!opts.isMoving;
    const walkFrame = (opts.walkFrame || 0) % Clothes.WALK_STEPS.length;
    const flipLeft = !!opts.flipLeft;

    const hopScale = dh / Base.SIZE;
    const hopPx = !isMoving && opts.idlePhase ? -Math.round(hopScale * 0.5) : 0;

    const frame = renderFrameCanvas(eq, isMoving, walkFrame, opts.dir);

    const mx = Math.round(dw) * M / Base.SIZE, my = Math.round(dh) * M / Base.SIZE;
    const fw = Math.round(dw) + mx * 2, fh = Math.round(dh) + my * 2;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (flipLeft) {
      ctx.translate(Math.round(dx + dw), Math.round(dy + hopPx));
      ctx.scale(-1, 1);
      ctx.drawImage(frame, -mx, -my, fw, fh);
    } else {
      ctx.drawImage(frame, Math.round(dx) - mx, Math.round(dy + hopPx) - my, fw, fh);
    }
    ctx.restore();
  }

  function drawPortrait(ctx, pxPos, pyPos, ps, eq) {
    const frame = renderFrameCanvas(eq || {}, false, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame, M, M - 8, 64, 64, Math.round(pxPos + 2), Math.round(pyPos + 2), Math.round(ps - 4), Math.round(ps - 4));
    ctx.restore();
  }

  function drawItemThumb(ctx, slot, itemId, eq, x, y, size) {
    const Base = window.SpriteBase;
    const Hair = window.SpriteHair;
    const Clothes = window.SpriteClothes;

    const cv = document.createElement("canvas");
    cv.width = Base.SIZE;
    cv.height = Base.SIZE;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    if (slot === "hair") { cv.width = cv.height = 80; c.translate(8, 10); }
    if (slot === "clothes") cv.height = 72;

    const sp = Base.makeSkinPal(eq?.skin_color || "#ffe7d5");
    const ep = Base.makeEyePal(eq?.eye_color || "");
    const eyeStyle = Base.EYE_STYLES.includes(eq?.eye_style) ? eq.eye_style : "normal";
    const idleStep = { hop: 0, armSwing: 0 };

    if (slot === "hair" && Hair.IDS.includes(itemId)) {
      const hp = Base.makeHairPal(eq?.hair_color || "#efedf4");
      Hair.drawBack(c, itemId, hp, eq?.hair_color, sp);
      Base.drawHeadBase(c, sp);
      Hair.drawFront(c, itemId, hp, eq?.hair_color, sp);
      Base.drawEyesAndMouth(c, sp, ep, eyeStyle);
    Hair.drawStrands(c, itemId, eq?.hair_color);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cv, 0, 0, 80, 72, Math.round(x), Math.round(y + size * 0.05), Math.round(size), Math.round(size * (72 / 80)));
      ctx.restore();
    } else if (slot === "eyes" && Base.EYE_STYLES.includes(itemId)) {
      const hairId = Hair.IDS.includes(eq?.hair) ? eq.hair : "";
      const hp = Base.makeHairPal(eq?.hair_color || "#efedf4");
      Hair.drawBack(c, hairId, hp, eq?.hair_color, sp);
      Base.drawHeadBase(c, sp);
      Hair.drawFront(c, hairId, hp, eq?.hair_color, sp);
      Base.drawEyesAndMouth(c, sp, ep, itemId);
    Hair.drawStrands(c, hairId, eq?.hair_color);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const cw = 46, ch = 38;
      const drawH = size * (ch / cw);
      ctx.drawImage(cv, 9, 6, cw, ch, Math.round(x), Math.round(y + (size - drawH) / 2), Math.round(size), Math.round(drawH));
      ctx.restore();
    } else if (slot === "clothes" && Clothes.IDS.includes(itemId)) {
      Clothes.drawBack(c, itemId);
      Clothes.drawLegs(c, itemId, sp, idleStep, false);
      Clothes.drawTorso(c, itemId, sp);
      Clothes.drawArms(c, itemId, sp);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const aspectW = 38, aspectH = 32;
      const drawH = size * (aspectH / aspectW);
      ctx.drawImage(cv, 14, 38, aspectW, aspectH, Math.round(x), Math.round(y + (size - drawH) / 2), Math.round(size), Math.round(drawH));
      ctx.restore();
    }
  }

  return {
    draw,
    drawPortrait,
    drawItemThumb
  };
})();