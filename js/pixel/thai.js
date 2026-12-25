// ของประดับธีมไทย
window.PixelThai = (function () {
  const DECO = {"talad": [["sala", 290, 240, 26], ["sala", 520, 240, 26], ["sala", 290, 560, 26], ["sala", 520, 560, 26], ["boat", 185, 385, 0], ["boat", 225, 415, 0], ["boat", 580, 385, 0], ["boat", 625, 418, 0], ["shrine", 440, 330, 8], ["lantern", 365, 200, 4], ["lantern", 435, 200, 4], ["lantern", 365, 600, 4], ["lantern", 435, 600, 4], ["palm", 100, 130, 7], ["palm", 700, 130, 7], ["palm", 110, 300, 7], ["palm", 690, 300, 7], ["palm", 105, 520, 7], ["palm", 695, 520, 7], ["palm", 130, 690, 7], ["palm", 670, 690, 7], ["palm", 250, 120, 7], ["palm", 550, 120, 7], ["palm", 260, 700, 7], ["palm", 540, 700, 7]], "ayutthaya": [["chedi", 400, 285, 28], ["chedi", 280, 330, 18], ["chedi", 520, 330, 18], ["chedi", 190, 190, 18], ["chedi", 610, 610, 18], ["shrine", 350, 460, 8], ["shrine", 450, 460, 8], ["sala", 600, 220, 26], ["lantern", 365, 200, 4], ["lantern", 435, 200, 4], ["palm", 100, 130, 7], ["palm", 700, 130, 7], ["palm", 110, 300, 7], ["palm", 690, 300, 7], ["palm", 105, 520, 7], ["palm", 695, 520, 7], ["palm", 130, 690, 7], ["palm", 670, 690, 7], ["palm", 250, 120, 7], ["palm", 550, 120, 7], ["palm", 260, 700, 7], ["palm", 540, 700, 7]]};
  function draw(c, theme, obstacles, lights) {
    const R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const T = (col, x, y, w, h) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x, y - h); c.lineTo(x + w, y); c.fill(); };
    (DECO[theme] || []).slice().sort((a, b) => a[2] - b[2]).forEach(([k, x, y, r]) => {
      if (k === "sala") {
        R("#7c4a21", x - 24, y - 4, 48, 8); [-20, -8, 6, 18].forEach((d) => R("#5b3216", x + d, y - 24, 3, 22));
        T("#b91c1c", x, y - 22, 34, 22); T("#f59e0b", x, y - 36, 18, 18); R("#fde047", x - 1, y - 60, 2, 8);
        R("#fde047", x - 34, y - 27, 4, 5); R("#fde047", x + 30, y - 27, 4, 5);
      } else if (k === "chedi") {
        const s = r / 18;
        [[18, 0, "#8a4b32"], [15, 6, "#a35d3d"], [12, 12, "#b96f4a"]].forEach(([w, h, col]) => R(col, x - w * s, y - (h + 6) * s, w * 2 * s, 6 * s));
        T("#c98260", x, y - 17 * s, 10 * s, 26 * s); T("#facc15", x, y - 36 * s, 4 * s, 22 * s);
      } else if (k === "boat") {
        R("#5b3216", x - 18, y - 3, 36, 8); R("#8b5a2b", x - 23, y - 6, 46, 4);
        ["#f97316", "#22c55e", "#facc15", "#ef4444"].forEach((col, i) => R(col, x - 13 + i * 7, y - 11, 6, 6));
        R("#d6b25e", x - 6, y - 19, 12, 4); R("#1d4ed8", x - 3, y - 15, 6, 6);
      } else if (k === "shrine") {
        R("#e7e5e4", x - 2, y - 14, 4, 15); R("#fef3c7", x - 8, y - 22, 16, 9); T("#dc2626", x, y - 21, 12, 11);
        R("#f472b6", x - 6, y - 15, 3, 3); R("#facc15", x + 3, y - 15, 3, 3);
      } else if (k === "palm") {
        for (let i = 0; i < 9; i++) R(i % 2 ? "#92633a" : "#7a4f2c", x - 3 + Math.round(i * i / 14), y - i * 5, 5, 6);
        c.strokeStyle = "#2f8f3e"; c.lineWidth = 5;
        [[-22, 6], [-16, -12], [0, -17], [17, -11], [23, 7]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo(x + 4, y - 42); c.quadraticCurveTo(x + 4 + dx / 2, y - 50 + dy / 2, x + 4 + dx, y - 42 + dy); c.stroke(); });
        R("#a16207", x, y - 43, 5, 5); R("#854d0e", x + 6, y - 41, 5, 5);
      } else if (k === "lantern") {
        R("#5b3216", x - 1, y - 18, 3, 19); R("#ef4444", x - 4, y - 26, 9, 10); R("#fde047", x - 2, y - 24, 5, 5);
        lights.push({ x: x * 3, y: (y - 22) * 3, r: 70, color: "253, 186, 116" });
      }
      if (r) obstacles.circles.push({ x, y: y - 2, r });
    });
  }
  return { draw };
})();
