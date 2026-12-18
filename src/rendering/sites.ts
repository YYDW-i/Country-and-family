import type { Facility } from "../core/types";

// A local coordinate system keeps eaves, masonry and palisades sharp at any zoom.
export function siteArtwork(type: Facility["type"]) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  const ink = "#3e3023";
  function poly(fill: string, points: number[], stroke = ink) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function box(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ink;
    ctx.strokeRect(x, y, w, h);
  }
  function tower(x: number, y: number, k = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    box(-20, -20, 40, 20, "#a74f32");
    for (let p = -16; p <= 14; p += 8) box(p, -17, 5, 12, "#573727");
    box(-23, -3, 46, 4, "#dda65a");
    poly(
      "#283e41",
      [
        -31, -23, -18, -23, -8, -35, 8, -35, 18, -23, 31, -23, 24, -17, -24,
        -17,
      ],
    );
    poly(
      "#527478",
      [
        -28, -22, -17, -25, -9, -36, 9, -36, 17, -25, 28, -22, 15, -23, 0, -26,
        -15, -23,
      ],
    );
    box(-12, -38, 24, 3, "#d9b16b");
    ctx.restore();
  }
  function gate() {
    ctx.beginPath();
    ctx.moveTo(69, 99);
    ctx.lineTo(69, 84);
    ctx.arc(80, 84, 11, Math.PI, 2 * Math.PI);
    ctx.lineTo(91, 99);
    ctx.closePath();
    ctx.fillStyle = "#2e2520";
    ctx.fill();
    ctx.strokeStyle = "#cba167";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 2;
    poly("#c3a373", [74, 97, 86, 97, 98, 108, 62, 108], "#87653e");
  }
  function wall(x: number, y: number, w: number, h: number) {
    box(x, y, w, h, "#877e67");
    ctx.fillStyle = "#ac9e7d";
    for (let j = 0; j < h - 5; j += 7)
      for (let i = (j % 2) * 5; i < w - 10; i += 12)
        ctx.fillRect(x + i + 1, y + j + 1, 10, 5);
    for (let i = 0; i < w - 6; i += 11) box(x + i, y - 6, 7, 7, "#d6bb8a");
  }
  ctx.fillStyle = "#2c302552";
  ctx.beginPath();
  ctx.ellipse(80, 88, 77, 24, 0, 0, 2 * Math.PI);
  ctx.fill();
  if (type === "camp") {
    poly("#96724b", [10, 76, 35, 40, 122, 40, 150, 76, 126, 99, 35, 99]);
    for (let i = 0; i < 15; i++) box(31 + i * 7, 38, 5, 14, "#83603d");
    for (const [x, y, k] of [
      [80, 58, 1.25],
      [44, 73, 0.87],
      [115, 72, 0.88],
    ]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      box(-18, -8, 36, 14, "#e1be7d");
      poly("#fff0cb", [-24, -6, 0, -32, 24, -6, 0, 0]);
      poly("#c09256", [0, -32, 24, -6, 0, 0]);
      poly("#5d3a22", [-6, 6, 0, -10, 6, 6]);
      ctx.restore();
    }
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = 80 + dir * (18 + i * 7),
          y = 98 - i * 1.5;
        poly("#ae7344", [
          x - 3,
          y,
          x - 3,
          y - 20,
          x,
          y - 26,
          x + 3,
          y - 20,
          x + 3,
          y,
        ]);
      }
      poly("#673f28", [
        80 + dir * 16,
        87,
        80 + dir * 71,
        75,
        80 + dir * 71,
        80,
        80 + dir * 16,
        92,
      ]);
      box(77 + dir * 15, 60, 6, 39, "#864a2b");
    }
    box(57, 60, 46, 6, "#b47139");
  } else {
    if (type === "pass") {
      for (const d of [-1, 1]) {
        for (let i = 3; i > 0; i--)
          wall(69 + d * (15 + i * 15), 62 - i * 6, 22, 26);
        const x = 80 + d * 39;
        wall(x - 16, 45, 32, 45);
        tower(x, 40, 0.96);
      }
      wall(55, 63, 50, 36);
      box(53, 64, 54, 6, "#704332");
    } else {
      wall(24, 44, 112, 31);
      tower(80, 47, 1.08);
      wall(10, 73, 140, 26);
      for (const x of [26, 134]) {
        wall(x - 16, 56, 32, 42);
        tower(x, 52, 0.72);
      }
      wall(56, 60, 48, 39);
      tower(80, 60, 0.86);
    }
    gate();
  }
  return canvas;
}
