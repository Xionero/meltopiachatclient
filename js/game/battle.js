// battle.js

window.GameBattle = (function () {
  const SKILL_COOLDOWNS = { basic: 0, fire_strike: 3.2, water_ball: 2.4, thunder_shock: 4.2, heal: 5.5, area_heal: 8.0 };

  let skillDefs = [],
    monsterDefs = [];
  let monsters = [],
    projectiles = [],
    slashArcs = [],
    particles = [],
    afterimages = [],
    lootOrbs = [],
    vfxList = [],
    floatingTexts = [],
    respawnQueue = [];
  let nextMobUid = 1,
    fieldW = 1440,
    fieldH = 720,
    fieldActive = false;

  let aimAngle = 0,
    attackCooldown = 0,
    swingActive = false,
    swingTimer = 0,
    swingDuration = 0.22;
  let swingStartAngle = 0,
    swingEndAngle = 0,
    swingDir = 1,
    comboStep = 0,
    comboResetTimer = 0;
  let staffRecoil = 0,
    chargeGlow = 0,
    comboCount = 0,
    comboDisplayTimer = 0;
  const COMBO_DISPLAY_MAX = 2.6;

  let dashTimer = 0,
    dashCooldown = 0,
    dashDx = 1,
    dashDy = 0,
    afterimageTick = 0;
  const DASH_DURATION = 0.16,
    DASH_COOLDOWN = 1.15,
    DASH_SPEED = 640;

  let playerFlashTimer = 0,
    playerInvulnTimer = 0,
    shakeMag = 0,
    shakeX = 0,
    shakeY = 0;
  let castCircleTimer = 0,
    castCircleColor = "#38bdf8";
  const cooldowns = {},
    cooldownMax = {};

  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {}
    }
    return audioCtx;
  }
  const soundFileCache = {};

  function playSfx(kind, isMuted, volSfx, customSoundPath = null) {
    if (isMuted || (volSfx ?? 70) <= 0) return;

    if (customSoundPath) {
      if (!soundFileCache[customSoundPath]) {
        soundFileCache[customSoundPath] = new Audio(customSoundPath);
      }
      const audio = soundFileCache[customSoundPath];
      audio.volume = Math.max(0, Math.min(1, ((volSfx ?? 70) / 100) * 0.85));
      audio.currentTime = 0;
      audio.play().catch(() => {
        playSfx(kind, isMuted, volSfx, null);
      });
      return;
    }

    const ac = getAudioCtx();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const now = ac.currentTime,
      gain = ac.createGain(),
      osc = ac.createOscillator();
    const vol = Math.max(0.01, Math.min(0.25, ((volSfx ?? 70) / 100) * 0.16));
    gain.connect(ac.destination);
    osc.connect(gain);
    if (kind === "slash") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + comboStep * 90, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === "hit" || kind === "crit") {
      osc.type = kind === "crit" ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(kind === "crit" ? 310 : 190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
      gain.gain.setValueAtTime(vol * (kind === "crit" ? 1.15 : 0.7), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === "wand") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === "bow") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === "magic") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.18);
      gain.gain.setValueAtTime(vol * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === "heal") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
      gain.gain.setValueAtTime(vol * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    } else if (kind === "dash") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.13);
      gain.gain.setValueAtTime(vol * 0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === "hurt") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(70, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  }

  function addShake(amount) {
    shakeMag = Math.min(14, Math.max(shakeMag, amount));
  }
  function spawnFloatingText(x, y, text, color = "#fff", opts = {}) {
    floatingTexts.push({ x: x + (Math.random() - 0.5) * 18, y, vy: opts.vy ?? -58, text, color, life: opts.life ?? 0.85, maxLife: opts.life ?? 0.85, scale: opts.scale ?? 1.0, isCrit: !!opts.isCrit });
  }
  function spawnParticles(x, y, count, color, opts = {}) {
    const minSpd = opts.minSpd ?? 50,
      maxSpd = opts.maxSpd ?? 180,
      baseAngle = opts.angle ?? 0,
      spread = opts.spread ?? Math.PI * 2,
      size = opts.size ?? 3.5,
      life = opts.life ?? 0.42,
      gravity = opts.gravity ?? 0;
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (Math.random() - 0.5) * spread,
        spd = minSpd + Math.random() * (maxSpd - minSpd);
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: size * (0.65 + Math.random() * 0.7), color, life: life * (0.7 + Math.random() * 0.6), maxLife: life, gravity });
    }
  }

  async function loadData(serverUrl) {
    try {
      const [mRes, sRes] = await Promise.all([fetch(`${serverUrl}/api/monsters`).catch(() => null), fetch(`${serverUrl}/api/skills`).catch(() => null)]);
      if (mRes && mRes.ok) {
        const list = await mRes.json();
        if (Array.isArray(list) && list.length > 0) monsterDefs = list;
      }
      if (sRes && sRes.ok) {
        const list = await sRes.json();
        if (Array.isArray(list) && list.length > 0) skillDefs = list;
      }
    } catch (e) {}

  }

  function createMonster(def, x, y) {
    return {
      uid: nextMobUid++,
      id: def.id,
      name: def.name,
      hp: def.max_hp,
      max_hp: def.max_hp,
      atk: def.atk,
      def: def.def || 0,
      mdef: def.mdef || 0,
      speed: def.speed || 65,
      size: def.size || 62,
      exp: def.exp || 20,
      cash: Math.max(8, Math.round((def.exp || 20) * 0.65)),
      x,
      y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      facingRight: Math.random() > 0.5,
      bobPhase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      shakeX: 0,
      slowTimer: 0,
      state: "wander",
      stateTimer: 1.5 + Math.random() * 2,
      wanderDirX: 0,
      wanderDirY: 0,
      windupX: 0,
      windupY: 0,
      windupDuration: 0.55,
      aggroFlash: 0,
      attackCd: 0,
    };
  }
  function resetField(w, h, spawnPt) {
    fieldW = w || 1440;
    fieldH = h || 720;
    fieldActive = true;
    monsters = [];
    projectiles = [];
    slashArcs = [];
    particles = [];
    afterimages = [];
    lootOrbs = [];
    vfxList = [];
    floatingTexts = [];
    respawnQueue = [];
    comboCount = 0;
    comboDisplayTimer = 0;
  }
  function clear() {
    fieldActive = false;
    monsters = [];
    projectiles = [];
    slashArcs = [];
    particles = [];
    afterimages = [];
    lootOrbs = [];
    vfxList = [];
    floatingTexts = [];
    respawnQueue = [];
    swingActive = false;
    dashTimer = 0;
    comboCount = 0;
    comboDisplayTimer = 0;
    shakeMag = 0;
    shakeX = 0;
    shakeY = 0;
  }

  function getWeaponInfo(opts) {
    const eqId = opts.equipped?.weapon || "";
    const wp = eqId ? (opts.weaponCatalog || []).find((w) => w.id === eqId) : null;
    return wp || { id: "", type: "sword", name: "Fist", atk: 0, magic: 0, cast: 0, speed: 0 };
  }
  function getWandTheme(id) {
    if (id === "crimson_staff") return { main: "#fb923c", core: "#fef08a", aoe: 62, pierce: false, speed: 580 };
    if (id === "emerald_staff") return { main: "#34d399", core: "#d1fae5", aoe: 44, pierce: true, speed: 680 };
    if (id === "basic_staff") return { main: "#38bdf8", core: "#e0f2fe", aoe: 34, pierce: false, speed: 540 };
    return { main: "#c084fc", core: "#f3e8ff", aoe: 38, pierce: false, speed: 560 };
  }
  function getSwordTheme(id) {
    if (id === "seal_sword") return { outer: "#38bdf8", inner: "#fef08a", spark: "#7dd3fc", reach: 128 };
    if (id === "iron_sword") return { outer: "#94a3b8", inner: "#ffffff", spark: "#e2e8f0", reach: 116 };
    if (id === "bamboo_sword") return { outer: "#86efac", inner: "#fefce8", spark: "#4ade80", reach: 110 };
    return { outer: "#cbd5e1", inner: "#ffffff", spark: "#facc15", reach: 98 };
  }
  function getBowTheme(id) {
    if (id === "star_bow") return { main: "#38bdf8", core: "#fef08a", speed: 900, pierce: true };
    if (id === "hunter_bow") return { main: "#22c55e", core: "#fde68a", speed: 840, pierce: false };
    return { main: "#b45309", core: "#e2e8f0", speed: 780, pierce: false };
  }

  function updateAimAngle(opts) {
    const me = opts.me;
    if (!me) return;
    if (opts.aimPoint && opts.aimActive) {
      const dx = opts.aimPoint.x - (me.x + opts.drawSize / 2),
        dy = opts.aimPoint.y - (me.y + opts.drawSize * 0.56);
      if (dx * dx + dy * dy > 16) {
        aimAngle = Math.atan2(dy, dx);
        return;
      }
    }
    const dMap = {
      east: 0,
      "south-east": Math.PI / 4,
      south: Math.PI / 2,
      "south-west": (Math.PI * 3) / 4,
      west: Math.PI,
      "north-west": (-Math.PI * 3) / 4,
      north: -Math.PI / 2,
      "north-east": -Math.PI / 4,
    };
    if (dMap[me.dir] !== undefined) aimAngle = dMap[me.dir];
  }
  function facingDirFromAngle(a) {
    const deg = ((a * 180) / Math.PI + 360) % 360;
    if (deg >= 337.5 || deg < 22.5) return "east";
    if (deg < 67.5) return "south-east";
    if (deg < 112.5) return "south";
    if (deg < 157.5) return "south-west";
    if (deg < 202.5) return "west";
    if (deg < 247.5) return "north-west";
    if (deg < 292.5) return "north";
    return "north-east";
  }
  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // ดาเมจ/รางวัลตัดสินที่เซิร์ฟเวอร์ ฝั่งนี้แค่เอฟเฟกต์
  function damageMonster() {}

  function applyServer(list) {
    const old = new Map(monsters.map((m) => [m.uid, m]));
    const alive = new Set(list.map((s) => s.uid));
    // ตัวที่หายไปจากรายการของเซิร์ฟเวอร์ = ตาย
    monsters.forEach((m) => {
      if (!alive.has(m.uid)) vfxList.push({ kind: "mobdeath", id: m.id, size: m.size, x: m.x + m.size / 2, y: m.y + m.size, timer: 0, duration: 0.6 });
    });
    monsters = list.map((s) => {
      const def = monsterDefs.find((d) => d.id === s.id);
      if (!def) return null;
      const m = old.get(s.uid) || Object.assign(createMonster(def, s.x, s.y), { uid: s.uid });
      Object.assign(m, { hp: s.hp, tx: s.x, ty: s.y, vx: s.vx, vy: s.vy, state: s.state, stateTimer: s.timer, windupX: s.wx, windupY: s.wy, slowTimer: s.slow });
      if (s.vx) m.facingRight = s.vx > 0;
      return m;
    }).filter(Boolean);
  }

  function hurtPlayer(me, drawSize, dmg) {
    if (!me || !dmg) return;
    playerFlashTimer = 0.22;
    addShake(6.5);
    spawnFloatingText(me.x + drawSize / 2, me.y - 8, `-${dmg}`, "#f87171", { scale: 1.25, life: 1 });
  }

  // สถานะท่าทางอาวุธของผู้เล่นคนอื่น
  function remoteState(p) {
    return (p.ws ||= { aimAngle: p.aim || 0, swingActive: false, swingProgress: 0, swingAngleOffset: 0, swingDir: 1, comboStep: 0, staffRecoil: 0, chargeGlow: 0, isDashing: false, castCircleTimer: 0, castCircleColor: "#c084fc", t: 0, dur: 0, from: 0, to: 0, idle: 9 });
  }

  function updateRemote(p, dt) {
    const w = remoteState(p);
    w.idle += dt;
    w.staffRecoil = Math.max(0, w.staffRecoil - dt * 5.2);
    w.chargeGlow = Math.max(0, w.chargeGlow - dt * 3);
    w.castCircleTimer = Math.max(0, w.castCircleTimer - dt);
    if (w.swingActive) {
      w.t += dt;
      w.swingProgress = Math.min(1, w.t / w.dur);
      const eased = 1 - Math.pow(1 - w.swingProgress, 3);
      w.swingAngleOffset = angleDiff(w.from + (w.to - w.from) * eased, w.aimAngle);
      if (w.swingProgress >= 1) Object.assign(w, { swingActive: false, swingAngleOffset: 0 });
    } else if (w.idle > 0.4) {
      // หมุนมือตามมุมเล็งแบบนุ่มนวล
      w.aimAngle += angleDiff(p.aim || 0, w.aimAngle) * Math.min(1, dt * 14);
    }
  }

  // วาดการโจมตีของคนอื่น (ภาพอย่างเดียว ไม่มีดาเมจ/ตัวเลข)
  function remoteAct(p, msg, opts) {
    const w = remoteState(p);
    const a = msg.angle || 0;
    if (w.idle > 1.1) w.comboStep = 0;
    Object.assign(w, { aimAngle: a, idle: 0 });
    const wp = (opts.weaponCatalog || []).find((x) => x.id === p.equipped?.weapon) || { id: "", type: "sword" };
    const pcx = p.x + opts.drawSize / 2,
      pcy = p.y + opts.drawSize * 0.56;
    const tip = wp.type !== "sword" ? window.GameRenderer.getWeaponTip(p, opts.drawSize, wp, a, w) : null;
    const x = tip ? tip.x : pcx + Math.cos(a) * 38,
      y = tip ? tip.y : pcy + Math.sin(a) * 38;
    const shoot = (ang, speed, extra) =>
      projectiles.push({ skill: { id: wp.id || "bolt" }, x, y, origin: { x: pcx, y: pcy }, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, angle: ang, radius: 13, life: 3, aoe: 0, pierce: false, homing: false, hitIds: new Set(), power: 0, ...extra });

    if (msg.skill === "basic") {
      if (wp.type === "sword") {
        const theme = getSwordTheme(wp.id),
          finisher = w.comboStep === 2,
          dir = w.comboStep === 1 ? -1 : 1,
          half = finisher ? 1.8 : 1.38,
          dur = finisher ? 0.27 : 0.19;
        Object.assign(w, { swingActive: true, t: 0, dur, swingDir: dir, from: a - dir * half, to: a + dir * half });
        slashArcs.push({ x: pcx, y: pcy, angle: a, startAngle: w.from, endAngle: w.to, radius: theme.reach + (finisher ? 18 : 0), thickness: finisher ? 34 : 24, outerColor: finisher ? "#fde047" : theme.outer, innerColor: finisher ? "#fff" : theme.inner, timer: 0, duration: finisher ? 0.28 : 0.2, isFinisher: finisher });
      } else if (wp.type === "bow") {
        const theme = getBowTheme(wp.id);
        Object.assign(w, { staffRecoil: 1, chargeGlow: 0.6 });
        (w.comboStep === 2 ? [-0.16, 0, 0.16] : [0]).forEach((o) => shoot(a + o, theme.speed, { isArrow: true, color: theme.main, coreColor: theme.core, pierce: theme.pierce, radius: 10 }));
      } else {
        const theme = getWandTheme(wp.id);
        Object.assign(w, { staffRecoil: 1, chargeGlow: 1 });
        shoot(a, theme.speed, { isBasicWand: true, color: theme.main, coreColor: theme.core, aoe: theme.aoe, pierce: theme.pierce, homing: true });
      }
      w.comboStep = (w.comboStep + 1) % 3;
      return;
    }

    const id = msg.skill;
    const color = { fire_strike: "#fb923c", water_ball: "#38bdf8", thunder_shock: "#facc15", heal: "#4ade80", area_heal: "#4ade80" }[id] || "#c084fc";
    Object.assign(w, { staffRecoil: 0.9, chargeGlow: 1.2, castCircleTimer: 0.55, castCircleColor: color });
    const sk = skillDefs.find((s) => s.id === id) || { id };
    if (id === "heal" || id === "area_heal") vfxList.push({ kind: id, x: pcx, y: pcy, timer: 0, duration: id === "heal" ? 0.55 : 0.72 });
    else if (id === "thunder_shock") vfxList.push({ kind: id, x: msg.tx, y: msg.ty, timer: 0, duration: 0.45 });
    else if (id === "fire_strike") [-0.2, 0, 0.2].forEach((o, i) => shoot(a + o, 520, { skill: sk, color, coreColor: "#fef08a", radius: i === 1 ? 18 : 13, homing: i === 1 }));
    else if (id === "water_ball") shoot(a, 560, { skill: sk, color, coreColor: "#e0f2fe", radius: 20, pierce: true });
    else shoot(a, 520, { skill: sk, color, coreColor: "#fff", radius: 16, homing: true });
  }

  function applyHits(hits) {
    hits.forEach((h) => {
      const m = monsters.find((x) => x.uid === h.uid);
      if (!m) return;
      m.flashTimer = 0.12;
      comboCount += 1;
      comboDisplayTimer = COMBO_DISPLAY_MAX;
      spawnFloatingText(m.x + m.size / 2, m.y, String(h.dmg), h.crit ? "#fde047" : "#fff", { isCrit: h.crit, scale: h.crit ? 1.38 : 1 });
      addShake(h.crit ? 6.5 : 2.8);
    });
  }

  function getWeaponState() {
    let swingProgress = 0,
      currentAngleOffset = 0;
    if (swingActive && swingDuration > 0) {
      swingProgress = Math.min(1, swingTimer / swingDuration);
      const eased = 1 - Math.pow(1 - swingProgress, 3);
      currentAngleOffset = angleDiff(swingStartAngle + (swingEndAngle - swingStartAngle) * eased, aimAngle);
    }
    return { aimAngle, swingActive, swingProgress, swingAngleOffset: currentAngleOffset, swingDir, comboStep, staffRecoil, chargeGlow, isDashing: dashTimer > 0, castCircleTimer, castCircleColor };
  }

  function performBasicAttack(opts) {
    const me = opts.me;
    if (!me || attackCooldown > 0) return false;
    updateAimAngle(opts);
    opts.send({ type: "attack", skill: "basic", angle: aimAngle });
    const pcx = me.x + opts.drawSize / 2,
      pcy = me.y + opts.drawSize * 0.56;
    const wp = getWeaponInfo(opts);
    const eff = opts.effectiveStats || { atk: 10, magic: 10, speed: 100, cast: 100 };
    me.dir = facingDirFromAngle(aimAngle);
    if (opts.onFacePlayer) opts.onFacePlayer(me);

    const tip = window.GameRenderer && window.GameRenderer.getWeaponTip ? window.GameRenderer.getWeaponTip(me, opts.drawSize, wp, aimAngle, getWeaponState()) : null;

    if (wp.type === "wand") {
      const theme = getWandTheme(wp.id);
      attackCooldown = 0.34 * Math.max(0.55, Math.min(1.5, 100 / Math.max(30, eff.cast || 100)));
      staffRecoil = 1.0;
      chargeGlow = 1.0;
      const sx = tip ? tip.x : pcx + Math.cos(aimAngle) * 44;
      const sy = tip ? tip.y : pcy + Math.sin(aimAngle) * 44;
      spawnParticles(sx, sy, 6, theme.core, { angle: aimAngle, spread: 1.2, minSpd: 40, maxSpd: 140, size: 3.2, life: 0.25 });
      playSfx("wand", opts.isMuted, opts.volSfx);
      projectiles.push({
        skill: { id: wp.id || "wand_bolt", type: "magic", multiplier: 1.15 },
        isBasicWand: true,
        color: theme.main,
        coreColor: theme.core,
        aoe: theme.aoe,
        pierce: theme.pierce,
        hitIds: new Set(),
        x: sx,
        y: sy,
        vx: Math.cos(aimAngle) * theme.speed,
        vy: Math.sin(aimAngle) * theme.speed,
        angle: aimAngle,
        radius: 13,
        life: 3,
        power: eff.magic || 10,
        dmgType: "magic",
        homing: true,
      });
      return true;
    }

    if (wp.type === "bow") {
      const theme = getBowTheme(wp.id);
      const isFinisher = comboStep === 2;
      attackCooldown = (isFinisher ? 0.42 : 0.24) * Math.max(0.5, Math.min(1.35, 100 / Math.max(30, eff.speed || 100)));
      staffRecoil = 1.0;
      chargeGlow = isFinisher ? 1.2 : 0.6;
      const sx = tip ? tip.x : pcx + Math.cos(aimAngle) * 34;
      const sy = tip ? tip.y : pcy + Math.sin(aimAngle) * 34;
      const angles = isFinisher ? [aimAngle - 0.16, aimAngle, aimAngle + 0.16] : [aimAngle];
      spawnParticles(sx, sy, isFinisher ? 9 : 4, isFinisher ? "#4ade80" : theme.core, { angle: aimAngle, spread: 0.9, minSpd: 40, maxSpd: 140, size: 2.8, life: 0.2 });
      playSfx("bow", opts.isMuted, opts.volSfx);
      angles.forEach((ang) => {
        projectiles.push({
          skill: { id: wp.id || "bow_arrow", type: "physical", multiplier: isFinisher ? 1.05 : 1.15 },
          isArrow: true,
          color: theme.main,
          coreColor: theme.core,
          aoe: 0,
          pierce: theme.pierce,
          hitIds: new Set(),
          x: sx,
          y: sy,
          vx: Math.cos(ang) * theme.speed,
          vy: Math.sin(ang) * theme.speed,
          angle: ang,
          radius: 10,
          life: 2,
          power: eff.atk || 10,
          dmgType: "physical",
          homing: false,
        });
      });
      comboStep = (comboStep + 1) % 3;
      comboResetTimer = 1.1;
      return true;
    }

    const theme = getSwordTheme(wp.id);
    const spdFactor = Math.max(0.55, Math.min(1.4, 100 / Math.max(30, eff.speed || 100)));
    const step = comboStep,
      isFinisher = step === 2;
    swingActive = true;
    swingTimer = 0;
    swingDuration = (isFinisher ? 0.27 : 0.19) * spdFactor;
    attackCooldown = (isFinisher ? 0.36 : 0.23) * spdFactor;
    swingDir = step === 1 ? -1 : 1;
    const arcHalf = isFinisher ? 1.8 : 1.38;
    swingStartAngle = aimAngle - swingDir * arcHalf;
    swingEndAngle = aimAngle + swingDir * arcHalf;

    const reach = theme.reach + (isFinisher ? 18 : 0);
    slashArcs.push({
      x: pcx,
      y: pcy,
      angle: aimAngle,
      startAngle: swingStartAngle,
      endAngle: swingEndAngle,
      radius: reach,
      thickness: isFinisher ? 34 : 24,
      outerColor: isFinisher ? "#fde047" : theme.outer,
      innerColor: isFinisher ? "#fff" : theme.inner,
      timer: 0,
      duration: isFinisher ? 0.28 : 0.2,
      isFinisher,
    });
    spawnParticles(pcx + Math.cos(aimAngle) * reach * 0.55, pcy + Math.sin(aimAngle) * reach * 0.55, isFinisher ? 10 : 5, isFinisher ? "#fde047" : theme.spark, {
      angle: aimAngle,
      spread: 1.4,
      minSpd: 60,
      maxSpd: 180,
      size: 3.2,
      life: 0.25,
    });
    playSfx("slash", opts.isMuted, opts.volSfx);

    const lunge = isFinisher ? 14 : 7;
    const lx = Math.max(0, Math.min(fieldW - opts.drawSize, me.x + Math.cos(aimAngle) * lunge));
    const ly = Math.max(0, Math.min(fieldH - opts.drawSize, me.y + Math.sin(aimAngle) * lunge));
    if (!opts.isBlocked || !opts.isBlocked(lx + opts.drawSize / 2, ly + opts.drawSize - 20)) {
      me.x = lx;
      me.y = ly;
    }

    const dmgMult = isFinisher ? 1.55 : step === 1 ? 1.15 : 1.0,
      hitArcHalf = isFinisher ? 1.65 : 1.32;
    let hitAny = false;
    [...monsters].forEach((mob) => {
      const mcx = mob.x + mob.size / 2,
        mcy = mob.y + mob.size / 2,
        dx = mcx - pcx,
        dy = mcy - pcy,
        dist = Math.hypot(dx, dy);
      if (dist <= reach + mob.size * 0.42 && (Math.abs(angleDiff(Math.atan2(dy, dx), aimAngle)) <= hitArcHalf || dist < 44)) {
        hitAny = true;
        damageMonster(mob, eff.atk || 10, mob.def, dmgMult, "physical", opts, {
          knockback: isFinisher ? 340 : 190,
          knockAngle: Math.atan2(dy, dx),
          critChance: isFinisher ? 0.28 : 0.12,
          color: isFinisher ? "#fde047" : theme.spark,
        });
      }
    });
    if (hitAny && isFinisher) addShake(8.0);
    comboStep = (comboStep + 1) % 3;
    comboResetTimer = 0.85;
    return true;
  }

  function triggerSkill(sk, opts) {
    if (!sk || !opts.me) return false;
    if (sk.id === "basic") return performBasicAttack(opts);
    if ((cooldowns[sk.id] || 0) > 0) return false;

    const me = opts.me,
      pcx = me.x + opts.drawSize / 2,
      pcy = me.y + opts.drawSize * 0.56;
    const eff = opts.effectiveStats || { atk: 10, magic: 10, cast: 100 };
    const wp = getWeaponInfo(opts);
    const cd = (SKILL_COOLDOWNS[sk.id] ?? 3.5) * Math.max(0.45, Math.min(1.2, 100 / Math.max(25, eff.cast || 100)));
    cooldowns[sk.id] = cd;
    cooldownMax[sk.id] = cd;
    updateAimAngle(opts);
    opts.send({ type: "attack", skill: sk.id, angle: aimAngle, tx: opts.aimPoint.x, ty: opts.aimPoint.y });
    me.dir = facingDirFromAngle(aimAngle);
    staffRecoil = 0.9;
    chargeGlow = 1.2;

    const tip = window.GameRenderer && window.GameRenderer.getWeaponTip && wp.type !== "sword" ? window.GameRenderer.getWeaponTip(me, opts.drawSize, wp, aimAngle, getWeaponState()) : null;
    const sx = tip ? tip.x : pcx + Math.cos(aimAngle) * 32;
    const sy = tip ? tip.y : pcy + Math.sin(aimAngle) * 32;

    if (sk.type === "heal" || sk.type === "area_heal") {
      const isAoE = sk.type === "area_heal",
        amt = Math.round((eff.magic || 10) * (sk.multiplier || 1.8)) + 15;
      
      vfxList.push({ kind: isAoE ? "area_heal" : "heal", x: pcx, y: pcy, timer: 0, duration: isAoE ? 0.72 : 0.55 });
      castCircleTimer = 0.65;
      castCircleColor = "#4ade80";
      spawnParticles(pcx, pcy, isAoE ? 22 : 14, "#4ade80", { minSpd: 40, maxSpd: 160, size: 4, life: 0.6 });
      spawnFloatingText(pcx, me.y, `+${healed || amt} HP`, "#4ade80", { scale: 1.2, vy: -64 });
      playSfx("heal", opts.isMuted, opts.volSfx, sk.sound);
      return true;
    }
    if (sk.id === "fire_strike") {
      castCircleTimer = 0.5;
      castCircleColor = "#fb923c";
      playSfx("magic", opts.isMuted, opts.volSfx, sk.sound);
      [-0.2, 0, 0.2].forEach((off, idx) => {
        const ang = aimAngle + off;
        projectiles.push({
          skill: sk,
          color: "#fb923c",
          coreColor: "#fef08a",
          aoe: idx === 1 ? 82 : 54,
          pierce: false,
          hitIds: new Set(),
          x: sx,
          y: sy,
          vx: Math.cos(ang) * 520,
          vy: Math.sin(ang) * 520,
          angle: ang,
          radius: idx === 1 ? 18 : 13,
          life: 1.35,
          power: eff.magic || 10,
          dmgType: "magic",
          homing: idx === 1,
        });
      });
      return true;
    }
    if (sk.id === "water_ball") {
      castCircleTimer = 0.45;
      castCircleColor = "#38bdf8";
      playSfx("magic", opts.isMuted, opts.volSfx);
      projectiles.push({
        skill: sk,
        color: "#38bdf8",
        coreColor: "#e0f2fe",
        aoe: 56,
        pierce: true,
        slow: 2.2,
        hitIds: new Set(),
        x: sx,
        y: sy,
        vx: Math.cos(aimAngle) * 560,
        vy: Math.sin(aimAngle) * 560,
        angle: aimAngle,
        radius: 20,
        life: 1.45,
        power: eff.magic || 10,
        dmgType: "magic",
        homing: false,
      });
      return true;
    }
    if (sk.id === "thunder_shock") {
      castCircleTimer = 0.55;
      castCircleColor = "#facc15";
      playSfx("magic", opts.isMuted, opts.volSfx);
      const tx = opts.aimPoint ? opts.aimPoint.x : pcx + Math.cos(aimAngle) * 160;
      const ty = opts.aimPoint ? opts.aimPoint.y : pcy + Math.sin(aimAngle) * 160;
      const strikes = [{ x: tx, y: ty }];
      [...monsters]
        .sort((a, b) => Math.hypot(a.x + a.size / 2 - tx, a.y + a.size / 2 - ty) - Math.hypot(b.x + b.size / 2 - tx, b.y + b.size / 2 - ty))
        .slice(0, 2)
        .forEach((m) => {
          if (Math.hypot(m.x + m.size / 2 - tx, m.y + m.size / 2 - ty) <= 230) strikes.push({ x: m.x + m.size / 2, y: m.y + m.size / 2 });
        });
      strikes.forEach((pt) => {
        vfxList.push({ kind: "thunder_shock", x: pt.x, y: pt.y, timer: 0, duration: 0.45 });
        spawnParticles(pt.x, pt.y, 14, "#fef08a", { minSpd: 90, maxSpd: 260, size: 4, life: 0.35 });
        [...monsters].forEach((mob) => {
          const mcx = mob.x + mob.size / 2,
            mcy = mob.y + mob.size / 2;
          if (Math.hypot(mcx - pt.x, mcy - pt.y) <= 92)
            damageMonster(mob, eff.magic || 10, mob.mdef, sk.multiplier || 2.4, "magic", opts, { knockback: 180, knockAngle: Math.atan2(mcy - pt.y, mcx - pt.x), critChance: 0.25, color: "#facc15" });
        });
      });
      addShake(9);
      return true;
    }
    castCircleTimer = 0.4;
    castCircleColor = "#c084fc";
    playSfx("magic", opts.isMuted, opts.volSfx);
    projectiles.push({
      skill: sk,
      color: "#c084fc",
      coreColor: "#fff",
      aoe: 50,
      pierce: false,
      hitIds: new Set(),
      x: sx,
      y: sy,
      vx: Math.cos(aimAngle) * 520,
      vy: Math.sin(aimAngle) * 520,
      angle: aimAngle,
      radius: 16,
      life: 1.4,
      power: eff.magic || 10,
      dmgType: "magic",
      homing: true,
    });
    return true;
  }

  function performDash(moveDx, moveDy, opts) {
    const me = opts.me;
    if (!me || dashCooldown > 0 || dashTimer > 0) return false;
    updateAimAngle(opts);
    if (moveDx !== 0 || moveDy !== 0) {
      const len = Math.hypot(moveDx, moveDy);
      dashDx = moveDx / len;
      dashDy = moveDy / len;
    } else {
      dashDx = Math.cos(aimAngle);
      dashDy = Math.sin(aimAngle);
    }
    opts.send({ type: "dash" });
    dashTimer = DASH_DURATION;
    dashCooldown = DASH_COOLDOWN;
    playerInvulnTimer = DASH_DURATION + 0.14;
    afterimageTick = 0;
    spawnParticles(me.x + opts.drawSize / 2, me.y + opts.drawSize * 0.72, 10, "#7dd3fc", { angle: Math.atan2(-dashDy, -dashDx), spread: 1.1, minSpd: 50, maxSpd: 160, size: 3.5, life: 0.3 });
    playSfx("dash", opts.isMuted, opts.volSfx);
    return true;
  }

  function triggerLevelUpVfx(me, drawSize, newLevel) {
    if (!me) return;
    const cx = me.x + drawSize / 2,
      cy = me.y + drawSize / 2;
    vfxList.push({ kind: "level_up", x: cx, y: cy, timer: 0, duration: 1.1 });
    spawnParticles(cx, cy, 28, "#fde047", { minSpd: 60, maxSpd: 260, size: 4.5, life: 0.85 });
    spawnFloatingText(cx, me.y - 16, `LEVEL UP! LV.${newLevel}`, "#fde047", { scale: 1.35, vy: -50, life: 1.6 });
    addShake(7);
  }

  function update(dt, opts) {
    const me = opts.me;
    if (opts.canvasW) fieldW = opts.canvasW;
    if (opts.canvasH) fieldH = opts.canvasH;
    if (attackCooldown > 0) attackCooldown = Math.max(0, attackCooldown - dt);
    if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);
    if (playerFlashTimer > 0) playerFlashTimer = Math.max(0, playerFlashTimer - dt);
    if (playerInvulnTimer > 0) playerInvulnTimer = Math.max(0, playerInvulnTimer - dt);
    if (staffRecoil > 0) staffRecoil = Math.max(0, staffRecoil - dt * 5.2);
    if (chargeGlow > 0) chargeGlow = Math.max(0, chargeGlow - dt * 3.0);
    if (castCircleTimer > 0) castCircleTimer = Math.max(0, castCircleTimer - dt);
    if (comboResetTimer > 0) {
      comboResetTimer -= dt;
      if (comboResetTimer <= 0) comboStep = 0;
    }
    if (comboDisplayTimer > 0) {
      comboDisplayTimer -= dt;
      if (comboDisplayTimer <= 0) comboCount = 0;
    }
    Object.keys(cooldowns).forEach((k) => {
      if (cooldowns[k] > 0) cooldowns[k] = Math.max(0, cooldowns[k] - dt);
    });

    if (shakeMag > 0.1) {
      shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      shakeY = (Math.random() - 0.5) * 2 * shakeMag;
      shakeMag *= Math.pow(0.001, dt);
    } else {
      shakeMag = 0;
      shakeX = 0;
      shakeY = 0;
    }

    updateAimAngle(opts);
    if (swingActive) {
      swingTimer += dt;
      if (swingTimer >= swingDuration) swingActive = false;
    }

    if (dashTimer > 0 && me && !opts.activeModal) {
      dashTimer = Math.max(0, dashTimer - dt);
      const nx = Math.max(0, Math.min(fieldW - opts.drawSize, me.x + dashDx * DASH_SPEED * dt));
      const ny = Math.max(0, Math.min(fieldH - opts.drawSize, me.y + dashDy * DASH_SPEED * dt));
      if (!opts.isBlocked || !opts.isBlocked(nx + opts.drawSize / 2, ny + opts.drawSize - 20)) {
        me.x = nx;
        me.y = ny;
      }
      afterimageTick -= dt;
      if (afterimageTick <= 0) {
        afterimageTick = 0.035;
        afterimages.push({ x: me.x, y: me.y, dir: me.dir, walkFrame: me.walkFrame, equipped: { ...(opts.equipped || {}) }, life: 0.24, maxLife: 0.24 });
      }
    }
    if (opts.holdAttack && !opts.activeModal && me) performBasicAttack(opts);

    const pcx = me ? me.x + opts.drawSize / 2 : 0,
      pcy = me ? me.y + opts.drawSize * 0.6 : 0;
    monsters.forEach((mob) => {
      mob.bobPhase += dt * (mob.state === "chase" ? 11 : 5);
      mob.flashTimer = Math.max(0, mob.flashTimer - dt);
      const k = Math.min(1, dt * 12);
      mob.x += (mob.tx - mob.x) * k;
      mob.y += (mob.ty - mob.y) * k;
    });

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life -= dt;
      if (pr.homing && monsters.length > 0) {
        let nearest = null,
          bestD = 220;
        monsters.forEach((m) => {
          if (pr.hitIds.has(m.uid)) return;
          const d = Math.hypot(m.x + m.size / 2 - pr.x, m.y + m.size / 2 - pr.y);
          if (d < bestD) {
            bestD = d;
            nearest = m;
          }
        });
        if (nearest) {
          const targetA = Math.atan2(nearest.y + nearest.size / 2 - pr.y, nearest.x + nearest.size / 2 - pr.x),
            spd = Math.hypot(pr.vx, pr.vy);
          pr.angle += Math.max(-3.6 * dt, Math.min(3.6 * dt, angleDiff(targetA, pr.angle)));
          pr.vx = Math.cos(pr.angle) * spd;
          pr.vy = Math.sin(pr.angle) * spd;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (Math.random() < (pr.isArrow ? 0.35 : 0.72)) {
        particles.push({
          x: pr.x,
          y: pr.y,
          vx: -pr.vx * 0.08 + (Math.random() - 0.5) * 28,
          vy: -pr.vy * 0.08 + (Math.random() - 0.5) * 28,
          size: pr.isArrow ? 2.2 : pr.isBasicWand ? 3 : 4.2,
          color: pr.color || "#38bdf8",
          life: 0.2,
          maxLife: 0.2,
          gravity: 0,
        });
      }
      const v = pr.origin ? { x: pr.origin.x - 640, y: pr.origin.y - 360, w: 1280, h: 720 } : opts.view;
      let remove = pr.life <= 0 || pr.x < v.x || pr.x > v.x + v.w || pr.y < v.y || pr.y > v.y + v.h || pr.x < -40 || pr.x > fieldW + 40 || pr.y < -40 || pr.y > fieldH + 40;
      if (!remove) {
        const isPhys = pr.dmgType === "physical";
        for (let j = monsters.length - 1; j >= 0; j--) {
          const mob = monsters[j];
          if (pr.hitIds.has(mob.uid)) continue;
          if (Math.hypot(mob.x + mob.size / 2 - pr.x, mob.y + mob.size / 2 - pr.y) <= pr.radius + mob.size * 0.44) {
            pr.hitIds.add(mob.uid);
            const pwr = pr.power || (isPhys ? opts.effectiveStats?.atk : opts.effectiveStats?.magic) || 10;
            if (pr.aoe && pr.aoe > 48) {
              vfxList.push({ kind: pr.skill.id === "fire_strike" ? "fire_strike" : "water_ball", x: pr.x, y: pr.y, timer: 0, duration: 0.36 });
              [...monsters].forEach((m2) => {
                if (Math.hypot(m2.x + m2.size / 2 - pr.x, m2.y + m2.size / 2 - pr.y) <= pr.aoe)
                  damageMonster(m2, pwr, isPhys ? m2.def : m2.mdef, pr.skill.multiplier || 1.15, isPhys ? "physical" : "magic", opts, {
                    knockback: isPhys ? 150 : 160,
                    knockAngle: pr.angle,
                    slow: pr.slow,
                    critChance: isPhys ? 0.22 : 0.12,
                    color: pr.color,
                  });
              });
            } else {
              damageMonster(mob, pwr, isPhys ? mob.def : mob.mdef, pr.skill.multiplier || 1.15, isPhys ? "physical" : "magic", opts, {
                knockback: isPhys ? 140 : 130,
                knockAngle: pr.angle,
                slow: pr.slow,
                critChance: isPhys ? 0.22 : 0.12,
                color: pr.color,
              });
            }
            spawnParticles(pr.x, pr.y, 8, pr.coreColor || "#fff", { minSpd: 50, maxSpd: 180, size: 3.5, life: 0.28 });
            if (!pr.pierce) {
              remove = true;
              break;
            }
          }
        }
      }
      if (remove) projectiles.splice(i, 1);
    }

    for (let i = lootOrbs.length - 1; i >= 0; i--) {
      const o = lootOrbs[i];
      o.age += dt;
      o.vx *= Math.pow(0.08, dt);
      o.vy *= Math.pow(0.08, dt);
      if (me && o.age > 0.28) {
        const dx = pcx - o.x,
          dy = pcy - o.y,
          dist = Math.hypot(dx, dy),
          pull = 520 * Math.min(2.2, o.age * 2.2);
        if (dist > 1) {
          o.vx += (dx / dist) * pull * dt;
          o.vy += (dy / dist) * pull * dt;
        }
        if (dist < 28) {
          if (o.kind === "exp" && opts.onGainExp) opts.onGainExp(o.amount);
          if (o.kind === "cash" && opts.onGainCash) opts.onGainCash(o.amount);
          spawnFloatingText(pcx, me.y - 10, o.kind === "cash" ? `+${o.amount} Cash` : `+${o.amount} EXP`, o.color, { scale: 0.92, vy: -44, life: 0.72 });
          lootOrbs.splice(i, 1);
          continue;
        }
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.age > 12) lootOrbs.splice(i, 1);
    }

    for (let i = slashArcs.length - 1; i >= 0; i--) {
      slashArcs[i].timer += dt;
      if (slashArcs[i].timer >= slashArcs[i].duration) slashArcs.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].life -= dt;
      if (afterimages[i].life <= 0) afterimages.splice(i, 1);
    }
    for (let i = vfxList.length - 1; i >= 0; i--) {
      vfxList[i].timer += dt;
      if (vfxList[i].timer >= vfxList[i].duration) vfxList.splice(i, 1);
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  return {
    loadData,
    applyServer,
    applyHits,
    remoteAct,
    updateRemote,
    getMonsterDefs: () => monsterDefs,
    hurtPlayer,
    resetField,
    clear,
    update,
    performBasicAttack,
    triggerSkill,
    performDash,
    triggerLevelUpVfx,
    getSkillDefs: () => skillDefs,
    getSkillById: (id) => skillDefs.find((s) => s.id === id) || null,
    getMonsters: () => monsters,
    getProjectiles: () => projectiles,
    getSlashArcs: () => slashArcs,
    getParticles: () => particles,
    getAfterimages: () => afterimages,
    getLootOrbs: () => lootOrbs,
    getVfxList: () => vfxList,
    getFloatingTexts: () => floatingTexts,
    getPlayerFlashTimer: () => playerFlashTimer,
    getWeaponState,
    getDashState: () => ({ remaining: dashCooldown, max: DASH_COOLDOWN, active: dashTimer > 0 }),
    getCooldowns: () => cooldowns,
    getCooldownMax: (id) => cooldownMax[id] || SKILL_COOLDOWNS[id] || 3,
    getComboInfo: () => ({ count: comboCount, timer: comboDisplayTimer, maxTimer: COMBO_DISPLAY_MAX, step: comboStep }),
    getScreenShake: () => ({ x: shakeX, y: shakeY }),
    getBattle: () => null,
    runFromBattle: () => {},
  };
})();
