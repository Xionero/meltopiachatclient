// ui_canvas.js — Action RPG UI (Top-Right Minimap + Char/Setting below + NPC Dialog + Hotbar)
window.GameUI = (function () {
  let hitboxes = [], pointer = { x: -1, y: -1 }, draggingSlider = null;
  let sliderRects = { main: null, battle: null, sfx: null, hair_hue: null, hair_light: null, eye_hue: null, eye_light: null };
  let eventsBound = false, worldAttackHeld = false;

  const EYE_CATALOG = [
    { id: "normal", name: "Normal", desc: "ตานิ่งสุดคิวต์" }, { id: "happy", name: "Happy", desc: "ยิ้มร่าเริง" },
    { id: "sparkle", name: "Sparkle", desc: "ตาวิบวับ" }, { id: "cool", name: "Cool", desc: "ตาหรี่สุดเท่" },
    { id: "cat", name: "Cat :3", desc: "ปากแมวเหมียว" }, { id: "blush", name: "Blush", desc: "แก้มชมพูขี้อาย" },
    { id: "smirk", name: "Smirk", desc: "ยิ้มมุมปากมั่นใจ" }, { id: "wink", name: "Wink", desc: "ขยิบตาสุดน่ารัก" },
    { id: "sleepy", name: "Sleepy", desc: "ตาปรือง่วงซึม" }, { id: "eyepatch", name: "Eyepatch", desc: "ผ้าปิดตาสุดเท่" },
    { id: "star", name: "Star", desc: "ตาประกายดาว" }, { id: "determined", name: "Fierce", desc: "คิ้วเฉียงเอาจริง" }
  ];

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
      canvas.style.cursor = hb ? (hb.cursor || "pointer") : (getState().activeModal ? "default" : "crosshair");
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

  function drawMiniHud(ctx, st) {
    const x = 16, y = 16, w = 296, h = 84;
    ctx.save();
    ctx.fillStyle = "rgba(10, 15, 28, 0.84)"; rr(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.34)"; ctx.lineWidth = 1.5; ctx.stroke();
    const px = x + 8, py = y + 8, ps = 68;
    ctx.fillStyle = "#162033"; rr(ctx, px, py, ps, ps, 9); ctx.fill();
    ctx.save(); rr(ctx, px, py, ps, ps, 9); ctx.clip(); window.ChibiSprite.drawPortrait(ctx, px, py, ps, st.equipped || {}); ctx.restore();
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.5; rr(ctx, px, py, ps, ps, 9); ctx.stroke();

    const tx = px + ps + 12, barW = w - (tx - x) - 12;
    ctx.textAlign = "left"; ctx.font = "bold 14px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc";
    ctx.fillText(st.session.handle, tx, y + 23, barW - 86);
    ctx.textAlign = "right"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = "#facc15";
    ctx.fillText(`LV.${st.session.level}`, x + w - 12, y + 23);
    if (st.onlineCount > 1) {
      const lvW = ctx.measureText(`LV.${st.session.level}`).width;
      ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = "#6ee7b7";
      ctx.fillText(`(${st.onlineCount} คน)`, x + w - 18 - lvW, y + 22);
    }

    const hpY = y + 32, hpH = 14, hpRatio = clamp(st.playerHP / Math.max(1, st.playerMaxHP), 0, 1);
    ctx.fillStyle = "#1e293b"; rr(ctx, tx, hpY, barW, hpH, 7); ctx.fill();
    if (hpRatio > 0) {
      const grad = ctx.createLinearGradient(tx, hpY, tx + barW, hpY);
      grad.addColorStop(0, hpRatio > 0.35 ? "#16a34a" : "#dc2626"); grad.addColorStop(1, hpRatio > 0.35 ? "#4ade80" : "#f87171");
      ctx.fillStyle = grad; rr(ctx, tx, hpY, Math.max(8, barW * hpRatio), hpH, 7); ctx.fill();
    }
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1; rr(ctx, tx, hpY, barW, hpH, 7); ctx.stroke();
    ctx.textAlign = "center"; ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = "#fff";
    ctx.fillText(`HP ${st.playerHP}/${st.playerMaxHP}`, tx + barW / 2, hpY + 11);

    const expNeed = st.session.level * 50, expRatio = clamp((st.playerExp % expNeed) / expNeed, 0, 1);
    ctx.fillStyle = "#1e293b"; rr(ctx, tx, y + 51, barW, 6, 3); ctx.fill();
    if (expRatio > 0) { ctx.fillStyle = "#facc15"; rr(ctx, tx, y + 51, Math.max(4, barW * expRatio), 6, 3); ctx.fill(); }

    // แถวล่าง: Gold (ซ้าย) + Cash (ขวา)
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.fillStyle = "#fbbf24";
    ctx.fillText(`Gold ${st.playerGold ?? 0}`, tx, y + 74);
    ctx.textAlign = "right"; ctx.fillStyle = "#38bdf8";
    ctx.fillText(`Cash ${st.playerCash ?? 0}`, tx + barW, y + 74);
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
    const trackX = barX + 42, trackW = 308, hueY = barY + 11, hueH = 10;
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
    const btnX = barX + 362, btnY = barY + 8, btnW = 66, btnH = 36;
    ctx.fillStyle = isHover(btnX, btnY, btnW, btnH) ? "#1e293b" : "#162033"; rr(ctx, btnX, btnY, btnW, btnH, 8); ctx.fill();
    ctx.strokeStyle = curColor || "#334155"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = curColor || (isEye ? "#f05252" : "#efedf4"); rr(ctx, btnX + 10, btnY + 6, btnW - 20, 9, 4); ctx.fill();
    ctx.textAlign = "center"; ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = curColor ? "#e2e8f0" : "#64748b"; ctx.fillText(curColor ? "สีเดิม" : "ใช้สีเดิม", btnX + btnW / 2, btnY + 29);
    if (curColor) addHitbox(btnX, btnY, btnW, btnH, () => { if (isEye) { lastSyncedEyeHex = ""; actions.saveEyeColor ? actions.saveEyeColor("") : actions.equipItem("eye_color", ""); } else { lastSyncedHairHex = ""; actions.saveHairColor(""); } });
  }

  function drawCharModal(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    ctx.fillStyle = "rgba(0,0,0,0.56)"; ctx.fillRect(0, 0, cw, ch); addHitbox(0, 0, cw, ch, () => actions.closeModals(), "default");
    const mw = 758, mh = 456, mx = Math.round((cw - mw) / 2), my = Math.round((ch - mh) / 2); addHitbox(mx, my, mw, mh, () => {}, "default");
    ctx.save();
    ctx.fillStyle = "rgba(13,19,34,0.97)"; rr(ctx, mx, my, mw, mh, 16); ctx.fill(); ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = "left"; ctx.font = "bold 18px Segoe UI, sans-serif"; ctx.fillStyle = "#38bdf8"; ctx.fillText("ตัวละคร, ตา, ชุด, อาวุธ & สกิล", mx + 22, my + 34);

    // แสดงทั้ง Cash และ Gold มุมขวาบนของหน้าต่าง
    ctx.font = "bold 12px Segoe UI, sans-serif";
    const cashTxt = `Cash: ${st.playerCash ?? 0}`;
    const cashW = Math.ceil(ctx.measureText(cashTxt).width) + 22, cashX = mx + mw - 56 - cashW;
    ctx.fillStyle = "rgba(12,74,110,0.58)"; rr(ctx, cashX, my + 14, cashW, 30, 15); ctx.fill(); ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#bae6fd"; ctx.textAlign = "center"; ctx.fillText(cashTxt, cashX + cashW / 2, my + 33);

    const goldTxt = `Gold: ${st.playerGold ?? 0}`;
    const goldW = Math.ceil(ctx.measureText(goldTxt).width) + 22, goldX = cashX - 8 - goldW;
    ctx.fillStyle = "rgba(120,53,15,0.58)"; rr(ctx, goldX, my + 14, goldW, 30, 15); ctx.fill(); ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#fde68a"; ctx.textAlign = "center"; ctx.fillText(goldTxt, goldX + goldW / 2, my + 33);

    const cx = mx + mw - 46, cy = my + 14, cs = 30;
    ctx.fillStyle = isHover(cx, cy, cs, cs) ? "#471923" : "#1e293b"; rr(ctx, cx, cy, cs, cs, 8); ctx.fill(); drawCloseIcon(ctx, cx + cs / 2, cy + cs / 2, 10, "#f8fafc");
    addHitbox(cx, cy, cs, cs, () => actions.closeModals());
    ctx.strokeStyle = "#263248"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx + 20, my + 54); ctx.lineTo(mx + mw - 20, my + 54); ctx.stroke();

    const lx = mx + 22, ly = my + 68, lw = 248;
    ctx.fillStyle = "#0f172a"; rr(ctx, lx, ly, lw, 146, 12); ctx.fill(); ctx.strokeStyle = "#334155"; ctx.lineWidth = 1.5; ctx.stroke();
    window.GameRenderer.drawLayeredCharacter(ctx, st, "south", false, 0, lx + (lw - 116) / 2, ly + 8, 116, 116);
    ctx.textAlign = "center"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = "#34d399"; ctx.fillText(`${st.session.handle}  •  LV.${st.session.level}`, lx + lw / 2, ly + 134);
    const heldWeaponId = st.equipped?.weapon || "", heldWeapon = heldWeaponId ? (st.weaponCatalog || []).find(w => w.id === heldWeaponId) : null;
    ctx.fillStyle = "rgba(15,23,42,0.9)"; rr(ctx, lx + lw - 48, ly + 10, 38, 38, 8); ctx.fill(); ctx.strokeStyle = heldWeapon ? "#fbbf24" : "#334155"; ctx.lineWidth = 1.2; ctx.stroke();
    if (heldWeapon) drawWeaponIcon(ctx, st, heldWeapon, lx + lw - 45, ly + 13, 32); else { ctx.font = "9px Segoe UI, sans-serif"; ctx.fillStyle = "#475569"; ctx.fillText("มือเปล่า", lx + lw - 29, ly + 33); }

    const eff = st.effectiveStats || st.session.stats, sw = (lw - 8) / 2, sh = 38;
    [{ name: "ATK", val: eff.atk, color: "#fb923c" }, { name: "MAGIC", val: eff.magic, color: "#c084fc" }, { name: "DEF", val: eff.def, color: "#60a5fa" }, { name: "MDEF", val: eff.mdef, color: "#818cf8" }, { name: "SPEED", val: eff.speed, color: "#34d399" }, { name: "CAST", val: eff.cast, color: "#facc15" }].forEach((row, idx) => {
      const bx = lx + (idx % 2) * (sw + 8), by = ly + 158 + Math.floor(idx / 2) * (sh + 8);
      ctx.fillStyle = "#0f172a"; rr(ctx, bx, by, sw, sh, 8); ctx.fill(); ctx.strokeStyle = "#263248"; ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = "left"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(row.name, bx + 10, by + 23);
      ctx.textAlign = "right"; ctx.font = "bold 14px Segoe UI, sans-serif"; ctx.fillStyle = row.color; ctx.fillText(String(row.val), bx + sw - 10, by + 24);
    });
    ctx.textAlign = "left"; ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = heldWeapon ? "#fde68a" : "#64748b";
    ctx.fillText(heldWeapon ? `อาวุธ: ${heldWeapon.name} (${formatWeaponBonus(heldWeapon)})` : `HP ${st.playerHP}/${st.playerMaxHP} • ไม่ได้ถืออาวุธ`, lx + 4, ly + 314, lw - 8);

    const rx = mx + 290, ry = my + 68, rw = mw - 290 - 22, tab = st.wardrobeTab || "hair";
    if (lastTab !== tab) { modalScrollY = 0; lastTab = tab; }
    const tabW = 66, tabH = 34;
    [{ id: "hair", label: "ทรงผม" }, { id: "eyes", label: "ตา" }, { id: "clothes", label: "ชุด" }, { id: "weapon", label: "อาวุธ" }, { id: "skills", label: "สกิล" }].forEach((t, i) => {
      const tx = rx + i * (tabW + 5), active = tab === t.id;
      ctx.fillStyle = active ? "#1e3a5f" : (isHover(tx, ry, tabW, tabH) ? "#1e293b" : "#0f172a"); rr(ctx, tx, ry, tabW, tabH, 9); ctx.fill();
      ctx.strokeStyle = active ? "#38bdf8" : "#334155"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = active ? "#7dd3fc" : "#94a3b8"; ctx.fillText(t.label, tx + tabW / 2, ry + 22);
      addHitbox(tx, ry, tabW, tabH, () => actions.setWardrobeTab(t.id));
    });

    const curLabel = (x) => (x && x.currency === "gold" ? "Gold" : "Cash");
    const lockedColors = (x) => (x && x.currency === "gold" ? { bg: "#3b2314", fg: "#fbbf24" } : { bg: "#0c354f", fg: "#7dd3fc" });

    if (tab === "eyes") {
      const curEyeStyle = st.equipped?.eye_style || "normal", unX = rx + rw - 82, unW = 82, canReset = curEyeStyle !== "normal";
      ctx.fillStyle = canReset && isHover(unX, ry, unW, tabH) ? "#1e3a5f" : "#0f172a"; rr(ctx, unX, ry, unW, tabH, 9); ctx.fill();
      ctx.strokeStyle = canReset ? "#334155" : "#1e293b"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = canReset ? "#7dd3fc" : "#475569"; ctx.fillText("ตาปกติ", unX + unW / 2, ry + 21);
      if (canReset) addHitbox(unX, ry, unW, tabH, () => actions.equipItem("eye_style", "normal"));
      drawColorBar(ctx, rx, ry, rw, st, "eye", actions);
      const gridY = ry + 102, cols = 2, gap = 12, cardW = (rw - gap - 8) / cols, cardH = 88, viewH = (my + mh - 44) - gridY;
      maxScrollY = Math.max(0, Math.ceil(EYE_CATALOG.length / cols) * (cardH + gap) - viewH + 10); modalScrollY = clamp(modalScrollY, 0, maxScrollY); listClipRect = { x: rx, y: gridY, w: rw, h: viewH };
      ctx.save(); ctx.beginPath(); ctx.rect(rx, gridY, rw, viewH); ctx.clip();
      EYE_CATALOG.forEach((eye, idx) => {
        const ix = rx + (idx % cols) * (cardW + gap), iy = gridY + Math.floor(idx / cols) * (cardH + gap) - modalScrollY;
        if (iy + cardH < gridY || iy > gridY + viewH) return;
        const worn = curEyeStyle === eye.id, hy = Math.max(gridY, iy), hh = Math.min(gridY + viewH, iy + cardH) - hy, hov = hh > 0 && isHover(ix, hy, cardW, hh);
        ctx.fillStyle = worn ? "rgba(6,78,59,0.42)" : (hov ? "rgba(30,41,59,0.96)" : "#0f172a"); rr(ctx, ix, iy, cardW, cardH, 12); ctx.fill();
        ctx.strokeStyle = worn ? "#34d399" : "#334155"; ctx.lineWidth = worn ? 2 : 1.5; ctx.stroke();
        ctx.fillStyle = "#162033"; rr(ctx, ix + 10, iy + 12, 64, 64, 9); ctx.fill();
        if (window.GameRenderer && window.GameRenderer.drawEyeThumb) window.GameRenderer.drawEyeThumb(ctx, eye.id, st.equipped, ix + 14, iy + 16, 56);
        else window.ChibiSprite.drawItemThumb(ctx, "eyes", eye.id, st.equipped, ix + 14, iy + 16, 56);
        const tx = ix + 86;
        ctx.textAlign = "left"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText(eye.name, tx, iy + 28);
        ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(eye.desc, tx, iy + 45);
        const pt = worn ? "กำลังใช้" : "ฟรี • คลิกใช้", pw = Math.ceil(ctx.measureText(pt).width) + 16;
        ctx.fillStyle = worn ? "#065f46" : "#1e3a5f"; rr(ctx, tx, iy + 54, pw, 20, 6); ctx.fill();
        ctx.fillStyle = worn ? "#6ee7b7" : "#7dd3fc"; ctx.textAlign = "center"; ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillText(pt, tx + pw / 2, iy + 68);
        if (hh > 10) addHitbox(ix, hy, cardW, hh, () => actions.equipItem("eye_style", eye.id));
      });
      ctx.restore();
    } else if (tab === "skills") {
      const eqSkills = st.equippedSkills || ["basic", null, null], slotW = Math.floor((rw - 8) / 2), slotH = 50, slotY = ry + 44;
      eqSkills.slice(1).forEach((skId, n) => {
        const idx = n + 1;
        const sx = rx + n * (slotW + 8), sk = skId ? window.GameBattle.getSkillById(skId) : null, isFixed = idx === 0, sel = !isFixed && st.targetSkillSlot === idx;
        ctx.fillStyle = sel ? "rgba(30,58,95,0.9)" : "#0f172a"; rr(ctx, sx, slotY, slotW, slotH, 9); ctx.fill();
        ctx.strokeStyle = isFixed ? "#334155" : sel ? "#facc15" : "#334155"; ctx.lineWidth = sel ? 2 : 1.5; ctx.stroke();
        if (sk) drawSkillIcon(ctx, st, sk, sx + 8, slotY + 9, 32);
        ctx.textAlign = "left"; ctx.font = "bold 9px Segoe UI, sans-serif"; ctx.fillStyle = isFixed ? "#64748b" : sel ? "#facc15" : "#38bdf8";
        ctx.fillText(isFixed ? "ช่อง 1 (อาวุธ)" : `ช่อง ${idx + 1} (ปุ่ม ${idx + 1})`, sx + 46, slotY + 18);
        ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = sk ? "#f8fafc" : "#475569"; ctx.fillText(sk ? sk.name : "ว่าง", sx + 46, slotY + 36, slotW - 52);
        if (!isFixed) addHitbox(sx, slotY, slotW, slotH, () => actions.selectSkillSlot(idx));
      });
      const list = (st.skillDefs || []).filter((s) => s.id !== "basic"), cols = 2, gap = 10, cardW = (rw - gap - 8) / cols, cardH = 68, gridY = slotY + 58, viewH = (my + mh - 44) - gridY;
      maxScrollY = Math.max(0, Math.ceil(list.length / cols) * (cardH + gap) - viewH + 10); modalScrollY = clamp(modalScrollY, 0, maxScrollY); listClipRect = { x: rx, y: gridY, w: rw, h: viewH };
      ctx.save(); ctx.beginPath(); ctx.rect(rx, gridY, rw, viewH); ctx.clip();
      list.forEach((sk, idx) => {
        const ix = rx + (idx % cols) * (cardW + gap), iy = gridY + Math.floor(idx / cols) * (cardH + gap) - modalScrollY;
        if (iy + cardH < gridY || iy > gridY + viewH) return;
        const unlocked = sk.price <= 0 || (st.unlockedSkills || []).includes(sk.id), slotIdx = eqSkills.indexOf(sk.id), eqHere = slotIdx !== -1, conf = st.confirmBuyId === sk.id;
        const lc = lockedColors(sk), cl = curLabel(sk);
        const hy = Math.max(gridY, iy), hh = Math.min(gridY + viewH, iy + cardH) - hy, hov = hh > 0 && isHover(ix, hy, cardW, hh);
        ctx.fillStyle = conf ? "rgba(120,53,15,0.55)" : eqHere ? "rgba(6,78,59,0.42)" : (hov ? "rgba(30,41,59,0.96)" : "#0f172a"); rr(ctx, ix, iy, cardW, cardH, 10); ctx.fill();
        ctx.strokeStyle = conf ? "#fbbf24" : eqHere ? "#34d399" : "#334155"; ctx.lineWidth = eqHere || conf ? 2 : 1.5; ctx.stroke();
        ctx.fillStyle = "#162033"; rr(ctx, ix + 8, iy + 12, 44, 44, 8); ctx.fill(); drawSkillIcon(ctx, st, sk, ix + 14, iy + 18, 32);
        const tx = ix + 60; ctx.textAlign = "left"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = unlocked ? "#f8fafc" : "#cbd5e1"; ctx.fillText(sk.name, tx, iy + 24, cardW - 68);
        let pt = sk.id === "basic" ? "ติดตัว (ช่อง 1)" : eqHere ? `ใส่อยู่ ช่อง ${slotIdx + 1} • ถอด` : unlocked ? `${sk.desc} • ใส่ช่อง ${st.targetSkillSlot + 1}` : conf ? `กดซ้ำซื้อ ${sk.price} ${cl}` : `🔒 ${sk.price} ${cl} • ${sk.desc}`;
        let pbg = eqHere || sk.id === "basic" ? "#065f46" : unlocked ? "#1e3a5f" : conf ? "#92400e" : lc.bg, pc = eqHere || sk.id === "basic" ? "#6ee7b7" : unlocked ? "#7dd3fc" : conf ? "#fde68a" : lc.fg;
        ctx.font = "bold 10px Segoe UI, sans-serif"; const pw = Math.min(cardW - 68, Math.ceil(ctx.measureText(pt).width) + 14);
        ctx.fillStyle = pbg; rr(ctx, tx, iy + 34, pw, 22, 6); ctx.fill(); ctx.fillStyle = pc; ctx.textAlign = "center"; ctx.fillText(pt, tx + pw / 2, iy + 49, pw - 6);
        if (hh > 10) addHitbox(ix, hy, cardW, hh, () => actions.clickSkillCard(sk, unlocked, eqHere));
      });
      ctx.restore();
    } else if (tab === "weapon") {
      const unX = rx + rw - 82, unW = 82, wornId = st.equipped?.weapon || "";
      ctx.fillStyle = wornId && isHover(unX, ry, unW, tabH) ? "#471923" : "#0f172a"; rr(ctx, unX, ry, unW, tabH, 9); ctx.fill();
      ctx.strokeStyle = wornId ? "#7f1d1d" : "#1e293b"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = wornId ? "#fda4af" : "#475569"; ctx.fillText("ถอดออก", unX + unW / 2, ry + 21);
      if (wornId) addHitbox(unX, ry, unW, tabH, () => actions.equipItem("weapon", ""));
      const list = st.weaponCatalog || [], cols = 2, gap = 10, cardW = (rw - gap - 8) / cols, cardH = 82, gridY = ry + 46, viewH = (my + mh - 44) - gridY;
      maxScrollY = Math.max(0, Math.ceil(list.length / cols) * (cardH + gap) - viewH + 10); modalScrollY = clamp(modalScrollY, 0, maxScrollY); listClipRect = { x: rx, y: gridY, w: rw, h: viewH };
      ctx.save(); ctx.beginPath(); ctx.rect(rx, gridY, rw, viewH); ctx.clip();
      list.forEach((wp, idx) => {
        const ix = rx + (idx % cols) * (cardW + gap), iy = gridY + Math.floor(idx / cols) * (cardH + gap) - modalScrollY;
        if (iy + cardH < gridY || iy > gridY + viewH) return;
        const unlocked = wp.price <= 0 || (st.unlockedWeapons || []).includes(wp.id), worn = wornId === wp.id, conf = st.confirmBuyId === wp.id;
        const lc = lockedColors(wp), cl = curLabel(wp);
        const hy = Math.max(gridY, iy), hh = Math.min(gridY + viewH, iy + cardH) - hy, hov = hh > 0 && isHover(ix, hy, cardW, hh);
        ctx.fillStyle = conf ? "rgba(120,53,15,0.55)" : worn ? "rgba(6,78,59,0.42)" : (hov ? "rgba(30,41,59,0.96)" : "#0f172a"); rr(ctx, ix, iy, cardW, cardH, 11); ctx.fill();
        ctx.strokeStyle = conf ? "#fbbf24" : worn ? "#34d399" : "#334155"; ctx.lineWidth = worn || conf ? 2 : 1.5; ctx.stroke();
        ctx.fillStyle = "#162033"; rr(ctx, ix + 10, iy + 13, 56, 56, 9); ctx.fill();
        ctx.save(); if (!unlocked) ctx.globalAlpha = 0.65; drawWeaponIcon(ctx, st, wp, ix + 16, iy + 19, 44); ctx.restore();
        const tx = ix + 76; ctx.textAlign = "left"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = unlocked ? "#f8fafc" : "#cbd5e1"; ctx.fillText(wp.name, tx, iy + 25, cardW - 82);
        ctx.font = "bold 10px Segoe UI, sans-serif"; ctx.fillStyle = wp.type === "bow" ? "#6ee7b7" : (wp.type === "wand" ? "#d8b4fc" : "#fdba74"); ctx.fillText(formatWeaponBonus(wp), tx, iy + 42, cardW - 82);
        let pt = worn ? "กำลังถือ" : unlocked ? (wp.price <= 0 ? "ฟรี • คลิกถือ" : "ปลดแล้ว • คลิกถือ") : conf ? `กดซ้ำซื้อ ${wp.price} ${cl}` : `🔒 ${wp.price} ${cl}`;
        let pbg = worn ? "#065f46" : unlocked ? "#1e3a5f" : conf ? "#92400e" : lc.bg, pc = worn ? "#6ee7b7" : unlocked ? "#7dd3fc" : conf ? "#fde68a" : lc.fg;
        ctx.font = "bold 10px Segoe UI, sans-serif"; const pw = Math.min(cardW - 82, Math.ceil(ctx.measureText(pt).width) + 14);
        ctx.fillStyle = pbg; rr(ctx, tx, iy + 50, pw, 20, 6); ctx.fill(); ctx.fillStyle = pc; ctx.textAlign = "center"; ctx.fillText(pt, tx + pw / 2, iy + 64, pw - 6);
        if (hh > 10) addHitbox(ix, hy, cardW, hh, () => actions.clickWeaponCard(wp, unlocked, worn));
      });
      ctx.restore();
    } else {
      const unX = rx + rw - 82, unW = 82, wornId = st.equipped[tab];
      ctx.fillStyle = wornId && isHover(unX, ry, unW, tabH) ? "#471923" : "#0f172a"; rr(ctx, unX, ry, unW, tabH, 9); ctx.fill();
      ctx.strokeStyle = wornId ? "#7f1d1d" : "#1e293b"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 11px Segoe UI, sans-serif"; ctx.fillStyle = wornId ? "#fda4af" : "#475569"; ctx.fillText("ถอดออก", unX + unW / 2, ry + 21);
      if (wornId) addHitbox(unX, ry, unW, tabH, () => actions.equipItem(tab, ""));
      let gridY = ry + 46; if (tab === "hair") { drawColorBar(ctx, rx, ry, rw, st, "hair", actions); gridY = ry + 102; }
      const list = (st.itemCatalog || []).filter(it => it.slot === tab), cols = 2, gap = 12, cardW = (rw - gap - 8) / cols, cardH = 88, viewH = (my + mh - 44) - gridY;
      maxScrollY = Math.max(0, Math.ceil(list.length / cols) * (cardH + gap) - viewH + 10); modalScrollY = clamp(modalScrollY, 0, maxScrollY); listClipRect = { x: rx, y: gridY, w: rw, h: viewH };
      ctx.save(); ctx.beginPath(); ctx.rect(rx, gridY, rw, viewH); ctx.clip();
      list.forEach((it, idx) => {
        const ix = rx + (idx % cols) * (cardW + gap), iy = gridY + Math.floor(idx / cols) * (cardH + gap) - modalScrollY;
        if (iy + cardH < gridY || iy > gridY + viewH) return;
        const unlocked = it.price <= 0 || (st.unlockedItems || []).includes(it.id), worn = st.equipped[it.slot] === it.id, conf = st.confirmBuyId === it.id;
        const lc = lockedColors(it), cl = curLabel(it);
        const hy = Math.max(gridY, iy), hh = Math.min(gridY + viewH, iy + cardH) - hy, hov = hh > 0 && isHover(ix, hy, cardW, hh);
        ctx.fillStyle = conf ? "rgba(120,53,15,0.55)" : worn ? "rgba(6,78,59,0.42)" : (hov ? "rgba(30,41,59,0.96)" : "#0f172a"); rr(ctx, ix, iy, cardW, cardH, 12); ctx.fill();
        ctx.strokeStyle = conf ? "#fbbf24" : worn ? "#34d399" : "#334155"; ctx.lineWidth = worn || conf ? 2 : 1.5; ctx.stroke();
        ctx.fillStyle = "#162033"; rr(ctx, ix + 10, iy + 12, 64, 64, 9); ctx.fill();
        ctx.save(); if (!unlocked) ctx.globalAlpha = 0.65; window.ChibiSprite.drawItemThumb(ctx, it.slot, it.id, st.equipped, ix + 14, iy + 16, 56); ctx.restore();
        const tx = ix + 86; ctx.textAlign = "left"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = unlocked ? "#f8fafc" : "#cbd5e1"; ctx.fillText(it.name, tx, iy + 31);
        let pt = worn ? "กำลังใส่" : unlocked ? (it.price <= 0 ? "ฟรี • คลิกใส่" : "ปลดแล้ว • คลิกใส่") : conf ? `กดซ้ำซื้อ ${it.price} ${cl}` : `🔒 ${it.price} ${cl}`;
        let pbg = worn ? "#065f46" : unlocked ? "#1e3a5f" : conf ? "#92400e" : lc.bg, pc = worn ? "#6ee7b7" : unlocked ? "#7dd3fc" : conf ? "#fde68a" : lc.fg;
        ctx.font = "bold 11px Segoe UI, sans-serif"; const pw = Math.min(cardW - 94, Math.ceil(ctx.measureText(pt).width) + 16);
        ctx.fillStyle = pbg; rr(ctx, tx, iy + 46, pw, 22, 6); ctx.fill(); ctx.fillStyle = pc; ctx.textAlign = "center"; ctx.fillText(pt, tx + pw / 2, iy + 61);
        if (hh > 10) addHitbox(ix, hy, cardW, hh, () => actions.clickWardrobeItem(it, unlocked, worn));
      });
      ctx.restore();
    }

    if (maxScrollY > 0 && listClipRect.h > 0) {
      const th = Math.max(24, (listClipRect.h / (listClipRect.h + maxScrollY)) * listClipRect.h), ty = listClipRect.y + (modalScrollY / maxScrollY) * (listClipRect.h - th);
      ctx.fillStyle = "rgba(255,255,255,0.08)"; rr(ctx, listClipRect.x + listClipRect.w - 5, listClipRect.y, 5, listClipRect.h, 2.5); ctx.fill();
      ctx.fillStyle = isDraggingList ? "rgba(56,189,248,0.9)" : "rgba(56,189,248,0.5)"; rr(ctx, listClipRect.x + listClipRect.w - 5, ty, 5, th, 2.5); ctx.fill();
    }
    if (st.modalNotice?.text) {
      const ny = my + mh - 36;
      ctx.fillStyle = st.modalNotice.isErr ? "rgba(127,29,29,0.55)" : "rgba(6,78,59,0.55)"; rr(ctx, rx, ny, rw, 26, 8); ctx.fill();
      ctx.strokeStyle = st.modalNotice.isErr ? "#f87171" : "#34d399"; ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = "center"; ctx.font = "bold 12px Segoe UI, sans-serif"; ctx.fillStyle = st.modalNotice.isErr ? "#fecaca" : "#a7f3d0"; ctx.fillText(st.modalNotice.text, rx + rw / 2, ny + 17);
    } else {
      ctx.textAlign = "left"; ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = "#64748b";
      ctx.fillText(tab === "weapon" ? "เลือกดาบ (ฟันคอมโบ) / คทา (ยิงเวท) / ธนู (ยิง 3 ดอก)" : "คลิกเพื่อสวมใส่ • ปลดล็อกคลิก 2 ครั้ง • สีทอง=Gold สีฟ้า=Cash", rx, my + mh - 18);
    }
    ctx.restore();
  }

  function drawSettingsModal(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    ctx.fillStyle = "rgba(3,7,18,0.62)"; ctx.fillRect(0, 0, cw, ch); addHitbox(0, 0, cw, ch, () => actions.closeModals(), "default");
    const mw = 440, mh = 460, mx = Math.round((cw - mw) / 2), my = Math.round((ch - mh) / 2); addHitbox(mx, my, mw, mh, () => {}, "default");
    ctx.save();
    ctx.fillStyle = "rgba(12,18,32,0.98)"; rr(ctx, mx, my, mw, mh, 18); ctx.fill(); ctx.strokeStyle = "rgba(56,189,248,0.55)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "rgba(56,189,248,0.14)"; rr(ctx, mx + 22, my + 16, 34, 34, 10); ctx.fill(); drawGearIcon(ctx, mx + 39, my + 33, 9, "#38bdf8");
    ctx.textAlign = "left"; ctx.font = "bold 18px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText("Setting", mx + 66, my + 31);
    ctx.font = "11px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText("ตั้งค่าเสียงและบัญชีผู้ใช้", mx + 66, my + 47);
    const cx = mx + mw - 50, cy = my + 18, cs = 30;
    ctx.fillStyle = isHover(cx, cy, cs, cs) ? "#471923" : "rgba(30,41,59,0.9)"; rr(ctx, cx, cy, cs, cs, 9); ctx.fill(); drawCloseIcon(ctx, cx + cs / 2, cy + cs / 2, 10, "#e2e8f0");
    addHitbox(cx, cy, cs, cs, () => actions.closeModals());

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

    const accX = mx + 22, accY = my + 386, accW = mw - 44, accH = 52;
    ctx.fillStyle = "rgba(15,23,42,0.90)"; rr(ctx, accX, accY, accW, accH, 12); ctx.fill();
    ctx.textAlign = "left"; ctx.font = "bold 13px Segoe UI, sans-serif"; ctx.fillStyle = "#f8fafc"; ctx.fillText(st.session.handle, accX + 20, accY + 23);
    ctx.font = "10px Segoe UI, sans-serif"; ctx.fillStyle = "#94a3b8"; ctx.fillText(`LV.${st.session.level}  •  ${st.mapData?.name || ""}`, accX + 20, accY + 39);
    const loX = accX + accW - 135, loY = accY + 9;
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

  const worldImg = new Image(); // รูปแผนที่โลกที่ทำไว้ล่วงหน้า (ช่องละ 200px)
  worldImg.src = "img/worldmap.png";

  function drawWorldMap(ctx, canvas, st, actions) {
    const cw = canvas.logicalWidth || canvas.width, ch = canvas.logicalHeight || canvas.height;
    const cell = Math.min((cw - 24) / 5, (ch - 64) / 5);
    const pw = cell * 5 + 16, ph = cell * 5 + 48, px = (cw - pw) / 2, py = (ch - ph) / 2;
    const close = () => actions.toggleModal("worldmap");
    addHitbox(0, 0, cw, ch, close);
    addHitbox(px, py, pw, ph, () => {});
    ctx.save();
    ctx.fillStyle = "rgba(2,6,23,0.6)"; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = "rgba(15,23,42,0.97)"; rr(ctx, px, py, pw, ph, 14); ctx.fill();
    ctx.textAlign = "center"; ctx.fillStyle = "#f8fafc"; ctx.font = "bold 15px Segoe UI, sans-serif";
    ctx.fillText("แผนที่โลก  [M / Esc ปิด]", cw / 2, py + 24);
    const pos = (id) => ({ x: px + 8 + WORLD[id][1] * cell + cell / 2, y: py + 36 + WORLD[id][2] * cell + cell / 2 });
    if (worldImg.complete && worldImg.naturalWidth) ctx.drawImage(worldImg, px + 8, py + 36, cell * 5, cell * 5);
    else ctx.fillText("กำลังโหลด…", cw / 2, py + ph / 2);
    if (WORLD[st.mapData?.id]) {
      const p = pos(st.mapData.id), s = cell * 0.9, x = p.x - s / 2, y = p.y - s / 2;
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3; rr(ctx, x, y, s, s, 9); ctx.stroke();
      const me = st.players && [...st.players.values()].find((q) => q.handle.toLowerCase() === st.myKey);
      if (me) {
        ctx.fillStyle = "#4ade80"; ctx.beginPath();
        ctx.arc(x + ((me.x + st.drawSize / 2) / st.mapData.width) * s, y + ((me.y + st.drawSize / 2) / st.mapData.height) * s, 5, 0, Math.PI * 2);
        ctx.fill(); ctx.strokeStyle = "#0a0f1c"; ctx.lineWidth = 2; ctx.stroke();
      }
    }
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