// renderer.js

window.GameRenderer = (function () {
  const ARM_GRID = 48,
    ARM_ORIGIN = 8;

  const pixelArmCanvas = document.createElement("canvas");
  pixelArmCanvas.width = ARM_GRID;
  pixelArmCanvas.height = ARM_GRID;
  const pixelArmCtx = pixelArmCanvas.getContext("2d");

  const pixelHandCanvas = document.createElement("canvas");
  pixelHandCanvas.width = ARM_GRID;
  pixelHandCanvas.height = ARM_GRID;
  const pixelHandCtx = pixelHandCanvas.getContext("2d");

  const weaponCharCache = new Map();
  const eyeThumbCache = new Map();
  let lastRenderTime = performance.now();

  const ambientMotes = Array.from({ length: 48 }, () => ({
    x: Math.random() * 3600,
    y: Math.random() * 2160,
    r: 1.4 + Math.random() * 2.2,
    speed: 10 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
  }));


  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }



  function drawLayeredCharacter(ctx, st, dir, isMoving, walkFrame, dx, dy, dw, dh, equippedOverride) {
    const eq = equippedOverride || st.equipped || {};
    const flipLeft = dir === "west" || dir === "south-west" || dir === "north-west";
    const idlePhase = Math.floor(performance.now() / 550) % 2;
    window.ChibiSprite.draw(ctx, dx, dy, dw, dh, { equipped: eq, isMoving, walkFrame, idlePhase, flipLeft, dir });
  }

  // ภาพย่อดวงตา: หน้า + ทรงผมที่ใส่อยู่ ตัดพอดีปลายคาง (ไม่ให้เห็นคอ)
  function drawEyeThumb(ctx, eyeStyle, eq, x, y, size) {
    if (!window.SpriteBase || !window.SpriteHair) return;
    const Hair = window.SpriteHair;
    const hairId = Hair.IDS.includes(eq?.hair) ? eq.hair : "",
      hairColor = eq?.hair_color || "",
      eyeColor = eq?.eye_color || "",
      skinColor = eq?.skin_color || "#fde4d4";
    const key = `${eyeStyle}|${eyeColor}|${skinColor}|${hairId}|${hairColor}`;
    // กรอบตัดภาพ (พิกัดสไปรต์): แถว 39 คือปลายคาง ต่ำกว่านั้นเป็นคอ
    const CROP = 52, LEFT = 5, TOP = -10, CHIN = 39;
    let cv = eyeThumbCache.get(key);
    if (!cv) {
      while (eyeThumbCache.size > 40) eyeThumbCache.delete(eyeThumbCache.keys().next().value);
      const { makeHairPal, makeSkinPal, makeEyePal, drawHeadBase, drawEyesAndMouth } = window.SpriteBase;
      cv = document.createElement("canvas");
      cv.width = cv.height = CROP;
      const c = cv.getContext("2d"),
        sp = makeSkinPal(skinColor),
        ep = makeEyePal(eyeColor),
        hp = makeHairPal(hairColor || "#efedf4");
      c.translate(-LEFT, -TOP);
      Hair.drawBack(c, hairId, hp, hairColor, sp);
      drawHeadBase(c, sp, CHIN);
      c.fillStyle = sp.j; // แถว 38-39 ให้เป็นเนื้อคาง ไม่ใช่เงาคอ
      c.fillRect(28, 38, 12, 2);
      c.fillStyle = window.SpriteBase.OUTLINE; // ปิดเส้นใต้คาง
      c.fillRect(28, 40, 12, 2);
      Hair.drawFront(c, hairId, hp, hairColor, sp);
      drawEyesAndMouth(c, sp, ep, eyeStyle);
      Hair.drawStrands(c, hairId, hairColor);
      eyeThumbCache.set(key, cv);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    rr(ctx, x + 1, y + 1, size - 2, size - 2, 8);
    ctx.clip();
    ctx.drawImage(cv, Math.round(x), Math.round(y), size, size);
    ctx.restore();
  }

  function drawCharacterWithoutRightArm(ctx, dir, isMoving, walkFrame, dx, dy, dw, dh, eq, balanceOut, hideBoth) {
    if (!window.SpriteBase || !window.SpriteHair || !window.SpriteClothes) {
      drawLayeredCharacter(ctx, { equipped: eq }, dir, isMoving, walkFrame, dx, dy, dw, dh, eq);
      return;
    }
    const hairId = eq.hair || "",
      clothesId = eq.clothes || "",
      eyeStyle = eq.eye_style || "normal";
    const hairColor = eq.hair_color || "",
      eyeColor = eq.eye_color || "",
      skinColor = eq.skin_color || "#fde4d4";
    const flipLeft = dir === "west" || dir === "south-west" || dir === "north-west";
    const idlePhase = Math.floor(performance.now() / 550) % 2,
      wf = walkFrame % window.SpriteClothes.WALK_STEPS.length;
    const key = [hairId, hairColor, clothesId, eyeStyle, eyeColor, skinColor, isMoving ? 1 : 0, wf, idlePhase, flipLeft ? 1 : 0, balanceOut ? 1 : 0, hideBoth ? 1 : 0, dir === "north" || dir === "south" ? 1 : 0].join("|");

    let off = weaponCharCache.get(key);
    if (!off) {
      while (weaponCharCache.size > 128) weaponCharCache.delete(weaponCharCache.keys().next().value);
      const { SIZE, makeHairPal, makeSkinPal, makeEyePal, drawHeadBase, drawEyesAndMouth } = window.SpriteBase;
      off = document.createElement("canvas");
      off.width = SIZE + 64; // เผื่อขอบด้านละ 32 ให้ผมไม่โดนตัด
      off.height = SIZE + 64;
      const c = off.getContext("2d"),
        hp = makeHairPal(hairColor),
        sp = makeSkinPal(skinColor),
        ep = makeEyePal(eyeColor);
      const step = isMoving ? window.SpriteClothes.getWalkStep(wf, dir) : { hop: 0, armSwing: 0 };
      const upperHop = isMoving ? step.hop : idlePhase === 1 ? 2 : 0;

      c.save();
      c.translate(32, 32);
      if (flipLeft) {
        c.translate(SIZE, 0);
        c.scale(-1, 1);
      }
      c.translate(0, -window.SpriteClothes.getLift(clothesId));
      c.save();
      c.translate(0, upperHop - window.SpriteClothes.getLift(clothesId));
      if (hairId) window.SpriteHair.drawBack(c, hairId, hp, hairColor, sp);
      c.restore();
      window.SpriteClothes.drawLegs(c, clothesId, sp, step, isMoving);
      c.save();
      c.translate(0, upperHop);
      window.SpriteClothes.drawBack(c, clothesId);
      window.SpriteClothes.setWeaponArm(hideBoth ? { hideBothArms: true } : { hideRightArm: true, balanceOut: !!balanceOut });
      try {
        window.SpriteClothes.drawTorso(c, clothesId, sp);
        window.SpriteClothes.drawArms(c, clothesId, sp, step.armSwing);
      } finally {
        window.SpriteClothes.setWeaponArm(null);
      }
      drawHeadBase(c, sp, clothesId ? 37 : 41);
      if (hairId) window.SpriteHair.drawFront(c, hairId, hp, hairColor, sp);
      drawEyesAndMouth(c, sp, ep, eyeStyle);
      if (hairId) window.SpriteHair.drawStrands(c, hairId, hairColor);
      c.restore();
      c.restore();
      weaponCharCache.set(key, off);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, Math.round(dx - dw / 2), Math.round(dy - dh / 2), Math.round(dw * 2), Math.round(dh * 2));
  }

  function dirToAngle(dir) {
    const map = {
      east: 0,
      "south-east": Math.PI / 4,
      south: Math.PI / 2,
      "south-west": (Math.PI * 3) / 4,
      west: Math.PI,
      "north-west": (-Math.PI * 3) / 4,
      north: -Math.PI / 2,
      "north-east": -Math.PI / 4,
    };
    return map[dir] ?? Math.PI / 2;
  }

  function drawPixelBlockOutline(c, px, py, col) {
    c.fillStyle = col;
    c.fillRect(px - 1, py, 4, 2);
    c.fillRect(px, py - 1, 2, 4);
  }
  function rasterPixelArm(c, sx, sy, hx, hy, armPal) {
    const steps = Math.max(1, Math.max(Math.abs(hx - sx), Math.abs(hy - sy)));
    for (let i = 0; i <= steps; i++) drawPixelBlockOutline(c, Math.round(sx + ((hx - sx) * i) / steps), Math.round(sy + ((hy - sy) * i) / steps), armPal.outline);
    for (let i = 0; i <= steps; i++) {
      c.fillStyle = i >= steps - 1 ? armPal.cuff : armPal.sleeve;
      c.fillRect(Math.round(sx + ((hx - sx) * i) / steps), Math.round(sy + ((hy - sy) * i) / steps), 2, 2);
    }
    const at = (i) => [Math.round(sx + ((hx - sx) * i) / steps), Math.round(sy + ((hy - sy) * i) / steps)];
    if (armPal.shade) for (let i = 0; i < steps - 1; i++) { const [x, y] = at(i); c.fillStyle = armPal.shade; c.fillRect(x, y + 1, 2, 1); }
    if (armPal.metal) {
      const [ex, ey] = at(Math.round(steps / 2));
      c.fillStyle = armPal.outline; c.fillRect(ex, ey - 1, 1, 4);
      c.fillStyle = "#e8ecf2"; c.fillRect(ex + 1, ey, 1, 1);
    }
  }

  // จังหวะฟัน: ง้าง -> สะบัดเร็ว -> ค้างปลายดาบ (คืนค่าสัดส่วนจากมุมเริ่มไปมุมจบ)
  function swingEase(p) {
    if (p < 0.2) return -0.12 * Math.sin((p / 0.2) * (Math.PI / 2));
    const t = Math.min(1, (p - 0.2) / 0.35);
    return -0.12 + 1.12 * (1 - Math.pow(1 - t, 3));
  }

  function getAttackBodyPose(wp, wState, isMe) {
    const pose = { offX: 0, offY: 0, tilt: 0, scaleX: 1, scaleY: 1 };
    if (!isMe || !wState || !wp || wp.type !== "sword" || !wState.swingActive) return pose;
    const p = clamp(wState.swingProgress || 0, 0, 1),
      a = wState.aimAngle || 0,
      face = Math.cos(a) < 0 ? -1 : 1;
    // lean: ติดลบ = เอนไปง้าง, บวก = ทิ้งน้ำหนักไปข้างหน้า
    let lean, crouch;
    if (p < 0.2) {
      const e = Math.sin((p / 0.2) * (Math.PI / 2));
      lean = -0.45 * e;
      crouch = e;
    } else if (p < 0.45) {
      const e = 1 - Math.pow(1 - (p - 0.2) / 0.25, 3);
      lean = -0.45 + 1.45 * e;
      crouch = 1 - 0.4 * e;
    } else if (p < 0.65) {
      lean = 1;
      crouch = 0.6;
    } else {
      const t = (p - 0.65) / 0.35,
        r = 1 - t * t * (3 - 2 * t);
      lean = r;
      crouch = 0.6 * r;
    }
    const stretch = Math.max(0, lean);
    pose.offX = Math.cos(a) * 13 * lean;
    pose.offY = Math.sin(a) * 7 * lean;
    pose.tilt = 0.17 * face * lean;
    pose.scaleX = 1 + 0.03 * crouch + 0.05 * stretch;
    pose.scaleY = 1 - 0.06 * crouch;
    return pose;
  }

  function computeWeaponGripAndTip(drawSize, wp, aimAngle, wState, isMe, isMoving = false) {
    const isWand = wp.type === "wand",
      isBow = wp.type === "bow",
      ws = drawSize / 120;
    const size = Math.round((isBow ? 62 : isWand ? 66 : 74) * ws),
      u = drawSize / 32;
    const aimLeft = Math.cos(aimAngle) < 0;
    const idleShift = !isMoving && (!isMe || !wState?.swingActive) ? Math.floor(performance.now() / 550) % 2 : 0;
    const restingOffset = isWand || isBow ? 0 : aimLeft ? 0.28 : -0.28;
    const swingOffset = isMe && wState && wState.swingActive ? wState.swingAngleOffset : restingOffset;
    const finalAngle = aimAngle + swingOffset;
    const recoil = isMe && wState && (isWand || isBow) ? (wState.staffRecoil || 0) * (isBow ? 0.5 : 1.4) : 0;
    const isSwingingSword = !isWand && !isBow && isMe && wState && wState.swingActive;
    const armLenUnits = Math.max(2.5, (isBow ? 4.0 : 4.8) + (isSwingingSword ? 1.0 : 0) - recoil);
    const armAngle = aimAngle + (isSwingingSword ? Math.max(-1.25, Math.min(1.25, swingOffset * 0.55)) : aimLeft ? -0.16 : 0.16);
    const sx = ARM_ORIGIN + (isBow ? (aimLeft ? 10 : 20) : aimLeft ? 20 : 10),
      sy = ARM_ORIGIN + 22;
    const hx = Math.round(sx + Math.cos(armAngle) * armLenUnits),
      hy = Math.round(sy + Math.sin(armAngle) * armLenUnits);
    const tipDist = (isBow ? 18 : isWand ? 66 * 0.78 : 74 * 0.85) * ws;
    return { isWand, isBow, size, ws, u, aimLeft, finalAngle, sx, sy, hx, hy, tipDist, idleShift };
  }

  function getWeaponTip(me, drawSize, wp, aimAngle, wState) {
    if (!me || !wp) return null;
    const info = computeWeaponGripAndTip(drawSize, wp, aimAngle, wState, true, me.is_moving);
    const handX = me.x - ARM_ORIGIN * info.u + (info.hx + 1) * info.u;
    const handY = me.y - ARM_ORIGIN * info.u + (info.hy + 1 + info.idleShift) * info.u;
    return { x: handX + Math.cos(info.finalAngle) * info.tipDist, y: handY + Math.sin(info.finalAngle) * info.tipDist };
  }

  function drawFallbackWeapon(ctx, wp, size) {
    ctx.save();
    ctx.strokeStyle = wp.type === "wand" ? "#92400e" : "#e2e8f0";
    ctx.lineWidth = size * 0.12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(size * 0.15, size * 0.85);
    ctx.lineTo(size * 0.82, size * 0.18);
    ctx.stroke();
    ctx.restore();
  }

  let walkHop = 0;
  function drawBowTwoHanded(ctx, st, wp, footX, shadowY, drawSize, pose, aimAngle, aimLeft, wState, isMe, pEquipped, isMoving) {
    const ws = drawSize / 120,
      u = drawSize / 32,
      size = Math.round(62 * ws),
      pivotX = size * 0.58,
      pivotY = size * 0.42;
    const idleShift = !isMoving ? Math.floor(performance.now() / 550) % 2 : 0;
    const snap = isMe && wState ? wState.staffRecoil || 0 : 0,
      drawBackPx = 2.1 - snap * 1.45;
    const leftSx = ARM_ORIGIN + (aimLeft ? 10 : 20),
      rightSx = ARM_ORIGIN + (aimLeft ? 20 : 10),
      sy = ARM_ORIGIN + 22;
    const bowHx = Math.round(leftSx + Math.cos(aimAngle) * Math.max(2.6, 4.0 - snap * 0.5));
    const bowHy = Math.round(sy + Math.sin(aimAngle) * Math.max(2.6, 4.0 - snap * 0.5));
    const anchorX = (leftSx + rightSx) / 2 + Math.cos(aimAngle) * (1.2 - drawBackPx * 0.85),
      anchorY = sy + Math.sin(aimAngle) * (1.2 - drawBackPx * 0.85);
    const ddx = anchorX - rightSx,
      ddy = anchorY - sy,
      dLen = Math.hypot(ddx, ddy) || 1,
      rScale = dLen > 4.6 ? 4.6 / dLen : 1;
    const drawHx = Math.round(rightSx + ddx * rScale),
      drawHy = Math.round(sy + ddy * rScale);

    const armPal = window.SpriteClothes?.getArmPalette
      ? window.SpriteClothes.getArmPalette(pEquipped.clothes, pEquipped.skin_color)
      : { sleeve: "#fffdfd", cuff: "#114d8c", hand: pEquipped.skin_color || "#fde4d4", outline: "#110c1b" };
    pixelArmCtx.clearRect(0, 0, ARM_GRID, ARM_GRID);
    rasterPixelArm(pixelArmCtx, rightSx, sy, drawHx, drawHy, armPal);
    rasterPixelArm(pixelArmCtx, leftSx, sy, bowHx, bowHy, armPal);
    pixelHandCtx.clearRect(0, 0, ARM_GRID, ARM_GRID);
    drawPixelBlockOutline(pixelHandCtx, drawHx, drawHy, armPal.outline);
    pixelHandCtx.fillStyle = armPal.hand;
    pixelHandCtx.fillRect(drawHx, drawHy, 2, 2);
    drawPixelBlockOutline(pixelHandCtx, bowHx, bowHy, armPal.outline);
    pixelHandCtx.fillStyle = armPal.hand;
    pixelHandCtx.fillRect(bowHx, bowHy, 2, 2);
    pixelHandCtx.fillStyle = "rgba(255,255,255,0.45)";
    pixelHandCtx.fillRect(bowHx, bowHy, 1, 1);

    ctx.save();
    ctx.translate(footX, shadowY);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.scaleX, pose.scaleY);
    const gridLeft = -drawSize / 2 - ARM_ORIGIN * u,
      gridTop = -drawSize + Math.round(8 * ws) + pose.offY + (walkHop / 2 + idleShift - (window.SpriteClothes.getLift?.(pEquipped.clothes) || 0) / 2) * u - ARM_ORIGIN * u,
      gridDrawSize = ARM_GRID * u;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelArmCanvas, Math.round(gridLeft), Math.round(gridTop), Math.round(gridDrawSize), Math.round(gridDrawSize));

    const bowHandX = gridLeft + (bowHx + 1) * u,
      bowHandY = gridTop + (bowHy + 1) * u,
      drawHandX = gridLeft + (drawHx + 1) * u,
      drawHandY = gridTop + (drawHy + 1) * u;
    const bx = Math.cos(aimAngle),
      by = Math.sin(aimAngle),
      px = -by,
      py = bx;
    ctx.save();
    ctx.strokeStyle = wp.id === "star_bow" ? "#a5f3fc" : "#f8fafc";
    ctx.lineWidth = Math.max(1.5, 2.2 * ws);
    ctx.beginPath();
    ctx.moveTo(Math.round(bowHandX + bx * (-0.17 * size) + px * (-0.42 * size)), Math.round(bowHandY + by * (-0.17 * size) + py * (-0.42 * size)));
    ctx.lineTo(Math.round(drawHandX), Math.round(drawHandY));
    ctx.lineTo(Math.round(bowHandX + bx * (-0.17 * size) + px * (0.42 * size)), Math.round(bowHandY + by * (-0.17 * size) + py * (0.42 * size)));
    ctx.stroke();
    ctx.restore();

    if (snap < 0.72) {
      const arrowCol = wp.id === "star_bow" ? "#38bdf8" : wp.id === "hunter_bow" ? "#22c55e" : "#b45309",
        tipCol = wp.id === "star_bow" ? "#fef08a" : "#e2e8f0";
      ctx.save();
      ctx.translate(Math.round(drawHandX), Math.round(drawHandY));
      ctx.rotate(aimAngle);
      const len = Math.round(Math.max(24, Math.hypot(bowHandX - drawHandX, bowHandY - drawHandY) + 18 * ws));
      ctx.fillStyle = "#110c1b";
      ctx.fillRect(0, -2, len + 2, 4);
      ctx.fillStyle = arrowCol;
      ctx.fillRect(1, -1, len - 4, 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, -3, 4, 1.5);
      ctx.fillRect(0, 1.5, 4, 1.5);
      ctx.fillStyle = tipCol;
      ctx.fillRect(len - 5, -3, 4, 6);
      ctx.fillRect(len - 1, -1.5, 4, 3);
      ctx.restore();
    }

    const pxCv = window.PixelWeapons ? window.PixelWeapons.getCanvasNoString(wp.id) : null;
    ctx.save();
    ctx.translate(Math.round(bowHandX), Math.round(bowHandY));
    ctx.rotate(aimAngle);
    if (aimLeft) ctx.scale(1, -1);
    ctx.rotate(Math.PI / 4);
    if (isMe && wState && wState.chargeGlow > 0.1) {
      ctx.shadowColor = wp.id === "star_bow" ? "#38bdf8" : "#4ade80";
      ctx.shadowBlur = 10;
    }
    if (pxCv) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pxCv, -pivotX, -pivotY, size, size);
    }
    ctx.restore();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelHandCanvas, Math.round(gridLeft), Math.round(gridTop), Math.round(gridDrawSize), Math.round(gridDrawSize));
    ctx.restore();
  }

  function drawHeldWeapon(ctx, st, wp, footX, shadowY, drawSize, pose, aimAngle, aimLeft, wState, isMe, pEquipped, isMoving) {
    if (!wp) return;
    if (wp.type === "bow") {
      drawBowTwoHanded(ctx, st, wp, footX, shadowY, drawSize, pose, aimAngle, aimLeft, wState, isMe, pEquipped, isMoving);
      return;
    }

    const info = computeWeaponGripAndTip(drawSize, wp, aimAngle, wState, isMe, isMoving);
    const { isWand, size, ws, u, finalAngle, sx, sy, hx, hy, tipDist, idleShift } = info;
    const pivotX = isWand ? size * 0.2 : size * 0.18,
      pivotY = isWand ? size * 0.8 : size * 0.82;
    const armPal = window.SpriteClothes?.getArmPalette
      ? window.SpriteClothes.getArmPalette(pEquipped.clothes, pEquipped.skin_color)
      : { sleeve: "#fffdfd", cuff: "#114d8c", hand: pEquipped.skin_color || "#fde4d4", outline: "#110c1b" };

    pixelArmCtx.clearRect(0, 0, ARM_GRID, ARM_GRID);
    rasterPixelArm(pixelArmCtx, sx, sy, hx, hy, armPal);
    pixelHandCtx.clearRect(0, 0, ARM_GRID, ARM_GRID);
    drawPixelBlockOutline(pixelHandCtx, hx, hy, armPal.outline);
    pixelHandCtx.fillStyle = armPal.hand;
    pixelHandCtx.fillRect(hx, hy, 2, 2);
    pixelHandCtx.fillStyle = "rgba(255,255,255,0.45)";
    pixelHandCtx.fillRect(hx, hy, 1, 1);

    ctx.save();
    ctx.translate(footX, shadowY);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.scaleX, pose.scaleY);
    const gridLeft = -drawSize / 2 - ARM_ORIGIN * u,
      gridTop = -drawSize + Math.round(8 * ws) + pose.offY + (walkHop / 2 + idleShift - (window.SpriteClothes.getLift?.(pEquipped.clothes) || 0) / 2) * u - ARM_ORIGIN * u,
      gridDrawSize = ARM_GRID * u;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelArmCanvas, Math.round(gridLeft), Math.round(gridTop), Math.round(gridDrawSize), Math.round(gridDrawSize));

    const handLocalX = gridLeft + (hx + 1) * u,
      handLocalY = gridTop + (hy + 1) * u;
    const pxCv = window.PixelWeapons ? window.PixelWeapons.getCanvas(wp.id) : null,
      img = pxCv;
    ctx.save();
    ctx.translate(Math.round(handLocalX), Math.round(handLocalY));
    ctx.rotate(finalAngle - pose.tilt);
    if (aimLeft) ctx.scale(1, -1);
    ctx.rotate(Math.PI / 4);
    if (isMe && wState && (wState.swingActive || (isWand && wState.chargeGlow > 0.1))) {
      ctx.shadowColor = isWand ? (wp.id === "crimson_staff" ? "#fb923c" : wp.id === "emerald_staff" ? "#34d399" : "#38bdf8") : "#fde047";
      ctx.shadowBlur = 12;
    }
    if (img) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, -pivotX, -pivotY, size, size);
    } else {
      ctx.translate(-pivotX, -pivotY);
      drawFallbackWeapon(ctx, wp, size);
    }
    ctx.restore();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelHandCanvas, Math.round(gridLeft), Math.round(gridTop), Math.round(gridDrawSize), Math.round(gridDrawSize));

    if (isWand) {
      const tipAngle = finalAngle - pose.tilt,
        tipX = handLocalX + Math.cos(tipAngle) * tipDist,
        tipY = handLocalY + Math.sin(tipAngle) * tipDist;
      const glowPulse = (0.75 + Math.sin(performance.now() * 0.01) * 0.25 + (isMe && wState ? wState.chargeGlow * 0.7 : 0)) * ws;
      const col = wp.id === "crimson_staff" ? "251, 146, 60" : wp.id === "emerald_staff" ? "52, 211, 153" : "56, 189, 248";
      const grad = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, 16 * glowPulse);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(0.4, `rgba(${col},0.65)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 16 * glowPulse, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  let mapCache = null;
  const mapBaseKey = (m) => [m.id, m.width, m.height, m.tile_size].join("|");
  function paintFallbackMap(c, w, h, ts) {
    c.fillStyle = "#4f8f45";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#3f7a38";
    c.lineWidth = 1;
    c.beginPath();
    for (let gx = 0; gx <= w; gx += ts) {
      c.moveTo(gx + 0.5, 0);
      c.lineTo(gx + 0.5, h);
    }
    for (let gy = 0; gy <= h; gy += ts) {
      c.moveTo(0, gy + 0.5);
      c.lineTo(w, gy + 0.5);
    }
    c.stroke();
  }
  function freeCanvas(cv) {
    if (cv) {
      cv.width = 0;
      cv.height = 0;
    }
  }

  async function prepareMap(mapData, scale) {
    const k = Math.max(0.5, Math.round((scale || 1) * 100) / 100),
      baseKey = mapBaseKey(mapData);
    if (mapCache && mapCache.baseKey === baseKey && mapCache.scale === k) return;
    const lw = mapData.width || 2880,
      lh = mapData.height || 1440;
    const off =
      window.PixelMap && window.PixelMap.build
        ? window.PixelMap.build(mapData)
        : (() => {
            const cv = document.createElement("canvas");
            cv.width = lw;
            cv.height = lh;
            paintFallbackMap(cv.getContext("2d", { alpha: false }), lw, lh, mapData.tile_size || 40);
            return cv;
          })();
    const old = mapCache;
    mapCache = { baseKey, scale: k, canvas: off, w: lw, h: lh };
    if (old) freeCanvas(old.canvas);
  }
  function clearMapCache() {
    if (mapCache) freeCanvas(mapCache.canvas);
    mapCache = null;
  }
  function drawMapBackground(ctx, mapData) {
    if (mapCache && mapCache.baseKey === mapBaseKey(mapData)) {
      ctx.drawImage(mapCache.canvas, 0, 0, mapCache.w, mapCache.h);
      if (mapData.id === "town") window.GameDungeon?.drawPad(ctx);
      return;
    }
    ctx.fillStyle = "#4f8f45";
    ctx.fillRect(0, 0, mapData.width, mapData.height);
  }

  function drawAmbientMotes(ctx, mapData, isOnline, cam) {
    const t = performance.now() * 0.001,
      mw = mapData.width || 2400,
      mh = mapData.height || 2400,
      theme = mapData.theme || "grass";
    const isSnow = theme === "snow" || theme === "glacier";
    const isVolcano = theme === "volcano";
    const vx0 = (cam ? cam.x : 0) - 40,
      vx1 = (cam ? cam.x + cam.w : mw) + 40,
      vy0 = (cam ? cam.y : 0) - 40,
      vy1 = (cam ? cam.y + cam.h : mh) + 40;
    ctx.save();
    ambientMotes.forEach((m) => {
      const x = (m.x + t * m.speed * (isSnow ? 0.9 : 0.6) + Math.sin(t + m.phase) * 18) % mw;
      const y = isSnow
        ? (m.y + t * m.speed * 1.45) % mh
        : (m.y - t * m.speed * (isVolcano ? 1.1 : 0.35) + Math.cos(t * 0.8 + m.phase) * 14 + mh * 4) % mh;
      if (x < vx0 || x > vx1 || y < vy0 || y > vy1) return;
      const a = 0.25 + 0.38 * (Math.sin(t * 2 + m.phase) * 0.5 + 0.5);
      ctx.fillStyle = isSnow
        ? (theme === "glacier" ? `rgba(186,230,253,${a})` : `rgba(255,255,255,${a + 0.15})`)
        : isVolcano
          ? `rgba(251,146,60,${a + 0.15})`
          : isOnline
            ? `rgba(187,247,208,${a})`
            : `rgba(254,240,138,${a * 0.85})`;
      ctx.beginPath();
      ctx.arc(x, y, isSnow ? m.r * 1.1 : m.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawMagicCastCircle(ctx, pcx, footY, timer, color) {
    if (timer <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, timer * 2.2) * 0.85;
    ctx.translate(pcx, footY);
    ctx.scale(1, 0.44);
    ctx.rotate(performance.now() * 0.003);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      if (i === 0) ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      else ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackMonster(ctx, mob, x, y) {
    const col = { slime: "#38bdf8", cactus: "#22c55e", monkey: "#d97706" }[mob.id] || "#a855f7",
      s = mob.size;
    ctx.fillStyle = col;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s * 0.56, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x + s * 0.28, y + s * 0.52, 5, 5);
    ctx.fillRect(x + s * 0.48, y + s * 0.52, 5, 5);
  }
  function drawMonsterTelegraph(ctx, mob) {
    if (mob.state !== "windup") return;
    const p = clamp(1 - mob.stateTimer / Math.max(0.1, mob.windupDuration), 0, 1),
      tx = mob.windupX,
      ty = mob.windupY,
      maxR = 62;
    ctx.save();
    ctx.fillStyle = `rgba(239,68,68,${0.14 + p * 0.24})`;
    ctx.beginPath();
    ctx.ellipse(tx, ty, maxR, maxR * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(248,113,113,${0.65 + p * 0.35})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(tx, ty, maxR * p, maxR * 0.52 * p, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(tx, ty, maxR, maxR * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  function drawMonster(ctx, mob) {
    const isMoving = Math.abs(mob.vx) > 0.5 || Math.abs(mob.vy) > 0.5;

    const jumpWave = Math.sin(mob.bobPhase || 0);
    const hop = isMoving ? Math.round(Math.max(0, jumpWave) * 12) : 0;

    const cx = Math.round(mob.x + mob.shakeX + mob.size / 2);
    const footY = Math.round(mob.y + mob.size - 6);
    const drawBottomY = Math.round(mob.y + mob.size - hop);

    const shadowScale = Math.max(0.55, 1 - (hop / 12) * 0.4);

    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.ellipse(cx, footY, mob.size * 0.36 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    let drawn = false;
    if (window.PixelMonsters && window.PixelMonsters.has(mob.id)) {
      drawn = window.PixelMonsters.drawMonster(ctx, mob, cx, drawBottomY, mob.size);
    }

    if (!drawn) {
      ctx.save();
      if (mob.flashTimer > 0) ctx.filter = "brightness(2.8)";
      else if (mob.slowTimer > 0) ctx.filter = "hue-rotate(180deg) saturate(1.4)";
      ctx.translate(cx, drawBottomY);
      ctx.scale(mob.facingRight ? -1 : 1, 1);
      drawFallbackMonster(ctx, mob, -Math.round(mob.size / 2), -mob.size);
      ctx.restore();
    }

    const topY = Math.round(mob.y - 8 - hop * 0.6);
    if (mob.aggroFlash > 0) {
      ctx.font = "bold 18px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 4;
      ctx.strokeText("!", cx, topY - 12);
      ctx.fillStyle = "#f87171";
      ctx.fillText("!", cx, topY - 12);
    }
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.strokeText(mob.name, cx, topY);
    ctx.fillStyle = mob.state === "chase" || mob.state === "windup" ? "#fca5a5" : "#fde68a";
    ctx.fillText(mob.name, cx, topY);

    const bw = 48,
      ratio = clamp(mob.hp / Math.max(1, mob.max_hp), 0, 1);
    ctx.fillStyle = "rgba(9, 13, 24, 0.85)";
    rr(ctx, cx - bw / 2 - 1, topY + 4, bw + 2, 7, 3.5);
    ctx.fill();
    if (ratio > 0) {
      ctx.fillStyle = ratio > 0.5 ? "#ef4444" : "#fb923c";
      rr(ctx, cx - bw / 2, topY + 5, Math.max(3, Math.round(bw * ratio)), 5, 2.5);
      ctx.fill();
    }
  }

  function drawAfterimages(ctx, list, st) {
    if (!list || !list.length) return;
    list.forEach((ai) => {
      ctx.save();
      ctx.globalAlpha = clamp(ai.life / ai.maxLife, 0, 1) * 0.38;
      ctx.filter = "brightness(1.6) hue-rotate(175deg) saturate(1.5)";
      drawLayeredCharacter(ctx, st, ai.dir, true, ai.walkFrame, Math.round(ai.x), Math.round(ai.y), st.drawSize, st.drawSize, ai.equipped);
      ctx.restore();
    });
  }

  function drawPlayer(ctx, p, st) {
    walkHop = p.is_moving ? window.SpriteClothes.getWalkStep(p.walkFrame, p.dir).hop || 0 : 0;
    const dx = Math.round(p.x),
      dy = Math.round(p.y),
      drawSize = st.drawSize,
      ws = drawSize / 120;
    const isMe = p.handle.toLowerCase() === st.myKey,
      pEquipped = isMe ? st.equipped : p.equipped || {},
      wState = isMe ? st.weaponState : p.ws;
    const wpId = pEquipped.weapon || "",
      wp = wpId && !st.mapData?.safe ? (st.weaponCatalog || []).find((w) => w.id === wpId) : null; // ในเมืองเก็บอาวุธ
    const aimAngle = wState ? wState.aimAngle : dirToAngle(p.dir);
    const dirLeft = p.dir === "west" || p.dir === "south-west" || p.dir === "north-west";
    const aimLeft = wState && wp ? Math.cos(aimAngle) < 0 : dirLeft;
    const renderDir = wState && wp ? (aimLeft ? "west" : "east") : p.dir;
    const pose = getAttackBodyPose(wp, wState, !!wState);
    const footX = dx + drawSize / 2 + pose.offX,
      shadowY = dy + drawSize - Math.round(8 * ws);

    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(footX, shadowY, 20 * ws, 6.5 * ws, 0, 0, Math.PI * 2);
    ctx.fill();
    if (wState && wState.castCircleTimer > 0) drawMagicCastCircle(ctx, footX, shadowY, wState.castCircleTimer, wState.castCircleColor);

    ctx.save();
    ctx.translate(footX, shadowY);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.scaleX, pose.scaleY);
    if (isMe && st.playerFlashTimer > 0) ctx.filter = "brightness(2.2) sepia(1) hue-rotate(-50deg) saturate(4)";
    else if (wState && wState.isDashing) ctx.globalAlpha = 0.85;
    if (wp) {
      const isBow = wp.type === "bow",
        balanceOut = !!(wState && wState.swingActive && wp.type === "sword");
      drawCharacterWithoutRightArm(ctx, renderDir, p.is_moving, p.walkFrame, -drawSize / 2, -drawSize + Math.round(8 * ws) + pose.offY, drawSize, drawSize, pEquipped, balanceOut, isBow);
    } else {
      drawLayeredCharacter(ctx, st, renderDir, p.is_moving, p.walkFrame, -drawSize / 2, -drawSize + Math.round(8 * ws) + pose.offY, drawSize, drawSize, pEquipped);
    }
    ctx.restore();

    if (wp) drawHeldWeapon(ctx, st, wp, footX, shadowY, drawSize, pose, aimAngle, aimLeft, wState, !!wState, pEquipped, p.is_moving);

    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    const textW = ctx.measureText(p.handle).width,
      ly = dy + 2;
    ctx.fillStyle = "rgba(10,15,28,0.78)";
    rr(ctx, footX - textW / 2 - 6, ly - 12, textW + 12, 16, 6);
    ctx.fill();
    ctx.fillStyle = isMe ? "#34d399" : "#f8fafc";
    ctx.fillText(p.handle, footX, ly);

    if (isMe) {
      const bw = 48,
        ratio = clamp(st.playerHP / Math.max(1, st.playerMaxHP), 0, 1);
      ctx.fillStyle = "rgba(9,13,24,0.85)";
      rr(ctx, footX - bw / 2 - 1, shadowY + 7, bw + 2, 6, 3);
      ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = ratio > 0.35 ? "#22c55e" : "#ef4444";
        rr(ctx, footX - bw / 2, shadowY + 8, Math.max(3, Math.round(bw * ratio)), 4, 2);
        ctx.fill();
      }
    }
  }

  // เสี้ยวคมดาบ: เรียวแหลมทั้งสองปลาย หนาสุดใกล้หัวคม (from = หาง, to = หัว)
  function bladePath(ctx, x, y, radius, from, to, width) {
    const N = 36,
      peak = Math.pow(0.72, 1.8) * Math.pow(0.28, 0.7);
    const edge = (i, inner) => {
      const u = i / N,
        ang = from + (to - from) * u,
        k = (Math.pow(u, 1.8) * Math.pow(1 - u, 0.7)) / peak,
        r = radius * (0.95 + 0.05 * Math.sin(u * Math.PI * 0.8)) - (inner ? width * k : 0);
      return [x + Math.cos(ang) * r, y + Math.sin(ang) * r];
    };
    ctx.beginPath();
    ctx.moveTo(...edge(0, false));
    for (let i = 1; i <= N; i++) ctx.lineTo(...edge(i, false));
    for (let i = N - 1; i > 0; i--) ctx.lineTo(...edge(i, true));
    ctx.closePath();
  }

  function drawSlashArcs(ctx, slashArcs) {
    if (!slashArcs || !slashArcs.length) return;
    const easeOut = (v) => 1 - Math.pow(1 - clamp(v, 0, 1), 3);
    slashArcs.forEach((s) => {
      const t = clamp(s.timer / s.duration, 0, 1),
        // ไม่ให้ภาพกว้างเกินมุมที่ฟันโดนจริง (ตรงกับเซิร์ฟเวอร์ ±1.4)
        start = s.angle + clamp(s.startAngle - s.angle, -1.4, 1.4),
        end = s.angle + clamp(s.endAngle - s.angle, -1.4, 1.4),
        sweep = end - start,
        head = start + sweep * easeOut(t / 0.6), // หัวคมพุ่งตามดาบ
        tail = start + sweep * 0.92 * Math.pow(clamp((t - 0.2) / 0.8, 0, 1), 1.5), // หางไล่เก็บ
        fade = 1 - Math.pow(t, 3),
        r = s.radius * (0.9 + 0.08 * t), // ขอบนอกสุดไม่เกินระยะฟันจริง
        w = s.thickness * (s.isFinisher ? 1.25 : 1.15) * (1 - t * 0.45);
      if (Math.abs(head - tail) < 0.05) return;
      const fill = (radius, from, to, width, style, alpha) => {
        ctx.globalAlpha = alpha * fade;
        ctx.fillStyle = style;
        bladePath(ctx, s.x, s.y, radius, from, to, width);
        ctx.fill();
      };
      ctx.save();

      // ตัวคลื่นดาบ: ขอบในโปร่ง -> ขอบคมเข้ม + เรืองแสง
      const g = ctx.createRadialGradient(s.x, s.y, Math.max(0, r - w), s.x, s.y, r);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.55, s.outerColor);
      g.addColorStop(1, s.innerColor);
      ctx.shadowColor = s.outerColor;
      ctx.shadowBlur = s.isFinisher ? 22 : 14;
      fill(r, tail, head, w, g, 0.9);

      // คมสีขาวบางๆ ที่ขอบนอก
      ctx.shadowBlur = 8;
      fill(r + 1, tail + sweep * 0.02, head, w * 0.24, "#ffffff", 1);
      ctx.shadowBlur = 0;

      // เส้นความเร็วเรียวเล็ก ด้านในและด้านนอกคม
      const span = head - tail;
      fill(r * 1.02, tail + span * 0.3, head - span * 0.04, 3.5, s.innerColor, 0.85);
      fill(r * 0.72, tail + span * 0.12, head - span * 0.12, 5, s.outerColor, 0.75);
      fill(r * 0.56, tail + span * 0.45, head - span * 0.2, 3, s.innerColor, 0.55);

      // ท่าไม้ตาย: มีคลื่นชั้นที่สองซ้อนด้านใน
      if (s.isFinisher) fill(r * 0.84, tail + span * 0.18, head, w * 0.3, s.outerColor, 0.7);
      ctx.restore();
    });
  }

  function drawProjectiles(ctx, projectiles) {
    projectiles.forEach((pr) => {
      ctx.save();
      ctx.translate(Math.round(pr.x), Math.round(pr.y));
      ctx.rotate(pr.angle);

      if (pr.isArrow) {
        ctx.fillStyle = "#110c1b";
        ctx.fillRect(-16, -3, 30, 6);
        ctx.fillStyle = pr.color || "#d97706";
        ctx.fillRect(-14, -1.5, 22, 3);
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-15, -3.5, 5, 2);
        ctx.fillRect(-15, 1.5, 5, 2);
        ctx.fillStyle = pr.coreColor || "#e2e8f0";
        ctx.fillRect(6, -4, 5, 8);
        ctx.fillRect(10, -2, 6, 4);
        ctx.restore();
        return;
      }

      let pxCv = null;
      if (window.PixelSkills && window.PixelSkills.hasProjectile(pr.skill.id)) {
        pxCv = window.PixelSkills.getProjectileCanvas(pr.skill.id);
      }

      const rad = pr.radius || 14;
      const size = rad * 3.1;

      if (pxCv) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(pxCv, -size / 2, -size / 2, size, size);
        ctx.restore();
        return;
      }

      const mainCol = pr.color || "#38bdf8",
        coreCol = pr.coreColor || "#fef08a";
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rad * 1.9);
      grad.addColorStop(0, coreCol);
      grad.addColorStop(0.45, mainCol);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.ellipse(-rad * 0.4, 0, rad * 1.4, rad * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.arc(rad * 0.25, 0, rad * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawLootOrbs(ctx, orbs) {
    if (!orbs || !orbs.length) return;
    const t = performance.now() * 0.008;
    orbs.forEach((o) => {
      const bob = Math.sin(t + o.x * 0.1) * 3;
      ctx.save();
      ctx.shadowColor = o.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(o.x, o.y + bob, o.kind === "cash" ? 7 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(o.x - 1.5, o.y + bob - 1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }
  function drawParticles(ctx, particles) {
    if (!particles || !particles.length) return;
    particles.forEach((pt) => {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      if (pt.shape === "needle") {
        const len = pt.size * 7 * (0.35 + a * 0.65),
          half = pt.size * 0.55 * a;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.atan2(pt.vy, pt.vx));
        ctx.moveTo(len * 0.6, 0);
        ctx.lineTo(0, half);
        ctx.lineTo(-len, 0);
        ctx.lineTo(0, -half);
        ctx.closePath();
      } else ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }
  // สไลม์ตาย: พองตัว -> แบนละลายลงพื้น + เมือกกระเด็น
  function drawMonsterDeath(ctx, v, t) {
    const cv = window.PixelMonsters.getCanvas(v.id);
    const color = window.GameData.monsters[v.id]?.palette.m || "#38bdf8";
    const swell = t < 0.25 ? t / 0.25 : 0;
    const melt = t < 0.25 ? 0 : (t - 0.25) / 0.75;
    const w = v.size * (1 + swell * 0.25 + melt * 0.7);
    const h = v.size * (t < 0.25 ? 1 + swell * 0.15 : Math.max(0.08, 1.15 * (1 - melt)));
    ctx.imageSmoothingEnabled = false;
    ctx.filter = t < 0.2 ? "brightness(2.5)" : "none";
    ctx.drawImage(cv, v.x - w / 2, v.y - h, w, h);
    ctx.filter = "none";
    ctx.fillStyle = color;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 10;
      const r = v.size * (0.2 + melt * (0.7 + (i % 3) * 0.2));
      const s = Math.max(2, Math.round((1 - melt) * 8));
      const dy = Math.sin(a) * r * 1.3 + melt * melt * v.size * 1.1;
      ctx.fillRect(Math.round(v.x + Math.cos(a) * r - s / 2), Math.round(v.y - v.size * 0.4 + dy), s, s);
    }
  }

  function drawVfxList(ctx, vfxList) {
    vfxList.forEach((v) => {
      const t = clamp(v.timer / v.duration, 0, 1),
        cx = Math.round(v.x),
        cy = Math.round(v.y);
      ctx.save();
      ctx.globalAlpha = 1 - Math.pow(t, 1.8);
      if (v.kind === "mobdeath") {
        drawMonsterDeath(ctx, v, t);
        ctx.restore();
        return;
      }
      if (v.kind === "heal" || v.kind === "area_heal") {
        const maxR = v.kind === "area_heal" ? 112 : 52;
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = v.kind === "area_heal" ? 4 : 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 20, 18 + t * maxR, (18 + t * maxR) * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = "bold 18px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#86efac";
        ctx.fillText("+", cx - 22, cy - t * 34);
        ctx.fillText("+", cx + 22, cy - 12 - t * 28);
      } else if (v.kind === "thunder_shock") {
        const base = ctx.getTransform();
        ctx.translate(cx, cy);
        ctx.rotate(v.angle || 0);
        ctx.shadowColor = "#facc15";
        ctx.shadowBlur = 18;
        [["#facc15", 14], ["#fffbeb", 5]].forEach(([col, w]) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = w * (1 - t * 0.7);
          ctx.beginPath();
          ctx.moveTo(20, 0);
          for (let d = 50; d < 560; d += 30) ctx.lineTo(d, d % 60 === 50 ? 4 : -4);
          ctx.lineTo(560, 0);
          ctx.stroke();
        });
        ctx.setTransform(base);
      } else if (v.kind === "croc_tail") {
        const r = 130 * Math.min(1, 0.5 + t);
        [["#7c3aed", 16], ["#fde68a", 5]].forEach(([col, w]) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = w * (1 - t) + 1;
          [0, Math.PI].forEach((o) => {
            ctx.beginPath();
            ctx.arc(cx, cy, r, t * 7 + o, t * 7 + o + 2.7);
            ctx.stroke();
          });
        });
      } else if (v.kind === "flying_knee") {
        const a = v.angle || 0, r = 170 * Math.min(1, 0.6 + t);
        const sweep = Math.min(1, t * 3);
        ctx.fillStyle = `rgba(125,211,252,${0.8 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a - Math.PI / 2, a - Math.PI / 2 + Math.PI * sweep);
        ctx.arc(cx - Math.cos(a) * 30, cy - Math.sin(a) * 30, r - 10, a - Math.PI / 2 + Math.PI * sweep, a - Math.PI / 2, true);
        ctx.fill();
      } else if (v.kind === "fire_strike") {
        ctx.fillStyle = "rgba(251,146,60,0.45)";
        ctx.beginPath();
        ctx.arc(cx, cy, 16 + t * 68, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + t * 76, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === "water_ball") {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 14 + t * 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#bae6fd";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 8 + t * 38, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === "death" || v.kind === "spawn") {
        ctx.strokeStyle = v.kind === "spawn" ? "#7dd3fc" : "#fde047";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 10, 12 + t * 44, (12 + t * 44) * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === "level_up") {
        const g = ctx.createLinearGradient(cx - 40, cy, cx + 40, cy);
        g.addColorStop(0, "rgba(250,204,21,0)");
        g.addColorStop(0.5, "rgba(254,240,138,0.7)");
        g.addColorStop(1, "rgba(250,204,21,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - 44 * (1 - t * 0.4), cy - 320, 88 * (1 - t * 0.4), 360);
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 28, 22 + t * 110, (22 + t * 110) * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === "mob_hit") {
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 18 + t * 42, (18 + t * 42) * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    });
  }
  function drawAimReticle(ctx, world) {
    if (!world.aimPoint || !world.aimActive || world.activeModal) return;
    const eqId = world.equipped?.weapon || "",
      wp = eqId ? (world.weaponCatalog || []).find((w) => w.id === eqId) : null;
    window.Crosshair.draw(ctx, world.aimPoint.x, world.aimPoint.y, wp?.type);
  }
  // ---------- เส้นไกด์เล็งบนมือถือ (ระยะ/รูปทรงต้องตรงกับ doAttack ใน Server/game.go) ----------
  function drawAimGuide(ctx, world, skill) {
    const me = world.players.get(world.myKey);
    if (!me || !world.aimPoint || world.activeModal) return;
    const x = me.x + world.drawSize / 2,
      y = me.y + world.drawSize * 0.56,
      a = Math.atan2(world.aimPoint.y - y, world.aimPoint.x - x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // เติมพื้นจางๆ แล้วตีเส้นขอบ
    const area = (color, path) => {
      ctx.beginPath();
      path();
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.18;
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    // ลำกระสุน: แถบกว้างเท่ากระสุน มีหัวลูกศรที่ปลาย
    const lane = (color, angle, len, half) => {
      ctx.save();
      ctx.rotate(angle);
      area(color, () => {
        ctx.moveTo(24, -half);
        ctx.lineTo(len - half, -half);
        ctx.lineTo(len, 0);
        ctx.lineTo(len - half, half);
        ctx.lineTo(24, half);
      });
      ctx.restore();
    };

    if (skill === "fire_strike") {
      [-0.2, 0, 0.2].forEach((off) => lane("#fb923c", off, 700, off ? 13 : 18));
    } else if (skill === "water_ball") {
      lane("#38bdf8", 0, 810, 20);
    } else if (skill === "thunder_shock") {
      area("#facc15", () => ctx.rect(0, -22, 560, 44));
    } else if (skill === "croc_tail") {
      area("#fb7185", () => ctx.arc(0, 0, 130, 0, Math.PI * 2));
    } else if (skill === "flying_knee") {
      area("#fb7185", () => ctx.arc(0, 0, 170, -Math.PI / 2, Math.PI / 2));
    } else if (skill === "area_heal") {
      area("#4ade80", () => ctx.arc(0, 0, 220, 0, Math.PI * 2));
    } else if (skill === "heal") {
      area("#4ade80", () => ctx.arc(0, 0, 40, 0, Math.PI * 2));
    } else {
      lane("#c084fc", 0, 725, 16);
    }
    ctx.restore();
  }
  // บอลลูนแชทเหนือหัว
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter("th") : null;
  function drawChatBubble(ctx, p, drawSize) {
    if (!p.chat || performance.now() > p.chat.until) return;
    const size = window.IS_MOBILE_UI ? 20 : 14,
      lineH = Math.round(size * 1.45);
    ctx.save();
    ctx.font = `600 ${size}px Prompt, Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    // ตัดบรรทัดทีละตัวอักษร (ภาษาไทยไม่มีเว้นวรรค แต่สระ/วรรณยุกต์ต้องไม่หลุดจากพยัญชนะ)
    const chars = segmenter ? Array.from(segmenter.segment(p.chat.text), (s) => s.segment) : p.chat.text.match(/\P{M}\p{M}*/gu) || [];
    const chunks = segmenter ? Array.from(new Intl.Segmenter("th", { granularity: "word" }).segment(p.chat.text), (s) => s.segment) : chars;
    const lines = [""];
    const add = (part) => {
      const n = lines.length - 1;
      if (lines[n] && ctx.measureText(lines[n] + part).width > 220) lines.push(part);
      else lines[n] += part;
    };
    chunks.forEach((c) => {
      if (ctx.measureText(c).width <= 220) add(c);
      else (segmenter ? Array.from(segmenter.segment(c), (s) => s.segment) : [c]).forEach(add);
    });
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18,
      h = lines.length * lineH + 8,
      cx = Math.round(p.x + drawSize / 2),
      bottom = Math.round(p.y - 18);
    ctx.fillStyle = "rgba(248,250,252,0.95)";
    rr(ctx, cx - w / 2, bottom - h, w, h, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 6, bottom);
    ctx.lineTo(cx, bottom + 7);
    ctx.lineTo(cx + 6, bottom);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, cx, bottom - h + 4 + lineH * (i + 0.5)));
    ctx.restore();
  }
  function drawFloatingTexts(ctx, floatingTexts) {
    floatingTexts.forEach((ft) => {
      const ratio = clamp(ft.life / ft.maxLife, 0, 1),
        pop = ratio > 0.82 ? 1 + (ratio - 0.82) * 2.2 : 1;
      ctx.save();
      ctx.globalAlpha = ratio < 0.3 ? ratio / 0.3 : 1;
      ctx.font = `bold ${Math.round(18 * (ft.scale || 1) * pop)}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.strokeStyle = "#0a0f1c";
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.restore();
    });
  }

  function drawNpc(ctx, npc, st, nearMe) {
    const drawSize = st.drawSize,
      ws = drawSize / 120;
    const dx = Math.round(npc.x - drawSize / 2),
      dy = Math.round(npc.footY - drawSize + Math.round(8 * ws));
    const footX = Math.round(npc.x),
      shadowY = Math.round(npc.footY);

    const me = st.players?.get(st.myKey);
    const meCx = me ? me.x + drawSize / 2 : npc.x;
    const npcDir = meCx < npc.x ? "west" : "east";

    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(footX, shadowY, 20 * ws, 6.5 * ws, 0, 0, Math.PI * 2);
    ctx.fill();
    if (nearMe) {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(footX, shadowY, 28 * ws, 10 * ws, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawLayeredCharacter(ctx, st, npcDir, false, 0, dx, dy, drawSize, drawSize, npc);

    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    const label = `[NPC] ${npc.name}`,
      tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(10,15,28,0.82)";
    rr(ctx, footX - tw / 2 - 7, dy - 12, tw + 14, 17, 6);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.fillText(label, footX, dy);

    if (nearMe) {
      const bob = Math.sin(performance.now() * 0.006) * 3;
      const pt = `[E] คุย • ${npc.badge}`,
        pw = ctx.measureText(pt).width + 16;
      ctx.fillStyle = "rgba(6,78,59,0.95)";
      rr(ctx, footX - pw / 2, dy - 36 + bob, pw, 20, 10);
      ctx.fill();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(pt, footX, dy - 22 + bob);
    }
  }

  function drawWorld(ctx, canvas, world) {
    const now = performance.now();
    const rdt = Math.min(0.05, Math.max(0.001, (now - lastRenderTime) / 1000));
    lastRenderTime = now;

    const cam = world.camera || { x: 0, y: 0, w: canvas.logicalWidth || 1440, h: canvas.logicalHeight || 720 };
    const sx = world.screenShake ? world.screenShake.x : 0;
    const sy = world.screenShake ? world.screenShake.y : 0;

    ctx.save();
    ctx.translate(Math.round(-cam.x + sx), Math.round(-cam.y + sy));
    ctx.imageSmoothingEnabled = false;

    drawMapBackground(ctx, world.mapData);
    if (window.PixelMap && window.PixelMap.drawAnimatedOverlay) {
      window.PixelMap.drawAnimatedOverlay(ctx, world.mapData, cam);
    }
    drawAmbientMotes(ctx, world.mapData, !world.mapData.safe, cam);
    (world.monsters || []).forEach((m) => drawMonsterTelegraph(ctx, m));
    drawAfterimages(ctx, world.afterimages, world);
    drawLootOrbs(ctx, world.lootOrbs);

    const ws = world.drawSize / 120;
    const playerFootOff = world.drawSize - Math.round(8 * ws);
    const me = world.players.get(world.myKey);
    const meCx = me ? me.x + world.drawSize / 2 : -9999;
    const meFootY = me ? me.y + playerFootOff : -9999;

    const drawables = [];
    world.players.forEach((p) => drawables.push({ kind: "player", footY: p.y + playerFootOff, data: p }));
    world.players.forEach((p) => {
      const mine = p.handle.toLowerCase() === world.myKey;
      const id = (mine ? world.equipped : p.equipped)?.pet;
      if (!id) return;
      const pet = window.Pets.update(p.handle, p.x + world.drawSize / 2, p.y + playerFootOff);
      drawables.push({ kind: "pet", footY: pet.y, data: { pet, id } });
    });
    (world.monsters || []).forEach((m) => drawables.push({ kind: "monster", footY: m.y + m.size - 6, data: m }));

    const trees = window.PixelMap && window.PixelMap.getTrees ? window.PixelMap.getTrees() : [];
    const vx0 = cam.x - 180,
      vx1 = cam.x + cam.w + 180,
      vy0 = cam.y - 180,
      vy1 = cam.y + cam.h + 200;
    trees.forEach((tr) => {
      if (tr.x < vx0 || tr.x > vx1 || tr.footY < vy0 || tr.footY > vy1) return;

      const nearTree = me && Math.abs(meCx - tr.x) < tr.halfW + 14 && meFootY >= tr.drawY - 4 && meFootY < tr.footY;
      const targetAlpha = nearTree ? 0.36 : 1.0;
      tr.alpha += (targetAlpha - tr.alpha) * Math.min(1, rdt * 11);
      drawables.push({ kind: "tree", footY: tr.footY, data: tr });
    });

    const props = window.PixelMap && window.PixelMap.getProps ? window.PixelMap.getProps() : [];
    props.forEach((pr) => {
      if (pr.drawX > vx1 || pr.drawX + pr.w < vx0 || pr.drawY > vy1 || pr.drawY + pr.h < vy0) return;
      const behind = pr.fade && me && meFootY < pr.footY && meFootY > pr.drawY + 12 && meCx > pr.drawX + 12 && meCx < pr.drawX + pr.w - 12;
      pr.alpha += ((behind ? 0.55 : 1.0) - pr.alpha) * Math.min(1, rdt * 11);
      drawables.push({ kind: "prop", footY: pr.footY, data: pr });
    });

    const npcs = window.PixelMap && window.PixelMap.getNpcs ? window.PixelMap.getNpcs() : [];
    npcs.forEach((npc) => drawables.push({ kind: "npc", footY: npc.footY, data: npc }));

    (world.mapData?.warps || []).forEach((w) => drawables.push({ kind: "portal", footY: w.y - 10, data: w }));

    drawables.sort((a, b) => a.footY - b.footY);
    drawables.forEach((it) => {
      if (it.kind === "portal") window.PortalFX.drawGate(ctx, it.data);
      else if (it.kind === "monster") drawMonster(ctx, it.data);
      else if (it.kind === "player") drawPlayer(ctx, it.data, world);
      else if (it.kind === "pet") window.Pets.draw(ctx, it.data.pet, it.data.id);
      else if (it.kind === "npc") drawNpc(ctx, it.data, world, me && Math.hypot(meCx - it.data.x, meFootY - it.data.footY) <= 135);
      else {
        const tr = it.data;
        ctx.save();
        if (tr.alpha < 0.99) ctx.globalAlpha = tr.alpha;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tr.canvas, Math.round(tr.drawX), Math.round(tr.drawY), Math.round(tr.w), Math.round(tr.h));
        ctx.restore();
        if (tr.fx) tr.fx(ctx);
        if (tr.lights && tr.lights.length) window.PixelMap.drawLights(ctx, tr.lights);
      }
    });
    if (window.PixelMap && window.PixelMap.drawAnimatedOverlay) {
      window.PixelMap.drawAnimatedOverlay(ctx, world.mapData, cam, "top");
    }

    drawSlashArcs(ctx, world.slashArcs);
    drawProjectiles(ctx, world.projectiles || []);
    drawVfxList(ctx, world.vfxList || []);
    drawParticles(ctx, world.particles);
    drawFloatingTexts(ctx, world.floatingTexts || []);
    world.players.forEach((p) => drawChatBubble(ctx, p, world.drawSize));
    // มือถือใช้เส้นไกด์ (แสดงเฉพาะตอนกดปุ่มค้าง) ส่วนคอมใช้เป้าเมาส์เหมือนเดิม
    if (window.getMobileAim) {
      const skill = window.getMobileAim();
      if (skill && (!world.mapData?.safe || skill.includes("heal"))) drawAimGuide(ctx, world, skill);
    } else drawAimReticle(ctx, world);
    ctx.restore();
  }

  return {
    rr,
    drawLayeredCharacter,
    drawEyeThumb,
    drawWorld,
    prepareMap,
    clearMapCache,
    getWeaponTip,
    swingEase,
    getMapCanvas: () => (mapCache ? mapCache.canvas : null),
  };
})();