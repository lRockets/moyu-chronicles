import {
  ACESFilmicToneMapping,
  BackSide,
  BoxGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { HeroState } from '../../types';
import { makeWarrior } from './model';
import { pixelsPerMetre, WarriorMotion } from './motion';

const size = 5 * pixelsPerMetre;
const top = 3.75 * pixelsPerMetre;

function createStudioEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(renderer);
  const envScene = new Scene();
  const room = new Mesh(
    new BoxGeometry(10, 10, 10),
    new MeshBasicMaterial({ color: 0x1b2030, side: BackSide })
  );
  const keyPanel = new Mesh(
    new BoxGeometry(4, 3, 0.2),
    new MeshBasicMaterial({ color: 0xfff0d6 })
  );
  keyPanel.position.set(-3, 3.5, 4);
  const rimPanel = new Mesh(
    new BoxGeometry(4.5, 2.8, 0.2),
    new MeshBasicMaterial({ color: 0xffc86b })
  );
  rimPanel.position.set(3.2, 2.4, -4);
  const bouncePanel = new Mesh(
    new BoxGeometry(5, 0.2, 5),
    new MeshBasicMaterial({ color: 0x523026 })
  );
  bouncePanel.position.set(0, -4.2, 0);
  envScene.add(room, keyPanel, rimPanel, bouncePanel);
  const target = pmrem.fromScene(envScene, 0.04);
  room.geometry.dispose();
  (room.material as MeshBasicMaterial).dispose();
  keyPanel.geometry.dispose();
  (keyPanel.material as MeshBasicMaterial).dispose();
  rimPanel.geometry.dispose();
  (rimPanel.material as MeshBasicMaterial).dispose();
  bouncePanel.geometry.dispose();
  (bouncePanel.material as MeshBasicMaterial).dispose();
  pmrem.dispose();
  return target;
}

/** One transparent pass, composited at the same depth as the other map actors. */
export class WarriorView {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-2.5, 2.5, 3.75, -1.25, 0.1, 20);
  private readonly motion = new WarriorMotion();
  private readonly warrior = makeWarrior();
  private readonly renderer: WebGLRenderer;
  private readonly envTarget: WebGLRenderTarget;
  private readonly rimLight: DirectionalLight;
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
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.envTarget = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTarget.texture;

    this.camera.position.set(0, 3.6, 10);
    this.camera.lookAt(0, 0, 0);
    const key = new DirectionalLight(0xffe7c2, 2.8);
    key.position.set(-4, 6, 4.5);
    this.rimLight = new DirectionalLight(0xffb85c, 3.4);
    this.rimLight.position.set(3.2, 3.4, -4);
    const fill = new HemisphereLight(0xeef2ff, 0x4c2824, 1.15);
    this.scene.add(this.warrior.mesh, fill, key, this.rimLight);
  }

  render(hero: HeroState, t: number, death: number | null, economy: boolean, isXp = false) {
    if (this.renderer.getContext().isContextLost()) return false;
    const resolution = economy ? size : 2 * size;
    if (this.resolution !== resolution) {
      this.renderer.setSize(resolution, resolution, false);
      this.resolution = resolution;
    }
    this.jump = this.motion.pose(this.warrior.rig, hero, t, death);
    const hurtHex = hero.hurtFlash > 0 ? 0xa53b30 : 0x000000;
    const mats = this.warrior.materials;
    for (let i = 0; i < 3; i++) {
      mats[i].emissive.setHex(hurtHex);
    }
    const attacking = hero.attackAnimTimer > 0 && death === null;
    mats[3].emissive.setHex(hero.hurtFlash > 0 ? 0xff4c2e : isXp ? 0xffcf40 : 0xff9c1f);
    mats[3].emissiveIntensity = isXp ? 2.45 + Math.sin(t * 9) * 0.25 : attacking ? 1.95 : 1.45;
    this.rimLight.intensity = isXp ? 4.4 : attacking ? 3.9 : 3.4;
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
    const { mesh, materials } = this.warrior;
    mesh.geometry.dispose();
    for (const mat of materials) mat.dispose();
    mesh.skeleton.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
