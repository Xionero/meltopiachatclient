// mobile.js — จอยสติ๊กและปุ่มกดสำหรับมือถือ (ใช้ตัวแปรจาก main.js)
(function () {
  if (!(matchMedia("(pointer: coarse)").matches || location.search.includes("mobile=1"))) return;

  const style = document.createElement("style");
  style.textContent = `
    #gameScreen { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    #mc { position: fixed; z-index: 50; pointer-events: none; display: none; font: 600 12px Prompt, sans-serif; }
    #mc div { box-sizing: border-box; touch-action: none; user-select: none; -webkit-user-select: none; }
    #mcStick, .mcBtn { position: absolute; pointer-events: auto; border-radius: 50%; border: 2px solid rgba(148,163,184,.6); background: rgba(10,15,28,.55); color: #f8fafc; }
    #mcStick { width: calc(var(--u) * 32); height: calc(var(--u) * 32); left: calc(var(--u) * 3); bottom: calc(var(--u) * 5); }
    #mcKnob { position: absolute; width: 40%; height: 40%; left: 30%; top: 30%; border-radius: 50%; background: rgba(125,211,252,.8); pointer-events: none; }
    .mcBtn { display: flex; align-items: center; justify-content: center; text-align: center; flex-direction: column; line-height: 1.1; font-size: calc(var(--u) * 2.5); overflow: hidden; }
    .mcBtn canvas { width: 100%; height: 100%; border-radius: 50%; image-rendering: pixelated; pointer-events: none; }
    .mcBtn b { position: absolute; font-size: calc(var(--u) * 5); text-shadow: 0 0 4px #000; pointer-events: none; }
    .mcBtn.on { background: rgba(56,189,248,.6); }
    .mcBtn.wait canvas { opacity: .35; }
    #mcDot { position: absolute; display: none; width: calc(var(--u) * 6); height: calc(var(--u) * 6); margin: calc(var(--u) * -3); border-radius: 50%; background: #fde047; border: 2px solid #0a0f1c; z-index: 1; pointer-events: none; }
    #mcRotate { position: fixed; inset: 0; z-index: 60; display: none; align-items: center; justify-content: center; background: #0a0f1c; color: #f8fafc; font: 600 18px Prompt, sans-serif; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "mc";
  root.innerHTML = '<div id="mcStick"><div id="mcKnob"></div></div>';
  const rotate = document.createElement("div");
  rotate.id = "mcRotate";
  rotate.textContent = "กรุณาหมุนมือถือเป็นแนวนอน";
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

  function button(right, bottom, size, { down, up }) {
    const b = document.createElement("div");
    b.className = "mcBtn";
    b.innerHTML = '<canvas width="80" height="80"></canvas><b></b>';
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
  });

  // สกิล: กดค้างแล้วลากเล็ง ปล่อยแล้วจึงยิง
  function skillButton(slot, right, bottom) {
    return button(right, bottom, 15, {
      down(e) {
        if (!equippedSkills[slot]) return toggleModal("char");
        aim = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: null };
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
    });
  }
  const skillBtns = [skillButton(1, 28, 4), skillButton(2, 25, 22)];
  const dashBtn = button(6, 31, 14, { down: () => triggerDashInput() });
  const talkBtn = button(44, 4, 13, {
    down() {
      const npc = getNearestNpc(145);
      if (!npc) return;
      activeNpc = npc;
      activeModal = "npc";
    },
  });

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
  const emoji = (c, t) => {
    c.fillStyle = "#1e293b";
    c.fillRect(0, 0, 80, 80);
    c.font = "44px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#7dd3fc";
    c.fillText(t, 40, 43);
  };
  function setCooldown(btn, seconds) {
    const num = btn.querySelector("b");
    const n = seconds > 0.01 ? seconds.toFixed(1) : "";
    if (num.textContent !== n) num.textContent = n;
    btn.classList.toggle("wait", !!n);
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
    paint(attackBtn, weapon, (c) => {
      c.fillStyle = "#1e293b";
      c.fillRect(0, 0, 80, 80);
      return window.PixelWeapons.drawWeapon(c, weapon, 10, 10, 60);
    });
    const cds = GameBattle.getCooldowns() || {};
    skillBtns.forEach((b, i) => {
      const id = equippedSkills[i + 1], sk = id && GameBattle.getSkillById(id);
      paint(b, sk ? sk.id : "none", (c) => (sk ? window.PixelSkills.drawIcon(c, sk.id, 0, 0, 80) : emoji(c, "+")));
      setCooldown(b, sk ? cds[sk.id] || 0 : 0);
    });
    paint(dashBtn, "dash", (c) => emoji(c, "⇒"));
    setCooldown(dashBtn, GameBattle.getDashState()?.remaining || 0);
    paint(talkBtn, "talk", (c) => emoji(c, "💬"));
    talkBtn.style.display = getNearestNpc(145) ? "flex" : "none";
  }
  requestAnimationFrame(frame);
})();