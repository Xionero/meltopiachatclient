// ui_canvas.js — Action RPG UI (Top-Right Minimap + Char/Setting below + NPC Dialog + Hotbar)
window.GameUI = (function () {
  let hitboxes = [], pointer = { x: -1, y: -1 }, draggingSlider = null;
  let settingsTab = "audio";
  let sliderRects = { main: null, battle: null, sfx: null, hair_hue: null, hair_light: null, eye_hue: null, eye_light: null };
  let eventsBound = false, worldAttackHeld = false;

  const EYE_CATALOG = Object.entries(window.GameData.faces).map(([id, f]) => ({ id, name: f.name, desc: f.desc }));

  const HAIR_SAT = 62, HAIR_L_MIN = 0, HAIR_L_MAX = 100;
  let hairHue = 210, hairLight = 50, lastSyncedHairHex = null;
  const EYE_SAT = 92, EYE_L_MIN = 10, EYE_L_MAX = 90;
  let eyeHue = 355, eyeLight = 60, lastSyncedEyeHex = null;

  let modalScrollY = 0, maxScrollY = 0, isDraggingList = false, dragStartY = 0, dragStartScrollY = 0, hasScrolled = false, lastTab = null;
  let listClipRect = { x: 0, y: 0, w: 0, h: 0 }, pressPoint = null;
  let modalScale = 1; // มือถือขยายหน้าต่างให้เต็มจอ

  const rr = (ctx, x, y, w, h, r) => window.GameRenderer.rr(ctx, x, y, w, h, r);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const isHover = (x, y, w, h) => pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
  const addHitbox = (x, y, w, h, onClick, cursor = "pointer", dragId = null) => hitboxes.push({ x, y, w, h, onClick, cursor, dragId });

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    const toH = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
    return `#${toH(r)}${toH(g)}${toH(b)}`;
  }
  function hexToHsl(hex) {
    if (!hex || hex.length !== 7 || hex[0] !== "#") return null;
    const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    let h = 0;
    if (d !== 0) { if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
    return { h, l: Math.round(l * 100) };
  }
  function getCanvasPoint(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) * ((canvas.logicalWidth || canvas.width) / rect.width), y: (clientY - rect.top) * ((canvas.logicalHeight || canvas.height) / rect.height) };
  }
  function hitTest(pt) {
    for (let i = hitboxes.length - 1; i >= 0; i--) {
      const hb = hitboxes[i];
      if (pt.x >= hb.x && pt.x <= hb.x + hb.w && pt.y >= hb.y && pt.y <= hb.y + hb.h) return hb;
    }
    return null;
  }

  function drawCloseIcon(ctx, cx, cy, size, color) {
    const r = size / 2; ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); ctx.restore();
  }
  function drawGearIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, rad = i % 2 === 0 ? r : r * 0.72; if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill(); ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  function drawUserIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy - r * 0.36, r * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.88, r * 0.72, Math.PI * 1.12, Math.PI * 1.88); ctx.fill(); ctx.restore();
  }
  function drawSpeakerIcon(ctx, cx, cy, r, color, muted) {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx - r * 0.85, cy - r * 0.3); ctx.lineTo(cx - r * 0.35, cy - r * 0.3); ctx.lineTo(cx + r * 0.15, cy - r * 0.75);
    ctx.lineTo(cx + r * 0.15, cy + r * 0.75); ctx.lineTo(cx - r * 0.35, cy + r * 0.3); ctx.lineTo(cx - r * 0.85, cy + r * 0.3); ctx.closePath(); ctx.fill();
    if (muted) { ctx.beginPath(); ctx.moveTo(cx + r * 0.42, cy - r * 0.32); ctx.lineTo(cx + r * 0.95, cy + r * 0.32); ctx.moveTo(cx + r * 0.95, cy - r * 0.32); ctx.lineTo(cx + r * 0.42, cy + r * 0.32); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(cx + r * 0.25, cy, r * 0.42, -0.75, 0.75); ctx.stroke(); ctx.beginPath(); ctx.arc(cx + r * 0.25, cy, r * 0.76, -0.75, 0.75); ctx.stroke(); }
    ctx.restore();
  }
  function drawMusicNoteIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx - r * 0.15, cy + r * 0.55); ctx.lineTo(cx - r * 0.15, cy - r * 0.65); ctx.lineTo(cx + r * 0.65, cy - r * 0.85); ctx.lineTo(cx + r * 0.65, cy + r * 0.35); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx - r * 0.38, cy + r * 0.58, r * 0.3, r * 0.22, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.42, cy + r * 0.38, r * 0.3, r * 0.22, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  function drawSwordIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.9; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx - r * 0.7, cy + r * 0.7); ctx.lineTo(cx + r * 0.75, cy - r * 0.75);
    ctx.moveTo(cx - r * 0.55, cy + r * 0.05); ctx.lineTo(cx - r * 0.05, cy + r * 0.55); ctx.stroke(); ctx.restore();
  }
  function drawSparkIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx, cy, cx + r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + r);
    ctx.quadraticCurveTo(cx, cy, cx - r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - r); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawDashIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.1; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx - r * 0.85, cy - r * 0.4); ctx.lineTo(cx - r * 0.1, cy - r * 0.4);
    ctx.moveTo(cx - r * 0.95, cy + r * 0.1); ctx.lineTo(cx + r * 0.1, cy + r * 0.1);
    ctx.moveTo(cx + r * 0.1, cy - r * 0.55); ctx.lineTo(cx + r * 0.8, cy + r * 0.05); ctx.lineTo(cx + r * 0.1, cy + r * 0.65); ctx.stroke(); ctx.restore();
  }
  function drawLogoutIcon(ctx, cx, cy, r, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx - r * 0.1, cy - r * 0.75); ctx.lineTo(cx - r * 0.78, cy - r * 0.75); ctx.lineTo(cx - r * 0.78, cy + r * 0.75); ctx.lineTo(cx - r * 0.1, cy + r * 0.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.25, cy); ctx.lineTo(cx + r * 0.8, cy); ctx.moveTo(cx + r * 0.35, cy - r * 0.42); ctx.lineTo(cx + r * 0.8, cy); ctx.lineTo(cx + r * 0.35, cy + r * 0.42); ctx.stroke(); ctx.restore();
  }

  function applySliderDrag(pt, actions) {
    if (!draggingSlider) return;
    const r = sliderRects[draggingSlider]; if (!r) return;
    const t = clamp((pt.x - r.x) / r.w, 0, 1);
    if (draggingSlider.startsWith("xh_")) { window.Crosshair.setRatio(draggingSlider.slice(3), t); return; }
    if (draggingSlider === "hair_hue") { hairHue = Math.round(t * 360); const hex = hslToHex(hairHue, HAIR_SAT, hairLight); lastSyncedHairHex = hex; actions.previewHairColor(hex); return; }
    if (draggingSlider === "hair_light") { hairLight = Math.round(HAIR_L_MIN + t * (HAIR_L_MAX - HAIR_L_MIN)); const hex = hslToHex(hairHue, HAIR_SAT, hairLight); lastSyncedHairHex = hex; actions.previewHairColor(hex); return; }
    if (draggingSlider === "eye_hue") { eyeHue = Math.round(t * 360); const hex = hslToHex(eyeHue, EYE_SAT, eyeLight); lastSyncedEyeHex = hex; if (actions.previewEyeColor) actions.previewEyeColor(hex); return; }
    if (draggingSlider === "eye_light") { eyeLight = Math.round(EYE_L_MIN + t * (EYE_L_MAX - EYE_L_MIN)); const hex = hslToHex(eyeHue, EYE_SAT, eyeLight); lastSyncedEyeHex = hex; if (actions.previewEyeColor) actions.previewEyeColor(hex); return; }
    const pct = Math.round(t * 100);
    if (draggingSlider === "main") actions.setMainVolume(pct);
    else if (draggingSlider === "battle") actions.setBattleVolume(pct);
    else if (draggingSlider === "sfx") actions.setSfxVolume(pct);
  }

  function bindCanvasEvents(canvas, getState, actions) {
    if (eventsBound) return; eventsBound = true;
    function onPointerDown(pt) {
      if (!getState().inGame) return;
      pointer = pt; pressPoint = pt; hasScrolled = false;
      if (actions.onAimMove && !window.IS_MOBILE_UI) actions.onAimMove(pt);
      const hb = hitTest(pt);
      if (hb && hb.dragId) { draggingSlider = hb.dragId; applySliderDrag(pt, actions); return; }
      const st = getState();
      if (st.activeModal === "char" && pt.x >= listClipRect.x && pt.x <= listClipRect.x + listClipRect.w && pt.y >= listClipRect.y && pt.y <= listClipRect.y + listClipRect.h) {
        isDraggingList = true; dragStartY = pt.y; dragStartScrollY = modalScrollY; return;
      }
      if (!st.activeModal && !hb) {
        // เช็กคลิกคุยกับ NPC ก่อน -> ถ้าไม่โดน NPC ค่อยโจมตี!
        if (actions.tryClickNpc && actions.tryClickNpc(pt)) return;
        if (window.IS_MOBILE_UI) return;
        worldAttackHeld = true;
        if (actions.onWorldAttackStart) actions.onWorldAttackStart(pt);
      }
    }
    function onPointerMove(pt) {
      pointer = pt; if (!getState().inGame) return;
      if (actions.onAimMove && !window.IS_MOBILE_UI) actions.onAimMove(pt);
      if (draggingSlider) { applySliderDrag(pt, actions); canvas.style.cursor = "grabbing"; return; }
      if (isDraggingList) { const dy = pt.y - dragStartY; if (Math.abs(dy) > 5) hasScrolled = true; modalScrollY = clamp(dragStartScrollY - dy / modalScale, 0, maxScrollY); canvas.style.cursor = "grab"; return; }
      const hb = hitTest(pt);
      canvas.style.cursor = hb ? (hb.cursor || "pointer") : (getState().activeModal ? "default" : "none");
    }
    function onPointerUp(pt) {
      if (!getState().inGame) return;
      if (worldAttackHeld) { worldAttackHeld = false; if (actions.onWorldAttackEnd) actions.onWorldAttackEnd(); }
      const fin = draggingSlider; draggingSlider = null; isDraggingList = false;
      if (fin === "hair_hue" || fin === "hair_light") { const hex = hslToHex(hairHue, HAIR_SAT, hairLight); lastSyncedHairHex = hex; actions.saveHairColor(hex); hasScrolled = false; pressPoint = null; return; }
      if (fin === "eye_hue" || fin === "eye_light") { const hex = hslToHex(eyeHue, EYE_SAT, eyeLight); lastSyncedEyeHex = hex; if (actions.saveEyeColor) actions.saveEyeColor(hex); else actions.equipItem("eye_color", hex); hasScrolled = false; pressPoint = null; return; }
      if (!hasScrolled && pressPoint) { const hb = hitTest(pt || pressPoint); if (hb && hb.onClick) hb.onClick(pt || pressPoint); }
      hasScrolled = false; pressPoint = null;
    }

    canvas.addEventListener("mousemove", (e) => onPointerMove(getCanvasPoint(canvas, e.clientX, e.clientY)));
    canvas.addEventListener("mousedown", (e) => {
      if (e.button === 2) { e.preventDefault(); if (getState().inGame && !getState().activeModal && actions.onWorldDash) actions.onWorldDash(getCanvasPoint(canvas, e.clientX, e.clientY)); return; }
      if (e.button !== 0) { e.preventDefault(); return; }
      onPointerDown(getCanvasPoint(canvas, e.clientX, e.clientY));
    });
    window.addEventListener("mouseup", (e) => { if (e.button === 0) onPointerUp(getCanvasPoint(canvas, e.clientX, e.clientY)); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("auxclick", (e) => e.preventDefault());
    canvas.addEventListener("mouseleave", () => { if (!draggingSlider && !isDraggingList) { pointer = { x: -1, y: -1 }; canvas.style.cursor = "default"; } if (actions.onAimLeave) actions.onAimLeave(); });
    canvas.addEventListener("wheel", (e) => {
      if (!getState().inGame || getState().activeModal !== "char") return;
      const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
      if (pt.x >= listClipRect.x && pt.x <= listClipRect.x + listClipRect.w && pt.y >= listClipRect.y && pt.y <= listClipRect.y + listClipRect.h) { e.preventDefault(); modalScrollY = clamp(modalScrollY + (e.deltaY > 0 ? 40 : -40), 0, maxScrollY); }
    }, { passive: false });
    canvas.addEventListener("touchstart", (e) => { if (e.touches.length > 0) onPointerDown(getCanvasPoint(canvas, e.touches[0].clientX, e.touches[0].clientY)); }, { passive: true });
    canvas.addEventListener("touchmove", (e) => { if (e.touches.length > 0) { if (isDraggingList || draggingSlider) e.preventDefault(); onPointerMove(getCanvasPoint(canvas, e.touches[0].clientX, e.touches[0].clientY)); } }, { passive: false });
    canvas.addEventListener("touchend", (e) => { const t = e.changedTouches[0]; onPointerUp(t ? getCanvasPoint(canvas, t.clientX, t.clientY) : null); }, { passive: true });
  }

  function drawLowHpVignette(ctx, canvas, st) {
    const ratio = st.playerHP / Math.max(1, st.playerMaxHP); if (ratio >= 0.32) return;
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    const pulse = 0.25 + 0.15 * Math.sin(performance.now() * 0.008);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.65);
    g.addColorStop(0, "rgba(220,38,38,0)"); g.addColorStop(1, `rgba(220,38,38,${(1 - ratio / 0.32) * pulse})`);
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch); ctx.restore();
  }

  function drawComboBadge(ctx, canvas, st) {
    const combo = st.comboInfo; if (!combo || combo.count < 2) return;
    const cw = canvas.logicalWidth || canvas.width, ratio = clamp(combo.timer / Math.max(0.1, combo.maxTimer), 0, 1);
    const x = cw - 30, y = 326, col = combo.count >= 15 ? "#f43f5e" : combo.count >= 8 ? "#fb923c" : "#facc15";
    ctx.save(); ctx.textAlign = "right"; ctx.font = "italic bold 36px Segoe UI, sans-serif";
    ctx.strokeStyle = "#0a0f1c"; ctx.lineWidth = 6; ctx.strokeText(`${combo.count}`, x, y); ctx.fillStyle = col; ctx.fillText(`${combo.count}`, x, y);
    ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.strokeText("COMBO HITS!", x, y + 16); ctx.fillStyle = "#f8fafc"; ctx.fillText("COMBO HITS!", x, y + 16);
    ctx.fillStyle = "rgba(15,23,42,0.78)"; rr(ctx, x - 90, y + 22, 90, 5, 2.5); ctx.fill();
    ctx.fillStyle = col; rr(ctx, x - 90 * ratio, y + 22, 90 * ratio, 5, 2.5); ctx.fill(); ctx.restore();
  }

  // เหรียญพิกเซล: gold = เหรียญทอง (Gold), silver = เหรียญเงิน (Cash)
  const coins = {};
  function drawCoin(ctx, kind, x, y, size) {
    if (!coins[kind]) {
      const c = document.createElement("canvas"); c.width = c.height = 12;
      const g = c.getContext("2d");
      const [edge, base, lite, dark] = kind === "gold" ? ["#7a4a0c", "#ffc93c", "#fff0a8", "#d9931b"] : ["#2c2273", "#8c86ff", "#d9f0ff", "#5a48d0"];
      for (let py = 0; py < 12; py++) for (let px = 0; px < 12; px++) {
        const d = Math.hypot(px - 5.5, py - 5.5);
        if (d > 6) continue;
        g.fillStyle = d > 4.8 ? edge : d > 3.4 ? (px + py < 11 ? lite : dark) : base;
        g.fillRect(px, py, 1, 1);
      }
      g.fillStyle = dark; g.fillRect(5, 3, 2, 6);
      g.fillStyle = lite; g.fillRect(4, 3, 1, 5);
      coins[kind] = c;
    }
    const smooth = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(coins[kind], x, y, size, size); ctx.imageSmoothingEnabled = smooth;
  }

  function drawMiniHud(ctx, st) {
    const x = 14, y = 14, w = 308, h = 96;
    ctx.save();
    ctx.fillStyle = vGrad(ctx, y, h, "rgba(66,46,120,0.95)", "rgba(29,20,56,0.95)"); rr(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = "#ffd978"; ctx.lineWidth = 2; ctx.stroke();
    const px = x + 9, py = y + 9, ps = 72;
    ctx.fillStyle = "#171030"; rr(ctx, px, py, ps, ps, 14); ctx.fill();
    ctx.save(); rr(ctx, px, py, ps, ps, 14); ctx.clip(); window.ChibiSprite.drawPortrait(ctx, px, py, ps, st.equipped || {}); ctx.restore();
    ctx.strokeStyle = "#ffd978"; rr(ctx, px, py, ps, ps, 14); ctx.stroke();
    ctx.fillStyle = "#ffd978"; rr(ctx, px + 2, py + ps - 12, ps - 4, 23, 11); ctx.fill();
    ctx.textAlign = "center"; ctx.font = "bold 16px Segoe UI, sans-serif"; ctx.fillStyle = "#3a2350";
    ctx.fillText(`LV.${st.session.level}`, px + ps / 2, py + ps + 5, ps - 8);

    const tx = px + ps + 11, barW = x + w - 11 - tx;
    const online = st.onlineCount > 1 ? `${st.onlineCount} คน` : "";
    ctx.textAlign = "left"; ctx.font = "bold 15px Segoe UI, sans-serif"; ctx.fillStyle = "#fff";
    ctx.fillText(st.session.handle, tx, y + 24, barW - (online ? 46 : 0));
    if (online) { ctx.textAlign = "right"; ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = "#8ff0bd"; ctx.fillText(online, tx + barW, y + 23); }

    const bar = (by, bh, ratio, top, bottom) => {
      ctx.fillStyle = "#140d29"; rr(ctx, tx, by, barW, bh, bh / 2); ctx.fill();
      if (ratio > 0) { ctx.fillStyle = vGrad(ctx, by, bh, top, bottom); rr(ctx, tx, by, Math.max(bh, barW * ratio), bh, bh / 2); ctx.fill(); }
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 1; rr(ctx, tx, by, barW, bh, bh / 2); ctx.stroke();
    };
    const hpRatio = clamp(st.playerHP / Math.max(1, st.playerMaxHP), 0, 1), low = hpRatio <= 0.35;
    bar(y + 31, 17, hpRatio, low ? "#ff8a8a" : "#6ff0a0", low ? "#c92a3d" : "#17924f");
    const expNeed = st.session.level * 50;
    bar(y + 52, 7, clamp((st.playerExp % expNeed) / expNeed, 0, 1), "#ffe58a", "#e8a317");
    ctx.textAlign = "center"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = "#fff";
    ctx.fillText(`HP ${st.playerHP}/${st.playerMaxHP}`, tx + barW / 2, y + 44);

    const half = (barW - 6) / 2;
    [["gold", st.playerGold, "#ffe08a"], ["silver", st.playerCash, "#b9b4ff"]].forEach(([kind, value, color], i) => {
      const cx = tx + i * (half + 6);
      ctx.fillStyle = "#140d29"; rr(ctx, cx, y + 66, half, 22, 11); ctx.fill();
      drawCoin(ctx, kind, cx + 3, y + 68, 18);
      ctx.textAlign = "right"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = color;
      ctx.fillText((value ?? 0).toLocaleString(), cx + half - 9, y + 81, half - 32);
    });
    ctx.restore();
  }

  // ===== มุมขวาบนตามแบบวาด: Minimap ด้านบน + ปุ่ม Character & Setting 2 ปุ่มข้างล่าง (ไม่มีปุ่มออนไลน์!) =====
  function drawTopRightMinimapAndMenu(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width;
    const mapW = st.mapData?.width || 2400, mapH = st.mapData?.height || 2400;
    const mw = 168;
    const mh = Math.max(84, Math.min(168, Math.round(mw * (mapH / Math.max(1, mapW)))));
    const mx = cw - mw - 16, my = 16;

    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 28, 0.86)";
    rr(ctx, mx, my, mw, mh, 12); ctx.fill();

    const ox = mx + 3, oy = my + 3, innerW = mw - 6, innerH = mh - 6;
    ctx.save();
    rr(ctx, ox, oy, innerW, innerH, 9); ctx.clip();
    const sx = innerW / mapW, sy = innerH / mapH;

    const mapCv = window.GameRenderer?.getMapCanvas ? window.GameRenderer.getMapCanvas() : null;
    if (mapCv) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(mapCv, ox, oy, innerW, innerH);
    }
    if (window.PixelMap?.drawMinimapOverlay) {
      window.PixelMap.drawMinimapOverlay(ctx, ox, oy, sx, sy, st.mapData, !!mapCv);
    } else if (!mapCv) {
      ctx.fillStyle = "#4f8f45"; ctx.fillRect(ox, oy, innerW, innerH);
    }

    // จุดวาป (ม่วง)
    (st.mapData?.warps || []).forEach(w => {
      ctx.fillStyle = "#c084fc";
      ctx.beginPath(); ctx.arc(ox + w.x * sx, oy + w.y * sy, 4, 0, Math.PI * 2); ctx.fill();
    });

    // จุดผู้เล่น (เรา = เขียวสว่าง, ผู้เล่นอื่น = ฟ้า)
    st.players.forEach(p => {
      const isMe = p.handle.toLowerCase() === st.myKey;
      ctx.fillStyle = isMe ? "#4ade80" : "#38bdf8";
      ctx.beginPath(); ctx.arc(ox + (p.x + st.drawSize / 2) * sx, oy + (p.y + st.drawSize / 2) * sy, isMe ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#0a0f1c"; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.restore();

    addHitbox(mx, my, mw, mh, () => actions.toggleModal("worldmap"));

    // ป้ายชื่อแมพด้านบนในกรอบ Minimap
    const mapTitle = st.mapData?.name || "";
    if (mapTitle) {
      ctx.font = "bold 11px Segoe UI, sans-serif";
      const tw = Math.min(innerW - 10, ctx.measureText(mapTitle).width + 18);
      const tx = ox + Math.round((innerW - tw) / 2);
      const ty = oy + 5;
      ctx.fillStyle = "rgba(10, 15, 28, 0.84)";
      rr(ctx, tx, ty, tw, 18, 9); ctx.fill();
      ctx.strokeStyle = st.mapData?.safe ? "rgba(125, 211, 252, 0.55)" : "rgba(110, 231, 183, 0.45)";
      ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = st.mapData?.safe ? "#e0f2fe" : "#d1fae5";
      ctx.textAlign = "center";
      ctx.fillText(mapTitle, ox + innerW / 2, ty + 12.5, tw - 10);
    }

    ctx.strokeStyle = "rgba(148, 163, 184, 0.36)"; ctx.lineWidth = 1.5;
    rr(ctx, mx, my, mw, mh, 12); ctx.stroke();

    // ปุ่ม 2 ปุ่มใต้ Minimap (ซ้าย: ตัวละคร [C], ขวา: Setting [O])
    const gap = 8, bw = Math.floor((mw - gap) / 2), bh = 44, by = my + mh + 8;
    const btns = [
      { id: "char", label: "ตัวละคร", key: "C", x: mx, active: st.activeModal === "char", fn: () => actions.toggleModal("char") },
      { id: "settings", label: "Setting", key: "O", x: mx + bw + gap, active: st.activeModal === "settings", fn: () => actions.toggleModal("settings") }
    ];

    btns.forEach(b => {
      const hov = !st.activeModal && isHover(b.x, by, bw, bh);
      ctx.fillStyle = b.active ? "rgba(30, 58, 95, 0.94)" : (hov ? "rgba(30, 41, 59, 0.94)" : "rgba(10, 15, 28, 0.84)");
      rr(ctx, b.x, by, bw, bh, 11); ctx.fill();
      ctx.strokeStyle = b.active ? "#facc15" : (hov ? "rgba(56, 189, 248, 0.72)" : "rgba(148, 163, 184, 0.32)");
      ctx.lineWidth = b.active ? 1.8 : 1.3; ctx.stroke();

      const icx = b.x + bw / 2, icy = by + 16;
      if (b.id === "char") drawUserIcon(ctx, icx, icy, 7.5, b.active ? "#fde047" : "#38bdf8");
      else {
        drawGearIcon(ctx, icx, icy, 8, b.active ? "#fde047" : "#cbd5e1");
        if (st.isMuted) { ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(icx + 7, icy - 6, 4, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = b.active ? "#fde047" : "#e2e8f0"; ctx.fillText(b.label, icx, by + 36);

      if (!window.IS_MOBILE_UI) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.95)"; rr(ctx, b.x + bw - 20, by + 4, 16, 14, 4); ctx.fill();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.35)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.font = "bold 9px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(b.key, b.x + bw - 12, by + 14);
      }
      addHitbox(b.x, by, bw, bh, b.fn);
    });

    // ปุ่มกลับเมือง [B] คูลดาวน์ 5 นาที
    const ry = by + bh + 8, rh = 38;
    const inTown = st.mapData?.id === "town";
    const cdRem = Math.max(0, st.returnTownCd || 0);
    const cdMax = Math.max(1, st.returnTownCdMax || 300);
    const ready = !inTown && cdRem <= 0.05;
    const hovTown = !st.activeModal && ready && isHover(mx, ry, mw, rh);

    ctx.fillStyle = hovTown ? "rgba(6, 78, 59, 0.95)" : (ready ? "rgba(12, 44, 56, 0.92)" : "rgba(10, 15, 28, 0.80)");
    rr(ctx, mx, ry, mw, rh, 11); ctx.fill();
    if (!ready && cdRem > 0) {
      const ratio = clamp(cdRem / cdMax, 0, 1);
      ctx.save(); rr(ctx, mx, ry, mw, rh, 11); ctx.clip();
      ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
      ctx.fillRect(mx, ry, Math.round(mw * ratio), rh);
      ctx.restore();
    }
    ctx.strokeStyle = ready ? (hovTown ? "#4ade80" : "rgba(56, 189, 248, 0.58)") : "rgba(148, 163, 184, 0.24)";
    ctx.lineWidth = ready ? 1.5 : 1.1; ctx.stroke();

    const hx = mx + 20, hy = ry + rh / 2 + 1;
    ctx.save();
    ctx.fillStyle = ready ? "#7dd3fc" : "#64748b";
    ctx.beginPath(); ctx.moveTo(hx, hy - 8); ctx.lineTo(hx + 8, hy - 1); ctx.lineTo(hx - 8, hy - 1); ctx.closePath(); ctx.fill();
    ctx.fillRect(hx - 5.5, hy - 1, 11, 7.5);
    ctx.fillStyle = "#0f172a"; ctx.fillRect(hx - 2, hy + 2, 4, 4.5);
    ctx.restore();

    const sec = Math.ceil(cdRem);
    const cdText = inTown ? "อยู่ในเมือง" : cdRem > 0 ? `กลับเมือง ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : "กลับเมือง";
    ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.textAlign = "left";
    ctx.fillStyle = ready ? "#f0f9ff" : "#94a3b8";
    ctx.fillText(cdText, mx + 36, ry + 23);

    if (!window.IS_MOBILE_UI && ready) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.95)"; rr(ctx, mx + mw - 24, ry + 11, 17, 16, 4); ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.35)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.font = "bold 9px Segoe UI, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#94a3b8"; ctx.fillText("B", mx + mw - 15.5, ry + 22);
    }
    if (!st.activeModal) addHitbox(mx, ry, mw, rh, () => actions.triggerReturnTown && actions.triggerReturnTown());
    ctx.restore();
  }

  function drawSkillIcon(ctx, st, sk, x, y, size = 32) {
    // 1. วาดด้วย PixelSkills ก่อนเสมอ (คมกริบ 100%)
    if (window.PixelSkills && window.PixelSkills.hasIcon(sk.id)) {
      window.PixelSkills.drawIcon(ctx, sk.id, x, y, size);
      return;
    }

    // 2. Fallback ตัวหนังสือ
    const info = ({ croc_tail: { bg: "#14532d", txt: "🌘", col: "#c4b5fd" }, flying_knee: { bg: "#881337", txt: "🌙", col: "#7dd3fc" }, basic: { bg: "#334155", txt: "⚔", col: "#f8fafc" }, fire_strike: { bg: "#7c2d12", txt: "🔥", col: "#fb923c" }, water_ball: { bg: "#0c4a6e", txt: "💧", col: "#38bdf8" }, thunder_shock: { bg: "#713f12", txt: "⚡", col: "#facc15" }, heal: { bg: "#064e3b", txt: "✚", col: "#4ade80" }, area_heal: { bg: "#14532d", txt: "✦", col: "#86efac" } })[sk.id] || { bg: "#1e293b", txt: "★", col: "#e2e8f0" };
    ctx.fillStyle = info.bg; rr(ctx, x, y, size, size, 6); ctx.fill();
    ctx.textAlign = "center"; ctx.font = `${Math.round(size * 0.55)}px Segoe UI, sans-serif`; ctx.fillStyle = info.col; ctx.fillText(info.txt, x + size / 2, y + Math.round(size * 0.7));
  }

  function drawWeaponIcon(ctx, st, wp, x, y, size) {
    if (window.PixelWeapons && window.PixelWeapons.drawWeapon(ctx, wp.id, x, y, size)) return;
    ctx.textAlign = "center"; ctx.font = `${Math.round(size * 0.58)}px Segoe UI, sans-serif`;
    ctx.fillStyle = wp.type === "bow" ? "#4ade80" : (wp.type === "wand" ? "#c084fc" : "#fb923c");
    ctx.fillText(wp.type === "bow" ? "🏹" : (wp.type === "wand" ? "🪄" : "🗡️"), x + size / 2, y + Math.round(size * 0.72));
  }

  function drawActionHotbar(ctx, canvas, st, actions) {
    if (window.IS_MOBILE_UI) return; // มือถือใช้ปุ่มจาก mobile.js
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    const eqWeaponId = st.equipped?.weapon || "", eqWeapon = eqWeaponId ? (st.weaponCatalog || []).find(w => w.id === eqWeaponId) : null;
    const isWand = eqWeapon && eqWeapon.type === "wand", isBow = eqWeapon && eqWeapon.type === "bow";
    const cds = st.cooldowns || {}, dash = st.dashState || { remaining: 0, max: 1.15 }, slots = st.equippedSkills || ["basic", null, null];
    const slotW = 72, slotH = 72, gap = 10, pad = 9;
    const barW = 4 * slotW + 3 * gap + pad * 2, barH = slotH + pad * 2;
    const barX = Math.round((cw - barW) / 2), barY = ch - barH - 12;

    ctx.save();
    ctx.fillStyle = "rgba(10,15,28,0.84)"; rr(ctx, barX, barY, barW, barH, 16); ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.30)"; ctx.lineWidth = 1.5; ctx.stroke();

    const drawCard = (idx, keyTxt, label, cdRem, cdMax, accentColor, renderIcon, onClick, isWeaponSlot = false) => {
      const sx = barX + pad + idx * (slotW + gap), sy = barY + pad, ready = cdRem <= 0.01, hov = !st.activeModal && isHover(sx, sy, slotW, slotH);
      ctx.fillStyle = hov ? "rgba(30,41,59,0.96)" : "rgba(15,23,42,0.92)"; rr(ctx, sx, sy, slotW, slotH, 12); ctx.fill();
      ctx.strokeStyle = ready ? (hov ? "#fef08a" : accentColor) : "#334155"; ctx.lineWidth = ready && hov ? 2 : 1.5; ctx.stroke();
      ctx.save(); if (!ready) ctx.globalAlpha = 0.45; renderIcon(sx, sy); ctx.restore();
      if (!ready && cdMax > 0) {
        const ratio = clamp(cdRem / cdMax, 0, 1);
        ctx.save(); rr(ctx, sx, sy, slotW, slotH, 12); ctx.clip(); ctx.fillStyle = "rgba(3,7,18,0.7)"; ctx.fillRect(sx, sy, slotW, slotH * ratio); ctx.restore();
        ctx.font = "bold 16px Segoe UI, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#f8fafc"; ctx.fillText(cdRem.toFixed(1), sx + slotW / 2, sy + 42);
      }
      if (isWeaponSlot && !isWand) {
        const activeCount = (st.comboInfo?.step || 0) + 1;
        for (let p = 0; p < 3; p++) {
          ctx.fillStyle = p < activeCount ? (p === 2 ? "#4ade80" : "#facc15") : "rgba(148,163,184,0.28)";
          ctx.beginPath(); ctx.arc(sx + slotW / 2 - 10 + p * 10, sy + slotH - 19, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = ready ? "#e2e8f0" : "#64748b";
      ctx.fillText(label, sx + slotW / 2, sy + slotH - 6, slotW - 8);
      ctx.fillStyle = "#090d18"; rr(ctx, sx + 4, sy + 4, keyTxt.length > 2 ? 32 : 18, 15, 4); ctx.fill();
      ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.font = "bold 9px Segoe UI, sans-serif"; ctx.fillStyle = "#cbd5e1"; ctx.fillText(keyTxt, sx + 4 + (keyTxt.length > 2 ? 16 : 9), sy + 14.5);
      if (!st.activeModal) addHitbox(sx, sy, slotW, slotH, onClick);
    };

    drawCard(0, "1", isBow ? "ยิงธนู" : (isWand ? "ยิงเวท" : (eqWeapon ? "ฟันดาบ" : "ต่อย")), 0, 1, isBow ? "#4ade80" : (isWand ? "#38bdf8" : "#f59e0b"),
      (sx, sy) => { if (eqWeapon) drawWeaponIcon(ctx, st, eqWeapon, sx + 16, sy + 10, 40); else drawSwordIcon(ctx, sx + slotW / 2, sy + 30, 16, "#e2e8f0"); },
      () => actions.triggerBasicAttack(), true);
    [1, 2].forEach(i => {
      const sk = slots[i] ? window.GameBattle.getSkillById(slots[i]) : null;
      const cdRem = sk ? (cds[sk.id] || 0) : 0, cdMax = sk ? window.GameBattle.getCooldownMax(sk.id) : 1;
      drawCard(i, String(i + 1), sk ? sk.name : "ว่าง", cdRem, cdMax, !sk ? "#334155" : (sk.type === "heal" || sk.type === "area_heal") ? "#4ade80" : "#c084fc",
        (sx, sy) => { if (sk) drawSkillIcon(ctx, st, sk, sx + 18, sy + 14, 36); else { ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#475569"; ctx.fillText("+", sx + slotW / 2, sy + 38); } },
        () => { if (sk) actions.triggerSkill(sk); else actions.toggleModal("char"); });
    });
    drawCard(3, "Shift", "พุ่งหลบ", dash.remaining, dash.max, "#38bdf8", (sx, sy) => drawDashIcon(ctx, sx + slotW / 2, sy + 32, 16, "#7dd3fc"), () => actions.triggerDash());
    ctx.restore();
  }

  function formatWeaponBonus(w) {
    const p = []; if (w.atk) p.push(`+${w.atk} ATK`); if (w.magic) p.push(`+${w.magic} MAG`); if (w.cast) p.push(`+${w.cast} CAST`); if (w.speed) p.push(`+${w.speed} SPD`); return p.join(" · ");
  }

  function drawColorBar(ctx, rx, ry, rw, st, kind, actions) {
    const isEye = kind === "eye", sat = isEye ? EYE_SAT : HAIR_SAT, lMin = isEye ? EYE_L_MIN : HAIR_L_MIN, lMax = isEye ? EYE_L_MAX : HAIR_L_MAX;
    const hueKey = isEye ? "eye_hue" : "hair_hue", lgtKey = isEye ? "eye_light" : "hair_light";
    const curColor = ((isEye ? st.equipped?.eye_color : st.equipped?.hair_color) || "").toLowerCase();
    if (!draggingSlider) {
      if (isEye && curColor !== lastSyncedEyeHex) { if (curColor) { const ps = hexToHsl(curColor); if (ps) { eyeHue = ps.h; eyeLight = clamp(ps.l, EYE_L_MIN, EYE_L_MAX); } } lastSyncedEyeHex = curColor; }
      else if (!isEye && curColor !== lastSyncedHairHex) { if (curColor) { const ps = hexToHsl(curColor); if (ps) { hairHue = ps.h; hairLight = clamp(ps.l, HAIR_L_MIN, HAIR_L_MAX); } } lastSyncedHairHex = curColor; }
    }
    const hue = isEye ? eyeHue : hairHue, light = isEye ? eyeLight : hairLight;
    const barX = rx, barY = ry + 42, barW = rw - 8, barH = 52;
    ctx.fillStyle = "#0f172a"; rr(ctx, barX, barY, barW, barH, 10); ctx.fill(); ctx.strokeStyle = "#263248"; ctx.lineWidth = 1; ctx.stroke();
    const trackX = barX + 42, trackW = barW - 130, hueY = barY + 11, hueH = 10;
    ctx.textAlign = "left"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = "#cbd5e1"; ctx.fillText("สี", barX + 12, hueY + 9);
    sliderRects[hueKey] = { x: trackX, y: hueY, w: trackW, h: hueH };
    const hg = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0); for (let d = 0; d <= 360; d += 60) hg.addColorStop(d / 360, hslToHex(d, sat, 50));
    ctx.fillStyle = hg; rr(ctx, trackX, hueY, trackW, hueH, 5); ctx.fill();
    ctx.beginPath(); ctx.arc(trackX + (hue / 360) * trackW, hueY + hueH / 2, 7.5, 0, Math.PI * 2); ctx.fillStyle = hslToHex(hue, sat, light); ctx.fill(); ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 2; ctx.stroke();
    addHitbox(trackX - 8, hueY - 6, trackW + 16, hueH + 12, null, "ew-resize", hueKey);
    const lgtY = barY + 32, lgtH = 9;
    ctx.textAlign = "left"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText("เข้ม", barX + 12, lgtY + 8);
    sliderRects[lgtKey] = { x: trackX, y: lgtY, w: trackW, h: lgtH };
    const lg = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0); lg.addColorStop(0, hslToHex(hue, sat, lMin)); lg.addColorStop(0.5, hslToHex(hue, sat, 50)); lg.addColorStop(1, hslToHex(hue, sat, lMax));
    ctx.fillStyle = lg; rr(ctx, trackX, lgtY, trackW, lgtH, 4.5); ctx.fill();
    ctx.beginPath(); ctx.arc(trackX + clamp((light - lMin) / (lMax - lMin), 0, 1) * trackW, lgtY + lgtH / 2, 7, 0, Math.PI * 2); ctx.fillStyle = hslToHex(hue, sat, light); ctx.fill(); ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 2; ctx.stroke();
    addHitbox(trackX - 8, lgtY - 6, trackW + 16, lgtH + 12, null, "ew-resize", lgtKey);
    const btnX = barX + barW - 76, btnY = barY + 8, btnW = 66, btnH = 36;
    ctx.fillStyle = isHover(btnX, btnY, btnW, btnH) ? "#1e293b" : "#162033"; rr(ctx, btnX, btnY, btnW, btnH, 8); ctx.fill();
    ctx.strokeStyle = curColor || "#334155"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = curColor || (isEye ? "#643a36" : "#efedf4"); rr(ctx, btnX + 10, btnY + 6, btnW - 20, 9, 4); ctx.fill();
    ctx.textAlign = "center"; ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = curColor ? "#e2e8f0" : "#64748b"; ctx.fillText(curColor ? "สีเดิม" : "ใช้สีเดิม", btnX + btnW / 2, btnY + 29);
    if (curColor) addHitbox(btnX, btnY, btnW, btnH, () => { if (isEye) { lastSyncedEyeHex = ""; actions.saveEyeColor ? actions.saveEyeColor("") : actions.equipItem("eye_color", ""); } else { lastSyncedHairHex = ""; actions.saveHairColor(""); } });
  }

  const RARITY = {
    common: { name: "ทั่วไป", c: "#94a3b8", bg: "#1b2333", stars: 1 },
    rare: { name: "หายาก", c: "#4cc9f0", bg: "#0e2c45", stars: 2 },
    epic: { name: "เอพิก", c: "#c77dff", bg: "#2b1748", stars: 3 },
    legend: { name: "ตำนาน", c: "#ffcf5c", bg: "#46300d", stars: 4 }
  };
  const rarityOf = (it) => RARITY[it.price <= 0 ? "common" : it.currency === "gold" ? "rare" : it.price >= 200 ? "legend" : "epic"];
  function vGrad(ctx, y, h, a, b) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function luxCard(ctx, x, y, w, h, r, worn, conf, hov) {
    const edge = conf ? "#ffb020" : worn ? "#3ee6a0" : r.c;
    ctx.save();
    if (worn || conf || hov) { ctx.shadowColor = edge; ctx.shadowBlur = 12; }
    ctx.fillStyle = vGrad(ctx, y, h, hov ? "#2a2f4a" : "#1c2138", "#0b0e1a"); rr(ctx, x + 1, y + 1, w - 2, h - 2, 10); ctx.fill();
    ctx.strokeStyle = edge; ctx.globalAlpha = worn || conf || hov ? 1 : 0.55; ctx.lineWidth = worn || conf ? 2 : 1.2; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = edge; rr(ctx, x + 14, y + 1, w - 28, 2, 1); ctx.fill();
  }
  function luxSlot(ctx, x, y, size, r) {
    const g = ctx.createRadialGradient(x + size / 2, y + size * 0.6, 4, x + size / 2, y + size / 2, size * 0.75);
    g.addColorStop(0, r.bg); g.addColorStop(1, "#070912");
    ctx.fillStyle = g; rr(ctx, x, y, size, size, 9); ctx.fill(); ctx.strokeStyle = r.c; ctx.lineWidth = 1; ctx.stroke();
  }

  function drawCharModal(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    ctx.fillStyle = "rgba(5,3,12,0.72)"; ctx.fillRect(0, 0, cw, ch); addHitbox(0, 0, cw, ch, () => actions.closeModals(), "default");
    const mw = 758, mh = 456, mx = Math.round((cw - mw) / 2), my = Math.round((ch - mh) / 2); addHitbox(mx, my, mw, mh, () => {}, "default");
    const tab = st.wardrobeTab || "hair";
    if (lastTab !== tab) { modalScrollY = 0; lastTab = tab; }
    const text = (s, x, y, size, color, align = "left", max, bold = true) => { ctx.textAlign = align; ctx.font = `${bold ? "bold " : ""}${size}px Segoe UI, sans-serif`; ctx.fillStyle = color; ctx.fillText(s, x, y, max); };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 36; box(mx, my, mw, mh, 18, "#100d1f"); ctx.shadowBlur = 0;
    box(mx, my, mw, mh, 18, "rgba(0,0,0,0)", vGrad(ctx, my, mh, "#f7d58a", "#6d4a1c"), 2);

    // เมนูหมวดหมู่ด้านซ้าย
    const TABS = [{ id: "hair", icon: "💇", label: "ทรงผม" }, { id: "eyes", icon: "👁", label: "ตา" }, { id: "skin", icon: "🎨", label: "สีผิว" }, { id: "clothes", icon: "👘", label: "ชุด" }, { id: "weapon", icon: "⚔️", label: "อาวุธ" }, { id: "skills", icon: "✨", label: "สกิล" }];
    TABS.forEach((t, i) => {
      const x = mx + 10, y = my + 14 + i * 72, on = tab === t.id;
      box(x, y, 62, 68, 12, on ? vGrad(ctx, y, 68, "#ffe6a6", "#c98d2b") : isHover(x, y, 62, 68) ? "#2a2444" : "#181430", on ? "#fff3cc" : "#332c52");
      text(t.icon, x + 31, y + 35, 22, "#fff", "center");
      text(t.label, x + 31, y + 57, 11, on ? "#331f02" : "#a9a2c9", "center");
      addHitbox(x, y, 62, 68, () => actions.setWardrobeTab(t.id));
    });

    // เวทีตัวละคร
    const sx = mx + 82, sy = my + 14, sw = 262, sh = 428, mid = sx + sw / 2;
    const bg = ctx.createRadialGradient(mid, sy + 150, 10, mid, sy + 180, 250);
    bg.addColorStop(0, "#54417e"); bg.addColorStop(0.55, "#231b40"); bg.addColorStop(1, "#0d0a1a");
    box(sx, sy, sw, sh, 14, bg, "#4a3d70");
    ctx.save(); rr(ctx, sx, sy, sw, sh, 14); ctx.clip(); ctx.fillStyle = "rgba(255,226,160,0.06)";
    [-90, -30, 30, 90].forEach((d) => { ctx.beginPath(); ctx.moveTo(mid, sy - 40); ctx.lineTo(mid + d * 1.8 - 18, sy + 270); ctx.lineTo(mid + d * 1.8 + 18, sy + 270); ctx.fill(); });
    ctx.restore();
    text(st.session.handle, mid, sy + 26, 15, "#f6efe0", "center", sw - 100);
    text(`LV.${st.session.level}`, mid, sy + 43, 11, "#f2c35b", "center");
    [[84, 20, "#2b2148"], [84, 14, "#8a6428"], [66, 10, "#3a2c5c"]].forEach(([r, dy, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(mid, sy + 242 + dy, r, r * 0.2, 0, 0, Math.PI * 2); ctx.fill(); });
    window.GameRenderer.drawLayeredCharacter(ctx, st, "south", false, 0, mid - 87, sy + 82, 174, 174);
    const held = st.equipped?.weapon ? (st.weaponCatalog || []).find((w) => w.id === st.equipped.weapon) : null;
    box(sx + sw - 48, sy + 10, 38, 38, 9, "rgba(10,8,22,0.85)", held ? "#f2c35b" : "#4a3d70");
    if (held) drawWeaponIcon(ctx, st, held, sx + sw - 45, sy + 13, 32);
    text(held ? `${held.name} (${formatWeaponBonus(held)})` : "ไม่ได้ถืออาวุธ", mid, sy + 290, 11, "#fde3a0", "center", sw - 16);
    text(`HP ${st.playerHP}/${st.playerMaxHP}`, mid, sy + 307, 11, "#ff9aa8", "center");
    const eff = st.effectiveStats || st.session.stats;
    [["ATK", eff.atk, "#ff9d5c"], ["MAGIC", eff.magic, "#cf9bff"], ["DEF", eff.def, "#72b4ff"], ["MDEF", eff.mdef, "#9aa4ff"], ["SPEED", eff.speed, "#5fe0b0"], ["CAST", eff.cast, "#ffd75e"]].forEach(([n, v, c], i) => {
      const x = sx + 8 + (i % 2) * 125, y = sy + 318 + Math.floor(i / 2) * 35;
      box(x, y, 121, 31, 8, "rgba(10,8,22,0.72)"); box(x + 6, y + 8, 3, 15, 1, c);
      text(n, x + 16, y + 20, 10, "#a9a2c9"); text(String(v), x + 112, y + 21, 14, c, "right");
    });

    // หัวข้อและเงิน
    const rx = mx + 358, rw = mw - 358 - 14, right = rx + rw;
    const cur = TABS.find((t) => t.id === tab) || TABS[0];
    const cxX = right - 30; box(cxX, my + 14, 30, 30, 8, isHover(cxX, my + 14, 30, 30) ? "#5a1f30" : "#211c39");
    drawCloseIcon(ctx, cxX + 15, my + 29, 10, "#f6efe0"); addHitbox(cxX, my + 14, 30, 30, () => actions.closeModals());
    text(cur.label, rx, my + 36, 20, "#f6efe0");
    let px = cxX - 8;
    [["silver", st.playerCash ?? 0, "#b9b4ff"], ["gold", st.playerGold ?? 0, "#ffd75e"]].forEach(([kind, v, c]) => {
      const s = v.toLocaleString();
      ctx.font = "bold 12px Segoe UI, sans-serif"; const w = Math.ceil(ctx.measureText(s).width) + 40; px -= w;
      box(px, my + 15, w, 28, 14, "#0a0815", c); drawCoin(ctx, kind, px + 6, my + 19, 20); text(s, px + w / 2 + 11, my + 34, 12, c, "center"); px -= 8;
    });

    // ส่วนหัวของรายการ: สี / ช่องสกิล / ปุ่มถอด
    const eq = st.equipped || {}, slots = st.equippedSkills || ["basic", null, null];
    const eyeStyle = eq.eye_style || "normal";
    let top = my + 56;
    if (tab === "hair" || tab === "eyes") { drawColorBar(ctx, rx, top - 42, rw + 8, st, tab === "hair" ? "hair" : "eye", actions); top += 60; }
    if (tab === "skin") {
      const tones = [["ดั้งเดิม", ""], ["ขาวอมชมพู", "#ffe0d6"], ["ขาวเหลือง", "#f8d9a8"], ["น้ำผึ้ง", "#e8b887"], ["แทน", "#cf9566"], ["น้ำตาล", "#a86f4a"], ["เข้ม", "#7a4c36"], ["ซีด", "#e9e4ee"], ["เอลฟ์ฟ้า", "#b7d3f2"], ["ออร์คเขียว", "#a9cf8a"], ["ปีศาจแดง", "#e58a7c"], ["ม่วง", "#c3a6dc"]];
      tones.forEach(([name, hex], i) => {
        const x = rx + (i % 4) * (rw / 4), y = top + Math.floor(i / 4) * 92, w = rw / 4 - 8, on = (eq.skin_color || "") === hex || (!hex && eq.skin_color === "#fde4d4");
        box(x, y, w, 84, 10, on ? "#33284f" : "#181430", on ? "#f2c35b" : "#332c52", on ? 2 : 1);
        box(x + w / 2 - 22, y + 12, 44, 40, 10, hex || "#fedabc", "#110c1b", 2);
        text(name, x + w / 2, y + 72, 11, "#f6efe0", "center", w - 6);
        addHitbox(x, y, w, 84, () => actions.saveSkinColor(hex));
      });
      if (st.modalNotice?.text) { box(rx, my + mh - 30, rw, 22, 8, st.modalNotice.isErr ? "#5c1b2a" : "#0f4d39"); text(st.modalNotice.text, rx + rw / 2, my + mh - 15, 11, "#fff", "center", rw - 12); }
      ctx.restore();
      return;
    }
    if (tab === "skills") {
      const w = (rw - 8) / 2;
      [1, 2].forEach((idx) => {
        const x = rx + (idx - 1) * (w + 8), sk = slots[idx] ? window.GameBattle.getSkillById(slots[idx]) : null, on = st.targetSkillSlot === idx;
        box(x, top, w, 52, 10, on ? "#33284f" : "#181430", on ? "#f2c35b" : "#332c52", on ? 2 : 1);
        if (sk) drawSkillIcon(ctx, st, sk, x + 10, top + 10, 32);
        text(`ปุ่ม ${idx + 1}`, x + 52, top + 21, 10, on ? "#f2c35b" : "#a9a2c9"); text(sk ? sk.name : "ว่าง", x + 52, top + 39, 12, "#f6efe0", "left", w - 60);
        addHitbox(x, top, w, 52, () => actions.selectSkillSlot(idx));
      });
      top += 60;
    } else {
      const key = tab === "eyes" ? "eye_style" : tab, can = tab === "eyes" ? eyeStyle !== "normal" : !!eq[tab];
      if (can) {
        const bx = rx + 74; box(bx, my + 19, 66, 24, 12, isHover(bx, my + 19, 66, 24) ? "#5a1f30" : "#211c39", "#7a3448");
        text(tab === "eyes" ? "ตาปกติ" : "ถอดออก", bx + 33, my + 35, 11, "#ffb3bf", "center");
        addHitbox(bx, my + 19, 66, 24, () => actions.equipItem(key, tab === "eyes" ? "normal" : ""));
      }
    }

    // รายการแบบแถว
    const price = (x) => `${x.currency === "gold" ? "●" : "◆"} ${x.price}`;
    const make = (o, owned, on, onText, useText, click, icon, sub, subColor) => {
      const conf = st.confirmBuyId === o.id;
      return { name: o.name, r: rarityOf({ price: o.price || 0, currency: o.currency }), owned, on, conf, click, icon, sub, subColor,
        btn: on ? onText : owned ? useText : conf ? `ยืนยัน ${price(o)}` : price(o) };
    };
    let rows;
    if (tab === "eyes") rows = EYE_CATALOG.map((e) => make({ ...e, price: 0 }, true, eyeStyle === e.id, "✓ ใช้อยู่", "ใช้", () => actions.equipItem("eye_style", e.id),
      (x, y) => window.GameRenderer.drawEyeThumb ? window.GameRenderer.drawEyeThumb(ctx, e.id, st.equipped, x, y, 62) : window.ChibiSprite.drawItemThumb(ctx, "eyes", e.id, st.equipped, x, y, 62), e.desc));
    else if (tab === "skills") rows = (st.skillDefs || []).filter((s) => s.id !== "basic").map((s) => {
      const at = slots.indexOf(s.id), owned = s.price <= 0 || (st.unlockedSkills || []).includes(s.id);
      return make(s, owned, at !== -1, `ถอด (ปุ่ม ${at + 1})`, `ใส่ปุ่ม ${st.targetSkillSlot + 1}`, () => actions.clickSkillCard(s, owned, at !== -1), (x, y) => drawSkillIcon(ctx, st, s, x + 8, y + 8, 36), s.desc);
    });
    else if (tab === "weapon") rows = (st.weaponCatalog || []).map((w) => {
      const owned = w.price <= 0 || (st.unlockedWeapons || []).includes(w.id), on = eq.weapon === w.id;
      return make(w, owned, on, "✓ ถืออยู่", "ถือ", () => actions.clickWeaponCard(w, owned, on), (x, y) => drawWeaponIcon(ctx, st, w, x + 4, y + 4, 44), formatWeaponBonus(w), "#ffc48a");
    });
    else rows = (st.itemCatalog || []).filter((it) => it.slot === tab).map((it) => {
      const owned = it.price <= 0 || (st.unlockedItems || []).includes(it.id), on = eq[it.slot] === it.id;
      return make(it, owned, on, "✓ กำลังใส่", "สวมใส่", () => actions.clickWardrobeItem(it, owned, on), (x, y) => window.ChibiSprite.drawItemThumb(ctx, it.slot, it.id, st.equipped, x, y, 52));
    });

    const rowH = 70, step = 78, listW = rw - 10, viewH = my + mh - 36 - top;
    maxScrollY = Math.max(0, rows.length * step - viewH); modalScrollY = clamp(modalScrollY, 0, maxScrollY); listClipRect = { x: rx, y: top, w: rw, h: viewH };
    ctx.save(); ctx.beginPath(); ctx.rect(rx, top, rw, viewH); ctx.clip();
    rows.forEach((o, i) => {
      const y = top + i * step - modalScrollY;
      if (y + rowH < top || y > top + viewH) return;
      const hy = Math.max(top, y), hh = Math.min(top + viewH, y + rowH) - hy, hov = hh > 0 && isHover(rx, hy, listW, hh);
      luxCard(ctx, rx, y, listW, rowH, o.r, o.on, o.conf, hov);
      // แท็บดวงตาใช้ช่องภาพใหญ่ขึ้น
      const slot = tab === "eyes" ? 62 : 52, pad = (rowH - slot) / 2, tx = rx + pad + slot + 11;
      luxSlot(ctx, rx + pad, y + pad, slot, o.r);
      ctx.save(); if (!o.owned) ctx.globalAlpha = 0.6; o.icon(rx + pad, y + pad); ctx.restore();
      const tw = listW - 188 - (tx - rx - 72);
      text(o.name, tx, y + 30, 14, "#fff7e6", "left", tw);
      text(o.sub || `${"★".repeat(o.r.stars)} ${o.r.name}`, tx, y + 50, 11, o.subColor || (o.sub ? "#b8b2d6" : o.r.c), "left", tw, false);
      const bx = rx + listW - 108, by = y + 20;
      box(bx, by, 98, 30, 15, o.on ? "#0f4d39" : o.conf ? "#e79a1f" : o.owned ? "#3b3270" : "#0a0815", o.on ? "#5fe0b0" : o.owned ? "#7d70c4" : "#f2c35b");
      text(o.btn, bx + 49, by + 20, 11, o.on ? "#b9ffe0" : o.conf ? "#2b1a03" : o.owned ? "#f1eeff" : "#ffd98a", "center", 90);
      if (hh > 10) addHitbox(rx, hy, listW, hh, o.click);
    });
    ctx.restore();

    if (maxScrollY > 0) {
      const th = Math.max(24, (viewH / (viewH + maxScrollY)) * viewH), ty = top + (modalScrollY / maxScrollY) * (viewH - th);
      box(right - 4, top, 4, viewH, 2, "#231e3d"); box(right - 4, ty, 4, th, 2, isDraggingList ? "#ffe6a6" : "#c98d2b");
    }
    const note = st.modalNotice;
    if (note?.text) { box(rx, my + mh - 30, rw, 22, 8, note.isErr ? "#5c1b2a" : "#0f4d39"); text(note.text, rx + rw / 2, my + mh - 15, 11, "#fff", "center", rw - 12); }
    else text("คลิกที่แถวเพื่อใช้งาน • ของที่ยังไม่มี คลิก 2 ครั้งเพื่อซื้อ", rx + rw / 2, my + mh - 15, 11, "#77709a", "center", rw, false);
    ctx.restore();
  }

  function drawCrosshairTab(ctx, mx, my, mw) {
    const XH = window.Crosshair, cfg = XH.get(), x = mx + 22, w = mw - 44;
    const label = (s, lx, ly, align = "left", color = "#e2e8f0") => { ctx.textAlign = align; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = color; ctx.fillText(s, lx, ly); };
    const box = (bx, by, bw, bh, fill, stroke) => { ctx.fillStyle = fill; rr(ctx, bx, by, bw, bh, 7); ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); } };

    // ตัวอย่างบนพื้นหญ้า
    box(x, my + 92, w, 68, "#3f7a3a");
    XH.draw(ctx, mx + mw / 2, my + 126);
    label(XH.NAMES[XH.STYLES.indexOf(cfg.style)], x + 10, my + 108, "left", "#fff");

    const sw = w / XH.STYLES.length;
    XH.STYLES.forEach((s, i) => {
      const bx = x + i * sw + 2, by = my + 166, bw = sw - 4;
      box(bx, by, bw, 42, isHover(bx, by, bw, 42) ? "#334155" : "#1e293b", cfg.style === s ? "#38bdf8" : null);
      ctx.save(); ctx.translate(bx + bw / 2, by + 21); ctx.scale(0.65, 0.65); XH.draw(ctx, 0, 0, null, s); ctx.restore();
      addHitbox(bx, by, bw, 42, () => XH.set("style", s));
    });

    const cw = w / XH.COLORS.length;
    XH.COLORS.forEach((c, i) => {
      const bx = x + i * cw + 3, by = my + 215, bw = cw - 6;
      box(bx, by, bw, 24, c === "auto" ? "#475569" : c, cfg.color === c ? "#fff" : "#0f172a");
      if (c === "auto") label("ออโต้", bx + bw / 2, by + 16, "center");
      addHitbox(bx, by, bw, 24, () => XH.set("color", c));
    });

    [["size", "ขนาด", cfg.size], ["thick", "ความหนา", cfg.thick], ["alpha", "ความทึบ", `${cfg.alpha}%`]].forEach(([key, name, val], i) => {
      const sy = my + 258 + i * 28, tx = x + 70, tw = w - 118, id = `xh_${key}`;
      label(name, x, sy + 4); label(`${val}`, x + w, sy + 4, "right", "#38bdf8");
      sliderRects[id] = { x: tx, y: sy - 3, w: tw, h: 7 };
      box(tx, sy - 3, tw, 7, "#1e293b");
      const fx = tx + tw * XH.ratio(key);
      ctx.fillStyle = "#38bdf8"; ctx.fillRect(tx, sy - 3, fx - tx, 7);
      ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(fx) - 4, sy - 8, 8, 17);
      addHitbox(tx - 8, sy - 13, tw + 16, 27, null, "ew-resize", id);
    });

    const bw = (w - 16) / 3, by = my + 344;
    [[`ขอบดำ: ${cfg.outline ? "เปิด" : "ปิด"}`, cfg.outline, () => XH.set("outline", !cfg.outline)],
     [`จุดกลาง: ${cfg.dot ? "เปิด" : "ปิด"}`, cfg.dot, () => XH.set("dot", !cfg.dot)],
     ["คืนค่าเริ่มต้น", false, XH.reset]].forEach(([name, on, fn], i) => {
      const bx = x + i * (bw + 8);
      box(bx, by, bw, 30, on ? "#0369a1" : isHover(bx, by, bw, 30) ? "#334155" : "#1e293b");
      label(name, bx + bw / 2, by + 19, "center");
      addHitbox(bx, by, bw, 30, fn);
    });
  }

  function drawSettingsModal(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    ctx.fillStyle = "rgba(3,7,18,0.62)"; ctx.fillRect(0, 0, cw, ch); addHitbox(0, 0, cw, ch, () => actions.closeModals(), "default");
    const mw = 440, mh = 460, mx = Math.round((cw - mw) / 2), my = Math.round((ch - mh) / 2); addHitbox(mx, my, mw, mh, () => {}, "default");
    ctx.save();
    ctx.fillStyle = "rgba(12,18,32,0.98)"; rr(ctx, mx, my, mw, mh, 18); ctx.fill(); ctx.strokeStyle = "rgba(56,189,248,0.55)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "rgba(56,189,248,0.14)"; rr(ctx, mx + 22, my + 16, 34, 34, 10); ctx.fill(); drawGearIcon(ctx, mx + 39, my + 33, 9, "#38bdf8");
    ctx.textAlign = "left"; ctx.font = "bold 18px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText("Setting", mx + 66, my + 31);
    ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText("ตั้งค่าเสียง เป้าเล็ง และบัญชีผู้ใช้", mx + 66, my + 47);
    const cx = mx + mw - 50, cy = my + 18, cs = 30;
    ctx.fillStyle = isHover(cx, cy, cs, cs) ? "#471923" : "rgba(30,41,59,0.9)"; rr(ctx, cx, cy, cs, cs, 9); ctx.fill(); drawCloseIcon(ctx, cx + cs / 2, cy + cs / 2, 10, "#e2e8f0");
    addHitbox(cx, cy, cs, cs, () => actions.closeModals());

    [["audio", "เสียง"], ["aim", "เป้าเล็ง"]].forEach(([id, label], i) => {
      const bw = (mw - 52) / 2, bx = mx + 22 + i * (bw + 8), by = my + 60, on = settingsTab === id;
      ctx.fillStyle = on ? "#0369a1" : isHover(bx, by, bw, 26) ? "#334155" : "#1e293b"; rr(ctx, bx, by, bw, 26, 8); ctx.fill();
      ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText(label, bx + bw / 2, by + 17);
      addHitbox(bx, by, bw, 26, () => { settingsTab = id; });
    });
    if (settingsTab === "aim") drawCrosshairTab(ctx, mx, my, mw);
    else {
    const mutX = mx + 22, mutY = my + 92, mutW = mw - 44, mutH = 48;
    ctx.fillStyle = st.isMuted ? "rgba(69,20,30,0.52)" : "rgba(15,23,42,0.92)"; rr(ctx, mutX, mutY, mutW, mutH, 12); ctx.fill();
    drawSpeakerIcon(ctx, mutX + 24, mutY + mutH / 2, 9, st.isMuted ? "#f87171" : "#38bdf8", st.isMuted);
    ctx.textAlign = "left"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText("ปิดเสียงทั้งหมด", mutX + 46, mutY + 21);
    ctx.font = "10px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(st.isMuted ? "ปิดเสียงทุกช่องอยู่" : "เปิดใช้งานเสียงปกติ", mutX + 46, mutY + 37);
    const swX = mutX + mutW - 60, swY = mutY + 12;
    ctx.fillStyle = st.isMuted ? "#ef4444" : "#334155"; rr(ctx, swX, swY, 46, 24, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(st.isMuted ? swX + 34 : swX + 12, swY + 12, 8.5, 0, Math.PI * 2); ctx.fill();
    addHitbox(mutX, mutY, mutW, mutH, () => actions.setMuted(!st.isMuted));

    const drawSlider = (sy, title, val, id, color, iconType) => {
      const bx = mx + 22, bw = mw - 44, bh = 58;
      ctx.save(); if (st.isMuted) ctx.globalAlpha = 0.5;
      ctx.fillStyle = "rgba(15,23,42,0.90)"; rr(ctx, bx, sy, bw, bh, 12); ctx.fill();
      if (iconType === "main") drawMusicNoteIcon(ctx, bx + 20, sy + 20, 7.5, color); else if (iconType === "battle") drawSwordIcon(ctx, bx + 20, sy + 20, 7.5, color); else drawSparkIcon(ctx, bx + 20, sy + 20, 7.5, color);
      ctx.textAlign = "left"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#e2e8f0"; ctx.fillText(title, bx + 36, sy + 24);
      ctx.textAlign = "right"; ctx.fillStyle = color; ctx.fillText(`${val}%`, bx + bw - 18, sy + 23);
      const tx = bx + 14, ty = sy + 40, tw = bw - 28; sliderRects[id] = { x: tx, y: ty, w: tw, h: 7 };
      ctx.fillStyle = "#1e293b"; rr(ctx, tx, ty, tw, 7, 4); ctx.fill();
      const fw = Math.round(tw * (val / 100)); if (fw > 0) { ctx.fillStyle = color; rr(ctx, tx, ty, Math.max(5, fw), 7, 4); ctx.fill(); }
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(tx + fw, ty + 3.5, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore(); addHitbox(tx - 8, ty - 10, tw + 16, 27, null, "ew-resize", id);
    };
    drawSlider(my + 152, "เพลงแผนที่", st.volMain, "main", "#38bdf8", "main");
    drawSlider(my + 218, "เพลงสนามต่อสู้", st.volBattle, "battle", "#e879f9", "battle");
    drawSlider(my + 284, "เสียงเอฟเฟกต์ (SFX)", st.volSfx, "sfx", "#4ade80", "sfx");
    }

    const accX = mx + 22, accY = my + 386, accW = mw - 44, accH = 52;
    ctx.fillStyle = "rgba(15,23,42,0.90)"; rr(ctx, accX, accY, accW, accH, 12); ctx.fill();
    ctx.textAlign = "left"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText(st.session.handle, accX + 20, accY + 23, 148);
    ctx.font = "10px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(`LV.${st.session.level}  •  ${st.mapData?.name || ""}`, accX + 20, accY + 39);
    const loX = accX + accW - 135, loY = accY + 9;
    const rnX = loX - 100;
    ctx.fillStyle = isHover(rnX, loY, 92, 34) ? "#c98d2b" : "#3b3270"; rr(ctx, rnX, loY, 92, 34, 9); ctx.fill();
    ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#fff7e6"; ctx.fillText("เปลี่ยนชื่อ", rnX + 46, loY + 21.5);
    addHitbox(rnX, loY, 92, 34, () => actions.changeHandle());
    ctx.fillStyle = isHover(loX, loY, 126, 34) ? "rgba(185,28,28,0.92)" : "rgba(76,22,32,0.90)"; rr(ctx, loX, loY, 126, 34, 9); ctx.fill();
    drawLogoutIcon(ctx, loX + 22, loY + 17, 7.5, "#fca5a5");
    ctx.textAlign = "left"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#fecaca"; ctx.fillText("ออกจากระบบ", loX + 36, loY + 21.5);
    addHitbox(loX, loY, 126, 34, () => actions.doLogout());
    ctx.restore();
  }

  function drawNpcModal(ctx, canvas, st, actions) {
    const npc = st.activeNpc;
    if (!npc) { actions.closeModals(); return; }
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    ctx.fillStyle = "rgba(0,0,0,0.56)"; ctx.fillRect(0, 0, cw, ch);
    addHitbox(0, 0, cw, ch, () => actions.closeModals(), "default");

    const warps = Array.isArray(npc.warps) ? npc.warps : [];
    const mw = 560, mh = 158 + Math.max(1, Math.ceil(warps.length / 2)) * 66, mx = Math.round((cw - mw) / 2), my = Math.round((ch - mh) / 2);
    addHitbox(mx, my, mw, mh, () => {}, "default");

    ctx.save();
    ctx.fillStyle = "rgba(13,19,34,0.97)"; rr(ctx, mx, my, mw, mh, 16); ctx.fill();
    ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; ctx.stroke();

    const px = mx + 20, py = my + 18, ps = 64;
    ctx.fillStyle = "#162033"; rr(ctx, px, py, ps, ps, 10); ctx.fill();
    ctx.save(); rr(ctx, px, py, ps, ps, 10); ctx.clip();
    window.ChibiSprite.drawPortrait(ctx, px, py, ps, npc);
    ctx.restore();
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 1.5; rr(ctx, px, py, ps, ps, 10); ctx.stroke();

    ctx.textAlign = "left"; ctx.font = "bold 17px Segoe UI, sans-serif"; ctx.fillStyle = "#fde047";
    ctx.fillText(npc.name || "NPC", px + ps + 14, py + 24);
    ctx.font = "12px Segoe UI, sans-serif"; ctx.fillStyle = "#cbd5e1";
    ctx.fillText("เลือกแมพที่ต้องการให้ฉันพาวาร์ปไปได้เลย!", px + ps + 14, py + 44);
    ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#fbbf24";
    ctx.fillText(`Gold ที่มี: ${st.playerGold ?? 0}`, px + ps + 14, py + 62);

    const cx = mx + mw - 44, cy = my + 14, cs = 30;
    ctx.fillStyle = isHover(cx, cy, cs, cs) ? "#471923" : "#1e293b"; rr(ctx, cx, cy, cs, cs, 8); ctx.fill();
    drawCloseIcon(ctx, cx + cs / 2, cy + cs / 2, 10, "#f8fafc");
    addHitbox(cx, cy, cs, cs, () => actions.closeModals());

    ctx.strokeStyle = "#263248"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mx + 20, my + 98); ctx.lineTo(mx + mw - 20, my + 98); ctx.stroke();

    warps.forEach((w, idx) => {
      const bw = (mw - 50) / 2, bh = 56, bx = mx + 20 + (idx % 2) * (bw + 10), by = my + 110 + Math.floor(idx / 2) * 66;
      const canAfford = (st.playerGold ?? 0) >= w.cost;
      const hov = canAfford && isHover(bx, by, bw, bh);

      ctx.fillStyle = hov ? "rgba(30, 58, 95, 0.95)" : (canAfford ? "rgba(15, 23, 42, 0.92)" : "rgba(30, 20, 24, 0.72)");
      rr(ctx, bx, by, bw, bh, 11); ctx.fill();
      ctx.strokeStyle = hov ? "#38bdf8" : (canAfford ? "#334155" : "#4c1d24");
      ctx.lineWidth = hov ? 1.8 : 1.3; ctx.stroke();

      ctx.textAlign = "left"; ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillStyle = canAfford ? "#f8fafc" : "#64748b";
      ctx.fillText(`ไป${w.name}`, bx + 14, by + 33);

      const priceTxt = w.cost <= 0 ? "ฟรี" : `${w.cost} Gold`;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      const pw = Math.max(76, Math.ceil(ctx.measureText(priceTxt).width) + 22);
      const pxb = bx + bw - pw - 10, pyb = by + 15;
      ctx.fillStyle = w.cost <= 0 ? "#065f46" : (canAfford ? "#78350f" : "#450a0a");
      rr(ctx, pxb, pyb, pw, 26, 8); ctx.fill();
      ctx.fillStyle = w.cost <= 0 ? "#6ee7b7" : (canAfford ? "#fde68a" : "#fca5a5");
      ctx.textAlign = "center"; ctx.fillText(priceTxt, pxb + pw / 2, pyb + 17);

      addHitbox(bx, by, bw, bh, () => {
        if (actions.requestNpcWarp) actions.requestNpcWarp(w);
      }, canAfford ? "pointer" : "not-allowed");
    });

    if (st.modalNotice?.text) {
      const ny = my + mh - 38;
      ctx.fillStyle = st.modalNotice.isErr ? "rgba(127,29,29,0.75)" : "rgba(6,78,59,0.75)";
      rr(ctx, mx + 20, ny, mw - 40, 26, 8); ctx.fill();
      ctx.strokeStyle = st.modalNotice.isErr ? "#f87171" : "#34d399"; ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.fillStyle = st.modalNotice.isErr ? "#fecaca" : "#a7f3d0";
      ctx.fillText(st.modalNotice.text, mx + mw / 2, ny + 17);
    } else {
      ctx.textAlign = "center"; ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = "#64748b";
      ctx.fillText("กด Esc หรือคลิกนอกกรอบเพื่อปิดหน้าต่าง", mx + mw / 2, my + mh - 18);
    }
    ctx.restore();
  }

  // แผนที่โลก: [ชื่อ, คอลัมน์, แถว, สี, มอนสเตอร์] — ตำแหน่งตามทิศของจุดวาปใน maps.json
  const WORLD = {
    glacier: ["ยอดเขาน้ำแข็ง", 1, 0, "#1d5f8a", "Frost Cube, Crystal Bat, บอส"],
    snowfield: ["ทุ่งหิมะ", 1, 1, "#64748b", "Frost Cube, Snow Bunny"],
    boss_arena: ["ลานบอส", 0, 2, "#4c3a78", "King Slime"],
    town: ["เมือง", 1, 2, "#8a6a32", "เขตปลอดภัย"],
    online_field: ["ทุ่งหญ้า", 2, 2, "#3f7d3a", "Blue / Green Slime"],
    forest: ["ป่า", 3, 2, "#23573c", "Green Slime, Red Shroom"],
    volcano: ["ภูเขาไฟ", 4, 2, "#8a2f22", "Lava Slime, Flame Spirit, บอส"],
    floating_market: ["ตลาดน้ำ", 1, 3, "#1f6f8b", "กระสือ, กระหัง"],
    ayutthaya: ["กรุงเก่าอยุธยา", 1, 4, "#8a4b32", "ผีตาโขน, พญานาคน้อย, บอส"],
  };
  const WORLD_LINKS = [["glacier", "snowfield"], ["snowfield", "town"], ["boss_arena", "town"], ["town", "online_field"], ["online_field", "forest"], ["forest", "volcano"], ["town", "floating_market"], ["floating_market", "ayutthaya"]];

  const thumbs = {}; // ภาพย่อเต็มแมพ (สี่เหลี่ยมจัตุรัสตามขนาดแมพจริง)
  function mapThumb(id) {
    if (!thumbs[id]) (thumbs[id] = new Image()).src = `img/maps/${id}.png`;
    return thumbs[id];
  }

  let mapPick = null; // แมพที่กดดูมอนสเตอร์อยู่
  function drawWorldMap(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    const box = canvas.getBoundingClientRect(), k = cw / box.width;
    const left = Math.max(0, -box.left * k), top = Math.max(0, -box.top * k);
    const vw = Math.min(cw, (window.innerWidth - box.left) * k) - left, vh = Math.min(ch, (window.innerHeight - box.top) * k) - top;
    const cellH = Math.min((vh - 90) / 5, (vw - 40) / 4.4), cellW = cellH * 0.88;
    const pw = cellW * 5 + 24, ph = cellH * 5 + 70, px = left + (vw - pw) / 2, py = top + (vh - ph) / 2;
    const close = () => { mapPick = null; actions.toggleModal("worldmap"); };
    addHitbox(0, 0, cw, ch, close);
    addHitbox(px, py, pw, ph, () => { mapPick = null; }, "default");
    ctx.save();
    ctx.fillStyle = "rgba(8,4,20,0.65)"; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = vGrad(ctx, py, ph, "#33245f", "#1b1333"); rr(ctx, px, py, pw, ph, 18); ctx.fill();
    ctx.strokeStyle = "#ffd978"; ctx.lineWidth = 2.5; ctx.stroke();
    const pos = (id) => ({ x: px + 12 + WORLD[id][1] * cellW + cellW / 2, y: py + 12 + WORLD[id][2] * cellH + cellH / 2 });
    ctx.strokeStyle = "#b48cff"; ctx.lineWidth = 4;
    WORLD_LINKS.forEach(([a, b]) => { const p = pos(a), q = pos(b); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); });
    const h = cellH - 8, nameH = Math.max(14, h * 0.2), w = h - nameH, font = Math.round(nameH * 0.66);
    const me = st.players && [...st.players.values()].find((q) => q.handle.toLowerCase() === st.myKey);
    Object.keys(WORLD).forEach((id) => {
      const [name, col, row, color] = WORLD[id], p = pos(id), x = p.x - w / 2, y = p.y - h / 2;
      const here = st.mapData?.id === id, on = mapPick === id, ty = y + nameH, th = h - nameH;
      addHitbox(x, y, w, h, () => { mapPick = on ? null : id; });
      ctx.save(); rr(ctx, x, y, w, h, 10); ctx.clip();
      ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
      const thumb = mapThumb(id);
      if (thumb.complete && thumb.naturalWidth) ctx.drawImage(thumb, x, ty, w, th);
      ctx.fillStyle = here ? "#ffd978" : "#140d29"; ctx.fillRect(x, y, w, nameH);
      ctx.textAlign = "center"; ctx.font = `bold ${font}px Segoe UI, sans-serif`; ctx.fillStyle = here ? "#3a2350" : "#fff";
      ctx.fillText(name, p.x, y + nameH * 0.72, w - 6);
      if (here && me) {
        const u = (me.x + st.drawSize / 2) / st.mapData.width, v = (me.y + st.drawSize / 2) / st.mapData.height;
        ctx.fillStyle = "#4ade80"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath();
        ctx.arc(x + clamp(u, 0.05, 0.95) * w, ty + clamp(v, 0.05, 0.95) * th, 5, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = on ? "#fff" : here ? "#ffd978" : isHover(x, y, w, h) ? "#d9c2ff" : "#6b5ca5";
      ctx.lineWidth = on || here ? 3 : 1.5; rr(ctx, x, y, w, h, 10); ctx.stroke();
    });
    const by = py + ph - 48;
    ctx.fillStyle = "#140d29"; rr(ctx, px + 12, by, pw - 24, 38, 12); ctx.fill();
    ctx.textAlign = "center"; ctx.font = "bold 14px Segoe UI, sans-serif"; ctx.fillStyle = mapPick ? "#ffe08a" : "#a99fc4";
    const info = mapPick ? `${WORLD[mapPick][0]}:  ${WORLD[mapPick][4]}` : "กดที่แผนที่เพื่อดูมอนสเตอร์";
    ctx.fillText(info, px + pw / 2, by + 24, pw - 40);
    const bs = 34, bx = px + pw - bs - 10, cy = py + 10;
    ctx.fillStyle = isHover(bx, cy, bs, bs) ? "#e4667a" : "#a72f48"; rr(ctx, bx, cy, bs, bs, 10); ctx.fill();
    ctx.strokeStyle = "#ffd978"; ctx.lineWidth = 2; ctx.stroke();
    drawCloseIcon(ctx, bx + bs / 2, cy + bs / 2, 13, "#fff");
    addHitbox(bx, cy, bs, bs, close);
    ctx.restore();
  }

  // วาดแบบย่อ/ขยายรอบจุด (ox, oy) แล้วแปลงพื้นที่กด, แถบเลื่อน และตำแหน่งชี้ให้ตรงกับภาพ
  function drawScaled(ctx, k, ox, oy, draw) {
    if (k === 1) return draw();
    const start = hitboxes.length, realPointer = pointer, oldSliders = { ...sliderRects }, oldClip = listClipRect;
    const fix = (r) => { r.x = ox + (r.x - ox) * k; r.y = oy + (r.y - oy) * k; r.w *= k; r.h *= k; };
    pointer = { x: ox + (pointer.x - ox) / k, y: oy + (pointer.y - oy) / k };
    ctx.save(); ctx.translate(ox, oy); ctx.scale(k, k); ctx.translate(-ox, -oy);
    draw();
    ctx.restore();
    pointer = realPointer;
    hitboxes.slice(start).forEach(fix);
    Object.keys(sliderRects).forEach((key) => { const r = sliderRects[key]; if (r && r !== oldSliders[key]) fix(r); });
    if (listClipRect !== oldClip) fix(listClipRect);
  }

  function renderOverlay(ctx, canvas, st, actions) {
    hitboxes = [];
    drawLowHpVignette(ctx, canvas, st);
    const off = window.IS_MOBILE_UI ? window.HUD_INSET : 0, frame = { logicalWidth: (canvas.logicalWidth || canvas.width) - off * 2, logicalHeight: canvas.logicalHeight };
    const hudStart = hitboxes.length, hud = window.IS_MOBILE_UI ? 1.25 : 1;
    ctx.save(); ctx.translate(off, 0);
    drawScaled(ctx, hud, 0, 0, () => drawMiniHud(ctx, st));
    drawScaled(ctx, hud, frame.logicalWidth, 0, () => drawTopRightMinimapAndMenu(ctx, frame, st, actions));
    drawComboBadge(ctx, frame, st);
    ctx.restore();
    hitboxes.slice(hudStart).forEach(h => { h.x += off; });
    const HS = 0.72, hx = (canvas.logicalWidth || canvas.width) / 2, hy = canvas.logicalHeight || canvas.height, barStart = hitboxes.length;
    ctx.save(); ctx.translate(hx, hy); ctx.scale(HS, HS); ctx.translate(-hx, -hy);
    const realPointer = pointer;
    if (pointer) pointer = { x: hx + (pointer.x - hx) / HS, y: hy + (pointer.y - hy) / HS }; // ให้ hover ตรงกับปุ่มที่ย่อ
    drawActionHotbar(ctx, canvas, st, actions);
    pointer = realPointer; ctx.restore();
    hitboxes.slice(barStart).forEach(h => { h.x = hx + (h.x - hx) * HS; h.y = hy + (h.y - hy) * HS; h.w *= HS; h.h *= HS; });
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    const fit = (mw, mh) => (modalScale = window.IS_MOBILE_UI ? Math.max(1, Math.min((cw * 0.94) / mw, (ch * 0.95) / mh)) : 1);
    const scaled = (mw, mh, draw) => drawScaled(ctx, fit(mw, mh), cw / 2, ch / 2, () => draw(ctx, canvas, st, actions));
    if (st.activeModal === "char") scaled(758, 456, drawCharModal);
    else if (st.activeModal === "settings") scaled(440, 460, drawSettingsModal);
    else if (st.activeModal === "npc") scaled(560, 158 + Math.ceil((st.activeNpc?.warps?.length || 1) / 2) * 66, drawNpcModal);
    else if (st.activeModal === "worldmap") drawWorldMap(ctx, canvas, st, actions);
  }

  return { bindCanvasEvents, renderOverlay };
})();