// sprite_hair.js — Separate Hair Data & Renderer (Auto-thinned crisp 1-block outline)
window.SpriteHair = (function () {
  

  const HAIRSTYLES = window.GameData.hairArt;
  const dyeCache = new Map();

  // ย้อมสี: เปลี่ยนเฉดตามสีที่เลือก แต่รักษาความอ่อน-เข้มของลายเส้นเดิม
  function dyedColors(id, def, dye) {
    const raw = (dye || "").toLowerCase();
    const use = /^#[0-9a-f]{6}$/.test(raw) && raw !== "#efedf4";
    const key = id + (use ? raw : "");
    if (dyeCache.has(key)) return dyeCache.get(key);
    const hsl = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
      let h = 0;
      if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l * 100];
    };
    const out = {};
    const ls = Object.values(def.colors).filter((c) => c[1]).map((c) => hsl(c[0])[2]).sort((a, b) => a - b);
    const mid = ls[ls.length >> 1] || 50;
    for (const [ch, [hex, canDye]] of Object.entries(def.colors)) {
      if (!use || !canDye) { out[ch] = hex; continue; }
      const [h, s, l] = hsl(raw);
      const nl = Math.max(5, Math.min(97, l + (hsl(hex)[2] - mid)));
      out[ch] = `hsl(${h.toFixed(0)},${(Math.min(s, 0.62) * 100).toFixed(0)}%,${nl.toFixed(0)}%)`;
    }
    if (dyeCache.size > 200) dyeCache.clear();
    dyeCache.set(key, out);
    return out;
  }

  function drawArt(ctx, id, def, side, dye, sp, strandsOnly) {
    const { px, makeSkinPal } = window.SpriteBase;
    const skin = sp || makeSkinPal(""), colors = dyedColors(id, def, dye);
    for (const [yStr, enc] of Object.entries(def[side])) {
      const i = enc.indexOf(":"), x0 = Number(enc.slice(0, i)), y = Number(yStr);
      for (let k = i + 1; k < enc.length; k++) {
        const ch = enc[k]; if (ch === "." || ((strandsOnly || y >= 40) && "ejp".includes(ch))) continue;
        px(ctx, x0 + k - i - 1, y, ch === "e" || ch === "j" || ch === "p" ? skin[ch] : colors[ch]);
      }
    }
  }

  function drawLayer(ctx, hairId, side, dye, sp, strandsOnly) {
    const def = HAIRSTYLES[hairId];
    if (def) drawArt(ctx, hairId, def, side, dye, sp, strandsOnly);
  }

  return {
    IDS: Object.keys(HAIRSTYLES),
    drawBack: (ctx, hairId, hp, dye, sp) => drawLayer(ctx, hairId, "back", dye, sp),
    drawFront: (ctx, hairId, hp, dye, sp) => drawLayer(ctx, hairId, "front", dye, sp),
    // วาดเส้นผมทับหน้าอีกรอบ (ไม่รวมเงาผิว) หน้าม้าจะได้บังคิ้ว/ตาตามธรรมชาติ
    drawStrands: (ctx, hairId, dye) => drawLayer(ctx, hairId, "front", dye, null, true)
  };
})();