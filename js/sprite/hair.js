// sprite_hair.js — Separate Hair Data & Renderer (Auto-thinned crisp 1-block outline)
window.SpriteHair = (function () {
  const ACCESSORY_COLORS = window.GameData.accessoryColors;


  const HAIRSTYLES = window.GameData.hair;

  function drawLayer(ctx, hairId, side, hp) {
    const def = HAIRSTYLES[hairId];
    if (!def) return;
    const map = def[side];
    if (!map) return;

    const { BASE_PALETTE, px, block } = window.SpriteBase;
    const getCol = (ch) => ACCESSORY_COLORS[ch] || hp[ch] || BASE_PALETTE[ch];

    if (def.format === "64") {
      for (const [yStr, encoded] of Object.entries(map)) {
        const y = Number(yStr), sep = encoded.indexOf(":");
        const startX = sep >= 0 ? Number(encoded.slice(0, sep)) : 0;
        const chars = sep >= 0 ? encoded.slice(sep + 1) : encoded;
        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i]; if (!ch || ch === ".") continue;
          const col = getCol(ch); if (col) px(ctx, startX + i, y, col);
        }
      }
      return;
    }

    // ลดขอบ b ที่ซ้อนหนา (bb/bbb) ให้เหลือเส้นบางคม 1 เม็ดอัตโนมัติ
    const P = 16, G = 64; // รองรับผมที่ล้นกรอบด้านละ 16 ช่อง
    const grid = Array.from({ length: G }, () => new Array(G).fill(null));
    for (const [yStr, row] of Object.entries(map)) {
      const y = Number(yStr) + P; if (y < 0 || y >= G) continue;
      const sep = row.indexOf(":");
      const startX = sep >= 0 ? Number(row.slice(0, sep)) : 0;
      const chars = sep >= 0 ? row.slice(sep + 1) : row;
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]; if (!ch || ch === ".") continue;
        const x = startX + i + P; if (x >= 0 && x < G) grid[y][x] = ch;
      }
    }
    const isEmpty = (x, y) => (x < 0 || x >= G || y < 0 || y >= G || !grid[y][x]);
    const pickFill = (x, y) => {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < G && ny >= 0 && ny < G && grid[ny][nx] && grid[ny][nx] !== "b") return grid[ny][nx];
      }
      return "a";
    };
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        let ch = grid[y][x]; if (!ch) continue;
        if (!def.raw && ch === "b" && !isEmpty(x - 1, y) && !isEmpty(x + 1, y) && !isEmpty(x, y - 1) && !isEmpty(x, y + 1)) ch = pickFill(x, y);
        const col = getCol(ch); if (col) block(ctx, (x - P) * 2, (y - P) * 2, 2, 2, col);
      }
    }
  }

  return {
    IDS: Object.keys(HAIRSTYLES),
    drawBack: (ctx, hairId, hp) => drawLayer(ctx, hairId, "back", hp),
    drawFront: (ctx, hairId, hp) => drawLayer(ctx, hairId, "front", hp)
  };
})();