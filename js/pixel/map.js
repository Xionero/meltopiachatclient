// pixel_map.js

window.PixelMap = (function () {
  let activeTrees = [];
  const mapNames = { town: "เมือง", online_field: "ทุ่งหญ้า", forest: "ป่า", volcano: "ภูเขาไฟ" };
  let activeObstacles = null;
  let activeNpcs = [];
  let animData = { id: "", ripples: [], lights: [], chimneys: [], fountain: null };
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
      H = 52,
      x = 23,
      y = 46;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const c = cv.getContext("2d");
    if (kind === "pine") {
      shadowEllipse(c, x + 1, y + 2, 16, 5, 0.22);
      rect(c, x - 4, y - 10, 8, 12, "#241610");
      rect(c, x - 3, y - 9, 6, 10, "#6e4228");
      rect(c, x - 3, y - 9, 2, 10, "#8f5938");
      for (const T of [
        { by: -6, hw: 18, h: 12, d: "#1d4f38", m: "#2e734e", hi: "#479966" },
        { by: -16, hw: 14, h: 12, d: "#20593f", m: "#348257", hi: "#52ad73" },
        { by: -26, hw: 10, h: 12, d: "#266647", m: "#3d9462", hi: "#62bf82" },
        { by: -35, hw: 6, h: 9, d: "#2c734f", m: "#46a36b", hi: "#74d191" },
      ]) {
        for (let r = 0; r < T.h; r++) {
          const w = Math.max(1, Math.round(T.hw * (1 - r / (T.h + 1.5)))),
            py = y + T.by - r;
          rect(c, x - w - 1, py, w * 2 + 2, 1, "#12261c");
          rect(c, x - w, py, w * 2, 1, r < 3 ? T.d : r < 7 ? T.m : T.hi);
          if (w > 2 && r >= 2 && r < T.h - 1) rect(c, x - w, py, Math.max(2, w - 2), 1, T.hi);
        }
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

  function registerTree(gx, gy, kind = "round") {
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

  function drawBush(c, x, y, flowerCol = null) {
    shadowEllipse(c, x + 1, y + 3, 10, 4, 0.22);
    drawPuffCluster(
      c,
      x,
      y,
      [
        [-4.5, -2, 4.5],
        [4.5, -2, 4.5],
        [0, -5, 5.2],
      ],
      "#19301d",
      "#2d6938",
      "#489448",
      "#70ba5b",
    );
    if (flowerCol) {
      rect(c, x - 4, y - 4, 2, 2, flowerCol);
      rect(c, x + 2, y - 5, 2, 2, flowerCol);
      rect(c, x, y - 1, 2, 2, flowerCol);
    }
  }

  function drawCottage(c, x, y, roofType = "red", lightsOut, chimneysOut) {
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
    if (activeObstacles) activeObstacles.rects.push({ x1: x + 2, y1: y + 26, x2: x + W - 2, y2: baseY + 2 });
  }

  function drawMarketStall(c, x, y, stripeCol = "#dc2626") {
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
    if (activeObstacles) activeObstacles.rects.push({ x1: x + 1, y1: y + 14, x2: x + W - 1, y2: y + 36 });
  }

  function drawLantern(c, x, y, lightsOut) {
    shadowEllipse(c, x, y + 1, 5, 2, 0.26);
    rect(c, x - 1, y - 20, 3, 21, "#1e2430");
    rect(c, x, y - 19, 1, 19, "#475569");
    rect(c, x - 3, y - 22, 7, 3, "#1e2430");
    rect(c, x - 2, y - 19, 5, 4, "#fde047");
    rect(c, x - 1, y - 18, 3, 2, "#fffbeb");
    if (lightsOut) lightsOut.push({ x: x * 3, y: (y - 17) * 3, r: 78, color: "253, 224, 71" });
    if (activeObstacles) activeObstacles.circles.push({ x, y: y - 1, r: 3.0 });
  }

  function drawFountain(c, cx, cy) {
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
  function drawGrassTuft(c, x, y) {
    rect(c, x, y, 1, 2, "#3f7d3a");
    rect(c, x + 2, y - 1, 1, 3, "#498f42");
    rect(c, x + 4, y, 1, 2, "#3f7d3a");
  }
  function drawSmallPebble(c, x, y) {
    rect(c, x, y, 4, 2, "#7c858e");
    rect(c, x + 1, y, 2, 1, "#aeb6bd");
  }

  function buildTown(c, imgData, GW, GH) {
    const d = imgData.data,
      rng = mulberry32(2028);
    animData = { id: "town", ripples: [], lights: [], chimneys: [], fountain: { x: 427 * 3, y: 232 * 3 } };

    const paths = [
      [
        [0, 240],
        [300, 240],
        [560, 240],
        [GW, 240],
      ],
      [
        [427, 0],
        [427, 195],
      ],
      [
        [427, 285],
        [427, GH],
      ],
      [
        [100, 86],
        [100, 240],
      ],
      [
        [223, 178],
        [223, 240],
      ],
      [
        [597, 178],
        [597, 240],
      ],
      [
        [219, 356],
        [219, 240],
      ],
      [
        [623, 356],
        [623, 240],
      ],
      [
        [623, 356],
        [685, 378],
        [740, 404],
        [794, 448],
      ],
    ];
    const river = [
      [640, 495],
      [708, 425],
      [774, 365],
      [872, 314],
    ];
    activeObstacles.rivers.push({ pts: river, r: 17.5 });

    const isOnPath = (x, y) => {
      for (const p of paths) if (distToPolyline(x, y, p) < 18) return true;
      return Math.hypot((x - 427) / 86, (y - 240) / 48) <= 1.08;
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
        if (dRiv < 24 + (n2 - 0.5) * 3) {
          if (dRiv < 11) col = "#2682a1";
          else if (dRiv < 16) col = "#38a3c2";
          else if (dRiv < 18) col = "#7adbf0";
          else if (dRiv < 19.5) col = "#295561";
          else col = n2 > 0.5 ? "#d8ba88" : "#c7a875";
          if (dRiv < 13 && h > 0.994) animData.ripples.push({ x: x * 3, y: y * 3, phase: h * 6 });
        } else {
          let dPath = 1e9;
          for (const p of paths) dPath = Math.min(dPath, distToPolyline(x, y, p));
          if (dPath < 12.5 + (n2 - 0.5) * 1.8) {
            if (dPath > 10.6) col = "#b5925d";
            else col = n2 > 0.48 ? "#dfc18d" : "#d4b27c";
            if (h > 0.96) col = "#c29e68";
          }
          const plazaDist = Math.hypot((x - 427) / 76, (y - 240) / 42);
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

    drawAngledBridge(c, 720, 384, 760, 424, 12);
    drawFenceSegment(c, 32, 198, 80, 198);
    drawFenceSegment(c, 120, 198, 166, 198);
    drawFenceSegment(c, 36, 286, 166, 286);
    drawFenceSegment(c, 476, 314, 568, 314);

    drawCottage(c, 180, 110, "red", animData.lights, animData.chimneys);
    drawCottage(c, 554, 110, "blue", animData.lights, animData.chimneys);
    drawCottage(c, 176, 290, "blue", animData.lights, animData.chimneys);
    drawCottage(c, 580, 290, "red", animData.lights, animData.chimneys);
    drawMarketStall(c, 296, 172, "#dc2626");
    drawMarketStall(c, 488, 172, "#0284c7");

    drawFountain(c, 427, 232);
    drawLantern(c, 352, 212, animData.lights);
    drawLantern(c, 502, 212, animData.lights);
    drawLantern(c, 352, 276, animData.lights);
    drawLantern(c, 502, 276, animData.lights);
    drawLantern(c, 124, 224, animData.lights);
    drawLantern(c, 678, 224, animData.lights);

    drawBush(c, 168, 180, "#f472b6");
    drawBush(c, 278, 180, "#fde047");
    drawBush(c, 542, 180, "#f8fafc");
    drawBush(c, 652, 180, "#fde047");
    drawBush(c, 164, 360, "#fde047");
    drawBush(c, 678, 360, "#f472b6");

    const townTrees = [
      [52, 62, "sakura"],
      [148, 66, "round"],
      [48, 146, "pine"],
      [152, 148, "sakura"],
      [54, 338, "round"],
      [118, 398, "pine"],
      [296, 86, "autumn"],
      [378, 74, "sakura"],
      [476, 74, "round"],
      [534, 84, "pine"],
      [676, 88, "sakura"],
      [758, 118, "round"],
      [812, 76, "pine"],
      [802, 194, "autumn"],
      [724, 200, "sakura"],
      [320, 334, "round"],
      [352, 392, "sakura"],
      [506, 358, "pine"],
      [536, 412, "round"],
      [702, 306, "autumn"],
      [794, 286, "round"],
      [816, 434, "pine"],
      [272, 444, "autumn"],
      [64, 438, "sakura"],
      [266, 212, "round"],
      [538, 212, "sakura"],
      [322, 276, "pine"],
      [536, 276, "round"],
      [662, 436, "round"],
      [382, 442, "pine"],
    ];
    townTrees.forEach(([tx, ty, kind]) => registerTree(tx, ty, kind));


    for (let i = 0; i < 80; i++) {
      const fx = 24 + Math.floor(rng() * (GW - 48)),
        fy = 24 + Math.floor(rng() * (GH - 48));
      if (isOnPath(fx, fy) || distToPolyline(fx, fy, river) < 28) continue;
      if (i < 36) drawGrassTuft(c, fx, fy);
      else drawFlowerPatch(c, fx, fy, ["#fffbeb", "#fde047", "#f9a8d4", "#bae6fd"][i % 4], 400 + i);
    }
  }

  const THEMES = {
    grass: { ground: ["#498741", "#569c49", "#66af53", "#77bf5f"], trees: ["round", "pine", "round", "autumn", "sakura", "pine"] },
    forest: { ground: ["#24503a", "#2d6144", "#38724c", "#458456"], trees: ["pine", "pine", "round"] },
    volcano: { ground: ["#2b2023", "#3a2a2b", "#4a3432", "#6b3a2c"], trees: ["autumn"] },
  };
  function buildField(c, imgData, GW, GH, themeName) {
    const theme = THEMES[themeName] || THEMES.grass;
    const d = imgData.data,
      rng = mulberry32(9955);
    animData = { id: "", ripples: [], lights: [], chimneys: [], fountain: null };

    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        const n1 = valueNoise(x, y, 48, 5),
          n2 = valueNoise(x, y, 16, 19),
          n3 = valueNoise(x, y, 6, 41),
          bay = BAYER4[y & 3][x & 3] / 16;
        const cx = (x - GW / 2) / (GW * 0.55),
          cy = (y - GH / 2) / (GH * 0.58),
          centerGlow = Math.max(0, 1 - (cx * cx + cy * cy)) * 0.14;
        const v = n1 * 0.62 + n2 * 0.28 + n3 * 0.1 + centerGlow + (bay - 0.5) * 0.045;
        let col = theme.ground[v < 0.34 ? 0 : v < 0.56 ? 1 : v < 0.78 ? 2 : 3];
        const [r, g, b] = hexToRgb(col);
        setPx(d, GW, GH, x, y, r, g, b);
      }
    }
    c.putImageData(imgData, 0, 0);

    for (let i = 0; i < (themeName === "volcano" ? 0 : 240); i++) {
      const fx = 24 + Math.floor(rng() * (GW - 48)),
        fy = 24 + Math.floor(rng() * (GH - 48));
      if (i < 120) drawGrassTuft(c, fx, fy);
      else if (i < 150) drawSmallPebble(c, fx, fy);
      else drawFlowerPatch(c, fx, fy, ["#fffbeb", "#fde047", "#f9a8d4", "#bae6fd"][i % 4], 700 + i);
    }

    const kinds = theme.trees;
    const fieldTrees = [
      [48, 72],
      [116, 48],
      [260, 56],
      [420, 64],
      [610, 52],
      [820, 62],
      [1020, 54],
      [1226, 78],
      [44, 240],
      [52, 460],
      [64, 650],
      [220, 678],
      [480, 672],
      [740, 680],
      [990, 668],
      [1224, 652],
      [1234, 440],
      [1228, 250],
      [210, 180],
      [248, 206],
      [190, 340],
      [285, 510],
      [326, 535],
      [430, 210],
      [472, 232],
      [520, 480],
      [562, 505],
      [705, 185],
      [750, 212],
      [725, 420],
      [780, 550],
      [940, 195],
      [984, 224],
      [910, 380],
      [975, 515],
      [1025, 538],
      [360, 360],
      [625, 325],
      [850, 290],
      [440, 565],
      [865, 595],
      [150, 560],
      [1120, 360],
      [1135, 165],
      [135, 140],
      [1140, 555],
    ];
    fieldTrees.forEach(([fx, fy], i) => {
      const tx = Math.round((fx * GW) / 1280),
        ty = Math.round((fy * GH) / 720);
      registerTree(tx, ty, kinds[i % kinds.length]);
      if (i % 3 === 0 && themeName !== "volcano") drawBush(c, tx + 24, ty + 8, i % 2 === 0 ? "#fde047" : "#f9a8d4");
    });

  }

  function build(mapData) {
    activeTrees = [];
    activeNpcs = [];
    activeObstacles = { rects: [], circles: [], ellipses: [], segs: [], rivers: [], bridges: [] };
    const lw = mapData?.width || 2560,
      lh = mapData?.height || 1440;
    const GW = Math.max(160, Math.ceil(lw / 3)),
      GH = Math.max(120, Math.ceil(lh / 3));
    const off = document.createElement("canvas");
    off.width = GW;
    off.height = GH;
    const c = off.getContext("2d"),
      imgData = c.createImageData(GW, GH);
    if (mapData.id === "town") buildTown(c, imgData, GW, GH);
    else {
      buildField(c, imgData, GW, GH, mapData.theme);
      animData.id = mapData.id;
    }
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
    const mw = (mapData?.width || 2560) * sx,
      mh = (mapData?.height || 1440) * sy;
    if (!hasMapCanvas) {
      ctx.fillStyle = "#539447";
      ctx.fillRect(ox, oy, mw, mh);
      if (!isField) {
        ctx.fillStyle = "#d4b27c";
        ctx.fillRect(ox, oy + 230 * 3 * sy, mw, 22 * 3 * sy);
        ctx.fillRect(ox + 417 * 3 * sx, oy, 22 * 3 * sx, mh);
        ctx.fillStyle = "#bcc4cf";
        ctx.beginPath();
        ctx.ellipse(ox + 427 * 3 * sx, oy + 240 * 3 * sy, 76 * 3 * sx, 42 * 3 * sy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.ellipse(ox + 427 * 3 * sx, oy + 232 * 3 * sy, 18 * 3 * sx, 9 * 3 * sy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2682a1";
        ctx.lineWidth = Math.max(4, 24 * 3 * sx);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ox + 640 * 3 * sx, oy + 495 * 3 * sy);
        ctx.lineTo(ox + 774 * 3 * sx, oy + 365 * 3 * sy);
        ctx.lineTo(ox + 872 * 3 * sx, oy + 314 * 3 * sy);
        ctx.stroke();
        ctx.strokeStyle = "#945f34";
        ctx.lineWidth = Math.max(3, 14 * 3 * sx);
        ctx.beginPath();
        ctx.moveTo(ox + 720 * 3 * sx, oy + 384 * 3 * sy);
        ctx.lineTo(ox + 760 * 3 * sx, oy + 424 * 3 * sy);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#66af53";
        ctx.beginPath();
        ctx.ellipse(ox + mw / 2, oy + mh / 2, mw * 0.35, mh * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (!isField) {
      [
        [180, 110, "#bf4b3b"],
        [554, 110, "#2e629c"],
        [176, 290, "#2e629c"],
        [580, 290, "#bf4b3b"],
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
        [296, 172, "#dc2626"],
        [488, 172, "#0284c7"],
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

    activeTrees.forEach((tr) => {
      const tx = ox + tr.x * sx,
        ty = oy + (tr.footY - 24) * sy;
      const col = tr.kind === "sakura" ? "#f49ac1" : tr.kind === "autumn" ? "#e68335" : tr.kind === "pine" ? "#236143" : "#429648";
      ctx.fillStyle = "rgba(15,28,18,0.78)";
      ctx.beginPath();
      ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawAnimatedOverlay(ctx, mapData, cam) {
    if (!animData || animData.id !== (mapData?.id || "town")) return;
    const t = performance.now() * 0.001,
      vx0 = (cam ? cam.x : 0) - 120,
      vx1 = (cam ? cam.x + cam.w : 9999) + 120,
      vy0 = (cam ? cam.y : 0) - 120,
      vy1 = (cam ? cam.y + cam.h : 9999) + 120;
    ctx.save();
    (mapData.warps || []).forEach((w) => {
      ctx.strokeStyle = "#c084fc";
      ctx.fillStyle = "rgba(168,85,247,0.3)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.r, w.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const r = w.r * ((t * 0.8) % 1);
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, r, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f3e8ff";
      ctx.fillText(`ไป${mapNames[w.to] || w.to}`, w.x, w.y - w.r);
    });
    animData.ripples.forEach((rp) => {
      if (rp.x < vx0 || rp.x > vx1 || rp.y < vy0 || rp.y > vy1) return;
      ctx.fillStyle = `rgba(224,242,254,${0.22 + 0.45 * (Math.sin(t * 2.5 + rp.phase) * 0.5 + 0.5)})`;
      ctx.fillRect(Math.round(rp.x + Math.sin(t * 1.2 + rp.phase) * 5), Math.round(rp.y), 9, 3);
    });
    animData.lights.forEach((lt, i) => {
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
    animData.chimneys.forEach((ch, ci) => {
      if (ch.x < vx0 || ch.x > vx1 || ch.y < vy0 || ch.y > vy1) return;
      for (let p = 0; p < 3; p++) {
        const ph = (t * 0.55 + p / 3 + ci * 0.4) % 1;
        ctx.fillStyle = `rgba(241,245,249,${(1 - ph) * 0.42})`;
        ctx.beginPath();
        ctx.arc(ch.x + Math.sin(ph * 5 + ci) * 8 + ph * 10, ch.y - ph * 42, 5 + ph * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    if (animData.fountain) {
      const f = animData.fountain;
      if (f.x >= vx0 && f.x <= vx1 && f.y >= vy0 && f.y <= vy1) {
        const r = 16 + ((t * 24) % 34);
        ctx.strokeStyle = `rgba(224,242,254,${Math.max(0, 0.5 - (r - 16) / 68)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y + 2, r, r * 0.46, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  return { build, drawAnimatedOverlay, drawMinimapOverlay, isSolid, getTrees: () => activeTrees, getNpcs: () => activeNpcs };
})();
