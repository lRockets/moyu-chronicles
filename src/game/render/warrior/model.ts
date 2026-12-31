import {
  Bone,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three';

// Bind pose in metres, Y up, +Z forward. The sword is in the character's right hand.
function joint(name: string, parent?: Bone, x = 0, y = 0, z = 0) {
  const b = new Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent?.add(b);
  return b;
}
export const legLength = 0.435;
function buildRig() {
  const root = joint('Root');
  const hips = joint('Pelvis', root, 0, 0.96);
  const spine = joint('Spine', hips, 0, 0.12);
  const chest = joint('Chest', spine, 0, 0.22);
  const head = joint('Head', chest, 0, 0.34);
  const cape = joint('Mantle', chest, 0, 0.28, -0.155);
  const hem = joint('Hem', cape, 0, -0.53);
  function side(s: number) {
    const id = s < 0 ? 'R' : 'L';
    const thigh = joint('Thigh' + id, hips, s * 0.118);
    const shin = joint('Shin' + id, thigh, 0, -legLength);
    const boot = joint('Foot' + id, shin, 0, -legLength);
    const arm = joint('Arm' + id, chest, s * 0.283, 0.224);
    const elbow = joint('Forearm' + id, arm, 0, -0.316);
    const hand = joint('Hand' + id, elbow, 0, -0.286);
    return { s, thigh, shin, boot, arm, elbow, hand };
  }
  const right = side(-1),
    left = side(1);
  const sword = joint('Sword', right.hand, 0, -0.055);
  root.updateMatrixWorld(true);
  return { root, hips, spine, chest, head, cape, hem, left, right, sword };
}
export type Rig = ReturnType<typeof buildRig>;
type Point = [number, number, number];
// y, half width, half depth, forward offset, side offset
type Ring = [number, number, number, number?, number?];

// Material channel indices (contiguous groups on a single SkinnedMesh)
const MAT_ARMOR = 0;
const MAT_GOLD = 1;
const MAT_CLOTH = 2;
const MAT_EMISSIVE = 3;

// Style A: 圣殿狂战 · 暗金重铠 (Obsidian Steel + Burnished Gold + Crimson Velvet + Molten Amber)
const obsidian = 0x161923,
  steel = 0x2a3142,
  steelHi = 0x455068,
  bladeEdge = 0xf4eee2,
  bladeFlat = 0x8d8274,
  bronze = 0x7c481c,
  gold = 0xd69a32,
  goldHi = 0xffe082,
  crimsonDark = 0x5c0b16,
  crimson = 0xa61526,
  crimsonHi = 0xd62436,
  ember = 0xffb62e,
  emberCore = 0xffe694;

interface Bucket {
  positions: number[];
  colors: number[];
  indices: number[];
  weights: number[];
}

export function makeWarrior() {
  const rig = buildRig();
  const { hips, spine, chest, head, cape, hem, sword } = rig;
  const bones: Bone[] = [];
  rig.root.traverse((b) => bones.push(b as Bone));

  const buckets: Bucket[] = [0, 1, 2, 3].map(() => ({
    positions: [],
    colors: [],
    indices: [],
    weights: [],
  }));

  const vertex = new Vector3(),
    color = new Color();

  // Rigid plate weights preserve crisp armor edges; cape cloth blends across Mantle & Hem.
  function face(b: Bone, mat: number, c: number, ...points: Point[]) {
    color.setHex(c);
    const index = bones.indexOf(b);
    const dst = buckets[mat];
    for (const p of points) {
      vertex.set(...p).applyMatrix4(b.matrixWorld);
      dst.positions.push(vertex.x, vertex.y, vertex.z);
      dst.colors.push(color.r, color.g, color.b);
      const w = b === cape ? Math.min(1, Math.max(0, (-p[1] - 0.32) / 0.42)) : 0;
      dst.indices.push(index, w ? bones.indexOf(hem) : 0, 0, 0);
      dst.weights.push(1 - w, w, 0, 0);
    }
  }

  function quad(b: Bone, mat: number, c: number, a: Point, d: Point, e: Point, f: Point) {
    face(b, mat, c, a, d, e, a, e, f);
  }

  function shadeHex(hex: number, factor: number) {
    const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((hex & 255) * factor)));
    return (r << 16) | (g << 8) | b;
  }

  function plate(
    b: Bone,
    mat: number,
    c: number,
    rings: Ring[],
    n = 10,
    sharp = 0.86,
    botShade = 0.82,
    topShade = 1.12
  ) {
    const rows = rings.map(([y, w, d, z = 0, x = 0]) =>
      Array.from({ length: n }, (_, i): Point => {
        const a = (i * Math.PI * 2) / n;
        const sa = Math.sin(a),
          ca = Math.cos(a);
        const sx = Math.sign(sa) * Math.pow(Math.abs(sa), sharp);
        const cz = Math.sign(ca) * Math.pow(Math.abs(ca), sharp);
        return [x + w * sx, y, z + d * cz];
      })
    );
    const top = rows[rows.length - 1],
      base = rows[0];
    const botCol = shadeHex(c, botShade * 0.92);
    const topCol = shadeHex(c, topShade);
    for (let k = 1; k < rows.length; k++) {
      const t = (k - 0.5) / (rows.length - 1);
      const col = shadeHex(c, botShade + (topShade - botShade) * t);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        quad(b, mat, col, rows[k - 1][i], rows[k - 1][j], rows[k][j], rows[k][i]);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      face(b, mat, botCol, base[0], base[i + 1], base[i]);
      face(b, mat, topCol, top[0], top[i], top[i + 1]);
    }
  }

  function jewel(b: Bone, mat: number, c: number, x: number, y: number, z: number, w: number, h: number) {
    plate(
      b,
      mat,
      c,
      [
        [y - h, 0.003, 0.003, z, x],
        [y, w, w * 0.72, z, x],
        [y + h, 0.003, 0.003, z, x],
      ],
      4,
      1,
      0.92,
      1.15
    );
  }

  // ---- PELVIS, BELT & CRIMSON BATTLE TABARD ----
  plate(hips, MAT_ARMOR, obsidian, [
    [-0.135, 0.228, 0.156],
    [0.09, 0.212, 0.145],
  ]);
  plate(spine, MAT_ARMOR, steel, [
    [-0.075, 0.212, 0.152],
    [0.24, 0.22, 0.145],
  ], 8, 0.8);
  for (const y of [0.04, 0.115, 0.19]) {
    plate(spine, MAT_ARMOR, steelHi, [
      [y - 0.03, 0.212, 0.15],
      [y, 0.228, 0.163],
      [y + 0.045, 0.22, 0.154],
    ], 8, 0.78);
    plate(spine, MAT_GOLD, bronze, [
      [y - 0.036, 0.214, 0.155],
      [y - 0.012, 0.231, 0.166],
    ], 8, 0.78);
  }
  plate(hips, MAT_GOLD, bronze, [
    [0.004, 0.248, 0.174],
    [0.094, 0.238, 0.168],
  ], 8, 0.78);
  plate(hips, MAT_GOLD, gold, [
    [0.066, 0.252, 0.18],
    [0.102, 0.244, 0.175],
  ], 8, 0.78);
  jewel(hips, MAT_GOLD, goldHi, 0, 0.048, 0.176, 0.088, 0.09);
  jewel(hips, MAT_EMISSIVE, ember, 0, 0.048, 0.222, 0.044, 0.056);

  // Front royal crimson battle tabard with gilded trim hanging between thighs
  quad(hips, MAT_CLOTH, crimson, [-0.105, 0.02, 0.17], [0.105, 0.02, 0.17], [0.08, -0.37, 0.205], [-0.08, -0.37, 0.205]);
  quad(hips, MAT_CLOTH, crimsonDark, [-0.08, -0.37, 0.205], [0.08, -0.37, 0.205], [0, -0.45, 0.212], [0, -0.45, 0.212]);
  for (const s of [-1, 1]) {
    quad(
      hips,
      MAT_GOLD,
      gold,
      [s * 0.105, 0.02, 0.17],
      [s * 0.125, 0.02, 0.164],
      [s * 0.096, -0.37, 0.198],
      [s * 0.08, -0.37, 0.205]
    );
  }

  // ---- SCULPTED V-TAPER GOTHIC CUIRASS ----
  plate(
    chest,
    MAT_ARMOR,
    steel,
    [
      [-0.065, 0.212, 0.146],
      [0.02, 0.278, 0.198],
      [0.198, 0.348, 0.232],
      [0.286, 0.276, 0.172],
      [0.324, 0.146, 0.132],
    ],
    10,
    0.76
  );
  // Dark armored neck & crimson-gold gorget collar
  plate(chest, MAT_ARMOR, obsidian, [
    [0.237, 0.158, 0.138],
    [0.382, 0.12, 0.108],
  ], 10);
  plate(chest, MAT_GOLD, gold, [
    [0.268, 0.222, 0.184],
    [0.328, 0.205, 0.164],
    [0.374, 0.156, 0.146],
  ], 8, 0.78);
  plate(chest, MAT_CLOTH, crimson, [
    [0.276, 0.212, 0.176],
    [0.33, 0.196, 0.155],
  ], 8, 0.8);
  // Sanctum Chest Core
  jewel(chest, MAT_GOLD, goldHi, 0, 0.146, 0.228, 0.098, 0.136);
  jewel(chest, MAT_EMISSIVE, ember, 0, 0.148, 0.274, 0.054, 0.088);

  // ---- WINGED PALADIN GREATHELM & FLOWING CRIMSON PLUME ----
  plate(
    head,
    MAT_ARMOR,
    obsidian,
    [
      [0.002, 0.114, 0.104],
      [0.132, 0.162, 0.17],
      [0.242, 0.132, 0.132],
    ],
    10,
    0.8
  );
  plate(
    head,
    MAT_ARMOR,
    steelHi,
    [
      [0.156, 0.178, 0.19],
      [0.226, 0.166, 0.172],
      [0.288, 0.11, 0.124],
      [0.318, 0.044, 0.064],
    ],
    10,
    0.76
  );
  plate(
    head,
    MAT_GOLD,
    goldHi,
    [
      [0.142, 0.18, 0.196],
      [0.174, 0.184, 0.194],
    ],
    10,
    0.76
  );
  // Recessed chin & faceplate bevel
  plate(head, MAT_ARMOR, steel, [
    [-0.024, 0.062, 0.088, 0.064],
    [0.064, 0.138, 0.158, 0.036],
    [0.108, 0.158, 0.176, 0.022],
  ], 8, 0.74);
  jewel(head, MAT_GOLD, goldHi, 0, 0.176, 0.196, 0.038, 0.116);
  // Sweeping crimson helm plume
  plate(
    head,
    MAT_CLOTH,
    crimson,
    [
      [0.284, 0.046, 0.064],
      [0.392, 0.058, 0.122, -0.045],
      [0.428, 0.034, 0.09, -0.122],
      [0.436, 0.01, 0.024, -0.195],
    ],
    8
  );
  plate(
    head,
    MAT_CLOTH,
    crimsonHi,
    [
      [0.175, 0.012, 0.018, -0.395],
      [0.318, 0.044, 0.082, -0.268],
      [0.422, 0.036, 0.062, -0.168],
    ],
    8
  );

  for (const { s, thigh, shin, boot, arm, elbow, hand } of [rig.left, rig.right]) {
    // Glowing amber visor eye slits
    quad(
      head,
      MAT_EMISSIVE,
      emberCore,
      [0.014 * s, 0.112, 0.194],
      [0.122 * s, 0.122, 0.144],
      [0.118 * s, 0.152, 0.146],
      [0.014 * s, 0.142, 0.196]
    );
    // Double-swept golden paladin helm wings
    plate(
      head,
      MAT_GOLD,
      goldHi,
      [
        [0.02, 0.014, 0.026, 0.058, s * 0.128],
        [0.155, 0.048, 0.094, 0.002, s * 0.164],
        [0.285, 0.028, 0.064, -0.044, s * 0.232],
        [0.382, 0.004, 0.008, -0.095, s * 0.278],
      ],
      6,
      0.75
    );
    plate(
      head,
      MAT_GOLD,
      gold,
      [
        [0.09, 0.016, 0.034, 0.012, s * 0.146],
        [0.195, 0.034, 0.062, -0.032, s * 0.202],
        [0.272, 0.004, 0.008, -0.072, s * 0.244],
      ],
      5,
      0.75
    );

    // Gilded chest filigree V-straps
    for (const y of [0.026, 0.112]) {
      quad(
        chest,
        MAT_GOLD,
        goldHi,
        [0, y - 0.058, 0.208],
        [s * 0.282, y + 0.098, 0.132],
        [s * 0.285, y + 0.152, 0.14],
        [0, y + 0.008, 0.252]
      );
    }

    // ---- LAYERED LION-CREST WINGED PAULDRONS & GAUNTLETS ----
    plate(arm, MAT_ARMOR, obsidian, [
      [-0.37, 0.088, 0.09],
      [-0.072, 0.118, 0.12],
      [0.045, 0.116, 0.125],
    ]);
    for (let i = 0; i < 3; i++) {
      const y = -0.228 + i * 0.094,
        w = 0.152 + i * 0.04,
        x = s * (0.026 + i * 0.022);
      plate(arm, MAT_ARMOR, i === 2 ? steelHi : steel, [
        [y, w, w * 0.96, 0, x],
        [y + 0.072, w * 0.94, w * 0.92, 0, x],
        [y + 0.16, w * 0.52, w * 0.48, 0, x - 0.036 * s],
      ], 8, 0.76);
      plate(arm, MAT_GOLD, i === 2 ? goldHi : gold, [
        [y - 0.015, w * 1.01, w * 0.99, 0, x],
        [y + 0.014, w * 1.06, w * 1.05, 0, x],
      ], 8, 0.76);
    }
    // Soaring gilded shoulder wing fin
    plate(
      arm,
      MAT_GOLD,
      goldHi,
      [
        [0.032, 0.082, 0.096, 0, s * 0.174],
        [0.145, 0.056, 0.054, -0.01, s * 0.222],
        [0.268, 0.004, 0.008, -0.03, s * 0.282],
      ],
      6,
      0.72
    );
    jewel(arm, MAT_GOLD, gold, s * 0.096, 0.028, 0.202, 0.074, 0.096);
    jewel(arm, MAT_EMISSIVE, ember, s * 0.096, 0.03, 0.23, 0.04, 0.058);

    // Forearm vambrace & gauntlets
    plate(elbow, MAT_ARMOR, obsidian, [
      [-0.32, 0.07, 0.075],
      [-0.016, 0.098, 0.088],
      [0.052, 0.084, 0.08],
    ]);
    plate(
      elbow,
      MAT_ARMOR,
      steelHi,
      [
        [-0.252, 0.082, 0.086],
        [-0.092, 0.122, 0.118],
        [-0.04, 0.108, 0.112],
      ],
      8,
      0.76
    );
    for (const y of [-0.255, -0.094]) {
      const w = y < -0.18 ? 0.092 : 0.128;
      plate(elbow, MAT_GOLD, gold, [
        [y, w, w],
        [y + 0.032, w, w],
      ], 8, 0.76);
    }
    plate(
      hand,
      MAT_ARMOR,
      obsidian,
      [
        [-0.14, 0.063, 0.069],
        [-0.102, 0.09, 0.088],
        [-0.01, 0.09, 0.089],
        [0.03, 0.064, 0.065],
      ],
      8
    );
    plate(
      hand,
      MAT_GOLD,
      gold,
      [
        [-0.115, 0.046, 0.07, 0, s * 0.048],
        [-0.021, 0.062, 0.09, 0, s * 0.042],
      ],
      8
    );

    // ---- THIGHS, TASSETS, GREAVES & SABATONS ----
    plate(thigh, MAT_ARMOR, obsidian, [
      [-0.48, 0.095, 0.102],
      [-0.12, 0.122, 0.128],
      [0.072, 0.11, 0.138],
    ]);
    plate(thigh, MAT_ARMOR, steel, [
      [-0.373, 0.108, 0.12],
      [-0.148, 0.136, 0.15],
    ], 8, 0.78);
    for (let i = 0; i < 2; i++) {
      const y = -0.207 + i * 0.102;
      plate(thigh, MAT_ARMOR, i ? steel : obsidian, [
        [y, 0.148, 0.176, 0, s * 0.044],
        [y + 0.128, 0.124, 0.154, 0, s * 0.022],
      ], 8, 0.78);
      plate(thigh, MAT_GOLD, gold, [
        [y - 0.01, 0.15, 0.179, 0, s * 0.044],
        [y + 0.015, 0.15, 0.18, 0, s * 0.043],
      ], 8, 0.78);
    }
    plate(shin, MAT_ARMOR, obsidian, [
      [-0.47, 0.086, 0.088],
      [0, 0.092, 0.092],
    ]);
    plate(
      shin,
      MAT_ARMOR,
      steelHi,
      [
        [-0.38, 0.084, 0.102],
        [-0.165, 0.124, 0.144, -0.013],
        [-0.082, 0.108, 0.116],
      ],
      8,
      0.76
    );
    plate(
      shin,
      MAT_ARMOR,
      steel,
      [
        [-0.376, 0.05, 0.052, 0.064],
        [-0.133, 0.086, 0.054, 0.094],
      ],
      6,
      0.75
    );
    plate(shin, MAT_GOLD, gold, [
      [-0.145, 0.126, 0.146, -0.012],
      [-0.112, 0.124, 0.144, -0.012],
    ], 8, 0.76);
    jewel(shin, MAT_ARMOR, steelHi, 0, -0.018, 0.108, 0.13, 0.15);
    jewel(shin, MAT_GOLD, goldHi, 0, -0.014, 0.182, 0.058, 0.09);
    plate(
      boot,
      MAT_ARMOR,
      obsidian,
      [
        [-0.124, 0.108, 0.196, 0.072],
        [-0.078, 0.112, 0.204, 0.072],
        [0.054, 0.09, 0.118],
      ],
      8,
      0.8
    );
    plate(boot, MAT_ARMOR, steel, [
      [-0.084, 0.116, 0.148, 0.14],
      [-0.027, 0.105, 0.13, 0.122],
      [0.035, 0.072, 0.092, 0.086],
    ], 8, 0.78);
    plate(boot, MAT_GOLD, gold, [
      [0.009, 0.098, 0.118],
      [0.046, 0.099, 0.116],
    ], 8, 0.78);
  }

  // ---- FLOWING CRIMSON VELVET CAPE WITH GOLD-EMBROIDERED HEM ----
  function fold(i: number, k: number): Point {
    const t = i / 12,
      u = k / 5;
    return [
      (t - 0.5) * (0.58 + 0.52 * u),
      -u * (1.16 + 0.06 * Math.cos(i * 1.57)),
      -0.065 - u * 0.15 + 0.039 * Math.cos(i * Math.PI),
    ];
  }
  for (let i = 0; i < 12; i++) {
    for (let k = 0; k < 5; k++) {
      const isBorder = i === 0 || i === 11 || k === 4;
      quad(
        cape,
        isBorder ? MAT_GOLD : MAT_CLOTH,
        isBorder ? (k === 4 ? gold : bronze) : i % 2 ? crimson : crimsonDark,
        fold(i, k),
        fold(i + 1, k),
        fold(i + 1, k + 1),
        fold(i, k + 1)
      );
    }
  }

  // ---- SANCTUM WINGED RUNEBADE GREATSWORD (local blade axis +Z, tip strictly at 1.302) ----
  plate(
    sword,
    MAT_ARMOR,
    obsidian,
    [
      [-0.026, 0.026, 0.278, 0.025],
      [0.026, 0.026, 0.278, 0.025],
    ],
    8
  );
  jewel(sword, MAT_GOLD, goldHi, 0, 0, -0.215, 0.068, 0.075);
  jewel(sword, MAT_EMISSIVE, ember, 0, 0, -0.255, 0.032, 0.038);
  // Swept winged golden crossguard
  for (const s of [-1, 1]) {
    plate(
      sword,
      MAT_GOLD,
      goldHi,
      [
        [-0.04, 0.128, 0.028, 0.165, s * 0.118],
        [0, 0.156, 0.052, 0.195, s * 0.126],
        [0.04, 0.128, 0.028, 0.165, s * 0.118],
      ],
      6,
      0.72
    );
    jewel(sword, MAT_GOLD, goldHi, s * 0.252, 0, 0.235, 0.045, 0.065);
  }
  jewel(sword, MAT_GOLD, gold, 0, 0, 0.17, 0.116, 0.118);
  jewel(sword, MAT_EMISSIVE, emberCore, 0, 0.062, 0.17, 0.06, 0.076);
  // Broad sculpted greatsword blade + blazing golden-amber rune fuller
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const a: Point = [0, y * 0.048, 0.2];
      const b: Point = [x * 0.132, 0, 0.255];
      const c: Point = [x * 0.092, 0, 1.052];
      const d: Point = [0, y * 0.034, 1.056];
      quad(sword, MAT_GOLD, x * y > 0 ? bladeEdge : bladeFlat, a, b, c, d);
      face(sword, MAT_GOLD, bladeEdge, d, c, [0, 0, 1.302]);
      quad(
        sword,
        MAT_EMISSIVE,
        emberCore,
        [-0.026, y * 0.054, 0.225],
        [0.026, y * 0.054, 0.225],
        [0.018, y * 0.039, 1.035],
        [-0.018, y * 0.039, 1.035]
      );
    }
  }

  // Merge contiguous material buckets into one BufferGeometry with 4 material groups
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    weights: number[] = [];
  const geometry = new BufferGeometry();
  let vertexOffset = 0;
  for (let matIdx = 0; matIdx < buckets.length; matIdx++) {
    const bk = buckets[matIdx];
    const vertCount = bk.positions.length / 3;
    if (vertCount > 0) {
      geometry.addGroup(vertexOffset, vertCount, matIdx);
      for (let i = 0; i < bk.positions.length; i++) positions.push(bk.positions[i]);
      for (let i = 0; i < bk.colors.length; i++) colors.push(bk.colors[i]);
      for (let i = 0; i < bk.indices.length; i++) indices.push(bk.indices[i]);
      for (let i = 0; i < bk.weights.length; i++) weights.push(bk.weights[i]);
      vertexOffset += vertCount;
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.computeVertexNormals();

  const materials: MeshStandardMaterial[] = [
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, metalness: 0.78, roughness: 0.32 }),
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, metalness: 0.9, roughness: 0.22 }),
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, metalness: 0.04, roughness: 0.88 }),
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      metalness: 0.15,
      roughness: 0.24,
      emissive: new Color(0xff9c1f),
      emissiveIntensity: 1.45,
    }),
  ];

  const mesh = new SkinnedMesh(geometry, materials);
  mesh.add(rig.root);
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled = false;
  return { rig, mesh, materials };
}
