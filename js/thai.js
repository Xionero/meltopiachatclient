// ของประดับธีมไทย (Rich Pixel Art Edition — คงพิกัด Collision เดิม 100%)
window.PixelThai = (function () {
  const DECO = {
    talad: [
      ["sala", 290, 240, 26], ["sala", 520, 240, 26], ["sala", 290, 560, 26], ["sala", 520, 560, 26],
      ["boat", 185, 385, 0], ["boat", 225, 415, 0], ["boat", 580, 385, 0], ["boat", 625, 418, 0],
      ["shrine", 440, 330, 8],
      ["lantern", 365, 200, 4], ["lantern", 435, 200, 4], ["lantern", 365, 600, 4], ["lantern", 435, 600, 4],
      ["palm", 100, 130, 7], ["palm", 700, 130, 7], ["palm", 110, 300, 7], ["palm", 690, 300, 7],
      ["palm", 105, 520, 7], ["palm", 695, 520, 7], ["palm", 130, 690, 7], ["palm", 670, 690, 7],
      ["palm", 250, 120, 7], ["palm", 550, 120, 7], ["palm", 260, 700, 7], ["palm", 540, 700, 7],
    ],
    ayutthaya: [
      ["chedi", 400, 285, 28], ["chedi", 280, 330, 18], ["chedi", 520, 330, 18],
      ["chedi", 190, 190, 18], ["chedi", 610, 610, 18],
      ["shrine", 350, 460, 8], ["shrine", 450, 460, 8],
      ["sala", 600, 220, 26],
      ["lantern", 365, 200, 4], ["lantern", 435, 200, 4],
      ["palm", 100, 130, 7], ["palm", 700, 130, 7], ["palm", 110, 300, 7], ["palm", 690, 300, 7],
      ["palm", 105, 520, 7], ["palm", 695, 520, 7], ["palm", 130, 690, 7], ["palm", 670, 690, 7],
      ["palm", 250, 120, 7], ["palm", 550, 120, 7], ["palm", 260, 700, 7], ["palm", 540, 700, 7],
    ],
  };

  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function helpers(c) {
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const P = (x, y, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); };
    const Ell = (cx, cy, rx, ry, col) => {
      c.fillStyle = col;
      const ryi = Math.ceil(ry);
      for (let dy = -ryi; dy <= ryi; dy++) {
        const t = 1 - (dy * dy) / Math.max(0.25, ry * ry);
        if (t < 0) continue;
        const hw = Math.floor(rx * Math.sqrt(t));
        if (hw >= 0) c.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1);
      }
    };
    const EllRing = (cx, cy, rx, ry, thick, col) => {
      c.fillStyle = col;
      const irx = Math.ceil(rx + 1), iry = Math.ceil(ry + 1);
      const rx2 = Math.max(1, rx - thick), ry2 = Math.max(1, ry - thick);
      for (let dy = -iry; dy <= iry; dy++) {
        for (let dx = -irx; dx <= irx; dx++) {
          const d1 = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          const d2 = (dx * dx) / (rx2 * rx2) + (dy * dy) / (ry2 * ry2);
          if (d1 <= 1 && d2 >= 1) c.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
        }
      }
    };
    const Poly = (pts, col) => {
      c.fillStyle = col;
      let minY = 9999, maxY = -9999;
      for (const [, y] of pts) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
      for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
        const ys = y + 0.5, xs = [];
        for (let i = 0; i < pts.length; i++) {
          const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
          if ((y1 <= ys && y2 > ys) || (y2 <= ys && y1 > ys)) xs.push(x1 + ((ys - y1) * (x2 - x1)) / (y2 - y1));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i += 2) {
          if (i + 1 < xs.length) {
            const lx = Math.round(xs[i]), rx = Math.round(xs[i + 1]);
            if (rx > lx) c.fillRect(lx, y, rx - lx, 1);
          }
        }
      }
    };
    const Line = (x0, y0, x1, y1, col, sz = 1) => {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      c.fillStyle = col;
      let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
      let sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
      while (true) {
        c.fillRect(x0, y0, sz, sz);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    };
    const Shadow = (cx, cy, rx, ry, a = 0.30) => Ell(cx, cy, rx, ry, `rgba(22, 12, 30, ${a})`);
    return { R, P, Ell, EllRing, Poly, Line, Shadow };
  }

  // ===== ชั้นพื้น & สระบัว (ไม่มี Collision) =====
  function drawLotusPads(h, cx, cy, rx, ry, count, seed, lights, avoid = []) {
    const rng = makeRng(seed);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, rr = 0.25 + Math.sqrt(rng()) * 0.6;
      const lx = cx + Math.cos(a) * rx * rr, ly = cy + Math.sin(a) * ry * rr;
      if (avoid.some(([ax, ay, ar]) => Math.hypot(lx - ax, ly - ay) < ar)) continue;
      const pr = 4 + Math.floor(rng() * 3.5);
      h.Ell(lx, ly + 1, pr, pr * 0.7, "#0b3d45");
      h.Ell(lx, ly, pr, pr * 0.7, rng() < 0.5 ? "#217a47" : "#339c57");
      h.Ell(lx - 1, ly - 1, Math.max(1, pr - 2), Math.max(1, (pr - 2) * 0.7), "#63c971");
      h.P(lx + pr - 1, ly, "#197987"); h.P(lx + pr - 2, ly, "#197987");
      const r = rng();
      if (r < 0.48) {
        const pink = rng() < 0.72;
        h.P(lx, ly - 2, pink ? "#ff7ba0" : "#fff5d9");
        h.P(lx - 1, ly - 1, pink ? "#db4673" : "#ebd7b0");
        h.P(lx + 1, ly - 1, pink ? "#db4673" : "#ebd7b0");
        h.P(lx, ly - 1, "#ffe45e");
        h.P(lx, ly, pink ? "#ffb8cd" : "#ffffff");
      } else if (r < 0.62 && lights) {
        h.R(lx - 2, ly - 1, 4, 3, "#1a1020");
        h.R(lx - 1, ly, 2, 1, "#ffe678");
        lights.push({ x: lx * 3, y: ly * 3, r: 34, color: "255, 220, 100" });
      }
    }
  }

  function drawAyutthayaGround(h, lights, sparkles) {
    const rng = makeRng(2569);
    // ลานวงกลมศิลาแลง & ธรรมจักร/ดอกบัวทองกลางลาน (ระหว่างเจดีย์ประธานกับศาลคู่)
    const cx = 400, cy = 404;
    h.EllRing(cx, cy, 118, 72, 4, "#6e3e29");
    h.EllRing(cx, cy, 116, 70, 2, "#e0b354");
    h.Ell(cx, cy, 62, 38, "#9c7046");
    h.Ell(cx, cy, 58, 35, "#c9a46d");
    h.EllRing(cx, cy, 58, 35, 2, "#6e3e29");
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const ca = Math.cos(a), sa = Math.sin(a);
      h.Poly([
        [cx + ca * 14, cy + sa * 8],
        [cx + Math.cos(a - 0.32) * 34, cy + Math.sin(a - 0.32) * 21],
        [cx + ca * 52, cy + sa * 32],
        [cx + Math.cos(a + 0.32) * 34, cy + Math.sin(a + 0.32) * 21],
      ], i % 2 === 0 ? "#a33529" : "#cf9323");
      h.Poly([
        [cx + ca * 18, cy + sa * 11],
        [cx + Math.cos(a - 0.16) * 33, cy + Math.sin(a - 0.16) * 20],
        [cx + ca * 45, cy + sa * 27],
        [cx + Math.cos(a + 0.16) * 33, cy + Math.sin(a + 0.16) * 20],
      ], i % 2 === 0 ? "#d9573b" : "#f5c947");
    }
    h.Ell(cx, cy, 16, 10, "#63281c");
    h.Ell(cx, cy, 12, 7.5, "#e8aa25");
    h.Ell(cx, cy, 6, 3.8, "#fff1a6");

    // ฐานลานประทักษิณใต้เจดีย์ประธาน
    h.EllRing(400, 286, 56, 30, 3, "#6b3e26");
    h.EllRing(400, 286, 54, 28, 1.5, "#f0c14b");

    // แนวอิฐทางเชื่อมไปศาลา & เจดีย์มุม (แบนราบ เดินผ่านได้)
    for (const [x0, y0, x1, y1] of [[440, 240, 580, 224], [380, 220, 210, 198], [430, 480, 590, 595]]) {
      const steps = 10;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const sx = x0 + (x1 - x0) * t + (rng() - 0.5) * 4;
        const sy = y0 + (y1 - y0) * t + (rng() - 0.5) * 4;
        h.R(sx - 6, sy - 4, 12, 7, "#6e422b");
        h.R(sx - 5, sy - 3, 10, 5, i % 2 ? "#c79a66" : "#b38352");
        h.R(sx - 5, sy - 3, 10, 1, "#e6c998");
      }
    }

    // แนวกรวด & แผ่นอิฐเก่าแตกกระจาย + มอส
    for (let i = 0; i < 85; i++) {
      const x = 40 + Math.floor(rng() * 720), y = 40 + Math.floor(rng() * 720);
      if (Math.hypot((x - 190) / 62, (y - 600) / 38) < 1) continue;
      if (Math.hypot((x - 620) / 57, (y - 420) / 36) < 1) continue;
      if (Math.hypot((x - 400) / 65, (y - 404) / 42) < 1) continue;
      if (rng() < 0.35) {
        // กลีบดอกดาวเรือง / ลีลาวดีร่วง
        h.P(x, y, rng() < 0.65 ? "#ffbe3b" : "#fff4d9");
      } else {
        // กอหญ้า & มอสอยุธยา
        h.P(x, y, "#3f5222"); h.P(x + 2, y - 1, "#6d8536"); h.P(x + 4, y, "#9eb04d");
      }
    }

    // บันไดท่าน้ำสระบัว & กอบัวหลวง
    h.R(240, 592, 10, 18, "#1a1020"); h.R(241, 593, 8, 16, "#d9bf94");
    h.R(241, 597, 8, 1, "#7d5b37"); h.R(241, 603, 8, 1, "#7d5b37");
    h.R(560, 412, 10, 18, "#1a1020"); h.R(561, 413, 8, 16, "#d9bf94");
    h.R(561, 417, 8, 1, "#7d5b37"); h.R(561, 423, 8, 1, "#7d5b37");
    drawLotusPads(h, 190, 600, 48, 26, 11, 801, lights);
    drawLotusPads(h, 620, 420, 44, 24, 10, 802, lights);

    // หิ่งห้อยทองรอบลานวัด
    if (sparkles) {
      for (let i = 0; i < 24; i++) {
        sparkles.push({ x: (140 + rng() * 520) * 3, y: (140 + rng() * 520) * 3, phase: rng() * 10 });
      }
    }
  }

  function drawTaladGround(h, lights) {
    const rng = makeRng(3141);
    // สะพานไม้ท่าน้ำจากศาลาลงคลอง (แบน เดินได้)
    for (const [x, y] of [[248, 290], [552, 290], [248, 510], [552, 510]]) {
      h.R(x - 16, y - 50, 32, 100, "rgba(0,0,0,0)"); // placeholder
    }
    for (const [sx, sy, by] of [[290, 240, 355], [520, 240, 355], [290, 560, 445], [520, 560, 445]]) {
      const y0 = Math.min(sy, by), y1 = Math.max(sy, by);
      h.R(sx - 14, y0, 28, y1 - y0, "#24150e");
      for (let py = y0 + 2; py < y1 - 1; py += 4) {
        h.R(sx - 12, py, 24, 3, py % 8 === 0 ? "#a6703f" : "#8f5c31");
        h.R(sx - 12, py, 24, 1, "#cc955e");
      }
    }
    // กอบัวริมคลอง (เว้นบริเวณเรือ)
    const boats = [[185, 385, 28], [225, 415, 28], [580, 385, 28], [625, 418, 28]];
    drawLotusPads(h, 200, 400, 96, 44, 18, 901, lights, boats);
    drawLotusPads(h, 600, 400, 96, 44, 18, 902, lights, boats);

    for (let i = 0; i < 65; i++) {
      const x = 40 + Math.floor(rng() * 720), y = 40 + Math.floor(rng() * 720);
      if (Math.hypot((x - 200) / 118, (y - 400) / 62) < 1) continue;
      if (Math.hypot((x - 600) / 118, (y - 400) / 62) < 1) continue;
      if (Math.abs(x - 400) < 28) continue;
      h.P(x, y, "#2e612a"); h.P(x + 2, y - 1, "#5aa345");
      if (rng() < 0.22) h.P(x + 1, y - 1, rng() < 0.5 ? "#fde047" : "#f9a8d4");
    }
  }

  // ===== 1. พระเจดีย์ทรงลังกาอยุธยา =====
  function drawChedi(h, x, y, r, lights) {
    const s = r / 18;
    const isGrand = r >= 24;
    const P = (v) => Math.max(1, Math.round(v * s));

    h.Shadow(x + P(6), y + P(3), P(22), P(10), 0.34);

    // ฐานประทักษิณอิฐ 3 ชั้น
    const tiers = [
      [20, 6, 6, isGrand ? "#8c4a2e" : "#7d452e", isGrand ? "#d49862" : "#b87c52"],
      [16, 11, 6, isGrand ? "#9e5432" : "#8c4d32", isGrand ? "#e0a970" : "#c78b5c"],
      [12.5, 16, 5, isGrand ? "#b06139" : "#9c5736", isGrand ? "#f0c284" : "#d99d6a"],
    ];
    for (const [hw, oy, hh, body, top] of tiers) {
      h.R(x - P(hw), y - P(oy), P(hw * 2), P(hh), "#1a1020");
      h.R(x - P(hw) + 1, y - P(oy) + 1, P(hw * 2) - 2, P(hh) - 2, body);
      h.R(x - P(hw) + 1, y - P(oy) + 1, P(hw * 2) - 2, Math.max(1, P(1.5)), top);
      h.R(x + P(2), y - P(oy) + 1, P(hw - 2) - 1, P(hh) - 2, "#5c2b1e");
      // มอสเกาะอิฐเก่า
      h.R(x - P(hw) + P(2), y - P(oy) + 1, Math.max(2, P(3)), Math.max(1, P(1.5)), "#5d8236");
    }

    // บัวฐานทอง
    h.R(x - P(11), y - P(19), P(22), P(4), "#1a1020");
    h.R(x - P(11) + 1, y - P(19) + 1, P(22) - 2, Math.max(1, P(2)), isGrand ? "#f2b82e" : "#cf9430");
    h.R(x - P(11) + 1, y - P(19) + 1, P(10), 1, "#fff1a6");

    // องค์ระฆัง (Bell Dome)
    h.Ell(x, y - P(25), P(10), P(8), "#1a1020");
    h.Ell(x, y - P(25), P(9), P(7), isGrand ? "#d99824" : "#b86b42");
    h.Ell(x - P(2), y - P(27), P(5.5), P(4.2), isGrand ? "#f7cb4a" : "#de8e5b");
    h.Ell(x - P(3), y - P(28), P(3), P(2), isGrand ? "#fff4b8" : "#f5bf89");
    h.Ell(x + P(3), y - P(24), P(4), P(3.5), isGrand ? "#94561b" : "#783c24");

    // ซุ้มประทีปด้านหน้าเจดีย์ประธาน
    if (isGrand) {
      h.R(x - 5, y - 24, 10, 12, "#1a1020");
      h.R(x - 4, y - 23, 8, 10, "#5c2016");
      h.R(x - 2, y - 19, 4, 6, "#e88b26");
      h.R(x - 1, y - 18, 2, 4, "#ffe678");
      if (lights) lights.push({ x: x * 3, y: (y - 17) * 3, r: 95, color: "255, 195, 85" });
    }

    // บัลลังก์ & ปล้องไฉน & ยอดปลีทองคำ
    h.R(x - P(5.5), y - P(35), P(11), P(4.5), "#1a1020");
    h.R(x - P(5.5) + 1, y - P(35) + 1, P(11) - 2, Math.max(1, P(2.5)), "#f5c030");
    h.R(x - P(5.5) + 1, y - P(35) + 1, P(5), 1, "#fff3b0");
    for (let i = 0; i < 6; i++) {
      const hw = Math.max(2, P(4.5 - i * 0.55));
      const yy = y - P(37 + i * 2.8);
      h.R(x - hw, yy, hw * 2, Math.max(2, P(2.4)), "#1a1020");
      h.R(x - hw + 1, yy + 1, Math.max(1, hw * 2 - 2), Math.max(1, P(1.2)), i % 2 === 0 ? "#ffd44f" : "#c7851a");
    }
    h.R(x - 1, y - P(60), 2, Math.max(4, P(8)), "#ffd95e");
    h.P(x, y - P(61), "#ffffff");
  }

  // ===== 2. ศาลาทรงไทย / วิหารน้อย (ใช้ทั้งอยุธยาและตลาดน้ำ) =====
  function drawSala(h, x, y, theme, lights) {
    const isAy = theme === "ayutthaya";
    h.Shadow(x + 5, y + 4, 31, 13, 0.32);

    // ฐานยกพื้น
    h.R(x - 27, y - 9, 54, 15, "#1a1020");
    h.R(x - 26, y - 8, 52, 13, isAy ? "#e0cbb0" : "#b8824f");
    h.R(x - 26, y - 8, 52, 2, isAy ? "#faf0d9" : "#dea972");
    h.R(x - 26, y + 1, 52, 4, isAy ? "#7d5434" : "#61381c");

    // บันไดหน้า
    h.R(x - 10, y - 2, 20, 10, "#1a1020");
    h.R(x - 9, y - 1, 18, 8, isAy ? "#d4b88e" : "#a36d3e");
    h.R(x - 9, y + 2, 18, 1, "#5c361d"); h.R(x - 9, y + 5, 18, 1, "#5c361d");

    // เสาไม้แดงตัดทอง 4 ต้น
    for (const dx of [-22, -8, 8, 22]) {
      h.R(x + dx - 2, y - 28, 4, 21, "#1a1020");
      h.R(x + dx - 1, y - 27, 2, 19, isAy ? "#a6282b" : "#784421");
      h.R(x + dx - 2, y - 28, 4, 2, "#f5b824");
    }

    // ของข้างใน: อยุธยา = พระพุทธรูปทองเรืองแสง | ตลาดน้ำ = แผงขายของ
    if (isAy) {
      h.R(x - 7, y - 16, 14, 9, "#1a1020");
      h.R(x - 6, y - 15, 12, 7, "#8a5624");
      h.Ell(x, y - 19, 4, 4, "#f5b824");
      h.Ell(x, y - 23, 2.2, 2.2, "#ffe678");
      h.P(x, y - 26, "#fff7cc");
      if (lights) lights.push({ x: x * 3, y: (y - 18) * 3, r: 62, color: "255, 210, 95" });
    } else {
      h.R(x - 16, y - 14, 32, 6, "#1a1020");
      h.R(x - 15, y - 13, 30, 4, "#a66c38");
      ["#f97316", "#22c55e", "#facc15", "#ec4899"].forEach((col, i) => h.R(x - 12 + i * 7, y - 16, 5, 3, col));
    }

    // หลังคาจั่วไทย 2 ชั้น (ขอบเขียวมรกต + กระเบื้องแดงชาด + ใบระกาทอง + ช่อฟ้า)
    const drawTier = (yT, yB, wT, wB) => {
      h.Poly([[x - wT - 2, yT - 1], [x + wT + 2, yT - 1], [x + wB + 3, yB + 2], [x - wB - 3, yB + 2]], "#1a1020");
      h.Poly([[x - wT, yT], [x + wT, yT], [x + wB + 1, yB], [x - wB - 1, yB]], "#1a6e58");
      h.Poly([[x - wT + 3, yT + 2], [x + wT - 3, yT + 2], [x + wB - 4, yB - 2], [x - wB + 4, yB - 2]], "#a83622");
      for (let yy = yT + 3; yy < yB - 2; yy += 3) {
        const t = (yy - yT) / (yB - yT);
        const hw = Math.round((wT - 3) + (wB - wT) * t);
        h.R(x - hw, yy, hw * 2, 1, yy % 6 === 0 ? "#dc6234" : "#7d2416");
        h.R(x - hw, yy, Math.round(hw * 0.65), 1, "#eb7f44");
      }
      h.Line(x - wT, yT, x - wB - 1, yB, "#f5b824", 1);
      h.Line(x + wT, yT, x + wB, yB, "#f5b824", 1);
      // หางหงส์
      h.R(x - wB - 3, yB - 3, 2, 5, "#f5b824"); h.P(x - wB - 4, yB - 4, "#fff2a6");
      h.R(x + wB + 1, yB - 3, 2, 5, "#f5b824"); h.P(x + wB + 2, yB - 4, "#fff2a6");
    };
    drawTier(y - 44, y - 26, 24, 34);
    drawTier(y - 56, y - 40, 14, 24);

    // หน้าบันทอง & ช่อฟ้า
    h.Poly([[x - 13, y - 27], [x, y - 50], [x + 13, y - 27]], "#1a1020");
    h.Poly([[x - 11, y - 28], [x, y - 47], [x + 11, y - 28]], "#f5b824");
    h.Poly([[x - 8, y - 29], [x, y - 42], [x + 8, y - 29]], "#9c1f24");
    h.R(x - 15, y - 58, 30, 3, "#1a1020");
    h.R(x - 14, y - 57, 28, 2, "#f5b824");
    h.Line(x - 15, y - 57, x - 18, y - 64, "#f5b824", 1); h.P(x - 19, y - 65, "#fff5b8");
    h.Line(x + 15, y - 57, x + 18, y - 64, "#f5b824", 1); h.P(x + 18, y - 65, "#fff5b8");
    h.P(x, y - 53, "#fff6c2");
  }

  // ===== 3. ศาลพระภูมิ / ซุ้มบูชา =====
  function drawShrine(h, x, y, lights) {
    h.Shadow(x + 2, y + 2, 9, 4, 0.30);
    // แท่น & เสา
    h.R(x - 6, y - 4, 12, 6, "#1a1020"); h.R(x - 5, y - 3, 10, 4, "#e6dac3");
    h.R(x - 3, y - 16, 6, 13, "#1a1020"); h.R(x - 2, y - 15, 4, 11, "#f2e7d0"); h.R(x - 2, y - 15, 1, 11, "#ffffff");
    // ฐานศาล & พวงมาลัยดอกดาวเรือง
    h.R(x - 10, y - 19, 20, 4, "#1a1020"); h.R(x - 9, y - 18, 18, 2, "#f5b824");
    h.P(x - 7, y - 16, "#ff7aa2"); h.P(x - 5, y - 15, "#ffd44f");
    h.P(x + 6, y - 16, "#ffd44f"); h.P(x + 4, y - 15, "#ff7aa2");
    // ตัวเรือนศาล & ซุ้มไฟ
    h.R(x - 7, y - 27, 14, 9, "#1a1020"); h.R(x - 6, y - 26, 12, 7, "#faf0d7");
    h.R(x - 2, y - 25, 4, 6, "#8c1d24"); h.R(x - 1, y - 23, 2, 4, "#ffdc6b");
    // หลังคาจั่วแดงทอง
    h.Poly([[x - 11, y - 26], [x, y - 38], [x + 11, y - 26]], "#1a1020");
    h.Poly([[x - 9, y - 27], [x, y - 36], [x + 9, y - 27]], "#c42e2b");
    h.Line(x - 9, y - 27, x, y - 36, "#f5b824", 1);
    h.Line(x + 9, y - 27, x, y - 36, "#f5b824", 1);
    h.R(x - 1, y - 41, 2, 5, "#f5b824"); h.P(x, y - 42, "#fff5c0");
    if (lights) lights.push({ x: x * 3, y: (y - 23) * 3, r: 44, color: "255, 200, 90" });
  }

  // ===== 4. เรือพายตลาดน้ำ =====
  function drawBoat(h, x, y) {
    // ระลอกน้ำรอบท้องเรือ
    h.Ell(x, y + 3, 25, 7, "rgba(186, 230, 253, 0.35)");
    h.Ell(x, y + 2, 22, 6, "rgba(10, 45, 58, 0.45)");
    // ตัวเรือไม้สักหัวเชิด
    h.Poly([[x - 23, y - 3], [x - 16, y + 5], [x + 16, y + 5], [x + 23, y - 3], [x + 18, y - 1], [x - 18, y - 1]], "#1a1020");
    h.Poly([[x - 21, y - 2], [x - 15, y + 4], [x + 15, y + 4], [x + 21, y - 2], [x + 17, y], [x - 17, y]], "#784523");
    h.R(x - 17, y - 1, 34, 2, "#a86b3a");
    h.R(x - 24, y - 6, 3, 5, "#1a1020"); h.R(x - 23, y - 5, 1, 3, "#c48850");
    h.R(x + 21, y - 6, 3, 5, "#1a1020"); h.R(x + 22, y - 5, 1, 3, "#c48850");
    // ตะกร้าผักผลไม้สีสด
    const goods = [[-13, "#f97316"], [-7, "#22c55e"], [-1, "#facc15"], [5, "#ef4444"], [11, "#ec4899"]];
    for (const [dx, col] of goods) {
      h.R(x + dx - 1, y - 6, 6, 5, "#1a1020");
      h.R(x + dx, y - 5, 4, 3, col);
      h.P(x + dx + 1, y - 5, "#fff8d6");
    }
    // แม่ค้าใส่เสื้อม่อฮ่อม + งอบ
    h.R(x - 3, y - 12, 7, 7, "#1a1020");
    h.R(x - 2, y - 11, 5, 5, "#1e4d8c");
    h.Poly([[x - 8, y - 12], [x, y - 19], [x + 8, y - 12]], "#1a1020");
    h.Poly([[x - 6, y - 13], [x, y - 17], [x + 6, y - 13]], "#e0bc6c");
    h.P(x - 1, y - 16, "#fff0ad");
    // ไม้พาย
    h.Line(x + 4, y - 7, x + 13, y + 6, "#543018", 1);
  }

  // ===== 5. ต้นตาล / ต้นมะพร้าว =====
  function drawPalm(h, x, y) {
    h.Shadow(x + 9, y + 3, 18, 6, 0.27);
    let tx = x, ty = y;
    for (let i = 0; i < 46; i += 3) {
      const t = i / 46;
      tx = x + Math.sin(t * 1.4) * 9;
      ty = y - i;
      const w = Math.round(6 - t * 2);
      h.R(tx - w / 2, ty - 2, w, 4, "#1a1020");
      h.R(tx - w / 2 + 1, ty - 1, Math.max(2, w - 2), 2, i % 6 === 0 ? "#a37044" : "#754c2b");
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      for (let d = 2; d <= 22; d += 2) {
        const px = tx + Math.cos(a) * d;
        const py = ty + Math.sin(a) * d * 0.62 + (d * d) / 56;
        const col = d < 10 ? "#70ad42" : d < 16 ? "#3f8031" : "#224f20";
        h.R(px - 2, py - 2, 4, 4, "#1a1020");
        h.R(px - 1, py - 1, 3, 2, col);
      }
    }
    h.Ell(tx - 2, ty + 2, 2.2, 2, "#6b3b1e");
    h.Ell(tx + 2, ty + 1, 2.2, 2, "#8c5229");
  }

  // ===== 6. เสาโคมประทีปไทย =====
  function drawLantern(h, x, y, lights) {
    h.Shadow(x + 2, y + 2, 6, 2.5, 0.30);
    h.R(x - 3, y - 3, 6, 4, "#1a1020"); h.R(x - 2, y - 2, 4, 2, "#8c6b48");
    h.R(x - 2, y - 22, 4, 20, "#1a1020"); h.R(x - 1, y - 21, 2, 19, "#6e3e1e");
    h.R(x - 5, y - 24, 10, 3, "#1a1020"); h.R(x - 4, y - 23, 8, 1, "#f5b824");
    h.R(x - 4, y - 31, 8, 9, "#1a1020");
    h.R(x - 3, y - 30, 6, 7, "#dc2626");
    h.R(x - 2, y - 29, 4, 5, "#fbbf24");
    h.R(x - 1, y - 28, 2, 3, "#fffbeb");
    h.P(x, y - 21, "#f5b824"); h.P(x, y - 20, "#ef4444"); // พู่ห้อย
    if (lights) lights.push({ x: x * 3, y: (y - 26) * 3, r: 86, color: "255, 192, 84" });
  }

  function draw(c, theme, obstacles, lights, sparkles, propCtx) {
    const list = DECO[theme];
    if (!list) return;
    const h = helpers(c);

    // ชั้นพื้นก่อนเสมอ (ไม่มี collision)
    if (theme === "ayutthaya") drawAyutthayaGround(h, lights, sparkles);
    else if (theme === "talad") drawTaladGround(h, lights);

    // ชั้นสิ่งปลูกสร้างเรียงจากบนลงล่าง (Y-sort)
    list
      .slice()
      .sort((a, b) => a[2] - b[2])
      .forEach(([k, x, y, r]) => {
        // แต่ละชิ้นเป็น sprite แยก เพื่อ Y-sort กับตัวละคร
        const s = r / 18;
        const [x1, y1, x2, y2, foot, fade] = {
          chedi: [-32 * s, -62 * s - 4, 32 * s, 14 * s + 3, 2, true],
          sala: [-40, -68, 41, 19, 8, true],
          shrine: [-14, -44, 15, 8, 2, true],
          boat: [-28, -22, 28, 12, 5, false],
          palm: [-28, -76, 44, 12, 2, true],
          lantern: [-9, -34, 11, 7, 1, false],
        }[k];
        const ph = helpers(propCtx(x + x1, y + y1, x + x2, y + y2, y + foot, fade));
        if (k === "chedi") drawChedi(ph, x, y, r, lights);
        else if (k === "sala") drawSala(ph, x, y, theme, lights);
        else if (k === "shrine") drawShrine(ph, x, y, lights);
        else if (k === "boat") drawBoat(ph, x, y);
        else if (k === "palm") drawPalm(ph, x, y);
        else if (k === "lantern") drawLantern(ph, x, y, lights);
        // จุดชนคิดเฉพาะฐาน ส่วนบน (หลังคา/ยอด) เดินลอดด้านหลังได้
        if (k === "chedi") obstacles.rects.push({ x1: x - 20 * s, y1: y - 12 * s, x2: x + 20 * s, y2: y + 1 });
        else if (k === "sala") obstacles.rects.push({ x1: x - 27, y1: y - 12, x2: x + 27, y2: y + 8 });
        else if (r) obstacles.circles.push({ x, y: y - 2, r });
      });
  }

  return { draw };
})();