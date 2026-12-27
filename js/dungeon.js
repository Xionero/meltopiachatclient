// หน้าต่างของระบบดันเจียน: ประตู นับถอยหลัง ปุ่มออก การ์ด 3 ใบ (กติกาตัดสินที่เซิร์ฟเวอร์)
window.GameDungeon = (function () {
  let send = () => {}, box = null, bar = null, timer = null, hpMult = 1, bossHP = 0, totals = [], info = null, party = null, myCard = null, dismissed = false, inside = false;
  // สีตามระดับการ์ด: เทา = ธรรมดา, เขียว = ดี, ทอง = แรร์
  const RARITY = [["ธรรมดา", "#94a3b8", "#334155"], ["ดี", "#4ade80", "#14532d"], ["แรร์", "#fbbf24", "#713f12"]];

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
    note.textContent = "ฆ่าบอสเพื่อผ่านชั้น แล้วเลือกการ์ดพลัง 1 จาก 3 ใบ ยิ่งลงลึกมอนยิ่งแกร่ง (ชั้น 1 ได้ 200 Gold, 300 EXP)";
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
    const w = 156, h = 108, x = 1788 - w / 2, y = 1615 - h / 2;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(x, y, w, h);
    ctx.shadowColor = "#fff";
    ctx.shadowBlur = 10 + 4 * Math.sin(performance.now() / 500); // แสงหายใจช้าๆ
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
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
    ctx.strokeText(`${pad.n}/${pad.size}`, 1788, 1630);
    ctx.fillStyle = "#fff";
    ctx.fillText(`${pad.n}/${pad.size}`, 1788, 1630);
    // ป้ายชื่อลอยขึ้นลงเหนือกรอบ
    const ty = y + 30 + 2 * Math.sin(performance.now() / 400);
    ctx.font = "bold 20px sans-serif";
    ctx.lineWidth = 5;
    ctx.strokeText("DUNGEON", 1788, ty);
    ctx.shadowColor = "#f5c211";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffe27a";
    ctx.fillText("DUNGEON", 1788, ty);
    ctx.restore();
  }

  function cardFace(card) {
    const [tier, edge, bg] = RARITY[card.rarity] || RARITY[0];
    const face = el("button", `width:104px;min-height:146px;padding:8px 6px;border:3px solid ${edge};border-radius:12px;background:${bg};color:#fff;font:14px sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:6px`);
    face.append(el("div", `font:bold 12px sans-serif;color:${edge}`, `★ ${tier}`), el("div", "font:bold 15px sans-serif", card.name), el("div", "", card.desc));
    return face;
  }

  function chooseCard(cards, seconds) {
    const title = seconds ? `เลือกการ์ด 1 ใบ (${seconds} วิ)` : "เลือกการ์ด 1 ใบ";
    const { head, row } = panel(title, []);
    cards.forEach((card, i) => {
      const face = cardFace(card);
      face.onclick = () => send({ type: "dungeon_pick", pick: i });
      row.appendChild(face);
    });
    if (seconds) {
      clearInterval(timer);
      timer = setInterval(() => {
        if (!party || myCard) { clearInterval(timer); return; }
        const left = party.pick_in || 0;
        if (head) head.textContent = left > 0 ? `เลือกการ์ด 1 ใบ (${left} วิ)` : "หมดเวลา — สุ่มการ์ดให้…";
      }, 200);
    }
  }

  // หลังเลือกการ์ด: รอเพื่อน / นับถอยหลังไปชั้นถัดไปอัตโนมัติ
  function result() {
    if (!myCard || !party) return;
    const lines = [`ได้พลัง: ${myCard.name} (${myCard.desc})`];
    if (party.waiting && party.waiting.length) lines.push(`ยังไม่เลือกการ์ด: ${party.waiting.join(", ")}`);
    if (party.pick_in) lines.push(`เหลือเวลาเลือก ${party.pick_in} วิ (ไม่เลือกจะสุ่มให้)`);
    if (party.next_in) lines.push(`ไปชั้นถัดไปใน ${party.next_in}…`);
    const buttons = [["ออกจากดัน", () => send({ type: "dungeon_exit" })]];
    if (party.lead && ((party.pick_in || 0) > 1 || (party.next_in || 0) > 1)) {
      buttons.unshift(["เร่งไปชั้นถัดไป", () => send({ type: "dungeon_next" })]);
    }
    panel(lines.join("\n"), buttons);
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
    myCard = null;
    inside = !!mapData.dungeon;
    bar?.remove();
    bar = null;
    hpMult = mapData.dungeon?.hp_mult || 1;
    bossHP = mapData.dungeon?.boss_hp || 0;
    if (!mapData.dungeon) {
      totals = [];
      party = null;
      return;
    }
    bar = el("div", "position:fixed;left:50%;bottom:max(96px,14vh);transform:translateX(-50%);z-index:900;display:flex;gap:8px;white-space:nowrap");
    const bonus = btn("พลังที่ได้", "min-width:0;padding:8px 16px;font-size:13px");
    bonus.onclick = () => popup("พลังรวมในรอบนี้", [...(totals.length ? totals : ["ยังไม่มีการ์ด"]), ...(party?.members.length > 1 ? [`ปาร์ตี้: ${party.members.join(", ")} (หัวหน้า ${party.leader})`] : [])], [["ปิด"]]);
    const exit = btn("ออกจากดัน", "min-width:0;padding:8px 16px;font-size:13px");
    exit.onclick = () => popup("ออกตอนนี้ พลังจากการ์ดจะหายหมด", [], [["ออก", () => send({ type: "dungeon_exit" })], ["เล่นต่อ"]]);
    bar.append(bonus, exit);
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => bar.addEventListener(t, (e) => e.stopPropagation()));
    document.getElementById("gameScreen").appendChild(bar);
  }

  // คืน true ถ้าเป็นข้อความของดันเจียน
  function handle(msg, sender, notice) {
    send = sender;
    switch (msg.type) {
      case "dungeon_gate": gate(msg); break;
      case "dungeon_party":
        if (party && party.leader !== msg.leader) notice(`${msg.leader} เป็นหัวหน้าดันแล้ว`);
        party = msg;
        result();
        break;
      case "dungeon_clear": notice(`ผ่านชั้น ${msg.floor}! ได้ EXP ${msg.exp} Gold ${msg.gold}`); break;
      case "dungeon_cards": chooseCard(msg.cards, msg.seconds || 20); break;
      case "dungeon_picked": totals = msg.totals; myCard = msg.card; clearInterval(timer); result(); break;
      case "dungeon_notice": notice(msg.text); break;
      default: return false;
    }
    return true;
  }

  return { handle, onMap, drawPad, get inside() { return inside; }, maxHP: (def) => (bossHP && def.id === "king_slime" ? bossHP : def.max_hp * hpMult) };
})();
