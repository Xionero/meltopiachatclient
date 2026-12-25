// sprite_base.js — Pure Bald Head + 12 Face Styles on Crisp Native 64x64 Pixel Grid
window.SpriteBase = (function () {
  const SIZE = 64;
  const OUTLINE = "#110c1b";
  const EYE_STYLES = ["normal", "happy", "sparkle", "cool", "cat", "blush", "smirk", "wink", "sleepy", "eyepatch", "star", "determined"];

  const BASE_PALETTE = window.GameData.basePalette;

  const BODY_AND_FACE_ROWS = window.GameData.body;

  const SCAN_GRID = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
  for (const [yStr, encoded] of Object.entries(BODY_AND_FACE_ROWS)) {
    const y = Number(yStr), sep = encoded.indexOf(":");
    const startX = Number(encoded.slice(0, sep)), chars = encoded.slice(sep + 1);
    for (let i = 0; i < chars.length; i++) if (chars[i] !== ".") SCAN_GRID[y][startX + i] = chars[i];
  }

  function clamp(v, min = 0, max = 255) { return Math.max(min, Math.min(max, Math.round(v))); }
  function hexToRgb(hex) {
    const clean = (hex || "").replace("#", "").trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return { r: parseInt(clean.slice(0, 2), 16), g: parseInt(clean.slice(2, 4), 16), b: parseInt(clean.slice(4, 6), 16) };
  }
  function rgbToHex(r, g, b) { const h = (n) => clamp(n).toString(16).padStart(2, "0"); return `#${h(r)}${h(g)}${h(b)}`; }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) { case r: h = (g - b) / d + (g < b ? 6 : 0); break; case g: h = (b - r) / d + 2; break; case b: h = (r - g) / d + 4; break; }
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  function shiftRgb(hex, dr, dg, db) { const c = hexToRgb(hex) || { r: 239, g: 237, b: 244 }; return rgbToHex(c.r + dr, c.g + dg, c.b + db); }

  function makeHairPal(hairColor) {
    const raw = (hairColor || "").toLowerCase().trim();
    if (!raw || raw === "#efedf4" || raw === "#e2e6f0" || raw === "#d7dce6") return { c: "#fffdfd", o: "#f8f9fd", a: "#efedf4", w: "#e8e8ee", f: "#d5d8e0", h: "#c6c9d6", v: "#aeb2c4", d: "#8c91a3", b: OUTLINE };
    const rgb = hexToRgb(raw); if (!rgb) return { c: "#fffdfd", o: "#f8f9fd", a: "#efedf4", w: "#e8e8ee", f: "#d5d8e0", h: "#c6c9d6", v: "#aeb2c4", d: "#8c91a3", b: OUTLINE };
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b),
      { h, l } = hsl,
      s = Math.min(hsl.s, 62); // จำกัดความสดของสีย้อม ไม่ให้เป็นสีนีออน (มีผลกับสีที่บันทึกไว้แล้วด้วย)
    if (l >= 86) { const shS = Math.max(s * 0.55, 10), shH = s < 8 ? 228 : h + 10; return { c: "#ffffff", o: hslToHex(h, Math.min(s, 35), 97), a: hslToHex(h, Math.min(s, 55), Math.min(l, 94)), w: hslToHex(shH, shS, 89), f: hslToHex(shH, shS + 4, 82), h: hslToHex(shH, shS + 6, 75), v: hslToHex(shH, shS + 8, 66), d: hslToHex(shH, shS + 8, 56), b: OUTLINE }; }
    if (l <= 18) { const hiH = s < 8 ? 228 : h - 8; return { c: hslToHex(hiH, Math.min(s + 10, 45), l + 30), o: hslToHex(hiH, Math.min(s + 8, 40), l + 20), a: hslToHex(h, s, Math.max(l, 13)), w: hslToHex(h, s, Math.max(l - 2, 10)), f: hslToHex(h + 8, Math.min(s + 8, 50), Math.max(l - 5, 7)), h: hslToHex(h + 10, Math.min(s + 8, 50), Math.max(l - 8, 5)), v: hslToHex(h + 12, Math.min(s + 8, 50), Math.max(l - 10, 4)), d: hslToHex(hiH, Math.min(s + 10, 40), l + 12), b: "#09070d" }; }
    return { c: hslToHex(h - 4, Math.max(s - 14, 8), Math.min(l + 13, 90)), o: hslToHex(h - 2, Math.max(s - 8, 10), Math.min(l + 7, 88)), a: hslToHex(h, s, l), w: hslToHex(h + 3, s, Math.max(l - 6, 10)), f: hslToHex(h + 8, Math.min(s + 6, 92), Math.max(l - 15, 8)), h: hslToHex(h + 12, Math.min(s + 8, 92), Math.max(l - 23, 6)), v: hslToHex(h + 15, Math.min(s + 10, 92), Math.max(l - 31, 5)), d: hslToHex(h + 16, Math.min(s + 8, 88), Math.max(l - 36, 5)), b: OUTLINE };
  }
  function makeSkinPal(skinColor) {
    const raw = (skinColor || "").toLowerCase().trim();
    if (!raw || raw === "#ffe7d5" || raw === "#fde4d4") return { e: "#ffe7d5", light: "#fff5ec", j: "#e9ccc0", p: "#ccb4a5", b: OUTLINE };
    return { e: raw, light: shiftRgb(raw, 14, 14, 14), j: shiftRgb(raw, -22, -27, -21), p: shiftRgb(raw, -50, -51, -48), b: OUTLINE };
  }
  function makeEyePal(eyeColor) {
    const raw = (eyeColor || "").toLowerCase().trim();
    if (!raw || raw === "#f05252" || raw === "#e03f4b" || raw === "#e11d48") return { c: "#fffdfd", m: "#f05252", q: "#8b0d1a", light: "#ff99a8", b: OUTLINE };
    const rgb = hexToRgb(raw); if (!rgb) return { c: "#fffdfd", m: "#f05252", q: "#8b0d1a", light: "#ff99a8", b: OUTLINE };
    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return { c: "#fffdfd", m: hslToHex(h, Math.min(s + 6, 95), Math.max(Math.min(l, 62), 28)), q: hslToHex(h + 10, Math.min(s + 10, 95), Math.max(l - 28, 8)), light: hslToHex(h - 10, Math.max(s - 6, 15), Math.min(l + 24, 88)), b: OUTLINE };
  }

  function px(ctx, x, y, col) { if (!col) return; ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function block(ctx, x, y, w, h, col) { if (!col || w <= 0 || h <= 0) return; ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  const BALD_64 = window.GameData.head;

  function drawHeadBase(ctx, sp) {
    // Native 64x64 head (already upscaled) — 1px crisp
    for (const [yStr, row] of Object.entries(BALD_64)) {
      const y = Number(yStr);
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]; if (!ch || ch === ".") continue;
        px(ctx, x, y, ch === "b" ? OUTLINE : (ch === "l" ? sp.light : (ch === "j" ? sp.j : ch === "p" ? sp.p : ch === "k" ? shiftRgb(sp.e, -18, -48, -37) : sp.e)));
      }
    }
  }

  // ===== วาดตา Native 64x64 (upscale จาก pattern 32 + procedural) ให้แมทช์หัว/ผม/ชุด =====
  const CUSTOM_EYES = /*EYES*/{"normal":{"13":"............bbbb.....bb.........","14":"...........bbbbbb...bbbb........","15":"............ccqqc...cqqc........","16":"............cmmmc...cmmc........","17":"............ctttc...cttc........","19":"..................uu............"},"sparkle":{"13":"............bbbb.....bb.........","14":"...........bbbbbb...bbbb........","15":"............ccqqc...cqqc........","16":"............cmcmc...ccmc........","17":"............ctttc...cttc........","18":".........rr...........rr........","19":".................sss............"},"cool":{"14":"............bbbb.....bb.........","15":"...........bbbbbb...bbbb........","16":"............ccqqc...cqqc........","17":"............cmmmc...cmmc........","19":"..................uu............"},"cat":{"13":"............bbbb.....bb.........","14":"...........bbbbbb...bbbb........","15":"............ccqqc...cqqc........","16":"............cmmmc...cmmc........","17":"............ctttc...cttc........","18":"..................u.............","19":".................u.u............"},"blush":{"13":".............bbb.....bb.........","14":"............bbbbb...bbbb........","15":"...........bccqqc...cqqc........","16":"............cmmmc...cmmc........","17":"............ctttc...cttc........","18":".........rrr.........rrr........","19":"..................uu............"},"smirk":{"14":"............bbb.......bb........","15":"............ccqqc...cqqc........","16":"............cmmmc...cmmc........","17":"............ctttc...cttc........","18":"...................u............","19":".................uu............."},"wink":{"13":"............bbbb................","14":"...........bbbbbb...............","15":"............ccqqc....bb.........","16":"............cmmmc...bbbb........","17":"............ctttc...............","18":".........rr...........rr........","19":".................sss............"},"sleepy":{"15":"............bbbb.....bb.........","16":"...........bbbbbb...bbbb........","17":".............mqm.....mm.........","19":"..................uu............"},"eyepatch":{"12":".................b..............","13":"................b...............","14":"...........bbbbb.....bb.........","15":"...........bgkkb....bbbb........","16":".........bbbkkkb....cqqc........","17":"...........bbbbb....cmmc........","19":"..................uu............"},"star":{"13":"............bbbb.....bb.........","14":"...........bbbbbb...bbbb........","15":"............ccqqc...cqqc........","16":"............cmcmc...ccmc........","17":"............ctttc...cttc........","18":"..................ss............","19":"..................ss............"},"determined":{"13":".............b.........b........","14":"............bbb.......bb........","15":"............ccqqc...cqqc........","16":"............cmmmc...cmmc........","17":"............ctttc...cttc........","19":".................nnn............"}}/*END*/;

  function drawEyesAndMouth(ctx, sp, ep, eyeStyle) {
    const custom = CUSTOM_EYES[eyeStyle]; // ตาที่วาดเองจาก eye_editor.html
    if (custom) {
      // Upscale 32-eye patterns to crisp 64 (nearest) so everything matches native 64
      const cols = { ...CUSTOM_EYES._colors, b: ep.b, c: ep.c, q: ep.q, m: ep.m, t: ep.light, r: "#f9a8b8", u: "#943d46", s: "#e05a70", n: "#7a3b42", k: "#2b2f42", g: "#475569" };
      for (const [yStr, row] of Object.entries(custom)) {
        const y = Number(yStr);
        for (let x = 0; x < row.length; x++) {
          const ch = row[x]; if (!ch || !cols[ch]) continue;
          // 2x2 block still, but we can refine later; position matches upscaled head
          px(ctx, x * 2, y * 2, cols[ch]);
          px(ctx, x * 2 + 1, y * 2, cols[ch]);
          px(ctx, x * 2, y * 2 + 1, cols[ch]);
          px(ctx, x * 2 + 1, y * 2 + 1, cols[ch]);
        }
      }
      return;
    }
    // Native 64 helpers (coords are 32-logical * 2)
    const p32 = (x, y, w, h, col) => block(ctx, x * 2, y * 2, w * 2, h * 2, col);

    // ตาซ้าย: x=12..16 (กว้าง 5), ช่องว่างจมูก: x=17..19 (ปาก x=18..19), ตาขวา: x=20..23 (กว้าง 4, เหลือ x=24 ผิว, x=25 ขอบหน้า!)
    const drawLid32 = (y, opts = {}) => {
      const onlyL = !!opts.onlyLeft, onlyR = !!opts.onlyRight, tilt = opts.tilt || "none";
      if (!onlyR) {
        if (tilt === "angry") { p32(12, y, 3, 1, ep.b); p32(15, y + 1, 2, 1, ep.b); }
        else if (tilt === "soft") { p32(11, y + 1, 2, 1, ep.b); p32(13, y, 4, 1, ep.b); }
        else { p32(11, y, 6, 1, ep.b); }
      }
      if (!onlyL) {
        if (tilt === "angry") { p32(20, y + 1, 2, 1, ep.b); p32(22, y, 2, 1, ep.b); }
        else if (tilt === "soft") { p32(20, y, 3, 1, ep.b); p32(23, y + 1, 1, 1, ep.b); }
        else { p32(20, y, 4, 1, ep.b); }
      }
    };

    const drawOpen32 = (opts = {}) => {
      const ly = opts.lashY ?? 14;
      const iy = ly + 1;
      const ih = opts.irisH ?? 3; // สูง 3 ช่อง (y=15..17) โตชัด 32x32!
      drawLid32(ly, opts);

      if (!opts.onlyRight) {
        p32(12, iy, 5, ih, ep.c);        // ตาขาว
        p32(14, iy, 2, 1, ep.q);         // บนตาดำเข้ม (แคบกว่าด้านล่างแบบภาพตัวอย่าง!)
        p32(13, iy + 1, 3, 1, ep.m);     // กลางม่านตา
        if (ih >= 3) p32(13, iy + 2, 3, 1, ep.light); // ล่างสว่าง
        if (opts.star) p32(14, iy + 1, 1, 1, ep.c);
        else p32(13, iy, 1, 1, ep.c);    // ประกายขาวมุมบนซ้าย
      }

      if (!opts.onlyLeft) {
        p32(20, iy, 4, ih, ep.c);
        p32(21, iy, 2, 1, ep.q);
        p32(21, iy + 1, 2, 1, ep.m);
        if (ih >= 3) p32(21, iy + 2, 2, 1, ep.light);
        if (opts.star) p32(21, iy + 1, 1, 1, ep.c);
        else p32(20, iy, 1, 1, ep.c);
      }
    };

    const drawBlush32 = () => {
      p32(9, 18, 2, 1, "#f9a8b8");
      p32(22, 18, 2, 1, "#f9a8b8");
    };
    const drawDotMouth32 = () => p32(18, 19, 2, 1, "#943d46");

    switch (eyeStyle) {
      case "happy":
        p32(12, 16, 1, 1, ep.b); p32(13, 15, 2, 1, ep.b); p32(15, 16, 1, 1, ep.b);
        p32(20, 16, 1, 1, ep.b); p32(21, 15, 2, 1, ep.b); p32(23, 16, 1, 1, ep.b);
        drawBlush32();
        p32(17, 19, 3, 1, "#e05a70");
        break;

      case "sparkle":
        drawOpen32({ lashY: 14, irisH: 3, star: true });
        drawBlush32();
        p32(17, 19, 3, 1, "#e05a70");
        break;

      case "cool":
        // แบบตัวติ๊กถูกในภาพ FACES: ขนตาหนาลงมาต่ำ 1 ช่อง (y=15) ม่านตาหรี่ 2 ช่อง (y=16..17)
        drawOpen32({ lashY: 15, irisH: 2 });
        drawDotMouth32();
        break;

      case "cat":
        drawOpen32({ lashY: 14, irisH: 3 });
        p32(16, 18, 1, 1, "#943d46"); p32(17, 19, 1, 1, "#943d46");
        p32(18, 18, 1, 1, "#943d46"); p32(19, 19, 1, 1, "#943d46");
        p32(20, 18, 1, 1, "#943d46");
        break;

      case "blush":
        drawOpen32({ lashY: 14, irisH: 3, tilt: "soft" });
        p32(9, 18, 3, 1, "#f9a8b8"); p32(21, 18, 3, 1, "#f9a8b8");
        drawDotMouth32();
        break;

      case "smirk":
        drawOpen32({ lashY: 14, irisH: 3, tilt: "angry" });
        p32(17, 19, 2, 1, "#943d46"); p32(19, 18, 1, 1, "#943d46");
        break;

      case "wink":
        drawOpen32({ lashY: 14, irisH: 3, onlyLeft: true });
        p32(20, 16, 4, 1, ep.b); p32(21, 15, 1, 1, ep.b);
        drawBlush32();
        p32(17, 19, 3, 1, "#e05a70");
        break;

      case "sleepy":
        p32(11, 16, 6, 1, ep.b); p32(20, 16, 4, 1, ep.b);
        p32(13, 17, 3, 1, ep.m); p32(14, 17, 1, 1, ep.q);
        p32(21, 17, 2, 1, ep.m);
        drawDotMouth32();
        break;

      case "eyepatch":
        drawOpen32({ lashY: 15, irisH: 2, onlyRight: true });
        // สายคาด + ผ้าปิดตา 32x32
        p32(9, 16, 2, 1, OUTLINE); p32(16, 13, 1, 1, OUTLINE); p32(17, 12, 1, 1, OUTLINE);
        p32(11, 14, 5, 4, OUTLINE);
        p32(12, 15, 3, 2, "#2b2f42");
        p32(12, 15, 1, 1, "#475569");
        drawDotMouth32();
        break;

      case "star":
        drawOpen32({ lashY: 14, irisH: 3, star: true });
        p32(18, 18, 2, 2, "#e05a70");
        break;

      case "determined":
        drawOpen32({ lashY: 14, irisH: 3, tilt: "angry" });
        p32(17, 19, 3, 1, "#7a3b42");
        break;

      default: // normal
        drawOpen32({ lashY: 14, irisH: 3 });
        drawDotMouth32();
        break;
    }

  }

  return { SIZE, OUTLINE, EYE_STYLES, BASE_PALETTE, SCAN_GRID, makeHairPal, makeSkinPal, makeEyePal, shiftRgb, px, block, drawHeadBase, drawEyesAndMouth };
})();