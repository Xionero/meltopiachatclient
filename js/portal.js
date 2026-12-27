// เอฟเฟกต์ประตูวาปแบบ pixel art (วาดความละเอียดต่ำแล้วขยายแบบคม)
window.PortalFX = (function () {
  const PX = 3,        // 1 พิกเซลอาร์ต = 3 px ในโลกเกม
    FRAMES = 16, FPS = 12;
  // สีวังวน: มืด -> สว่าง
  const THEMES = {
    arcane: ["#1e0b4b", "#5b21b6", "#a855f7", "#e9d5ff"],
    ice:    ["#082f49", "#0369a1", "#38bdf8", "#e0f2fe"],
    fire:   ["#450a0a", "#b91c1c", "#f97316", "#fef08a"],
    forest: ["#052e16", "#15803d", "#4ade80", "#dcfce7"],
    water:  ["#042f2e", "#0f766e", "#2dd4bf", "#ccfbf1"],
    gold:   ["#431407", "#b45309", "#fbbf24", "#fef9c3"],
  };
  const DEST = { snowfield: "ice", glacier: "ice", volcano: "fire", boss_arena: "fire", forest: "forest", floating_market: "water", ayutthaya: "gold", town: "gold" };
  const OUT = "#14101f", STONE = ["#3b3654", "#5d5780", "#837ca8", "#b3adcf"];
  const themeOf = (w) => THEMES[DEST[w.to]] || THEMES.arcane;
  const cache = new Map();

  function sprite(key, w, h, paint) {
    let cv = cache.get(key);
    if (cv) return cv;
    cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d");
    paint((x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); });
    cache.set(key, cv);
    return cv;
  }

  // รูปทรงซุ้มประตู 32x32: ครึ่งวงกลมด้านบน + เสาตรง + ฐาน
  const inArch = (x, y, r) => y < 15 ? Math.hypot(x + 0.5 - 16, y + 0.5 - 15) <= r : Math.abs(x + 0.5 - 16) <= r;
  const isStone = (x, y) => y >= 0 && y < 31 && ((inArch(x, y, 14.6) && !inArch(x, y, 10)) || (y >= 27 && x >= 0 && x < 32 && Math.abs(x + 0.5 - 16) > 9));
  const isHole = (x, y) => y >= 0 && y < 30 && inArch(x, y, 10);

  function gate(colors, f) {
    const t = f / FRAMES, TAU = Math.PI * 2;
    return sprite(`gate${colors[2]}${f}`, 32, 32, (dot) => {
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        if (isHole(x, y)) { // วังวน 3 แฉก หมุนครบรอบพอดีใน 16 เฟรม
          const dx = x + 0.5 - 16, dy = (y + 0.5 - 18) * 0.82;
          const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
          let v = 0.5 + 0.5 * Math.sin(a * 3 + d * 0.85 - t * TAU);
          v = v * 2.1 + Math.max(0, 1.5 - d / 3.5) + ((x + y) % 2) * 0.35; // dithering
          if (!inArch(x, y, 8.6)) v = 2.2 + Math.sin(a * 5 + t * TAU); // ขอบเรืองแสง
          dot(x, y, colors[Math.max(0, Math.min(3, Math.floor(v)))]);
        } else if (isStone(x, y)) {
          const edge = !isStone(x - 1, y) || !isStone(x + 1, y) || !isStone(x, y - 1) || !isStone(x, y + 1);
          const seam = y >= 27 ? y === 28 : y >= 15 ? (y - 15) % 4 === 0 : Math.floor((Math.atan2(15 - y, x - 15.5) / Math.PI) * 30) % 6 === 0;
          const lit = !isStone(x - 2, y - 1) || !isStone(x, y - 2);
          dot(x, y, edge ? OUT : seam ? STONE[0] : lit ? STONE[3] : x < 16 ? STONE[2] : STONE[1]);
        }
      }
      // อักขระรูนบนเสา สว่างไล่กันจากล่างขึ้นบน
      [[3, 24], [3, 20], [4, 12], [8, 5], [23, 5], [27, 12], [28, 20], [28, 24]].forEach(([x, y], i) => {
        const rank = Math.min(i, 7 - i);
        const c = (f >> 2) === rank ? colors[3] : colors[2];
        dot(x, y, c); dot(x, y + 1, c); dot(x + (i < 4 ? 1 : -1), y, c);
      });
      // อัญมณียอดซุ้ม
      for (let y = 0; y < 7; y++) for (let x = 12; x < 20; x++) {
        const d = Math.abs(x - 15.5) + Math.abs(y - 3);
        if (d <= 4) dot(x, y, d > 3 ? OUT : d <= 1.5 && f < 8 ? colors[3] : x < 16 ? colors[2] : colors[1]);
      }
    });
  }

  // วงเวทบนพื้น
  function circle(colors, f) {
    return sprite(`circle${colors[2]}${f}`, 36, 20, (dot) => {
      for (let y = 0; y < 20; y++) for (let x = 0; x < 36; x++) {
        const dx = (x + 0.5 - 18) / 17.5, dy = (y + 0.5 - 10) / 9.5;
        const d = Math.hypot(dx, dy);
        if (d > 1) continue;
        const turn = Math.atan2(dy, dx) / (Math.PI * 2) + 1;
        const wave = 1 - f / FRAMES; // คลื่นวิ่งออกจากกลาง
        if (d > 0.88) dot(x, y, Math.floor(turn * 16 + f / 8) % 2 ? colors[2] : colors[1]);
        else if (d > 0.66 && d < 0.78) { if (Math.floor(turn * 8 - f / 8 + 8) % 2) dot(x, y, colors[3]); else dot(x, y, colors[1]); }
        else if (Math.abs(d - (1 - wave) * 0.66) < 0.07) dot(x, y, colors[2]);
        else if ((x + y) % 2) dot(x, y, colors[0]);
      }
    });
  }

  const frameAt = () => Math.floor(performance.now() * 0.001 * FPS) % FRAMES;
  function blit(ctx, cv, x, y) {
    ctx.drawImage(cv, Math.round(x), Math.round(y), cv.width * PX, cv.height * PX);
  }

  // วาดบนพื้น (ก่อนตัวละคร)
  function drawGround(ctx, w, label) {
    const c = themeOf(w);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.9;
    blit(ctx, circle(c, frameAt()), w.x - 54, w.y - 26);
    ctx.globalAlpha = 1;
    // ป้ายชื่ออยู่ใต้ประตู จึงไม่หลุดขอบแผนที่ด้านบน
    ctx.font = "bold 14px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    const tw = Math.ceil(ctx.measureText(label).width / 2) * 2 + 16;
    const lx = Math.round(w.x - tw / 2), ly = Math.round(w.y + 36);
    ctx.fillStyle = OUT; ctx.fillRect(lx - 3, ly, tw + 6, 21); ctx.fillRect(lx, ly - 3, tw, 27);
    ctx.fillStyle = c[1]; ctx.fillRect(lx, ly, tw, 21);
    ctx.fillStyle = OUT; ctx.fillRect(lx + 3, ly + 3, tw - 6, 15);
    ctx.fillStyle = c[3]; ctx.fillText(label, w.x, ly + 15);
    ctx.restore();
  }

  // ตัวซุ้มประตู + ละอองแสง (เข้า Y-sort พร้อมตัวละคร)
  function drawGate(ctx, w) {
    const c = themeOf(w), t = performance.now() * 0.001;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // แสงเรืองแบบขั้นบันได
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = c[1];
    ctx.globalAlpha = 0.07 + 0.03 * Math.sin(t * 3);
    [[60, 54], [48, 66], [36, 78]].forEach(([hw, hh]) => ctx.fillRect(Math.round(w.x - hw), Math.round(w.y - 40 - hh / 2), hw * 2, hh));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    blit(ctx, gate(c, frameAt()), w.x - 48, w.y - 87);
    // ละอองแสงลอยขึ้น
    for (let i = 0; i < 14; i++) {
      const p = (t * (0.3 + (i % 4) * 0.08) + i * 0.618) % 1;
      const x = w.x + Math.sin(i * 2.4 + p * 4) * (16 + (i * 7) % 34);
      const y = w.y + 8 - p * 90;
      const s = p < 0.6 && i % 3 === 0 ? PX * 2 : PX;
      ctx.globalAlpha = Math.min(1, (1 - p) * 1.8);
      ctx.fillStyle = i % 2 ? c[3] : c[2];
      ctx.fillRect(Math.round(x / PX) * PX, Math.round(y / PX) * PX, s, s);
    }
    ctx.restore();
  }

  return { drawGround, drawGate };
})();
