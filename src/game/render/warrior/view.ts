import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import type { HeroState } from '../../types';
import { makeWarrior } from './model';
import { pixelsPerMetre, WarriorMotion } from './motion';

const size = 5 * pixelsPerMetre;
const top = 3.75 * pixelsPerMetre;

/** One transparent pass, composited at the same depth as the other map actors. */
export class WarriorView {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-2.5, 2.5, 3.75, -1.25, 0.1, 20);
  private readonly motion = new WarriorMotion();
  private readonly warrior = makeWarrior();
  private readonly renderer: WebGLRenderer;
  private resolution = 0;
  private jump = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    if (!context) throw new Error('WebGL 2 unavailable');
    this.renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    this.camera.position.set(0, 3.6, 10);
    this.camera.lookAt(0, 0, 0);
    const key = new DirectionalLight(0xffe6c7, 2.45);
    key.position.set(-4, 6, 4);
    const rim = new DirectionalLight(0x93ccff, 3.3);
    rim.position.set(3, 3, -4);
    this.scene.add(this.warrior.mesh, new HemisphereLight(0xf4f8ff, 0xb2a0a2, 1.02), key, rim);
  }

  render(hero: HeroState, t: number, death: number | null, economy: boolean) {
    if (this.renderer.getContext().isContextLost()) return false;
    const resolution = economy ? size : 2 * size;
    if (this.resolution !== resolution) {
      this.renderer.setSize(resolution, resolution, false);
      this.resolution = resolution;
    }
    this.jump = this.motion.pose(this.warrior.rig, hero, t, death);
    this.warrior.mesh.material.emissive.setHex(hero.hurtFlash > 0 ? 0xa53b30 : 0);
    this.renderer.render(this.scene, this.camera);
    return true;
  }

  get lift() {
    return this.jump;
  }
  draw(ctx: CanvasRenderingContext2D, dy = 0, alpha = 1, glow?: string) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = 12;
    }
    ctx.drawImage(this.renderer.domElement, -size / 2, dy - top, size, size);
    ctx.restore();
  }
  dispose() {
    const { mesh } = this.warrior;
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.skeleton.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
