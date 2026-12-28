// pixel_map.js — Square Maps (2400x2400) + Rich Decorations + Snow & Glacier Biomes

window.PixelMap = (function () {
  let activeTrees = [];
  let activeProps = []; // ของตั้งพื้น (บ้าน/ของตกแต่ง) แยกเป็น sprite เพื่อ Y-sort กับตัวละคร
  const mapNames = {
    boss_arena: "ลานบอส",
    town: "เมือง",
    online_field: "ทุ่งหญ้า",
    forest: "ป่า",
    volcano: "ภูเขาไฟ",
    snowfield: "ทุ่งหิมะ",
    glacier: "ยอดเขาน้ำแข็ง",
    floating_market: "ตลาดน้ำ",
    ayutthaya: "กรุงเก่าอยุธยา",
  };
  let activeObstacles = null;
  let activeNpcs = [];
  let animData = { id: "", theme: "", ripples: [], lights: [], chimneys: [], sparkles: [], fountain: null };
  const treeSpriteCache = new Map();

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, seed = 13) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function valueNoise(x, y, scale, seed = 7) {
    const sx = x / scale,
      sy = y / scale,
      x0 = Math.floor(sx),
      y0 = Math.floor(sy);
    const fx = sx - x0,
      fy = sy - y0,
      ux = fx * fx * (3 - 2 * fx),
      uy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0, seed),
      b = hash2(x0 + 1, y0, seed),
      c = hash2(x0, y0 + 1, seed),
      d = hash2(x0 + 1, y0 + 1, seed);
    return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
  }
  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function setPx(data, W, H, x, y, r, g, b) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (y * W + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1,
      dy = y2 - y1,
      l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function distToPolyline(px, py, pts) {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, distToSeg(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
    return best;
  }

  function rect(c, x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function disc(c, cx, cy, r, col) {
    c.fillStyle = col;
    const ri = Math.round(r);
    for (let dy = -ri; dy <= ri; dy++) {
      const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
      if (hw > 0) c.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
    }
  }
  function ellipse(c, cx, cy, rx, ry, col) {
    c.fillStyle = col;
    const ryi = Math.round(ry);
    for (let dy = -ryi; dy <= ryi; dy++) {
      const t = dy / Math.max(0.5, ry),
        hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      if (hw > 0) c.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
    }
  }
  function shadowEllipse(c, cx, cy, rx, ry, alpha = 0.24) {
    ellipse(c, cx, cy, rx, ry, `rgba(18, 34, 22, ${alpha})`);
  }
  function drawPuffCluster(c, x, y, puffs, outlineCol, darkCol, midCol, hiCol) {
    for (const [ox, oy, r] of puffs) disc(c, x + ox, y + oy, r + 1.1, outlineCol);
    for (const [ox, oy, r] of puffs) disc(c, x + ox, y + oy, r, darkCol);
    for (const [ox, oy, r] of puffs) disc(c, x + ox - 0.8, y + oy - 1.2, Math.max(1.5, r - 1.2), midCol);
    for (const [ox, oy, r] of puffs) if (oy <= -13 || r >= 8) disc(c, x + ox - 1.5, y + oy - 2.3, Math.max(1.2, r * 0.56), hiCol);
  }

  function getTreeSprite(kind) {
    if (treeSpriteCache.has(kind)) return treeSpriteCache.get(kind);
    const W = 46,
      H = 54,
      x = 23,
      y = 48;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const c = cv.getContext("2d");

    if (kind === "pine" || kind === "snow_pine") {
      const snow = kind === "snow_pine";
      shadowEllipse(c, x + 1, y + 2, 16, 5, 0.22);
      rect(c, x - 4, y - 10, 8, 12, "#241610");
      rect(c, x - 3, y - 9, 6, 10, snow ? "#5c4338" : "#6e4228");
      rect(c, x - 3, y - 9, 2, 10, snow ? "#785a4a" : "#8f5938");
      const tiers = snow
        ? [
            { by: -6, hw: 18, h: 12, d: "#1e3f4d", m: "#2e6173", hi: "#e2f2fc" },
            { by: -16, hw: 14, h: 12, d: "#224a59", m: "#367387", hi: "#eef8ff" },
            { by: -26, hw: 10, h: 12, d: "#285869", m: "#40889e", hi: "#f8fdff" },
            { by: -35, hw: 6, h: 9, d: "#2f6578", m: "#4c9bb3", hi: "#ffffff" },
          ]
        : [
            { by: -6, hw: 18, h: 12, d: "#1d4f38", m: "#2e734e", hi: "#479966" },
            { by: -16, hw: 14, h: 12, d: "#20593f", m: "#348257", hi: "#52ad73" },
            { by: -26, hw: 10, h: 12, d: "#266647", m: "#3d9462", hi: "#62bf82" },
            { by: -35, hw: 6, h: 9, d: "#2c734f", m: "#46a36b", hi: "#74d191" },
          ];
      for (const T of tiers) {
        for (let r = 0; r < T.h; r++) {
          const w = Math.max(1, Math.round(T.hw * (1 - r / (T.h + 1.5)))),
            py = y + T.by - r;
          rect(c, x - w - 1, py, w * 2 + 2, 1, snow ? "#152533" : "#12261c");
          rect(c, x - w, py, w * 2, 1, r < 3 ? T.d : r < 7 ? T.m : T.hi);
          if (snow && r >= T.h - 4) rect(c, x - w, py, w * 2, 1, r === T.h - 1 ? "#ffffff" : "#d8eefc");
          else if (!snow && w > 2 && r >= 2 && r < T.h - 1) rect(c, x - w, py, Math.max(2, w - 2), 1, T.hi);
        }
      }
    } else if (kind === "dead_tree") {
      shadowEllipse(c, x + 1, y + 2, 14, 4.5, 0.28);
      rect(c, x - 4, y - 24, 8, 25, "#1a1111");
      rect(c, x - 3, y - 23, 6, 23, "#3b2c2a");
      rect(c, x - 3, y - 23, 2, 23, "#59433e");
      rect(c, x - 12, y - 28, 9, 4, "#1a1111");
      rect(c, x - 11, y - 27, 8, 2, "#4a3734");
      rect(c, x - 14, y - 36, 4, 10, "#1a1111");
      rect(c, x - 13, y - 35, 2, 9, "#59433e");
      rect(c, x + 3, y - 26, 10, 4, "#1a1111");
      rect(c, x + 4, y - 25, 8, 2, "#4a3734");
      rect(c, x + 10, y - 35, 4, 11, "#1a1111");
      rect(c, x + 11, y - 34, 2, 9, "#59433e");
      rect(c, x - 2, y - 38, 4, 16, "#1a1111");
      rect(c, x - 1, y - 37, 2, 14, "#4a3734");
      rect(c, x - 14, y - 37, 2, 2, "#f97316");
      rect(c, x + 11, y - 36, 2, 2, "#facc15");
    } else if (kind === "crystal_tree") {
      shadowEllipse(c, x, y + 2, 15, 5, 0.25);
      // ผลึกน้ำแข็งเรืองแสง 3 แท่ง
      for (const [ox, h, w, d, m, hi] of [
        [-10, 22, 8, "#312e81", "#4f46e5", "#a5f3fc"],
        [10, 20, 8, "#0369a1", "#06b6d4", "#cffafe"],
        [0, 38, 14, "#1e3a8a", "#22d3ee", "#e0f2fe"],
      ]) {
        for (let r = 0; r < h; r++) {
          const hw = Math.max(1, Math.round((w / 2) * (r < h * 0.65 ? 1 : 1 - (r - h * 0.65) / (h * 0.4))));
          const py = y - r;
          rect(c, x + ox - hw - 1, py, hw * 2 + 2, 1, "#0f172a");
          rect(c, x + ox - hw, py, hw * 2, 1, m);
          rect(c, x + ox - hw, py, Math.max(1, hw - 1), 1, hi);
          rect(c, x + ox + 1, py, Math.max(1, hw - 1), 1, d);
        }
        rect(c, x + ox - 2, y - Math.round(h * 0.72), 2, 3, "#ffffff");
      }
    } else {
      shadowEllipse(c, x + 1, y + 2, 18, 5, 0.22);
      rect(c, x - 5, y - 13, 10, 15, "#261710");
      rect(c, x - 4, y - 12, 8, 13, "#704228");
      rect(c, x - 4, y - 12, 3, 13, "#915938");
      rect(c, x + 2, y - 12, 2, 13, "#54301b");
      const puffs = [
        [-11, -18, 8.5],
        [11, -18, 8.5],
        [-6, -27, 9.5],
        [6, -27, 9.5],
        [0, -31, 10.5],
        [0, -17, 10],
      ];
      if (kind === "sakura") drawPuffCluster(c, x, y, puffs, "#4a2035", "#cc6b91", "#ee94b6", "#ffc8dd");
      else if (kind === "autumn") drawPuffCluster(c, x, y, puffs, "#421d12", "#b54f28", "#e07b34", "#f5be58");
      else drawPuffCluster(c, x, y, puffs, "#19301e", "#326e3c", "#4d9e4f", "#78c963");
    }

    const entry = { canvas: cv, w: W, h: H, anchorX: x, anchorY: y };
    treeSpriteCache.set(kind, entry);
    return entry;
  }

  // สร้าง sprite ของ 1 ชิ้น (พิกัด grid) แล้วคืน context ให้วาดด้วยพิกัดเดิม
  // footY = เส้นฐาน: ตัวละครที่เท้าอยู่เหนือเส้นนี้จะถูกของชิ้นนี้บัง
  // fade = ของชิ้นใหญ่ ให้โปร่งแสงเมื่อเราอยู่ด้านหลัง
  function propCtx(x1, y1, x2, y2, footY, fade = false) {
    x1 = Math.floor(x1);
    y1 = Math.floor(y1);
    const cv = document.createElement("canvas");
    cv.width = Math.ceil(x2) - x1;
    cv.height = Math.ceil(y2) - y1;
    const pc = cv.getContext("2d");
    pc.translate(-x1, -y1);
    activeProps.push({ canvas: cv, drawX: x1 * 3, drawY: y1 * 3, w: cv.width * 3, h: cv.height * 3, footY: footY * 3, fade, alpha: 1.0, fx: null, lights: [] });
    return pc;
  }

  function registerTree(gx, gy, kind = "round") {
    // โคนต้นไม้ห้ามเดินทับ (ส่วนพุ่มใบเดินลอดด้านหลังได้)
    activeObstacles.circles.push({ x: gx, y: gy - 3, r: kind === "crystal_tree" ? 11 : 7 });
    const sp = getTreeSprite(kind),
      scale = 3;
    const worldW = sp.w * scale,
      worldH = sp.h * scale,
      worldX = gx * scale,
      footY = gy * scale;
    activeTrees.push({
      kind,
      canvas: sp.canvas,
      x: worldX,
      footY,
      drawX: worldX - sp.anchorX * scale,
      drawY: footY - sp.anchorY * scale,
      w: worldW,
      h: worldH,
      halfW: worldW * 0.42,
      alpha: 1.0,
    });
  }

  // ===== ของตกแต่งพื้น & สิ่งปลูกสร้าง =====
  function drawBush(c, x, y, flowerCol = null) {
    c = propCtx(x - 14, y - 14, x + 16, y + 10, y + 2);
    activeObstacles.ellipses.push({ x, y: y - 1, rx: 8, ry: 5 });
    shadowEllipse(c, x + 1, y + 3, 10, 4, 0.22);
    drawPuffCluster(c, x, y, [[-4.5, -2, 4.5], [4.5, -2, 4.5], [0, -5, 5.2]], "#19301d", "#2d6938", "#489448", "#70ba5b");
    if (flowerCol) {
      rect(c, x - 4, y - 4, 2, 2, flowerCol);
      rect(c, x + 2, y - 5, 2, 2, flowerCol);
      rect(c, x, y - 1, 2, 2, flowerCol);
    }
  }

  function drawBoulder(c, x, y, style = "stone") {
    c = propCtx(x - 14, y - 16, x + 16, y + 10, y + 3);
    shadowEllipse(c, x + 1, y + 3, 12, 4.5, 0.26);
    const pal =
      style === "ice"
        ? ["#0f2942", "#38bdf8", "#7dd3fc", "#e0f2fe"]
        : style === "lava"
          ? ["#1a1114", "#3b2c2e", "#574142", "#f97316"]
          : style === "moss"
            ? ["#1f2924", "#4b5563", "#6b7280", "#4ade80"]
            : ["#262930", "#64748b", "#94a3b8", "#cbd5e1"];
    ellipse(c, x, y - 4, 11, 8, pal[0]);
    ellipse(c, x, y - 4, 9.5, 6.5, pal[1]);
    ellipse(c, x - 2, y - 6, 7, 4.5, pal[2]);
    rect(c, x - 5, y - 9, 4, 2, pal[3]);
    if (style === "lava") rect(c, x + 2, y - 5, 3, 1, pal[3]);
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 2, r: 9 });
  }

  function drawLog(c, x, y) {
    c = propCtx(x - 20, y - 9, x + 20, y + 9, y + 3);
    shadowEllipse(c, x, y + 3, 16, 4, 0.25);
    rect(c, x - 16, y - 5, 32, 9, "#261710");
    rect(c, x - 15, y - 4, 30, 7, "#6e4228");
    rect(c, x - 15, y - 4, 30, 2, "#8f5938");
    ellipse(c, x + 14, y - 0.5, 3, 3.5, "#b07d4f");
    rect(c, x - 10, y - 5, 6, 2, "#4ade80");
    rect(c, x + 3, y - 5, 4, 2, "#22c55e");
    if (activeObstacles) activeObstacles.segs.push({ x1: x - 14, y1: y, x2: x + 14, y2: y, r: 4 });
  }

  function drawMushroomCluster(c, x, y, glow = false) {
    const cap = glow ? "#22d3ee" : "#dc2626",
      hi = glow ? "#cffafe" : "#fef3c7";
    for (const [ox, oy, w] of [[-4, 1, 6], [4, -1, 8]]) {
      rect(c, x + ox - 1, y + oy, 3, 4, "#f5e7c8");
      rect(c, x + ox - w / 2, y + oy - 3, w, 4, "#1e1612");
      rect(c, x + ox - w / 2 + 1, y + oy - 2, w - 2, 2, cap);
      rect(c, x + ox - 1, y + oy - 2, 1, 1, hi);
    }
    if (glow && animData.lights) animData.lights.push({ x: x * 3, y: y * 3, r: 54, color: "34, 211, 238" });
  }

  function drawSnowman(c, x, y) {
    c = propCtx(x - 13, y - 27, x + 13, y + 9, y + 3);
    shadowEllipse(c, x, y + 3, 10, 4, 0.22);
    disc(c, x, y - 4, 8, "#334155");
    disc(c, x, y - 4, 7, "#f8fafc");
    disc(c, x + 2, y - 3, 5, "#dbeafe");
    disc(c, x, y - 13, 6, "#334155");
    disc(c, x, y - 13, 5, "#ffffff");
    rect(c, x - 5, y - 8, 10, 2, "#ef4444");
    rect(c, x + 3, y - 7, 2, 5, "#ef4444");
    rect(c, x - 2, y - 15, 1, 1, "#0f172a");
    rect(c, x + 1, y - 15, 1, 1, "#0f172a");
    rect(c, x, y - 13, 3, 1, "#f97316");
    rect(c, x - 5, y - 19, 10, 2, "#1e293b");
    rect(c, x - 3, y - 24, 6, 5, "#1e293b");
    rect(c, x - 3, y - 20, 6, 1, "#dc2626");
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 2, r: 7 });
  }

  function drawCampfire(c, x, y, lightsOut, chimneysOut) {
    c = propCtx(x - 15, y - 14, x + 16, y + 10, y + 2);
    shadowEllipse(c, x, y + 2, 13, 5, 0.25);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      disc(c, x + Math.cos(a) * 8, y + Math.sin(a) * 4, 2.5, "#64748b");
    }
    rect(c, x - 6, y - 2, 12, 3, "#543018");
    rect(c, x - 4, y - 4, 8, 2, "#784421");
    disc(c, x, y - 5, 4.5, "#f97316");
    disc(c, x, y - 6, 2.8, "#facc15");
    rect(c, x - 1, y - 9, 2, 3, "#fef9c3");
    if (lightsOut) lightsOut.push({ x: x * 3, y: (y - 4) * 3, r: 108, color: "251, 146, 60" });
    if (chimneysOut) chimneysOut.push({ x: x * 3, y: (y - 8) * 3 });
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 1, r: 8 });
  }

  function drawTent(c, x, y) {
    c = propCtx(x - 26, y - 32, x + 26, y + 14, y + 2, true);
    shadowEllipse(c, x, y + 5, 22, 7, 0.24);
    for (let r = 0; r < 26; r++) {
      const hw = Math.max(2, Math.round(20 * (1 - r / 28)));
      rect(c, x - hw - 1, y - r, hw * 2 + 2, 1, "#1e293b");
      rect(c, x - hw, y - r, hw * 2, 1, r % 5 === 0 ? "#dc2626" : "#ea580c");
      rect(c, x, y - r, hw, 1, r % 5 === 0 ? "#991b1b" : "#c2410c");
    }
    for (let r = 0; r < 14; r++) {
      const hw = Math.max(1, Math.round(7 * (1 - r / 15)));
      rect(c, x - hw, y - r, hw * 2, 1, "#1e1b18");
    }
    rect(c, x - 1, y - 28, 2, 3, "#fde047");
    if (activeObstacles) activeObstacles.rects.push({ x1: x - 18, y1: y - 10, x2: x + 18, y2: y + 2 });
  }

  function drawCrystalCluster(c, x, y, lightsOut) {
    c = propCtx(x - 14, y - 22, x + 15, y + 8, y + 2);
    shadowEllipse(c, x, y + 2, 12, 4.5, 0.26);
    for (const [ox, h, w, col, hi] of [
      [-6, 12, 6, "#818cf8", "#e0e7ff"],
      [5, 10, 5, "#22d3ee", "#cffafe"],
      [0, 18, 7, "#38bdf8", "#f0f9ff"],
    ]) {
      for (let r = 0; r < h; r++) {
        const hw = Math.max(1, Math.round((w / 2) * (1 - r / (h + 2))));
        rect(c, x + ox - hw - 1, y - r, hw * 2 + 2, 1, "#0f172a");
        rect(c, x + ox - hw, y - r, hw * 2, 1, col);
        rect(c, x + ox - hw, y - r, Math.max(1, hw - 1), 1, hi);
      }
    }
    if (lightsOut) lightsOut.push({ x: x * 3, y: (y - 6) * 3, r: 74, color: "56, 189, 248" });
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 2, r: 8 });
  }

  function drawArchPillar(c, x, y, style = "stone", lightsOut) {
    c = propCtx(x - 13, y - 42, x + 13, y + 8, y + 2, true);
    shadowEllipse(c, x, y + 2, 10, 4, 0.26);
    const pal = style === "ice" ? ["#0f172a", "#38bdf8", "#7dd3fc", "#e0f2fe"] : ["#292524", "#78716c", "#a8a29e", "#fde047"];
    rect(c, x - 8, y - 34, 16, 36, pal[0]);
    rect(c, x - 7, y - 33, 14, 34, pal[1]);
    rect(c, x - 7, y - 33, 6, 34, pal[2]);
    rect(c, x - 10, y - 38, 20, 6, pal[0]);
    rect(c, x - 9, y - 37, 18, 4, pal[2]);
    rect(c, x - 3, y - 26, 6, 6, pal[3]);
    if (lightsOut) lightsOut.push({ x: x * 3, y: (y - 23) * 3, r: 78, color: style === "ice" ? "56, 189, 248" : "253, 224, 71" });
    if (activeObstacles) activeObstacles.rects.push({ x1: x - 7, y1: y - 10, x2: x + 7, y2: y + 2 });
  }

  function drawBench(c, x, y) {
    c = propCtx(x - 19, y - 10, x + 19, y + 10, y + 3);
    shadowEllipse(c, x, y + 4, 16, 4, 0.22);
    rect(c, x - 15, y - 8, 30, 5, "#2b1910");
    rect(c, x - 14, y - 7, 28, 3, "#a87040");
    rect(c, x - 15, y - 3, 30, 5, "#2b1910");
    rect(c, x - 14, y - 2, 28, 3, "#8f5938");
    rect(c, x - 12, y + 2, 3, 3, "#292524");
    rect(c, x + 9, y + 2, 3, 3, "#292524");
    if (activeObstacles) activeObstacles.rects.push({ x1: x - 14, y1: y - 4, x2: x + 14, y2: y + 3 });
  }

  function drawWell(c, x, y) {
    c = propCtx(x - 20, y - 34, x + 20, y + 14, y + 6, true);
    shadowEllipse(c, x, y + 5, 16, 7, 0.25);
    ellipse(c, x, y, 14, 8, "#292524");
    ellipse(c, x, y - 1, 12, 6, "#94a3b8");
    ellipse(c, x, y - 1, 9, 4, "#0284c7");
    rect(c, x - 12, y - 22, 3, 20, "#543018");
    rect(c, x + 9, y - 22, 3, 20, "#543018");
    for (let r = 0; r < 10; r++) {
      const hw = Math.round(16 - r * 1.1);
      rect(c, x - hw, y - 22 - r, hw * 2, 1, r % 2 === 0 ? "#8a2c24" : "#bf4b3b");
    }
    if (activeObstacles) activeObstacles.ellipses.push({ x, y: y - 1, rx: 14, ry: 8 });
  }

  function drawCrates(c, x, y) {
    c = propCtx(x - 12, y - 12, x + 18, y + 8, y + 2);
    shadowEllipse(c, x + 2, y + 2, 12, 4, 0.22);
    rect(c, x - 8, y - 10, 12, 12, "#2b1910");
    rect(c, x - 7, y - 9, 10, 10, "#b07645");
    rect(c, x - 6, y - 5, 8, 1, "#6b3e1f");
    rect(c, x + 2, y - 7, 10, 10, "#2b1910");
    rect(c, x + 3, y - 6, 8, 8, "#945f34");
    if (activeObstacles) activeObstacles.rects.push({ x1: x - 8, y1: y - 8, x2: x + 12, y2: y + 2 });
  }

  function drawSignpost(c, x, y) {
    c = propCtx(x - 10, y - 18, x + 11, y + 5, y + 1);
    activeObstacles.circles.push({ x, y: y - 1, r: 4 });
    shadowEllipse(c, x, y + 1, 5, 2, 0.24);
    rect(c, x - 1, y - 16, 3, 17, "#2b1910");
    rect(c, x, y - 15, 1, 15, "#8f5938");
    rect(c, x - 7, y - 15, 15, 7, "#2b1910");
    rect(c, x - 6, y - 14, 13, 5, "#d6b88d");
    rect(c, x - 4, y - 12, 8, 1, "#543018");
  }

  function drawCottage(c, x, y, roofType = "red", lightsOut, chimneysOut) {
    c = propCtx(x - 10, y - 6, x + 98, y + 84, y + 72, true);
    const W = 86,
      wallTop = y + 32,
      wallH = 38,
      baseY = wallTop + wallH;
    shadowEllipse(c, x + W / 2 + 2, baseY + 2, W / 2 + 6, 9, 0.24);
    rect(c, x + 2, baseY - 6, W - 4, 8, "#292524");
    rect(c, x + 3, baseY - 5, W - 6, 6, "#8c8780");
    for (let sx = 4; sx < W - 8; sx += 10) rect(c, x + sx, baseY - 4, 8, 4, sx % 20 === 4 ? "#a39e96" : "#78736c");
    rect(c, x + 3, wallTop, W - 6, wallH - 5, "#2b1d14");
    rect(c, x + 4, wallTop + 1, W - 8, wallH - 7, "#f0e2c8");
    rect(c, x + W - 22, wallTop + 1, 18, wallH - 7, "#d9c5a5");
    rect(c, x + 4, wallTop + 1, 4, wallH - 7, "#6e4226");
    rect(c, x + W - 8, wallTop + 1, 4, wallH - 7, "#54321c");
    rect(c, x + 4, wallTop + 1, W - 8, 3, "#5e3820");
    const dx = Math.round(x + W / 2 - 10),
      dy = baseY - 26;
    rect(c, dx - 2, dy - 2, 24, 28, "#291a12");
    rect(c, dx, dy, 20, 26, "#6b3e22");
    rect(c, dx + 2, dy + 2, 16, 24, "#8c5430");
    rect(c, dx + 4, dy + 4, 12, 20, "#9e623a");
    rect(c, dx + 8, dy + 2, 1, 24, "#63381d");
    rect(c, dx + 12, dy + 2, 1, 24, "#63381d");
    rect(c, dx + 15, dy + 14, 2, 2, "#fde047");
    rect(c, dx - 2, baseY + 1, 24, 3, "#a8a29e");
    rect(c, dx - 1, baseY + 2, 22, 2, "#d6d3d1");

    const drawWin = (wx, wy) => {
      rect(c, wx - 2, wy - 2, 18, 16, "#291a12");
      rect(c, wx - 1, wy - 1, 16, 14, "#6b3e22");
      rect(c, wx, wy, 14, 12, "#fbbf24");
      rect(c, wx + 1, wy + 1, 5, 4, "#fef9c3");
      rect(c, wx + 6, wy, 2, 12, "#5c341a");
      rect(c, wx, wy + 5, 14, 2, "#5c341a");
      rect(c, wx - 2, wy + 12, 18, 4, "#291a12");
      rect(c, wx - 1, wy + 12, 16, 3, "#784421");
      rect(c, wx + 1, wy + 10, 3, 2, "#4ade80");
      rect(c, wx + 5, wy + 10, 3, 2, "#f472b6");
      rect(c, wx + 9, wy + 10, 3, 2, "#fde047");
      rect(c, wx + 12, wy + 10, 2, 2, "#4ade80");
      if (lightsOut) lightsOut.push({ x: (wx + 7) * 3, y: (wy + 6) * 3, r: 58, color: "253, 224, 71" });
    };
    drawWin(x + 12, wallTop + 10);
    drawWin(x + W - 26, wallTop + 10);
    const cx = x + W - 22,
      cy = y + 2;
    rect(c, cx, cy, 12, 22, "#291a12");
    rect(c, cx + 1, cy + 1, 10, 20, "#8f8177");
    rect(c, cx + 7, cy + 1, 4, 20, "#6e6158");
    rect(c, cx - 1, cy - 1, 14, 4, "#291a12");
    rect(c, cx, cy, 12, 2, "#b5a69b");
    if (chimneysOut) chimneysOut.push({ x: (cx + 6) * 3, y: cy * 3 });

    const rOut = "#211515",
      rDark = roofType === "blue" ? "#1d406b" : "#8a2c24",
      rMid = roofType === "blue" ? "#2e629c" : "#bf4b3b",
      rHi = roofType === "blue" ? "#4c8cc9" : "#de6c54";
    for (let row = 0; row < 34; row++) {
      const halfSpan = Math.round(14 + (row / 33) * (W / 2 - 10)),
        rx = Math.round(x + W / 2 - halfSpan),
        rw = halfSpan * 2,
        ry = y + row;
      rect(c, rx - 2, ry, rw + 4, 1, rOut);
      rect(c, rx, ry, rw, 1, row % 5 === 0 ? rDark : row % 5 === 1 ? rHi : rMid);
      for (let tx = 4; tx < rw - 4; tx += 7) if (row % 5 === 0) rect(c, rx + tx, ry, 2, 1, "#2a1818");
      rect(c, Math.round(x + W / 2 + halfSpan * 0.45), ry, Math.round(halfSpan * 0.55), 1, rDark);
    }
    rect(c, Math.round(x + W / 2 - 16), y - 2, 32, 4, rOut);
    rect(c, Math.round(x + W / 2 - 15), y - 1, 30, 2, rHi);
    rect(c, x - 3, y + 33, W + 6, 3, rOut);
    rect(c, x - 2, y + 34, W + 4, 1, rDark);
    if (activeObstacles) activeObstacles.rects.push({ x1: x + 2, y1: y + 34, x2: x + W - 2, y2: baseY + 2 });
  }

  function drawMarketStall(c, x, y, stripeCol = "#dc2626") {
    c = propCtx(x - 6, y - 2, x + 66, y + 45, y + 36, true);
    const W = 58;
    shadowEllipse(c, x + W / 2, y + 36, W / 2 + 3, 7, 0.25);
    rect(c, x + 3, y + 10, 4, 26, "#2b1910");
    rect(c, x + 4, y + 11, 2, 24, "#854d27");
    rect(c, x + W - 7, y + 10, 4, 26, "#2b1910");
    rect(c, x + W - 6, y + 11, 2, 24, "#6b3e1f");
    rect(c, x + 1, y + 22, W - 2, 14, "#2b1910");
    rect(c, x + 2, y + 23, W - 4, 12, "#9c6234");
    rect(c, x + 2, y + 23, W - 4, 3, "#c98f55");
    rect(c, x + 2, y + 31, W - 4, 4, "#754724");
    rect(c, x + 8, y + 18, 6, 5, "#0284c7");
    rect(c, x + 18, y + 19, 5, 4, "#dc2626");
    rect(c, x + 27, y + 17, 7, 6, "#d97706");
    rect(c, x + 39, y + 18, 6, 5, "#16a34a");
    rect(c, x - 2, y + 1, W + 4, 14, "#211414");
    for (let sx = 0; sx < W + 2; sx++) {
      const stripe = Math.floor(sx / 6) % 2 === 0;
      rect(c, x - 1 + sx, y + 2, 1, 9, stripe ? stripeCol : "#f8fafc");
      rect(c, x - 1 + sx, y + 11, 1, 3, stripe ? "#7f1d1d" : "#cbd5e1");
    }
    if (activeObstacles) activeObstacles.rects.push({ x1: x + 1, y1: y + 22, x2: x + W - 1, y2: y + 36 });
  }

  function drawLantern(c, x, y, lightsOut, col = "253, 224, 71") {
    c = propCtx(x - 8, y - 24, x + 9, y + 5, y + 1);
    const bulb = col === "56, 189, 248" ? "#7dd3fc" : "#fde047";
    shadowEllipse(c, x, y + 1, 5, 2, 0.26);
    rect(c, x - 1, y - 20, 3, 21, "#1e2430");
    rect(c, x, y - 19, 1, 19, "#475569");
    rect(c, x - 3, y - 22, 7, 3, "#1e2430");
    rect(c, x - 2, y - 19, 5, 4, bulb);
    rect(c, x - 1, y - 18, 3, 2, "#fffbeb");
    if (lightsOut) lightsOut.push({ x: x * 3, y: (y - 17) * 3, r: 78, color: col });
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 1, r: 3.0 });
  }

  function drawFountain(c, cx, cy) {
    c = propCtx(cx - 32, cy - 26, cx + 33, cy + 22, cy + 1);
    activeProps[activeProps.length - 1].fx = drawFountainRipple;
    shadowEllipse(c, cx, cy + 5, 29, 14, 0.22);
    ellipse(c, cx, cy + 2, 26, 14, "#3c4654");
    ellipse(c, cx, cy, 25, 13, "#b4bcc7");
    ellipse(c, cx, cy - 1, 22, 11, "#cbd5e1");
    ellipse(c, cx, cy, 18, 9, "#2991b0");
    ellipse(c, cx, cy - 1, 15, 7, "#5ecceb");
    rect(c, cx - 5, cy - 15, 10, 16, "#3c4654");
    rect(c, cx - 4, cy - 14, 8, 14, "#cbd5e1");
    ellipse(c, cx, cy - 13, 9, 4, "#3c4654");
    ellipse(c, cx, cy - 14, 8, 3.5, "#e2e8f0");
    ellipse(c, cx, cy - 15, 5.5, 2, "#67d5e8");
    rect(c, cx - 2, cy - 22, 4, 8, "#38bdf8");
    rect(c, cx - 1, cy - 22, 2, 6, "#e0f2fe");
    if (activeObstacles) activeObstacles.ellipses.push({ x: cx, y: cy + 1, rx: 26, ry: 13 });
  }

  function drawAngledBridge(c, x1, y1, x2, y2, halfWidth) {
    const ang = Math.atan2(y2 - y1, x2 - x1),
      len = Math.hypot(x2 - x1, y2 - y1);
    c.save();
    c.translate(Math.round((x1 + x2) / 2), Math.round((y1 + y2) / 2));
    c.rotate(ang);
    rect(c, -len / 2 - 2, -halfWidth + 4, len + 4, halfWidth * 2, "rgba(12,36,48,0.3)");
    rect(c, -len / 2 - 2, -halfWidth - 2, len + 4, halfWidth * 2 + 4, "#2b1910");
    for (let px = -len / 2; px <= len / 2; px += 4) {
      rect(c, px, -halfWidth, 3, halfWidth * 2, Math.floor(px / 4) % 2 === 0 ? "#a87040" : "#945f34");
      rect(c, px, -halfWidth, 3, 2, "#c78e58");
    }
    rect(c, -len / 2 - 2, -halfWidth - 3, len + 4, 2, "#6b3e1f");
    rect(c, -len / 2 - 2, halfWidth + 1, len + 4, 2, "#543018");
    c.restore();
    if (activeObstacles) activeObstacles.bridges.push({ x1, y1, x2, y2, hw: halfWidth });
  }

  function drawFenceSegment(c, x1, y1, x2, y2) {
    c = propCtx(Math.min(x1, x2) - 4, Math.min(y1, y2) - 12, Math.max(x1, x2) + 5, Math.max(y1, y2) + 4, Math.max(y1, y2));
    const len = Math.hypot(x2 - x1, y2 - y1),
      posts = Math.max(2, Math.round(len / 14));
    for (let s = 0; s <= len; s++) {
      const px = Math.round(x1 + ((x2 - x1) * s) / len),
        py = Math.round(y1 + ((y2 - y1) * s) / len);
      rect(c, px, py - 6, 1, 2, "#9c663b");
      rect(c, px, py - 3, 1, 1, "#704524");
    }
    for (let i = 0; i <= posts; i++) {
      const px = Math.round(x1 + ((x2 - x1) * i) / posts),
        py = Math.round(y1 + ((y2 - y1) * i) / posts);
      rect(c, px - 1, py - 9, 3, 10, "#2b1910");
      rect(c, px, py - 8, 1, 8, "#b07645");
    }
    if (activeObstacles) activeObstacles.segs.push({ x1, y1, x2, y2, r: 3.5 });
  }

  function drawFlowerPatch(c, x, y, col, seed) {
    const rng = mulberry32(seed),
      n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      const fx = x + Math.round((rng() - 0.5) * 9),
        fy = y + Math.round((rng() - 0.5) * 6);
      rect(c, fx, fy + 1, 1, 2, "#2f6e38");
      rect(c, fx, fy, 2, 2, col);
      rect(c, fx, fy, 1, 1, "#fffbeb");
    }
  }
  function drawGrassTuft(c, x, y, col1 = "#3f7d3a", col2 = "#498f42") {
    rect(c, x, y, 1, 2, col1);
    rect(c, x + 2, y - 1, 1, 3, col2);
    rect(c, x + 4, y, 1, 2, col1);
  }
  function drawSmallPebble(c, x, y, dark = "#7c858e", light = "#aeb6bd") {
    rect(c, x, y, 4, 2, dark);
    rect(c, x + 1, y, 2, 1, light);
  }

  // ===== ตัวช่วยตรวจพื้นที่ห้ามวางของ (กันบังจุดเกิด/จุดวาป) =====
  function isClearOfWarpsAndSpawn(gx, gy, mapData, pad = 54) {
    if (mapData) {
      if (Math.hypot(gx - (mapData.spawn_x + 42) / 3, gy - (mapData.spawn_y + 76) / 3) < pad) return false;
      for (const w of mapData.warps || []) {
        if (Math.hypot(gx - w.x / 3, gy - w.y / 3) < pad) return false;
      }
    }
    return true;
  }

  // ===== แมพเมือง (จัตุรัส 2400x2400 -> 800x800 grid) =====
  function buildTown(c, imgData, GW, GH) {
    const d = imgData.data,
      rng = mulberry32(2028);
    // เลื่อนหมู่บ้านเดิมลงมากลางแมพ (ox=-27, oy=160 -> จัตุรัสน้ำพุอยู่ 400, 392)
    const ox = -27,
      oy = 160;
    const cx = 400,
      cy = 400;
    animData = { id: "town", theme: "town", ripples: [], lights: [], chimneys: [], sparkles: [], fountain: { x: cx * 3, y: 392 * 3 } };

    const paths = [
      [[0, cy], [cx - 80, cy], [cx + 80, cy], [GW, cy]],
      [[cx, 0], [cx, cy - 45]],
      [[cx, cy + 45], [cx, GH]],
      [[100 + ox, 86 + oy], [100 + ox, cy]],
      [[223 + ox, 178 + oy], [223 + ox, cy]],
      [[597 + ox, 178 + oy], [597 + ox, cy]],
      [[219 + ox, 356 + oy], [219 + ox, cy]],
      [[623 + ox, 356 + oy], [623 + ox, cy]],
      [[623 + ox, 356 + oy], [685 + ox, 378 + oy], [740 + ox, 404 + oy], [794 + ox, 448 + oy]],
      // ถนนสวนใต้ไปบ่อน้ำ
      [[cx, 660], [220, 660]],
    ];
    const river = [
      [640 + ox, 495 + oy],
      [708 + ox, 425 + oy],
      [774 + ox, 365 + oy],
      [872 + ox, 314 + oy],
    ];
    activeObstacles.rivers.push({ pts: river, r: 17.5 });

    // บ่อน้ำสวนใต้ (ซ้ายล่าง)
    const pond = { x: 220, y: 682, rx: 48, ry: 28 };
    activeObstacles.ellipses.push({ x: pond.x, y: pond.y, rx: pond.rx - 3, ry: pond.ry - 3 });

    const isOnPath = (x, y) => {
      for (const p of paths) if (distToPolyline(x, y, p) < 18) return true;
      if (Math.hypot((x - cx) / 86, (y - cy) / 48) <= 1.08) return true;
      if (Math.hypot((x - pond.x) / (pond.rx + 14), (y - pond.y) / (pond.ry + 14)) <= 1.0) return true;
      return false;
    };

    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const n1 = valueNoise(x, y, 28, 11),
          n2 = valueNoise(x, y, 9, 23),
          h = hash2(x, y, 31),
          bay = BAYER4[y & 3][x & 3] / 16;
        const gIdx = n1 * 0.7 + n2 * 0.3 + (bay - 0.5) * 0.06;
        let col = gIdx < 0.36 ? "#518e48" : gIdx < 0.65 ? "#5c9e4f" : "#6ab057";

        const dRiv = distToPolyline(x, y, river);
        const dPond = Math.hypot((x - pond.x) / pond.rx, (y - pond.y) / pond.ry);

        if (dRiv < 24 + (n2 - 0.5) * 3) {
          if (dRiv < 11) col = "#2682a1";
          else if (dRiv < 16) col = "#38a3c2";
          else if (dRiv < 18) col = "#7adbf0";
          else if (dRiv < 19.5) col = "#295561";
          else col = n2 > 0.5 ? "#d8ba88" : "#c7a875";
          if (dRiv < 13 && h > 0.994) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
        } else if (dPond < 1.16 + (n2 - 0.5) * 0.08) {
          if (dPond < 0.66) col = "#2682a1";
          else if (dPond < 0.88) col = "#38a3c2";
          else if (dPond < 0.97) col = "#7adbf0";
          else if (dPond < 1.03) col = "#295561";
          else col = n2 > 0.5 ? "#d8ba88" : "#c7a875";
          if (dPond < 0.78 && h > 0.994) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
        } else {
          let dPath = 1e9;
          for (const p of paths) dPath = Math.min(dPath, distToPolyline(x, y, p));
          if (dPath < 12.5 + (n2 - 0.5) * 1.8) {
            if (dPath > 10.6) col = "#b5925d";
            else col = n2 > 0.48 ? "#dfc18d" : "#d4b27c";
            if (h > 0.96) col = "#c29e68";
          }
          const plazaDist = Math.hypot((x - cx) / 76, (y - cy) / 42);
          if (plazaDist <= 1.0) {
            const tx = Math.floor(x / 10),
              ty = Math.floor(y / 8),
              lx = x % 10,
              ly = y % 8;
            if (plazaDist > 0.94) col = "#8792a1";
            else if (lx === 0 || ly === 0) col = "#9aa4b2";
            else {
              const t = hash2(tx, ty, 91);
              col = t < 0.4 ? "#bcc4cf" : t < 0.8 ? "#c8cfd9" : "#b0b8c4";
              if (ly === 1 && lx < 8) col = "#d8dde6";
            }
          }
        }
        const [r, g, b] = hexToRgb(col);
        setPx(d, GW, GH, x, y, r, g, b);
      }
    }
    c.putImageData(imgData, 0, 0);

    // สะพาน & รั้วเดิม
    drawAngledBridge(c, 720 + ox, 384 + oy, 760 + ox, 424 + oy, 12);
    drawFenceSegment(c, 32, 198 + oy, 80 + ox, 198 + oy);
    drawFenceSegment(c, 120 + ox, 198 + oy, 166 + ox, 198 + oy);
    drawFenceSegment(c, 36, 286 + oy, 166 + ox, 286 + oy);
    drawFenceSegment(c, 476 + ox, 314 + oy, 568 + ox, 314 + oy);

    // บ้าน 4 หลัง + ร้านตลาด 2 ร้าน + ลังไม้
    drawCottage(c, 180 + ox, 110 + oy, "red", animData.lights, animData.chimneys);
    drawCottage(c, 554 + ox, 110 + oy, "blue", animData.lights, animData.chimneys);
    drawCottage(c, 176 + ox, 290 + oy, "blue", animData.lights, animData.chimneys);
    drawCottage(c, 580 + ox, 290 + oy, "red", animData.lights, animData.chimneys);
    drawMarketStall(c, 296 + ox, 172 + oy, "#dc2626");
    drawMarketStall(c, 488 + ox, 172 + oy, "#0284c7");
    drawCrates(c, 256, 354);
    drawCrates(c, 526, 354);

    // ประตูดันเจียนหน้าบ้านแดงฝั่งขวาล่าง (ต้องตรงกับ gateX/gateY ใน Server/dungeon.go)
    drawSignpost(c, 626, 540);
    drawSignpost(c, 162, 540); // ประตู Survivor หน้าบ้านฟ้าฝั่งซ้าย

    // น้ำพุ & โคมไฟ
    drawFountain(c, cx, 392);
    drawLantern(c, 352 + ox, 212 + oy, animData.lights);
    drawLantern(c, 502 + ox, 212 + oy, animData.lights);
    drawLantern(c, 352 + ox, 276 + oy, animData.lights);
    drawLantern(c, 502 + ox, 276 + oy, animData.lights);
    drawLantern(c, 124 + ox, 224 + oy, animData.lights);
    drawLantern(c, 678 + ox, 224 + oy, animData.lights);

    // ซุ้มประตูเหนือไปทุ่งหิมะ + โคมไฟฟ้า
    drawArchPillar(c, cx - 32, 68, "ice", animData.lights);
    drawArchPillar(c, cx + 32, 68, "ice", animData.lights);
    drawSignpost(c, cx + 48, 86);
    drawLantern(c, cx - 24, 150, animData.lights, "56, 189, 248");
    drawLantern(c, cx + 24, 150, animData.lights, "56, 189, 248");

    // สวนเหนือ (ม้านั่ง, บ่อน้ำอธิษฐาน)
    drawWell(c, 184, 148);
    drawBench(c, 342, 184);
    drawBench(c, 458, 184);
    drawSignpost(c, 742, 378); // ป้ายไปทุ่งหญ้า

    // สวนใต้ (ม้านั่งรอบบ่อน้ำ, โคมไฟ, โขดหิน)
    drawBench(c, 342, 620);
    drawBench(c, 458, 620);
    drawLantern(c, cx - 24, 650, animData.lights);
    drawLantern(c, cx + 24, 650, animData.lights);
    drawBoulder(c, 166, 676, "moss");
    drawBoulder(c, 282, 704, "stone");
    drawCrates(c, 616, 154);
    drawSignpost(c, 280, 646);

    // พุ่มไม้
    [
      [141, 340, "#f472b6"], [251, 340, "#fde047"], [515, 340, "#f8fafc"], [625, 340, "#fde047"],
      [137, 520, "#fde047"], [651, 520, "#f472b6"],
      [250, 128, "#f472b6"], [550, 128, "#bae6fd"], [310, 120, "#fde047"], [490, 120, "#f472b6"],
      [130, 645, "#f472b6"], [300, 728, "#fde047"], [490, 700, "#bae6fd"],
    ].forEach(([bx, by, fc]) => drawBush(c, bx, by, fc));

    // ต้นไม้เมืองเดิม + สวนเหนือ + สวนใต้
    const townTrees = [
      // โซนกลางหมู่บ้าน (เลื่อน ox, oy แล้ว)
      [50, 222, "sakura"], [121, 226, "round"], [48, 306, "pine"], [125, 308, "sakura"],
      [50, 498, "round"], [91, 558, "pine"], [269, 246, "autumn"], [351, 234, "sakura"],
      [449, 234, "round"], [507, 244, "pine"], [649, 248, "sakura"], [731, 278, "round"],
      [756, 236, "pine"], [755, 354, "autumn"], [697, 360, "sakura"], [293, 494, "round"],
      [325, 552, "sakura"], [479, 518, "pine"], [509, 572, "round"], [675, 466, "autumn"],
      [756, 446, "round"], [758, 594, "pine"], [245, 604, "autumn"], [56, 598, "sakura"],
      [239, 372, "round"], [452, 318, "sakura"], [295, 436, "pine"], [509, 436, "round"],
      [635, 596, "round"], [355, 602, "pine"],
      // สวนเหนือ (ขนาบถนนไปทุ่งหิมะ)
      [72, 68, "pine"], [144, 72, "sakura"], [240, 74, "autumn"], [310, 68, "sakura"],
      [490, 68, "sakura"], [570, 78, "round"], [660, 74, "pine"], [742, 86, "autumn"],
      [88, 152, "round"], [274, 160, "pine"], [564, 158, "sakura"], [708, 162, "round"],
      // สวนใต้
      [66, 720, "pine"], [142, 748, "sakura"], [322, 742, "autumn"], [478, 744, "round"],
      [564, 726, "pine"], [652, 738, "sakura"], [736, 722, "round"], [526, 650, "autumn"],
      [600, 708, "pine"], [734, 652, "sakura"],
    ];
    townTrees.forEach(([tx, ty, kind]) => registerTree(tx, ty, kind));

    // NPC ไกด์วาร์ปยืนข้างน้ำพุกลางเมือง
    activeNpcs.push({
      id: "warp_keeper",
      name: "ไกด์มิลิน",
      badge: "วาร์ปไปแมพอื่น",
      x: 442 * 3,
      footY: 414 * 3,
      hair: "ribbon_pony",
      hair_color: "#f5e1a4",
      clothes: "outfit_seifuku",
      weapon: "",
      eye_style: "starry",
      eye_color: "#38bdf8",
    });

    for (let i = 0; i < 150; i++) {
      const fx = 24 + Math.floor(rng() * (GW - 48)),
        fy = 24 + Math.floor(rng() * (GH - 48));
      if (isOnPath(fx, fy) || distToPolyline(fx, fy, river) < 28) continue;
      if (i < 65) drawGrassTuft(c, fx, fy);
      else drawFlowerPatch(c, fx, fy, ["#fffbeb", "#fde047", "#f9a8d4", "#bae6fd"][i % 4], 400 + i);
    }
  }

  // ===== ธีมแมพป่า/สนาม =====
  const THEMES = {
    arena: {
      ground: ["#1e1b2e", "#28223d", "#332a4f", "#3f3361"],
      path: ["#3b3355", "#564b75", "#6d5f94"],
      trees: ["crystal_tree", "dead_tree"],
      boulder: "stone",
      tuft: null,
      pebble: ["#1e1b2e", "#6d5f94"],
      flowers: null,
    },
    grass: {
      ground: ["#498741", "#569c49", "#66af53", "#77bf5f"],
      path: ["#b5925d", "#d4b27c", "#dfc18d"],
      trees: ["round", "pine", "round", "autumn", "sakura", "pine"],
      boulder: "stone",
      tuft: ["#3f7d3a", "#498f42"],
      pebble: ["#7c858e", "#aeb6bd"],
      flowers: ["#fffbeb", "#fde047", "#f9a8d4", "#bae6fd"],
    },
    forest: {
      ground: ["#24503a", "#2d6144", "#38724c", "#458456"],
      path: ["#4d4035", "#695544", "#7a6350"],
      trees: ["pine", "pine", "round"],
      boulder: "moss",
      tuft: ["#1d402f", "#2f6b47"],
      pebble: ["#475569", "#64748b"],
      flowers: ["#a7f3d0", "#67e8f9", "#fef08a", "#fbcfe8"],
    },
    volcano: {
      ground: ["#2b2023", "#3a2a2b", "#4a3432", "#6b3a2c"],
      path: ["#261d1c", "#423330", "#54403b"],
      trees: ["dead_tree", "dead_tree", "autumn"],
      boulder: "lava",
      tuft: null,
      pebble: ["#1f181a", "#524142"],
      flowers: null,
    },
    snow: {
      ground: ["#cbd5e1", "#dbeafe", "#e8f2fc", "#f4f9ff"],
      path: ["#94a3b8", "#b4c6dc", "#cbd8e8"],
      trees: ["snow_pine", "snow_pine", "snow_pine"],
      boulder: "ice",
      tuft: ["#93c5fd", "#bfdbfe"],
      pebble: ["#64748b", "#94a3b8"],
      flowers: ["#e0f2fe", "#bae6fd", "#f8fafc"],
    },
    talad: { ground: ["#346b31", "#43853c", "#579e47", "#73b556"], path: ["#6b4528", "#9c6c3f", "#c99a64"], trees: ["round"], boulder: "moss", tuft: null, pebble: ["#6b4a2b", "#d6b98c"], flowers: null },
    ayutthaya: { ground: ["#4f5d2c", "#667336", "#80883f", "#9e9c4c"], path: ["#6e442c", "#9c6a44", "#c79a66"], trees: ["round"], boulder: "moss", tuft: null, pebble: ["#7a3f2a", "#d9a07c"], flowers: null },
    glacier: {
      ground: ["#1e3a5f", "#254e7a", "#3b82a6", "#7dd3fc"],
      path: ["#1e293b", "#33557a", "#5282ad"],
      trees: ["crystal_tree", "snow_pine", "crystal_tree"],
      boulder: "ice",
      tuft: null,
      pebble: ["#1e3a5f", "#7dd3fc"],
      flowers: null,
    },
  };

  function buildField(c, imgData, GW, GH, mapData) {
    const themeName = mapData.theme || "grass";
    const theme = THEMES[themeName] || THEMES.grass;
    const seedMap = { arena: 5511, grass: 9955, forest: 4412, volcano: 6677, snow: 7788, glacier: 8899, talad: 3141, ayutthaya: 2569 };
    const d = imgData.data,
      rng = mulberry32(seedMap[themeName] || 9955);
    animData = { id: mapData.id, theme: themeName, ripples: [], lights: [], chimneys: [], sparkles: [], fountain: null };

    const warps = mapData.warps || [];
    const mainRoad =
      warps.length >= 2
        ? [
            [warps[0].x / 3, warps[0].y / 3],
            [GW / 2, GH / 2],
            [warps[1].x / 3, warps[1].y / 3],
          ]
        : warps.length === 1
          ? [
              [warps[0].x / 3, warps[0].y / 3],
              [GW / 2, GH / 2],
            ]
          : [];

    const pools = [];
    if (themeName === "grass") pools.push({ x: 220, y: 200, rx: 48, ry: 28, kind: "water" }, { x: 580, y: 600, rx: 44, ry: 26, kind: "water" });
    else if (themeName === "forest") pools.push({ x: 210, y: 600, rx: 50, ry: 30, kind: "water" }, { x: 590, y: 200, rx: 42, ry: 24, kind: "water" });
    else if (themeName === "volcano") pools.push({ x: 240, y: 220, rx: 52, ry: 30, kind: "lava" }, { x: 560, y: 580, rx: 56, ry: 34, kind: "lava" }, { x: 590, y: 210, rx: 40, ry: 22, kind: "lava" });
    else if (themeName === "snow") pools.push({ x: 200, y: 230, rx: 50, ry: 30, kind: "ice" }, { x: 600, y: 560, rx: 48, ry: 28, kind: "ice" });
    else if (themeName === "glacier") pools.push({ x: 200, y: 400, rx: 52, ry: 32, kind: "ice" }, { x: 600, y: 400, rx: 52, ry: 32, kind: "ice" });
    else if (themeName === "talad") pools.push({ x: 200, y: 400, rx: 105, ry: 50, kind: "water" }, { x: 600, y: 400, rx: 105, ry: 50, kind: "water" });
    else if (themeName === "ayutthaya") pools.push({ x: 190, y: 600, rx: 55, ry: 32, kind: "water" }, { x: 620, y: 420, rx: 50, ry: 30, kind: "water" });

    pools.forEach((p) => {
      activeObstacles.ellipses.push({ x: p.x, y: p.y, rx: p.rx - 4, ry: p.ry - 4 });
    });

    const isOnPool = (x, y, pad = 16) => pools.some((p) => Math.hypot((x - p.x) / (p.rx + pad), (y - p.y) / (p.ry + pad)) <= 1.0);
    const isOnRoad = (x, y, w = 24) => mainRoad.length >= 2 && distToPolyline(x, y, mainRoad) < w;

    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const n1 = valueNoise(x, y, 48, 5),
          n2 = valueNoise(x, y, 16, 19),
          n3 = valueNoise(x, y, 6, 41),
          h = hash2(x, y, 57),
          bay = BAYER4[y & 3][x & 3] / 16;
        const cx = (x - GW / 2) / (GW * 0.55),
          cy = (y - GH / 2) / (GH * 0.58),
          centerGlow = Math.max(0, 1 - (cx * cx + cy * cy)) * 0.14;
        const v = n1 * 0.62 + n2 * 0.28 + n3 * 0.1 + centerGlow + (bay - 0.5) * 0.045;
        let col = theme.ground[v < 0.34 ? 0 : v < 0.56 ? 1 : v < 0.78 ? 2 : 3];

        // ลานประลองวงกลมกลางแมพ boss_arena
        if (themeName === "arena") {
          const ad = Math.hypot((x - GW / 2) / 210, (y - GH / 2) / 210);
          if (ad < 1.0) {
            if (ad > 0.96 || (ad > 0.62 && ad < 0.645)) col = "#facc15";
            else if (ad > 0.92) col = "#6d28d9";
            else if ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0) col = "#382f57";
            else col = "#2e2747";
          } else if (isOnRoad(x, y, 22)) {
            col = n2 > 0.5 ? "#564b75" : "#443a61";
          }
          if (ad < 0.98 && h > 0.9985) animData.sparkles.push({ x: x * 3, y: y * 3, phase: h * 10 });
          const [r, g, b] = hexToRgb(col);
          setPx(d, GW, GH, x, y, r, g, b);
          continue;
        }

        let hitPool = null;
        let minD = 99;
        for (const p of pools) {
          const dp = Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry);
          if (dp < minD) {
            minD = dp;
            hitPool = p;
          }
        }
        if (hitPool && minD < 1.15 + (n2 - 0.5) * 0.12) {
          if (hitPool.kind === "lava") {
            if (minD < 0.55) col = "#facc15";
            else if (minD < 0.82) col = "#f97316";
            else if (minD < 0.96) col = "#dc2626";
            else if (minD < 1.04) col = "#450a0a";
            else col = "#1f1515";
            if (minD < 0.78 && h > 0.996) animData.lights.push({ x: x * 3, y: y * 3, r: 62, color: "249, 115, 22" });
          } else if (hitPool.kind === "ice") {
            if (minD < 0.75) col = (x + y) % 24 < 3 ? "#e0f2fe" : "#7dd3fc";
            else if (minD < 0.96) col = "#38bdf8";
            else if (minD < 1.04) col = "#0284c7";
            else col = themeName === "glacier" ? "#bae6fd" : "#e2e8f0";
            if (minD < 0.82 && h > 0.995) animData.sparkles.push({ x: x * 3, y: y * 3, phase: h * 8 });
          } else if (themeName === "ayutthaya") {
            if (minD < 0.66) col = "#0e4c5c";
            else if (minD < 0.86) col = "#187280";
            else if (minD < 0.96) col = "#2c9aa6";
            else if (minD < 1.03) col = "#2d1e18";
            else col = n2 > 0.5 ? "#d4b27d" : "#b08b57";
            if (minD < 0.78 && h > 0.995) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
          } else if (themeName === "talad") {
            if (minD < 0.66) col = "#125c6e";
            else if (minD < 0.86) col = "#1c8091";
            else if (minD < 0.96) col = "#35abc0";
            else if (minD < 1.03) col = "#2b3822";
            else col = n2 > 0.5 ? "#b58d58" : "#8f6b3e";
            if (minD < 0.78 && h > 0.995) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
          } else {
            if (minD < 0.66) col = "#2682a1";
            else if (minD < 0.88) col = "#38a3c2";
            else if (minD < 0.97) col = "#7adbf0";
            else if (minD < 1.03) col = "#295561";
            else col = n2 > 0.5 ? "#d8ba88" : "#c7a875";
            if (minD < 0.78 && h > 0.995) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
          }
        } else if (themeName === "ayutthaya" && (isOnRoad(x, y, 22) || Math.hypot((x - 400) / 138, (y - 380) / 120) < 1 || (Math.abs(x - 400) < 18 && y >= 400 && y < 740))) {
          // ถนนศิลาแลง + ลานวัดวงกลมอยุธยา
          const row = Math.floor(y / 10),
            ox = (row & 1) * 7;
          const lx = (x + ox) % 14,
            ly = y % 10;
          if (lx === 0 || ly === 0) col = h > 0.72 ? "#5a7031" : "#5e3c26";
          else if (lx === 1 || ly === 1) col = "#d9ba86";
          else col = hash2(Math.floor((x + ox) / 14), row, 88) > 0.55 ? "#c9a46d" : "#b38955";
          if (h < 0.04) col = "#633a24";
        } else if (themeName === "talad" && isOnRoad(x, y, 20)) {
          // ทางเดินไม้ริมคลองตลาดน้ำ
          if (Math.abs(x - 400) >= 18) col = "#402514";
          else if (y % 6 === 0) col = "#5c361d";
          else if (y % 6 === 1) col = "#cc9962";
          else col = Math.floor(y / 6) % 2 === 0 ? "#9e6b3d" : "#8c5c33";
        } else if (isOnRoad(x, y, 16 + (n2 - 0.5) * 3)) {
          const dr = distToPolyline(x, y, mainRoad);
          col = dr > 13 ? theme.path[0] : n2 > 0.5 ? theme.path[2] : theme.path[1];
          if (h > 0.965) col = theme.path[0];
        } else if (themeName === "volcano" && n3 > 0.88 && v > 0.6) {
          col = n3 > 0.93 ? "#f97316" : "#991b1b";
        } else if (themeName === "glacier" && h > 0.9985) {
          animData.sparkles.push({ x: x * 3, y: y * 3, phase: h * 10 });
        }

        const [r, g, b] = hexToRgb(col);
        setPx(d, GW, GH, x, y, r, g, b);
      }
    }
    c.putImageData(imgData, 0, 0);

    for (let i = 0; i < 240; i++) {
      const fx = 24 + Math.floor(rng() * (GW - 48)),
        fy = 24 + Math.floor(rng() * (GH - 48));
      if (isOnPool(fx, fy, 12) || isOnRoad(fx, fy, 22)) continue;
      if (themeName === "ayutthaya" && Math.hypot((fx - 400) / 155, (fy - 380) / 135) < 1) continue;
      if (theme.tuft && i < 110) drawGrassTuft(c, fx, fy, theme.tuft[0], theme.tuft[1]);
      else if (i < 160) drawSmallPebble(c, fx, fy, theme.pebble[0], theme.pebble[1]);
      else if (theme.flowers) drawFlowerPatch(c, fx, fy, theme.flowers[i % theme.flowers.length], 700 + i);
    }

    if (themeName === "arena") {
      drawArchPillar(c, 220, 220, "stone", animData.lights);
      drawArchPillar(c, 580, 220, "stone", animData.lights);
      drawArchPillar(c, 220, 580, "stone", animData.lights);
      drawArchPillar(c, 580, 580, "stone", animData.lights);
      drawCampfire(c, 280, 280, animData.lights, animData.chimneys);
      drawCampfire(c, 520, 280, animData.lights, animData.chimneys);
      drawCampfire(c, 280, 520, animData.lights, animData.chimneys);
      drawCampfire(c, 520, 520, animData.lights, animData.chimneys);
      drawSignpost(c, 728, 376);
      [[100, 120], [120, 680], [680, 120], [680, 680]].forEach(([x, y]) => drawCrystalCluster(c, x, y, animData.lights));
      [[60, 80], [160, 60], [640, 60], [740, 80], [60, 720], [160, 740], [640, 740], [740, 720], [60, 280], [60, 520], [740, 280], [740, 520]].forEach(([tx, ty], i) => {
        if (isClearOfWarpsAndSpawn(tx, ty, mapData, 54)) registerTree(tx, ty, i % 2 === 0 ? "crystal_tree" : "dead_tree");
      });
      return;
    }

    if (themeName === "grass") {
      drawCampfire(c, 400, 390, animData.lights, animData.chimneys);
      drawTent(c, 360, 372);
      drawCrates(c, 446, 376);
      drawSignpost(c, 74, 378);
      drawSignpost(c, 728, 378);
      drawFenceSegment(c, 150, 290, 250, 290);
      drawFenceSegment(c, 550, 510, 650, 510);
      [[170, 560], [640, 240], [320, 670], [490, 140], [110, 180], [690, 620]].forEach(([x, y]) => drawBoulder(c, x, y, "stone"));
    } else if (themeName === "forest") {
      drawLantern(c, 400, 370, animData.lights);
      drawLantern(c, 160, 380, animData.lights);
      drawLantern(c, 640, 380, animData.lights);
      drawSignpost(c, 74, 378);
      drawSignpost(c, 728, 378);
      [[300, 240], [520, 580], [140, 500], [660, 310]].forEach(([x, y]) => drawLog(c, x, y));
      [[180, 180], [620, 640], [440, 690], [340, 130]].forEach(([x, y]) => drawBoulder(c, x, y, "moss"));
      for (let i = 0; i < 28; i++) {
        const mx = 60 + Math.floor(rng() * (GW - 120)),
          my = 60 + Math.floor(rng() * (GH - 120));
        if (!isOnPool(mx, my, 16) && !isOnRoad(mx, my, 22)) drawMushroomCluster(c, mx, my, i % 2 === 0);
      }
    } else if (themeName === "volcano") {
      drawSignpost(c, 74, 378);
      [[170, 560], [640, 310], [380, 180], [450, 660], [120, 280], [700, 480], [320, 520], [510, 160]].forEach(([x, y]) => drawBoulder(c, x, y, "lava"));
      [[240, 220], [560, 580], [590, 210]].forEach(([x, y]) => animData.chimneys.push({ x: x * 3, y: y * 3 }));
      drawArchPillar(c, 370, 360, "stone", animData.lights);
      drawArchPillar(c, 430, 360, "stone", animData.lights);
    } else if (themeName === "snow") {
      drawCampfire(c, 420, 405, animData.lights, animData.chimneys);
      drawTent(c, 368, 396);
      drawSnowman(c, 466, 392);
      drawSnowman(c, 270, 580);
      drawSnowman(c, 540, 220);
      drawArchPillar(c, 368, 70, "ice", animData.lights);
      drawArchPillar(c, 432, 70, "ice", animData.lights);
      drawSignpost(c, 444, 720);
      drawSignpost(c, 448, 86);
      drawLantern(c, 366, 200, animData.lights, "56, 189, 248");
      drawLantern(c, 434, 200, animData.lights, "56, 189, 248");
      drawLantern(c, 366, 590, animData.lights, "56, 189, 248");
      drawLantern(c, 434, 590, animData.lights, "56, 189, 248");
      [[150, 520], [660, 300], [290, 160], [520, 660]].forEach(([x, y]) => drawBoulder(c, x, y, "ice"));
    } else if (themeName === "glacier") {
      drawCrystalCluster(c, 400, 300, animData.lights);
      drawArchPillar(c, 326, 280, "ice", animData.lights);
      drawArchPillar(c, 474, 280, "ice", animData.lights);
      drawArchPillar(c, 326, 440, "ice", animData.lights);
      drawArchPillar(c, 474, 440, "ice", animData.lights);
      drawCrystalCluster(c, 160, 160, animData.lights);
      drawCrystalCluster(c, 640, 160, animData.lights);
      drawCrystalCluster(c, 160, 620, animData.lights);
      drawCrystalCluster(c, 640, 620, animData.lights);
      drawCrystalCluster(c, 300, 600, animData.lights);
      drawCrystalCluster(c, 500, 600, animData.lights);
      drawBoulder(c, 280, 190, "ice");
      drawBoulder(c, 520, 190, "ice");
      drawSignpost(c, 444, 720);
    }

    if (window.PixelThai) window.PixelThai.draw(c, themeName, activeObstacles, animData.lights, animData.sparkles, propCtx);

    const kinds = theme.trees;
    const fieldTrees = [
      [48, 72], [136, 56], [244, 62], [326, 58], [478, 60], [568, 56], [666, 62], [750, 74],
      [54, 738], [148, 746], [258, 742], [330, 748], [476, 744], [564, 740], [660, 744], [748, 732],
      [46, 190], [48, 300], [50, 500], [46, 620],
      [754, 190], [752, 300], [752, 500], [756, 620],
      [140, 160], [290, 290], [520, 270], [670, 150],
      [130, 480], [280, 520], [520, 520], [670, 490],
      [210, 660], [600, 660], [160, 320], [640, 310],
      [350, 140], [460, 140], [340, 660], [470, 660],
      [120, 650], [680, 650], [120, 240], [680, 240],
    ];
    fieldTrees.forEach(([fx, fy], i) => {
      if (themeName === "talad" || themeName === "ayutthaya") return; // ใช้ต้นมะพร้าวแทน
      const tx = Math.round((fx * GW) / 800),
        ty = Math.round((fy * GH) / 800);
      if (isOnPool(tx, ty, 20) || isOnRoad(tx, ty, 32) || !isClearOfWarpsAndSpawn(tx, ty, mapData, 54)) return;
      registerTree(tx, ty, kinds[i % kinds.length]);
      if (i % 3 === 0 && themeName !== "volcano" && themeName !== "glacier" && themeName !== "snow") {
        drawBush(c, tx + 22, ty + 8, i % 2 === 0 ? "#fde047" : "#f9a8d4");
      }
    });
  }

  // สีผังใช้ร่วมกับภาพย่อหน้าต่างเลือกแมพ
  // ดันเจียน: วาดจากตาราง collision ที่เซิร์ฟเวอร์สุ่ม (1 ช่อง = 10px โลก)
  let dungeonInfo = null;
  const DUNGEON_COLORS = {
    stone: { floor: ["#8b8f9c", "#7f8390"], line: "#6b6f7c", face: "#4a4d5a", top: "#2e303a", edge: "#a9adba", void: "#17181f" },
    ice: { floor: ["#cfeaf7", "#bfe0f2"], line: "#9cc8e0", face: "#4f86b0", top: "#2f5a80", edge: "#e8f8ff", void: "#132638" },
    lava: { floor: ["#6e4a45", "#63413e"], line: "#4f302f", face: "#8f3b25", top: "#3a1c1b", edge: "#f97316", void: "#1c0c0c" },
    desert: { floor: ["#d9bd7e", "#ceb070"], line: "#b39459", face: "#8a6a3b", top: "#5c4526", edge: "#f3dca4", void: "#2b1f10" },
    swamp: { floor: ["#55705a", "#4c6652"], line: "#3d5443", face: "#2c4a52", top: "#1c3138", edge: "#7fb8a8", void: "#0b1a1c" },
    crimson: { floor: ["#7c5560", "#714c57"], line: "#5a3a45", face: "#8e1f35", top: "#44101d", edge: "#fb7185", void: "#1a060b" },
    night: { floor: ["#4a5078", "#42476c"], line: "#343859", face: "#232746", top: "#161a30", edge: "#a5b4fc", void: "#0a0b17" },
    forest: { floor: ["#7a9a58", "#6f8f50"], line: "#5d7a43", face: "#3f5a34", top: "#27402a", edge: "#a3c779", void: "#101d14" },
  };

  window.GameMapColors = DUNGEON_COLORS;

  function buildDungeon(c, imgData, GW, GH, mapData) {
    const d = imgData.data, grid = mapData.collision, col = DUNGEON_COLORS[mapData.dungeon.color] || DUNGEON_COLORS.stone;
    dungeonInfo = mapData.dungeon;
    animData = { id: mapData.id, theme: "dungeon", ripples: [], lights: [], chimneys: [], sparkles: [], fountain: null };
    const open = (x, y) => grid[Math.floor((y * 3) / 10)]?.[Math.floor((x * 3) / 10)] === "0";
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const h = hash2(x, y, 31);
        let hex;
        if (open(x, y)) {
          const row = Math.floor(y / 12), bx = (x + (row % 2) * 8) % 16;
          hex = y % 12 === 0 || bx === 0 ? col.line : col.floor[hash2(Math.floor((x + (row % 2) * 8) / 16), row, 5) < 0.5 ? 0 : 1];
          if (h > 0.985) hex = col.line;
        } else if (open(x, y + 14)) {
          hex = y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 5) % 10 === 0 ? col.top : col.face;
          if (open(x, y + 1)) hex = col.top;
        } else if (open(x, y + 17) || open(x - 4, y) || open(x + 4, y) || open(x, y - 4)) {
          hex = h > 0.9 ? col.edge : col.top;
        } else hex = h > 0.997 ? col.top : col.void;
        const [r, g, b] = hexToRgb(hex);
        setPx(d, GW, GH, x, y, r, g, b);
      }
    }
    c.putImageData(imgData, 0, 0);
  }

  function addChest() {
    if (!dungeonInfo || dungeonInfo.survival) return;
    const x = Math.round(dungeonInfo.chest_x / 3), y = Math.round(dungeonInfo.chest_y / 3);
    const c = propCtx(x - 14, y - 22, x + 14, y + 6, y + 4);
    shadowEllipse(c, x, y + 1, 13, 4);
    rect(c, x - 12, y - 16, 24, 17, "#110c1b");
    rect(c, x - 11, y - 15, 22, 6, "#b7703a");
    rect(c, x - 11, y - 8, 22, 8, "#8a4f27");
    rect(c, x - 8, y - 15, 3, 15, "#fbbf24");
    rect(c, x + 5, y - 15, 3, 15, "#fbbf24");
    rect(c, x - 2, y - 10, 4, 5, "#fde047");
  }

  function build(mapData) {
    activeTrees = [];
    activeProps = [];
    activeNpcs = [];
    activeObstacles = { rects: [], circles: [], ellipses: [], segs: [], rivers: [], bridges: [] };
    const lw = mapData?.width || 2400,
      lh = mapData?.height || 2400;
    const GW = Math.max(160, Math.ceil(lw / 3)),
      GH = Math.max(160, Math.ceil(lh / 3));
    const off = document.createElement("canvas");
    off.width = GW;
    off.height = GH;
    const c = off.getContext("2d"),
      imgData = c.createImageData(GW, GH);
    dungeonInfo = null;
    if (mapData.id === "town") buildTown(c, imgData, GW, GH);
    else if (mapData.theme === "dungeon") buildDungeon(c, imgData, GW, GH, mapData);
    else buildField(c, imgData, GW, GH, mapData);
    // ผูกแสงเข้ากับสิ่งปลูกสร้าง/โคมที่เป็นต้นแสง (ที่เหลือเป็นแสงบนพื้น)
    animData.lights = animData.lights.filter((lt) => {
      const owner = activeProps.find((p) => lt.x >= p.drawX && lt.x <= p.drawX + p.w && lt.y >= p.drawY && lt.y <= p.drawY + p.h);
      if (owner) owner.lights.push(lt);
      return !owner;
    });
    // ใช้รายการ NPC จาก Server เป็นหลักเสมอ
    activeNpcs = Array.isArray(mapData?.npcs) ? mapData.npcs : [];
    return off;
  }

  function isOnBridge(gx, gy) {
    if (!activeObstacles) return false;
    for (const b of activeObstacles.bridges) {
      const dx = b.x2 - b.x1,
        dy = b.y2 - b.y1,
        len = Math.hypot(dx, dy) || 1;
      const ux = dx / len,
        uy = dy / len,
        mx = (b.x1 + b.x2) / 2,
        my = (b.y1 + b.y2) / 2;
      const px = gx - mx,
        py = gy - my;
      if (Math.abs(px * ux + py * uy) <= len / 2 + 5 && Math.abs(-px * uy + py * ux) <= b.hw + 1) return true;
    }
    return false;
  }

  function isSolid(worldX, worldY) {
    if (!activeObstacles) return false;
    const gx = worldX / 3,
      gy = worldY / 3;
    for (const r of activeObstacles.rects) if (gx >= r.x1 && gx <= r.x2 && gy >= r.y1 && gy <= r.y2) return true;
    for (const c of activeObstacles.circles) if (Math.hypot(gx - c.x, gy - c.y) <= c.r) return true;
    for (const e of activeObstacles.ellipses) if (Math.hypot((gx - e.x) / e.rx, (gy - e.y) / e.ry) <= 1.0) return true;
    for (const s of activeObstacles.segs) if (distToSeg(gx, gy, s.x1, s.y1, s.x2, s.y2) <= s.r) return true;
    if (!isOnBridge(gx, gy)) for (const rv of activeObstacles.rivers) if (distToPolyline(gx, gy, rv.pts) <= rv.r) return true;
    return false;
  }

 function drawMinimapOverlay(ctx, ox, oy, sx, sy, mapData, hasMapCanvas) {
    const isField = mapData && mapData.id !== "town";
    const mw = (mapData?.width || 2400) * sx,
      mh = (mapData?.height || 2400) * sy;
    if (!hasMapCanvas) {
      const bg = { town: "#539447", arena: "#28223d", grass: "#539447", forest: "#2d6144", volcano: "#3a2a2b", snow: "#dbeafe", glacier: "#254e7a", talad: "#4f9443", ayutthaya: "#85803a" }[mapData?.theme || "grass"] || "#539447";
      ctx.fillStyle = bg;
      ctx.fillRect(ox, oy, mw, mh);
    }

    if (hasMapCanvas) {
      activeProps.forEach((p) => ctx.drawImage(p.canvas, ox + p.drawX * sx, oy + p.drawY * sy, p.w * sx, p.h * sy));
    } else if (!isField) {
      const oxT = -27,
        oyT = 160;
      [
        [180 + oxT, 110 + oyT, "#bf4b3b"],
        [554 + oxT, 110 + oyT, "#2e629c"],
        [176 + oxT, 290 + oyT, "#2e629c"],
        [580 + oxT, 290 + oyT, "#bf4b3b"],
      ].forEach(([hx, hy, roof]) => {
        const rx = ox + hx * 3 * sx,
          ry = oy + hy * 3 * sy,
          rw = 86 * 3 * sx,
          rh = 70 * 3 * sy;
        ctx.fillStyle = "#211515";
        ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
        ctx.fillStyle = "#f0e2c8";
        ctx.fillRect(rx, ry + rh * 0.45, rw, rh * 0.55);
        ctx.fillStyle = roof;
        ctx.fillRect(rx, ry, rw, rh * 0.52);
      });
      [
        [296 + oxT, 172 + oyT, "#dc2626"],
        [488 + oxT, 172 + oyT, "#0284c7"],
      ].forEach(([mx, my, col]) => {
        const rx = ox + mx * 3 * sx,
          ry = oy + my * 3 * sy,
          rw = 58 * 3 * sx,
          rh = 34 * 3 * sy;
        ctx.fillStyle = "#211414";
        ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
        ctx.fillStyle = col;
        ctx.fillRect(rx, ry, rw, rh * 0.5);
        ctx.fillStyle = "#9c6234";
        ctx.fillRect(rx, ry + rh * 0.5, rw, rh * 0.5);
      });
    }

    const treeColMap = {
      sakura: "#f49ac1",
      autumn: "#e68335",
      pine: "#236143",
      snow_pine: "#93c5fd",
      dead_tree: "#57534e",
      crystal_tree: "#22d3ee",
      round: "#429648",
    };
    activeTrees.forEach((tr) => {
      const tx = ox + tr.x * sx,
        ty = oy + (tr.footY - 24) * sy;
      ctx.fillStyle = "rgba(15,28,18,0.72)";
      ctx.beginPath();
      ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = treeColMap[tr.kind] || "#429648";
      ctx.beginPath();
      ctx.arc(tx, ty, 1.9, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawLights(ctx, lights, t = performance.now() * 0.001, vx0 = -Infinity, vx1 = Infinity, vy0 = -Infinity, vy1 = Infinity) {
    lights.forEach((lt, i) => {
      if (lt.x < vx0 || lt.x > vx1 || lt.y < vy0 || lt.y > vy1) return;
      const r = lt.r * (0.88 + 0.12 * Math.sin(t * 2.8 + i * 1.5)),
        g = ctx.createRadialGradient(lt.x, lt.y, 2, lt.x, lt.y, r);
      g.addColorStop(0, `rgba(${lt.color},0.22)`);
      g.addColorStop(1, `rgba(${lt.color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawFountainRipple(ctx) {
    const f = animData.fountain;
    if (!f) return;
    const r = 16 + ((performance.now() * 0.024) % 34);
    ctx.save();
    ctx.strokeStyle = `rgba(224,242,254,${Math.max(0, 0.5 - (r - 16) / 68)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 2, r, r * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // layer "ground" = บนพื้น (วาดก่อนตัวละคร) | "top" = แสงไฟ/ควัน (วาดหลัง Y-sort)
  function drawAnimatedOverlay(ctx, mapData, cam, layer = "ground") {
    if (!animData || animData.id !== (mapData?.id || "town")) return;
    const t = performance.now() * 0.001,
      vx0 = (cam ? cam.x : 0) - 120,
      vx1 = (cam ? cam.x + cam.w : 9999) + 120,
      vy0 = (cam ? cam.y : 0) - 120,
      vy1 = (cam ? cam.y + cam.h : 9999) + 120;
    ctx.save();
    if (layer === "ground") {
      (mapData.warps || []).forEach((w) => window.PortalFX.drawGround(ctx, w, `ไป${mapNames[w.to] || w.to}`));
      animData.ripples.forEach((rp) => {
        if (rp.x < vx0 || rp.x > vx1 || rp.y < vy0 || rp.y > vy1) return;
        ctx.fillStyle = `rgba(224,242,254,${0.22 + 0.45 * (Math.sin(t * 2.5 + rp.phase) * 0.5 + 0.5)})`;
        ctx.fillRect(Math.round(rp.x + Math.sin(t * 1.2 + rp.phase) * 5), Math.round(rp.y), 9, 3);
      });
      animData.sparkles.forEach((sp) => {
        if (sp.x < vx0 || sp.x > vx1 || sp.y < vy0 || sp.y > vy1) return;
        const a = Math.max(0, Math.sin(t * 3.2 + sp.phase));
        if (a < 0.25) return;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(Math.round(sp.x - 4), Math.round(sp.y), 9, 2);
        ctx.fillRect(Math.round(sp.x), Math.round(sp.y - 4), 2, 9);
      });
      drawLights(ctx, animData.lights, t, vx0, vx1, vy0, vy1);
    } else {
      animData.chimneys.forEach((ch, ci) => {
        if (ch.x < vx0 || ch.x > vx1 || ch.y < vy0 || ch.y > vy1) return;
        for (let p = 0; p < 3; p++) {
          const ph = (t * 0.55 + p / 3 + ci * 0.4) % 1;
          ctx.fillStyle = animData.theme === "volcano" ? `rgba(254,215,170,${(1 - ph) * 0.35})` : `rgba(241,245,249,${(1 - ph) * 0.42})`;
          ctx.beginPath();
          ctx.arc(ch.x + Math.sin(ph * 5 + ci) * 8 + ph * 10, ch.y - ph * 42, 5 + ph * 7, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    ctx.restore();
  }

  return {
    addChest, build, drawAnimatedOverlay, drawMinimapOverlay, isSolid, getTrees: () => activeTrees, getProps: () => activeProps, drawLights, getNpcs: () => activeNpcs };
})();