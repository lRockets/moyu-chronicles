import { MAPS, PROP_COLLISION_RADIUS } from '../data';
import type { MapId, MapProp } from '../types';

type Point = { x: number; y: number };
const cell = 32;
const bucket = 160;
const key = (x: number, y: number) => x + y * 1024;
const radius = (p: MapProp) => (PROP_COLLISION_RADIUS[p.kind] ?? 0) * p.scale;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Static props are indexed once per map. The same collision radii drive steering and physics.
export class Navigation {
  private cells = new Map<number, MapProp[]>();
  private path: Point[] = [];
  private goal?: Point;
  private retry = 0;
  constructor(private id: MapId) {
    for (const p of MAPS[id].props) {
      if (!radius(p)) continue;
      const reach = radius(p) + 128;
      for (let x = Math.floor((p.x - reach) / bucket); x <= (p.x + reach) / bucket; x++) {
        for (let y = Math.floor((p.y - reach) / bucket); y <= (p.y + reach) / bucket; y++) {
          const k = key(x, y);
          const list = this.cells.get(k) ?? [];
          list.push(p);
          this.cells.set(k, list);
        }
      }
    }
  }

  nearby(p: Point) {
    return this.cells.get(key(Math.floor(p.x / bucket), Math.floor(p.y / bucket))) ?? [];
  }

  private clear(a: Point, b: Point) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = dx * dx + dy * dy || 1;
    return !MAPS[this.id].props.some(p => {
      if (!radius(p)) return false;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
      return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2 < (radius(p) + 17.99) ** 2;
    });
  }

  steer(start: Point, end: Point, now: number): Point {
    if (this.clear(start, end)) {
      this.goal = undefined;
      return end;
    }
    if (!this.goal || distance(end, this.goal) > 48 || now >= this.retry) {
      this.goal = { ...end };
      this.path = this.search(start, end);
      this.retry = now + 1200;
    }
    while (this.path.length > 1 && (distance(start, this.path[0]) < 6 || this.clear(start, this.path[1]))) this.path.shift();
    return this.path[0] ?? end;
  }

  // A* returns the nearest reachable point if a click lands inside an obstacle.
  private search(start: Point, goal: Point) {
    type Node = Point & { cost: number; estimate: number; parent?: Node };
    const map = MAPS[this.id];
    const root: Node = { x: start.x, y: start.y, cost: 0, estimate: distance(start, goal) };
    let closest = root;
    const open = [root], costs = new Map<number, number>();
    const closed = new Set<number>();
    const index = (p: Point) => key(Math.round(p.x / cell), Math.round(p.y / cell));
    while (open.length) {
      let best = 0;
      for (let n = 1; n < open.length; n++) if (open[n].estimate < open[best].estimate) best = n;
      const cur = open.splice(best, 1)[0];
      if (closed.has(index(cur))) continue;
      closed.add(index(cur));
      if (distance(cur, goal) < distance(closest, goal)) closest = cur;
      if (this.clear(cur, goal)) { closest = cur; break; }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const x = cur.x + dx * cell, y = cur.y + dy * cell;
        if (x < 40 || y < 40 || x > map.width - 40 || y > map.height - 40) continue;
        const k = index({ x, y }), cost = cur.cost + cell * Math.hypot(dx, dy);
        if (closed.has(k) || cost >= (costs.get(k) ?? Infinity)) continue;
        if (this.nearby({x,y}).some(p => distance(p, {x,y}) < radius(p) + 24) || !this.clear(cur,{x,y})) continue;
        costs.set(k, cost);
        open.push({ x, y, cost, estimate: cost + distance({x,y}, goal), parent: cur });
      }
    }
    const path: Point[] = [];
    for (let n: Node | undefined = closest; n?.parent; n = n.parent) path.push({ x:n.x, y:n.y });
    return path.reverse();
  }
}
