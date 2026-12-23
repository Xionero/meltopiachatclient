// โปรโตคอล binary (little-endian) ต้องตรงกับ server/net.go
window.GameNet = (function () {
  const DIRS = ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"];
  const STATES = ["wander", "chase", "windup"];

  const packAim = (a) => Math.round((a / (Math.PI * 2)) * 256) & 255;

  function encodeMove(p, aim) {
    const v = new DataView(new ArrayBuffer(7));
    v.setUint8(0, 1);
    v.setUint16(1, Math.max(0, Math.round(p.x)), true);
    v.setUint16(3, Math.max(0, Math.round(p.y)), true);
    v.setUint8(5, Math.max(0, DIRS.indexOf(p.dir)) | (p.is_moving ? 0x80 : 0));
    v.setUint8(6, packAim(aim));
    return v.buffer;
  }

  // แปลง binary กลับเป็น object รูปแบบเดียวกับ JSON
  function decode(buf, monsterDefs) {
    const v = new DataView(buf);
    let o = 0;
    const u8 = () => v.getUint8(o++);
    const i8 = () => v.getInt8(o++);
    const u16 = () => ((o += 2), v.getUint16(o - 2, true));
    const u32 = () => ((o += 4), v.getUint32(o - 4, true));
    const pos = () => {
      const x = u16(), y = u16(), f = u8();
      return { x, y, dir: DIRS[f & 0x7f], is_moving: !!(f & 0x80), aim: (u8() / 256) * Math.PI * 2 };
    };
    const type = u8();
    if (type === 2) return { type: "peer", pid: u16(), ...pos() };
    if (type === 3) return { type: "pos", ...pos() };
    const monsters = Array.from({ length: u8() }, () => ({
      uid: u16(), id: monsterDefs[u8()]?.id, hp: u16(), x: u16(), y: u16(),
      vx: i8(), vy: i8(), state: STATES[u8()], timer: u8() / 100, slow: u8() / 10, wx: u16(), wy: u16(),
    }));
    const me = { hp: u16(), max_hp: u16(), level: u16(), taken: u16() };
    me.effective_stats = { atk: u16(), magic: u16(), def: u16(), mdef: u16(), speed: u16(), cast: u16() };
    me.exp = u32();
    me.cash = u32();
    me.gold = u32();
    return { type: "state", monsters, me };
  }

  return { encodeMove, decode, packAim };
})();