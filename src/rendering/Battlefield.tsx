import { useEffect, useRef } from "react";
import "pixi.js/unsafe-eval";
import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
} from "pixi.js";
import type { Army, Observation, Point, TroopType } from "../core/types";
import { strength } from "../core/world";
import { distance, screenToWorld, findPath } from "../systems/map";
import { useUI } from "../store/ui";
import { mapArtwork, soldierArtwork } from "./art";
interface Props {
  snapshot: Observation;
  onOrder: (target: Point, append: boolean) => void;
  onSelect: (ids: string[]) => void;
}
export function Battlefield(props: Props) {
  const el = useRef<HTMLDivElement>(null),
    latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    let disposed = false;
    const app = new Application(),
      root = new Container(),
      unitLayer = new Container(),
      lines = new Graphics(),
      overlays = new Graphics(),
      selection = new Graphics();
    const fogCanvas = document.createElement("canvas");
    fogCanvas.width = fogCanvas.height = 512;
    const fogContext = fogCanvas.getContext("2d")!;
    const fog = new Sprite(Texture.from(fogCanvas));
    fog.width = fog.height = 128;
    const camera = { x: 0, y: 0, zoom: 6 },
      units = new Map<string, Container>(),
      textures = new Map<string, Texture>();
    let frame = 0;
    let down: {
      x: number;
      y: number;
      button: number;
      cx: number;
      cy: number;
    } | null = null;
    const init = async () => {
      await app.init({
        resizeTo: el.current!,
        background: "#bdc4a0",
        antialias: true,
        resolution: Math.min(devicePixelRatio, 2),
        autoDensity: true,
        preference: "webgl",
      });
      if (disposed) {
        app.destroy(true);
        return;
      }
      el.current!.appendChild(app.canvas);
      app.canvas.setAttribute(
        "aria-label",
        "战场地图，左键选择军团，右键下达军令",
      );
      app.canvas.setAttribute("role", "application");
      app.stage.addChild(root);
      const terrain = new Sprite(
        Texture.from(mapArtwork(latest.current.snapshot.map)),
      );
      terrain.width = terrain.height = 128;
      root.addChild(terrain, fog, overlays, lines, unitLayer);
      app.stage.addChild(selection);
      for (const f of latest.current.snapshot.map.facilities) {
        const name = new Text({
          text: f.name,
          style: { fontFamily: "KaiTi,serif", fontSize: 13, fill: "#465844" },
        });
        name.anchor.set(0.5);
        name.scale.set(0.12);
        name.position.set(f.position.x, f.position.y + 4);
        root.addChild(name);
      }
      const reset = () => {
        camera.zoom = Math.min(app.screen.width / 115, app.screen.height / 80);
        camera.x = app.screen.width / 2 - 64 * camera.zoom;
        camera.y = app.screen.height / 2 - 62 * camera.zoom;
      };
      reset();
      for (const enemy of [false, true])
        for (const t of [
          "lightInfantry",
          "heavyInfantry",
          "spearmen",
          "archers",
          "lightCavalry",
          "heavyCavalry",
        ] as TroopType[])
          textures.set(t + enemy, Texture.from(soldierArtwork(t, enemy)));
      function makeArmy(
        a: Pick<Army, "id" | "name" | "cohorts" | "factionId">,
      ) {
        const node = new Container(),
          ring = new Graphics();
        node.label = a.cohorts[0].troopType;
        node.addChild(ring);
        const n = 20,
          cavalry = a.cohorts[0].troopType.includes("Cavalry");
        for (let i = 0; i < n; i++) {
          const soldier = new Sprite(
            textures.get(a.cohorts[0].troopType + (a.factionId === "shuo"))!,
          );
          soldier.anchor.set(0.5, 1);
          soldier.width = cavalry ? 0.98 : 0.86;
          soldier.height = cavalry ? 1.4 : 1.25;
          soldier.x = ((i % 5) - 2) * 0.76;
          soldier.y = Math.floor(i / 5) * 0.68 - 1;
          node.addChild(soldier);
        }
        const flag = new Graphics();
        flag.rect(-0.1, -4.8, 0.14, 3.6).fill("#493d2a");
        flag
          .moveTo(0, -4.8)
          .lineTo(2, -4.5)
          .lineTo(1.7, -3.2)
          .lineTo(0, -3.5)
          .closePath()
          .fill(a.factionId === "sheng" ? "#355e63" : "#934f43")
          .stroke({ color: "#c6af75", width: 0.08 });
        node.addChild(flag);
        const flagText = new Text({
          text: a.factionId === "sheng" ? "晟" : "朔",
          style: { fontFamily: "serif", fontSize: 12, fill: "#eee3bd" },
        });
        flagText.scale.set(0.1);
        flagText.position.set(0.3, -4.55);
        node.addChild(flagText);
        const label = new Text({
          text: a.name,
          style: {
            fontFamily: "Microsoft YaHei, sans-serif",
            fontSize: 13,
            fill: "#f4edce",
            fontWeight: "600",
          },
        });
        label.anchor.set(0.5);
        label.scale.set(0.1);
        label.position.set(0, 2.2);
        const plaque = new Graphics()
          .roundRect(-3, 1.5, 6, 1.45, 0.15)
          .fill(a.factionId === "sheng" ? "#254b50" : "#78473e");
        node.addChild(plaque, label);
        const count = new Text({
          text: "",
          style: { fontFamily: "sans-serif", fontSize: 11, fill: "#344b43" },
        });
        count.anchor.set(0.5);
        count.scale.set(0.1);
        count.position.set(0, 3.6);
        node.addChild(count);
        return node;
      }
      const local = (e: PointerEvent) => {
        const r = app.canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const pointerDown = (e: PointerEvent) => {
        const p = local(e);
        down = { ...p, button: e.button, cx: camera.x, cy: camera.y };
        if (e.button !== 2) app.canvas.setPointerCapture(e.pointerId);
      };
      const pointerMove = (e: PointerEvent) => {
        if (!down) return;
        const p = local(e);
        if (down.button === 1) {
          camera.x = down.cx + p.x - down.x;
          camera.y = down.cy + p.y - down.y;
        }
        if (down.button === 0 && Math.hypot(p.x - down.x, p.y - down.y) > 5) {
          selection
            .clear()
            .rect(down.x, down.y, p.x - down.x, p.y - down.y)
            .fill({ color: "#3b696b", alpha: 0.12 })
            .stroke({ color: "#e4d9ae", width: 1 });
        }
      };
      const pointerUp = (e: PointerEvent) => {
        if (!down) return;
        const p = local(e),
          start = down;
        down = null;
        selection.clear();
        const world = screenToWorld(p, camera);
        if (start.button === 2) {
          latest.current.onOrder(world, e.shiftKey);
          return;
        }
        if (start.button !== 0) return;
        const list = latest.current.snapshot.armies;
        if (Math.hypot(p.x - start.x, p.y - start.y) > 6) {
          const a = screenToWorld(start, camera);
          latest.current.onSelect(
            list
              .filter(
                (u) =>
                  u.position.x >= Math.min(a.x, world.x) &&
                  u.position.x <= Math.max(a.x, world.x) &&
                  u.position.y >= Math.min(a.y, world.y) &&
                  u.position.y <= Math.max(a.y, world.y),
              )
              .map((a) => a.id),
          );
        } else {
          const nearest = list
            .filter((a) => distance(a.position, world) < 5)
            .sort(
              (a, b) =>
                distance(a.position, world) - distance(b.position, world),
            )[0];
          latest.current.onSelect(
            nearest
              ? e.shiftKey
                ? [...new Set([...useUI.getState().selected, nearest.id])]
                : [nearest.id]
              : [],
          );
        }
      };
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        const r = app.canvas.getBoundingClientRect(),
          p = { x: e.clientX - r.left, y: e.clientY - r.top },
          before = screenToWorld(p, camera);
        camera.zoom = Math.min(
          22,
          Math.max(3, camera.zoom * Math.exp(-e.deltaY * 0.001)),
        );
        camera.x = p.x - before.x * camera.zoom;
        camera.y = p.y - before.y * camera.zoom;
      };
      const context = (e: Event) => e.preventDefault();
      app.canvas.addEventListener("contextmenu", context);
      app.canvas.addEventListener("pointerdown", pointerDown);
      app.canvas.addEventListener("pointermove", pointerMove);
      app.canvas.addEventListener("pointerup", pointerUp);
      app.canvas.addEventListener("wheel", wheel, { passive: false });
      const viewEvent = (e: Event) => {
        const detail = (e as CustomEvent).detail;
        if (detail === "reset") reset();
        else if (typeof detail === "number")
          camera.zoom = Math.min(22, Math.max(3, camera.zoom * detail));
      };
      window.addEventListener("battle-camera", viewEvent);
      app.ticker.add(() => {
        frame++;
        root.position.set(camera.x, camera.y);
        root.scale.set(camera.zoom);
        const s = latest.current.snapshot,
          selected = useUI.getState().selected;
        lines.clear();
        overlays.clear();
        for (const f of s.map.facilities) {
          overlays.circle(f.position.x, f.position.y, 4).fill({
            color:
              f.owner === "sheng"
                ? "#4e7b78"
                : f.owner === "shuo"
                  ? "#a2604e"
                  : "#b6a776",
            alpha: 0.16,
          });
          if (f.type !== "bridge") {
            overlays
              .roundRect(f.position.x - 1.8, f.position.y - 1.1, 3.6, 2.4, 0.15)
              .fill("#c6b58a")
              .stroke({ color: "#6b6b51", width: 0.16 });
            for (let i = 0; i < 4; i++)
              overlays
                .rect(f.position.x - 2 + i * 1.1, f.position.y - 1.5, 0.6, 0.6)
                .fill("#706b51");
          }
        }
        const layer = useUI.getState().layer;
        if (frame % 10 === 1) {
          fogContext.globalCompositeOperation = "source-over";
          fogContext.clearRect(0, 0, 512, 512);
          fogContext.fillStyle = "#233e354d";
          fogContext.fillRect(0, 0, 512, 512);
          fogContext.globalCompositeOperation = "destination-out";
          for (const a of s.armies) {
            if (!strength(a)) continue;
            const x = a.position.x * 4,
              y = a.position.y * 4,
              g = fogContext.createRadialGradient(x, y, 68, x, y, 96);
            g.addColorStop(0, "#000");
            g.addColorStop(1, "#0000");
            fogContext.fillStyle = g;
            fogContext.beginPath();
            fogContext.arc(x, y, 96, 0, Math.PI * 2);
            fogContext.fill();
          }
          fog.texture.source.update();
        }
        if (s.phase === "deployment")
          overlays
            .rect(14, 12, 34, 104)
            .fill({ color: "#487f70", alpha: 0.13 })
            .stroke({ color: "#f4e7b4", width: 0.15 });
        if (layer === "territory" || layer === "supply" || layer === "intel") {
          for (const a of s.armies)
            overlays
              .circle(a.position.x, a.position.y, layer === "intel" ? 24 : 8)
              .fill({
                color:
                  layer === "supply"
                    ? a.supplied
                      ? "#539a7d"
                      : "#c77951"
                    : "#467983",
                alpha: 0.2,
              });
          for (const c of s.contacts.filter((c) => c.current))
            overlays
              .circle(c.position.x, c.position.y, 8)
              .fill({ color: "#aa5f4a", alpha: 0.15 });
        }
        if (layer === "terrain") {
          const colors: Record<string, string> = {
            forest: "#477754",
            hill: "#a99a56",
            marsh: "#708bb0",
            mountain: "#515e63",
            river: "#4d87a8",
          };
          for (let y = 0; y < 128; y += 2)
            for (let x = 0; x < 128; x += 2) {
              const color = colors[s.map.cells[y * 128 + x]];
              if (color) overlays.rect(x, y, 2, 2).fill({ color, alpha: 0.2 });
            }
        }
        if (layer === "supply") {
          for (const a of s.armies.filter((a) => selected.includes(a.id))) {
            const home = s.map.facilities.find(
              (f) => f.owner === "sheng" && f.type === "camp",
            );
            if (home) {
              const path = findPath(s.map, a.position, home.position);
              lines.moveTo(a.position.x, a.position.y);
              for (const p of path) lines.lineTo(p.x, p.y);
              lines.stroke({
                color: a.supplied ? "#367955" : "#bd603e",
                width: 0.25,
                alpha: 0.7,
              });
            }
          }
        }
        if (layer === "status")
          for (const a of s.armies) {
            overlays
              .rect(a.position.x - 2.7, a.position.y + 4.4, 5.4, 0.45)
              .fill("#334c39")
              .rect(
                a.position.x - 2.7,
                a.position.y + 4.4,
                (5.4 * a.morale) / 100,
                0.45,
              )
              .fill(a.morale < 30 ? "#ae6248" : "#e1ce88");
          }
        const active = new Set<string>();
        for (const a of s.armies) {
          if (!strength(a)) continue;
          active.add(a.id);
          let node = units.get(a.id);
          if (node && node.label !== a.cohorts[0].troopType) {
            node.destroy({ children: true });
            units.delete(a.id);
            node = undefined;
          }
          if (!node) {
            node = makeArmy(a);
            units.set(a.id, node);
            unitLayer.addChild(node);
          }
          node.position.set(a.position.x, a.position.y);
          node.visible = true;
          const ring = node.children[0] as Graphics;
          ring.clear();
          if (selected.includes(a.id))
            ring
              .ellipse(0, 0.4, 3.7, 2.3)
              .fill({ color: "#f8efba", alpha: 0.2 })
              .stroke({ color: "#faf0b9", width: 0.18 });
          (node.children.at(-1) as Text).text = strength(a).toLocaleString();
          node.children.forEach((child, i) => {
            if (i > 0 && i <= 20) {
              child.y =
                Math.floor((i - 1) / 5) * 0.65 -
                1 +
                (a.status === "marching"
                  ? Math.sin(frame * 0.08 + i) * 0.08
                  : 0);
            }
          });
          if (selected.includes(a.id)) {
            lines.moveTo(a.position.x, a.position.y);
            for (const order of a.orders)
              for (const p of order.path) lines.lineTo(p.x, p.y);
            lines.stroke({ color: "#315b5c", width: 0.18, alpha: 0.8 });
            for (const order of a.orders)
              lines
                .circle(order.target.x, order.target.y, 0.65)
                .stroke({ color: "#f8e1a3", width: 0.2 });
          }
        }
        for (const [id, node] of units)
          if (!active.has(id)) node.visible = false;
        for (const contact of s.contacts) {
          const p = contact.position;
          if (contact.type) {
            let node = units.get(contact.id);
            if (!node) {
              node = makeArmy({
                id: contact.id,
                name: contact.name,
                factionId: contact.factionId,
                cohorts: [
                  {
                    id: "observed",
                    troopType: contact.type,
                    count: contact.count ?? 0,
                    training: 0,
                    experience: 0,
                    equipment: 0,
                    engagement: 0,
                  },
                ],
              });
              units.set(contact.id, node);
              unitLayer.addChild(node);
            }
            node.visible = true;
            node.position.set(p.x, p.y);
            node.alpha = contact.current ? 1 : 0.42;
            (node.children.at(-1) as Text).text = contact.current
              ? (contact.count?.toLocaleString() ?? "兵力不明")
              : `旧报 · ${Math.floor(contact.seenAt / 60)}时`;
          } else {
            overlays
              .circle(p.x, p.y, 3)
              .fill({
                color: contact.current ? "#9b4d40" : "#83725c",
                alpha: 0.18,
              })
              .stroke({ color: "#8e4d3f", width: 0.12 });
            overlays
              .moveTo(p.x, p.y - 4)
              .lineTo(p.x, p.y + 1)
              .stroke({ color: "#764a3b", width: 0.2 });
            overlays
              .poly([p.x, p.y - 4, p.x + 2, p.y - 3.5, p.x, p.y - 2])
              .fill("#934c3d");
          }
        }
        for (const a of s.armies.filter((a) => a.status === "fighting")) {
          overlays
            .circle(
              a.position.x,
              a.position.y,
              3 + Math.sin(frame * 0.08) * 0.25,
            )
            .stroke({ color: "#b95435", width: 0.2, alpha: 0.5 });
          if (frame % 30 < 10) {
            overlays
              .moveTo(a.position.x - 1, a.position.y - 2)
              .lineTo(a.position.x + 1, a.position.y)
              .moveTo(a.position.x + 1, a.position.y - 2)
              .lineTo(a.position.x - 1, a.position.y)
              .stroke({ color: "#e8cb82", width: 0.2 });
          }
        }
      });
      cleanup = () => window.removeEventListener("battle-camera", viewEvent);
    };
    let cleanup = () => {};
    void init().catch((e) => {
      if (el.current) el.current.textContent = `地图渲染失败：${String(e)}`;
    });
    return () => {
      disposed = true;
      cleanup();
      if (app.renderer) app.destroy(true, { children: true, texture: true });
    };
  }, [props.snapshot.map.id]);
  return <div className="battle-canvas" ref={el} />;
}
