// chibi3d.js — วาดตัวละครเป็น 3D แทนสไปรต์ 2D (ถ้า Three.js / WebGL ใช้ไม่ได้ จะใช้ 2D เดิม)
// กลับไปใช้ 2D: เปิดเกมด้วย ?2d ต่อท้าย URL
(function () {
  const T = window.THREE, Sprite = window.ChibiSprite;
  if (!T || !Sprite || /[?&]2d\b/.test(location.search)) return;
  const PX = 240, VIEW = 7.4, EL = 0.3;
  let R;
  try { R = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  R.setSize(PX, PX);
  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW / 2, -VIEW / 2, 0.1, 60);
  cam.position.set(0, 1.6 + 20 * Math.sin(EL), 20 * Math.cos(EL));
  cam.lookAt(0, 1.6, 0);
  scene.add(new T.HemisphereLight(0xffffff, 0x777766, 0.75));
  const sun = new T.DirectionalLight(0xffffff, 0.45); sun.position.set(3, 6, 5); scene.add(sun);
  const grad = new T.DataTexture(new Uint8Array([150,150,150, 215,215,215, 255,255,255]), 3, 1, T.RGBFormat);
  grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true;

  const mats = new Map(), geos = new Map(), models = new Map(), frames = new Map();
  const memo = (map, k, make) => { let v = map.get(k); if (!v) map.set(k, v = make()); return v; };
  const mat = (c) => memo(mats, c, () => new T.MeshToonMaterial({ color: c, gradientMap: grad, side: T.DoubleSide }));
  const line = new T.MeshBasicMaterial({ color: "#2a1a22", side: T.BackSide });
  const ball = (r, a = 0, b = Math.PI * 2, c = 0, d = Math.PI) =>
    memo(geos, ["s", r, a, b, c, d].join(), () => new T.SphereGeometry(r, 20, 14, a, b, c, d));
  const tube = (a, b, h, s = 14) => memo(geos, ["c", a, b, h, s].join(), () => new T.CylinderGeometry(a, b, h, s));
  const cone = (r, h) => memo(geos, ["k", r, h].join(), () => new T.ConeGeometry(r, h, 8));
  function mesh(p, geo, m, pos = [0,0,0], scale, outline) {
    const o = new T.Mesh(geo, m); o.position.set(...pos); if (scale) o.scale.set(...scale);
    if (outline) { const l = new T.Mesh(geo, line); l.scale.setScalar(outline); o.add(l); }
    p.add(o); return o;
  }
  const group = (p, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); p.add(g); return g; };

  // ทรงผม: n=จำนวนหน้าม้า len=ความยาวหน้าม้า back=ความยาวผมหลัง
  const HAIR = {
    twin_blossom: { n: 7, len: .42, back: .44, tails: 1 }, night_tousle: { n: 5, len: .42, back: .36, spikes: 1 },
    hime_blossom: { n: 7, len: .42, back: .66, locks: 1 }, chestnut_twins: { n: 7, len: .42, back: .44, tails: 1 },
    ribbon_pony: { n: 6, len: .46, back: .42, pony: 1 }, slick_back: { n: 7, len: .18, back: .3 },
    wild_mane: { n: 6, len: .55, back: .66, spikes: 1, locks: 1 }, blaze_spikes: { n: 5, len: .4, back: .36, spikes: 1 },
    silver_sweep: { n: 6, len: .2, back: .34, spikes: 1 }, rose_sweep: { n: 6, len: .5, back: .4, lean: .55 },
    ash_long: { n: 6, len: .52, back: .66, part: 1, locks: 1 }, raven_parted: { n: 6, len: .48, back: .36, part: 1 },
  };
  // ชุด: กระโปรง / กางเกง / ชุดคลุมยาว
  const LOWER = { outfit_seifuku: "skirt" };

  function addHair(head, st, m) {
    mesh(head, ball(.89, 0, Math.PI * 2, 0, Math.PI * .3), m, [0,.03,0], [1.04,1,1.02], 1.03);
    mesh(head, ball(.89, Math.PI / 2 + .95, Math.PI * 2 - 1.9, Math.PI * .29, Math.PI * st.back), m, [0,.03,0], [1.04,1,1.02]);
    for (let i = 0; i < st.n; i++) {
      const u = i / (st.n - 1) - .5;
      const len = st.part ? st.len * (.45 + Math.abs(u)) : st.len - (i % 2) * .07;
      const c = mesh(group(head), cone(.23, 1), m, [0, .68 - len / 2, .77], [1, len, .42], 1.07);
      c.parent.rotation.y = u * 1.5; c.rotation.set(Math.PI - .5, 0, st.lean || 0);
    }
    if (st.spikes) for (let i = 0; i < 9; i++) {
      const a = i * .7, r = i ? .45 : 0;
      const s = mesh(head, cone(.22, .55), m, [Math.sin(a) * r, .9 - r * .25, Math.cos(a) * r - .1], null, 1.07);
      s.rotation.set(Math.cos(a) * r, 0, -Math.sin(a) * r);
    }
    for (const s of [-1, 1]) {
      if (st.locks) mesh(head, tube(.14, .11, 1.1), m, [s * .8, -.4, .3], [1,1,.7], 1.08);
      if (st.curls) for (let i = 0; i < 4; i++) mesh(head, ball(.24), m, [s * (.82 - i * .06), -.35 - (i % 2) * .1, .25 - i * .3], null, 1.06);
      if (st.tails) [.24,.27,.25,.2,.14,.08].forEach((r, i) =>
        mesh(head, ball(r), m, [s * (1.02 + Math.sin(i * .6) * .14), .28 - i * .24, -.22], [1,1.25,1], 1.07));
    }
    if (st.pony) [.3,.33,.3,.25,.18,.1].forEach((r, i) =>
      mesh(head, ball(r), m, [0, .75 - i * i * .07, -.8 - Math.sin(i * .5) * .35], [1,1.2,1], 1.07));
  }

  function build(eq) {
    const skin = mat(eq.skin_color || "#ffe7d5");
    const O = (window.GameData.outfits || {})[eq.clothes] || { shirt: "#e8e4dc", collar: "#8a8a99", cuff: "#8a8a99",
      bow: "#8a8a99", skirtA: "#4b5066", sock: "#f5f4ee", shoe: "#5a3a2e" };
    const c = (k, d) => mat(O[k] || d || "#888888");
    const lower = LOWER[eq.clothes] || "pants";
    const root = new T.Group(), legs = [], arms = [];
    for (const s of [-1, 1]) {
      const leg = group(root, s * .22, .85, 0); legs.push(leg);
      mesh(leg, tube(.14, .13, .45), lower === "pants" ? c("skirtA") : skin, [0,-.22,0]);
      mesh(leg, tube(.145, .14, .3), lower === "pants" ? c("skirtA") : c("sock"), [0,-.56,0], null, 1.08);
      mesh(leg, ball(.18), c("shoe"), [0,-.74,.06], [1,.65,1.35], 1.08);
    }
    const up = group(root);
    mesh(up, tube(.3, .4, .62), c("shirt"), [0,1.18,0], null, 1.05);
    if (lower === "skirt") mesh(up, tube(.4, .64, .38), c("skirtA"), [0,.84,0], null, 1.04);
    else if (lower === "robe") mesh(up, tube(.4, .66, .7), c("skirtA"), [0,.68,0], null, 1.04);
    else mesh(up, tube(.4, .38, .22), c("skirtA"), [0,.87,0], null, 1.04);
    mesh(up, tube(.23, .39, .18), c("collar"), [0,1.42,0]);
    mesh(up, ball(.09), c("bow"), [0,1.3,.37], [1.4,1,.7]);
    for (const s of [-1, 1]) {
      const arm = group(up, s * .36, 1.38, 0); arm.rotation.z = s * .28; arms.push(arm);
      mesh(arm, tube(.11, .12, .3), c("shirt"), [0,-.12,0], null, 1.1);
      mesh(arm, tube(.09, .09, .12), c("cuff"), [0,-.3,0]);
      mesh(arm, tube(.085, .075, .24), skin, [0,-.43,0]);
      mesh(arm, ball(.11), skin, [0,-.58,0], null, 1.12);
    }
    const head = group(up, 0, 2.22, 0);
    mesh(head, ball(.82), skin, [0,0,0], [1.04,.96,1], 1.035);
    for (const s of [-1, 1]) {
      mesh(head, ball(.15), skin, [s * .84,-.12,0], [.6,1,.8], 1.1);
      const e = group(head); e.rotation.set(.12, s * .38, 0);
      mesh(e, ball(.15), mat("#2a1a22"), [0,0,.795], [.85,1.15,.25]);
      mesh(e, ball(.11), mat(eq.eye_color || "#f05252"), [0,-.025,.825], [.85,1.1,.25]);
      mesh(e, ball(.038), mat("#ffffff"), [.035,.065,.862]);
    }
    const mouth = group(head); mouth.rotation.x = .4;
    mesh(mouth, ball(.05), mat("#2a1a22"), [0,0,.81], [1.3,.45,.3]);
    if (HAIR[eq.hair]) addHair(head, HAIR[eq.hair], mat(eq.hair_color || "#efedf4"));
    return { root, up, legs, arms };
  }

  const YAW = { south: 0, "south-east": 1, east: 2, "north-east": 3, north: 4, "north-west": -3, west: -2, "south-west": -1 };

  function frame(eq, dir, moving, wf, hide) {
    const look = [eq.hair, eq.hair_color, eq.clothes, eq.eye_color, eq.skin_color].join("|");
    const step = moving ? wf % 8 : 0;
    const key = [look, dir, moving ? 1 : 0, step, hide].join("|");
    let cv = frames.get(key);
    if (cv) return cv;
    if (models.size > 60) models.clear();
    const m = memo(models, look, () => build(eq));
    const p = step / 8 * Math.PI * 2, s = moving ? Math.sin(p) : 0;
    m.root.rotation.y = (YAW[dir] || 0) * Math.PI / 4;
    m.legs[0].rotation.x = s * .65; m.legs[1].rotation.x = -s * .65;
    m.arms[0].rotation.x = -s * .6; m.arms[1].rotation.x = s * .6;
    // arms[0] คือแขนขวาของตัวละคร ซ่อนไว้เพราะเกมวาดแขนถืออาวุธทับเอง
    m.arms[0].visible = hide === 0;
    m.arms[1].visible = hide < 2;
    m.up.position.y = moving ? Math.abs(Math.cos(p)) * .07 : 0;
    scene.add(m.root); R.render(scene, cam); scene.remove(m.root);
    cv = document.createElement("canvas"); cv.width = cv.height = PX;
    cv.getContext("2d").drawImage(R.domElement, 0, 0);
    if (frames.size >= 320) frames.delete(frames.keys().next().value);
    frames.set(key, cv);
    return cv;
  }

  // dx,dy,dw,dh คือกรอบเดียวกับสไปรต์ 2D เดิม ภาพ 3D กินพื้นที่ 2 เท่าของกรอบ
  function draw(ctx, dx, dy, dw, dh, o = {}, hide = 0) {
    const dir = o.dir || (o.flipLeft ? "south-west" : "south");
    const cv = frame(o.equipped || {}, dir, !!o.isMoving, o.walkFrame || 0, hide);
    const bob = !o.isMoving && o.idlePhase ? -Math.round(dh / 120) : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cv, Math.round(dx - dw / 2), Math.round(dy - dh / 2) + bob, Math.round(dw * 2), Math.round(dh * 2));
    ctx.restore();
  }

  function drawPortrait(ctx, x, y, size, eq) {
    const cv = frame(eq || {}, "south", false, 0, 0), w = PX * 2.4 / VIEW;
    ctx.drawImage(cv, PX / 2 - w / 2, PX * .416 - w / 2, w, w, x + 2, y + 2, size - 4, size - 4);
  }

  window.Chibi3D = { draw };
  window.ChibiSprite = { draw, drawPortrait, drawItemThumb: Sprite.drawItemThumb };
})();
