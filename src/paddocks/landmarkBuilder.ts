import * as THREE from 'three';
import { DestructibleManager } from '../gameplay/destruction';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { PaddocksMaterials } from './paddocksMaterials';

function createSandstoneMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#a89f8d';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const off = (y / 32) % 2 === 0 ? 0 : 24;
      for (let x = -24; x < 280; x += 48) {
        const shade = 158 + Math.floor(Math.sin(x * 0.7 + y * 0.3) * 14);
        ctx.fillStyle = `rgb(${shade}, ${shade - 10}, ${shade - 26})`;
        ctx.fillRect(x + off + 2, y + 2, 44, 28);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
}

function createBattenburgMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let x = 0; x < 128; x += 16) {
      const even = (x / 16) % 2 === 0;
      ctx.fillStyle = even ? '#facc15' : '#1d4ed8';
      ctx.fillRect(x, 0, 16, 16);
      ctx.fillStyle = even ? '#1d4ed8' : '#facc15';
      ctx.fillRect(x, 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.25 });
}

/**
 * Builds St John's House — Warwick's historic Jacobean sandstone manor & museum
 * sitting beside Priory Park south-west of St John's Parade.
 */
export function buildStJohnsHouse(
  cx: number,
  cz: number,
  yaw: number,
  mats: PaddocksMaterials,
  world: World,
  destructibles: DestructibleManager,
  buildingId: number
): THREE.Group {
  const manor = new THREE.Group();
  const w = 17.0;
  const d = 10.5;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const hGround = 3.5;
  const hUpper = 3.2;
  const totalH = hGround + hUpper;
  const wallT = 0.36;

  const stoneMat = createSandstoneMaterial();
  const trimStone = new THREE.MeshStandardMaterial({ color: '#c4baa6', roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#8f887d', roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.15,
    metalness: 0.6,
    transparent: true,
    opacity: 0.48,
  });

  const toWorld = (lx: number, ly: number, lz: number) => {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    return new THREE.Vector3(cx + lx * cos + lz * sin, ly, cz - lx * sin + lz * cos);
  };

  // Stamp roofLayer across the manor footprint
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const rad = Math.hypot(halfW, halfD) + 0.5;
  for (let gz = Math.floor((cz - rad) / CELL_SIZE); gz <= Math.ceil((cz + rad) / CELL_SIZE); gz++) {
    const wz = (gz + 0.5) * CELL_SIZE;
    for (let gx = Math.floor((cx - rad) / CELL_SIZE); gx <= Math.ceil((cx + rad) / CELL_SIZE); gx++) {
      if (!world.inBounds(gx, gz)) continue;
      const wx = (gx + 0.5) * CELL_SIZE;
      const lx = (wx - cx) * cos - (wz - cz) * sin;
      const lz = (wx - cx) * sin + (wz - cz) * cos;
      if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfD) {
        const idx = gz * world.widthCells + gx;
        world.roofLayer[idx] = buildingId;
        world.groundLayer[idx] = GroundType.FLOOR_TILE;
      }
    }
  }

  // Ground museum hall floor & ceiling
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.12, d - 0.1), floorMat);
  floor.position.y = 0.06;
  floor.receiveShadow = true;
  manor.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), trimStone);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = hGround - 0.02;
  manor.add(ceiling);

  // Front stone facade (+Z) with grand central oak doorway + 4 mullioned windows
  const doorW = 1.6;
  const doorH = 2.55;
  for (const side of [-1, 1]) {
    const segW = (w - doorW) * 0.5;
    const sx = side * (doorW * 0.5 + segW * 0.5);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(segW, hGround, wallT), stoneMat);
    wall.position.set(sx, hGround * 0.5, halfD - wallT * 0.5);
    wall.castShadow = true;
    wall.receiveShadow = true;
    manor.add(wall);

    const pos = toWorld(sx, 1.5, halfD - wallT * 0.5);
    destructibles.register({
      name: "St John's Stone Wall",
      material: 'brick',
      maxHp: 220,
      root: wall,
      worldCenter: pos,
      footprint: { cx: pos.x, cz: pos.z, w: segW, d: wallT + 0.25, yaw },
      wallType: WallType.BRICK_WALL,
    });
  }

  // Grand stone porch arch & hinged heavy oak museum door
  const header = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.6, hGround - doorH, wallT + 0.18), trimStone);
  header.position.set(0, doorH + (hGround - doorH) * 0.5, halfD - wallT * 0.5 + 0.06);
  manor.add(header);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-doorW * 0.5 + 0.05, 0, halfD - wallT * 0.5);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(doorW - 0.1, doorH, 0.12),
    new THREE.MeshStandardMaterial({ color: '#452b17', roughness: 0.8 })
  );
  doorLeaf.position.set((doorW - 0.1) * 0.5, doorH * 0.5 + 0.06, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);
  manor.add(doorPivot);

  const doorPos = toWorld(0, 1.3, halfD - wallT * 0.5);
  destructibles.register({
    name: "St John's House Oak Door",
    material: 'wood',
    maxHp: 110,
    root: doorPivot,
    worldCenter: doorPos,
    footprint: { cx: doorPos.x, cz: doorPos.z, w: doorW, d: wallT + 0.25, yaw },
    wallType: WallType.DOOR_CLOSED,
    drops: { wood: 4 },
    isDoor: true,
    doorPivot,
  });

  // Back & side stone walls
  const addSolidWall = (lx: number, lz: number, sw: number, sd: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sw, hGround, sd), stoneMat);
    m.position.set(lx, hGround * 0.5, lz);
    m.castShadow = true;
    m.receiveShadow = true;
    manor.add(m);
    const pos = toWorld(lx, 1.5, lz);
    destructibles.register({
      name: "St John's Stone Wall",
      material: 'brick',
      maxHp: 220,
      root: m,
      worldCenter: pos,
      footprint: { cx: pos.x, cz: pos.z, w: sw + 0.1, d: sd + 0.1, yaw },
      wallType: WallType.BRICK_WALL,
    });
  };
  addSolidWall(0, -halfD + wallT * 0.5, w, wallT);
  addSolidWall(-halfW + wallT * 0.5, 0, wallT, d - wallT * 2);
  addSolidWall(halfW - wallT * 0.5, 0, wallT, d - wallT * 2);

  // Museum interior glass display cases (breakable for Wood + Scrap!)
  for (const dx of [-4.2, 4.2]) {
    const kase = new THREE.Group();
    kase.position.set(dx, 0.12, -0.5);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.0), mats.darkTrim);
    ped.position.y = 0.45;
    kase.add(ped);
    const topGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.92), glassMat);
    topGlass.position.y = 1.32;
    kase.add(topGlass);
    manor.add(kase);

    destructibles.register({
      name: 'Museum Display Case',
      material: 'glass',
      maxHp: 40,
      root: kase,
      worldCenter: toWorld(dx, 1.0, -0.5),
      drops: { wood: 2, scrap: 3 },
    });
  }

  // Grand Upper Stone Storey + Twin Jacobean Gables + Slate Roof
  const upper = new THREE.Mesh(new THREE.BoxGeometry(w, hUpper, d), stoneMat);
  upper.position.y = hGround + hUpper * 0.5;
  upper.castShadow = true;
  upper.receiveShadow = true;
  manor.add(upper);

  for (const wx of [-5.8, -2.8, 2.8, 5.8]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.5, 0.14), trimStone);
    win.position.set(wx, hGround + 1.55, halfD + 0.04);
    manor.add(win);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.28, 0.16), mats.windowGlass);
    gl.position.set(wx, hGround + 1.55, halfD + 0.05);
    manor.add(gl);
  }

  // Pitched slate roof + Jacobean stone gable pediments
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6), mats.roofSlate);
  roof.position.y = totalH + 0.2;
  roof.castShadow = true;
  manor.add(roof);

  for (const gx of [-5.5, 0, 5.5]) {
    const gable = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.2, 4), trimStone);
    gable.position.set(gx, totalH + 1.35, halfD - 0.2);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1, 1, 0.22);
    manor.add(gable);
  }

  manor.position.set(cx, 0, cz);
  manor.rotation.y = yaw;
  return manor;
}

/**
 * Builds the wrecked UK Police Checkpoint outside St John's House & Priory Park
 * with a Battenburg Police Patrol Car + flickering blue roof lightbar!
 */
export function buildPoliceCheckpoint(
  x: number,
  z: number,
  yaw: number,
  scene: THREE.Object3D
): { group: THREE.Group; blueLight: THREE.PointLight } {
  const g = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.25, metalness: 0.4 });
  const battenMat = createBattenburgMaterial();
  const glassMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.12, metalness: 0.8 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.92 });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: '#a89a7a', roughness: 0.95 });

  // Abandoned UK Police Patrol Car (angled diagonally across the checkpoint!)
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.62, 4.35), whiteMat);
  body.position.y = 0.62;
  body.castShadow = true;
  car.add(body);

  // Iconic yellow & blue Battenburg side panels!
  for (const sx of [-0.92, 0.92]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 3.6), battenMat);
    strip.position.set(sx, 0.62, 0);
    car.add(strip);
  }

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.0), glassMat);
  cabin.position.set(0, 1.14, -0.2);
  car.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.85), whiteMat);
  roof.position.set(0, 1.42, -0.2);
  car.add(roof);

  // Blue Police Lightbar
  const lightBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.12, 0.22),
    new THREE.MeshBasicMaterial({ color: '#3b82f6' })
  );
  lightBar.position.set(0, 1.52, -0.1);
  car.add(lightBar);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.88, 1.3], [0.88, 1.3], [-0.88, -1.3], [0.88, -1.3]]) {
    const w = new THREE.Mesh(wheelGeo, tyreMat);
    w.position.set(wx, 0.32, wz);
    car.add(w);
  }

  car.position.set(0, 0.03, 0);
  car.rotation.y = 0.42;
  g.add(car);

  // Flickering blue emergency strobe light!
  const blueLight = new THREE.PointLight('#2563eb', 14, 18, 1.5);
  blueLight.position.set(0, 1.85, -0.1);
  g.add(blueLight);

  // Concrete Jersey Barriers & Sandbag Wall flanking the patrol car
  for (const [bx, bz, byaw] of [[-3.2, 1.6, 0.2], [3.1, -1.4, -0.25], [4.5, 1.2, 0.6]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.92, 0.58), concreteMat);
    bar.position.set(bx, 0.46, bz);
    bar.rotation.y = byaw;
    bar.castShadow = true;
    bar.receiveShadow = true;
    g.add(bar);
  }

  for (let i = 0; i < 4; i++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.38), sandbagMat);
    bag.position.set(-2.5 + i * 0.62, 0.14 + (i % 2) * 0.22, -2.4);
    bag.castShadow = true;
    g.add(bag);
  }

  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  scene.add(g);

  return { group: g, blueLight };
}

export function createParkBench(x: number, z: number, yaw: number): THREE.Group {
  const b = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.6, roughness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.46), wood);
  seat.position.y = 0.46;
  seat.castShadow = true;
  b.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.06), wood);
  back.position.set(0, 0.72, -0.22);
  back.rotation.x = -0.18;
  b.add(back);

  for (const lx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.46), iron);
    leg.position.set(lx, 0.23, 0);
    b.add(leg);
  }

  b.position.set(x, 0.03, z);
  b.rotation.y = yaw;
  return b;
}
