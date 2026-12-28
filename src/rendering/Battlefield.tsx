import { mounted, arrows } from "./figures";
import { banner } from "../core/identity";
import { siteArtwork } from "./sites";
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
import { armyInitialStrength } from "../systems/rally";
import { isConcealed } from "../systems/ambush";
import { layoutArmyHeaders } from "./labels";
import { mapArtwork, soldierArtwork } from "./art";
import { drawFort, drawSupply, type SupplyView } from "./supplyArt";
import { ASSEMBLY_RADIUS, marchAssembly } from "../history/cartography";
import {
  drawArmyOrders,
  routeLabels,
  type AttackRouteView,
} from "./attackRouteArt";
interface Props {
  deploymentSide?: "east" | "west";
  supply?: SupplyView;
  attackRoute?: AttackRouteView;
  onAttackPoint?: (target: Point, screen: Point) => void;
  onContext?: (target: Point, screen: Point) => void;
  onPoint?: (target: Point) => void;
  snapshot: Observation;
  onOrder: (target: Point, append: boolean) => void;
  onSelect: (ids: string[]) => void;
  onSiteTarget?: (id: string, append: boolean) => void;
  onEnemyTarget: (id: string, append: boolean) => void;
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
      flight = new Graphics(),
      preview = new Graphics(),
      terrainLayer = new Graphics(),
      lines = new Graphics(),
      overlays = new Graphics(),
      selection = new Graphics();
    const fogCanvas = document.createElement("canvas");
    fogCanvas.width = fogCanvas.height = 512;
    const fogContext = fogCanvas.getContext("2d")!;
    const fog = new Sprite(Texture.from(fogCanvas));
    fog.width = fog.height = props.snapshot.map.size;
    const camera = { x: 0, y: 0, zoom: 6 },
      units = new Map<string, Container>(),
      textures = new Map<string, Texture>();
    let frame = 0,
      elapsed = 0;
    const formationScale = new Map<string, number>();
    let labelOffsets = new Map<string, number>();
    const labelScale = () =>
      Math.min(16 / camera.zoom, Math.max(1, Math.min(1.85, 11 / camera.zoom)));
    let down: {
      x: number;
      y: number;
      button: number;
      cx: number;
      cy: number;
      pan: boolean;
      placing: boolean;
      fortCenter?: Point;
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
        "战场地图，点击选择或攻击，拖空地平移，Shift拖框多选，右键下达军令",
      );
      app.canvas.setAttribute("role", "application");
      app.canvas.style.touchAction = "none";
      app.canvas.style.cursor = "grab";
      app.stage.addChild(root);
      const terrain = new Sprite(
        Texture.from(mapArtwork(latest.current.snapshot.map)),
      );
      terrain.width = terrain.height = latest.current.snapshot.map.size;
      root.addChild(
        terrain,
        fog,
        terrainLayer,
        overlays,
        lines,
        unitLayer,
        flight,
        preview,
      );
      app.stage.addChild(selection);
      const waypointLabels = routeLabels();
      const waypointMarks = new Graphics();
      root.addChild(waypointMarks, ...waypointLabels);
      for (const f of latest.current.snapshot.map.facilities) {
        if (f.type !== "bridge") {
          const building = new Sprite(Texture.from(siteArtwork(f.type)));
          building.anchor.set(0.5, 0.6);
          building.width = 7;
          building.height = 5.25;
          building.position.set(f.position.x, f.position.y);
          root.addChildAt(building, 2);
        }
        const name = new Text({
          resolution: 2,
          text: f.name,
          style: { fontFamily: "KaiTi,serif", fontSize: 13, fill: "#465844" },
        });
        name.anchor.set(0.5);
        name.scale.set(0.12);
        name.position.set(f.position.x, f.position.y + 4);
        root.addChild(name);
      }
      // Keep the numerical siege readout at screen size, above the camp.
      const baseLabels = latest.current.snapshot.map.facilities.map(() => {
        const label = new Text({
          text: "",
          resolution: 2,
          style: {
            fontFamily: "Microsoft YaHei, sans-serif",
            fontSize: 13,
            fontWeight: "600",
            fill: "#fff1c7",
            stroke: { color: "#30271c", width: 3 },
          },
        });
        label.anchor.set(0.5, 1);
        root.addChild(label);
        return label;
      });
      const reset = () => {
        const size = latest.current.snapshot.map.size;
        camera.zoom = Math.min(
          app.screen.width / (size * 0.9),
          app.screen.height / (size * 0.63),
        );
        camera.x =
          app.screen.width / 2 -
          (latest.current.snapshot.map.size / 2) * camera.zoom;
        camera.y =
          app.screen.height / 2 -
          latest.current.snapshot.map.size * 0.484375 * camera.zoom;
      };
      reset();
      if (latest.current.snapshot.map.size > 128) {
        const a = latest.current.snapshot.armies[0];
        if (a) {
          camera.zoom = 6;
          camera.x = app.screen.width / 2 - a.position.x * 6;
          camera.y = app.screen.height / 2 - a.position.y * 6;
        }
      }
      function texture(type: TroopType, enemy: boolean, pose = 0) {
        const key = type + enemy + pose;
        let entry = textures.get(key);
        if (!entry) {
          entry = Texture.from(soldierArtwork(type, enemy, pose));
          textures.set(key, entry);
        }
        return entry;
      }
      function animate(
        node: Container,
        type: TroopType,
        enemy: boolean,
        facing: number,
        moving: boolean,
        charging: boolean,
        shooting: boolean,
        square = false,
      ) {
        const cavalry = mounted(type),
          bow = type === "archers";
        const direction = Math.cos(facing) < 0 ? -1 : 1;
        const cycle = (elapsed % 840) / 840;
        const gait = elapsed / (charging ? 42 : 72);
        const soldiers = node.getChildByLabel("soldiers")!;
        for (let i = 0; i < soldiers.children.length; i++) {
          const child = soldiers.children[i] as Sprite;
          if (cavalry || bow) {
            const pose = cavalry
              ? moving
                ? 1 + (Math.floor(gait + i * 1.75) % 8)
                : 0
              : shooting
                ? Math.floor(((cycle + 0.75 - i * 0.012) % 1) * 8)
                : 0;
            const next = texture(type, enemy, pose);
            if (next !== child.texture) child.texture = next;
          }
          child.scale.x = direction * Math.abs(child.scale.x);
          if (cavalry) {
            const row = Math.floor(i / 3);
            child.x =
              ((i % 3) - 1) * 1.64 + ((row % 2) - 0.5) * 0.48 * direction;
            child.y = row * 1.02 - 0.53;
          } else if (bow) {
            child.x = ((i % 4) - 1.5) * 1.19 + (Math.floor(i / 4) % 2) * 0.24;
            child.y = Math.floor(i / 4) * 0.94 - 0.4;
          } else {
            const row = Math.floor(i / 5),
              v = (i % 5) - 2;
            child.x = square
              ? (row === 0 ? v : row === 1 ? 2 : row === 2 ? -v : -2) * 0.82
              : v * 0.85;
            child.y =
              (square
                ? (row === 0 ? -2 : row === 1 ? v : row === 2 ? 2 : -v) * 0.82 +
                  0.65
                : row * 0.74 - 0.42) +
              (moving ? Math.sin(elapsed * 0.018 + i) * 0.085 : 0);
          }
        }
      }
      function makeArmy(
        a: Pick<Army, "id" | "name" | "cohorts" | "factionId">,
      ) {
        const node = new Container(),
          ring = new Graphics();
        node.label = a.cohorts[0].troopType;
        const headerOffset = a.factionId === "sheng" ? 0 : -3;
        node.addChild(ring);
        const formation = new Container();
        formation.label = "soldiers";
        node.addChild(formation);
        const type = a.cohorts[0].troopType,
          cavalry = mounted(type),
          bow = type === "archers";
        const n = cavalry ? 9 : bow ? 12 : 20;
        for (let i = 0; i < n; i++) {
          const soldier = new Sprite(texture(type, a.factionId === "shuo"));
          soldier.anchor.set(0.5, 1);
          soldier.width = cavalry ? 2.24 : bow ? 1.38 : 1.04;
          soldier.height = cavalry ? 1.88 : bow ? 1.74 : 1.48;
          formation.addChild(soldier);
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
        const standard = new Container();
        standard.label = "standard";
        node.addChild(standard);
        const flagText = new Text({
          resolution: 2,
          text: latest.current.snapshot.scenarioId.startsWith("lm-")
            ? a.factionId === "sheng"
              ? "红"
              : "敌"
            : banner(latest.current.snapshot.identity, a.factionId),
          style: { fontFamily: "serif", fontSize: 12, fill: "#eee3bd" },
        });
        flagText.scale.set(0.1);
        flagText.position.set(0.3, -4.55);
        standard.addChild(flag, flagText);
        const label = new Text({
          resolution: 2,
          text: a.name,
          style: {
            fontFamily: "Microsoft YaHei, sans-serif",
            fontSize: 13,
            fill: "#f4edce",
            fontWeight: "600",
          },
        });
        label.label = "unit-name";
        label.anchor.set(0.5);
        label.scale.set(0.1);
        label.position.set(0, -8.3 + headerOffset);
        const plaque = new Graphics()
          .roundRect(-3.8, -9.05 + headerOffset, 7.6, 2.95, 0.2)
          .fill(a.factionId === "sheng" ? "#254b50" : "#78473e");
        plaque.label = "unit-plaque";
        node.addChild(plaque, label);
        const count = new Text({
          resolution: 2,
          text: "",
          style: {
            fontFamily: "Segoe UI, Microsoft YaHei, sans-serif",
            fontWeight: "600",
            fontSize: 12,
            fill: "#ffffff",
          },
        });
        count.label = "unit-count";
        count.anchor.set(0.5);
        count.scale.set(0.1);
        count.position.set(0, -7.05 + headerOffset);
        const hp = new Graphics();
        hp.label = "healthbar";
        node.addChild(hp);
        node.addChild(count);
        return node;
      }
      const local = (e: PointerEvent) => {
        const r = app.canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const hitAt = (p: Point) => {
        const snapshot = latest.current.snapshot;
        return [
          ...snapshot.armies
            .filter((a) => strength(a) > 0)
            .map((a) => ({ id: a.id, position: a.position, enemy: false })),
          ...snapshot.contacts
            .filter((c) => c.current)
            .map((c) => ({ id: c.id, position: c.position, enemy: true })),
        ]
          .map((a) => ({
            ...a,
            score:
              Math.abs(p.x - a.position.x) <= 4 * labelScale() &&
              p.y >=
                a.position.y -
                  (a.enemy ? 8.55 : 5.55) -
                  3.75 * labelScale() +
                  (labelOffsets.get(a.id) ?? 0) &&
              p.y <=
                a.position.y -
                  (a.enemy ? 8.8 : 5.8) +
                  (labelOffsets.get(a.id) ?? 0)
                ? 0.1
                : distance(p, a.position),
          }))
          .filter((a) => a.score < 3.8)
          .sort((a, b) => a.score - b.score)[0];
      };
      let previewAngle = 0;
      const aim = (p: Point, fixed = down?.fortCenter) => {
        const placement = latest.current.supply?.placement;
        if (!placement) return;
        const pos = screenToWorld(p, camera),
          center = placement.center ?? fixed ?? pos;
        if (distance(pos, center) > 0.1)
          previewAngle = Math.atan2(pos.y - center.y, pos.x - center.x);
        else if (!placement.center) previewAngle = 0;
        drawFort(preview.clear(), center, previewAngle, camera.zoom);
      };
      const pointerDown = (e: PointerEvent) => {
        e.preventDefault();
        const p = local(e),
          hit = hitAt(screenToWorld(p, camera));
        down = {
          ...p,
          button: e.button,
          placing: !!latest.current.supply?.placement && e.button !== 1,
          fortCenter:
            latest.current.supply?.placement && e.button === 0
              ? (latest.current.supply.placement.center ??
                screenToWorld(p, camera))
              : undefined,
          cx: camera.x,
          cy: camera.y,
          pan: e.button !== 0 || (!e.shiftKey && (!hit || hit.enemy)),
        };
        app.canvas.setPointerCapture(e.pointerId);
      };
      const pointerMove = (e: PointerEvent) => {
        const p = local(e);
        if (latest.current.supply?.placement && (!down || down.placing)) {
          app.canvas.style.cursor = "crosshair";
          aim(p);
          return;
        }
        if (!down) {
          app.canvas.style.cursor =
            latest.current.onPoint || hitAt(screenToWorld(p, camera))?.enemy
              ? "crosshair"
              : "grab";
          return;
        }
        if (Math.hypot(p.x - down.x, p.y - down.y) < 5) return;
        if (down.pan) {
          camera.x = down.cx + p.x - down.x;
          camera.y = down.cy + p.y - down.y;
          app.canvas.style.cursor = "grabbing";
        } else
          selection
            .clear()
            .rect(down.x, down.y, p.x - down.x, p.y - down.y)
            .fill({ color: "#3b696b", alpha: 0.12 })
            .stroke({ color: "#e4d9ae", width: 1 });
      };
      const pointerUp = (e: PointerEvent) => {
        if (!down) return;
        const p = local(e),
          start = down;
        down = null;
        selection.clear();
        app.canvas.style.cursor = "grab";
        const world = screenToWorld(p, camera),
          drag = Math.hypot(p.x - start.x, p.y - start.y) > 6;
        if (start.placing) {
          const placement = latest.current.supply?.placement;
          if (start.button === 2) placement?.cancel();
          else if (start.button === 0 && placement && start.fortCenter) {
            aim(p, start.fortCenter);
            placement.confirm(start.fortCenter, previewAngle);
          }
          return;
        }
        if (start.pan && drag) return;
        if (!drag && latest.current.onPoint && [0, 2].includes(start.button)) {
          latest.current.onPoint(world);
          return;
        }
        const hit = hitAt(world);
        const site = latest.current.snapshot.map.facilities.find(
          (f) => f.type !== "bridge" && distance(f.position, world) < 3.6,
        );
        if (start.button === 2) {
          if (site && latest.current.onContext && !e.shiftKey)
            latest.current.onContext(world, p);
          else if (hit?.enemy) latest.current.onEnemyTarget(hit.id, e.shiftKey);
          else if (latest.current.onAttackPoint && !e.shiftKey)
            latest.current.onAttackPoint(world, p);
          else if (latest.current.onContext && !e.shiftKey)
            latest.current.onContext(world, p);
          else latest.current.onOrder(world, e.shiftKey);
          return;
        }
        if (start.button !== 0) return;
        if (drag) {
          const a = screenToWorld(start, camera);
          latest.current.onSelect(
            latest.current.snapshot.armies
              .filter(
                (u) =>
                  u.position.x >= Math.min(a.x, world.x) &&
                  u.position.x <= Math.max(a.x, world.x) &&
                  u.position.y >= Math.min(a.y, world.y) &&
                  u.position.y <= Math.max(a.y, world.y),
              )
              .map((a) => a.id),
          );
        } else if (hit?.enemy) {
          latest.current.onEnemyTarget(hit.id, e.shiftKey);
        } else if (site && latest.current.onSiteTarget) {
          latest.current.onSiteTarget(site.id, e.shiftKey);
        } else if (hit) {
          latest.current.onSelect(
            e.shiftKey
              ? [...new Set([...useUI.getState().selected, hit.id])]
              : [hit.id],
          );
        } else latest.current.onSelect([]);
      };
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        const r = app.canvas.getBoundingClientRect(),
          p = { x: e.clientX - r.left, y: e.clientY - r.top },
          before = screenToWorld(p, camera);
        camera.zoom = Math.min(
          34,
          Math.max(0.6, camera.zoom * Math.exp(-e.deltaY * 0.001)),
        );
        camera.x = p.x - before.x * camera.zoom;
        camera.y = p.y - before.y * camera.zoom;
      };
      const context = (e: Event) => e.preventDefault();
      app.canvas.addEventListener("contextmenu", context);
      app.canvas.addEventListener("pointerdown", pointerDown);
      app.canvas.addEventListener("pointermove", pointerMove);
      app.canvas.addEventListener("pointerup", pointerUp);
      app.canvas.addEventListener("pointercancel", () => {
        down = null;
        selection.clear();
      });
      app.canvas.addEventListener("wheel", wheel, { passive: false });
      const viewEvent = (e: Event) => {
        const detail = (e as CustomEvent).detail;
        if (detail === "reset") reset();
        else if (
          detail &&
          typeof detail === "object" &&
          Number.isFinite(detail.x) &&
          Number.isFinite(detail.y)
        ) {
          camera.zoom = Math.max(detail.capture ? 19 : 4, camera.zoom);
          camera.x = app.screen.width / 2 - detail.x * camera.zoom;
          camera.y = app.screen.height / 2 - detail.y * camera.zoom;
        } else if (typeof detail === "number") {
          const mid = { x: app.screen.width / 2, y: app.screen.height / 2 };
          const anchor = screenToWorld(mid, camera);
          camera.zoom = Math.min(34, Math.max(0.6, camera.zoom * detail));
          camera.x = mid.x - anchor.x * camera.zoom;
          camera.y = mid.y - anchor.y * camera.zoom;
        }
      };
      window.addEventListener("battle-camera", viewEvent);
      let previous: Props | undefined,
        previousZoom = 0,
        previousY = NaN,
        previousHeight = 0;
      let terrainReady = false;
      // Wall time lets the last files ascend even when capture freezes the battle.
      const entries = new Map<string, { tick: number; start: number }>();
      let climbing = false;
      const parapet = (
        node: Container,
        id: string,
        point: Point,
        friendly: boolean,
        tick?: number,
      ) => {
        if (tick === undefined) {
          entries.delete(id);
          return;
        }
        const s = latest.current.snapshot;
        const wall = s.map.facilities.find(
          (f) =>
            f.owner === (friendly ? "sheng" : "shuo") &&
            f.type !== "bridge" &&
            Math.hypot(f.position.x - point.x, f.position.y - point.y) <= 3.01,
        );
        if (!wall) return;
        const now = performance.now();
        let entry = entries.get(id);
        if (entry?.tick !== tick) {
          entry = { tick, start: s.tick - tick > 12 ? now - 1600 : now };
          entries.set(id, entry);
        }
        const time = now - entry.start;
        climbing ||= time < 1400;
        const formation = node.getChildByLabel("soldiers")!;
        const dx = wall.position.x - point.x,
          dy = wall.position.y - point.y;
        const k = Math.min(0.75, formation.scale.x);
        formation.scale.set(k);
        const n = formation.children.length;
        for (let i = 0; i < n; i++) {
          const soldier = formation.children[i];
          const progress = Math.max(0, Math.min(1, (time - i * 18) / 960));
          const enter = Math.min(1, progress * 2.5),
            spread = Math.max(0, (progress - 0.4) / 0.6);
          const col = Math.floor(i / 2),
            side = i % 2 ? 1 : -1;
          const x = side * (0.4 + (col % 5) * 0.54),
            y =
              (wall.type === "pass" ? -0.36 - Math.abs(x) * 0.32 : -0.48) -
              (col >= 5 ? 0.78 : 0);
          const gateX =
            soldier.x * k * (1 - enter) + (dx + side * 0.32) * enter;
          const gateY =
            (soldier.y * k + 2.1) * (1 - enter) + (dy + 0.82) * enter;
          soldier.position.set(
            (gateX + side * (Math.abs(x) - 0.32) * spread) / k,
            (gateY +
              (y - 0.82) * spread +
              Math.sin(progress * 32) * 0.09 * (1 - progress)) /
              k,
          );
        }
      };
      app.ticker.add(() => {
        frame++;
        if (
          !useUI.getState().paused &&
          latest.current.snapshot.phase === "battle"
        )
          elapsed += Math.min(64, app.ticker.deltaMS);
        root.position.set(camera.x, camera.y);
        root.scale.set(camera.zoom);
        const s = latest.current.snapshot,
          selected = useUI.getState().selected;
        const state = useUI.getState();
        const changed =
          previous !== latest.current ||
          previousZoom !== camera.zoom ||
          previousY !== camera.y ||
          previousHeight !== app.screen.height;
        if (
          !changed &&
          !climbing &&
          (state.paused ||
            (s.armies.length + s.contacts.length > 40 && frame % 2 === 0))
        )
          return;
        climbing = false;
        if (changed) {
          previous = latest.current;
          previousZoom = camera.zoom;
          previousY = camera.y;
          previousHeight = app.screen.height;
          preview.clear();
          const placement = latest.current.supply?.placement;
          const fortCenter =
            placement && (placement.center ?? down?.fortCenter);
          if (fortCenter)
            drawFort(preview, fortCenter, previewAngle, camera.zoom);
          const visible = [
            ...s.armies.filter((a) => strength(a)),
            ...s.contacts.filter((c) => c.current),
          ];
          formationScale.clear();
          for (const a of visible) {
            let closest = 5.8;
            for (const other of visible)
              if (
                other.id !== a.id &&
                Math.abs(a.position.x - other.position.x) < closest
              )
                closest = Math.min(
                  closest,
                  distance(a.position, other.position),
                );
            formationScale.set(a.id, closest / 5.8);
          }
          labelOffsets = layoutArmyHeaders(
            [
              ...s.armies
                .filter((a) => strength(a) > 0)
                .map((a) => ({ id: a.id, position: a.position, enemy: false })),
              ...s.contacts.map((c) => ({
                id: c.id,
                position: c.position,
                enemy: true,
              })),
            ],
            selected,
            labelScale(),
            {
              top: (6 - camera.y) / camera.zoom,
              bottom: (app.screen.height - 6 - camera.y) / camera.zoom,
            },
          );
        }

        const placeHeader = (node: Container, id: string, enemy: boolean) => {
          // 紧密接敌时按最近间距收拢兵模，番号仍使用独立的避让布局。
          node
            .getChildByLabel("soldiers")
            ?.scale.set(formationScale.get(id) ?? 1);
          const k = labelScale(),
            base = enemy ? -3 : 0,
            offset = (labelOffsets.get(id) ?? 0) + (base - 5.55) * (1 - k);
          // 近景将旗帜挂在番号左侧，给前后两排部队留出空间。
          const standard = node.getChildByLabel("standard")!;
          standard.scale.set(Math.min(k, 1));
          if (k < 1)
            standard.position.set(-6.1 * k, (base - 4.25) * k + offset);
          else standard.position.set(0, 0);
          for (const name of ["unit-plaque", "healthbar"]) {
            const child = node.getChildByLabel(name)!;
            child.scale.set(k);
            child.y = offset;
          }
          const title = node.getChildByLabel("unit-name") as Text;
          const count = node.getChildByLabel("unit-count") as Text;
          title.scale.set(0.1 * k);
          if (title.width > 7.2 * k) title.width = 7.2 * k;
          title.y = (-8.3 + base) * k + offset;
          count.scale.set(0.1 * k);
          count.y = (-6.98 + base) * k + offset;
        };
        lines.clear();
        waypointMarks.clear();
        for (const label of waypointLabels) label.visible = false;
        overlays.clear();
        flight.clear();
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
            const { x, y } = f.position;
            const color =
              f.owner === "sheng"
                ? "#008779"
                : f.owner === "shuo"
                  ? "#c33a23"
                  : "#957438";
            overlays
              .moveTo(x - 1.65, y - 1.25)
              .lineTo(x - 1.65, y - 3.55)
              .stroke({ color: "#4f3420", width: 0.14 })
              .poly([
                x - 1.65,
                y - 3.55,
                x + 0.05,
                y - 3.25,
                x - 0.44,
                y - 2.86,
                x + 0.05,
                y - 2.48,
                x - 1.65,
                y - 2.58,
              ])
              .fill(color)
              .stroke({ color: "#ffe3a0", width: 0.09 });
            if (
              s.armies.some(
                (a) =>
                  a.orders[0]?.targetSiteId === f.id &&
                  useUI.getState().selected.includes(a.id),
              )
            ) {
              overlays
                .circle(x, y, 3.8)
                .stroke({ color: "#a42718", width: 0.24 });
              overlays
                .circle(x, y, 3.58)
                .stroke({ color: "#ffe498", width: 0.12 });
            }
          }
        }
        const layer = useUI.getState().layer;
        if (changed) {
          fogContext.globalCompositeOperation = "source-over";
          fogContext.clearRect(0, 0, 512, 512);
          fogContext.fillStyle = "#233e354d";
          fogContext.fillRect(0, 0, 512, 512);
          fogContext.globalCompositeOperation = "destination-out";
          for (const a of s.armies) {
            if (!strength(a)) continue;
            const x = (a.position.x * 512) / s.map.size,
              y = (a.position.y * 512) / s.map.size,
              g = fogContext.createRadialGradient(
                x,
                y,
                (17 * 512) / s.map.size,
                x,
                y,
                (24 * 512) / s.map.size,
              );
            g.addColorStop(0, "#000");
            g.addColorStop(1, "#0000");
            fogContext.fillStyle = g;
            fogContext.beginPath();
            fogContext.arc(x, y, (24 * 512) / s.map.size, 0, Math.PI * 2);
            fogContext.fill();
          }
          fog.texture.source.update();
        }
        if (s.phase === "deployment" && s.map.battlefield) {
          const drawn = new Set<string>();
          for (const a of s.armies) {
            if (selected.length && !selected.includes(a.id)) continue;
            const p = marchAssembly(s.map, a);
            const key = p.x + "," + p.y;
            if (drawn.has(key)) continue;
            drawn.add(key);
            overlays
              .circle(p.x, p.y, ASSEMBLY_RADIUS)
              .fill({ color: "#487f70", alpha: 0.13 })
              .stroke({ color: "#f4e7b4", width: 0.22 });
          }
        } else if (s.phase === "deployment")
          overlays
            .rect(
              ((latest.current.deploymentSide === "east"
                ? 80
                : latest.current.deploymentSide === "west"
                  ? 0
                  : 14) *
                s.map.size) /
                128,
              (12 * s.map.size) / 128,
              ((latest.current.deploymentSide ? 48 : 34) * s.map.size) / 128,
              (104 * s.map.size) / 128,
            )
            .fill({ color: "#487f70", alpha: 0.13 })
            .stroke({ color: "#f4e7b4", width: 0.15 });
        if (layer === "territory" || layer === "supply" || layer === "intel") {
          for (const a of s.armies)
            if (strength(a))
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
        terrainLayer.visible = layer === "terrain";
        if (terrainLayer.visible && !terrainReady) {
          terrainReady = true;
          const colors: Record<string, string> = {
            forest: "#477754",
            hill: "#a99a56",
            marsh: "#708bb0",
            mountain: "#515e63",
            river: "#4d87a8",
          };
          for (let y = 0; y < s.map.size; y += 2)
            for (let x = 0; x < s.map.size; x += 2) {
              const color = colors[s.map.cells[y * s.map.size + x]];
              if (color)
                terrainLayer.rect(x, y, 2, 2).fill({ color, alpha: 0.2 });
            }
        }
        for (const [i, label] of baseLabels.entries()) {
          const base = latest.current.supply?.bases[i];
          label.visible =
            !!base && (base.hp < base.cap || base.returnees !== undefined);
          if (base && label.visible) {
            label.text =
              base.name +
              (base.hp < base.cap ? " · " + base.hp + " / " + base.cap : "") +
              (base.returnees !== undefined ? " · 溃兵 " + base.returnees : "");
            label.scale.set(1 / camera.zoom);
            // Keep wall durability clear of the garrison's name and headcount.
            const occupied =
              s.armies.some(
                (a) =>
                  a.orders[0]?.kind === "defend" &&
                  a.orders[0].garrisonId &&
                  distance(a.position, base.position) <= 3.01,
              ) ||
              s.contacts.some(
                (c) =>
                  c.current &&
                  c.postedAt !== undefined &&
                  distance(c.position, base.position) <= 3.01,
              );
            if (base.returnees !== undefined || occupied) {
              label.anchor.set(0.5, 0);
              label.position.set(base.position.x, base.position.y + 5.8);
            } else {
              label.anchor.set(0.5, 1);
              label.position.set(base.position.x, base.position.y - 3.7);
            }
          }
        }
        if (latest.current.supply) {
          drawSupply(
            lines,
            latest.current.supply,
            camera.zoom,
            layer === "supply",
          );
        } else if (layer === "supply") {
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
                (5.4 * Math.min(100, a.morale)) / 100,
                0.45,
              )
              .fill(
                a.morale < 30
                  ? "#ae6248"
                  : a.morale > 100
                    ? "#ffb744"
                    : "#e1ce88",
              );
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
          node.alpha = isConcealed(a) ? 0.55 : 1;
          if (isConcealed(a))
            overlays
              .circle(a.position.x, a.position.y, 4)
              .stroke({ color: "#3d7869", width: 0.14, alpha: 0.7 });
          const ring = node.children[0] as Graphics;
          ring.clear();
          if (selected.includes(a.id))
            ring
              .ellipse(0, 0.4, 3.7, 2.3)
              .fill({ color: "#f8efba", alpha: 0.2 })
              .stroke({ color: "#faf0b9", width: 0.18 });
          (node.getChildByLabel("unit-name") as Text).text =
            a.name +
            (isConcealed(a)
              ? " · 潜"
              : a.orders[0]?.kind === "defend" && a.orders[0].garrisonId
                ? " · 驻"
                : "");
          placeHeader(node, a.id, false);
          (node.children.at(-1) as Text).text = strength(a).toLocaleString();
          const hp = node.getChildByLabel("healthbar") as Graphics;
          hp.clear()
            .roundRect(-3.6, -6.2, 7.2, 0.62, 0.15)
            .fill("#102a28")
            .roundRect(
              -3.5,
              -6.1,
              7 *
                Math.min(
                  1,
                  strength(a) / Math.max(strength(a), armyInitialStrength(a)),
                ),
              0.42,
              0.1,
            )
            .fill("#4bb5a9");
          const facing = a.facing,
            dx = Math.cos(facing),
            dy = Math.sin(facing);
          overlays
            .poly([
              a.position.x + dx * 4.3,
              a.position.y + dy * 4.3,
              a.position.x + dx * 3 - dy * 0.6,
              a.position.y + dy * 3 + dx * 0.6,
              a.position.x + dx * 3 + dy * 0.6,
              a.position.y + dy * 3 - dx * 0.6,
            ])
            .fill("#f2dfa7");
          if (
            a.orders[0]?.kind === "defend" &&
            ["lightInfantry", "heavyInfantry", "spearmen"].includes(
              a.cohorts[0].troopType,
            )
          )
            overlays
              .roundRect(a.position.x - 2.8, a.position.y - 3, 5.6, 5.6, 0.2)
              .stroke({ color: "#b9d9cd", width: 0.22 });
          if (
            a.charge &&
            ["preparing", "charging", "impact"].includes(a.charge.phase)
          ) {
            overlays
              .circle(a.position.x, a.position.y, 4)
              .stroke({ color: "#f1bc63", width: 0.25 });
            if (a.charge.phase === "preparing")
              overlays
                .rect(
                  a.position.x - 2.5,
                  a.position.y + 3.3,
                  (a.charge.progress / 100) * 5,
                  0.35,
                )
                .fill("#e6b669");
          }
          const square =
            (a.orders[0]?.kind === "defend" ||
              (a.skill?.until ?? 0) > s.tick) &&
            ["lightInfantry", "heavyInfantry", "spearmen"].includes(
              a.cohorts[0].troopType,
            );
          const shooting =
            a.cohorts[0].troopType === "archers" && a.combat?.tick === s.tick
              ? s.contacts.find(
                  (c) => c.current && c.id === a.combat?.targetArmyId,
                )
              : undefined;
          animate(
            node,
            a.cohorts[0].troopType,
            false,
            shooting
              ? Math.atan2(
                  shooting.position.y - a.position.y,
                  shooting.position.x - a.position.x,
                )
              : a.facing,
            (a.status === "marching" || a.status === "retreating") &&
              a.charge?.phase !== "preparing",
            a.charge?.phase === "charging",
            !!shooting,
            square,
          );
          parapet(
            node,
            a.id,
            a.position,
            true,
            a.orders[0]?.kind === "defend" && a.orders[0].garrisonId
              ? a.orders[0].issuedAt
              : undefined,
          );
          if (shooting)
            arrows(
              flight,
              a.position,
              shooting.position,
              (elapsed % 840) / 840,
              !!a.combat?.skillName,
              false,
              camera.zoom,
            );
          if (selected.includes(a.id)) {
            drawArmyOrders(
              lines,
              waypointMarks,
              a,
              s.contacts,
              camera.zoom,
              selected.length === 1 ? waypointLabels : [],
              latest.current.attackRoute,
            );
          }
        }
        for (const contact of s.contacts) active.add(contact.id);
        for (const [id, node] of units)
          if (!active.has(id)) node.visible = false;
        for (const contact of s.contacts) {
          const p = contact.position;
          if (contact.current) {
            const dx = Math.cos(contact.facing),
              dy = Math.sin(contact.facing);
            overlays
              .poly([
                p.x + dx * 4.3,
                p.y + dy * 4.3,
                p.x + dx * 3 - dy * 0.6,
                p.y + dy * 3 + dx * 0.6,
                p.x + dx * 3 + dy * 0.6,
                p.y + dy * 3 - dx * 0.6,
              ])
              .fill("#d9967d");
          }
          if (contact.type) {
            let node = units.get(contact.id);
            if (node && node.label !== contact.type) {
              node.destroy({ children: true });
              units.delete(contact.id);
              node = undefined;
            }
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
            const shooting =
              contact.type === "archers" &&
              contact.current &&
              contact.combat &&
              s.tick - contact.combat.tick <= 10
                ? s.armies.find(
                    (a) =>
                      a.id === contact.combat?.targetArmyId && strength(a) > 0,
                  )
                : undefined;
            animate(
              node,
              contact.type,
              true,
              shooting
                ? Math.atan2(
                    shooting.position.y - p.y,
                    shooting.position.x - p.x,
                  )
                : contact.facing,
              contact.current &&
                (contact.status === "marching" ||
                  contact.status === "retreating") &&
                !(
                  contact.intent === "charge" &&
                  (contact.chargeProgress ?? 0) < 100
                ),
              contact.intent === "charge",
              !!shooting,
              !!contact.formation,
            );
            if (shooting)
              arrows(
                flight,
                p,
                shooting.position,
                (elapsed % 840) / 840,
                !!contact.combat?.skillName,
                true,
                camera.zoom,
              );
            (node.getChildByLabel("unit-name") as Text).text =
              contact.name +
              (contact.current && contact.status === "routed" ? " · 溃" : "");
            placeHeader(node, contact.id, true);
            parapet(
              node,
              contact.id,
              p,
              false,
              contact.current ? contact.postedAt : undefined,
            );
            const hp = node.getChildByLabel("healthbar") as Graphics;
            hp.clear()
              .roundRect(-3.6, -9.2, 7.2, 0.62, 0.15)
              .fill("#422d28")
              .roundRect(
                -3.5,
                -9.1,
                7 *
                  Math.min(
                    1,
                    (contact.count ?? 1) /
                      Math.max(1, contact.maxCount ?? contact.count ?? 1),
                  ),
                0.42,
                0.1,
              )
              .fill("#d66b59");
            if (contact.formation)
              overlays
                .roundRect(p.x - 2.8, p.y - 3, 5.6, 5.6, 0.2)
                .stroke({ color: "#dc9986", width: 0.22 });
            (node.children.at(-1) as Text).text = contact.current
              ? (contact.count?.toLocaleString() ?? "兵力不明")
              : `旧报 · ${Math.floor(contact.seenAt / 60)}时`;
          } else {
            let unknown = units.get(contact.id);
            if (unknown && unknown.label !== "unknown") {
              unknown.destroy({ children: true });
              units.delete(contact.id);
              unknown = undefined;
            }
            if (!unknown) {
              unknown = new Container();
              unknown.label = "unknown";
              const text = new Text({
                text: "不明军团 · 兵力不明",
                style: { fontFamily: "serif", fontSize: 12, fill: "#754a3f" },
              });
              text.anchor.set(0.5);
              text.scale.set(0.1);
              text.position.set(0, -7.2);
              unknown.addChild(text);
              units.set(contact.id, unknown);
              unitLayer.addChild(unknown);
            }
            unknown.visible = true;
            unknown.position.set(p.x, p.y);
            unknown.alpha = contact.current ? 1 : 0.42;
            unknown.children[0].scale.set(0.1 * labelScale());
            unknown.children[0].y =
              -8.55 - 1.65 * labelScale() + (labelOffsets.get(contact.id) ?? 0);
            if (!contact.current) continue;
            overlays
              .roundRect(
                p.x - 3.6 * labelScale(),
                p.y -
                  8.55 -
                  0.65 * labelScale() +
                  (labelOffsets.get(contact.id) ?? 0),
                7.2 * labelScale(),
                0.62 * labelScale(),
                0.15,
              )
              .fill("#7f5950")
              .stroke({ color: "#d89987", width: 0.1 });
            overlays
              .circle(p.x, p.y, 3)
              .fill({
                color: "#9b4d40",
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
        for (const a of s.armies.filter(
          (a) =>
            strength(a) > 0 &&
            a.status === "fighting" &&
            a.combat?.tick === s.tick &&
            s.contacts.some(
              (c) =>
                c.current && !c.destroyed && c.id === a.combat?.targetArmyId,
            ),
        )) {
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
      cleanup = () => {
        window.removeEventListener("battle-camera", viewEvent);
        for (const texture of textures.values()) texture.destroy(true);
        textures.clear();
      };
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
  }, [
    props.snapshot.identity?.sheng,
    props.snapshot.identity?.shuo,
    props.snapshot.map.id,
    props.snapshot.map.size,
    props.snapshot.map.battlefield?.revision,
  ]);
  return <div className="battle-canvas" ref={el} />;
}
