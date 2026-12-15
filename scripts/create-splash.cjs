// The portable launcher requires an uncompressed 24-bit, bottom-up Windows bitmap.
// Regeneration only needs the same Chrome and Chinese fonts as the Windows UI tests.
const { chromium } = require("playwright");
const fs = require("node:fs");
async function main() {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const width = 760,
      height = 414;
    const page = await browser.newPage({ viewport: { width, height } });
    const encoded = await page.evaluate(
      ({ width: w, height: h }) => {
        document.body.style.margin = "0";
        const canvas = document.body.appendChild(
          document.createElement("canvas"),
        );
        canvas.width = w;
        canvas.height = h;
        const p = canvas.getContext("2d");
        const sky = p.createLinearGradient(0, 0, 0, 340);
        ["#0b2929", "#245251", "#8c9979", "#e1b879"].forEach((color, i) =>
          sky.addColorStop(i / 3, color),
        );
        p.fillStyle = sky;
        p.fillRect(0, 0, w, h);
        const sun = p.createRadialGradient(585, 151, 27, 585, 151, 142);
        sun.addColorStop(0, "#ffcf88aa");
        sun.addColorStop(1, "#efbe7800");
        p.fillStyle = sun;
        p.fillRect(0, 0, w, h);
        p.fillStyle = "#ffd598";
        p.beginPath();
        p.arc(585, 151, 34, 0, 2 * Math.PI);
        p.fill();
        let seed = 1368;
        const rand = () =>
          (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
        function range(points, color, roughness) {
          p.beginPath();
          p.moveTo(0, h);
          function ridge(x, y, end, z, scale) {
            if (end - x < 2) {
              p.lineTo(end, z);
              return;
            }
            const mid = (x + end) / 2,
              m = (y + z) / 2 + (rand() - 0.5) * scale;
            ridge(x, y, mid, m, scale * 0.63);
            ridge(mid, m, end, z, scale * 0.63);
          }
          points.forEach((y, i) => {
            if (!i) p.lineTo(0, y);
            else
              ridge(
                ((i - 1) * w) / (points.length - 1),
                points[i - 1],
                (i * w) / (points.length - 1),
                y,
                roughness,
              );
          });
          p.lineTo(w, h);
          p.fillStyle = color;
          p.fill();
        }
        range(
          [95, 157, 119, 171, 186, 206, 158, 191, 151, 101, 137],
          "#506e62",
          56,
        );
        range(
          [206, 136, 183, 209, 220, 230, 206, 223, 171, 182, 100],
          "#325852",
          45,
        );
        range(
          [159, 231, 201, 245, 264, 282, 260, 229, 209, 192, 225],
          "#214745",
          52,
        );
        range(
          [217, 249, 282, 273, 309, 292, 281, 244, 253, 186],
          "#143632",
          38,
        );
        range([252, 293, 296, 330, 315, 328, 285, 297, 256], "#0c2828", 24);
        const shade = p.createLinearGradient(0, 200, 0, h);
        shade.addColorStop(0, "#091d2000");
        shade.addColorStop(1, "#091d20ee");
        p.fillStyle = shade;
        p.fillRect(0, 200, w, h - 200);
        p.strokeStyle = "#153531";
        p.lineWidth = 1.6;
        for (const [x, y, z] of [
          [643, 93, 1],
          [626, 104, 0.7],
          [656, 103, 0.65],
          [601, 111, 0.44],
        ]) {
          p.beginPath();
          p.moveTo(x - 9 * z, y - 4 * z);
          p.quadraticCurveTo(x - 3 * z, y - 3 * z, x, y);
          p.quadraticCurveTo(x + 4 * z, y - 6 * z, x + 8 * z, y - 6 * z);
          p.stroke();
        }
        for (let i = 0; i < 42000; i++) {
          p.fillStyle = rand() > 0.45 ? "#ffe6ae0c" : "#000a100f";
          p.fillRect(rand() * w, rand() * h, 1, 1);
        }
        p.strokeStyle = "#dbb87d";
        p.lineWidth = 1;
        p.strokeRect(10.5, 10.5, w - 21, h - 21);
        p.strokeStyle = "#dbb87d55";
        p.strokeRect(15.5, 15.5, w - 31, h - 31);
        function line(x, x2, y) {
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x2, y);
          p.strokeStyle = "#e8cc8eaa";
          p.stroke();
        }
        function label(
          text,
          y,
          size,
          spacing,
          color,
          font = "KaiTi",
          x = w / 2,
        ) {
          p.fillStyle = color;
          p.textAlign = "center";
          p.font = size + "px " + font;
          Array.from(text).forEach((c, i) =>
            p.fillText(
              c,
              x + (i - (text.length - 1) / 2) * (size + spacing),
              y,
            ),
          );
        }
        label("一代山河 · 出将入相", 62, 16, 3, "#f4dba6");
        line(177, 253, 56.5);
        line(507, 583, 56.5);
        p.shadowColor = "#0e2826";
        p.shadowOffsetY = 4;
        p.shadowBlur = 8;
        label("山河兵略", 174, 83, 6, "#ffebbb", "KaiTi", 361);
        p.shadowBlur = 0;
        p.shadowOffsetY = 0;
        p.fillStyle = "#a43f2d";
        p.fillRect(540, 99, 25, 43);
        p.strokeStyle = "#ffe2aa";
        p.strokeRect(542.5, 101.5, 20, 38);
        label("山", 118, 16, 0, "#ffe1b1", "KaiTi", 553);
        label("河", 135, 16, 0, "#ffe1b1", "KaiTi", 553);
        line(286, 366, 305.5);
        line(394, 474, 305.5);
        p.save();
        p.translate(380, 305);
        p.rotate(Math.PI / 4);
        p.fillStyle = "#dbc18d";
        p.fillRect(-4, -4, 8, 8);
        p.restore();
        label("正在展开山河舆图", 343, 22, 4, "#f0deb1");
        label(
          "正在解压游戏资源，请稍候",
          376,
          14,
          1,
          "#b2c7ba",
          "Microsoft YaHei",
        );
        const pixels = p.getImageData(0, 0, w, h).data;
        const rows = [];
        for (let y = h - 1; y >= 0; y--) {
          let row = "";
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            row += String.fromCharCode(pixels[i + 2], pixels[i + 1], pixels[i]);
          }
          rows.push(row);
        }
        return btoa(rows.join(""));
      },
      { width, height },
    );
    const pixels = Buffer.from(encoded, "base64"),
      header = Buffer.alloc(54);
    header.write("BM");
    header.writeUInt32LE(54 + pixels.length, 2);
    header.writeUInt32LE(54, 10);
    header.writeUInt32LE(40, 14);
    header.writeUInt32LE(width, 18);
    header.writeUInt32LE(height, 22);
    header.writeUInt16LE(1, 26);
    header.writeUInt16LE(24, 28);
    header.writeUInt32LE(pixels.length, 34);
    fs.mkdirSync("build", { recursive: true });
    fs.writeFileSync("build/loading.bmp", Buffer.concat([header, pixels]));
    await page.screenshot({ path: "docs/war-v26/loading.png" });
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
