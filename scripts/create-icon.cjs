// Red sun over a fortified gate. Draw a simpler silhouette for the taskbar.
const { chromium } = require("playwright");
const fs = require("node:fs");
async function main() {
  const browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage();
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    const pngs = await page.evaluate(
      (sizes) =>
        sizes.map((size) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = size * 4;
          const g = canvas.getContext("2d"),
            mini = size <= 32;
          g.scale(size / 64, size / 64);
          const fill = (path, color) => {
            g.fillStyle = color;
            g.fill(new Path2D(path));
          };
          const grad = (a, b) => {
            const c = g.createLinearGradient(0, 0, 0, 256);
            c.addColorStop(0, a);
            c.addColorStop(1, b);
            return c;
          };
          const gold = grad("#fff1b0", "#d79b44"),
            ink = "#112a31";
          g.beginPath();
          g.roundRect(5, 5, 246, 246, 48);
          g.clip();
          g.fillStyle = grad("#193e47", "#081a21");
          g.fillRect(0, 0, 256, 256);
          g.beginPath();
          g.arc(128, 103, 74, 0, Math.PI * 2);
          g.fillStyle = grad("#ff9851", "#a01917");
          g.fill();
          fill(
            "M0 174L37 112 61 135 80 120 118 172 172 162 211 109 224 128 239 105 256 144V256H0Z",
            "#427071",
          );
          fill("M0 174L36 156 62 171 151 168 214 141 256 167V256H0Z", ink);
          fill("M80 101H176V162H80Z", ink);
          fill("M90 106H166V153H90Z", gold);
          fill("M102 110H119V149H102Z M137 110H154V149H137Z", ink);
          fill(
            "M32 76Q59 91 104 61L111 54H145L152 61Q197 91 224 76L198 101H58Z",
            ink,
          );
          fill(
            "M29 76 Q63 90 109 55 L106 49 Q128 53 150 49 L147 55 Q193 90 227 76 L204 96 H52Z",
            gold,
          );
          fill("M36 96H220L184 116H72Z", ink);
          fill("M64 101H192L179 112H77Z", gold);
          fill("M23 145Q58 149 90 125H166Q198 149 233 145L210 164H46Z", ink);
          fill(
            "M21 137 Q64 144 88 125 H168 Q192 144 235 137 L211 155 H45Z",
            gold,
          );
          fill(
            "M31 166 H225 L242 220 Q210 229 155 220V198 A27 27 0 0 0 101 198V220 Q46 229 14 220Z",
            gold,
          );
          if (!mini) {
            fill(
              "M41 177H89V183H41Z M167 177H215V183H167Z M55 195H83V201H55Z M173 195H201V201H173Z",
              ink,
            );
            fill(
              "M97 243L122 210 110 243Z M159 243L134 210 146 243Z",
              "#db9e50",
            );
          }
          g.beginPath();
          g.roundRect(9, 9, 238, 238, 44);
          g.strokeStyle = gold;
          g.lineWidth = mini ? 12 : 8;
          g.stroke();
          const out = document.createElement("canvas");
          out.width = out.height = size;
          const c = out.getContext("2d");
          c.imageSmoothingQuality = "high";
          c.drawImage(canvas, 0, 0, size, size);
          return out.toDataURL().split(",")[1];
        }),
      sizes,
    );
    const images = pngs.map((s) => Buffer.from(s, "base64"));
    const header = Buffer.alloc(6 + sizes.length * 16);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(sizes.length, 4);
    let offset = header.length;
    images.forEach((b, i) => {
      const d = 6 + i * 16;
      header[d] = header[d + 1] = sizes[i] % 256;
      header.writeUInt16LE(1, d + 4);
      header.writeUInt16LE(32, d + 6);
      header.writeUInt32LE(b.length, d + 8);
      header.writeUInt32LE(offset, d + 12);
      offset += b.length;
    });
    fs.writeFileSync("build/icon.ico", Buffer.concat([header, ...images]));
    fs.writeFileSync("electron/icon.png", images.at(-1));
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
