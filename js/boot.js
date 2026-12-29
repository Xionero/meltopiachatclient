// โหลด JSON ทั้งหมดใน data/ เข้า window.GameData ก่อน แล้วค่อยโหลดสคริปต์เกมตามลำดับ
(async function () {
  const V = "109";
  const load = async (path) => {
    const res = await fetch(`data/${path}.json?v=${V}`);
    if (!res.ok) throw new Error(`โหลด data/${path}.json ไม่ได้ (${res.status})`);
    return res.json();
  };
  try {
    const [character, outfits, monsters, skills, weapons, bodyArt, hairArt, faces] = await Promise.all(
      ["character", "outfits", "monsters", "skills", "weapons", "body", "hair_art", "faces"].map(load)
    );
    const data = { ...character, ...skills, outfits, monsters, weapons, bodyArt, hairArt, faces };
    window.GameData = data;
    for (const name of ["base","hair","clothes","chibi","weapons","monsters","skills","thai","portal","crosshair","map","dungeon","pets","renderer","ui_canvas","battle","net","main"]) {
      const el = document.createElement("script");
      el.src = `js/${name}.js?v=${V}`;
      el.async = false;
      document.body.appendChild(el);
    }
  } catch (err) {
    console.error(err);
    document.getElementById("authMsg").textContent = err.message;
    document.getElementById("authMsg").className = "msg err";
  }
})();
