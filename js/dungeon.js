// หน้าต่างของระบบดันเจียน: ประตู นับถอยหลัง ปุ่มออก การ์ด 3 ใบ (กติกาตัดสินที่เซิร์ฟเวอร์)
window.GameDungeon = (function () {
  let send = () => {}, box = null, bar = null, timer = null, hpMult = 1, bossHP = 0, shop = null, nextBar = null, info = null, party = null, dismissed = false, inside = false;
  function el(tag, css, text) {
    const e = document.createElement(tag);
    e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }
  const style = document.createElement("style");
  style.textContent = `
  .gb{min-width:110px;padding:11px 18px;border:2px solid #ffe7a3;border-radius:14px;background:linear-gradient(#7a5cc7,#47307f);box-shadow:0 4px 0 #231548,inset 0 2px 0 #fff4;color:#fff;text-shadow:0 1px 0 #0008;font:bold 15px sans-serif;cursor:pointer}
  .gb.go{background:linear-gradient(#4cc98a,#23855a);box-shadow:0 4px 0 #0f4a30,inset 0 2px 0 #fff4}
  .gb.out{background:linear-gradient(#e4667a,#a72f48);box-shadow:0 4px 0 #5c1526,inset 0 2px 0 #fff4}
  .gb:hover{filter:brightness(1.12)}
  .gb:active{transform:translateY(3px);box-shadow:0 1px 0 #231548}`;
  document.head.append(style);
  function btn(label, css = "") {
    const kind = /ออก/.test(label) ? " out" : /เข้าร่วม|เริ่ม|เร่ง|คน$|เล่นต่อ/.test(label) ? " go" : "";
    const b = el("button", css, label);
    b.className = "gb" + kind;
    return b;
  }

  function close() {
    clearInterval(timer);
    box?.remove();
    box = null;
  }

  // กล่องกลางจอ: หัวข้อ + แถวปุ่ม
  function panel(title, buttons) {
    close();
    box = el("div", "position:fixed;left:50%;top:30%;transform:translate(-50%,-50%);z-index:1000;padding:18px;border:3px solid #ffd978;border-radius:18px;box-shadow:0 12px 32px #0009;background:#241a42;color:#fff;text-align:center;font:bold 18px sans-serif;max-width:92vw");
    const head = el("div", "margin-bottom:14px;white-space:pre-line", title);
    const row = el("div", "display:flex;gap:10px;justify-content:center;flex-wrap:wrap");
    for (const [label, fn] of buttons) {
      const b = btn(label);
      b.onclick = fn;
      row.appendChild(b);
    }
    box.append(head, row);
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation()));
    document.getElementById("gameScreen").appendChild(box);
    return { head, row };
  }

  // ---------- หน้าต่างตั้งทีมหน้าประตู ----------
  const sq = document.createElement("style");
  sq.textContent = `
  .sq{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1000;width:min(660px,96vw);max-height:92vh;overflow:auto;box-sizing:border-box;background:#232837;border:4px solid #11131c;box-shadow:inset 0 0 0 2px #454d66,0 14px 36px #000a;color:#fff;font:bold 15px sans-serif;text-shadow:0 2px 0 #0008}
  .sq *{box-sizing:border-box}
  .sq-head{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#333a50;border-bottom:3px solid #161925;font-size:20px}
  .sq-body{display:flex;flex-wrap:wrap;gap:16px;padding:16px}
  .sq-col{flex:1 1 250px;display:flex;flex-direction:column;gap:10px;min-width:0}
  .sq-map{width:100%;image-rendering:pixelated;border:3px solid #11131c}
  .sq-note{font:13px/1.45 sans-serif;color:#b9c0d4;text-align:center}
  .sq-row{display:flex;gap:8px}
  .sq-btn{flex:1;min-height:46px;padding:8px 12px;border:3px solid #11131c;background:#4a5270;box-shadow:inset 0 -5px 0 #0004,inset 0 2px 0 #fff3;color:#fff;font:bold 16px sans-serif;text-shadow:0 2px 0 #0008;cursor:pointer}
  .sq-btn:hover{filter:brightness(1.12)}
  .sq-btn:focus-visible{outline:3px solid #fff}
  .sq-btn.on{background:#f5c211}
  .sq-btn.ok{background:#2eb83d;flex:2}
  .sq-btn.x{flex:none;min-height:36px;width:40px;padding:0;background:#d42b20}
  .sq-slot{display:flex;align-items:center;min-height:44px;padding:6px 12px;background:#1a1e2b;border:3px solid #11131c;overflow-wrap:anywhere}
  .sq-slot.empty{color:#6d7590;border-style:dashed;border-color:#454d66}`;
  document.head.append(sq);

  let pickSize = 4, pad = { n: 0, size: 4 };

  function sqBtn(label, kind, fn) {
    const b = el("button", "", label);
    b.className = "sq-btn " + kind;
    b.onclick = fn;
    return b;
  }

  function div(cls, ...children) {
    const d = el("div", "");
    d.className = cls;
    d.append(...children);
    return d;
  }

  // ภาพตัวอย่างดัน (ผังจริงสุ่มใหม่ทุกชั้น)
  function preview() {
    const cv = el("canvas", "");
    cv.width = 160;
    cv.height = 112;
    cv.className = "sq-map";
    const g = cv.getContext("2d");
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    fill("#15131f", 0, 0, 160, 112);
    const rooms = [[12, 70], [50, 70], [50, 34], [88, 34], [88, 70]];
    for (const [x, y] of [[30, 77], [92, 52]]) fill("#6b6880", x, y, x === 30 ? 24 : 14, x === 30 ? 12 : 22);
    fill("#6b6880", 58, 56, 12, 16);
    fill("#6b6880", 72, 41, 20, 12);
    for (const [x, y] of rooms) {
      fill("#8b87a3", x, y, 26, 26);
      fill("#6b6880", x + 3, y + 3, 20, 20);
    }
    fill("#8b87a3", 116, 10, 34, 34);
    fill("#7f2d3f", 119, 13, 28, 28);
    fill("#6b6880", 112, 34, 6, 12);
    fill("#4ade80", 22, 80, 6, 6); // จุดเริ่ม
    fill("#fbbf24", 126, 23, 14, 10); // บอส
    for (const x of [126, 131, 137]) fill("#fbbf24", x, 19, 3, 4);
    return cv;
  }

  function squad(title, left, right, onClose) {
    close();
    const x = sqBtn("✕", "x", onClose);
    x.setAttribute("aria-label", "ปิด");
    box = div("sq", div("sq-head", el("span", "", title), x), div("sq-body", div("sq-col", ...left), div("sq-col", ...right)));
    [["pointerdown"], ["mousedown"], ["touchstart"]].forEach(([t]) => box.addEventListener(t, (e) => e.stopPropagation()));
    document.getElementById("gameScreen").appendChild(box);
  }

  const about = () => {
    const note = div("sq-note");
    note.textContent = "ฆ่าบอสเพื่อผ่านชั้น เก็บเหรียญซื้อพลังชั่วคราว ยิ่งลงลึกมอนยิ่งแกร่ง (ชั้น 1 ได้ 200 Gold, 300 EXP)";
    return [preview(), note];
  };

  function gate(msg) {
    if (msg.pad_size) pad = { n: msg.pad_n, size: msg.pad_size };
    if (!msg.near) {
      dismissed = false;
      return close();
    }
    if (!msg.in) {
      if (dismissed) return;
      const cancel = () => { dismissed = true; close(); };
      const right = [];
      if (msg.size && msg.members.length < msg.size) {
        right.push(
          el("div", "", `กลุ่มของ ${msg.members[0]} (${msg.members.length}/${msg.size})`),
          div("sq-row", sqBtn("เข้าร่วมกลุ่มนี้", "ok", () => send({ type: "dungeon_join" }))),
        );
      }
      const hint = div("sq-note");
      const sizes = [1, 2, 3, 4].map((n) => sqBtn(String(n), "", () => select(n)));
      function select(n) {
        pickSize = n;
        sizes.forEach((b, i) => b.classList.toggle("on", i + 1 === n));
        hint.textContent = n === 1 ? "ลุยเดี่ยว เริ่มนับถอยหลังทันที" : `ครบ ${n} คนแล้วเข้าดันเอง หรือหัวหน้ากดเริ่มก่อนได้`;
      }
      select(pickSize);
      right.push(
        el("div", "", "จำนวนคน"),
        div("sq-row", ...sizes),
        hint,
        div("sq-row", sqBtn("ยกเลิก", "", cancel), sqBtn("✓ สร้างกลุ่ม", "ok", () => send({ type: "dungeon_create", pick: pickSize }))),
      );
      return squad(msg.size ? "สร้างหรือเข้าร่วมกลุ่ม" : "สร้างกลุ่มใหม่", about(), right, cancel);
    }
    const leave = () => { dismissed = true; send({ type: "dungeon_leave" }); close(); };
    const slots = [];
    for (let i = 0; i < msg.size; i++) {
      const name = msg.members[i];
      slots.push(div(name ? "sq-slot" : "sq-slot empty", name ? (i ? name : `👑 ${name}`) : "ว่าง"));
    }
    const actions = [sqBtn("ออกจากคิว", "", leave)];
    if (msg.lead && !msg.countdown && msg.members.length < msg.size) actions.push(sqBtn("เริ่มเลย", "ok", () => send({ type: "dungeon_begin" })));
    const status = msg.countdown ? `เข้าดันใน ${msg.countdown}…` : `รอเพื่อน ${msg.members.length}/${msg.size}`;
    squad(status, about(), [...slots, div("sq-row", ...actions)], leave);
  }

  // แผ่นยืนหน้าประตูบนพื้น (พิกัดต้องตรงกับ gateX/gateY ใน Server/dungeon.go)
  function drawPad(ctx) {
    drawGate(ctx, 1788, "DUNGEON", pad, "255,255,255", "#ffe27a", "#f5c211");
    drawGate(ctx, 576, "SURVIVAL", svPad, "96,190,255", "#bfe6ff", "#38bdf8");
  }

  function drawGate(ctx, gx, label, count, rgb, textColor, glow) {
    const w = 156, h = 108, x = gx - w / 2, y = 1615 - h / 2;
    ctx.save();
    ctx.fillStyle = `rgba(${rgb},0.16)`;
    ctx.fillRect(x, y, w, h);
    ctx.shadowColor = `rgb(${rgb})`;
    ctx.shadowBlur = 10 + 4 * Math.sin(performance.now() / 500); // แสงหายใจช้าๆ
    ctx.strokeStyle = `rgba(${rgb},0.9)`;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 5;
    for (const [cx, sx] of [[x + 11, 1], [x + w - 11, -1]]) {
      for (const [cy, sy] of [[y + 11, 1], [y + h - 11, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + 18 * sx, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + 14 * sy);
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    ctx.font = "bold 40px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2029";
    ctx.strokeText(`${count.n}/${count.size}`, gx, 1630);
    ctx.fillStyle = "#fff";
    ctx.fillText(`${count.n}/${count.size}`, gx, 1630);
    // ป้ายชื่อลอยขึ้นลงเหนือกรอบ
    const ty = y + 30 + 2 * Math.sin(performance.now() / 400);
    ctx.font = "bold 20px sans-serif";
    ctx.lineWidth = 5;
    ctx.strokeText(label, gx, ty);
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10;
    ctx.fillStyle = textColor;
    ctx.fillText(label, gx, ty);
    ctx.restore();
  }

  // ---------- โหมด Survivor ----------
  let svPick = 0, svSize = 4, svPad = { n: 0, size: 4 }, svBox = null, svDismissed = false, svHud = null, survival = false;

  // ภาพย่อวาดจากผังกำแพงจริงที่เซิร์ฟเวอร์ส่งมา
  function svThumb(map) {
    const cv = el("canvas", "display:block;width:100%");
    cv.width = 200;
    cv.height = 140;
    const g = cv.getContext("2d"), col = window.GameMapColors[map.color];
    g.fillStyle = col.face;
    g.fillRect(0, 0, 200, 140);
    g.fillStyle = col.floor[0];
    g.fillRect(8, 8, 184, 124);
    g.fillStyle = col.face;
    for (const [x, y, w, h] of map.walls) g.fillRect(x / 10, y / 10, w / 10, h / 10);
    return cv;
  }

  function svMapList(maps, chosen, onPick) {
    const grid = el("div", "display:grid;grid-template-columns:1fr 1fr;gap:8px");
    maps.forEach((map, i) => {
      const b = sqBtn("", i === chosen ? "on" : "", () => onPick?.(i));
      b.style.padding = "4px";
      b.disabled = !onPick;
      b.append(svThumb(map), el("div", "font-size:13px", map.name));
      grid.appendChild(b);
    });
    return grid;
  }

  function svGate(msg) {
    const mine = () => svBox && box === svBox;
    if (!msg.near) {
      svDismissed = false;
      if (mine()) close();
      return;
    }
    if (msg.size) svPad = { n: msg.members.length, size: msg.size };
    else svPad = { n: 0, size: svSize };
    if (!msg.in && svDismissed) return;
    const show = (title, left, right, onClose) => { squad(title, left, right, onClose); svBox = box; };
    if (!msg.in) {
      const cancel = () => { svDismissed = true; close(); };
      const redraw = () => svGate(msg);
      const right = [];
      if (msg.size && msg.members.length < msg.size) {
        right.push(
          el("div", "", `กลุ่มของ ${msg.members[0]} (${msg.members.length}/${msg.size}) · ${msg.maps[msg.map].name}`),
          div("sq-row", sqBtn("เข้าร่วมกลุ่มนี้", "ok", () => send({ type: "survival_join" }))),
        );
      }
      right.push(
        el("div", "", "จำนวนคน"),
        div("sq-row", ...[1, 2, 3, 4].map((n) => sqBtn(String(n), n === svSize ? "on" : "", () => { svSize = n; redraw(); }))),
        div("sq-row", sqBtn("ยกเลิก", "", cancel), sqBtn("✓ สร้างกลุ่ม", "ok", () => send({ type: "survival_create", pick: svPick * 10 + svSize }))),
      );
      const note = div("sq-note");
      note.textContent = "มอนบุกเป็นเวฟ แกร่งขึ้นเรื่อยๆ เก็บเหรียญซื้อพลังชั่วคราว มีบอสทุก 5 เวฟ";
      return show("Survivor — เลือกแผนที่", [svMapList(msg.maps, svPick, (i) => { svPick = i; redraw(); }), note], right, cancel);
    }
    const leave = () => { svDismissed = true; send({ type: "survival_leave" }); close(); };
    const slots = [];
    for (let i = 0; i < msg.size; i++) {
      const name = msg.members[i];
      slots.push(div(name ? "sq-slot" : "sq-slot empty", name ? (i ? name : `👑 ${name}`) : "ว่าง"));
    }
    const actions = [sqBtn("ออกจากคิว", "", leave)];
    if (msg.lead && !msg.countdown && msg.members.length < msg.size) actions.push(sqBtn("เริ่มเลย", "ok", () => send({ type: "survival_begin" })));
    const status = msg.countdown ? `ลงสนามใน ${msg.countdown}…` : `รอเพื่อน ${msg.members.length}/${msg.size}`;
    const change = msg.lead ? (i) => send({ type: "survival_map", pick: i }) : null;
    show(status, [svMapList(msg.maps, msg.map, change)], [...slots, div("sq-row", ...actions)], leave);
  }

  function svStatus(msg) {
    if (!svHud) return;
    svHud.textContent = msg.next_in ? `เวฟ ${msg.wave + 1} เริ่มใน ${msg.next_in}…` : `เวฟ ${msg.wave} · มอนเหลือ ${msg.left}`;
  }

  // ---------- ร้านซื้อพลังชั่วคราว ----------
  const block = (e) => ["pointerdown", "mousedown", "touchstart"].forEach((t) => e.addEventListener(t, (ev) => ev.stopPropagation()));

  const dockStyle = document.createElement("style");
  dockStyle.textContent = `
  .dock{position:fixed;left:50%;bottom:max(96px,14vh);transform:translateX(-50%);z-index:900;display:flex;flex-direction:column;align-items:center;gap:6px;font-family:sans-serif;color:#fff;user-select:none;-webkit-user-select:none}
  .dock-top{display:flex;gap:6px;align-items:center}
  .dock-coins{padding:6px 12px;border:2px solid #11131c;background:#232837;font-weight:bold;font-size:14px;white-space:nowrap}
  .dock .gb{min-width:0;padding:6px 12px;font-size:13px}
  .dock-grid{--s:clamp(46px,9vmin,66px);display:grid;grid-template-columns:repeat(7,var(--s));gap:5px}
  .dock.hide .dock-grid{display:none}
  .tile{position:relative;width:var(--s);height:var(--s);padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border:3px solid #11131c;background:#4a5270;box-shadow:inset 0 -4px 0 #0004,inset 0 2px 0 #fff3;color:#fff;cursor:pointer;touch-action:manipulation}
  .tile.can{background:#23855a;border-color:#ffe27a}
  .tile.poor{opacity:.6}
  .tile:active{transform:translateY(2px)}
  .tile i{font-style:normal;font-size:calc(var(--s)*.34);line-height:1.1}
  .tile span{font-size:max(9px,calc(var(--s)*.17));line-height:1.1;white-space:nowrap;text-shadow:0 1px 0 #000a}
  .tile b{font-size:max(10px,calc(var(--s)*.18));line-height:1.1;color:#ffe27a;text-shadow:0 1px 0 #000a}
  .tile em{position:absolute;top:0;right:1px;font:bold 9px sans-serif;text-shadow:0 1px 0 #000}
  @media (max-width:520px){.dock-grid{grid-template-columns:repeat(4,var(--s))}}
  @media (pointer:coarse){.dock{bottom:auto;top:max(60px,11vh)}.dock-grid{--s:clamp(44px,11vmin,60px)}}`;
  document.head.append(dockStyle);

  let dockHidden = false, coinText = null, grid = null;

  // สร้างปุ่มครั้งเดียว แล้วแก้แค่ข้อความ (ถ้าสร้างใหม่ทุกครั้งที่เหรียญเปลี่ยน การกดจะหลุด)
  function drawShop() {
    if (!grid || !shop) return;
    coinText.textContent = `🪙 ${shop.coins}`;
    if (grid.children.length !== shop.items.length) {
      grid.replaceChildren(...shop.items.map((it, i) => {
        const b = el("button", "");
        b.className = "tile";
        b.append(el("i", "", it.icon), el("span", "", it.name), el("b", ""), el("em", ""));
        b.onclick = () => {
          b.blur(); // กันปุ่มเว้นวรรค (โจมตี) ไปกดซื้อซ้ำ
          send({ type: "dungeon_buy", pick: i });
        };
        return b;
      }));
    }
    shop.items.forEach((it, i) => {
      const b = grid.children[i], full = it.level >= it.max, can = !full && shop.coins >= it.cost;
      b.classList.toggle("can", can);
      b.classList.toggle("poor", !can);
      b.children[2].textContent = full ? "MAX" : `🪙${it.cost}`;
      b.children[3].textContent = it.level ? it.level : "";
      b.title = `${it.name} ${it.bonus}`;
      b.setAttribute("aria-label", `ซื้อ${it.name} ${it.bonus} ราคา ${it.cost} เหรียญ`);
    });
  }

  // แถบนับถอยหลังไปชั้นถัดไป (อยู่ด้านบน ไม่บังร้าน)
  function nextFloor() {
    nextBar?.remove();
    nextBar = null;
    if (!party?.next_in) return;
    nextBar = el("div", "position:fixed;left:50%;top:max(12px,2vh);transform:translateX(-50%);z-index:900;display:flex;gap:10px;align-items:center;padding:8px 14px;border:2px solid #ffd978;border-radius:12px;background:#241a42;color:#fff;font:bold 15px sans-serif;white-space:nowrap", `ไปชั้นถัดไปใน ${party.next_in}…`);
    if (party.lead && party.next_in > 1) {
      const b = btn("เร่งไปชั้นถัดไป", "min-width:0;padding:6px 10px;font-size:13px");
      b.onclick = () => send({ type: "dungeon_next" });
      nextBar.appendChild(b);
    }
    block(nextBar);
    document.getElementById("gameScreen").appendChild(nextBar);
  }

  // หน้าต่างเล็กแยกจากกล่องหลัก เปิดดูระหว่างเลือกการ์ดได้โดยการ์ดไม่หาย
  function closeInfo() {
    info?.remove();
    info = null;
  }

  function popup(title, lines, buttons) {
    closeInfo();
    info = el("div", "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1100;padding:16px;min-width:220px;max-width:92vw;border-radius:18px;border:3px solid #ffd978;background:#241a42;color:#fff;text-align:center;font:15px sans-serif");
    info.appendChild(el("div", "font-weight:bold;margin-bottom:10px", title));
    lines.forEach((t) => info.appendChild(el("div", "margin:4px 0", t)));
    const row = el("div", "display:flex;gap:10px;justify-content:center;margin-top:12px");
    for (const [label, fn] of buttons) {
      const b = btn(label, "min-width:80px;padding:8px 14px");
      b.onclick = () => { closeInfo(); fn?.(); };
      row.appendChild(b);
    }
    info.appendChild(row);
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => info.addEventListener(t, (e) => e.stopPropagation()));
    document.getElementById("gameScreen").appendChild(info);
  }

  function onMap(mapData) {
    close();
    closeInfo();
    nextBar?.remove();
    nextBar = null;
    if (!mapData.dungeon) shop = null;
    inside = !!mapData.dungeon;
    survival = !!mapData.dungeon?.survival;
    svDismissed = false;
    svHud?.remove();
    svHud = null;
    if (survival) {
      party = null;
      svHud = el("div", "position:fixed;left:50%;top:max(12px,2vh);transform:translateX(-50%);z-index:900;padding:8px 18px;border:2px solid #7dd3fc;border-radius:12px;background:#0f2540dd;color:#fff;font:bold 16px sans-serif;white-space:nowrap;pointer-events:none", "เตรียมตัว…");
      document.getElementById("gameScreen").appendChild(svHud);
    }
    bar?.remove();
    bar = null;
    hpMult = mapData.dungeon?.hp_mult || 1;
    bossHP = mapData.dungeon?.boss_hp || 0;
    if (!mapData.dungeon) {
      party = null;
      return;
    }
    bar = el("div", "");
    bar.className = "dock";
    bar.classList.toggle("hide", dockHidden);
    coinText = el("div", "", "🪙 0");
    coinText.className = "dock-coins";
    const fold = btn(dockHidden ? "แสดงร้าน" : "ซ่อนร้าน");
    fold.onclick = () => {
      fold.blur();
      dockHidden = bar.classList.toggle("hide");
      fold.textContent = dockHidden ? "แสดงร้าน" : "ซ่อนร้าน";
    };
    const exit = btn("ออกจากดัน");
    exit.onclick = () => {
      exit.blur();
      popup("ออกตอนนี้ เหรียญและพลังที่ซื้อจะหายหมด", [], [["ออก", () => send({ type: "dungeon_exit" })], ["เล่นต่อ"]]);
    };
    grid = div("dock-grid");
    bar.append(div("dock-top", coinText, fold, exit), grid);
    block(bar);
    bar.addEventListener("mousedown", (e) => e.preventDefault());
    document.getElementById("gameScreen").appendChild(bar);
    drawShop();
  }

  // คืน true ถ้าเป็นข้อความของดันเจียน
  function handle(msg, sender, notice) {
    send = sender;
    switch (msg.type) {
      case "dungeon_gate": gate(msg); break;
      case "survival_gate": svGate(msg); break;
      case "survival_status": svStatus(msg); break;
      case "survival_wave":
        hpMult = msg.hp_mult;
        bossHP = msg.boss_hp;
        notice(`เวฟ ${msg.wave}!`);
        break;
      case "survival_clear": notice(`ผ่านเวฟ ${msg.wave}! ได้ EXP ${msg.exp} Gold ${msg.gold}`); break;
      case "dungeon_party":
        if (party && party.leader !== msg.leader) notice(`${msg.leader} เป็นหัวหน้าดันแล้ว`);
        party = msg;
        nextFloor();
        break;
      case "dungeon_clear": notice(`ผ่านชั้น ${msg.floor}! ได้ EXP ${msg.exp} Gold ${msg.gold}`); break;
      case "shop_state": shop = msg; drawShop(); break;
      case "dungeon_notice": notice(msg.text); break;
      default: return false;
    }
    return true;
  }

  return { handle, onMap, drawPad, get inside() { return inside; }, maxHP: (def) => (bossHP && def.id === "king_slime" ? bossHP : def.max_hp * hpMult) };
})();
