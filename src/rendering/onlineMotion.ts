import type { Observation, Point } from "../core/types";

interface Track {
  from: Point;
  to: Point;
}

// Interpolate the two public views in wall time. Orders, visibility, combat,
// numbers and hit outcomes come exclusively from the latest host snapshot.
export class OnlineMotion {
  private previous?: Observation;
  private tick = -1;
  private start = 0;
  private duration = 0;
  private paths = new Map<string, Track>();
  sample(view: Observation, now: number) {
    if (view.phase !== "battle" || view.result) {
      this.previous = undefined;
      this.tick = -1;
      this.paths.clear();
      return view;
    }
    if (this.tick !== view.tick) {
      const gap = view.tick - this.tick;
      this.paths.clear();
      if (this.previous && gap > 0 && gap <= 4 && now - this.start < 250) {
        const previous = new Map<string, Point>();
        for (const a of this.previous.armies) previous.set(a.id, a.position);
        for (const c of this.previous.contacts)
          if (c.current) previous.set(c.id, c.position);
        for (const u of [...view.armies, ...view.contacts]) {
          if ("current" in u && !u.current) continue;
          const from = previous.get(u.id),
            to = u.position;
          if (!from) continue;
          const distance = Math.hypot(from.x - to.x, from.y - to.y);
          if (distance > 0 && distance < 2.5)
            this.paths.set(u.id, { from, to });
        }
      }
      this.tick = view.tick;
      this.start = now;
      this.duration = Math.min(100, 50 * gap);
    }
    this.previous = view;
    const t = (now - this.start) / this.duration;
    if (t >= 1) this.paths.clear();
    if (!this.paths.size) return view;
    const move = <T extends { id: string; position: Point }>(u: T): T => {
      const track = this.paths.get(u.id);
      if (!track || ("current" in u && !u.current)) return u;
      const { from, to } = track;
      return {
        ...u,
        position: {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
        },
      };
    };
    return {
      ...view,
      armies: view.armies.map(move),
      contacts: view.contacts.map(move),
    };
  }
}
