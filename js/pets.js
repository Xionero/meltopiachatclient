// สัตว์เลี้ยง: พิกเซลอาร์ต 12x12 + ตัวตามผู้เล่น + หน้าต่างจัดการ
(function () {
  // ทุกตัวหันขวาเป็นค่าเริ่มต้น: b=สีตัว l=สีอ่อน a=สีเน้น e=ตา w=ประกายตา (ขอบและเงาสร้างอัตโนมัติ)
  const SHAPES = {
    slime: ["","","","","      aa","     bbbb","   bbbbbbbb","  bllbbbbbbb","  blbbbbbbbbb"," bbbbbbwebbweb"," bbbbbbeebbeeb"," bbbbbaabbbbaa"," bbbbbbblllbbb","  bbbbbbbbbbbb"],
    cat: ["","       b    b","       bb  bb","       babbab"," bb    bbbbbbb"," b    bbbbbbbbb"," b    bbwebbweb"," b    bbeebbeeb"," bb   baallallb","  b    bbllllb","  bbbbbbbaaaa","   bbbbbblllb","   bbbbbbbllb","   bb bb bb bb"],
    bird: ["","        a","       aa","      bbbbb","     bbbbbbb","     bbbbweb","     bbbbeebaaa"," a   bbbbbblaa"," aa bbbbbblll"," aabbaaabllll","  bbbaaaallll","    bbbbbllll","      a   a","     aa  aa"],
    bunny: ["      bb  bb","      bab bab","      bab bab","      bab bab","      bbbbbbb","     bbbbbbbbb","     bbwebbweb","     bbeebbeeb","     baallallb","  bbbbbblllbb"," llbbbbblllb"," llbbbbbbllb","   bbbbbbbbb","   bbb   bbb"],
    fox: ["       b     b","       bb   bb","       babbbab","       bbbbbbbb"," ll   bbbbbbbbb"," lll  bbwebbweb"," blll bbeebbeeb"," bbbb llllbllla"," bbbbb llllll","  bbbbbbbllb","   bbbbbblllb","     bbbbbllb","     bbbbbbbb","     aa aa aa"],
    dragon: ["       a   a","       aa  aa","        bbbbb","       bbbbbbb"," aa    bbbwebbb"," aaa   bbbeebbbb"," aaaa  bbbbbbbbb","  aaaa bbbllll","   aaabbblll"," a    bbbblll"," bb  bbbbbll","  bbbbbbbbll","    bbbbbbbbb","     aa   aa"],
  };
  // [ตัว, สีตัว, สีอ่อน, สีเน้น]
  const LOOK = {
    slime_green: ["slime", "#6fd05a", "#c9f7a8", "#f28ca0"], slime_blue: ["slime", "#48a9f0", "#c4ecff", "#f7a1c4"],
    cat_orange: ["cat", "#f29a3a", "#ffe3b8", "#ff8fa3"], cat_black: ["cat", "#4a4460", "#8a80a8", "#b76bff"],
    bird_blue: ["bird", "#4fb4e8", "#e6f7ff", "#ffb02e"], bird_fire: ["bird", "#e8452f", "#ffd45e", "#ff9d1e"],
    bunny_white: ["bunny", "#f4f1ec", "#ffffff", "#ff9fb2"], bunny_moon: ["bunny", "#b9a8f5", "#f1ecff", "#ffe066"],
    fox_red: ["fox", "#e26a2c", "#fff1dc", "#5a2a1a"], fox_spirit: ["fox", "#e9f4ff", "#7ff3ff", "#ff5fd2"],
    dragon_green: ["dragon", "#33b37a", "#d8f5a2", "#1f7a63"], dragon_gold: ["dragon", "#f5c02c", "#fff3b0", "#e2452f"],
  };
  const RARITY = { common: ["ธรรมดา", "#b9c0cc"], rare: ["แรร์", "#4aa8ff"], epic: ["เอปิก", "#c06bff"], legendary: ["ตำนาน", "#ffb52e"] };
  const cache = {}, pos = new Map();

  const shade = (hex, f) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, "0")).join("");

  function sprite(id) {
    if (!LOOK[id]) return null;
    if (cache[id]) return cache[id];
    const [shape, b, l, a] = LOOK[id];
    const col = { b, l, a, e: "#1a1020", w: "#ffffff" };
    const rows = SHAPES[shape];
    const at = (x, y) => (rows[y - 1] || "")[x - 1] || " ";
    const c = document.createElement("canvas");
    c.width = c.height = 18;
    const g = c.getContext("2d");
    for (let y = 0; y < 18; y++)
      for (let x = 0; x < 18; x++) {
        const ch = at(x, y);
        let color = col[ch];
        if (ch === "b" && (at(x, y + 1) === " " || at(x - 1, y) === " ")) color = shade(b, 0.74);
        if (!color && [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some((n) => n !== " ")) color = shade(b, 0.28);
        if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
      }
    return (cache[id] = c);
  }

  // เดินตามแบบมีรัศมี: ห่างเกิน START จึงเดินเข้าหา ถึงระยะ STOP แล้วหยุดตรงนั้น (ไม่ล็อกตำแหน่ง)
  const START = 80, STOP = 48;
  function update(key, ownerX, footY) {
    const now = performance.now();
    let p = pos.get(key);
    if (!p || Math.hypot(ownerX - p.x, footY - p.y) > 320) pos.set(key, (p = { x: ownerX - 40, y: footY, face: 1, moving: false, t: now }));
    const dt = Math.min(0.05, (now - p.t) / 1000);
    p.t = now;
    const dx = ownerX - p.x, dy = footY - p.y, d = Math.hypot(dx, dy);
    if (d > START) p.moving = true;
    if (d <= STOP) p.moving = false;
    if (p.moving) {
      const step = Math.min(d - STOP, Math.max(170, (d - STOP) * 6) * dt);
      const nx = p.x + (dx / d) * step, ny = p.y + (dy / d) * step;
      const free = (x, y) => typeof isBlocked !== "function" || !isBlocked(x, y);
      if (free(nx, ny)) { p.x = nx; p.y = ny; }
      else { // อ้อมสิ่งกีดขวางโดยเลื่อนตามขอบ
        const side = [[-dy, dx], [dy, -dx]].map(([ax, ay]) => [p.x + (ax / d) * step, p.y + (ay / d) * step]);
        const go = [[nx, p.y], [p.x, ny], ...side].find(([x, y]) => Math.hypot(x - p.x, y - p.y) > step / 3 && free(x, y));
        if (go) [p.x, p.y] = go;
      }
      if (d - step <= STOP + 0.5) p.moving = false;
      if (Math.abs(dx) > 8) p.face = Math.sign(dx); // หันตามทางที่กำลังเดิน
    }
    return p;
  }

  function draw(ctx, p, id) {
    const img = sprite(id);
    if (!img) return;
    const bob = p.moving ? Math.round(Math.abs(Math.sin(performance.now() / 110)) * -4) : Math.round(Math.sin(performance.now() / 400));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(p.x), Math.round(p.y));
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(0, -2, 13 - bob, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.scale(p.face, 1);
    ctx.drawImage(img, -22, -44 + bob, 45, 45);
    ctx.restore();
  }

  const css = document.createElement("style");
  css.textContent = `
  #petBtn{position:fixed;left:10px;top:44%;transform-origin:left top;transform:scale(var(--k,1));z-index:50;box-sizing:border-box;width:78px;height:78px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;overflow:hidden;border-radius:14px;border:3px solid #ffd978;background:radial-gradient(circle at 35% 28%,#8d6ad8,#32225c 72%);box-shadow:0 4px 0 #1a1030,0 6px 14px #0007;cursor:pointer;padding:0;display:none}
  #petBtn img{width:50px;height:50px;flex:none;image-rendering:pixelated;pointer-events:none}
  #petBtn span{display:block;width:100%;box-sizing:border-box;line-height:14px;background:#ffd978;color:#3a2350;font:bold 12px/14px sans-serif;letter-spacing:1px;text-align:center;border-radius:7px}
  #petBtn:active{transform:scale(var(--k,1)) translateY(3px);box-shadow:0 1px 0 #1a1030}
  #petPanel{position:fixed;inset:4% 6px;max-width:900px;margin:auto;z-index:1200;display:none;flex-direction:column;background:#241a42;color:#fff;border:3px solid #ffd978;border-radius:18px;box-shadow:0 0 0 3px #3a2350,0 16px 40px #000a;font:14px sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}
  #petPanel header{display:flex;gap:12px;align-items:center;padding:12px;background:linear-gradient(#4b3585,#33245f)}
  #petPanel img{image-rendering:pixelated;pointer-events:none}
  .petBody{flex:1;min-height:0;display:flex}
  .petList{flex:1;min-width:0;overflow-y:auto;scrollbar-width:none;touch-action:none;cursor:grab;padding:8px;display:grid;gap:8px}
  .petList::-webkit-scrollbar{display:none}
  .petCard{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;padding:8px 3px;border:2px solid var(--c);border-radius:14px;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--c) 38%,#241a42),#1b1333 72%);cursor:pointer}
  .petCard.sel{box-shadow:0 0 0 3px #fff,0 0 14px var(--c)}
  .petCard img{flex:1;min-height:0;width:100%;object-fit:contain}
  .petCard .pb{flex:none;width:92%;padding:clamp(6px,1.2vh,11px) 0;font-size:clamp(11px,2.8vw,15px)}
  .petCard.lock img,.petInfo.lock img{filter:brightness(0) opacity(.45)}
  .petInfo{width:clamp(136px,36%,240px);flex:none;overflow-y:auto;scrollbar-width:none;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 9px;border-left:2px solid var(--c);background:#1b1333;text-align:center}
  .petInfo img{width:min(100%,220px,30vh);aspect-ratio:1;flex:none}
  .petStat{width:100%;box-sizing:border-box;text-align:left;background:#2c2152;border-radius:12px;flex:1;max-height:120px;display:flex;flex-direction:column;justify-content:center;padding:6px 10px;font-size:clamp(11px,1.6vh,15px);color:#c9bfe6;line-height:1.4}
  .petStat b{display:block;font-size:clamp(14px,2.4vh,22px);color:#fff}
  .pb{border:0;border-radius:10px;padding:7px 14px;font:bold 13px sans-serif;cursor:pointer;color:#3a2350;background:#ffd978;box-shadow:0 3px 0 #a9782c}
  .pb.eq{background:#2fae66;color:#fff;box-shadow:0 3px 0 #17663a}
  .pb.un{background:#d94358;color:#fff;box-shadow:0 3px 0 #86202f}
  .pb:disabled{background:#4a4166;color:#a99fc4;box-shadow:none;cursor:default}`;
  document.head.append(css);

  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
  const openBtn = el("button"), icon = el("img"), panel = el("div");
  openBtn.id = "petBtn";
  openBtn.setAttribute("aria-label", "เปิดสัตว์เลี้ยง");
  openBtn.append(icon, el("span", "", "PET"));
  panel.id = "petPanel";
  document.body.append(openBtn, panel);
  for (const n of [openBtn, panel])
    ["keydown", "keyup", "pointerdown", "pointerup", "mousedown", "mouseup", "click", "wheel", "touchstart", "touchmove", "touchend"].forEach((t) => n.addEventListener(t, (e) => e.stopPropagation()));

  // ลากเลื่อนรายการ ใช้ได้ทั้งเมาส์และนิ้ว และไม่นับการลากเป็นการกดปุ่ม
  function dragScroll(box) {
    let y = null, top = 0, moved = false;
    box.addEventListener("pointerdown", (e) => { y = e.clientY; top = box.scrollTop; moved = false; });
    box.addEventListener("pointermove", (e) => {
      if (y === null) return;
      if (!moved && Math.abs(e.clientY - y) > 6) { moved = true; box.setPointerCapture(e.pointerId); }
      if (moved) box.scrollTop = top - (e.clientY - y);
    });
    ["pointerup", "pointercancel"].forEach((t) => box.addEventListener(t, () => (y = null)));
    box.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } moved = false; }, true);
  }

  // วางปุ่มอ้างอิงกรอบเกม (canvas) ไม่ใช่ขอบจอ และย่อตามขนาดกรอบ
  function place() {
    const cv = document.getElementById("gameCanvas"), r = cv.getBoundingClientRect();
    if (!r.width) return;
    const unit = r.width / (cv.logicalWidth || cv.width); // px ต่อ 1 หน่วยเกม
    const inset = window.IS_MOBILE_UI ? window.HUD_INSET : 0;
    openBtn.style.left = r.left + (inset + 16) * unit + "px";
    openBtn.style.top = r.top + r.height * 0.44 + "px";
    openBtn.style.setProperty("--k", Math.min(1, Math.max(0.6, r.height / 640)));
  }
  window.addEventListener("resize", () => requestAnimationFrame(place)); // รอ canvas ปรับขนาดก่อน

  setInterval(() => {
    const on = typeof session !== "undefined" && session && !document.getElementById("gameScreen").classList.contains("hidden");
    const inRun = !!window.GameDungeon?.inside;
    openBtn.style.display = on && !inRun ? "flex" : "none";
    if (inRun) panel.style.display = "none";
    if (!on) { panel.style.display = "none"; return; }
    place();
    const id = LOOK[equipped.pet] ? equipped.pet : "slime_green";
    if (icon.dataset.id !== id) icon.src = sprite((icon.dataset.id = id)).toDataURL();
  }, 500);

  function fit() {
    const list = panel.querySelector(".petList");
    if (!list || !list.clientWidth) return;
    const n = list.children.length, W = list.clientWidth - 16, H = list.clientHeight - 16;
    const size = (c) => Math.min(W / c - 8, H / Math.ceil(n / c) - 50);
    const cols = [3, 4, 6].reduce((best, c) => (size(c) > size(best) ? c : best));
    list.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
    list.style.gridTemplateRows = `repeat(${Math.ceil(n / cols)},minmax(110px,1fr))`;
  }
  window.addEventListener("resize", fit);

  let busy = false, scroll = 0, error = "", sel = null;
  let last = null;
  async function call(action, id) {
    if (busy) return;
    busy = true;
    try {
      const res = await fetch(`${SERVER_URL}/api/pet`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, action, id }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      error = "";
      playerGold = d.gold;
      effectiveStats = d.effective_stats;
      equipped = { ...equipped, pet: d.equipped.pet };
      const me = players.get(myKey);
      if (me) me.equipped = { ...equipped };
      render((last = d));
    } catch (e) {
      error = e instanceof TypeError ? "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" : e.message;
      if (last && panel.style.display !== "none") render({ ...last, got: null });
      else showModalNotice(error, true);
    } finally {
      busy = false;
    }
  }

  function render(d) {
    scroll = panel.querySelector(".petList")?.scrollTop ?? scroll;
    panel.style.display = "flex";
    const head = el("header"), info = el("div"), close = el("button", "pb", "✕"), roll = el("button", "pb", `สุ่มไข่ ${d.cost} Gold`);
    info.style.flex = "1";
    info.append(el("div", "", `สะสมแล้ว ${d.owned.length}/${d.pets.length}`), el("div", "", `Gold ${d.gold.toLocaleString()}`));
    close.onclick = () => (panel.style.display = "none");
    close.setAttribute("aria-label", "ปิด");
    roll.onclick = () => call("roll");
    roll.disabled = d.gold < d.cost;
    head.append(info, roll, close);
    const note = el("div", "", error || (d.got ? `ได้ ${d.got.name}` + (d.refund ? ` (ซ้ำ คืน ${d.refund} Gold)` : " ตัวใหม่!") : "โอกาส: ธรรมดา 60%, แรร์ 28%, เอปิก 10%, ตำนาน 2%"));
    note.style.cssText = `padding:6px 12px;font-size:12px;text-align:center;background:#1b1333;color:${error ? "#ff9b9b" : d.got ? RARITY[d.got.rarity][1] : "#c9bfe6"}`;
    const list = el("div", "petList"), body = el("div", "petBody");
    if (!d.pets.some((p) => p.id === sel)) sel = d.equipped.pet || d.pets[0].id;
    const action = (p) => {
      const has = d.owned.includes(p.id), used = d.equipped.pet === p.id;
      const b = el("button", `pb${!has ? "" : used ? " un" : " eq"}`, !has ? "ยังไม่มี" : used ? "Unequip" : "Equip");
      b.disabled = !has;
      b.onclick = (e) => { e.stopPropagation(); sel = p.id; call("equip", used ? "" : p.id); };
      return b;
    };
    d.pets.forEach((p) => {
      const card = el("div", `petCard${sel === p.id ? " sel" : ""}${d.owned.includes(p.id) ? "" : " lock"}`), img = el("img");
      card.style.setProperty("--c", RARITY[p.rarity][1]);
      card.tabIndex = 0;
      card.setAttribute("aria-label", p.name);
      img.src = sprite(p.id).toDataURL();
      img.alt = p.name;
      card.onclick = () => { sel = p.id; render(d); };
      card.onkeydown = (e) => { if (e.key === "Enter") card.onclick(); };
      card.append(img, action(p));
      list.append(card);
    });
    const p = d.pets.find((q) => q.id === sel), has = d.owned.includes(p.id), [label, color] = RARITY[p.rarity];
    const side = el("div", `petInfo${has ? "" : " lock"}`), big = el("img"), title = el("b", "", p.name), tier = el("div", "", `ระดับ${label}`);
    side.style.setProperty("--c", color);
    big.src = sprite(p.id).toDataURL();
    title.style.fontSize = "clamp(16px,3vh,26px)";
    tier.style.color = color;
    side.append(big, title, tier);
    [[`พลังโจมตี +${p.atk}%`, "เพิ่มพลังโจมตีและพลังเวทของตัวละคร"], [`ตีปกติ +${p.basic}%`, "การโจมตีปกติแรงขึ้น ทั้งดาบ ธนู และเวท"], [`สกิล +${p.skill}%`, "ดาเมจสกิลและพลังฮีลแรงขึ้น"]].forEach(([value, text]) => {
      const row = el("div", "petStat", text);
      row.prepend(el("b", "", value));
      side.append(row);
    });
    if (!has) side.append(el("div", "petStat", "ยังไม่มีตัวนี้ ลุ้นได้จากการสุ่มไข่"));
    body.append(list, side);
    panel.replaceChildren(head, note, body);
    fit();
    dragScroll(list);
    list.scrollTop = scroll;
  }
  openBtn.onclick = () => { error = ""; call("list"); };
  window.Pets = { update, draw };
})();
