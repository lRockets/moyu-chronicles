import type { Particle } from '../types';

export class ParticlePool {
  private free: Particle[] = [];
  active: Particle[] = [];
  take() { return this.free.pop() ?? {} as Particle; }
  reset() {
    for (const p of this.active) if (this.free.length < 512) this.free.push(p);
    this.active.length = 0;
  }
  step(dt: number) {
    let n = 0;
    for (const p of this.active) {
      p.life -= dt;
      if (p.life <= 0) {
        if (this.free.length < 512) this.free.push(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= 220 * dt;
      p.alpha = p.life / p.maxLife;
      this.active[n++] = p;
    }
    this.active.length = n;
  }
}
