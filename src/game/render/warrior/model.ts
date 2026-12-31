import {
  Bone,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshPhongMaterial,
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
const dark = 0x192135,
  steel = 0x495974,
  light = 0x8199b6,
  edge = 0xe1f4ff,
  gold = 0xc98b43,
  shine = 0xffdb85,
  bronze = 0x8f4923,
  red = 0xa01231,
  ruby = 0xf12a38,
  ice = 0x49eaff;

export function makeWarrior() {
  const rig = buildRig();
  const { hips, spine, chest, head, cape, hem, sword } = rig;
  const bones: Bone[] = [];
  rig.root.traverse((b) => bones.push(b as Bone));
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    weights: number[] = [];
  const vertex = new Vector3(),
    color = new Color();
  // Rigid plate weights preserve hard edges. The cloth blends across the two back joints.
  function face(b: Bone, c: number, ...points: Point[]) {
    color.setHex(c);
    const index = bones.indexOf(b);
    for (const p of points) {
      vertex.set(...p).applyMatrix4(b.matrixWorld);
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(color.r, color.g, color.b);
      const w = b === cape ? Math.min(1, Math.max(0, (-p[1] - 0.32) / 0.42)) : 0;
      indices.push(index, w ? bones.indexOf(hem) : 0, 0, 0);
      weights.push(1 - w, w, 0, 0);
    }
  }
  function quad(b: Bone, c: number, a: Point, d: Point, e: Point, f: Point) {
    face(b, c, a, d, e, a, e, f);
  }
  function plate(b: Bone, c: number, rings: Ring[], n = 10) {
    const rows = rings.map(([y, w, d, z = 0, x = 0]) =>
      Array.from({ length: n }, (_, i): Point => {
        const a = (i * Math.PI * 2) / n;
        return [x + w * Math.sin(a), y, z + d * Math.cos(a)];
      })
    );
    const top = rows[rows.length - 1],
      base = rows[0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = 1; k < rows.length; k++)
        quad(b, c, rows[k - 1][i], rows[k - 1][j], rows[k][j], rows[k][i]);
      if (i > 0 && j !== 0) face(b, c, base[0], base[j], base[i], top[0], top[i], top[j]);
    }
  }
  function jewel(b: Bone, c: number, x: number, y: number, z: number, w: number, h: number) {
    plate(
      b,
      c,
      [
        [y - h, 0.003, 0.003, z, x],
        [y, w, w * 0.72, z, x],
        [y + h, 0.003, 0.003, z, x],
      ],
      4
    );
  }

  plate(hips, dark, [
    [-0.13, 0.225, 0.153],
    [0.09, 0.21, 0.143],
  ]);
  plate(spine, steel, [
    [-0.075, 0.21, 0.15],
    [0.24, 0.215, 0.14],
  ]);
  for (const y of [0.04, 0.115, 0.19]) {
    plate(spine, light, [
      [y - 0.03, 0.21, 0.148],
      [y, 0.224, 0.159],
      [y + 0.045, 0.218, 0.151],
    ]);
    plate(spine, dark, [
      [y - 0.036, 0.21, 0.153],
      [y - 0.01, 0.228, 0.162],
    ]);
  }
  plate(hips, bronze, [
    [0.005, 0.243, 0.169],
    [0.093, 0.234, 0.165],
  ]);
  plate(hips, gold, [
    [0.066, 0.243, 0.174],
    [0.099, 0.235, 0.17],
  ]);
  jewel(hips, shine, 0, 0.048, 0.17, 0.08, 0.083);
  jewel(hips, red, 0, 0.048, 0.216, 0.042, 0.054);

  plate(
    chest,
    steel,
    [
      [-0.065, 0.205, 0.142],
      [0.015, 0.263, 0.186],
      [0.195, 0.324, 0.218],
      [0.284, 0.263, 0.159],
      [0.32, 0.138, 0.125],
    ],
    12
  );
  plate(chest, dark, [
    [0.237, 0.155, 0.135],
    [0.38, 0.117, 0.105],
  ]);
  plate(chest, red, [
    [0.269, 0.21, 0.174],
    [0.326, 0.195, 0.153],
    [0.374, 0.15, 0.14],
  ]);
  jewel(chest, shine, 0, 0.142, 0.214, 0.089, 0.127);
  jewel(chest, ice, 0, 0.144, 0.261, 0.05, 0.086);

  // Sallet, recessed visor and swept gilded cheek guards.
  plate(
    head,
    dark,
    [
      [0.002, 0.11, 0.1],
      [0.13, 0.157, 0.164],
      [0.239, 0.126, 0.124],
    ],
    12
  );
  plate(
    head,
    light,
    [
      [0.155, 0.172, 0.184],
      [0.223, 0.159, 0.164],
      [0.285, 0.103, 0.118],
      [0.312, 0.042, 0.06],
    ],
    12
  );
  plate(
    head,
    gold,
    [
      [0.142, 0.173, 0.19],
      [0.17, 0.176, 0.186],
    ],
    12
  );
  plate(head, steel, [
    [-0.024, 0.06, 0.086, 0.062],
    [0.062, 0.134, 0.153, 0.034],
    [0.106, 0.152, 0.17, 0.02],
  ]);
  jewel(head, shine, 0, 0.169, 0.187, 0.032, 0.103);
  plate(
    head,
    red,
    [
      [0.281, 0.044, 0.06],
      [0.38, 0.056, 0.113, -0.04],
      [0.415, 0.029, 0.082, -0.11],
      [0.427, 0.007, 0.019, -0.177],
    ],
    8
  );
  plate(
    head,
    ruby,
    [
      [0.188, 0.01, 0.014, -0.37],
      [0.318, 0.04, 0.074, -0.254],
      [0.414, 0.032, 0.055, -0.16],
    ],
    8
  );
  for (const { s, thigh, shin, boot, arm, elbow, hand } of [rig.left, rig.right]) {
    quad(
      head,
      ice,
      [0.013 * s, 0.112, 0.187],
      [0.117 * s, 0.12, 0.137],
      [0.114 * s, 0.149, 0.14],
      [0.013 * s, 0.139, 0.189]
    );
    plate(
      head,
      gold,
      [
        [0.01, 0.012, 0.024, 0.06, s * 0.122],
        [0.145, 0.043, 0.086, 0.006, s * 0.151],
        [0.26, 0.023, 0.054, -0.027, s * 0.203],
        [0.334, 0.002, 0.005, -0.062, s * 0.229],
      ],
      6
    );
    for (const y of [0.03, 0.109]) {
      quad(
        chest,
        gold,
        [0, y - 0.057, 0.193],
        [s * 0.262, y + 0.095, 0.121],
        [s * 0.264, y + 0.145, 0.131],
        [0, y + 0.006, 0.238]
      );
    }
    // Three overlapping rows of fluted pauldrons and vambraces.
    plate(arm, dark, [
      [-0.37, 0.085, 0.088],
      [-0.072, 0.113, 0.115],
      [0.043, 0.111, 0.12],
    ]);
    for (let i = 0; i < 3; i++) {
      const y = -0.225 + i * 0.091,
        w = 0.136 + i * 0.033,
        x = s * (0.023 + i * 0.018);
      plate(arm, i === 2 ? light : steel, [
        [y, w, w, 0, x],
        [y + 0.069, w * 0.94, w * 0.93, 0, x],
        [y + 0.152, w * 0.5, w * 0.46, 0, x - 0.034 * s],
      ]);
      plate(arm, i === 2 ? shine : gold, [
        [y - 0.014, w * 0.98, w * 0.97, 0, x],
        [y + 0.012, w * 1.035, w * 1.035, 0, x],
      ]);
    }
    plate(
      arm,
      gold,
      [
        [0.029, 0.074, 0.09, 0, s * 0.16],
        [0.124, 0.048, 0.048, 0, s * 0.194],
        [0.224, 0.002, 0.006, 0, s * 0.244],
      ],
      6
    );
    jewel(arm, bronze, s * 0.084, 0.026, 0.186, 0.065, 0.086);
    jewel(arm, ice, s * 0.084, 0.028, 0.21, 0.036, 0.05);
    plate(elbow, dark, [
      [-0.32, 0.068, 0.073],
      [-0.016, 0.095, 0.084],
      [0.052, 0.082, 0.077],
    ]);
    plate(
      elbow,
      light,
      [
        [-0.25, 0.078, 0.082],
        [-0.092, 0.116, 0.114],
        [-0.04, 0.102, 0.109],
      ],
      8
    );
    for (const y of [-0.255, -0.094]) {
      const w = y < -0.18 ? 0.087 : 0.122;
      plate(elbow, gold, [
        [y, w, w],
        [y + 0.032, w, w],
      ]);
    }
    plate(
      hand,
      dark,
      [
        [-0.14, 0.061, 0.067],
        [-0.102, 0.087, 0.085],
        [-0.01, 0.087, 0.086],
        [0.03, 0.062, 0.063],
      ],
      8
    );
    plate(
      hand,
      steel,
      [
        [-0.115, 0.044, 0.068, 0, s * 0.046],
        [-0.021, 0.06, 0.088, 0, s * 0.04],
      ],
      8
    );

    plate(thigh, dark, [
      [-0.48, 0.093, 0.1],
      [-0.12, 0.119, 0.124],
      [0.072, 0.107, 0.135],
    ]);
    plate(thigh, steel, [
      [-0.373, 0.105, 0.117],
      [-0.148, 0.132, 0.146],
    ]);
    for (let i = 0; i < 2; i++) {
      const y = -0.207 + i * 0.102;
      plate(thigh, i ? steel : dark, [
        [y, 0.144, 0.172, 0, s * 0.042],
        [y + 0.128, 0.121, 0.15, 0, s * 0.021],
      ]);
      plate(thigh, gold, [
        [y - 0.01, 0.144, 0.173, 0, s * 0.042],
        [y + 0.014, 0.144, 0.174, 0, s * 0.041],
      ]);
    }
    plate(shin, dark, [
      [-0.47, 0.085, 0.087],
      [0, 0.09, 0.09],
    ]);
    plate(
      shin,
      light,
      [
        [-0.38, 0.081, 0.099],
        [-0.165, 0.119, 0.139, -0.013],
        [-0.082, 0.105, 0.113],
      ],
      8
    );
    plate(
      shin,
      steel,
      [
        [-0.376, 0.047, 0.05, 0.062],
        [-0.133, 0.083, 0.052, 0.092],
      ],
      6
    );
    plate(shin, gold, [
      [-0.145, 0.122, 0.142, -0.012],
      [-0.112, 0.119, 0.14, -0.012],
    ]);
    jewel(shin, steel, 0, -0.018, 0.106, 0.127, 0.147);
    jewel(shin, shine, 0, -0.014, 0.178, 0.055, 0.087);
    plate(
      boot,
      dark,
      [
        [-0.124, 0.105, 0.192, 0.07],
        [-0.078, 0.11, 0.2, 0.07],
        [0.054, 0.087, 0.114],
      ],
      10
    );
    plate(boot, steel, [
      [-0.084, 0.113, 0.144, 0.137],
      [-0.027, 0.102, 0.127, 0.12],
      [0.035, 0.07, 0.09, 0.084],
    ]);
    plate(boot, gold, [
      [0.009, 0.095, 0.115],
      [0.046, 0.096, 0.114],
    ]);
  }
  function fold(i: number, k: number): Point {
    const t = i / 12,
      u = k / 5;
    return [
      (t - 0.5) * (0.54 + 0.47 * u),
      -u * (1.13 + 0.055 * Math.cos(i * 1.57)),
      -0.065 - u * 0.14 + 0.037 * Math.cos(i * Math.PI),
    ];
  }
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 5; k++) {
      quad(
        cape,
        i === 0 || i === 11 ? bronze : i % 2 ? red : 0x590d17,
        fold(i, k),
        fold(i + 1, k),
        fold(i + 1, k + 1),
        fold(i, k + 1)
      );
    }
  // Longsword, diamond section and glowing central fuller, local blade axis +Z.
  plate(
    sword,
    bronze,
    [
      [-0.024, 0.024, 0.275, 0.025],
      [0.024, 0.024, 0.275, 0.025],
    ],
    8
  );
  jewel(sword, shine, 0, 0, -0.213, 0.064, 0.07);
  for (const s of [-1, 1]) {
    plate(
      sword,
      gold,
      [
        [-0.037, 0.115, 0.024, 0.158, s * 0.103],
        [0, 0.137, 0.048, 0.175, s * 0.103],
        [0.037, 0.115, 0.024, 0.158, s * 0.103],
      ],
      8
    );
    jewel(sword, shine, s * 0.212, 0, 0.184, 0.038, 0.055);
  }
  jewel(sword, gold, 0, 0, 0.164, 0.104, 0.106);
  jewel(sword, ice, 0, 0.057, 0.164, 0.055, 0.069);
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const a: Point = [0, y * 0.044, 0.2],
        b: Point = [x * 0.102, 0, 0.25],
        c: Point = [x * 0.068, 0, 1.058],
        d: Point = [0, y * 0.031, 1.06];
      quad(sword, x * y > 0 ? edge : light, a, b, c, d);
      face(sword, edge, d, c, [0, 0, 1.302]);
      quad(
        sword,
        ice,
        [-0.018, y * 0.049, 0.22],
        [0.018, y * 0.049, 0.22],
        [0.012, y * 0.035, 1.04],
        [-0.012, y * 0.035, 1.04]
      );
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.computeVertexNormals();
  const mesh = new SkinnedMesh(
    geometry,
    new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 24, specular: 0x656775 })
  );
  mesh.add(rig.root);
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled = false;
  return { rig, mesh };
}
