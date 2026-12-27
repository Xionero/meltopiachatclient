// login.js — หน้า Login วาดด้วย canvas (pixel art) แทนไฟล์ CSS
// ช่องกรอก/ปุ่มจริงวางโปร่งใสทับบน canvas เพื่อให้คีย์บอร์ดมือถือ, Tab, Enter และการจำรหัสของเบราว์เซอร์ใช้ได้ตามเดิม
function togglePinVisibility() {
  const i = document.getElementById("loginPin");
  i.type = i.type === "password" ? "text" : "password";
}
(function () {
  const $ = (id) => document.getElementById(id);
  const set = (el, s) => Object.assign(el.style, s);
  const auth = $("authScreen"), game = $("gameScreen"), cv = $("loginCanvas"), c = cv.getContext("2d");
  const FONT = "Prompt, 'Segoe UI', Tahoma, sans-serif";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- จัดหน้าเกม (แทนของเดิมใน style.css) ----------
  set(document.body, { margin: "0", overflow: "hidden", background: "#070b14", fontFamily: FONT });
  set(game, { position: "fixed", inset: "0", zIndex: "10", background: "#000", alignItems: "center", justifyContent: "center", overflow: "hidden" });
  set($("gameCanvas"), { display: "block", background: "#232a3b", userSelect: "none", webkitUserSelect: "none", webkitTouchCallout: "none", touchAction: "none" });
  set(auth, { position: "fixed", inset: "0", overflow: "hidden" });
  set(cv, { position: "absolute", left: "0", top: "0", touchAction: "none" });
  auth.querySelectorAll("input,button").forEach((el) =>
    set(el, { position: "absolute", opacity: "0", margin: "0", padding: "0", border: "0", cursor: el.type === "text" || el.type === "password" ? "text" : "pointer" }));

  // ---------- สถานะ ----------
  let W = 0, H = 0, dpr = 1, P = 3, bg = null, raf = 0, scroll = 0, maxScroll = 0, hover = null, down = null, lastFocus = null;
  auth.addEventListener("pointerover", (e) => (hover = e.target));
  auth.addEventListener("pointerdown", (e) => (down = e.target));
  addEventListener("pointerup", () => (down = null));
  addEventListener("pointercancel", () => (down = null));
  auth.addEventListener("wheel", (e) => (scroll += e.deltaY), { passive: true });
  let dragY = null;
  cv.addEventListener("pointerdown", (e) => { dragY = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => { if (dragY !== null) { scroll += dragY - e.clientY; dragY = e.clientY; } });
  cv.addEventListener("lostpointercapture", () => (dragY = null));
  auth.addEventListener("scroll", () => { auth.scrollTop = auth.scrollLeft = 0; });

  // ---------- ตัวช่วยวาด ----------
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // กล่องมุมหยักแบบ pixel
  function box(x, y, w, h, fill, line, u = 3) {
    R(x + u, y, w - u * 2, h, line); R(x, y + u, w, h - u * 2, line);
    R(x + u * 2, y + u, w - u * 4, h - u * 2, fill); R(x + u, y + u * 2, w - u * 2, h - u * 4, fill);
  }
  function text(str, x, y, size, col, align = "left", weight = 500) {
    c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = col; c.textAlign = align; c.textBaseline = "middle";
    c.fillText(str, x, y);
  }
  function wrap(str, width, size) {
    c.font = `500 ${size}px ${FONT}`;
    const parts = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter("th", { granularity: "word" }).segment(str)].map((s) => s.segment) : [...str];
    const lines = [""];
    for (const p of parts) {
      if (lines[lines.length - 1] && c.measureText(lines[lines.length - 1] + p).width > width) lines.push("");
      lines[lines.length - 1] += p;
    }
    return lines;
  }
  const GLYPH = { R: "11110 10001 10001 11110 10100 10010 10001", P: "11110 10001 10001 11110 10000 10000 10000", G: "01111 10000 10000 10111 10001 10001 01111",
    C: "01111 10000 10000 10000 10000 10000 01111", H: "10001 10001 10001 11111 10001 10001 10001", A: "01110 10001 10001 11111 10001 10001 10001",
    T: "11111 00100 00100 00100 00100 00100 00100", W: "10001 10001 10001 10101 10101 11011 10001", O: "01110 10001 10001 10001 10001 10001 01110",
    L: "10000 10000 10000 10000 10000 10000 11111", D: "11110 10001 10001 10001 10001 10001 11110" };
  function pixelWord(str, cx, y, u, col) {
    let x = Math.round(cx - ((str.length * 6 - 1) * u) / 2);
    for (const ch of str) {
      const rows = GLYPH[ch] ? GLYPH[ch].split(" ") : [];
      for (const [dx, dy, color] of [[u, u, "#05080f"], [0, 0, col]])
        rows.forEach((row, j) => [...row].forEach((b, i) => b === "1" && R(x + i * u + dx, y + j * u + dy, u, u, color)));
      x += 6 * u;
    }
  }

  // ---------- ฉากหลัง pixel art (วาดครั้งเดียวต่อขนาดจอ) ----------
  let gw = 0, gh = 0, ground = 0;
  function buildScene() {
    P = Math.max(2, Math.round(Math.min(W, H) / 220));
    gw = Math.ceil(W / P); gh = Math.ceil(H / P); ground = Math.round(gh * 0.8);
    bg = document.createElement("canvas"); bg.width = gw; bg.height = gh;
    const g = bg.getContext("2d");
    const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    ["#070b14", "#0a1122", "#0e1a33", "#132545", "#1a3357", "#234368"].forEach((col, i) => r(0, (ground / 6) * i, gw, ground / 6 + 1, col));
    const mx = gw * 0.12, my = gh * 0.14;
    for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++)
      if (x * x + y * y <= 121) r(mx + x, my + y, 1, 1, (x - 4) ** 2 + (y + 3) ** 2 < 30 ? "#cfe8f5" : "#f1f9ff");
    const hills = (base, amp, len, col) => { for (let x = 0; x < gw; x++) { const y = base - Math.abs(Math.sin(x / len) + Math.sin(x / (len * 0.37)) * 0.35) * amp; r(x, y, 1, ground - y, col); } };
    hills(ground - 14, 34, 47, "#16304d");
    // ปราสาทไกล ๆ
    const kx = Math.round(gw * 0.34), ky = ground - 18;
    [[-22, 30, 9], [-10, 22, 20], [12, 38, 10]].forEach(([dx, h, w]) => {
      r(kx + dx, ky - h, w, h + 18, "#0f2036");
      for (let i = 0; i < w; i += 4) r(kx + dx + i, ky - h - 3, 2, 3, "#0f2036");
      r(kx + dx + w / 2 - 1, ky - h + 6, 2, 3, "#fbbf24");
    });
    hills(ground - 2, 16, 29, "#10283a");
    const pine = (x, h, col) => { r(x - 1, ground - 4, 3, 5, "#1a120e"); for (let i = 0; i < h; i++) { const w = 2 + ((i % 9) + i / 3) * 0.9; r(x - w / 2, ground - 3 - h + i, w, 1, col); } };
    for (let x = 6, i = 0; x < gw; x += 17 + ((i * 7) % 13), i++) pine(x, 18 + ((i * 11) % 17), i % 2 ? "#123329" : "#0e2a24");
    r(0, ground, gw, gh - ground, "#1d4f38"); r(0, ground, gw, 2, "#479966"); r(0, ground + 14, gw, gh, "#173f2e");
    for (let i = 0; i < gw * 1.4; i++) {
      const x = (i * 73) % gw, y = ground + 4 + ((i * 37) % Math.max(1, gh - ground - 4));
      r(x, y, 1, 2, i % 9 ? "#2e734e" : "#7dd3fc");
    }
  }

  // ---------- ตัวละครและมอนสเตอร์ใช้สไปรต์จากในเกม ----------
  function actors(cx, t, width) {
    const gy = ground * P, k = P, size = 64 * k;
    // กองไฟ
    const f = still ? 0 : Math.floor(t / 130) % 3;
    R(cx - 9 * k, gy + 2 * k, 18 * k, 3 * k, "#4a2c1a");
    [["#ea580c", 10, 12 + f], ["#fbbf24", 6, 9 - f], ["#fef3c7", 2, 5]].forEach(([col, w, h]) => {
      R(cx - (w / 2) * k, gy + 2 * k - h * k, w * k, h * k, col); R(cx - (w / 4) * k, gy - h * k, (w / 2) * k, 2 * k, col);
    });
    if (!window.ChibiSprite || !window.PixelWeapons) return;
    const gap = Math.min(48 * k, width * 0.3);
    [[-gap, "outfit_gakuran", "night_tousle", "bamboo_sword", false], [gap, "outfit_seifuku", "hime_blossom", "basic_staff", true]].forEach(([dx, clothes, hair, wp, flip], i) => {
      const x = cx + dx - size / 2, y = gy - size + 7 * k;
      ChibiSprite.draw(c, x, y, size, size, { equipped: { clothes, hair }, flipLeft: flip, idlePhase: !still && Math.floor(t / 500 + i) % 2 });
      // ตัวที่หันซ้ายต้องกลับภาพอาวุธด้วย ให้หัวคทาชี้ออกนอกตัว
      c.save();
      if (flip) { c.translate(2 * x + size, 0); c.scale(-1, 1); }
      PixelWeapons.drawWeapon(c, wp, x + 42 * k, y + 34 * k, 20 * k);
      c.restore();
    });
    if (window.PixelMonsters) {
      c.imageSmoothingEnabled = false;
      [["slime", -1], ["slime_green", 1]].forEach(([id, side], i) => {
        const hop = still ? 0 : Math.round(Math.abs(Math.sin(t / 420 + i * 1.7)) * 4) * k;
        if (width >= 200 * k) c.drawImage(PixelMonsters.getCanvas(id), cx + side * Math.min(gap * 2, width / 2 - 26 * k) - 24 * k, gy - 38 * k - hop, 48 * k, 48 * k);
      });
    }
  }

  // ---------- องค์ประกอบหน้า Login ----------
  function place(el, x, y, w, h) {
    set(el, { left: x + "px", top: y + "px", width: w + "px", height: h + "px", display: w ? "block" : "none" });
  }
  const focused = (el) => document.activeElement === el && (el.tagName === "INPUT" || el.matches(":focus-visible"));

  function button(el, x, y, w, h, s, label, face, edge, ink) {
    const off = el.disabled, press = !off && down === el ? 3 * s : 0;
    if (focused(el)) box(x - 3 * s, y - 3 * s, w + 6 * s, h + 10 * s, "#f8fafc", "#f8fafc", 3 * s);
    box(x, y + 4 * s, w, h, edge, edge, 3 * s);
    box(x, y + press, w, h, off ? "#475569" : face, edge, 3 * s);
    if (!off && hover === el) R(x + 6 * s, y + press + 4 * s, w - 12 * s, 3 * s, "rgba(255,255,255,.45)");
    text(label, x + w / 2, y + press + h / 2, 15 * s, off ? "#cbd5e1" : ink, "center", 700);
    place(el, x, y, w, h);
  }

  function field(id, label, x, y, w, s, rightPad = 0) {
    const el = $(id), on = document.activeElement === el, h = 36 * s, ty = y + 18 * s;
    text(label, x, ty, 12.5 * s, "#cbd5e1");
    box(x, ty + 12 * s, w, h, "#060a14", on ? "#38bdf8" : "#334766", 2 * s);
    const ix = x + 12 * s, iw = w - 24 * s - rightPad, iy = ty + 12 * s, size = 16 * s;
    place(el, ix, iy, iw, h);
    set(el, { fontFamily: FONT, fontSize: size + "px" });
    const val = el.type === "password" ? "•".repeat(el.value.length) : el.value;
    c.save(); c.beginPath(); c.rect(ix, iy, iw, h); c.clip();
    c.font = `500 ${size}px ${FONT}`;
    const tx = ix - el.scrollLeft, at = (n) => tx + c.measureText(val.slice(0, n)).width;
    let a = val.length, b = val.length;
    try { a = el.selectionStart ?? a; b = el.selectionEnd ?? b; } catch (e) {}
    if (on && a !== b) R(at(a), iy + 8 * s, at(b) - at(a), h - 16 * s, "#1d4ed8");
    text(val || el.placeholder, val ? tx : ix, iy + h / 2, size, val ? "#f8fafc" : "#56688a");
    if (on && a === b && Math.floor(performance.now() / 530) % 2 === 0) R(at(b), iy + 9 * s, 2 * s, h - 18 * s, "#7dd3fc");
    c.restore();
    return y + 66 * s;
  }

  function draw(t) {
    raf = requestAnimationFrame(draw);
    if (auth.classList.contains("hidden")) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(bg, 0, 0, gw * P, gh * P);
    for (let i = 0; i < 46; i++)
      if (still || (Math.floor(t / 400) + i) % 7) R(((i * 97) % gw) * P, ((i * 53) % Math.round(ground * 0.55)) * P, P, P, i % 5 ? "#8fb4d9" : "#fff");

    const reg = !$("registerForm").classList.contains("hidden");
    const msg = $("authMsg"), install = $("installBtn"), canInstall = !install.classList.contains("hidden"), hint = $("installHint").textContent;
    const wide = W > H && W >= 620;
    const top = canInstall ? 58 : 10;
    const PW = 340, base = reg ? 350 : 312;
    const colW = wide ? W * 0.5 : W;
    let s = Math.min(1.35, (colW - 24) / PW, (H - top - 10 - (wide ? 0 : 92)) / (base + (msg.textContent ? 44 : 0)));
    s = Math.max(s, Math.min(0.9, (colW - 24) / PW));
    const lines = msg.textContent ? wrap(msg.textContent, (PW - 60) * s, 12.5 * s) : [];
    const ph = (base + (lines.length ? lines.length * 18 + 20 : 0)) * s, pw = PW * s;
    const head = wide ? 0 : 92, total = head + ph;
    maxScroll = Math.max(0, total + top + 10 - H);
    scroll = Math.max(0, Math.min(maxScroll, scroll));
    const px = Math.round(wide ? W * 0.74 - pw / 2 : (W - pw) / 2);
    const oy = Math.round(maxScroll ? top - scroll : top + Math.max(0, (H - top - 10 - total) / (wide ? 2 : 3)));
    const py = oy + head;

    const hero = wide ? W * 0.26 : W / 2;
    if (wide || H - (py + ph) > 62 * P) actors(hero, t, colW);
    const u = Math.max(2, Math.floor(Math.min(colW - 30, 460) / 84));
    const ly = wide ? Math.max(top, H * 0.16) : oy + 4;
    pixelWord("RPG CHAT", hero, ly, wide ? u : 3, "#7dd3fc");
    pixelWord("WORLD", hero, ly + (wide ? u : 3) * 9, wide ? u : 3, "#6ee7b7");
    if (wide) text("เข้าด้วย YouTube @handle และรหัส PIN 4 หลัก", hero, ly + u * 19, 13, "#dbeafe", "center");

    // หน้าต่าง RPG
    box(px - 3 * s, py - 3 * s, pw + 6 * s, ph + 6 * s, "#05080f", "#05080f", 5 * s);
    box(px, py, pw, ph, "#111c33", "#5b86b5", 4 * s);
    const x = px + 24 * s, w = pw - 48 * s;
    let y = py + 16 * s;

    [["tabLogin", "เข้าสู่เกม", !reg], ["tabReg", "สมัครสมาชิก", reg]].forEach(([id, label, on], i) => {
      const el = $(id), tx = x + (w / 2) * i;
      box(tx, y, w / 2 - 3 * s, 32 * s, on ? "#24466b" : "#0b1324", focused(el) ? "#f8fafc" : on ? "#7dd3fc" : "#26364f", 2 * s);
      text(label, tx + w / 4, y + 16 * s, 13.5 * s, on || hover === el ? "#f0f9ff" : "#8296b5", "center", 600);
      place(el, tx, y, w / 2 - 3 * s, 32 * s);
    });
    y += 40 * s;

    const eye = document.querySelector(".pin-toggle"), remember = $("rememberMe");
    const registerBtn = $("registerForm").querySelector("button");
    if (!reg) {
      ["regHandle", "regPin", "regPin2"].forEach((id) => place($(id), 0, 0, 0, 0));
      place(registerBtn, 0, 0, 0, 0);
      y = field("loginHandle", "YouTube Handle (ID)", x, y, w, s);
      const py2 = y;
      y = field("loginPin", "รหัส PIN 4 หลัก", x, y, w, s, 36 * s);
      // ปุ่มรูปตา
      const ex = x + w - 34 * s, ey = py2 + 30 * s + 18 * s, col = hover === eye || focused(eye) ? "#f8fafc" : "#7d92b3";
      [[6, -6, 10, 2], [2, -4, 4, 2], [16, -4, 4, 2], [0, -2, 2, 4], [20, -2, 2, 4], [2, 2, 4, 2], [16, 2, 4, 2], [6, 4, 10, 2], [8, -2, 6, 4]]
        .forEach(([a, b, cw, ch]) => R(ex + a * s, ey + b * s, cw * s, ch * s, col));
      if ($("loginPin").type === "text") for (let i = 0; i < 8; i++) R(ex + (3 + i * 2) * s, ey + (6 - i * 2) * s, 3 * s, 2 * s, "#fca5a5");
      place(eye, ex - 5 * s, ey - 16 * s, 32 * s, 32 * s);

      box(x, y + 5 * s, 18 * s, 18 * s, remember.checked ? "#38bdf8" : "#060a14", focused(remember) ? "#f8fafc" : "#5b86b5", 2 * s);
      if (remember.checked) [[4, 8], [6, 10], [8, 12], [10, 10], [12, 8], [14, 6]].forEach(([a, b]) => R(x + (a - 1) * s, y + (b + 4) * s, 3 * s, 3 * s, "#062135"));
      text("จำ ID และรหัสผ่าน 4 หลักไว้ในเครื่องนี้", x + 26 * s, y + 14 * s, 12 * s, "#9fb3d1");
      place(remember, x, y, w, 28 * s);
      y += 38 * s;
      button($("loginBtn"), x, y, w, 40 * s, s, $("loginBtn").textContent, "#38bdf8", "#075985", "#062135");
      y += 50 * s;
    } else {
      ["loginHandle", "loginPin", "loginBtn", "rememberMe"].forEach((id) => place($(id), 0, 0, 0, 0));
      place(eye, 0, 0, 0, 0);
      y = field("regHandle", "ใส่ YouTube Handle ที่ขึ้นต้นด้วย @", x, y, w, s);
      y = field("regPin", "ตั้งรหัส PIN 4 หลัก", x, y, w, s);
      y = field("regPin2", "ใส่ PIN อีกครั้ง", x, y, w, s) + 8 * s;
      button(registerBtn, x, y, w, 40 * s, s, "สร้างบัญชี", "#34d399", "#065f46", "#052e16");
      y += 50 * s;
    }

    if (lines.length) {
      const err = msg.classList.contains("err"), mh = (lines.length * 18 + 12) * s;
      box(x, y, w, mh, err ? "#3b1220" : "#06362b", err ? "#f87171" : "#34d399", 2 * s);
      lines.forEach((l, i) => text(l, x + w / 2, y + (15 + i * 18) * s, 12.5 * s, err ? "#fecaca" : "#a7f3d0", "center"));
      y += mh + 8 * s;
    }
    R(x + w / 2 - 82 * s, y + 9 * s, 6 * s, 6 * s, "#34d399");
    text("เข้าเกมแล้วออนไลน์ทันที", x + w / 2 + 7 * s, y + 12 * s, 11.5 * s, "#7d92b3", "center");

    // ปุ่มติดตั้งเกม: มุมขวาบน
    if (canInstall) {
      const bw = 138, bx = W - bw - 14, by = 12;
      button(install, bx, by, bw, 36, 1, "     ติดตั้งเกม", "#fbbf24", "#78350f", "#3b1d04");
      const iy = by + (down === install ? 3 : 0);
      [[22, 9, 4, 10], [18, 16, 12, 3], [21, 19, 6, 3], [16, 25, 16, 3]].forEach(([a, b, cw, ch]) => R(bx + a, iy + b, cw, ch, "#3b1d04"));
      if (hint) {
        const hw = Math.min(250, W - 28), hl = wrap(hint, hw - 24, 12.5);
        box(W - hw - 14, 60, hw, hl.length * 19 + 14, "#111c33", "#fbbf24", 2);
        hl.forEach((l, i) => text(l, W - hw / 2 - 14, 77 + i * 19, 12.5, "#fef3c7", "center"));
      }
    } else place(install, 0, 0, 0, 0);

    // จอเตี้ย/คีย์บอร์ดบัง: เลื่อนให้เห็นช่องที่กำลังกรอก
    const a = document.activeElement;
    if (a !== lastFocus) {
      lastFocus = a;
      if (maxScroll && auth.contains(a)) scroll += a.offsetTop + a.offsetHeight / 2 - H / 2;
    }
  }

  function resize() {
    W = auth.clientWidth || innerWidth; H = window.visualViewport ? Math.round(visualViewport.height) : innerHeight;
    dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    set(cv, { width: W + "px", height: H + "px" });
    lastFocus = null;
    buildScene();
  }
  // main.js สลับหน้าด้วย class "hidden"
  function sync() {
    const off = auth.classList.contains("hidden");
    auth.style.display = off ? "none" : "block";
    game.style.display = game.classList.contains("hidden") ? "none" : "flex";
    if (!off) { resize(); if (!raf) raf = requestAnimationFrame(draw); }
    else { cancelAnimationFrame(raf); raf = 0; }
  }
  const watch = new MutationObserver(sync);
  [auth, game].forEach((el) => watch.observe(el, { attributes: true, attributeFilter: ["class"] }));
  addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", resize);
  if (document.fonts) [500, 600, 700].forEach((n) => document.fonts.load(`${n} 16px Prompt`, "กA"));
  sync();
})();
