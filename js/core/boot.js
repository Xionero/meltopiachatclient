// โหลด JSON ทั้งหมดใน data/ เข้า window.GameData ก่อน แล้วค่อยโหลดสคริปต์เกมตามลำดับ
(async function () {
  const V = "53";
  const load = async (path) => {
    const res = await fetch(`data/${path}.json?v=${V}`);
    if (!res.ok) throw new Error(`โหลด data/${path}.json ไม่ได้ (${res.status})`);
    return res.json();
  };
  try {
    const [character, hair, outfits, monsters, skills, weapons] = await Promise.all(
      ["character", "hair", "outfits", "monsters", "skills", "weapons"].map(load)
    );
    const data = { ...character, ...skills, hair, outfits, monsters, weapons };
    window.GameData = data;
    for (const name of ["sprite/base","sprite/hair","sprite/clothes","sprite/chibi","pixel/weapons","pixel/monsters","pixel/skills","pixel/thai","pixel/map","render/renderer","ui/ui_canvas","game/battle","game/net","game/main"]) {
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
