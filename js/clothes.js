// sprite_clothes.js — Outfits (3/4-Right + Seamless Alternating Walk Cycle + Dynamic Arms)
window.SpriteClothes = (function () {
  const OUTFIT_SKINS = window.GameData.outfits;

  // เดิน 4 เฟรมสลับซ้าย-ขวาตามคลิปตัวอย่าง: ยกซ้าย -> คู่(เด้ง) -> ยกขวา -> ก้าวแยก(เด้ง)
  const WALK_STEPS = window.GameData.walk;

  let weaponArmState = null;
  function setWeaponArm(state) { weaponArmState = state || null; }
  function getArmPalette(clothesId, skinColor) {
    const tone = window.SpriteBase.makeSkinPal(skinColor).e;
    if (!clothesId) return { sleeve: tone, cuff: tone, hand: tone, outline: "#110c1b" };
    const sk = OUTFIT_SKINS[clothesId] || OUTFIT_SKINS.outfit_seifuku;
    return { shade: sk.shirtSh || sk.shade, metal: !!sk.metal, sleeve: sk.shirt, cuff: sk.cuff, hand: sk.hand || tone, outline: "#110c1b" };
  }

  function getWalkStep(frame, dir) {
    const step = WALK_STEPS[frame % WALK_STEPS.length];
    return dir === "north" || dir === "south" ? { ...step, leftX: 23, rightX: 33 } : step;
  }

  // ชุดเป็นภาพพิกเซลใน data/outfits.json — keep(x, y) เลือกว่าจะวาดช่องไหน
  function drawOutfit(ctx, o, sp, keep, dy = 0) {
    const { px, OUTLINE } = window.SpriteBase;
    const skin = { e: sp.e, j: sp.j, p: sp.p, b: OUTLINE };
    for (const [yStr, enc] of Object.entries(o.rows)) {
      const y = Number(yStr), i = enc.indexOf(":"), x0 = Number(enc.slice(0, i));
      for (let k = i + 1; k < enc.length; k++) {
        const ch = enc[k], x = x0 + k - i - 1;
        if (ch !== "." && keep(x, y)) px(ctx, x, y + dy, skin[ch] || o.colors[ch]);
      }
    }
  }

  // ระยะยกทั้งตัวขึ้น ให้รองเท้าของชุดยืนบนพื้นระดับเดียวกับตัวเปล่า
  const getLift = (clothesId) => OUTFIT_SKINS[clothesId]?.lift || 0;

  function drawLegs(ctx, clothesId, sp, step, isMoving) {
    const o = OUTFIT_SKINS[clothesId];
    if (o) {
      const leg = (inLeg, lift, dx) => {
        const up = isMoving ? -(lift || 0) : 0;
        ctx.save();
        ctx.translate(isMoving ? dx || 0 : 0, 0);
        if (isMoving) for (let d = 1; d <= 2; d++) drawOutfit(ctx, o, sp, (x, y) => y === o.legY && inLeg(x), up - d);
        drawOutfit(ctx, o, sp, (x, y) => y >= o.legY && inLeg(x), up);
        ctx.restore();
      };
      leg((x) => x < 32, step.leftLift, step.leftStep);
      leg((x) => x >= 32, step.rightLift, step.rightStep);
      return;
    }
    const { OUTLINE, shiftRgb, block } = window.SpriteBase;
    // ตัวเปล่าตอนยืน: ใช้ขาจากเบส
    if (!isMoving) return window.SpriteBase.drawBody(ctx, sp, 54, 63);
    const legStyle = { sock: sp.e, dot: null, shoe: sp.j };

    const drawFoot = (xStart, lifted, isBackShade) => {
      const sock = isBackShade ? shiftRgb(legStyle.sock, -24, -24, -20) : legStyle.sock;
      const dot = legStyle.dot ? (isBackShade ? shiftRgb(legStyle.dot, -30, -20, -20) : legStyle.dot) : null;
      const shoe = isBackShade ? shiftRgb(legStyle.shoe, -12, -12, -12) : legStyle.shoe;
      const topY = isMoving ? 54 : 58;
      const bottomY = 62 - lifted;
      const shoeY = bottomY - 1;
      const sockH = shoeY - (topY + 1);

      block(ctx, xStart, topY, 10, bottomY - topY + 2, OUTLINE);
      if (sockH > 0) {
        block(ctx, xStart + 2, topY + 1, 6, sockH, sock);
        // แถบไฮไลต์หน้าเท้า/ข้อเท้าแบบเกมตัวอย่าง (เฉพาะขาเหยียบพื้นตอนเดิน)
        if (isMoving && !lifted) block(ctx, xStart + 2, 57, 6, 1, "#f8fafc");
        if (dot) block(ctx, xStart + 6, 58, 2, Math.min(2, Math.max(1, shoeY - 58)), dot);
      }
      block(ctx, xStart + 2, shoeY, 6, 2, shoe);
      if (clothesId === "outfit_penguin") block(ctx, xStart + 2, shoeY, 6, 1, isBackShade ? "#d4b44e" : "#ffe066");
    };

    if (!isMoving) {
      drawFoot(23, 0, false);
      drawFoot(33, 0, false);
      return;
    }

    const lx = step.leftX ?? 23, rx = step.rightX ?? 33;
    const ll = step.leftLift || 0, rl = step.rightLift || 0;
    // วาดขาที่ยกก่อน (อยู่ด้านหลัง) แล้วค่อยวาดขาที่เหยียบพื้น (อยู่ด้านหน้า)
    if (ll && !rl) { drawFoot(lx, ll, true); drawFoot(rx, 0, false); }
    else if (rl && !ll) { drawFoot(rx, rl, true); drawFoot(lx, 0, false); }
    else { drawFoot(lx, 0, false); drawFoot(rx, 0, false); }
  }

  function drawTorso(ctx, clothesId, sp) {
    const { OUTLINE, block, drawBody } = window.SpriteBase;
    const o = OUTFIT_SKINS[clothesId];
    const hideBoth = !!weaponArmState?.hideBothArms;
    const hideRight = hideBoth || !!weaponArmState?.hideRightArm;
    const top = o ? 38 : 42, bottom = o ? o.legY + 1 : 53;
    // ตัดแขนออกตอนถืออาวุธ (แขนจะถูกวาดแยกตามทิศอาวุธ)
    const keep = (x, y) => y < 42 || y > 55 || (x >= 24 && x < 42);
    if (o) drawOutfit(ctx, o, sp, (x, y) => y <= bottom && keep(x, y));
    else drawBody(ctx, sp, top, bottom, keep);
    if (hideBoth) block(ctx, 40, 48, 2, 6, OUTLINE);
    if (hideRight) block(ctx, 24, 48, 2, 6, OUTLINE);
  }

  // แขน: ท่อนบนอยู่กับที่ ท่อนล่าง+มือแกว่ง (swing 1 = แขนซ้ายมาหน้า, -1 = แขนขวามาหน้า)
  function drawArms(ctx, clothesId, sp, swing = 0) {
    const { drawBody, block, OUTLINE } = window.SpriteBase;
    const o = OUTFIT_SKINS[clothesId];
    const draw = (keep) => (o ? drawOutfit(ctx, o, sp, keep) : drawBody(ctx, sp, 42, 55, keep));
    const arm = (inArm, fwd, inward, gapX, hidden) => {
      draw((x, y) => inArm(x) && y >= 42 && y < 48); // ไหล่จากภาพชุดจริง (คงไว้ตอนถืออาวุธด้วย)
      if (hidden) return;
      if (fwd < 0) block(ctx, gapX, 48, 2, 6, OUTLINE);
      ctx.save();
      ctx.translate(fwd * inward * 2, fwd > 0 ? -2 : 0);
      draw((x, y) => inArm(x) && y >= 48 && y <= 55);
      ctx.restore();
    };
    const hideBoth = !!weaponArmState?.hideBothArms;
    arm((x) => x < 24, swing, 1, 22, hideBoth || !!weaponArmState?.hideRightArm);
    arm((x) => x >= 42, -swing, -1, 42, hideBoth);
  }
  function drawBack() {}

  return { IDS: Object.keys(OUTFIT_SKINS), WALK_STEPS, getWalkStep, setWeaponArm, getArmPalette, getLift, drawBack, drawLegs, drawTorso, drawArms };
})();
