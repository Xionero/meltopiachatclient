// sprite_base.js — Pure Bald Head + 12 Face Styles on Crisp Native 64x64 Pixel Grid
window.SpriteBase = (function () {
  const SIZE = 64;
  const OUTLINE = "#110c1b";
  const FACES = window.GameData.faces;
  const EYE_STYLES = Object.keys(FACES);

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
    if (!raw || raw === "#ffe7d5" || raw === "#fde4d4" || !hexToRgb(raw)) return { e: "#fedabc", light: "#fff0e2", j: "#f3b693", p: "#de8e72", b: OUTLINE };
    const c = hexToRgb(raw), mul = (r, g, b) => rgbToHex(c.r * r, c.g * g, c.b * b);
    return { e: raw, light: shiftRgb(raw, 14, 14, 14), j: mul(0.957, 0.835, 0.782), p: mul(0.875, 0.651, 0.606), b: OUTLINE };
  }
  // สีตา: ค่าว่าง = สีตามรูปต้นฉบับ
  function makeEyePal(eyeColor) { return { raw: (eyeColor || "").toLowerCase().trim() }; }

  function px(ctx, x, y, col) { if (!col) return; ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function block(ctx, x, y, w, h, col) { if (!col || w <= 0 || h <= 0) return; ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  const BALD_64 = window.GameData.head;

  // เบสร่างกายใหม่ (data/body.json) — y0..y1 คือช่วงแถวที่จะวาด, skipX ใช้ตัดแขนตอนถืออาวุธ
  const ART = window.GameData.bodyArt;
  function drawBody(ctx, sp, y0, y1, keep) {
    const col = { e: sp.e, j: sp.j, p: sp.p, b: OUTLINE };
    for (const [yStr, enc] of Object.entries(ART.rows)) {
      const y = Number(yStr); if (y < y0 || y > y1) continue;
      const i = enc.indexOf(":"), x0 = Number(enc.slice(0, i));
      for (let k = i + 1; k < enc.length; k++) {
        const ch = enc[k], x = x0 + k - i - 1;
        if (ch !== "." && (!keep || keep(x, y))) px(ctx, x, y, col[ch]);
      }
    }
  }

  function drawHeadBase(ctx, sp, maxY = 41) {
    if (ART) return drawBody(ctx, sp, -10, maxY);
    // Native 64x64 head (already upscaled) — 1px crisp
    for (const [yStr, row] of Object.entries(BALD_64)) {
      const y = Number(yStr);
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]; if (!ch || ch === ".") continue;
        px(ctx, x, y, ch === "b" ? OUTLINE : (ch === "l" ? sp.light : (ch === "j" ? sp.j : ch === "p" ? sp.p : ch === "k" ? shiftRgb(sp.e, -18, -48, -37) : sp.e)));
      }
    }
  }

  // ===== หน้าตา (data/faces.json) =====
  function irisColor(hex, dye) {
    const to = hexToRgb(dye), from = hexToRgb(hex);
    if (!to || !from) return hex;
    const t = rgbToHsl(to.r, to.g, to.b), f = rgbToHsl(from.r, from.g, from.b);
    // รักษาความอ่อน-เข้มของม่านตาเดิม (อ้างอิงกลางที่ L=35)
    return hslToHex(t.h, t.s, clamp(t.l + (f.l - 35) * 0.7, 6, 92));
  }
  function drawEyesAndMouth(ctx, sp, ep, eyeStyle) {
    const face = FACES[eyeStyle] || FACES.normal;
    for (const [yStr, enc] of Object.entries(face.rows)) {
      const i = enc.indexOf(":"), x0 = Number(enc.slice(0, i)), y = Number(yStr);
      for (let k = i + 1; k < enc.length; k++) {
        const ch = enc[k]; if (ch === ".") continue;
        let col = sp[ch];
        if (ch !== "e" && ch !== "j" && ch !== "p") {
          const [hex, iris] = face.colors[ch];
          col = iris && ep.raw ? irisColor(hex, ep.raw) : hex;
        }
        px(ctx, x0 + k - i - 1, y, col);
      }
    }
  }

  return { SIZE, OUTLINE, EYE_STYLES, BASE_PALETTE, SCAN_GRID, makeHairPal, makeSkinPal, makeEyePal, shiftRgb, px, block, drawHeadBase, drawBody, drawEyesAndMouth };
})();