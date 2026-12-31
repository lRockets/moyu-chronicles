import type { HeroState } from '../../types';
import { legLength, type Rig } from './model';

const tau = 2 * Math.PI;
export const pixelsPerMetre = 56;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const blend = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(t: number) {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
}

// A cycle is two steps. During stance the ankle travels backwards at ground speed.
// Solve the two equal leg segments in the sagittal plane, then level the boot.
function legs(
  rig: Rig,
  cycle: number,
  run: number,
  height: number,
  ride: number,
  fall: number,
  brace: number
) {
  const stance = 0.32;
  for (const { s, thigh, shin, boot } of [rig.left, rig.right]) {
    const phase = (cycle + (s < 0 ? 0.5 : 0)) % 1;
    const swing = clamp((phase - stance) / (1 - stance));
    const lift = Math.sin(swing * Math.PI);
    const travel = phase < stance ? 0.5 - phase / stance : ease(swing) - 0.5 - 0.22 * Math.sin(tau * swing);
    const z = blend(blend(s * (0.13 + 0.11 * brace), travel * stance * stride, run), -0.426, fall);
    const y = height - 0.124 - 0.32 * lift * run;
    const knee = 2 * Math.acos(clamp(Math.hypot(y, z) / (2 * legLength)));
    const hip = -Math.atan2(z, y) - knee / 2;
    thigh.rotation.set(
      blend(hip, -1.26, ride),
      s * 0.086,
      s * (blend(0.16, 0.045, run) + ride * 0.46 + brace * 0.1),
      'ZXY'
    );
    shin.rotation.x = blend(knee, 1.64, ride);
    boot.rotation.x = blend(-hip - knee + 0.68 * lift * run * (1 - swing), -0.24, ride) + fall * 1.24;
  }
}

const stride = 2.1;
export class WarriorMotion {
  private time = -1;
  private cycle = 0;
  private x = 0;
  private y = 0;
  private yaw = 0;
  private run = 0;

  pose(rig: Rig, h: HeroState, t: number, deathTime: number | null) {
    const { root, hips, spine, chest, head, left, right, cape, hem, sword } = rig;
    const reset = this.time < 0 || t < this.time || t - this.time > 0.3;
    const dt = reset ? 0 : t - this.time;
    const distance = Math.hypot(h.x - this.x, h.y - this.y);
    const target = Math.PI / 2 - h.facing;
    const diff = target - this.yaw;
    const attack = h.attackAnimTimer > 0 && deathTime === null;
    const dash = deathTime === null ? clamp((h.dashAnimTimer ?? 0) / 0.24) : 0;
    if (reset || distance > 65) this.yaw = target;
    else
      this.yaw +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * (attack || dash ? 32 : 17)));
    const ride = h.mountedPetId && deathTime === null ? 1 : 0;
    const moving = h.isMoving && !ride && !dash && deathTime === null && distance > 0.01 && distance < 65;
    if (moving && dt > 0) this.cycle = (this.cycle + distance / (stride * pixelsPerMetre)) % 1;
    this.run = reset ? 0 : blend(this.run, moving ? 1 : 0, 1 - Math.exp(-dt * 20));
    this.time = t;
    this.x = h.x;
    this.y = h.y;

    const fall = deathTime === null ? 0 : ease(deathTime / 0.56);
    const flinch = deathTime === null ? Math.sin(clamp(h.hurtFlash / 0.12) * Math.PI) : 0;
    const evade = Math.sin(dash * Math.PI);
    const run = this.run * (1 - ride) * (1 - fall) * (1 - evade);
    const breath = Math.sin(t * 2.8);
    const swing = -Math.sin((this.cycle - 0.16) * tau) * run;
    const bounce = -Math.cos((this.cycle - 0.16) * tau * 2) * run;
    const kind = h.attackAnimKind;
    const p = attack ? clamp(1 - h.attackAnimTimer / (h.attackAnimDuration || 0.34)) : 0;
    const spin = kind === 'spin';
    const aerial = kind === 'combo';
    const high = kind === 'xp' || kind === 'cast';
    const backhand = h.attackAnimCombo === 2;
    // Wind up, accelerate through contact, settle back into guard.
    const wind = high ? 0.34 : aerial ? 0.11 : 0.2;
    const cut = ease((p - wind) / (high ? 0.29 : aerial ? 0.28 : 0.31));
    const active = ease(p / wind) * (1 - ease((p - 0.62) / 0.38));
    const sweep = (cut * 2 - 1) * (backhand ? -1 : 1);
    const brace = active * (1 - run) * (1 - ride);
    const jump = (high ? 0.38 : aerial ? 0.3 : spin ? 0.138 : 0) * Math.sin(p * Math.PI) * (1 - ride);
    const height = blend(0.958 + 0.054 * bounce - 0.034 * run - 0.085 * brace - 0.162 * evade, 0.514, fall);
    const turn = spin ? tau * ease(p) : 0;
    root.rotation.y = this.yaw + turn;
    hips.position.set(-0.036 * swing, height + jump + ride * 0.034 * Math.sin(t * 11), 0.085 * brace * cut);
    hips.rotation.set(0, -0.108 * swing + (spin ? 0 : 0.22 * sweep * active), -0.041 * swing);
    legs(rig, this.cycle, run, height, ride, fall, brace);

    const twist = active * (spin ? -0.45 : high ? -0.22 : sweep * 0.82);
    spine.rotation.set(
      0.063 + 0.21 * run + 0.59 * evade - 0.23 * flinch + 0.56 * fall + active * (0.36 * cut - 0.16),
      twist * 0.42,
      -0.07 * evade
    );
    chest.rotation.set(
      -0.052 + 0.029 * breath + 0.16 * fall,
      twist * 0.58 + 0.33 * swing,
      -0.045 * swing + 0.1 * flinch
    );
    head.rotation.set(
      -0.09 * run - 0.29 * evade - 0.12 * flinch + 0.53 * fall - 0.025 * breath,
      -0.7 * twist - 0.185 * swing,
      0.03 * swing
    );

    left.arm.rotation.set(
      0.06 + 0.87 * swing + 0.56 * evade + 0.27 * fall + active * (0.65 * cut - 0.34),
      0.16,
      0.25 + 0.43 * active,
      'YXZ'
    );
    left.elbow.rotation.x = -0.42 - 0.81 * run - 0.62 * active - 0.34 * ride;
    right.arm.rotation.set(
      blend(
        -0.196 - 0.52 * swing + 0.23 * evade - 0.09 * fall,
        spin ? -1.34 : high ? -2.66 + cut * 1.67 : -1.54 + 0.35 * sweep,
        active
      ),
      blend(-0.16, spin ? -1.28 : high ? 0 : 0.67 * sweep, active),
      -0.29 - 0.1 * run - 0.12 * evade - 0.23 * active,
      'YXZ'
    );
    right.elbow.rotation.x = blend(
      -1.035 + 0.19 * run + 0.11 * evade + 0.28 * fall + 0.046 * breath,
      spin ? -0.23 : high ? -0.42 : -0.4 - 0.23 * (1 - cut),
      active
    );
    right.hand.rotation.set(
      blend(
        0.51 + 0.18 * run + 0.04 * evade - 0.16 * fall,
        spin ? 1.57 : high ? 1.48 : 1.72 + 0.21 * sweep,
        active
      ),
      -0.14,
      0.06
    );
    sword.rotation.z = 0.15 + 0.67 * active;
    cape.rotation.set(
      0.22 + 0.44 * run + 0.59 * evade + 0.42 * active + 0.045 * Math.sin(t * 4),
      -0.25 * twist,
      0.15 * swing
    );
    hem.rotation.set(
      -0.15 + 0.138 * Math.sin(t * 5.2 - 0.8) + 0.15 * bounce,
      -0.16 * twist,
      0.07 * Math.sin(t * 4.5)
    );
    return jump * pixelsPerMetre;
  }
}
