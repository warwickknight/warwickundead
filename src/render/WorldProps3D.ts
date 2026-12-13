import * as THREE from 'three';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { WorldMaterials3D } from './materials3d';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a pitched triangular gable roof geometry centered at (0,0,0) on XZ,
 * sitting on y = 0 and rising to y = ridgeH. Ridge runs along X if ridgeAlongX is true.
 */
function createGableRoofGeometry(
  widthX: number,
  depthZ: number,
  ridgeH: number,
  ridgeAlongX: boolean
): { slopes: THREE.BufferGeometry; gables: THREE.BufferGeometry } {
  const hw = widthX * 0.5;
  const hd = depthZ * 0.5;

  const sPos: number[] = [];
  const sNorm: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];

  const gPos: number[] = [];
  const gNorm: number[] = [];
  const gUv: number[] = [];
  const gIdx: number[] = [];

  const pushTri = (
    pos: number[],
    norm: number[],
    uv: number[],
    idx: number[],
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number
  ) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const base = pos.length / 3;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(u0, v0, u1, v1, u2, v2);
    idx.push(base, base + 1, base + 2);
  };

  if (ridgeAlongX) {
    // North slope (-Z) and South slope (+Z)
    const uSpan = widthX * 0.5;
    const vSpan = Math.hypot(hd, ridgeH) * 0.5;
    // South slope
    pushTri(sPos, sNorm, sUv, sIdx, -hw, 0, hd, hw, 0, hd, hw, ridgeH, 0, 0, 0, uSpan, 0, uSpan, vSpan);
    pushTri(sPos, sNorm, sUv, sIdx, -hw, 0, hd, hw, ridgeH, 0, -hw, ridgeH, 0, 0, 0, uSpan, vSpan, 0, vSpan);
    // North slope
    pushTri(sPos, sNorm, sUv, sIdx, hw, 0, -hd, -hw, 0, -hd, -hw, ridgeH, 0, 0, 0, uSpan, 0, uSpan, vSpan);
    pushTri(sPos, sNorm, sUv, sIdx, hw, 0, -hd, -hw, ridgeH, 0, hw, ridgeH, 0, 0, 0, uSpan, vSpan, 0, vSpan);

    // West gable (-X) and East gable (+X)
    pushTri(gPos, gNorm, gUv, gIdx, -hw, 0, -hd, -hw, 0, hd, -hw, ridgeH, 0, 0, 0, 1, 0, 0.5, 1);
    pushTri(gPos, gNorm, gUv, gIdx, hw, 0, hd, hw, 0, -hd, hw, ridgeH, 0, 0, 0, 1, 0, 0.5, 1);
  } else {
    // Ridge along Z: West slope (-X) and East slope (+X)
    const uSpan = depthZ * 0.5;
    const vSpan = Math.hypot(hw, ridgeH) * 0.5;
    // East slope
    pushTri(sPos, sNorm, sUv, sIdx, hw, 0, hd, hw, 0, -hd, 0, ridgeH, -hd, 0, 0, uSpan, 0, uSpan, vSpan);
    pushTri(sPos, sNorm, sUv, sIdx, hw, 0, hd, 0, ridgeH, -hd, 0, ridgeH, hd, 0, 0, uSpan, vSpan, 0, vSpan);
    // West slope
    pushTri(sPos, sNorm, sUv, sIdx, -hw, 0, -hd, -hw, 0, hd, 0, ridgeH, hd, 0, 0, uSpan, 0, uSpan, vSpan);
    pushTri(sPos, sNorm, sUv, sIdx, -hw, 0, -hd, 0, ridgeH, hd, 0, ridgeH, -hd, 0, 0, uSpan, vSpan, 0, vSpan);

    // South gable (+Z) and North gable (-Z)
    pushTri(gPos, gNorm, gUv, gIdx, -hw, 0, hd, hw, 0, hd, 0, ridgeH, hd, 0, 0, 1, 0, 0.5, 1);
    pushTri(gPos, gNorm, gUv, gIdx, hw, 0, -hd, -hw, 0, -hd, 0, ridgeH, -hd, 0, 0, 1, 0, 0.5, 1);
  }

  const slopes = new THREE.BufferGeometry();
  slopes.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  slopes.setAttribute('normal', new THREE.Float32BufferAttribute(sNorm, 3));
  slopes.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  slopes.setIndex(sIdx);

  const gables = new THREE.BufferGeometry();
  gables.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gables.setAttribute('normal', new THREE.Float32BufferAttribute(gNorm, 3));
  gables.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
  gables.setIndex(gIdx);

  return { slopes, gables };
}

function createStreetlamp(x: number, z: number, yaw: number): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#2c3238',
    metalness: 0.6,
    roughness: 0.45,
  });
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 6.2, 8), poleMat);
  pole.position.y = 3.1;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.95), poleMat);
  arm.position.set(0, 6.15, 0.4);
  arm.rotation.x = -0.14;
  group.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.46), poleMat);
  head.position.set(0, 6.22, 0.85);
  group.add(head);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.34), lanternMat);
  bulb.position.set(0, 6.16, 0.85);
  group.add(bulb);

  group.position.set(x, 0.05, z);
  group.rotation.y = yaw;
  return group;
}

function createParkedCar(x: number, z: number, yaw: number, colorHex: string): THREE.Group {
  const car = new THREE.Group();

  const paintMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.35,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#18222e',
    roughness: 0.15,
    metalness: 0.7,
  });
  const tyreMat = new THREE.MeshLambertMaterial({ color: '#1b1d20' });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.3 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  const taillightMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });

  // Lower chassis body (4.2m long x 1.75m wide)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 4.15), paintMat);
  body.position.y = 0.56;
  car.add(body);

  // Upper cabin / greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 2.15), paintMat);
  cabin.position.set(0, 1.08, -0.18);
  car.add(cabin);

  // Windscreen & side windows
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.42, 2.22), glassMat);
  glass.position.set(0, 1.07, -0.18);
  car.add(glass);

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelOffsets: [number, number][] = [
    [-0.84, 1.25],
    [0.84, 1.25],
    [-0.84, -1.25],
    [0.84, -1.25],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, tyreMat);
    wheel.position.set(wx, 0.32, wz);
    car.add(wheel);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.32, wz);
    car.add(rim);
  }

  // Headlights (+Z front) & taillights (-Z rear)
  for (const lx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.06), headlightMat);
    hl.position.set(lx, 0.64, 2.08);
    car.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), taillightMat);
    tl.position.set(lx, 0.66, -2.08);
    car.add(tl);
  }

  car.position.set(x, 0.02, z);
  car.rotation.y = yaw;
  return car;
}

function createTree(x: number, z: number, scale: number, rand: () => number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#4a3728' });
  const greens = ['#2f4f28', '#3c6130', '#486b35', '#5a6e34', '#395228'];
  const leafMat = new THREE.MeshLambertMaterial({
    color: greens[Math.floor(rand() * greens.length)],
  });

  const trunkH = 3.2 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, trunkH, 7),
    trunkMat
  );
  trunk.position.y = trunkH * 0.5;
  tree.add(trunk);

  // Multi-lobe leafy British canopy
  const mainCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.15 * scale, 1), leafMat);
  mainCrown.position.set(0, trunkH + 1.3 * scale, 0);
  mainCrown.scale.set(1.1, 0.9, 1.1);
  tree.add(mainCrown);

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + rand() * 0.8;
    const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45 * scale, 1), leafMat);
    lobe.position.set(
      Math.cos(angle) * 1.15 * scale,
      trunkH + (0.7 + rand() * 0.9) * scale,
      Math.sin(angle) * 1.15 * scale
    );
    tree.add(lobe);
  }

  tree.position.set(x, 0.05, z);
  return tree;
}

function createBushCluster(x: number, z: number, scale: number, rand: () => number): THREE.Group {
  const bush = new THREE.Group();
  const greens = ['#335229', '#3f6331', '#4c6e38', '#687338'];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshLambertMaterial({
      color: greens[Math.floor(rand() * greens.length)],
    });
    const r = (0.55 + rand() * 0.45) * scale;
    const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
    blob.position.set(
      (rand() - 0.5) * 1.2 * scale,
      r * 0.72,
      (rand() - 0.5) * 1.2 * scale
    );
    blob.scale.set(1.15, 0.85, 1.15);
    bush.add(blob);
  }
  bush.position.set(x, 0.05, z);
  return bush;
}

export function populateWorldProps3D(
  world: World,
  materials: WorldMaterials3D,
  scene: THREE.Scene
): THREE.Group {
  const propsGroup = new THREE.Group();
  const rand = mulberry32(202604);

  const gableWhiteMat = new THREE.MeshLambertMaterial({ color: '#e6e8e3' });
  const chimneyMat = materials.brickWall;

  // 1. Pitched 3D gable roofs, chimneys & solar panels on residential buildings
  for (const b of world.buildings.values()) {
    if (b.kind !== 'residential') continue;
    const w = (b.maxCx - b.minCx + 1) * CELL_SIZE;
    const d = (b.maxCy - b.minCy + 1) * CELL_SIZE;
    if (w < 3.5 || d < 3.5 || w > 38 || d > 38) continue;

    const ridgeAlongX = w >= d;
    const span = ridgeAlongX ? d : w;
    const ridgeH = Math.min(2.6, Math.max(1.3, span * 0.24));

    const { slopes, gables } = createGableRoofGeometry(w + 0.35, d + 0.35, ridgeH, ridgeAlongX);
    const roofMat = b.id % 2 === 0 ? materials.roofResidential : materials.roofSlate;
    const gableMat = b.id % 3 === 0 ? gableWhiteMat : materials.brickWall;

    const roofMesh = new THREE.Mesh(slopes, roofMat);
    roofMesh.position.set(b.centerX, 4.8, b.centerY);
    propsGroup.add(roofMesh);

    const gableMesh = new THREE.Mesh(gables, gableMat);
    gableMesh.position.set(b.centerX, 4.8, b.centerY);
    propsGroup.add(gableMesh);

    // Brick chimney on ~45% of houses
    if (b.id % 5 < 2) {
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.2, 0.65), chimneyMat);
      chimney.position.set(
        b.centerX + (ridgeAlongX ? w * 0.22 : 0),
        4.8 + ridgeH + 0.15,
        b.centerY + (ridgeAlongX ? 0 : d * 0.22)
      );
      propsGroup.add(chimney);
    }

    // Solar panels on ~25% of Paddocks-area houses (visible in the aerial screenshots!)
    const distToPaddocks = Math.hypot(b.centerX - 180, b.centerY - 362);
    if (distToPaddocks < 70 && b.id % 4 === 1 && w >= 6 && d >= 6) {
      const panelW = Math.min(4.2, (ridgeAlongX ? w : d) * 0.55);
      const panelD = Math.min(2.2, span * 0.34);
      const slopeAngle = Math.atan2(ridgeH, span * 0.5);
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(ridgeAlongX ? panelW : panelD, 0.08, ridgeAlongX ? panelD : panelW),
        materials.solarPanel
      );
      if (ridgeAlongX) {
        panel.position.set(b.centerX, 4.8 + ridgeH * 0.54, b.centerY + span * 0.25);
        panel.rotation.x = slopeAngle;
      } else {
        panel.position.set(b.centerX + span * 0.25, 4.8 + ridgeH * 0.54, b.centerY);
        panel.rotation.z = -slopeAngle;
      }
      propsGroup.add(panel);
    }
  }

  // 2. Iconic Paddocks Central Teardrop Grass Island: bush cluster, streetlamp & double yellow lines
  const islandCenterX = 181.8;
  const islandCenterZ = 362.5;
  propsGroup.add(createBushCluster(islandCenterX, islandCenterZ, 1.55, rand));
  propsGroup.add(createStreetlamp(islandCenterX + 1.2, islandCenterZ - 0.6, Math.PI * 0.75));

  // Additional UK streetlamps along The Paddocks & St Johns entrance
  const lampLocations: [number, number, number][] = [
    [164.5, 372.5, Math.PI * 0.15],
    [206.0, 363.2, Math.PI],
    [232.0, 368.5, 0],
    [251.5, 355.0, -Math.PI * 0.5],
    [251.5, 382.0, -Math.PI * 0.5],
  ];
  for (const [lx, lz, lyaw] of lampLocations) {
    propsGroup.add(createStreetlamp(lx, lz, lyaw));
  }

  // Double yellow lines along the kerbs of The Paddocks turning circle & island
  const yellowMat = new THREE.MeshBasicMaterial({ color: '#eab308' });
  const islandLoopPts: [number, number][] = [
    [175.8, 366.5],
    [175.2, 363.0],
    [178.1, 359.2],
    [184.9, 356.2],
    [187.6, 358.0],
    [188.6, 365.0],
    [184.6, 367.0],
    [178.6, 367.6],
    [175.8, 366.5],
  ];
  for (let i = 0; i < islandLoopPts.length - 1; i++) {
    const [x0, z0] = islandLoopPts[i];
    const [x1, z1] = islandLoopPts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = Math.atan2(x1 - x0, z1 - z0);
    for (const offset of [0.16, 0.34]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, len), yellowMat);
      const nx = (z1 - z0) / (len || 1);
      const nz = -(x1 - x0) / (len || 1);
      strip.position.set((x0 + x1) * 0.5 + nx * offset, 0.02, (z0 + z1) * 0.5 + nz * offset);
      strip.rotation.y = angle;
      propsGroup.add(strip);
    }
  }

  // 3. Parked 3D Cars along The Paddocks driveways & St Johns (matching aerial screenshots)
  const carSpecs: [number, number, number, string][] = [
    [157.8, 376.5, 1.35, '#1e293b'],  // Black saloon on left driveway (Image 1!)
    [168.5, 356.5, 2.55, '#94a3b8'],  // Silver hatchback on NW driveway
    [171.2, 354.5, 2.55, '#e2e8f0'],  // White car beside it
    [184.5, 346.2, 2.85, '#dc2626'],  // Red hatchback on north driveway (Image 2!)
    [190.2, 344.8, 2.95, '#3b5998'],  // Blue car next to it
    [194.5, 342.5, 2.75, '#475569'],  // Dark grey car at north end
    [224.0, 361.2, 1.55, '#f1f5f9'],  // White car by #20 The Paddocks
    [253.5, 372.0, 0.02, '#334155'],  // Parked along St Johns
    [253.5, 378.5, 0.02, '#b91c1c'],  // Red car on St Johns
    [253.5, 385.0, 0.02, '#cbd5e1'],  // Silver car on St Johns
  ];
  for (const [cx, cz, cyaw, color] of carSpecs) {
    // Only place if not inside a building wall
    if (!world.isSolidCircle(cx, cz, 0.7)) {
      propsGroup.add(createParkedCar(cx, cz, cyaw, color));
    }
  }

  // 4. Lush British Trees & Front Garden Hedges around The Paddocks & surrounding gardens
  const paddocksMinX = 115;
  const paddocksMaxX = 275;
  const paddocksMinZ = 295;
  const paddocksMaxZ = 425;

  // Deterministic scatter of trees in back gardens & green verges (forming the leafy treeline!)
  for (let i = 0; i < 165; i++) {
    const tx = paddocksMinX + rand() * (paddocksMaxX - paddocksMinX);
    const tz = paddocksMinZ + rand() * (paddocksMaxZ - paddocksMinZ);
    const gcx = world.worldToCellX(tx);
    const gcy = world.worldToCellY(tz);

    if (
      world.getGround(gcx, gcy) !== GroundType.GRASS ||
      world.getWall(gcx, gcy) !== WallType.EMPTY ||
      world.getRoof(gcx, gcy) !== 0
    ) {
      continue;
    }

    // Keep the central teardrop island clear of tall trees (it has bushes + lamp)
    if (Math.hypot(tx - islandCenterX, tz - islandCenterZ) < 11) continue;

    // Keep immediate road clearance so trees don't clip into pavements or roofs
    let nearRoadOrBuilding = false;
    for (let dy = -4; dy <= 4 && !nearRoadOrBuilding; dy += 2) {
      for (let dx = -4; dx <= 4; dx += 2) {
        const g = world.getGround(gcx + dx, gcy + dy);
        if (g === GroundType.ASPHALT || world.getRoof(gcx + dx, gcy + dy) > 0) {
          nearRoadOrBuilding = true;
          break;
        }
      }
    }

    if (!nearRoadOrBuilding) {
      const scale = 0.85 + rand() * 0.75;
      propsGroup.add(createTree(tx, tz, scale, rand));
    } else if (rand() < 0.35) {
      // Front-garden hedge / rounded bush near pavements & houses
      propsGroup.add(createBushCluster(tx, tz, 0.65 + rand() * 0.55, rand));
    }
  }

  scene.add(propsGroup);
  return propsGroup;
}
