import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { makeWarrior } = await vite.ssrLoadModule('/src/game/render/warrior/model.ts');
const { WarriorMotion } = await vite.ssrLoadModule('/src/game/render/warrior/motion.ts');

function actor() {
  const { rig, mesh } = makeWarrior();
  const motion = new WarriorMotion();
  const hero = { x: 0, y: 0, isMoving: false, facing: Math.PI / 2, attackAnimTimer: 0, hurtFlash: 0 };
  const frame = (time, death = null) => {
    motion.pose(rig, hero, time, death);
    mesh.updateMatrixWorld(true);
    return new Vector3(0, 0, 1.302).applyMatrix4(rig.sword.matrixWorld);
  };
  return { rig, mesh, hero, frame };
}

test('战士铠甲和披风共用骨架，蒙皮权重归一化，剑绑定右手', () => {
  const { rig, mesh } = actor();
  assert.ok(mesh.isSkinnedMesh);
  assert.equal(rig.sword.parent, rig.right.hand);
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let cloth = false;
  for (let i = 0; i < skinWeight.count; i++) {
    const a = skinWeight.getX(i),
      b = skinWeight.getY(i);
    assert.ok(Math.abs(a + b - 1) < 1e-6);
    assert.ok(mesh.skeleton.bones[skinIndex.getX(i)]);
    if (a > 0 && b > 0) {
      assert.equal(mesh.skeleton.bones[skinIndex.getY(i)], rig.hem);
      cloth = true;
    }
  }
  assert.ok(cloth);
});

test('按移动距离换脚，暂停时定格，跨越角度边界走最短路径', () => {
  const { rig, hero, frame } = actor();
  hero.isMoving = true;
  const strides = [];
  for (let i = 0; i <= 60; i++) {
    hero.x = (i * 235) / 60;
    const tip = frame(i / 60);
    assert.ok(tip.y > 0);
    if (i > 25) {
      const left = rig.left.boot.getWorldPosition(new Vector3());
      const right = rig.right.boot.getWorldPosition(new Vector3());
      strides.push(left.y - right.y);
    }
  }
  assert.ok(Math.max(...strides) > 0.2 && Math.min(...strides) < -0.2);
  assert.ok(frame(1).equals(frame(1)));
  hero.facing = Math.PI - 0.01;
  frame(2);
  const before = rig.root.rotation.y;
  hero.facing = -Math.PI + 0.01;
  frame(2.02);
  assert.ok(Math.abs(rig.root.rotation.y - before) < 0.02);
});

test('挥剑、连斩、旋风、爆发、闪避和倒地时剑尖保持在地面以上', () => {
  const { rig, hero, frame } = actor();
  let time = 0;
  for (const kind of ['slash', 'combo', 'spin', 'xp', 'dash', 'death']) {
    hero.attackAnimKind = kind;
    hero.attackAnimDuration = 1;
    const start = frame(++time);
    let range = 0;
    for (let i = 0; i <= 60; i++) {
      const p = i / 60;
      hero.attackAnimTimer = kind === 'dash' || kind === 'death' ? 0 : 1 - p;
      hero.dashAnimTimer = kind === 'dash' ? (1 - p) * 0.24 : 0;
      const tip = frame(time + p, kind === 'death' ? p : null);
      assert.ok(tip.y > 0, kind);
      range = Math.max(range, tip.distanceTo(start));
    }
    assert.ok(range > 0.4, kind);
    if (kind === 'death') assert.ok(rig.hips.position.y < 0.6);
  }
});
