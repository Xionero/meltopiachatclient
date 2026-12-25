// mobile.js — จอยสติ๊กและปุ่มกดสำหรับมือถือ (ใช้ตัวแปรจาก main.js)
(function () {
  if (!(matchMedia("(pointer: coarse)").matches || location.search.includes("mobile=1"))) return;

  const style = document.createElement("style");
  style.textContent = `
    #gameScreen { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    #mc { position: fixed; z-index: 50; pointer-events: none; display: none; font: 600 12px Prompt, sans-serif; }
    #mc div { box-sizing: border-box; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
    #mc svg { width: 52%; height: 52%; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
    #mcStick, .mcBtn { position: absolute; pointer-events: auto; border-radius: 50%; color: #f8fafc;
      border: calc(var(--u) * .35) solid rgba(226,232,240,.45);
      background: radial-gradient(circle at 50% 35%, rgba(51,65,85,.78), rgba(10,15,28,.78) 72%);
      box-shadow: 0 calc(var(--u) * .8) calc(var(--u) * 2) rgba(0,0,0,.35), inset 0 0 0 calc(var(--u) * .5) rgba(10,15,28,.55); }
    #mcStick { width: calc(var(--u) * 31); height: calc(var(--u) * 31); left: calc(var(--u) * 3); bottom: calc(var(--u) * 5);
      background: radial-gradient(circle, rgba(10,15,28,.18) 40%, rgba(10,15,28,.55) 100%); }
    #mcStick svg { position: absolute; inset: 0; width: 100%; height: 100%; stroke-width: 2; opacity: .6; }
    #mcKnob { position: absolute; width: 42%; height: 42%; left: 29%; top: 29%; border-radius: 50%; pointer-events: none;
      background: radial-gradient(circle at 38% 30%, #f0f9ff, #7dd3fc 40%, #0284c7);
      border: calc(var(--u) * .4) solid #e0f2fe; box-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 2) rgba(0,0,0,.45); }
    .mcBtn { display: flex; align-items: center; justify-content: center; transition: transform .08s, filter .08s; }
    .mcBtn canvas { position: absolute; width: 100%; height: 100%; border-radius: 50%; image-rendering: pixelated; pointer-events: none; }
    .mcBtn b { position: absolute; z-index: 1; font-size: calc(var(--u) * 4.4); text-shadow: 0 0 4px #000, 0 0 2px #000; pointer-events: none; }
    .mcBtn i { position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
      background: conic-gradient(rgba(2,6,23,.72) calc(var(--cd, 0) * 1turn), transparent 0); }
    .mcBtn.on { transform: scale(.91); filter: brightness(1.45); }
    #mcAttack { border: calc(var(--u) * .7) solid #fbbf24;
      background: radial-gradient(circle at 50% 35%, rgba(146,64,14,.88), rgba(28,17,10,.88) 75%);
      box-shadow: 0 0 calc(var(--u) * 2.5) rgba(251,191,36,.35), inset 0 0 0 calc(var(--u) * .7) rgba(10,15,28,.6); }
    .mcSkill { border-color: #7dd3fc; }
    .mcSkill.empty { border-style: dashed; border-color: rgba(125,211,252,.65); color: #7dd3fc; }
    .mcSkill.empty canvas { display: none; }
    .mcSkill:not(.empty) svg { display: none; }
    #mcDash { border-color: #6ee7b7; color: #a7f3d0; }
    #mcTalk { border-color: #fde047; color: #fde047; }
    #mcDot { position: absolute; display: none; width: calc(var(--u) * 6); height: calc(var(--u) * 6); margin: calc(var(--u) * -3); border-radius: 50%; background: #fde047; border: 2px solid #0a0f1c; z-index: 1; pointer-events: none; }
    #mcRotate { position: fixed; inset: 0; z-index: 60; display: none; flex-direction: column; gap: 18px; align-items: center; justify-content: center; background: #0a0f1c; color: #f8fafc; font: 600 18px Prompt, sans-serif; }
    #mcRotate svg { width: 76px; height: 76px; fill: none; stroke: #7dd3fc; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "mc";
  root.innerHTML = '<div id="mcStick"><svg viewBox="0 0 100 100"><path d="M44 13l6-6 6 6M44 87l6 6 6-6M13 44l-6 6 6 6M87 44l6 6-6 6"/></svg><div id="mcKnob"></div></div>';
  const rotate = document.createElement("div");
  rotate.id = "mcRotate";
  rotate.innerHTML = '<svg viewBox="0 0 48 48"><rect x="4" y="22" width="30" height="18" rx="3"/><path d="M29 27v8M24 8a16 16 0 0 1 16 16M36 20l4 4 4-4"/></svg><span>กรุณาหมุนมือถือเป็นแนวนอน</span>';
  document.body.append(root, rotate);

  const ready = () => typeof inGame !== "undefined" && inGame && !activeModal;

  // ---------- เล็งอัตโนมัติ: มอนใกล้สุด ถ้าไม่มีให้เล็งตามทิศที่หันหน้า ----------
  const DIRS = { east: [1, 0], "south-east": [1, 1], south: [0, 1], "south-west": [-1, 1], west: [-1, 0], "north-west": [-1, -1], north: [0, -1], "north-east": [1, -1] };
  function autoAim() {
    const me = players.get(myKey);
    if (!me) return;
    const px = me.x + DRAW_SIZE / 2, py = me.y + DRAW_SIZE * 0.56;
    let best = 520, target = null;
    for (const m of GameBattle.getMonsters()) {
      const size = m.size || m.def?.size || 64;
      const x = m.x + size / 2, y = m.y + size / 2;
      const d = Math.hypot(x - px, y - py);
      if (m.hp > 0 && d < best) { best = d; target = [x, y]; }
    }
    if (!target) {
      const [dx, dy] = DIRS[me.dir] || DIRS.south;
      target = [px + dx * 150, py + dy * 150];
    }
    aimScreenPoint = { x: target[0] - camera.x, y: target[1] - camera.y };
    aimActive = true;
    syncAimWorld();
  }

  // ---------- จอยสติ๊ก ----------
  const stick = document.getElementById("mcStick"), knob = document.getElementById("mcKnob");
  let stickId = null;
  function setMove(x, y) {
    if (typeof keys === "undefined") return;
    keys["a"] = x < -0.38; keys["d"] = x > 0.38;
    keys["w"] = y < -0.38; keys["s"] = y > 0.38;
  }
  function moveStick(e) {
    const r = stick.getBoundingClientRect(), half = r.width / 2;
    let x = (e.clientX - r.left - half) / half, y = (e.clientY - r.top - half) / half;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    knob.style.transform = `translate(${x * 75}%, ${y * 75}%)`;
    if (len < 0.25) setMove(0, 0);
    else setMove(x / Math.hypot(x, y), y / Math.hypot(x, y));
  }
  function resetStick() {
    stickId = null;
    knob.style.transform = "";
    setMove(0, 0);
  }
  stick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  stick.addEventListener("pointermove", (e) => { if (e.pointerId === stickId) moveStick(e); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) =>
    stick.addEventListener(t, (e) => { if (e.pointerId === stickId) resetStick(); }));

  // ---------- ปุ่มกด: กดค้างแล้วลากเพื่อหมุนทิศเล็ง ----------
  const dot = document.createElement("div");
  dot.id = "mcDot";
  root.appendChild(dot);
  let aim = null; // ปุ่มที่กำลังเล็งอยู่: { id, x, y, drag }
  let attackId = null, releaseTimer = 0;
  // ให้ renderer.js รู้ว่ากำลังเล็งสกิลอะไรอยู่ (ตีธรรมดาไม่มีเส้นไกด์)
  window.getMobileAim = () => aim?.skill || null;

  function applyAim() {
    const me = players.get(myKey);
    if (!me) return;
    if (!aim || !aim.drag) return autoAim(); // ไม่ได้ลาก = เล็งมอนใกล้สุด
    const reach = 80 + aim.drag.len * 260;
    aimScreenPoint = {
      x: me.x + DRAW_SIZE / 2 + aim.drag.x * reach - camera.x,
      y: me.y + DRAW_SIZE * 0.56 + aim.drag.y * reach - camera.y,
    };
    aimActive = true;
    syncAimWorld();
  }
  function dragAim(e) {
    const u = root.clientHeight / 100;
    const dx = e.clientX - aim.x, dy = e.clientY - aim.y, d = Math.hypot(dx, dy);
    if (d > u * 3) aim.drag = { x: dx / d, y: dy / d, len: Math.min(1, d / (u * 14)) };
    if (!aim.drag) return;
    const r = root.getBoundingClientRect();
    dot.style.display = "block";
    dot.style.left = aim.x - r.left + aim.drag.x * aim.drag.len * u * 12 + "px";
    dot.style.top = aim.y - r.top + aim.drag.y * aim.drag.len * u * 12 + "px";
  }
  // เลิกเล็ง: คืนให้การเดินไม่คุมทิศอาวุธ (หน่วงนิดหนึ่งให้สกิลออกก่อน)
  function endAim() {
    aim = null;
    dot.style.display = "none";
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => { if (!aim && attackId === null) aimActive = false; }, 350);
  }
  function releaseAttack() {
    if (aim && aim.id === attackId) endAim();
    attackId = null;
    if (typeof keys !== "undefined") keys[" "] = false;
  }
  function cancelAll() {
    releaseAttack();
    if (aim) endAim();
    root.querySelectorAll(".mcBtn").forEach((b) => b.classList.remove("on"));
  }

  function button(right, bottom, size, { down, up }, { id, cls, icon = "" } = {}) {
    const b = document.createElement("div");
    b.className = "mcBtn";
    if (id) b.id = id;
    if (cls) b.classList.add(cls);
    b.innerHTML = '<canvas width="80" height="80"></canvas>' + (icon && `<svg viewBox="0 0 24 24">${icon}</svg>`) + "<i></i><b></b>";
    b.style.right = `calc(var(--u) * ${right})`;
    b.style.bottom = `calc(var(--u) * ${bottom})`;
    b.style.width = b.style.height = `calc(var(--u) * ${size})`;
    let pid = null;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (!ready() || pid !== null) return;
      pid = e.pointerId;
      b.setPointerCapture(pid);
      b.classList.add("on");
      down(e);
    });
    b.addEventListener("pointermove", (e) => { if (e.pointerId === pid && aim && aim.id === pid) dragAim(e); });
    const finish = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      b.classList.remove("on");
      if (up) up(e, e.type === "pointerup");
    };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => b.addEventListener(t, finish));
    root.appendChild(b);
    return b;
  }

  // โจมตี: กดค้างยิงต่อเนื่อง ลากเพื่อหมุนทิศ
  const attackBtn = button(4, 6, 22, {
    down(e) {
      attackId = e.pointerId;
      aim = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: null };
      applyAim();
      keys[" "] = true;
      uiActions.triggerBasicAttack();
    },
    up: releaseAttack,
  }, { id: "mcAttack" });

  // สกิล: กดค้างแล้วลากเล็ง ปล่อยแล้วจึงยิง
  function skillButton(slot, right, bottom) {
    return button(right, bottom, 14, {
      down(e) {
        if (!equippedSkills[slot]) return toggleModal("char");
        aim = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: null, skill: equippedSkills[slot] };
        applyAim();
      },
      up(e, fire) {
        if (!aim || aim.id !== e.pointerId) return;
        const sk = equippedSkills[slot] && GameBattle.getSkillById(equippedSkills[slot]);
        if (fire && sk && ready()) {
          applyAim();
          uiActions.triggerSkill(sk);
        }
        endAim();
      },
    }, { cls: "mcSkill", icon: '<path d="M12 6v12M6 12h12"/>' });
  }
  // จัดเป็นวงรอบปุ่มโจมตี ให้นิ้วโป้งเอื้อมถึงเท่ากัน
  const skillBtns = [skillButton(1, 29, 6), skillButton(2, 24, 25)];
  const dashBtn = button(8.5, 32.5, 13, { down: () => triggerDashInput() }, { id: "mcDash", icon: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>' });
  const talkBtn = button(46, 4, 13, {
    down() {
      const npc = getNearestNpc(145);
      if (!npc) return;
      activeNpc = npc;
      activeModal = "npc";
    },
  }, { id: "mcTalk", icon: '<path d="M4 5h16v11H10l-5 4v-4H4zM8 10.5h.01M12 10.5h.01M16 10.5h.01"/>' });

  const chatBtn = button(61, 4, 13, { down() {} }, { id: "mcChat", icon: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>' });
  chatBtn.addEventListener("click", () => window.openChat()); // ต้องเป็น click คีย์บอร์ดมือถือจึงจะเด้ง

  // กันมือถือส่งเมาส์จำลองตามหลังการแตะ (ทำให้ปุ่มบน canvas ทำงานซ้ำ 2 ครั้ง)
  document.getElementById("gameCanvas").addEventListener("touchend", (e) => e.preventDefault(), { passive: false });

  // ---------- รูปบนปุ่ม ----------
  function paint(btn, key, draw) {
    if (btn.dataset.icon === key) return;
    const c = btn.querySelector("canvas").getContext("2d");
    c.clearRect(0, 0, 80, 80);
    c.imageSmoothingEnabled = false;
    // ถ้าไฟล์รูปยังโหลดไม่เสร็จ จะลองใหม่ในเฟรมถัดไป
    if (draw(c) !== false) btn.dataset.icon = key;
  }
  const cdMax = new Map();
  function setCooldown(btn, seconds) {
    const num = btn.querySelector("b");
    const n = seconds > 0.01 ? seconds.toFixed(1) : "";
    if (num.textContent !== n) num.textContent = n;
    const max = n ? Math.max(seconds, cdMax.get(btn) || 0) : 0;
    cdMax.set(btn, max);
    btn.style.setProperty("--cd", max ? (seconds / max).toFixed(3) : 0);
  }

  // ---------- วางปุ่มให้ห่างขอบตาม HUD_INSET (ตั้งค่าใน main.js) ----------
  const gameCanvas = document.getElementById("gameCanvas");
  function placeFrame() {
    const r = gameCanvas.getBoundingClientRect();
    const w = (r.width * (VIEW_W - window.HUD_INSET * 2)) / VIEW_W;
    root.style.left = r.left + (r.width - w) / 2 + "px";
    root.style.top = r.top + "px";
    root.style.width = w + "px";
    root.style.height = r.height + "px";
    root.style.setProperty("--u", r.height / 100 + "px");
  }

  // ---------- อัปเดตสถานะปุ่ม ----------
  function frame() {
    requestAnimationFrame(frame);
    const playing = typeof inGame !== "undefined" && inGame;
    rotate.style.display = playing && innerHeight > innerWidth ? "flex" : "none";
    const show = ready();
    if (!show && root.style.display === "block") { resetStick(); cancelAll(); }
    root.style.display = show ? "block" : "none";
    if (!show) return;
    placeFrame();
    if (aim) applyAim(); // อัปเดตตามกล้องขณะเดิน

    const weapon = equipped.weapon || "bamboo_sword";
    paint(attackBtn, weapon, (c) => window.PixelWeapons.drawWeapon(c, weapon, 14, 14, 52));
    attackBtn.style.opacity = mapData.safe ? 0.35 : 1;
    const cds = GameBattle.getCooldowns() || {};
    skillBtns.forEach((b, i) => {
      const id = equippedSkills[i + 1], sk = id && GameBattle.getSkillById(id);
      b.classList.toggle("empty", !sk);
      paint(b, sk ? sk.id : "none", (c) => (sk ? window.PixelSkills.drawIcon(c, sk.id, 0, 0, 80) : true));
      setCooldown(b, sk ? cds[sk.id] || 0 : 0);
    });
    setCooldown(dashBtn, GameBattle.getDashState()?.remaining || 0);
    talkBtn.style.display = getNearestNpc(145) ? "flex" : "none";
  }
  requestAnimationFrame(frame);
})();