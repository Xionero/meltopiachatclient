// โหลด JSON ทั้งหมดใน data/ เข้า window.GameData ก่อน แล้วค่อยโหลดสคริปต์เกมตามลำดับ
(async function () {
  const V = "51";
  const load = async (path) => {
    const res = await fetch(`data/${path}.json?v=${V}`);
    if (!res.ok) throw new Error(`โหลด data/${path}.json ไม่ได้ (${res.status})`);
    return res.json();
  };
  try {
    const manifest = await load("manifest");
    const data = {};
    await Promise.all(Object.entries(manifest).map(async ([key, entry]) => {
      if (entry.file) { data[key] = await load(entry.file); return; }
      const list = await Promise.all(entry.ids.map((id) => load(`${entry.dir}/${id}`)));
      data[key] = Object.fromEntries(entry.ids.map((id, i) => [id, list[i]]));
    }));
    window.GameData = data;
    for (const name of ["sprite/base","sprite/hair","sprite/clothes","sprite/chibi","pixel/weapons","pixel/monsters","pixel/skills","pixel/map","render/renderer","ui/ui_canvas","game/battle","game/net","game/main"]) {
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
