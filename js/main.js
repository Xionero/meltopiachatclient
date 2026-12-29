// main.js

//const SERVER_URL = "https://meltopiachatproject.onrender.com";
//const WS_URL = "wss://meltopiachatproject.onrender.com";

// เปิดในเครื่องตัวเองใช้เซิร์ฟเวอร์ local, เปิดจากเว็บจริงใช้เซิร์ฟเวอร์ออนไลน์
const IS_LOCAL = ["online", "127.0.0.1", ""].includes(location.hostname);
const SERVER_URL = IS_LOCAL ? "http://127.0.0.1:8080" : "https://meltopiachatproject.onrender.com";
const WS_URL = SERVER_URL.replace(/^http/, "ws");
window.IS_MOBILE_UI = matchMedia("(pointer: coarse)").matches || location.search.includes("mobile=1");
let VIEW_W = 1280;
window.HUD_INSET = Number(new URLSearchParams(location.search).get("inset") ?? 70);
const VIEW_H = 720;
const SPRITE_SIZE = 48;
const SCALE = 1.75;
const DRAW_SIZE = Math.round(SPRITE_SIZE * SCALE);
const BASE_WALK_SPEED = 220;
const WALK_FRAME_TIME = 0.07; // 8 เฟรม = ก้าวครบรอบ 0.56 วิ


let itemCatalog = [],
  unlockedItems = [],
  weaponCatalog = [],
  unlockedWeapons = [],
   playerGold = 0,
  playerCash = 0;
let equipped = {
  hair: "hime_blossom",
  hair_color: "#3a3845",
  clothes: "outfit_seifuku",
  weapon: "bamboo_sword",
  eye_style: "normal",
  eye_color: "",
  skin_color: "#fde4d4",
};
let effectiveStats = { atk: 10, magic: 10, def: 5, mdef: 5, speed: 100, cast: 100 };
let unlockedSkills = ["basic"],
  equippedSkills = ["basic", null, null],
  targetSkillSlot = 1;
let wardrobeTab = "hair",
  confirmBuyId = null,
  modalNotice = null;

const camera = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
let aimScreenPoint = { x: VIEW_W / 2, y: VIEW_H / 2 };
let aimPoint = { x: VIEW_W / 2, y: VIEW_H / 2 };
let aimActive = false,
  mouseAttackHeld = false;
let activeNpc = null;

let returnTownCd = 0;
const RETURN_TOWN_CD_MAX = 300;

function requestNpcWarp(option) {
  if (!option || !ws || ws.readyState !== WebSocket.OPEN) return;
  if (playerGold < option.cost) {
    showModalNotice(`เงิน Gold ไม่พอ (ต้องการ ${option.cost} Gold)`, true);
    return;
  }
  ws.send(JSON.stringify({ type: "npc_warp", map_id: option.id }));
}

function triggerReturnTown() {
  if (!inGame || !ws || ws.readyState !== WebSocket.OPEN) return;
  if (mapData?.id === "town") return;
  if (returnTownCd > 0) return;
  ws.send(JSON.stringify({ type: "return_town" }));
}


function syncAimWorld() {
  aimPoint = { x: aimScreenPoint.x + camera.x, y: aimScreenPoint.y + camera.y };
}
function showModalNotice(text, isErr = false) {
  modalNotice = { text, isErr, timer: 3.0 };
}
function selectSkillSlot(idx) {
  if (idx === 1 || idx === 2) {
    targetSkillSlot = idx;
    confirmBuyId = null;
  }
}


// อยู่ในดัน/Survivor เปลี่ยนหรือซื้อของไม่ได้
function lockedInRun() {
  if (!window.GameDungeon.inside) return false;
  confirmBuyId = null;
  showModalNotice("อยู่ในดัน เปลี่ยนของไม่ได้", true);
  return true;
}

async function saveEquippedSkillsToServer(newSlots, okMessage) {
  if (lockedInRun()) return;
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/equip_skills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token, slots: newSlots.map((x) => x || "") }),
    });
    const data = await res.json();
    if (!res.ok) return showModalNotice(data.error || "เปลี่ยนสกิลไม่สำเร็จ", true);
    equippedSkills = data.equipped_skills.map((x) => x || null);
    if (okMessage) showModalNotice(okMessage, false);
  } catch (e) {
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

async function unlockSkillOnServer(sk) {
  if (lockedInRun()) return;
  if (!session) return;
  const cur = sk.currency === "gold" ? "Gold" : "Cash";
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock_skill`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, skill_id: sk.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ซื้อสกิลไม่สำเร็จ", true);
    if (typeof data.gold === "number") playerGold = data.gold;
    if (typeof data.cash === "number") playerCash = data.cash;
    unlockedSkills = data.unlocked_skills || ["basic"];
    const ns = [...equippedSkills],
      slot = !ns[1] ? 1 : !ns[2] ? 2 : targetSkillSlot;
    ns[slot] = sk.id;
    await saveEquippedSkillsToServer(ns, `ซื้อ ${sk.name} และใส่ลงช่อง ${slot + 1} แล้ว! (-${sk.price} ${cur})`);
  } catch (e) {
    confirmBuyId = null;
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

function clickSkillCard(sk, unlocked, equippedHere) {
  if (sk.id === "basic") return showModalNotice("ช่อง 1 ผูกกับอาวุธที่ถือ (ดาบ / คทา / ธนู)", false);
  if (equippedHere) {
    const idx = equippedSkills.indexOf(sk.id);
    if (idx > 0) {
      const ns = [...equippedSkills];
      ns[idx] = null;
      confirmBuyId = null;
      saveEquippedSkillsToServer(ns, `ถอด ${sk.name} ออกจากช่อง ${idx + 1} แล้ว`);
    }
    return;
  }
  if (unlocked) {
    const ns = [...equippedSkills];
    let slot = targetSkillSlot;
    if (ns[1] && !ns[2]) slot = 2;
    else if (!ns[1]) slot = 1;
    ns[slot] = sk.id;
    targetSkillSlot = slot === 1 ? 2 : 1;
    confirmBuyId = null;
    saveEquippedSkillsToServer(ns, `ใส่ ${sk.name} ลงช่อง ${slot + 1} แล้ว!`);
    return;
  }
  const cur = sk.currency === "gold" ? "Gold" : "Cash";
  if (confirmBuyId === sk.id) unlockSkillOnServer(sk);
  else {
    confirmBuyId = sk.id;
    showModalNotice(`คลิก "${sk.name}" อีกครั้งเพื่อซื้อ (${sk.price} ${cur})`, false);
  }
}

async function loadItemsCatalog() {
  try {
    const res = await fetch(`${SERVER_URL}/api/items`);
    if (res.ok) itemCatalog = await res.json();
  } catch (e) {}
  if (!itemCatalog.some((x) => x.slot === "hair" && x.id === equipped.hair)) equipped.hair = "hime_blossom";
  if (!itemCatalog.some((x) => x.slot === "clothes" && x.id === equipped.clothes)) equipped.clothes = "outfit_seifuku";
}

async function loadWeaponsCatalog() {
  try {
    const res = await fetch(`${SERVER_URL}/api/weapons`);
    if (res.ok) weaponCatalog = await res.json();
  } catch (e) {}
}

async function equipItem(slot, itemId) {
  if (lockedInRun()) return;
  if (!session) return;
  confirmBuyId = null;
  try {
    const res = await fetch(`${SERVER_URL}/api/equip`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, slot, item_id: itemId }) });
    const data = await res.json();
    if (!res.ok) return showModalNotice(data.error || "เปลี่ยนไม่สำเร็จ", true);
    const prevColor = equipped.hair_color || "";
    equipped = { ...data.equipped, hair_color: data.equipped?.hair_color !== undefined ? data.equipped.hair_color : prevColor };
    if (data.effective_stats) effectiveStats = data.effective_stats;
    const me = players.get(myKey);
    if (me) me.equipped = { ...equipped };
    showModalNotice(itemId ? "สวมใส่เรียบร้อย!" : "ถอดออกเรียบร้อย!", false);
  } catch (e) {
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

function previewHairColor(c) {
  if (lockedInRun()) return;
  c = (c || "").toLowerCase();
  equipped = { ...equipped, hair_color: c };
  const me = players.get(myKey);
  if (me) me.equipped = { ...equipped };
}
async function saveHairColor(c) {
  if (lockedInRun()) return;
  c = (c || "").toLowerCase();
  previewHairColor(c);
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/equip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token, slot: "hair_color", item_id: c }),
    });
    const data = await res.json();
    if (!res.ok) return showModalNotice(data.error || "บันทึกสีผมไม่สำเร็จ", true);
    if (data.equipped) {
      equipped = { hair_color: c, ...data.equipped };
      const me = players.get(myKey);
      if (me) me.equipped = { ...equipped };
    }
    showModalNotice(c ? "บันทึกสีผมแล้ว!" : "คืนค่าสีผมเดิมแล้ว!", false);
  } catch (e) {
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}
async function saveSkinColor(c) {
  if (lockedInRun()) return;
  c = (c || "").toLowerCase();
  equipped = { ...equipped, skin_color: c };
  const me = players.get(myKey);
  if (me) me.equipped = { ...equipped };
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/equip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token, slot: "skin_color", item_id: c }),
    });
    const data = await res.json();
    if (!res.ok) return showModalNotice(data.error || "บันทึกสีผิวไม่สำเร็จ", true);
    showModalNotice("บันทึกสีผิวแล้ว!", false);
  } catch (e) {
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}
function previewEyeColor(c) {
  if (lockedInRun()) return;
  c = (c || "").toLowerCase();
  equipped = { ...equipped, eye_color: c };
  const me = players.get(myKey);
  if (me) me.equipped = { ...equipped };
}
async function saveEyeColor(c) {
  if (lockedInRun()) return;
  c = (c || "").toLowerCase();
  previewEyeColor(c);
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/equip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token, slot: "eye_color", item_id: c }),
    });
    const data = await res.json();
    if (!res.ok) return showModalNotice(data.error || "บันทึกสีตาไม่สำเร็จ", true);
    if (data.equipped) {
      equipped = { ...equipped, ...data.equipped };
      const me = players.get(myKey);
      if (me) me.equipped = { ...equipped };
    }
    showModalNotice(c ? "บันทึกสีตาแล้ว!" : "คืนค่าสีตาเดิมแล้ว!", false);
  } catch (e) {
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

async function unlockItem(item) {
  if (lockedInRun()) return;
  if (!session) return;
  const cur = item.currency === "gold" ? "Gold" : "Cash";
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, item_id: item.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ปลดล็อกไม่สำเร็จ", true);
    if (typeof data.gold === "number") playerGold = data.gold;
    if (typeof data.cash === "number") playerCash = data.cash;
    unlockedItems = data.unlocked || [];
    showModalNotice(`ปลดล็อก ${item.name} สำเร็จ! (-${item.price} ${cur})`, false);
    await equipItem(item.slot, item.id);
  } catch (e) {
    confirmBuyId = null;
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

async function unlockWeapon(wp) {
  if (lockedInRun()) return;
  if (!session) return;
  const cur = wp.currency === "gold" ? "Gold" : "Cash";
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock_weapon`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, weapon_id: wp.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ซื้ออาวุธไม่สำเร็จ", true);
    if (typeof data.gold === "number") playerGold = data.gold;
    if (typeof data.cash === "number") playerCash = data.cash;
    unlockedWeapons = data.unlocked_weapons || [];
    showModalNotice(`ซื้อ ${wp.name} สำเร็จ! (-${wp.price} ${cur})`, false);
    await equipItem("weapon", wp.id);
  } catch (e) {
    confirmBuyId = null;
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

function clickWardrobeItem(item, unlocked, worn) {
  if (worn) return equipItem(item.slot, "");
  if (unlocked) return equipItem(item.slot, item.id);
  const cur = item.currency === "gold" ? "Gold" : "Cash";
  if (confirmBuyId === item.id) unlockItem(item);
  else {
    confirmBuyId = item.id;
    showModalNotice(`คลิก "${item.name}" อีกครั้งเพื่อซื้อ (${item.price} ${cur})`, false);
  }
}

function clickWeaponCard(wp, unlocked, worn) {
  if (worn) return equipItem("weapon", "");
  if (unlocked) return equipItem("weapon", wp.id);
  const cur = wp.currency === "gold" ? "Gold" : "Cash";
  if (confirmBuyId === wp.id) unlockWeapon(wp);
  else {
    confirmBuyId = wp.id;
    showModalNotice(`คลิก "${wp.name}" อีกครั้งเพื่อซื้อ (${wp.price} ${cur})`, false);
  }
}
function setWardrobeTab(tab) {
  wardrobeTab = tab;
  confirmBuyId = null;
}

const STORE_MUTED = "rpg_muted",
  STORE_VOL_MAIN = "rpg_vol_main",
  STORE_VOL_BATTLE = "rpg_vol_battle",
  STORE_VOL_SFX = "rpg_vol_sfx";
const bgmMain = new Audio("bgm/main_ost.ogg");
bgmMain.loop = true;
const bgmBattle = new Audio("bgm/battle.ogg");
bgmBattle.loop = true;
let isMuted = localStorage.getItem(STORE_MUTED) === "1",
  volMain = parseInt(localStorage.getItem(STORE_VOL_MAIN) ?? "45", 10);
let volBattle = parseInt(localStorage.getItem(STORE_VOL_BATTLE) ?? "50", 10),
  volSfx = parseInt(localStorage.getItem(STORE_VOL_SFX) ?? "70", 10);
function applyAudioSettings() {
  bgmMain.muted = isMuted;
  bgmBattle.muted = isMuted;
  bgmMain.volume = Math.max(0, Math.min(1, volMain / 100));
  bgmBattle.volume = Math.max(0, Math.min(1, volBattle / 100));
}
applyAudioSettings();
function setMuted(m) {
  isMuted = !!m;
  localStorage.setItem(STORE_MUTED, isMuted ? "1" : "0");
  applyAudioSettings();
  if (!isMuted && inGame) playTrack(mapData.safe ? "main" : "battle");
}
function setMainVolume(v) {
  volMain = Math.max(0, Math.min(100, parseInt(v, 10) || 0));
  localStorage.setItem(STORE_VOL_MAIN, String(volMain));
  applyAudioSettings();
}
function setBattleVolume(v) {
  volBattle = Math.max(0, Math.min(100, parseInt(v, 10) || 0));
  localStorage.setItem(STORE_VOL_BATTLE, String(volBattle));
  applyAudioSettings();
}
function setSfxVolume(v) {
  volSfx = Math.max(0, Math.min(100, parseInt(v, 10) || 0));
  localStorage.setItem(STORE_VOL_SFX, String(volSfx));
}
function playTrack(track) {
  if (track === "main") {
    bgmBattle.pause();
    bgmBattle.currentTime = 0;
    if (!isMuted) bgmMain.play().catch(() => {});
  } else if (track === "battle") {
    bgmMain.pause();
    bgmMain.currentTime = 0;
    if (!isMuted) bgmBattle.play().catch(() => {});
  } else {
    bgmMain.pause();
    bgmMain.currentTime = 0;
    bgmBattle.pause();
    bgmBattle.currentTime = 0;
  }
}

let activeModal = null;
function toggleModal(name) {
  if (!inGame) return;
  if (name === "worldmap" && window.GameDungeon?.inside) {
    showModalNotice("เปิดแผนที่โลกในดันเจียนไม่ได้", false);
    return;
  }
  activeModal = activeModal === name ? null : name;
  confirmBuyId = null;
  if (activeModal) mouseAttackHeld = false;
}
// หน้าต่างเปลี่ยนชื่อสไตล์เกม (ไม่ใช้กล่องของเบราว์เซอร์)
function changeHandle() {
  if (document.getElementById("renameBox")) return;
  const el = (tag, css, props = {}) => Object.assign(document.createElement(tag), { ...props, style: css });
  const font = "font-family:'Segoe UI',sans-serif;";
  const field = "width:100%;box-sizing:border-box;margin:6px 0 14px;padding:12px 14px;border-radius:12px;border:1.5px solid #4a3d70;background:#0b0916;color:#f6efe0;font-size:16px;outline:none;" + font;
  const btn = "flex:1;padding:12px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;" + font;
  const back = el("div", "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,3,12,.75);", { id: "renameBox" });
  const card = el("div", "width:100%;max-width:360px;max-height:100%;overflow:auto;box-sizing:border-box;padding:22px;border-radius:18px;border:2px solid #c98d2b;background:linear-gradient(#1c1836,#0d0b19);box-shadow:0 0 34px rgba(255,196,80,.3);color:#f6efe0;" + font);
  const name = el("input", field, { value: session.handle, maxLength: 31, autocomplete: "off", spellcheck: false });
  const pin = el("input", field, { type: "password", inputMode: "numeric", maxLength: 4, placeholder: "••••", autocomplete: "off" });
  const msg = el("div", "min-height:20px;margin-bottom:10px;text-align:center;font-size:13px;color:#ff9aa8;");
  const cancel = el("button", btn + "border:1px solid #4a3d70;background:#211c39;color:#cfc8ee;", { type: "button", textContent: "ยกเลิก" });
  const ok = el("button", btn + "border:1px solid #fff0c2;background:linear-gradient(#ffe29a,#c88a24);color:#2b1a03;", { type: "button", textContent: "ยืนยัน" });
  const row = el("div", "display:flex;gap:10px;");
  row.append(cancel, ok);
  card.append(
    el("div", "text-align:center;font-size:20px;font-weight:700;color:#ffdc8a;", { textContent: "✦ เปลี่ยนชื่อตัวละคร ✦" }),
    el("div", "text-align:center;margin:4px 0 16px;font-size:12px;color:#a9a2c9;", { textContent: "เปลี่ยนได้วันละ 1 ครั้ง • ของและเลเวลอยู่ครบ" }),
    el("label", "font-size:13px;", { textContent: "ชื่อใหม่ (@handle)" }), name,
    el("label", "font-size:13px;", { textContent: "PIN 4 หลัก" }), pin,
    msg, row,
  );
  back.append(card);

  let busy = false, done = false;
  const close = () => { if (!busy && !done) back.remove(); };
  const submit = async () => {
    if (done) return location.reload();
    if (busy) return;
    const next = name.value.trim();
    msg.textContent = !/^@[a-zA-Z0-9._-]{3,30}$/.test(next) ? "ชื่อต้องขึ้นต้นด้วย @ ยาว 3-30 ตัว (a-z 0-9 . _ -)"
      : next === session.handle ? "ชื่อยังเหมือนเดิม"
      : !/^[0-9]{4}$/.test(pin.value) ? "ใส่ PIN ให้ครบ 4 หลัก" : "";
    if (msg.textContent) return;
    busy = true; ok.textContent = "กำลังบันทึก...";
    try {
      const res = await fetch(`${SERVER_URL}/api/rename`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, new_handle: next, pin: pin.value }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (localStorage.getItem(STORE_HANDLE)) localStorage.setItem(STORE_HANDLE, data.handle);
      done = true; cancel.remove();
      msg.style.color = "#5fe0b0"; msg.textContent = `✓ เปลี่ยนเป็น ${data.handle} แล้ว เข้าเกมด้วยชื่อใหม่ได้เลย`;
      ok.textContent = "ตกลง";
    } catch (err) {
      msg.textContent = err instanceof TypeError ? "ติดต่อเซิร์ฟเวอร์ไม่ได้" : err.message;
      ok.textContent = "ยืนยัน";
    }
    busy = false;
  };
  ok.onclick = submit;
  cancel.onclick = close;
  back.addEventListener("keydown", (e) => {
    e.stopPropagation(); // ไม่ให้ตัวละครขยับตอนพิมพ์
    if (e.key === "Escape") close();
    if (e.key === "Enter" && e.target.tagName === "INPUT") submit();
  });
  document.body.append(back);
  name.focus();
  name.setSelectionRange(1, name.value.length);
}

function closeModals() {
  activeModal = null;
  confirmBuyId = null;
  activeNpc = null;
}

const STORE_ENABLED = "rpg_remember_enabled",
  STORE_HANDLE = "rpg_saved_handle",
  STORE_PIN = "rpg_saved_pin";
(function loadSaved() {
  const en = localStorage.getItem(STORE_ENABLED) === "1";
  document.getElementById("rememberMe").checked = en;
  if (en) {
    document.getElementById("loginHandle").value = localStorage.getItem(STORE_HANDLE) || "";
    document.getElementById("loginPin").value = localStorage.getItem(STORE_PIN) || "";
  }
})();
function saveCreds(h, p) {
  if (document.getElementById("rememberMe").checked) {
    localStorage.setItem(STORE_ENABLED, "1");
    localStorage.setItem(STORE_HANDLE, h);
    localStorage.setItem(STORE_PIN, p);
  } else {
    localStorage.removeItem(STORE_ENABLED);
    localStorage.removeItem(STORE_HANDLE);
    localStorage.removeItem(STORE_PIN);
  }
}

let session = null,
  lastRegHandle = "",
  lastRegPin = "",
  playerHP = 100,
  playerMaxHP = 100,
  playerExp = 0;
function setMsg(text, isErr = true) {
  const el = document.getElementById("authMsg");
  el.textContent = text;
  el.className = text ? "msg " + (isErr ? "err" : "ok") : "msg";
}
function showRegister(isReg) {
  document.getElementById("tabLogin").classList.toggle("active", !isReg);
  document.getElementById("tabReg").classList.toggle("active", isReg);
  document.getElementById("loginForm").classList.toggle("hidden", isReg);
  document.getElementById("registerForm").classList.toggle("hidden", !isReg);
  setMsg("");
}
async function doRegister() {
  const handle = document.getElementById("regHandle").value.trim(),
    pin = document.getElementById("regPin").value,
    pin2 = document.getElementById("regPin2").value;
  setMsg("");
  if (!/^\d{4}$/.test(pin)) return setMsg("PIN ต้องเป็นตัวเลข 4 หลัก");
  if (pin !== pin2) return setMsg("PIN ทั้งสองครั้งไม่ตรงกัน");
  try {
    const res = await fetch(`${SERVER_URL}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handle, pin, pin_confirm: pin2 }) });
    const data = await res.json();
    if (!res.ok) return setMsg(data.error || "สมัครไม่สำเร็จ");
    document.getElementById("loginHandle").value = data.handle;
    document.getElementById("loginPin").value = pin;
    document.getElementById("regPin").value = "";
    document.getElementById("regPin2").value = "";
    showRegister(false);
    setMsg(`สมัครสำเร็จ! รับเงินตั้งต้น ${data.cash} Cash กดเข้าสู่เกมได้เลย`, false);
  } catch (e) {
    setMsg("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
  }
}
async function doLogin() {
  const handle = document.getElementById("loginHandle").value.trim(),
    pin = document.getElementById("loginPin").value.trim(),
    btn = document.getElementById("loginBtn");
  setMsg("");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "กำลังเข้าสู่เกม...";
  }
  try {
    const res = await fetch(`${SERVER_URL}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handle, pin }) });
    const data = await res.json();
    if (!res.ok) return setMsg(data.error || "เข้าสู่ระบบไม่สำเร็จ");
    saveCreds(data.handle, pin);
    session = { ...data, stats: data.stats || { atk: 10, magic: 10, def: 5, mdef: 5, speed: 100, cast: 100 } };
    effectiveStats = data.effective_stats || { ...session.stats };
    myHandle = data.handle;
    myKey = myHandle.toLowerCase();
    playerMaxHP = data.max_hp || 100;
    playerHP = playerMaxHP;
    playerExp = data.exp ?? 0;
    playerGold = data.gold ?? 0;
    playerCash = data.cash ?? 0;
    unlockedItems = Array.isArray(data.unlocked) ? data.unlocked : ["twin_blossom", "night_tousle", "hime_blossom", "chestnut_twins", "ribbon_pony", "slick_back", "wild_mane", "blaze_spikes", "silver_sweep", "rose_sweep", "ash_long", "raven_parted", "outfit_gakuran", "outfit_seifuku"];
    unlockedWeapons = Array.isArray(data.unlocked_weapons) ? data.unlocked_weapons : ["bamboo_sword", "basic_staff", "wood_bow"];
    equipped = { hair: "twin_blossom", hair_color: "", clothes: "outfit_gakuran", weapon: "", ...(data.equipped || {}) };
    if (!equipped.weapon) equipped.weapon = "bamboo_sword";
    unlockedSkills = Array.isArray(data.unlocked_skills) ? data.unlocked_skills : ["basic"];
    equippedSkills = Array.isArray(data.equipped_skills) && data.equipped_skills.length === 3 ? data.equipped_skills.map((x) => x || null) : ["basic", null, null];
    targetSkillSlot = 1;
    await enterGame();
  } catch (e) {
    setMsg("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "เข้าสู่เกม";
    }
  }
}
document.getElementById("loginPin").addEventListener("keydown", (e) => {
  if (e.key === "Enter") doLogin();
});
["regHandle", "regPin", "regPin2"].forEach((id) =>
  document.getElementById(id).addEventListener("keydown", (e) => {
    if (e.key === "Enter") doRegister();
  }),
);

const canvas = document.getElementById("gameCanvas"),
  ctx = canvas.getContext("2d");
let mapData = { id: "town", width: 2560, height: 1440, tile_size: 40, collision: [] };
let renderScale = 1,
  mapRebuildTimer = null;
function fitGameCanvas() {
  if (window.IS_MOBILE_UI && window.innerWidth > window.innerHeight) {
    VIEW_W = Math.max(1280, Math.min(1600, Math.round((VIEW_H * window.innerWidth) / window.innerHeight)));
    camera.w = VIEW_W;
  }
  const fit = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const cssW = Math.floor(VIEW_W * fit),
    cssH = Math.floor(VIEW_H * fit);
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  let k = Math.min((cssW * (window.devicePixelRatio || 1)) / VIEW_W, 2560 / VIEW_W);
  const pw = Math.max(1, Math.round(VIEW_W * k)),
    ph = Math.max(1, Math.round(VIEW_H * k));
  canvas.logicalWidth = VIEW_W;
  canvas.logicalHeight = VIEW_H;
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  renderScale = pw / VIEW_W;
  clearTimeout(mapRebuildTimer);
  mapRebuildTimer = setTimeout(() => {
    if (inGame) GameRenderer.prepareMap(mapData, renderScale);
  }, 200);
}
window.addEventListener("resize", fitGameCanvas);
document.addEventListener("fullscreenchange", fitGameCanvas);
document.getElementById("gameScreen").addEventListener("contextmenu", (e) => e.preventDefault());
function enterFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
}
function exitFullscreen() {
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}

let ws = null,
  inGame = false,
  rafId = null,
  lastFrameTime = 0,
  myHandle = "",
  myKey = "";
const players = new Map(),
  keys = {};

function getMoveVector() {
  let dx = 0,
    dy = 0;
  if (keys["w"] || keys["arrowup"]) dy -= 1;
  if (keys["s"] || keys["arrowdown"]) dy += 1;
  if (keys["a"] || keys["arrowleft"]) dx -= 1;
  if (keys["d"] || keys["arrowright"]) dx += 1;
  return { dx, dy };
}
function isBlocked(px, py) {
  const row = (mapData.collision || [])[Math.floor(py / 10)];
  if (row && row[Math.floor(px / 10)] === "1") return true;
  return false;
}
function canStandAt(x, y) {
  const fx = x + DRAW_SIZE / 2,
    fy = y + DRAW_SIZE - 8;
  return !isBlocked(fx - 10, fy) && !isBlocked(fx, fy) && !isBlocked(fx + 10, fy);
}

function getNearestNpc(maxDist = 140) {
  const me = players.get(myKey);
  if (!me) return null;
  const npcs = window.PixelMap && window.PixelMap.getNpcs ? window.PixelMap.getNpcs() : [];
  const mx = me.x + DRAW_SIZE / 2,
    my = me.y + DRAW_SIZE - 8;
  let best = null,
    bestD = maxDist;
  npcs.forEach((n) => {
    const d = Math.hypot(mx - n.x, my - n.footY);
    if (d <= bestD) {
      bestD = d;
      best = n;
    }
  });
  return best;
}

function tryClickNpc(screenPt) {
  const wx = screenPt.x + camera.x,
    wy = screenPt.y + camera.y;
  const npcs = window.PixelMap && window.PixelMap.getNpcs ? window.PixelMap.getNpcs() : [];
  for (const n of npcs) {
    if (Math.abs(wx - n.x) <= 38 && wy >= n.footY - DRAW_SIZE && wy <= n.footY + 12) {
      activeNpc = n;
      activeModal = "npc";
      mouseAttackHeld = false;
      return true;
    }
  }
  return false;
}

function getBattleCallbacks() {
  syncAimWorld();
  return {
    session,
    safe: !!mapData.safe,
    effectiveStats,
    equipped,
    weaponCatalog,
    me: players.get(myKey),
    drawSize: DRAW_SIZE,
    isMuted,
    volSfx,
    aimPoint,
    aimActive,
    holdAttack: mouseAttackHeld || !!keys[" "],
    isBlocked,
    canStandAt,
    view: camera,
    onFacePlayer: (p) => sendMoveIfOnline(p, true),
    send: (msg) => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    },
  };
}
function triggerDashInput() {
  if (!inGame || activeModal) return;
  const mv = getMoveVector();
  GameBattle.performDash(mv.dx, mv.dy, getBattleCallbacks());
}

const uiActions = {
  toggleModal,
  closeModals,
  doLogout,
  changeHandle,
  setMuted,
  setMainVolume,
  setBattleVolume,
  setSfxVolume,
  setWardrobeTab,
  equipItem,
  previewHairColor,
  saveHairColor,
  clickWardrobeItem,
  clickWeaponCard,
  selectSkillSlot,
  clickSkillCard,
  previewEyeColor,
  saveEyeColor,
  saveSkinColor,
  tryClickNpc,
  requestNpcWarp,
  triggerReturnTown,
  triggerBasicAttack: () => {
    if (inGame && !activeModal) GameBattle.performBasicAttack(getBattleCallbacks());
  },
  triggerSkill: (sk) => {
    if (inGame && !activeModal) GameBattle.triggerSkill(sk, getBattleCallbacks());
  },
  triggerDash: triggerDashInput,
  onAimMove: (pt) => {
    aimScreenPoint = pt;
    aimActive = true;
    syncAimWorld();
  },
  onAimLeave: () => {
    aimActive = false;
  },
  onWorldAttackStart: (pt) => {
    aimScreenPoint = pt;
    aimActive = true;
    syncAimWorld();
    mouseAttackHeld = true;
    GameBattle.performBasicAttack(getBattleCallbacks());
  },
  onWorldAttackEnd: () => {
    mouseAttackHeld = false;
  },
  onWorldDash: (pt) => {
    aimScreenPoint = pt;
    aimActive = true;
    syncAimWorld();
    triggerDashInput();
  },
};

function getSharedState() {
  return {
    inGame,
    session,
    effectiveStats,
    players,
    myKey,
    onlineCount: players.size,
    playerHP,
    playerMaxHP,
    playerExp,
    playerGold,
    playerCash,
    itemCatalog,
    unlockedItems,
    weaponCatalog,
    unlockedWeapons,
    equipped,
    unlockedSkills,
    equippedSkills,
    targetSkillSlot,
    wardrobeTab,
    confirmBuyId,
    modalNotice,
    activeModal,
    activeNpc,
    returnTownCd,
    returnTownCdMax: RETURN_TOWN_CD_MAX,
    skillDefs: GameBattle.getSkillDefs(),
    isMuted,
    volMain,
    volBattle,
    volSfx,
    drawSize: DRAW_SIZE,
    mapData,
    camera,
    monsters: GameBattle.getMonsters(),
    playerFlashTimer: GameBattle.getPlayerFlashTimer(),
    weaponState: GameBattle.getWeaponState(),
    dashState: GameBattle.getDashState(),
    cooldowns: GameBattle.getCooldowns(),
    comboInfo: GameBattle.getComboInfo(),
    screenShake: GameBattle.getScreenShake(),
    aimPoint,
    aimActive,
  };
}

GameUI.bindCanvasEvents(canvas, getSharedState, uiActions);
window.addEventListener("blur", () => {
  mouseAttackHeld = false;
  Object.keys(keys).forEach((k) => {
    keys[k] = false;
  });
});
// อ่านตำแหน่งปุ่มจริง (e.code) ปุ่มเดินและเลขสกิลจึงใช้ได้แม้เป็นแป้นไทย
function keyName(e) {
  const m = /^(?:Key([A-Z])|(?:Digit|Numpad)([0-9]))$/.exec(e.code);
  return m ? (m[1] || m[2]).toLowerCase() : e.key.toLowerCase();
}
window.addEventListener("keydown", (e) => {
  const k = keyName(e);
  keys[k] = true;
  if (!inGame) return;
  if (e.key === "Escape") {
    if (activeModal) closeModals();
    return;
  }
  if (k === "c" && !e.repeat) {
    toggleModal("char");
    return;
  }
  if (k === "m" && !e.repeat) {
    toggleModal("worldmap");
    return;
  }
  if (k === "o" && !e.repeat) {
    toggleModal("settings");
    return;
  }
  if (k === "b" && !e.repeat && !activeModal) {
    triggerReturnTown();
    return;
  }
  if (k === "e" && !e.repeat && !activeModal) {
    const npc = getNearestNpc(145);
    if (npc) {
      activeNpc = npc;
      activeModal = "npc";
      mouseAttackHeld = false;
      return;
    }
  }
  if (activeModal) return;
  if (e.key === " ") {
    e.preventDefault();
    if (!e.repeat) GameBattle.performBasicAttack(getBattleCallbacks());
    return;
  }
  if (e.key === "Shift" && !e.repeat) {
    triggerDashInput();
    return;
  }
  const idx = parseInt(k, 10) - 1;
  if (idx === 0 && !e.repeat) GameBattle.performBasicAttack(getBattleCallbacks());
  else if ((idx === 1 || idx === 2) && !e.repeat && equippedSkills[idx]) {
    const sk = GameBattle.getSkillById(equippedSkills[idx]);
    if (sk) GameBattle.triggerSkill(sk, getBattleCallbacks());
  }
});
window.addEventListener("keyup", (e) => {
  keys[keyName(e)] = false;
});

function getDirection(dx, dy, fb) {
  if (dx === 0 && dy === 0) return fb;
  if (dx > 0 && dy === 0) return "east";
  if (dx < 0 && dy === 0) return "west";
  if (dx === 0 && dy > 0) return "south";
  if (dx === 0 && dy < 0) return "north";
  if (dx > 0 && dy > 0) return "south-east";
  if (dx < 0 && dy > 0) return "south-west";
  if (dx > 0 && dy < 0) return "north-east";
  return "north-west";
}
function closeActiveSocket() {
  const old = ws;
  ws = null;
  if (old) old.close();
}

function leaveGame(message = "") {
  inGame = false;
  mouseAttackHeld = false;
  closeModals();
  playTrack(null);
  GameBattle.clear();
  GameRenderer.clearMapCache();
  exitFullscreen();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  closeActiveSocket();
  players.clear();
  document.getElementById("gameScreen").classList.add("hidden");
  document.getElementById("authScreen").classList.remove("hidden");
  setMsg(message);
}
async function doLogout() {
  const token = session?.token;
  leaveGame();
  session = null;
  if (!token) return;
  try {
    await fetch(`${SERVER_URL}/api/logout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
  } catch (e) {}
}

// เซิร์ฟเวอร์ส่งมาตอนเข้าเกมและทุกครั้งที่วาป
function applyMap(msg) {
  mapData = { ...msg.map, npcs: Array.isArray(msg.npcs) ? msg.npcs : [] };
  if (typeof msg.town_cd === "number") returnTownCd = Math.max(0, msg.town_cd);
  closeModals();
  mouseAttackHeld = false;
  window.GameDungeon.onMap(mapData);
  GameBattle.clear();
  GameBattle.resetField(mapData.width, mapData.height);
  players.clear();
  const me = { handle: myHandle, x: msg.x, y: msg.y, dir: msg.dir || "south", is_moving: false, equipped: { ...equipped }, walkFrame: 0, animTimer: 0 };
  players.set(myKey, me);
  document.getElementById("authScreen").classList.add("hidden");
  document.getElementById("gameScreen").classList.remove("hidden");
  fitGameCanvas();
  clearTimeout(mapRebuildTimer);
  GameRenderer.prepareMap(mapData, renderScale);
  camera.w = VIEW_W;
  camera.h = VIEW_H;
  camera.x = Math.max(0, Math.min(mapData.width - VIEW_W, me.x + DRAW_SIZE / 2 - VIEW_W / 2));
  camera.y = Math.max(0, Math.min(mapData.height - VIEW_H, me.y + DRAW_SIZE / 2 - VIEW_H / 2));
  syncAimWorld();
  playTrack(mapData.safe ? "main" : "battle");
  showModalNotice(mapData.name, false);
  lastSentMoving = false;
  lastSentDir = "";
  if (!inGame) {
    inGame = true;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }
}

async function enterGame() {
  if (!session) return;
  enterFullscreen();
  myHandle = session.handle;
  myKey = myHandle.toLowerCase();
  modalNotice = null;
  closeActiveSocket();
  await loadItemsCatalog();
  await loadWeaponsCatalog();
  await GameBattle.loadData(SERVER_URL);

  const sock = new WebSocket(`${WS_URL}/ws?token=${encodeURIComponent(session.token)}`);
  ws = sock;
  sock.binaryType = "arraybuffer";
  sock.onmessage = (e) => {
    if (ws !== sock) return;
    const msg = typeof e.data === "string" ? JSON.parse(e.data) : GameNet.decode(e.data, GameBattle.getMonsterDefs());
    if (msg.type === "map") applyMap(msg);
    else if (window.GameDungeon.handle(msg, (o) => sock.send(JSON.stringify(o)), (t) => showModalNotice(t, false))) return;
    else if (msg.type === "error") leaveGame("บัญชีนี้กำลังออนไลน์อยู่แล้ว");
    else if (msg.type === "npc_error") showModalNotice(msg.error || "วาร์ปไม่สำเร็จ", true);
    else if (msg.type === "town_cd") {
      returnTownCd = Math.max(0, Number(msg.remaining) || 0);
      if (msg.error) showModalNotice(msg.error, true);
    } else if (!players.get(myKey)) return;
    else if (msg.type === "state") {
      GameBattle.applyServer(msg.monsters);
      const s = msg.me;
      GameBattle.hurtPlayer(players.get(myKey), DRAW_SIZE, s.taken);
      if (s.level > session.level) GameBattle.triggerLevelUpVfx(players.get(myKey), DRAW_SIZE, s.level);
      session.level = s.level;
      [playerHP, playerMaxHP, playerExp, playerCash, playerGold, effectiveStats] = [s.hp, s.max_hp, s.exp, s.cash, s.gold ?? 0, s.effective_stats];
    } else if (msg.type === "hits") GameBattle.applyHits(msg.hits || []);
    else if (msg.type === "chat") {
      const ex = players.get(msg.handle.toLowerCase());
      if (ex) ex.chat = { text: msg.text, until: performance.now() + 5000 };
      if (typeof window.addChatHistory === "function") window.addChatHistory(msg.handle, msg.text);
    }
    else if (msg.type === "pos") Object.assign(players.get(myKey), { x: msg.x, y: msg.y });
    else if (msg.type === "act") {
      const ex = [...players.values()].find((p) => p.pid === msg.pid);
      if (ex) GameBattle.remoteAct(ex, msg, { weaponCatalog, drawSize: DRAW_SIZE });
    } else if (msg.type === "peer") {
      const ex = [...players.values()].find((p) => p.pid === msg.pid);
      if (ex) Object.assign(ex, { fx: ex.x, fy: ex.y, tx: msg.x, ty: msg.y, lt: 0, dir: msg.dir, is_moving: msg.is_moving, aim: msg.aim });
    } else if (msg.type === "snapshot" && msg.players) msg.players.forEach((p) => players.set(p.handle.toLowerCase(), { ...p, walkFrame: 0, animTimer: 0 }));
    else if (msg.type === "join" && msg.player) players.set(msg.player.handle.toLowerCase(), { ...msg.player, walkFrame: 0, animTimer: 0 });
    else if (msg.type === "equip" && msg.handle && msg.equipped) {
      const ex = players.get(msg.handle.toLowerCase());
      if (ex) ex.equipped = msg.equipped;
    } else if (msg.type === "leave" && msg.handle) players.delete(msg.handle.toLowerCase());
  };
  sock.onclose = () => {
    if (ws === sock) leaveGame("การเชื่อมต่อหลุด กรุณาเข้าสู่เกมใหม่");
  };
}

let lastSendTime = 0,
  lastSentMoving = false,
  lastSentDir = "";
let lastSentAim = 0;
function sendMoveIfOnline(me, force = false) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const aim = GameBattle.getWeaponState().aimAngle,
    packed = GameNet.packAim(aim);
  const now = performance.now(),
    changed = me.is_moving !== lastSentMoving || me.dir !== lastSentDir;
  if (force || (me.is_moving && now - lastSendTime >= 50) || changed || (packed !== lastSentAim && now - lastSendTime >= 60)) {
    lastSentAim = packed;
    ws.send(GameNet.encodeMove(me, aim));
    lastSendTime = now;
    lastSentMoving = me.is_moving;
    lastSentDir = me.dir;
  }
}

function update(dt) {
  if (returnTownCd > 0) returnTownCd = Math.max(0, returnTownCd - dt);
  if (modalNotice) {
    modalNotice.timer -= dt;
    if (modalNotice.timer <= 0) modalNotice = null;
  }
  const me = players.get(myKey);
  if (me && !activeModal) {
    const speed = BASE_WALK_SPEED * Math.max(0.5, Math.min(2.5, (effectiveStats?.speed || 100) / 100));
    let { dx, dy } = getMoveVector();
    if (dx !== 0 && dy !== 0) {
      dx *= 0.7071;
      dy *= 0.7071;
    }
    me.is_moving = dx !== 0 || dy !== 0;
    if (me.is_moving) {
      me.dir = getDirection(Math.sign(dx), Math.sign(dy), me.dir);
      const nx = Math.max(0, Math.min(mapData.width - DRAW_SIZE, me.x + dx * speed * dt));
      const ny = Math.max(0, Math.min(mapData.height - DRAW_SIZE, me.y + dy * speed * dt));
      if (canStandAt(nx, me.y)) me.x = nx;
      if (canStandAt(me.x, ny)) me.y = ny;
    }
    sendMoveIfOnline(me);
  } else if (me) me.is_moving = false;

  GameBattle.update(dt, { ...getBattleCallbacks(), canvasW: mapData.width, canvasH: mapData.height, activeModal });

  if (me) {
    const tx = Math.max(0, Math.min(mapData.width - VIEW_W, me.x + DRAW_SIZE / 2 - VIEW_W / 2));
    const ty = Math.max(0, Math.min(mapData.height - VIEW_H, me.y + DRAW_SIZE / 2 - VIEW_H / 2));
    const camLerp = 1 - Math.pow(0.0004, dt);
    camera.x += (tx - camera.x) * camLerp;
    camera.y += (ty - camera.y) * camLerp;
    syncAimWorld();
  }

  players.forEach((p, key) => {
    if (key !== myKey) {
      if (p.tx !== undefined) {
        p.lt = Math.min(1, p.lt + dt / 0.09);
        const k = Math.hypot(p.tx - p.fx, p.ty - p.fy) > 300 ? 1 : p.lt;
        p.x = p.fx + (p.tx - p.fx) * k;
        p.y = p.fy + (p.ty - p.fy) * k;
      }
      GameBattle.updateRemote(p, dt);
    }
    if (p.is_moving) {
      // ตัวเราเอง: ขาซอยเร็ว/ช้าตามค่า speed
      const pace = key === myKey ? Math.max(0.5, Math.min(2.5, (effectiveStats?.speed || 100) / 100)) : 1;
      p.animTimer += dt * pace;
      if (p.animTimer >= WALK_FRAME_TIME) {
        p.animTimer -= WALK_FRAME_TIME;
        p.walkFrame = (p.walkFrame + 1) % window.SpriteClothes.WALK_STEPS.length;
      }
    } else {
      p.walkFrame = 0;
      p.animTimer = 0;
    }
  });
}

function render() {
  const st = getSharedState();
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  GameRenderer.drawWorld(ctx, canvas, {
    ...st,
    mapData,
    monsters: GameBattle.getMonsters(),
    projectiles: GameBattle.getProjectiles(),
    slashArcs: GameBattle.getSlashArcs(),
    particles: GameBattle.getParticles(),
    afterimages: GameBattle.getAfterimages(),
    lootOrbs: GameBattle.getLootOrbs(),
    vfxList: GameBattle.getVfxList(),
    floatingTexts: GameBattle.getFloatingTexts(),
  });
  GameUI.renderOverlay(ctx, canvas, st, uiActions);
}

function loop(now) {
  if (!inGame) return;
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  update(dt);
  render();
  rafId = requestAnimationFrame(loop);
}