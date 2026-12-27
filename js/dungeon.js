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
  const BTN = "min-width:110px;padding:12px 18px;border:2px solid #fde68a;border-radius:10px;background:#1e1b2e;color:#fff;font:bold 16px sans-serif;cursor:pointer";

  function close() {
    clearInterval(timer);
    box?.remove();
    box = null;
  }

  // กล่องกลางจอ: หัวข้อ + แถวปุ่ม
  function panel(title, buttons) {
    close();
    box = el("div", "position:fixed;left:50%;top:30%;transform:translate(-50%,-50%);z-index:1000;padding:18px;border-radius:14px;background:rgba(17,12,27,.94);color:#fff;text-align:center;font:bold 18px sans-serif;max-width:92vw");
    const head = el("div", "margin-bottom:14px;white-space:pre-line", title);
    const row = el("div", "display:flex;gap:10px;justify-content:center;flex-wrap:wrap");
    for (const [label, fn] of buttons) {
      const b = el("button", BTN, label);
      b.onclick = fn;
      row.appendChild(b);
    }
    box.append(head, row);
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation()));
    document.getElementById("gameScreen").appendChild(box);
    return { head, row };
  }

  const who = (names) => names.map((n, i) => (i ? n : `👑 ${n}`)).join("\n");

  function gate(msg) {
    if (!msg.near) {
      dismissed = false;
      return close();
    }
    const later = ["ไว้ก่อน", () => { dismissed = true; close(); }];
    if (!msg.in && dismissed) return;
    const createBtns = [1, 2, 3, 4].map((n) => [`${n} คน`, () => send({ type: "dungeon_create", pick: n })]);
    if (!msg.size) {
      // ไม่มีล็อบบี้เปิด — ให้สร้างกลุ่มใหม่
      panel("ดันเจียน: จะเล่นกี่คน?\n(หลายกลุ่มเข้าดันพร้อมกันได้)", [...createBtns, later]);
    } else if (!msg.in) {
      // มีล็อบบี้ที่ยังรับคนได้ — เลือกเข้าร่วม หรือสร้างกลุ่มของตัวเอง
      const full = msg.members.length >= msg.size;
      const buttons = full
        ? [...createBtns, later]
        : [["เข้าร่วม", () => send({ type: "dungeon_join" })], ["สร้างกลุ่มใหม่", () => panel("สร้างปาร์ตี้ใหม่ กี่คน?", [...createBtns, later])], later];
      panel(`ปาร์ตี้ ${msg.members.length}/${msg.size}${full ? " (เต็มแล้ว)" : ""}\n${who(msg.members)}\n\nหรือสร้างกลุ่มแยกได้`, buttons);
    } else {
      const buttons = [["ออกจากคิว", () => { dismissed = true; send({ type: "dungeon_leave" }); close(); }]];
      if (msg.lead && !msg.countdown && msg.members.length < msg.size) buttons.unshift(["เริ่มเลย", () => send({ type: "dungeon_begin" })]);
      const status = msg.countdown ? `เข้าดันใน ${msg.countdown}…` : `รอเพื่อน ${msg.members.length}/${msg.size}`;
      panel(`${status}\n${who(msg.members)}`, buttons);
    }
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
    info = el("div", "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1100;padding:16px;min-width:220px;max-width:92vw;border-radius:14px;border:2px solid #fde68a;background:#110c1b;color:#fff;text-align:center;font:15px sans-serif");
    info.appendChild(el("div", "font-weight:bold;margin-bottom:10px", title));
    lines.forEach((t) => info.appendChild(el("div", "margin:4px 0", t)));
    const row = el("div", "display:flex;gap:10px;justify-content:center;margin-top:12px");
    for (const [label, fn] of buttons) {
      const b = el("button", BTN + ";min-width:80px;padding:8px 14px", label);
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
    const small = BTN + ";min-width:0;padding:6px 12px;font-size:13px;opacity:.85";
    const bonus = el("button", small, "พลังที่ได้");
    bonus.onclick = () => popup("พลังรวมในรอบนี้", [...(totals.length ? totals : ["ยังไม่มีการ์ด"]), ...(party?.members.length > 1 ? [`ปาร์ตี้: ${party.members.join(", ")} (หัวหน้า ${party.leader})`] : [])], [["ปิด"]]);
    const exit = el("button", small, "ออกจากดัน");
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

  return { handle, onMap, get inside() { return inside; }, maxHP: (def) => (bossHP && def.id === "king_slime" ? bossHP : def.max_hp * hpMult) };
})();
