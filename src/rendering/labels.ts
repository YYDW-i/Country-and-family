import type { Point } from "../core/types";

// Screen pixels. No global stacking: a marker always stays with its own unit.
export const COUNT_ZOOM = 6;
export function armyMarker(
  zoom: number,
  scale: number,
  top: number,
  hasCount: boolean,
) {
  const width = Math.max(6, Math.min(42, Math.round(4.6 * zoom * scale)));
  const fontSize =
    hasCount && zoom >= COUNT_ZOOM && width >= 16
      ? Math.max(10, Math.min(14, Math.round(zoom * 0.37 + 9)))
      : 0;
  const height = zoom < COUNT_ZOOM ? 3 : 5;
  const extent = Math.ceil(2.48 * scale * zoom) + 2;
  const total = height + (fontSize ? fontSize + 3 : 0);
  // Flip only at the viewport edge, never displace labels to a different row.
  const y = top - extent - total < 1 ? extent : -extent - total;
  return { width, height, y, fontSize, total };
}
export type Marker = ReturnType<typeof armyMarker>;
export function markerHit(
  p: Point,
  origin: Point,
  zoom: number,
  marker?: Marker,
) {
  if (!marker) return false;
  const y = (p.y - origin.y) * zoom;
  return (
    Math.abs(p.x - origin.x) * zoom <= marker.width / 2 + 1 &&
    y >= marker.y - 1 &&
    y <= marker.y + marker.total + 1
  );
}
