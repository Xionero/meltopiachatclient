// main.js

const SERVER_URL = "https://meltopiachatproject.onrender.com";
const WS_URL = "wss://meltopiachatproject.onrender.com";

// มือถือ: จอกว้างขึ้นตามสัดส่วนเครื่อง (1280-1600) / PC: 1280 เท่าเดิม
window.IS_MOBILE_UI = matchMedia("(pointer: coarse)").matches || location.search.includes("mobile=1");
let VIEW_W = 1280;
// >>> ปรับตรงนี้: ระยะ UI มือถือห่างจากขอบซ้าย/ขวาจอเกม (0 = ชิดขอบ, เลขมาก = ลึกเข้ามา)
// ลองค่าเร็ว ๆ ได้โดยเติม ?inset=60 ท้าย URL
window.HUD_INSET = Number(new URLSearchParams(location.search).get("inset") ?? 70);
const VIEW_H = 720;
const SPRITE_SIZE = 48;
const SCALE = 1.75;
const DRAW_SIZE = Math.round(SPRITE_SIZE * SCALE);
const BASE_WALK_SPEED = 220;
const WALK_FRAME_TIME = 0.1;


let itemCatalog = [],
  unlockedItems = [],
  weaponCatalog = [],
  unlockedWeapons = [],
  playerCash = 0;
let equipped = {
  hair: "basic_female",
  hair_color: "#3a3845",
  clothes: "school_f",
  weapon: "bamboo_sword",
  eye_style: "normal",
  eye_color: "#4a3728",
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

let lastPosSync = 0;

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


async function flushProgressToServer() {
  if (!session) return;
  const me = players.get(myKey);
  const body = {
    token: session.token,
    map_id: mapData.id,
    x: me ? Math.round(me.x) : undefined,
    y: me ? Math.round(me.y) : undefined,
    dir: me ? me.dir : undefined,
  };
  try {
    const res = await fetch(`${SERVER_URL}/api/sync_progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.level) session.level = data.level;
    if (data.exp !== undefined) playerExp = data.exp;
    if (data.cash !== undefined) playerCash = data.cash;
    if (data.max_hp) playerMaxHP = data.max_hp;
    if (data.effective_stats) effectiveStats = data.effective_stats;
  } catch (e) {}
}

window.addEventListener("beforeunload", () => {
  if (!session || !inGame) return;
  const me = players.get(myKey);
  const payload = JSON.stringify({
    token: session.token,
    map_id: mapData.id,
    x: me ? Math.round(me.x) : 0,
    y: me ? Math.round(me.y) : 0,
    dir: me ? me.dir : "south",
  });
  navigator.sendBeacon(`${SERVER_URL}/api/sync_progress`, new Blob([payload], { type: "application/json" }));
});

async function saveEquippedSkillsToServer(newSlots, okMessage) {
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
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock_skill`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, skill_id: sk.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ซื้อสกิลไม่สำเร็จ", true);
    playerCash = data.cash;
    unlockedSkills = data.unlocked_skills || ["basic"];
    const ns = [...equippedSkills],
      slot = !ns[1] ? 1 : !ns[2] ? 2 : targetSkillSlot;
    ns[slot] = sk.id;
    await saveEquippedSkillsToServer(ns, `ซื้อ ${sk.name} และใส่ลงช่อง ${slot + 1} แล้ว! (-${sk.price} Cash)`);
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
  if (confirmBuyId === sk.id) unlockSkillOnServer(sk);
  else {
    confirmBuyId = sk.id;
    showModalNotice(`คลิก "${sk.name}" อีกครั้งเพื่อซื้อ (${sk.price} Cash)`, false);
  }
}

async function loadItemsCatalog() {
  try {
    const res = await fetch(`${SERVER_URL}/api/items`);
    if (res.ok) itemCatalog = await res.json();
  } catch (e) {}
  if (!itemCatalog.some((x) => x.slot === "hair" && x.id === equipped.hair)) equipped.hair = "basic_female";
  if (!itemCatalog.some((x) => x.slot === "clothes" && x.id === equipped.clothes)) equipped.clothes = "penguin_hoodie";
}

async function loadWeaponsCatalog() {
  try {
    const res = await fetch(`${SERVER_URL}/api/weapons`);
    if (res.ok) weaponCatalog = await res.json();
  } catch (e) {}
}

async function equipItem(slot, itemId) {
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
  c = (c || "").toLowerCase();
  equipped = { ...equipped, hair_color: c };
  const me = players.get(myKey);
  if (me) me.equipped = { ...equipped };
}
async function saveHairColor(c) {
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
function previewEyeColor(c) {
  c = (c || "").toLowerCase();
  equipped = { ...equipped, eye_color: c };
  const me = players.get(myKey);
  if (me) me.equipped = { ...equipped };
}
async function saveEyeColor(c) {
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
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, item_id: item.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ปลดล็อกไม่สำเร็จ", true);
    playerCash = data.cash;
    unlockedItems = data.unlocked || [];
    showModalNotice(`ปลดล็อก ${item.name} สำเร็จ! (-${item.price} Cash)`, false);
    await equipItem(item.slot, item.id);
  } catch (e) {
    confirmBuyId = null;
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}
async function unlockWeapon(wp) {
  if (!session) return;
  try {
    const res = await fetch(`${SERVER_URL}/api/unlock_weapon`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token, weapon_id: wp.id }) });
    const data = await res.json();
    confirmBuyId = null;
    if (!res.ok) return showModalNotice(data.error || "ซื้ออาวุธไม่สำเร็จ", true);
    playerCash = data.cash;
    unlockedWeapons = data.unlocked_weapons || [];
    showModalNotice(`ซื้อ ${wp.name} สำเร็จ! (-${wp.price} Cash)`, false);
    await equipItem("weapon", wp.id);
  } catch (e) {
    confirmBuyId = null;
    showModalNotice("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", true);
  }
}

function clickWardrobeItem(item, unlocked, worn) {
  if (worn) return equipItem(item.slot, "");
  if (unlocked) return equipItem(item.slot, item.id);
  if (confirmBuyId === item.id) unlockItem(item);
  else {
    confirmBuyId = item.id;
    showModalNotice(`คลิก "${item.name}" อีกครั้งเพื่อซื้อ (${item.price} Cash)`, false);
  }
}
function clickWeaponCard(wp, unlocked, worn) {
  if (worn) return equipItem("weapon", "");
  if (unlocked) return equipItem("weapon", wp.id);
  if (confirmBuyId === wp.id) unlockWeapon(wp);
  else {
    confirmBuyId = wp.id;
    showModalNotice(`คลิก "${wp.name}" อีกครั้งเพื่อซื้อ (${wp.price} Cash)`, false);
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
  if (!isMuted && inGame) playTrack(currentMode === "online" ? "battle" : "main");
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
  activeModal = activeModal === name ? null : name;
  confirmBuyId = null;
  if (activeModal) mouseAttackHeld = false;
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
  currentMode = "local",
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
  document.getElementById("pinResult").style.display = "none";
  setMsg("");
}
async function doRegister() {
  const handle = document.getElementById("regHandle").value.trim();
  setMsg("");
  try {
    const res = await fetch(`${SERVER_URL}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handle }) });
    const data = await res.json();
    if (!res.ok) return setMsg(data.error || "สมัครไม่สำเร็จ");
    lastRegHandle = data.handle;
    lastRegPin = data.pin;
    document.getElementById("pinValue").textContent = data.pin;
    document.getElementById("pinResult").style.display = "block";
    setMsg(`สมัครสำเร็จ! รับเงินตั้งต้น ${data.cash} Cash`, false);
  } catch (e) {
    setMsg("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
  }
}
function useRegisteredAccount() {
  document.getElementById("loginHandle").value = lastRegHandle;
  document.getElementById("loginPin").value = lastRegPin;
  showRegister(false);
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
    playerCash = data.cash ?? 0;
    unlockedItems = Array.isArray(data.unlocked) ? data.unlocked : ["crew_cut", "basic_female", "hime_cut", "school_m", "school_f"];
    unlockedWeapons = Array.isArray(data.unlocked_weapons) ? data.unlocked_weapons : ["bamboo_sword", "basic_staff", "wood_bow"];
    equipped = { hair: "crew_cut", hair_color: "", clothes: "school_m", weapon: "", ...(data.equipped || {}) };
    if (!equipped.weapon) equipped.weapon = "bamboo_sword";
    unlockedSkills = Array.isArray(data.unlocked_skills) ? data.unlocked_skills : ["basic"];
    equippedSkills = Array.isArray(data.equipped_skills) && data.equipped_skills.length === 3 ? data.equipped_skills.map((x) => x || null) : ["basic", null, null];
    targetSkillSlot = 1;
    await enterGame("local");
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
document.getElementById("regHandle").addEventListener("keydown", (e) => {
  if (e.key === "Enter") doRegister();
});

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
  manualClose = false,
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
    view: camera,
    onFacePlayer: (p) => sendMoveIfOnline(p, true),
    send: (msg) => {
      if (currentMode === "online" && ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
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
  switchMode,
  doLogout,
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
  tryClickNpc,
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
    currentMode,
    players,
    myKey,
    onlineCount: players.size,
    playerHP,
    playerMaxHP,
    playerExp,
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
  if (k === "o" && !e.repeat) {
    toggleModal("settings");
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
  if (ws) {
    manualClose = true;
    ws.close();
    ws = null;
  }
}

async function switchMode(mode) {
  if (!session || (inGame && currentMode === mode)) return;
  await flushProgressToServer();
  inGame = false;
  mouseAttackHeld = false;
  closeModals();
  GameBattle.clear();
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  closeActiveSocket();
  players.clear();
  await enterGame(mode);
}
async function doLogout() {
  await flushProgressToServer();
  inGame = false;
  mouseAttackHeld = false;
  closeModals();
  playTrack(null);
  GameBattle.clear();
  GameRenderer.clearMapCache();
  exitFullscreen();
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  closeActiveSocket();
  players.clear();
  if (session?.token) {
    try {
      await fetch(`${SERVER_URL}/api/logout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: session.token }) });
    } catch (e) {}
  }
  session = null;
  document.getElementById("gameScreen").classList.add("hidden");
  document.getElementById("authScreen").classList.remove("hidden");
  setMsg("");
}

async function enterGame(mode) {
  if (!session) return;
  currentMode = mode;
  myHandle = session.handle;
  myKey = myHandle.toLowerCase();
  players.clear();
  closeModals();
  modalNotice = null;
  mouseAttackHeld = false;
  closeActiveSocket();
  const targetMapId = mode === "online" ? "online_field" : "town";
  try {
    const mr = await fetch(`${SERVER_URL}/api/map?id=${encodeURIComponent(targetMapId)}`);
    mapData = mr.ok ? await mr.json() : { ...mapData, id: targetMapId };
  } catch (e) {
    mapData = { ...mapData, id: targetMapId };
  }

  const minW = targetMapId === "online_field" ? 3840 : 2560,
    minH = targetMapId === "online_field" ? 2160 : 1440;
  if (!mapData.width || mapData.width < minW) mapData.width = minW;
  if (!mapData.height || mapData.height < minH) mapData.height = minH;

  await loadItemsCatalog();
  await loadWeaponsCatalog();
  await GameBattle.loadData(SERVER_URL);
  fitGameCanvas();
  clearTimeout(mapRebuildTimer);
  await GameRenderer.prepareMap(mapData, renderScale);
  enterFullscreen();

  let spawnX = targetMapId === "online_field" ? 1878 : 1238;
  let spawnY = targetMapId === "online_field" ? 1080 : 780;
  if (targetMapId === "town" && session.map_id === "town" && session.x > 0 && session.y > 0) {
    const sx = Math.max(0, Math.min(mapData.width - DRAW_SIZE, session.x));
    const sy = Math.max(0, Math.min(mapData.height - DRAW_SIZE, session.y));
    if (canStandAt(sx, sy)) {
      spawnX = sx;
      spawnY = sy;
    }
  }
  if (!canStandAt(spawnX, spawnY)) {
    spawnX = targetMapId === "online_field" ? 1878 : 1238;
    spawnY = targetMapId === "online_field" ? 1120 : 810;
  }

  const meObj = { handle: myHandle, x: spawnX, y: spawnY, dir: session.dir || "south", is_moving: false, equipped: { ...equipped }, walkFrame: 0, animTimer: 0 };
  players.set(myKey, meObj);

  camera.w = VIEW_W;
  camera.h = VIEW_H;
  camera.x = Math.max(0, Math.min(mapData.width - VIEW_W, meObj.x + DRAW_SIZE / 2 - VIEW_W / 2));
  camera.y = Math.max(0, Math.min(mapData.height - VIEW_H, meObj.y + DRAW_SIZE / 2 - VIEW_H / 2));
  syncAimWorld();

  if (mapData.id === "online_field") {
    GameBattle.resetField(mapData.width, mapData.height, { x: meObj.x + DRAW_SIZE / 2, y: meObj.y + DRAW_SIZE / 2 });
    playTrack("battle");
  } else {
    GameBattle.clear();
    playTrack("main");
  }

  document.getElementById("authScreen").classList.add("hidden");
  document.getElementById("gameScreen").classList.remove("hidden");
  if (mode === "online") {
    manualClose = false;
    ws = new WebSocket(`${WS_URL}/ws?token=${encodeURIComponent(session.token)}`);
    ws.binaryType = "arraybuffer";
    ws.onmessage = (e) => {
      const msg = typeof e.data === "string" ? JSON.parse(e.data) : GameNet.decode(e.data, GameBattle.getMonsterDefs());
      if (msg.type === "state") {
        GameBattle.applyServer(msg.monsters);
        const s = msg.me;
        GameBattle.hurtPlayer(players.get(myKey), DRAW_SIZE, s.taken);
        if (s.level > session.level) GameBattle.triggerLevelUpVfx(players.get(myKey), DRAW_SIZE, s.level);
        session.level = s.level;
        [playerHP, playerMaxHP, playerExp, playerCash, effectiveStats] = [s.hp, s.max_hp, s.exp, s.cash, s.effective_stats];
      } else if (msg.type === "hits") GameBattle.applyHits(msg.hits || []);
      else if (msg.type === "pos") Object.assign(players.get(myKey), { x: msg.x, y: msg.y });
      else if (msg.type === "act") {
        const ex = [...players.values()].find((p) => p.pid === msg.pid);
        if (ex) GameBattle.remoteAct(ex, msg, { weaponCatalog, drawSize: DRAW_SIZE });
      }
      else if (msg.type === "peer") {
        const ex = [...players.values()].find((p) => p.pid === msg.pid);
        // เก็บเป้าหมายไว้ แล้วค่อย ๆ เลื่อนไปใน update() จะได้ไม่กระตุก
        if (ex) Object.assign(ex, { fx: ex.x, fy: ex.y, tx: msg.x, ty: msg.y, lt: 0, dir: msg.dir, is_moving: msg.is_moving, aim: msg.aim });
      }
      else if (msg.type === "snapshot" && msg.players) msg.players.forEach((p) => players.set(p.handle.toLowerCase(), { ...p, walkFrame: 0, animTimer: 0 }));
      else if (msg.type === "join" && msg.player) players.set(msg.player.handle.toLowerCase(), { ...msg.player, walkFrame: 0, animTimer: 0 });
      else if (msg.type === "equip" && msg.handle && msg.equipped) {
        const ex = players.get(msg.handle.toLowerCase());
        if (ex) ex.equipped = msg.equipped;
      } else if (msg.type === "leave" && msg.handle) players.delete(msg.handle.toLowerCase());
    };
    ws.onclose = () => {
      if (manualClose) {
        manualClose = false;
        return;
      }
      alert("การเชื่อมต่อออนไลน์หลุด กำลังกลับเข้าเมือง");
      switchMode("local");
    };
  }

  lastSentMoving = false;
  lastSentDir = "";
  lastPosSync = performance.now();
  inGame = true;
  lastFrameTime = performance.now();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

let lastSendTime = 0,
  lastSentMoving = false,
  lastSentDir = "";
let lastSentAim = 0;
function sendMoveIfOnline(me, force = false) {
  if (currentMode !== "online" || !ws || ws.readyState !== WebSocket.OPEN) return;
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
      if (currentMode === "local" && performance.now() - lastPosSync > 4000) {
        lastPosSync = performance.now();
        flushProgressToServer();
      }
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
      p.animTimer += dt;
      if (p.animTimer >= WALK_FRAME_TIME) {
        p.animTimer -= WALK_FRAME_TIME;
        p.walkFrame = (p.walkFrame + 1) % 8;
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