// sprite_clothes.js — Outfits (3/4-Right + Seamless Alternating Walk Cycle + Dynamic Arms)
window.SpriteClothes = (function () {
  const OUTFIT_SKINS = window.GameData.outfits;

  // เดิน 4 เฟรมสลับซ้าย-ขวาตามคลิปตัวอย่าง: ยกซ้าย -> คู่(เด้ง) -> ยกขวา -> ก้าวแยก(เด้ง)
  const WALK_STEPS = window.GameData.walk;

  let weaponArmState = null;
  function setWeaponArm(state) { weaponArmState = state || null; }
  function getArmPalette(clothesId, skinColor) {
    const tone = skinColor || "#fde4d4";
    if (!clothesId) return { sleeve: tone, cuff: tone, hand: tone, outline: "#110c1b" };
    const sk = OUTFIT_SKINS[clothesId] || OUTFIT_SKINS.outfit_seifuku;
    return { sleeve: sk.shirt, cuff: sk.cuff, hand: clothesId === "outfit_penguin" ? sk.cuff : tone, outline: "#110c1b" };
  }

  function fillOutfitCell(ctx, x, y, w, h, color, allowNeckSkin = false) {
    const { SCAN_GRID, px } = window.SpriteBase;
    for (let yy = y; yy < y + h; yy++) {
      const row = SCAN_GRID[yy]; if (!row) continue;
      for (let xx = x; xx < x + w; xx++) {
        const ch = row[xx];
        if (!ch || ch === "b" || ch === "s") continue;
        if (!allowNeckSkin && (ch === "e" || ch === "j")) continue;
        px(ctx, xx, yy, color);
      }
    }
  }

  function mapScanClothesColor(ch, x, y, skin, sp) {
    const { OUTLINE, BASE_PALETTE } = window.SpriteBase;
    if (ch === "b" || ch === "s") return OUTLINE;
    if (ch === "e" || ch === "j") return sp[ch];
    if (ch === "c") return skin.shirt;
    if (ch === "i") return skin.shirtSh;
    if (ch === "g") return y >= 52 ? skin.skirtB : (y >= 49 ? skin.cuff : skin.collar);
    if (ch === "k") return skin.skirtA;
    if (ch === "u") return skin.bow;
    if (ch === "r") return skin.bowSh;
    if (ch === "l") return skin.sock;
    if (ch === "x") return skin.dot;
    if (ch === "n") return skin.shoe;
    return BASE_PALETTE[ch];
  }

  function mapScanBareColor(ch, x, y, sp) {
    const { OUTLINE } = window.SpriteBase;
    if (ch === "b" || ch === "s") return OUTLINE;
    if (y >= 44 && y <= 49 && x >= 26 && x <= 39) return "#e2e8f0";
    if (y >= 52 && y <= 55 && x >= 26 && x <= 39) return "#cbd5e1";
    if (ch === "j" || ch === "n" || ch === "i") return sp.j;
    return sp.e;
  }

  function applyOutfitDetails(ctx, clothesId) {
    const { OUTLINE } = window.SpriteBase;
    if (clothesId === "outfit_gakuran") {
      fillOutfitCell(ctx, 26, 42, 10, 10, "#2a3d63", true); fillOutfitCell(ctx, 28, 44, 3, 8, "#364d7a");
      fillOutfitCell(ctx, 36, 42, 4, 10, "#1a253d", true); fillOutfitCell(ctx, 26, 42, 14, 2, "#1c2945", true);
      fillOutfitCell(ctx, 34, 42, 2, 2, "#f8fafc", true); fillOutfitCell(ctx, 36, 44, 1, 8, "#141d31");
      fillOutfitCell(ctx, 34, 44, 2, 2, "#fde047", true); fillOutfitCell(ctx, 34, 45, 2, 1, "#eab308", true);
      fillOutfitCell(ctx, 34, 47, 2, 2, "#fde047"); fillOutfitCell(ctx, 34, 48, 2, 1, "#eab308");
      fillOutfitCell(ctx, 34, 50, 2, 2, "#fde047"); fillOutfitCell(ctx, 34, 51, 2, 1, "#eab308");
      fillOutfitCell(ctx, 26, 52, 10, 4, "#243454"); fillOutfitCell(ctx, 28, 52, 4, 4, "#314670");
      fillOutfitCell(ctx, 36, 52, 4, 4, "#18233b");
      fillOutfitCell(ctx, 34, 52, 2, 2, "#111829"); fillOutfitCell(ctx, 34, 54, 2, 2, OUTLINE);
    } else if (clothesId === "outfit_penguin") {
      fillOutfitCell(ctx, 26, 42, 10, 14, "#333645", true); fillOutfitCell(ctx, 27, 44, 2, 10, "#434759");
      fillOutfitCell(ctx, 36, 42, 4, 14, "#20222d", true);
      fillOutfitCell(ctx, 31, 44, 6, 2, "#e2e8f0", true); fillOutfitCell(ctx, 30, 46, 8, 2, "#f8fafc", true);
      fillOutfitCell(ctx, 34, 45, 2, 2, "#fbbf24", true);
      fillOutfitCell(ctx, 30, 48, 9, 8, "#f8fafc"); fillOutfitCell(ctx, 37, 48, 2, 8, "#cbd5e1");
    } else if (clothesId === "outfit_cozy") {
      fillOutfitCell(ctx, 26, 42, 10, 10, "#7cc4fa", true); fillOutfitCell(ctx, 27, 44, 3, 6, "#9bd3ff");
      fillOutfitCell(ctx, 36, 42, 4, 10, "#4a93cc", true);
      fillOutfitCell(ctx, 28, 42, 10, 2, "#f8fafc", true);
      fillOutfitCell(ctx, 30, 44, 2, 5, "#ffffff", true); fillOutfitCell(ctx, 37, 44, 1, 4, "#cbd5e1", true);
      fillOutfitCell(ctx, 29, 50, 9, 2, "#5aa9e6"); fillOutfitCell(ctx, 29, 50, 7, 1, "#93c5fd"); fillOutfitCell(ctx, 37, 50, 2, 2, "#3b82b8");
    } else if (clothesId === "outfit_star_maid") {
      fillOutfitCell(ctx, 26, 48, 10, 8, "#2b2742"); fillOutfitCell(ctx, 36, 48, 4, 8, "#1c192b");
      fillOutfitCell(ctx, 30, 48, 8, 8, "#ffffff"); fillOutfitCell(ctx, 37, 48, 2, 8, "#cbd5e1");
      fillOutfitCell(ctx, 32, 49, 2, 2, "#fb7185"); fillOutfitCell(ctx, 36, 49, 2, 2, "#fb7185"); fillOutfitCell(ctx, 34, 50, 2, 2, "#e11d48");
      fillOutfitCell(ctx, 26, 55, 2, 1, "#ffffff"); fillOutfitCell(ctx, 30, 55, 2, 1, "#ffffff");
      fillOutfitCell(ctx, 35, 55, 2, 1, "#e2e8f0"); fillOutfitCell(ctx, 38, 55, 1, 1, "#cbd5e1");
    } else if (clothesId === "outfit_mage") {
      fillOutfitCell(ctx, 26, 44, 10, 6, "#fdf6e7", true); fillOutfitCell(ctx, 36, 44, 4, 6, "#d4c4a8", true);
      fillOutfitCell(ctx, 34, 45, 2, 2, "#fde047", true); fillOutfitCell(ctx, 34, 46, 2, 1, "#ca8a04", true);
      fillOutfitCell(ctx, 26, 50, 10, 2, "#784421"); fillOutfitCell(ctx, 36, 50, 4, 2, "#4a2812");
      fillOutfitCell(ctx, 34, 50, 2, 2, "#facc15"); fillOutfitCell(ctx, 34, 51, 2, 1, "#ca8a04");
      fillOutfitCell(ctx, 26, 52, 8, 4, "#1e5669"); fillOutfitCell(ctx, 34, 52, 2, 4, "#0e2b36"); fillOutfitCell(ctx, 36, 52, 4, 4, "#143d4d");
    } else if (clothesId === "outfit_sakura") {
      const f = (x, y, w, h, c, n) => fillOutfitCell(ctx, x, y, w, h, c, n);
      for (let i = 0; i < 6; i++) { f(29 + i, 42 + i, 2, 1, "#ec4899", true); f(39 - i, 42 + i, 1, 1, "#f472b6", true); }
      f(26, 48, 14, 4, "#9d174d"); f(26, 49, 14, 1, "#fbbf24"); f(33, 48, 4, 4, "#fde68a"); f(34, 49, 2, 2, "#be123c");
      [[28,44],[37,45],[29,53],[36,54]].forEach(([x, y]) => { f(x, y, 2, 2, "#f9a8d4"); f(x, y, 1, 1, "#ffffff"); });
    } else if (clothesId === "outfit_matcha") {
      const f = (x, y, w, h, c, n) => fillOutfitCell(ctx, x, y, w, h, c, n);
      f(29, 42, 2, 6, "#15803d", true); f(37, 42, 2, 6, "#14532d", true);
      f(29, 47, 10, 9, "#4ade80"); f(37, 47, 2, 9, "#22a558"); f(29, 47, 10, 1, "#fefce8");
      f(31, 51, 6, 3, "#166534"); f(33, 48, 3, 2, "#166534"); f(35, 47, 1, 1, "#166534");
      f(29, 47, 1, 1, "#fbbf24"); f(38, 47, 1, 1, "#fbbf24");
    } else if (clothesId === "outfit_marine") {
      const f = (x, y, w, h, c, n) => fillOutfitCell(ctx, x, y, w, h, c, n);
      for (let i = 0; i < 6; i++) { f(27 + i, 42 + i, 4, 1, "#0369a1", true); f(39 - i, 42 + i, 2, 1, "#075985", true); f(30 + i, 42 + i, 1, 1, "#ffffff", true); }
      f(34, 48, 2, 4, "#ef4444"); f(33, 48, 4, 1, "#b91c1c");
      f(26, 52, 14, 4, "#0c4a6e"); [28, 31, 34, 37].forEach(x => f(x, 52, 1, 4, "#38bdf8")); f(26, 54, 14, 1, "#ffffff");
    } else if (clothesId === "outfit_royal") {
      const f = (x, y, w, h, c, n) => fillOutfitCell(ctx, x, y, w, h, c, n);
      f(26, 42, 4, 3, "#facc15", true); f(37, 42, 3, 3, "#d97706", true); f(26, 45, 4, 1, "#b45309", true);
      for (let i = 0; i < 9; i++) f(29 + i, 43 + i, 3, 1, "#b91c1c", true);
      [44, 47, 50].forEach(y => { f(35, y, 1, 1, "#fde047", true); f(38, y, 1, 1, "#fde047"); });
      f(26, 51, 14, 2, "#facc15"); f(33, 50, 3, 4, "#fde68a"); f(34, 51, 1, 2, "#2563eb");
      f(33, 53, 3, 3, "#f8fafc"); f(26, 55, 14, 1, "#facc15");
    } else if (clothesId === "outfit_frost") {
      const f = (x, y, w, h, c, n) => fillOutfitCell(ctx, x, y, w, h, c, n);
      f(26, 45, 14, 11, "#1e3a8a"); f(36, 45, 4, 11, "#172554");
      f(26, 42, 14, 3, "#f8fafc", true); [27, 31, 35, 38].forEach(x => f(x, 45, 1, 1, "#e0f2fe"));
      f(33, 46, 2, 1, "#7dd3fc"); f(32, 47, 4, 2, "#38bdf8"); f(33, 49, 2, 1, "#7dd3fc"); f(33, 47, 1, 1, "#ffffff");
      f(26, 50, 14, 1, "#c084fc");
      [26, 29, 32, 35, 38].forEach(x => { f(x, 54, 2, 2, "#bae6fd"); f(x, 53, 1, 1, "#e0f2fe"); });
    }
  }

  function getWalkStep(frame, dir) {
    const step = WALK_STEPS[frame % WALK_STEPS.length];
    return dir === "north" || dir === "south" ? { ...step, leftX: 23, rightX: 33 } : step;
  }

  function drawBack(ctx, clothesId) {
    const { block } = window.SpriteBase;
    const cape = { outfit_mage: ["#350d18", "#6e1930", "#9f2a47"], outfit_royal: ["#2a0a0a", "#7f1d1d", "#b91c1c"], outfit_frost: ["#0b1b3f", "#38bdf8", "#7dd3fc"] }[clothesId];
    if (cape) {
      for (let y = 44; y <= 55; y++) {
        const pad = Math.floor((y - 44) / 3);
        block(ctx, 18 - pad, y, 28 + pad * 2, 1, cape[0]);
        block(ctx, 20 - pad, y, 24 + pad * 2, 1, y > 51 ? cape[1] : cape[2]);
      }
      block(ctx, 16, 56, 32, 2, cape[0]);
    }
  }

  function drawLegs(ctx, clothesId, sp, step, isMoving) {
    const { OUTLINE, shiftRgb, block } = window.SpriteBase;
    const isBare = !clothesId;
    const skin = isBare ? null : (OUTFIT_SKINS[clothesId] || OUTFIT_SKINS.outfit_seifuku);
    const legStyle = isBare ? { sock: sp.e, dot: null, shoe: sp.j } : { sock: skin.sock, dot: skin.dot, shoe: skin.shoe };

    // โคนขายื่นขึ้นไปถึง y=54 เสมอ -> ต่อให้ตัวเด้งขึ้น hop=-2 ก็ไม่เกิดช่องว่างขาขาด!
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
    const { OUTLINE, SCAN_GRID, px, block } = window.SpriteBase;
    const isBare = !clothesId;
    const skin = isBare ? null : (OUTFIT_SKINS[clothesId] || OUTFIT_SKINS.outfit_seifuku);
    const hideRight = !!(weaponArmState && weaponArmState.hideRightArm);
    const hideBoth = !!(weaponArmState && weaponArmState.hideBothArms);

    if (hideRight || hideBoth) {
      for (let y = 42; y <= 55; y++) {
        const row = SCAN_GRID[y];
        const leftHas = row[26] && row[26] !== "b" && row[26] !== "s";
        const rightHas = row[39] && row[39] !== "b" && row[39] !== "s";
        if (leftHas) block(ctx, 24, y, 2, 1, OUTLINE);
        if (hideBoth && rightHas) block(ctx, 40, y, 2, 1, OUTLINE);
      }
    }
    for (let y = 42; y <= 57; y++) {
      for (let x = 24; x <= 41; x++) {
        const ch = SCAN_GRID[y][x]; if (!ch) continue;
        px(ctx, x, y, isBare ? mapScanBareColor(ch, x, y, sp) : mapScanClothesColor(ch, x, y, skin, sp));
      }
    }
    if (!isBare) applyOutfitDetails(ctx, clothesId);
  }

  // แขนใช้ทรงมนชุดเดียวกับท่ายืนทุกเฟรม; swing: -1 = กางออก, 1 = หุบเข้า (ขยับเฉพาะครึ่งล่าง)
  function drawArms(ctx, clothesId, sp, swing = 0) {
    const { SIZE, OUTLINE, SCAN_GRID, px, block } = window.SpriteBase;
    if (weaponArmState && weaponArmState.hideBothArms) return;

    const isBare = !clothesId;
    const skin = isBare ? null : (OUTFIT_SKINS[clothesId] || OUTFIT_SKINS.outfit_seifuku);
    const hideRight = !!(weaponArmState && weaponArmState.hideRightArm);
    if (weaponArmState && weaponArmState.balanceOut) swing = -1;

    const drawSide = (from, to, dir) => {
      for (let y = 42; y <= 57; y++) {
        const off = y >= 48 ? swing * dir : 0;
        // กางออกแล้วเกิดร่องข้างลำตัว ถมด้วยเส้นขอบ
        if (off * dir < 0 && y <= 55) block(ctx, dir > 0 ? 23 : 42, y, 1, 1, OUTLINE);
        for (let x = from; x < to; x++) {
          const ch = SCAN_GRID[y][x]; if (!ch) continue;
          px(ctx, x + off, y, isBare ? mapScanBareColor(ch, x, y, sp) : mapScanClothesColor(ch, x, y, skin, sp));
        }
      }
    };

    if (!hideRight) {
      block(ctx, 20, 42, 2, 2, OUTLINE); block(ctx, 18, 44, 2, 4, OUTLINE); block(ctx, 18 + swing, 48, 2, 6, OUTLINE);
      drawSide(0, 24, 1);
    }
    block(ctx, 44, 42, 2, 6, OUTLINE); block(ctx, 44 - swing, 48, 2, 6, OUTLINE);
    drawSide(42, SIZE, -1);
  }

  return { IDS: Object.keys(OUTFIT_SKINS), WALK_STEPS, getWalkStep, setWeaponArm, getArmPalette, drawBack, drawLegs, drawTorso, drawArms };
})();