import * as THREE from 'three';
import { BarricadeBuilder } from '../gameplay/barricades';
import { DecoyManager } from '../gameplay/decoy';
import { DestructibleManager } from '../gameplay/destruction';
import { InteriorRegistry } from '../gameplay/interiors';
import { LootManager } from '../gameplay/loot';
import { RadioObjectiveManager } from '../gameplay/objectives';
import { ParticleSystem } from '../gameplay/particles';
import { ProjectileManager } from '../gameplay/projectiles';
import { TrapAndFireManager } from '../gameplay/traps';
import { WeatherSystem } from '../gameplay/weather';
import { ZombieManager } from '../gameplay/zombies';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { buildBritishHouse, HouseSpec, localToWorldPos } from './houseBuilder';
import { CarStyle, createDetailedCar } from './carBuilder';
import { buildPoliceCheckpoint, buildStJohnsHouse, createParkBench } from './landmarkBuilder';
import { createPaddocksMaterials, PaddocksMaterials } from './paddocksMaterials';
import { buildRetailShop, shopLocalToWorld, ShopSpec } from './shopBuilder';
import {
  createBusShelter,
  createDumpster,
  createRoyalMailPostbox,
  createStreetNameSign,
  createTrafficCone,
} from './streetProps';

// Expanded Warwick Slice: 190m x 130m (The Paddocks cul-de-sac + St John's road & shops + Northern Railway)
const OFFSET_X = 70;
const OFFSET_Z = 65;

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

function stampOrientedBox(
  world: World,
  cx: number,
  cz: number,
  w: number,
  d: number,
  yaw: number,
  wallType: number
): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const radius = Math.hypot(w * 0.5, d * 0.5) + 0.5;
  const minGx = Math.max(0, Math.floor((cx - radius) / CELL_SIZE));
  const maxGx = Math.min(world.widthCells - 1, Math.ceil((cx + radius) / CELL_SIZE));
  const minGz = Math.max(0, Math.floor((cz - radius) / CELL_SIZE));
  const maxGz = Math.min(world.heightCells - 1, Math.ceil((cz + radius) / CELL_SIZE));

  for (let gz = minGz; gz <= maxGz; gz++) {
    const wz = (gz + 0.5) * CELL_SIZE;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const wx = (gx + 0.5) * CELL_SIZE;
      const dx = wx - cx;
      const dz = wz - cz;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= w * 0.5 && Math.abs(lz) <= d * 0.5) {
        const idx = gz * world.widthCells + gx;
        world.wallLayer[idx] = wallType;
        world.hpLayer[idx] = 200;
      }
    }
  }
}

function createExtrudedSurface(
  points: [number, number][],
  height: number,
  yBottom: number,
  mat: THREE.Material,
  uvScale = 0.25
): THREE.Mesh {
  const shape = new THREE.Shape();
  // Shape is in XY; when rotated -PI/2 around X, shape X -> world X, shape Y -> world -Z
  shape.moveTo(points[0][0], -points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], -points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);

  // Scale UVs nicely in world meters
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = yBottom;
  mesh.receiveShadow = true;
  return mesh;
}

function createRoadStrip(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
  y: number,
  mat: THREE.Material
): THREE.Mesh {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);
  const geo = new THREE.PlaneGeometry(width, len);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * width * 0.25, uv.getY(i) * len * 0.25);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) * 0.5, y, (z0 + z1) * 0.5);
  mesh.rotation.y = angle;
  mesh.receiveShadow = true;
  return mesh;
}

function createDoubleYellowCurve(
  points: [number, number][],
  mat: THREE.Material,
  sideSign: 1 | -1
): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const angle = Math.atan2(dx, dz);
    const nx = (-dz / len) * sideSign;
    const nz = (dx / len) * sideSign;

    for (const off of [0.22, 0.42]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, len + 0.06), mat);
      strip.position.set(
        (x0 + x1) * 0.5 + nx * off,
        0.045,
        (z0 + z1) * 0.5 + nz * off
      );
      strip.rotation.y = angle;
      group.add(strip);
    }
  }
  return group;
}

function createStreetlamp(
  x: number,
  z: number,
  yaw: number,
  lightsOut: THREE.PointLight[]
): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#252a30',
    metalness: 0.65,
    roughness: 0.4,
  });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 8), poleMat);
  base.position.y = 0.65;
  base.castShadow = true;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 5.4, 8), poleMat);
  pole.position.y = 3.9;
  pole.castShadow = true;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.9), poleMat);
  arm.position.set(0, 6.55, 0.38);
  arm.rotation.x = -0.14;
  group.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.48), poleMat);
  head.position.set(0, 6.62, 0.8);
  head.castShadow = true;
  group.add(head);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.34), bulbMat);
  bulb.position.set(0, 6.56, 0.8);
  group.add(bulb);

  // Warm sodium-amber streetlamp light (turns on at dusk/night!)
  const lampLight = new THREE.PointLight('#ffae42', 0, 22, 1.6);
  lampLight.position.set(0, 6.2, 0.85);
  group.add(lampLight);
  lightsOut.push(lampLight);

  group.position.set(x, 0.05, z);
  group.rotation.y = yaw;
  return group;
}

function createLeafyTree(
  x: number,
  z: number,
  scale: number,
  rand: () => number,
  mats: PaddocksMaterials
): THREE.Group {
  const tree = new THREE.Group();
  const foliageChoices = [mats.foliageDark, mats.foliageMid, mats.foliageWarm];
  const primaryLeaf = foliageChoices[Math.floor(rand() * foliageChoices.length)];
  const highlightLeaf = mats.foliageWarm;

  const trunkH = 3.9 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.32 * scale, trunkH, 8),
    mats.bark
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Two angled upper boughs for organic British oak/ash silhouette
  for (const side of [-1, 1]) {
    const bough = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 1.8 * scale, 6),
      mats.bark
    );
    bough.position.set(side * 0.55 * scale, trunkH - 0.3 * scale, (rand() - 0.5) * 0.4 * scale);
    bough.rotation.z = -side * 0.58;
    tree.add(bough);
  }

  // Multi-layered textured leafy crown
  const mainCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.35 * scale, 2), primaryLeaf);
  mainCrown.position.set(0, trunkH + 1.45 * scale, 0);
  mainCrown.scale.set(1.14, 0.92, 1.14);
  mainCrown.castShadow = true;
  mainCrown.receiveShadow = true;
  tree.add(mainCrown);

  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + rand() * 0.5;
    const isTop = i === 4;
    const lobe = new THREE.Mesh(
      new THREE.IcosahedronGeometry((isTop ? 1.55 : 1.55 + rand() * 0.3) * scale, 1),
      isTop ? highlightLeaf : primaryLeaf
    );
    lobe.position.set(
      isTop ? (rand() - 0.5) * 0.5 * scale : Math.cos(ang) * 1.45 * scale,
      trunkH + (isTop ? 2.45 : 0.7 + rand() * 1.1) * scale,
      isTop ? (rand() - 0.5) * 0.5 * scale : Math.sin(ang) * 1.45 * scale
    );
    lobe.castShadow = true;
    tree.add(lobe);
  }

  tree.position.set(x, 0, z);
  return tree;
}

function createRoundedHedge(
  x: number,
  z: number,
  length: number,
  height: number,
  yaw: number,
  rand: () => number,
  mats: PaddocksMaterials
): THREE.Group {
  const group = new THREE.Group();
  const matsList = [mats.foliageDark, mats.foliageMid];
  const count = Math.max(2, Math.round(length / 1.05));
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const r = (0.64 + rand() * 0.24) * (height / 1.2);
    const blob = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      matsList[Math.floor(rand() * matsList.length)]
    );
    blob.position.set(t * length, r * 0.72, (rand() - 0.5) * 0.22);
    blob.scale.set(1.18, 0.92, 1.05);
    blob.castShadow = true;
    blob.receiveShadow = true;
    group.add(blob);
  }
  group.position.set(x, 0.05, z);
  group.rotation.y = yaw;
  return group;
}

function createIslandShrubBed(
  x: number,
  z: number,
  rand: () => number,
  mats: PaddocksMaterials
): THREE.Group {
  const bed = new THREE.Group();
  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.95, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: '#3b2e22', roughness: 0.98 })
  );
  soil.position.y = 0.11;
  bed.add(soil);

  const shrubMats = [mats.foliageDark, mats.foliageMid, mats.foliageWarm];
  for (let i = 0; i < 10; i++) {
    const isCenter = i < 2;
    const r = isCenter ? 0.82 : 0.44 + rand() * 0.34;
    const blob = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      shrubMats[Math.floor(rand() * shrubMats.length)]
    );
    const ang = rand() * Math.PI * 2;
    const dist = isCenter ? rand() * 0.32 : 0.7 + rand() * 0.85;
    blob.position.set(
      Math.cos(ang) * dist,
      isCenter ? 1.15 + rand() * 0.45 : 0.45 + rand() * 0.38,
      Math.sin(ang) * dist
    );
    blob.scale.set(0.95, isCenter ? 1.42 : 1.0, 0.95);
    blob.castShadow = true;
    bed.add(blob);
  }

  bed.position.set(x, 0.14, z);
  return bed;
}

function createWheelieBin(x: number, z: number, yaw: number, green: boolean): THREE.Group {
  const bin = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: green ? '#2f5e36' : '#2c3138',
    roughness: 0.72,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.92, 0.56), bodyMat);
  body.position.y = 0.48;
  body.castShadow = true;
  bin.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.6), bodyMat);
  lid.position.set(0, 0.96, 0);
  lid.castShadow = true;
  bin.add(lid);

  bin.position.set(x, 0.03, z);
  bin.rotation.y = yaw;
  return bin;
}

function createGardenShed(x: number, z: number, yaw: number, mats: PaddocksMaterials): THREE.Group {
  const shed = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.0), mats.woodFence);
  body.position.y = 1.0;
  body.castShadow = true;
  body.receiveShadow = true;
  shed.add(body);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.14, 2.25), mats.roofSlate);
  roof.position.y = 2.08;
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  shed.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.75, 0.08), mats.darkTrim);
  door.position.set(0, 0.9, 1.02);
  shed.add(door);

  shed.position.set(x, 0.02, z);
  shed.rotation.y = yaw;
  return shed;
}

function createLowBrickWall(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  mats: PaddocksMaterials
): THREE.Group {
  const g = new THREE.Group();
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, len), mats.brickRed);
  wall.position.set((x0 + x1) * 0.5, 0.31, (z0 + z1) * 0.5);
  wall.rotation.y = angle;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const coping = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, len + 0.04), mats.kerb);
  coping.position.set((x0 + x1) * 0.5, 0.65, (z0 + z1) * 0.5);
  coping.rotation.y = angle;
  g.add(coping);

  return g;
}

function createFenceSegment(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  mats: PaddocksMaterials
): THREE.Group {
  const group = new THREE.Group();
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, len), mats.woodFence);
  panel.position.set((x0 + x1) * 0.5, 0.825, (z0 + z1) * 0.5);
  panel.rotation.y = angle;
  panel.castShadow = true;
  panel.receiveShadow = true;
  group.add(panel);

  return group;
}

export interface PaddocksBuildResult {
  world: World;
  materials: PaddocksMaterials;
  root: THREE.Group;
  initialYaw: number;
  particles: ParticleSystem;
  destructibles: DestructibleManager;
  loot: LootManager;
  zombies: ZombieManager;
  barricades: BarricadeBuilder;
  interiors: InteriorRegistry;
  decoys: DecoyManager;
  projectiles: ProjectileManager;
  weather: WeatherSystem;
  traps: TrapAndFireManager;
  radio: RadioObjectiveManager;
  policeBlueLight: THREE.PointLight;
  checkpointPos: THREE.Vector3;
  streetlampLights: THREE.PointLight[];
}

/**
 * Builds the focused, handcrafted 3D Paddocks cul-de-sac (CV34 4LH)
 * matching the Street View and Satellite references, backed by the 0.5m World grid.
 */
export function buildPaddocksCulDeSac(scene: THREE.Scene): PaddocksBuildResult {
  const widthCells = 380; // 190m (covers Priory Park & Paddocks west -> St John's east)
  const heightCells = 380; // 190m (covers Northern Railway -> St John's Parade -> St John's House & Priory Park)
  const world = new World(
    {
      source: 'osm',
      fetchedAt: new Date().toISOString(),
      bbox: { south: 52.283, west: -1.5842, north: 52.2876, east: -1.5762 },
      widthMeters: widthCells * CELL_SIZE,
      heightMeters: heightCells * CELL_SIZE,
      originLat: 52.2876,
      originLon: -1.5842,
    },
    widthCells,
    heightCells
  );

  // Fill ground with GRASS by default
  world.groundLayer.fill(GroundType.GRASS);
  world.streetLabels.push(
    { name: 'The Paddocks', x: OFFSET_X, y: OFFSET_Z },
    { name: "St John's", x: OFFSET_X + 60, y: OFFSET_Z + 12 },
    { name: "St John's Parade", x: OFFSET_X + 44, y: OFFSET_Z + 44 },
    { name: 'Service Alley', x: OFFSET_X + 30, y: OFFSET_Z + 40 },
    { name: 'Warwick Railway Line', x: OFFSET_X + 20, y: OFFSET_Z - 42 },
    { name: "St John's House", x: OFFSET_X - 6, y: OFFSET_Z + 105 },
    { name: 'Priory Park', x: OFFSET_X - 20, y: OFFSET_Z + 86 },
    { name: 'Police Checkpoint', x: OFFSET_X + 8, y: OFFSET_Z + 85 }
  );

  const mats = createPaddocksMaterials();
  const root = new THREE.Group();
  const rand = mulberry32(202607);
  const particles = new ParticleSystem(scene);
  const destructibles = new DestructibleManager(world, particles, scene);
  const interiors = new InteriorRegistry();
  const loot = new LootManager(scene);
  const zombies = new ZombieManager(world, particles, destructibles, scene);
  const barricades = new BarricadeBuilder(world, destructibles, interiors, particles, scene);
  const decoys = new DecoyManager(particles, scene);
  const projectiles = new ProjectileManager(world, zombies, destructibles, particles, scene);
  const weather = new WeatherSystem(scene);
  const traps = new TrapAndFireManager(particles, zombies, scene);
  const radio = new RadioObjectiveManager();
  const streetlampLights: THREE.PointLight[] = [];

  // Recoverable arrows & Brute/civilian salvage drops on zombie kills!
  zombies.onZombieKilled = (zx, zz, archetype, byArrow) => {
    if (byArrow && Math.random() < 0.75) {
      loot.spawnLoot({ label: 'Recovered Arrow (+1)', x: zx, z: zz, arrows: 1 });
    } else if (archetype === 'brute') {
      loot.spawnLoot({ label: 'Workman Scrap (+3)', x: zx, z: zz, scrap: 3 });
    } else if (Math.random() < 0.25) {
      loot.spawnLoot({ label: 'Medical Bandage (+1)', x: zx, z: zz, bandages: 1 });
    }
  };

  // 1. Lush grass base ground plane covering Paddocks + St John's Parade + St John's House & Priory Park
  const baseGrass = new THREE.Mesh(new THREE.PlaneGeometry(260, 270), mats.grass);
  baseGrass.rotation.x = -Math.PI / 2;
  baseGrass.position.set(OFFSET_X + 20, 0, OFFSET_Z + 38);
  baseGrass.receiveShadow = true;
  root.add(baseGrass);

  // Helper to convert local Paddocks coords (lx, lz) to World meters
  const wx = (lx: number) => OFFSET_X + lx;
  const wz = (lz: number) => OFFSET_Z + lz;

  // 2. Smooth Tarmac Cul-de-Sac Road Surface (y = 0.03)
  // Main turning circle polygon
  const turningCirclePts: [number, number][] = [
    [wx(-14), wz(10)],
    [wx(-15), wz(3)],
    [wx(-13), wz(-4)],
    [wx(-4), wz(-10)],
    [wx(8), wz(-13)],
    [wx(15), wz(-10)],
    [wx(16), wz(6)],
    [wx(6), wz(8)],
    [wx(-6), wz(8)],
  ];
  root.add(createExtrudedSurface(turningCirclePts, 0.03, 0.0, mats.asphalt, 0.25));

  // Entrance road east opening straight onto St John's main road!
  root.add(createRoadStrip(wx(12), wz(2.5), wx(58), wz(1.0), 6.4, 0.032, mats.asphalt));
  // South branch (where player spawns, matching Image 1!)
  root.add(createRoadStrip(wx(-9.5), wz(5), wx(-10.5), wz(24), 6.2, 0.032, mats.asphalt));
  // West branch
  root.add(createRoadStrip(wx(-11), wz(2.5), wx(-25), wz(1.5), 5.8, 0.032, mats.asphalt));
  // North-east branch
  root.add(createRoadStrip(wx(11.5), wz(-8), wx(10.5), wz(-22), 5.8, 0.032, mats.asphalt));

  // St John's Service Road (N-S past The Paddocks entrance, then curving SW right in front of the shop parade!)
  root.add(createRoadStrip(wx(60), wz(-38), wx(60), wz(36), 11.5, 0.032, mats.asphalt));
  root.add(createRoadStrip(wx(60), wz(34), wx(52), wz(52), 11.0, 0.032, mats.asphalt));
  root.add(createRoadStrip(wx(53), wz(51), wx(38), wz(66), 10.5, 0.032, mats.asphalt));
  root.add(createRoadStrip(wx(39), wz(65), wx(22), wz(72), 10.5, 0.032, mats.asphalt));
  // South-west extension past Subway towards Police Checkpoint, St John's House & Priory Park!
  root.add(createRoadStrip(wx(23), wz(71.5), wx(4), wz(88), 10.2, 0.032, mats.asphalt));
  root.add(createRoadStrip(wx(5), wz(87.5), wx(-18), wz(98), 9.8, 0.032, mats.asphalt));
  // Gravel courtyard & Priory Park woodland footpath
  root.add(createRoadStrip(wx(2), wz(91), wx(-6), wz(101), 5.6, 0.042, mats.driveway));
  root.add(createRoadStrip(wx(-4), wz(88), wx(-20), wz(82), 2.4, 0.045, mats.driveway));
  root.add(createRoadStrip(wx(-20), wz(82), wx(-26), wz(94), 2.4, 0.045, mats.driveway));

  // Wide high-street shopfront pavement along the curving West side of St John's
  root.add(createRoadStrip(wx(53.2), wz(-38), wx(53.2), wz(-3), 2.8, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(53.2), wz(5.5), wx(53.2), wz(35), 3.2, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(52.5), wz(34), wx(45.5), wz(50), 3.4, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(46.0), wz(49), wx(33.5), wz(62), 3.4, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(34.0), wz(61), wx(21.0), wz(66), 3.4, 0.09, mats.pavement));

  // Rear Service Alley & Delivery Yard behind the curving St John's shops (just like the aerial photo!)
  root.add(createRoadStrip(wx(36.5), wz(26), wx(33.5), wz(39), 5.8, 0.038, mats.driveway));
  root.add(createRoadStrip(wx(34.0), wz(38), wx(24.5), wz(49), 5.8, 0.038, mats.driveway));
  root.add(createRoadStrip(wx(25.0), wz(48), wx(16.0), wz(53), 5.4, 0.038, mats.driveway));

  // North-East Car Park (just north of the #18-20 Paddocks terrace, matching the right side of the aerial photo!)
  root.add(createRoadStrip(wx(36), wz(-29), wx(55), wz(-29), 15.0, 0.038, mats.asphalt));
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  for (let px = 38; px <= 50; px += 3.0) {
    const bayLine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.014, 4.5), whiteLineMat);
    bayLine.position.set(wx(px), 0.046, wz(-33));
    root.add(bayLine);
  }

  // St John's dashed white road centerline + pedestrian zebra crossing
  for (let cz = -34; cz <= 32; cz += 4.5) {
    if (Math.abs(cz - 1.5) < 4) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 2.1), whiteLineMat);
    dash.position.set(wx(60), 0.044, wz(cz));
    root.add(dash);
  }
  for (let zx = -4.0; zx <= 4.0; zx += 1.0) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.015, 2.6), whiteLineMat);
    stripe.position.set(wx(60 + zx), 0.045, wz(12.0));
    root.add(stripe);
  }

  // St John's streetlamps + British Street Furniture (Postbox, Bus Shelter, Street Name Signs!)
  root.add(createStreetlamp(wx(54.2), wz(-18), Math.PI * 0.5, streetlampLights));
  root.add(createStreetlamp(wx(54.2), wz(20), Math.PI * 0.5, streetlampLights));
  root.add(createStreetlamp(wx(48.0), wz(46), Math.PI * 0.32, streetlampLights));
  root.add(createStreetlamp(wx(31.0), wz(63), Math.PI * 0.15, streetlampLights));
  root.add(createStreetlamp(wx(66.5), wz(2), -Math.PI * 0.5, streetlampLights));

  root.add(createRoyalMailPostbox(wx(52.6), wz(7.2)));
  root.add(createStreetNameSign(wx(50.8), wz(-3.6), 0, 'The Paddocks'));
  root.add(createStreetNameSign(wx(53.4), wz(17.0), Math.PI * 0.5, "St John's"));
  root.add(createBusShelter(wx(66.8), wz(-8.0), -Math.PI * 0.5));

  // Raised concrete pavements along The Paddocks road edges
  root.add(createRoadStrip(wx(15), wz(-1.6), wx(54), wz(-3.0), 1.6, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(15), wz(6.6), wx(54), wz(5.2), 1.6, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(-13.4), wz(8), wx(-14.4), wz(24), 1.5, 0.09, mats.pavement));
  root.add(createRoadStrip(wx(-5.6), wz(8), wx(-6.6), wz(24), 1.5, 0.09, mats.pavement));

  // 3. Iconic Teardrop Central Grass Island (matching Image 1 & Image 2!)
  const islandKerbPts: [number, number][] = [
    [wx(-2.2), wz(1.4)],
    [wx(-2.8), wz(-1.2)],
    [wx(-0.2), wz(-4.2)],
    [wx(4.6), wz(-6.6)],
    [wx(7.8), wz(-5.6)],
    [wx(8.6), wz(-1.0)],
    [wx(6.8), wz(2.0)],
    [wx(1.8), wz(2.6)],
  ];
  const islandGrassPts: [number, number][] = [
    [wx(-1.8), wz(1.1)],
    [wx(-2.3), wz(-1.0)],
    [wx(0.0), wz(-3.8)],
    [wx(4.4), wz(-6.1)],
    [wx(7.3), wz(-5.2)],
    [wx(8.1), wz(-1.1)],
    [wx(6.4), wz(1.6)],
    [wx(1.8), wz(2.2)],
  ];
  root.add(createExtrudedSurface(islandKerbPts, 0.13, 0.02, mats.kerb, 0.5));
  root.add(createExtrudedSurface(islandGrassPts, 0.03, 0.14, mats.grass, 0.25));

  // Double yellow lines wrapping around the central teardrop island + south stub kerbs
  const islandClosed: [number, number][] = [...islandKerbPts, islandKerbPts[0]];
  root.add(createDoubleYellowCurve(islandClosed, mats.yellowLine, -1));
  root.add(
    createDoubleYellowCurve(
      [
        [wx(-12.5), wz(23)],
        [wx(-12.0), wz(10)],
        [wx(-14.2), wz(5.5)],
      ],
      mats.yellowLine,
      -1
    )
  );
  root.add(
    createDoubleYellowCurve(
      [
        [wx(-7.4), wz(23)],
        [wx(-6.6), wz(9.5)],
        [wx(0.5), wz(7.2)],
        [wx(14.5), wz(5.8)],
      ],
      mats.yellowLine,
      1
    )
  );

  // Island shrub bed + tall slim UK streetlamp right on the teardrop grass island!
  root.add(createIslandShrubBed(wx(3.2), wz(-1.8), rand, mats));
  root.add(createStreetlamp(wx(3.9), wz(-2.4), Math.PI * 0.7, streetlampLights));

  // UK Give Way dashed line at The Paddocks / St John's junction + iron manhole covers along kerbs
  for (let gz = -1.2; gz <= 3.6; gz += 0.95) {
    const gwLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.52), whiteLineMat);
    gwLine.position.set(wx(53.4), 0.044, wz(gz));
    root.add(gwLine);
  }
  const ironMat = new THREE.MeshStandardMaterial({ color: '#33383e', metalness: 0.65, roughness: 0.55 });
  for (const [mx, mz] of [[-12.2, 14.0], [16.5, 4.5], [38.0, -0.5], [56.2, 18.0], [55.0, 34.0]]) {
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 10), ironMat);
    cover.position.set(wx(mx), 0.042, wz(mz));
    root.add(cover);
  }

  // Scattered fallen autumn leaves along kerbs and verges for lived-in British atmosphere
  const leafPalette = ['#8c5a2b', '#a16228', '#6e4b26', '#7c6228'];
  const leafGeo = new THREE.PlaneGeometry(0.18, 0.14);
  leafGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 95; i++) {
    const lx = -22 + rand() * 88;
    const lz = -16 + rand() * 72;
    const leaf = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({
        color: leafPalette[i % leafPalette.length],
        roughness: 0.92,
      })
    );
    leaf.position.set(wx(lx), 0.052, wz(lz));
    leaf.rotation.y = rand() * Math.PI * 2;
    root.add(leaf);
  }

  // Additional UK streetlamps
  root.add(createStreetlamp(wx(-13.8), wz(9.5), Math.PI * 0.45, streetlampLights));
  root.add(createStreetlamp(wx(25.0), wz(-2.4), 0, streetlampLights));
  root.add(createStreetlamp(wx(42.0), wz(5.4), Math.PI, streetlampLights));

  // 4. Driveways leading from the cul-de-sac up to each house
  const driveways: [number, number, number, number, number][] = [
    [wx(-18), wz(-6), wx(-23), wz(-13), 5.2],   // Left house driveway
    [wx(-7), wz(-9), wx(-10), wz(-19), 5.0],    // Center-left white-gable house driveway
    [wx(3), wz(-12), wx(2), wz(-22), 5.2],      // Center-right house driveway
    [wx(11), wz(-17), wx(16), wz(-23), 5.5],    // North-east house driveway
    [wx(28), wz(-2), wx(28), wz(-12), 14.0],    // Entrance terrace forecourt/driveways
    [wx(-13), wz(16), wx(-22), wz(16), 4.6],    // South-west left house driveway (black car!)
    [wx(6), wz(7), wx(6), wz(17), 4.6],         // South house driveway
  ];
  for (const [x0, z0, x1, z1, w] of driveways) {
    root.add(createRoadStrip(x0, z0, x1, z1, w, 0.045, mats.driveway));
  }

  // 5. The Paddocks Houses — faithfully arranged matching Image 1 & Image 2/4!
  const houses: HouseSpec[] = [
    // Far-left house in Street View: warm red brick + dark timber upper cladding + front gable + garage
    {
      x: wx(-25.5),
      z: wz(-13.5),
      yaw: 0.42,
      width: 11.5,
      depth: 8.2,
      lowerLeft: 'brickRed',
      upperLeft: 'darkCladding',
      lowerRight: 'brickRed',
      upperRight: 'darkCladding',
      roof: 'brown',
      frontGable: 'left',
      frontGableStyle: 'brickRed',
      garage: 'right',
      chimney: true,
    },
    // Center-left house in Street View (DESIGNATED HOME): red brick + projecting white front gable!
    {
      x: wx(-11.0),
      z: wz(-20.5),
      yaw: 0.28,
      width: 11.2,
      depth: 8.2,
      lowerLeft: 'brickRed',
      upperLeft: 'brickRed',
      lowerRight: 'whiteRender',
      upperRight: 'whiteRender',
      roof: 'brown',
      frontGable: 'right',
      frontGableStyle: 'whiteRender',
      garage: 'left',
      solarPanels: true,
      chimney: true,
      isHome: true,
    },
    // Center-right house in Street View: white gable left + brick & dark cladding right + solar panels!
    {
      x: wx(2.8),
      z: wz(-24.2),
      yaw: 0.1,
      width: 11.4,
      depth: 8.2,
      lowerLeft: 'whiteRender',
      upperLeft: 'whiteRender',
      lowerRight: 'brickWarm',
      upperRight: 'darkCladding',
      roof: 'brown',
      frontGable: 'left',
      frontGableStyle: 'whiteRender',
      solarPanels: true,
      chimney: true,
    },
    // Right house in Street View (#16/#17): white render left + dark charcoal timber upper over brick right + solar panels!
    {
      x: wx(17.5),
      z: wz(-23.5),
      yaw: -0.1,
      width: 12.2,
      depth: 8.2,
      lowerLeft: 'whiteRender',
      upperLeft: 'whiteRender',
      lowerRight: 'brickWarm',
      upperRight: 'darkCladding',
      roof: 'slate',
      garage: 'right',
      solarPanels: true,
      chimney: true,
    },
    // North entrance terrace (#18, #19, #20) along entrance road from St Johns
    {
      x: wx(32.5),
      z: wz(-13.5),
      yaw: 0.02,
      width: 15.5,
      depth: 8.0,
      lowerLeft: 'brickWarm',
      upperLeft: 'brickWarm',
      lowerRight: 'brickRed',
      upperRight: 'brickRed',
      roof: 'brown',
      garage: 'right',
      solarPanels: true,
      chimney: true,
    },
    // South-west houses lining the left side of the south branch (beside spawn)
    {
      x: wx(-25.5),
      z: wz(14.5),
      yaw: Math.PI * 0.5,
      width: 11.0,
      depth: 8.0,
      lowerLeft: 'brickRed',
      upperLeft: 'whiteRender',
      lowerRight: 'brickRed',
      upperRight: 'brickRed',
      roof: 'slate',
      garage: 'left',
    },
    {
      x: wx(-28.5),
      z: wz(1.5),
      yaw: Math.PI * 0.48,
      width: 10.0,
      depth: 8.0,
      lowerLeft: 'brickWarm',
      upperLeft: 'darkCladding',
      roof: 'brown',
      frontGable: 'center',
      frontGableStyle: 'whiteRender',
    },
    // South houses framing the south side of The Paddocks turning circle
    {
      x: wx(5.5),
      z: wz(20.5),
      yaw: Math.PI,
      width: 11.5,
      depth: 8.0,
      lowerLeft: 'brickRed',
      upperLeft: 'whiteRender',
      lowerRight: 'brickRed',
      upperRight: 'darkCladding',
      roof: 'slate',
      solarPanels: true,
    },
    {
      x: wx(24.0),
      z: wz(18.5),
      yaw: Math.PI,
      width: 13.0,
      depth: 8.2,
      lowerLeft: 'brickWarm',
      upperLeft: 'brickWarm',
      lowerRight: 'whiteRender',
      upperRight: 'whiteRender',
      roof: 'brown',
    },
    // South-end house closing the south stub behind spawn
    {
      x: wx(-10.5),
      z: wz(31.5),
      yaw: Math.PI,
      width: 12.0,
      depth: 8.0,
      lowerLeft: 'brickRed',
      upperLeft: 'brickRed',
      roof: 'brown',
      frontGable: 'center',
      frontGableStyle: 'whiteRender',
    },
    // #39 & #41 St John's semi-detached brick houses at SW corner of The Paddocks junction (facing East!)
    {
      x: wx(44.5),
      z: wz(14.5),
      yaw: Math.PI * 0.5,
      width: 11.5,
      depth: 8.2,
      lowerLeft: 'brickRed',
      upperLeft: 'whiteRender',
      lowerRight: 'brickRed',
      upperRight: 'brickRed',
      roof: 'brown',
      chimney: true,
    },
  ];

  let bId = 1;
  for (const h of houses) {
    root.add(buildBritishHouse(h, mats, world, destructibles, interiors, bId));
    if (h.isHome) {
      world.homeBuildingId = bId;
      // Home House: Sledgehammer, Hunting Bow + Arrows, Cycling Helmet & Wood Planks
      const sledgePos = localToWorldPos(h, 1.4, 0.32, 1.6);
      loot.spawnLoot({
        label: 'Sledgehammer',
        x: sledgePos.x,
        z: sledgePos.z,
        weapon: 'sledgehammer',
      });
      const bowPos = localToWorldPos(h, -1.6, 0.34, 1.8);
      loot.spawnLoot({
        label: 'Hunting Bow (+6 Arrows)',
        x: bowPos.x,
        z: bowPos.z,
        weapon: 'bow',
        arrows: 6,
      });
      const helmPos = localToWorldPos(h, -1.8, 0.28, -2.0);
      loot.spawnLoot({
        label: 'Cycling Helmet (+11 Armor)',
        x: helmPos.x,
        z: helmPos.z,
        gearId: 'cycle_helmet',
      });
      const fuelPos = localToWorldPos(h, -4.4, 0.28, 1.4);
      loot.spawnLoot({
        label: 'Petrol Jerrycan (+2 Fuel)',
        x: fuelPos.x,
        z: fuelPos.z,
        fuel: 2,
      });

      // Crackling Emergency Survivor Radio on Home House kitchen counter!
      const radioPos = localToWorldPos(h, 2.2, 0.96, -2.6);
      radio.createRadioMesh(radioPos.x, 0.96, radioPos.z, h.yaw, root);

      // Portable Home Floodlight Generator right outside the Home House driveway!
      const genPos = localToWorldPos(h, -2.2, 0, h.depth * 0.5 + 3.2);
      traps.createHomeGenerator(genPos.x, genPos.z, wx(2), wz(-2));
    } else {
      const p1 = localToWorldPos(h, 0.6, 0.25, 1.5);
      const p2 = localToWorldPos(h, -1.5, 0.25, -2.1);
      if (bId === 3) {
        loot.spawnLoot({ label: 'Leather Biker Jacket (+16 Armor)', x: p1.x, z: p1.z, gearId: 'leather_jacket' });
        loot.spawnLoot({ label: 'Arrows (+6)', x: p2.x, z: p2.z, arrows: 6 });
      } else if (bId === 4) {
        loot.spawnLoot({ label: 'Steel-Toe Work Boots (+11 Armor)', x: p1.x, z: p1.z, gearId: 'steel_boots' });
        loot.spawnLoot({ label: '12g Shotgun Shells (+4)', x: p2.x, z: p2.z, shells: 4 });
      } else if (bId === 6) {
        loot.spawnLoot({ label: 'Reinforced Work Trousers (+13 Armor)', x: p1.x, z: p1.z, gearId: 'cargo_trousers' });
        loot.spawnLoot({ label: 'Arrows (+6)', x: p2.x, z: p2.z, arrows: 6 });
      } else if (bId === 10) {
        // #39/#41 St John's corner house holds a hidden 12g Hunting Shotgun!
        loot.spawnLoot({ label: '12g Hunting Shotgun (+6 Shells)', x: p1.x, z: p1.z, weapon: 'shotgun', shells: 6 });
        loot.spawnLoot({ label: 'Canned Food (+2)', x: p2.x, z: p2.z, food: 2 });
      } else {
        if (bId % 3 === 0) {
          loot.spawnLoot({ label: 'Scrap Metal (+3)', x: p1.x, z: p1.z, scrap: 3 });
        } else {
          loot.spawnLoot({ label: 'Wood Planks (+4)', x: p1.x, z: p1.z, wood: 4 });
        }
        loot.spawnLoot({ label: 'Canned Food (+1)', x: p2.x, z: p2.z, food: 1 });
      }
    }

    // Polished Front Garden Path + Back Garden Patio & Wooden Sheds
    const frontPathStart = localToWorldPos(h, 0, 0.04, h.depth * 0.5 + 0.3);
    const frontPathEnd = localToWorldPos(h, 0, 0.04, h.depth * 0.5 + 4.4);
    root.add(createRoadStrip(frontPathStart.x, frontPathStart.z, frontPathEnd.x, frontPathEnd.z, 1.3, 0.048, mats.pavement));

    const patioCenter = localToWorldPos(h, 0, 0.045, -h.depth * 0.5 - 2.2);
    const patio = new THREE.Mesh(new THREE.BoxGeometry(h.width * 0.62, 0.06, 3.4), mats.pavement);
    patio.position.set(patioCenter.x, 0.04, patioCenter.z);
    patio.rotation.y = h.yaw;
    patio.receiveShadow = true;
    root.add(patio);

    // Pair of British wheelie bins tucked beside each front driveway
    const binPos1 = localToWorldPos(h, h.width * 0.44, 0, h.depth * 0.5 + 1.15);
    const binPos2 = localToWorldPos(h, h.width * 0.44 + 0.58, 0, h.depth * 0.5 + 1.15);
    const bin1 = createWheelieBin(binPos1.x, binPos1.z, h.yaw, false);
    const bin2 = createWheelieBin(binPos2.x, binPos2.z, h.yaw, true);
    root.add(bin1);
    root.add(bin2);

    // Breakable back-garden wooden shed behind alternate houses (+5 Wood, +2 Scrap!)
    if (bId % 2 === 1) {
      const shedPos = localToWorldPos(h, -h.width * 0.3, 0, -h.depth * 0.5 - 5.2);
      const shed = createGardenShed(shedPos.x, shedPos.z, h.yaw, mats);
      root.add(shed);
      destructibles.register({
        name: 'Garden Shed',
        material: 'wood',
        maxHp: 80,
        root: shed,
        worldCenter: new THREE.Vector3(shedPos.x, 1.0, shedPos.z),
        footprint: { cx: shedPos.x, cz: shedPos.z, w: 2.5, d: 2.1, yaw: h.yaw },
        wallType: WallType.FENCE,
        drops: { wood: 5, scrap: 2 },
      });
    }
    world.buildings.set(bId, {
      id: bId,
      kind: 'residential',
      name: h.isHome ? 'Home House' : `House ${bId}`,
      street: 'The Paddocks',
      housenumber: String(bId),
      shop: '',
      minCx: Math.floor((h.x - h.width * 0.5) / CELL_SIZE),
      maxCx: Math.ceil((h.x + h.width * 0.5) / CELL_SIZE),
      minCy: Math.floor((h.z - h.depth * 0.5) / CELL_SIZE),
      maxCy: Math.ceil((h.z + h.depth * 0.5) / CELL_SIZE),
      centerX: h.x,
      centerY: h.z,
      roofAlpha: 1,
    });
    bId++;
  }

  // 6. Detailed Parked 3D UK Cars on driveways (hatchbacks, saloons, SUVs — destructible + explosive!)
  const cars: [number, number, number, string, CarStyle, string][] = [
    [wx(-17.8), wz(11.5), 1.48, '#191f28', 'saloon', 'CV67 PDD'],     // Black Merc-style saloon on left (Image 1!)
    [wx(-19.5), wz(-8.5), 0.4, '#334155', 'hatchback', 'VK18 WRK'],   // Dark hatchback on far-left driveway
    [wx(-23.2), wz(-7.2), 0.42, '#94a3b8', 'suv', 'CV19 HNJ'],        // Silver SUV beside it
    [wx(-0.8), wz(-16.5), 0.14, '#1e293b', 'hatchback', 'BX66 LMN'],  // Dark hatchback at center-right house
    [wx(3.8), wz(-16.8), 0.08, '#cbd5e1', 'saloon', 'CV20 KLP'],      // Silver saloon next to it
    [wx(12.2), wz(-18.2), -0.15, '#dc2626', 'hatchback', 'DY17 RFT'], // Red hatchback on north-east driveway (Image 2!)
    [wx(16.8), wz(-17.4), -0.1, '#2563eb', 'suv', 'CV21 ZQX'],        // Blue SUV beside it
    [wx(36.2), wz(-7.2), 0.02, '#e2e8f0', 'hatchback', 'WM68 VBC'],   // White hatchback by #20 terrace
  ];
  for (const [cx, cz, cyaw, col, style, plate] of cars) {
    const carVisuals = createDetailedCar(cx, cz, cyaw, col, style, plate);
    root.add(carVisuals.root);
    destructibles.register({
      name: 'Parked Car',
      material: 'metal',
      maxHp: 110,
      root: carVisuals.root,
      worldCenter: new THREE.Vector3(cx, 0.85, cz),
      footprint: { cx, cz, w: 1.9, d: 4.4, yaw: cyaw },
      wallType: WallType.CAR_HULL,
      drops: { scrap: 5 },
      isCar: true,
      carVisuals,
    });
  }

  // Front-Garden Hedges, Low Brick Garden Dwarf Walls & Breakable Wooden Fences
  root.add(createLowBrickWall(wx(-14.6), wz(11.0), wx(-14.6), wz(19.5), mats));
  root.add(createLowBrickWall(wx(-5.4), wz(10.5), wx(-1.0), wz(10.5), mats));
  root.add(createLowBrickWall(wx(14.5), wz(-5.8), wx(22.0), wz(-5.8), mats));
  root.add(createRoundedHedge(wx(-17.2), wz(7.2), 5.2, 1.55, 0.35, rand, mats));
  root.add(createRoundedHedge(wx(-14.0), wz(-13.0), 3.4, 1.2, 0.25, rand, mats));
  root.add(createRoundedHedge(wx(-3.8), wz(-15.2), 2.8, 1.15, 0.15, rand, mats));
  root.add(createRoundedHedge(wx(10.2), wz(-13.8), 3.2, 1.1, -0.2, rand, mats));
  root.add(createRoundedHedge(wx(19.5), wz(-11.0), 4.6, 1.45, 0.05, rand, mats));
  root.add(createRoundedHedge(wx(-3.2), wz(13.5), 4.2, 1.35, 0.1, rand, mats));
  root.add(createRoundedHedge(wx(15.5), wz(12.5), 5.0, 1.4, -0.05, rand, mats));

  // Breakable wooden garden fences separating plots
  const fences: [number, number, number, number][] = [
    [wx(-18), wz(-18), wx(-18), wz(-28)],
    [wx(-4), wz(-22), wx(-4), wz(-32)],
    [wx(10), wz(-24), wx(10), wz(-33)],
    [wx(24), wz(-18), wx(24), wz(-30)],
    [wx(41), wz(-14), wx(41), wz(-4)],
    [wx(15), wz(14), wx(15), wz(26)],
    [wx(-18), wz(21), wx(-18), wz(32)],
  ];
  for (const [x0, z0, x1, z1] of fences) {
    const fenceMesh = createFenceSegment(x0, z0, x1, z1, mats);
    root.add(fenceMesh);
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    destructibles.register({
      name: 'Garden Fence',
      material: 'wood',
      maxHp: 55,
      root: fenceMesh,
      worldCenter: new THREE.Vector3((x0 + x1) * 0.5, 0.8, (z0 + z1) * 0.5),
      footprint: {
        cx: (x0 + x1) * 0.5,
        cz: (z0 + z1) * 0.5,
        w: 0.35,
        d: len,
        yaw: angle,
      },
      wallType: WallType.FENCE,
      drops: { wood: 4 },
    });
  }

  // 8. Curving St John's Parade of Enterable Retail Shops (WEST side of St John's, SOUTH of Paddocks!)
  // Matches your Google Earth 3D view: curving from #39/#41 corner south-west toward Subway!
  const shops: ShopSpec[] = [
    {
      x: wx(46.0),
      z: wz(26.5),
      yaw: Math.PI * 0.5, // Facing East onto St John's
      width: 9.6,
      depth: 8.4,
      shopName: "St John's Stores",
      fasciaColor: '#14532d',
      accentColor: '#4ade80',
      interiorTheme: 'grocery',
    },
    {
      x: wx(44.2),
      z: wz(36.2),
      yaw: Math.PI * 0.42, // Curving gently SE
      width: 9.6,
      depth: 8.4,
      shopName: "St John's Fish Bar",
      fasciaColor: '#1e3a5f',
      accentColor: '#facc15',
      interiorTheme: 'takeaway',
    },
    {
      x: wx(39.8),
      z: wz(45.2),
      yaw: Math.PI * 0.32,
      width: 9.6,
      depth: 8.4,
      shopName: 'Warwick Hardware',
      fasciaColor: '#7f1d1d',
      accentColor: '#f59e0b',
      interiorTheme: 'hardware',
    },
    {
      x: wx(33.2),
      z: wz(52.5),
      yaw: Math.PI * 0.22,
      width: 9.6,
      depth: 8.4,
      shopName: 'Warwick Pharmacy',
      fasciaColor: '#115e59',
      accentColor: '#5eead4',
      interiorTheme: 'pharmacy',
    },
    {
      x: wx(24.6),
      z: wz(57.8),
      yaw: Math.PI * 0.14, // South-west end of curving parade (Subway!)
      width: 9.6,
      depth: 8.4,
      shopName: 'Subway',
      fasciaColor: '#166534',
      accentColor: '#facc15',
      interiorTheme: 'sandwich',
    },
  ];

  for (const s of shops) {
    root.add(buildRetailShop(s, mats, world, destructibles, interiors, bId));

    // High-tier retail loot inside St John's shops!
    if (s.interiorTheme === 'hardware') {
      const axePos = shopLocalToWorld(s, 1.5, 0.34, 1.4);
      loot.spawnLoot({ label: 'Fire Axe', x: axePos.x, z: axePos.z, weapon: 'axe' });
      const xbowPos = shopLocalToWorld(s, -2.0, 0.34, -1.6);
      loot.spawnLoot({ label: 'Compound Crossbow (+8 Bolts)', x: xbowPos.x, z: xbowPos.z, weapon: 'crossbow', arrows: 8 });
      const hatPos = shopLocalToWorld(s, 1.2, 0.28, -1.8);
      loot.spawnLoot({ label: 'Site Hard Hat (+16 Armor)', x: hatPos.x, z: hatPos.z, gearId: 'hard_hat' });
      const hwFuelPos = shopLocalToWorld(s, -0.4, 0.28, 1.6);
      loot.spawnLoot({ label: 'Petrol Jerrycan (+2 Fuel)', x: hwFuelPos.x, z: hwFuelPos.z, fuel: 2 });
    } else if (s.interiorTheme === 'pharmacy') {
      const m1 = shopLocalToWorld(s, 1.0, 0.25, 1.1);
      const m2 = shopLocalToWorld(s, -1.4, 0.25, -1.5);
      loot.spawnLoot({ label: 'Medical Bandages (+2)', x: m1.x, z: m1.z, bandages: 2 });
      loot.spawnLoot({ label: 'Security Stab Vest (+30 Armor)', x: m2.x, z: m2.z, gearId: 'stab_vest' });
    } else if (s.interiorTheme === 'grocery') {
      const f1 = shopLocalToWorld(s, 1.2, 0.25, 1.2);
      const f2 = shopLocalToWorld(s, -1.6, 0.25, -1.5);
      loot.spawnLoot({ label: '12g Shotgun Shells (+6)', x: f1.x, z: f1.z, shells: 6 });
      loot.spawnLoot({ label: 'Canned Food (+2)', x: f2.x, z: f2.z, food: 2 });
    } else if (s.interiorTheme === 'takeaway') {
      const f1 = shopLocalToWorld(s, 1.2, 0.25, 1.2);
      const f2 = shopLocalToWorld(s, -1.6, 0.25, -1.5);
      loot.spawnLoot({ label: 'Padded Work Coat (+21 Armor)', x: f1.x, z: f1.z, gearId: 'hivis_coat' });
      loot.spawnLoot({ label: 'Food Crate (+2)', x: f2.x, z: f2.z, food: 2 });
    } else {
      const f1 = shopLocalToWorld(s, 1.2, 0.25, 1.2);
      const f2 = shopLocalToWorld(s, -1.6, 0.25, -1.5);
      loot.spawnLoot({ label: 'Armoured Biker Trousers (+18 Armor)', x: f1.x, z: f1.z, gearId: 'moto_trousers' });
      loot.spawnLoot({ label: '12g Shotgun Shells (+6)', x: f2.x, z: f2.z, shells: 6 });
    }

    world.buildings.set(bId, {
      id: bId,
      kind: 'shop',
      name: s.shopName,
      street: "St John's",
      housenumber: '',
      shop: s.interiorTheme,
      minCx: Math.floor((s.x - s.width * 0.5) / CELL_SIZE),
      maxCx: Math.ceil((s.x + s.width * 0.5) / CELL_SIZE),
      minCy: Math.floor((s.z - s.depth * 0.5) / CELL_SIZE),
      maxCy: Math.ceil((s.z + s.depth * 0.5) / CELL_SIZE),
      centerX: s.x,
      centerY: s.z,
      roofAlpha: 1,
    });
    bId++;
  }

  // Rear Service Alley Dumpsters (behind Fish Bar & Hardware)
  root.add(createDumpster(wx(34.8), wz(32.5), Math.PI * 0.42));
  root.add(createDumpster(wx(28.5), wz(43.5), Math.PI * 0.28));

  // Perpendicular St John's Service-Road Parking Bay (opposite the shops!) + NE Car Park + Rear Alley Vans!
  const stJohnsCars: [number, number, number, string, CarStyle, string][] = [
    // Red hatchback on #41 St John's driveway (visible right at Paddocks corner in aerial photo!)
    [wx(50.2), wz(11.0), Math.PI * 0.5, '#dc2626', 'hatchback', 'CV19 RED'],
    // Perpendicular parked cars along East side of St John's service road (opposite shops!)
    [wx(64.2), wz(17.5), -Math.PI * 0.5, '#1e293b', 'saloon', 'CV22 BGT'],
    [wx(64.2), wz(21.2), -Math.PI * 0.5, '#475569', 'suv', 'WM19 PLK'],
    [wx(64.2), wz(24.9), -Math.PI * 0.5, '#dc2626', 'hatchback', 'CV69 MNB'],
    [wx(64.2), wz(28.6), -Math.PI * 0.5, '#cbd5e1', 'saloon', 'BX17 QWE'],
    [wx(63.2), wz(33.5), -Math.PI * 0.44, '#334155', 'hatchback', 'VK20 YTR'],
    [wx(57.5), wz(46.0), -Math.PI * 0.35, '#94a3b8', 'suv', 'CV21 ASD'],
    // Rear service alley delivery van & staff car behind shops
    [wx(32.0), wz(36.0), Math.PI * 0.38, '#f1f5f9', 'suv', 'VK68 VAN'],
    [wx(23.5), wz(46.5), Math.PI * 0.22, '#ea580c', 'hatchback', 'CV18 ORG'],
    // North-East Car Park (north of #18-20 terrace!)
    [wx(39.5), wz(-32.5), 0.0, '#1e293b', 'saloon', 'CV20 CP1'],
    [wx(42.8), wz(-32.5), 0.0, '#cbd5e1', 'hatchback', 'WM21 CP2'],
    [wx(46.2), wz(-32.5), 0.0, '#3b5998', 'suv', 'CV19 CP3'],
  ];
  for (const [cx, cz, cyaw, col, style, plate] of stJohnsCars) {
    const carVisuals = createDetailedCar(cx, cz, cyaw, col, style, plate);
    root.add(carVisuals.root);
    destructibles.register({
      name: 'Parked Car',
      material: 'metal',
      maxHp: 110,
      root: carVisuals.root,
      worldCenter: new THREE.Vector3(cx, 0.85, cz),
      footprint: { cx, cz, w: 1.9, d: 4.4, yaw: cyaw },
      wallType: WallType.CAR_HULL,
      drops: { scrap: 5 },
      isCar: true,
      carVisuals,
    });
  }

  // 9. Northern Warwick Railway Embankment (Impassable Northern Boundary)
  const railZ = wz(-43.5);
  const ballastMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.96 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.94 });
  const steelRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.3 });

  const embankment = new THREE.Mesh(new THREE.BoxGeometry(160, 0.65, 6.2), ballastMat);
  embankment.position.set(wx(25), 0.32, railZ);
  embankment.receiveShadow = true;
  root.add(embankment);

  for (let rx = -45; rx <= 95; rx += 1.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 2.5), sleeperMat);
    sleeper.position.set(wx(rx), 0.68, railZ);
    root.add(sleeper);
  }
  for (const rzOff of [-0.75, 0.75]) {
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(160, 0.14, 0.1), steelRailMat);
    railBar.position.set(wx(25), 0.78, railZ + rzOff);
    root.add(railBar);
  }

  // Military/Council concrete roadblocks + traffic cones closing outer St John's exits
  const barrierMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 });
  for (let bx = 55.5; bx <= 64.5; bx += 2.2) {
    const blk = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 0.65), barrierMat);
    blk.position.set(wx(bx), 0.525, wz(-37.5));
    blk.castShadow = true;
    root.add(blk);
  }
  root.add(createTrafficCone(wx(56.0), wz(-35.8)));
  root.add(createTrafficCone(wx(63.5), wz(-35.8)));
  stampOrientedBox(world, wx(60), wz(-37.5), 14.0, 1.2, 0, WallType.BORDER_IMPASSABLE);

  // 8b. Phase C Expansion: St John's House (Jacobean Museum), Wrecked UK Police Checkpoint & Priory Park!
  const stJohnsHouseX = wx(-6);
  const stJohnsHouseZ = wz(105);
  root.add(buildStJohnsHouse(stJohnsHouseX, stJohnsHouseZ, 0.25, mats, world, destructibles, bId));
  world.buildings.set(bId, {
    id: bId,
    kind: 'shop',
    name: "St John's House Museum",
    street: "St John's",
    housenumber: '',
    shop: 'museum',
    minCx: Math.floor((stJohnsHouseX - 8) / CELL_SIZE),
    maxCx: Math.ceil((stJohnsHouseX + 8) / CELL_SIZE),
    minCy: Math.floor((stJohnsHouseZ - 6) / CELL_SIZE),
    maxCy: Math.ceil((stJohnsHouseZ + 6) / CELL_SIZE),
    centerX: stJohnsHouseX,
    centerY: stJohnsHouseZ,
    roofAlpha: 1,
  });
  bId++;

  // High-tier museum & survival supplies inside St John's House
  loot.spawnLoot({ label: 'Museum First-Aid Cache (+2 Bandages)', x: stJohnsHouseX - 2.4, z: stJohnsHouseZ + 0.8, bandages: 2 });
  loot.spawnLoot({ label: 'Petrol Jerrycan (+2 Fuel)', x: stJohnsHouseX + 2.6, z: stJohnsHouseZ - 1.2, fuel: 2 });
  loot.spawnLoot({ label: '12g Shotgun Shells (+6)', x: stJohnsHouseX + 0.4, z: stJohnsHouseZ - 2.2, shells: 6 });

  // Wrecked UK Police Checkpoint on St John's approach to Priory Park
  const checkpointPos = new THREE.Vector3(wx(8), 0, wz(85));
  const { group: policeGroup, blueLight: policeBlueLight } = buildPoliceCheckpoint(
    checkpointPos.x,
    checkpointPos.z,
    0.45,
    root
  );
  void policeGroup;
  stampOrientedBox(world, checkpointPos.x, checkpointPos.z, 2.2, 4.4, 0.45, WallType.CAR_HULL);
  // Tactical Police Supply Crate beside the patrol car!
  loot.spawnLoot({ label: 'Police Tactical Shells (+6 12g)', x: checkpointPos.x - 2.4, z: checkpointPos.z + 2.0, shells: 6 });
  loot.spawnLoot({ label: 'Emergency Petrol Jerrycan (+2 Fuel)', x: checkpointPos.x - 1.5, z: checkpointPos.z + 3.2, fuel: 2 });
  loot.spawnLoot({ label: 'Crossbow Bolts (+8)', x: checkpointPos.x + 2.6, z: checkpointPos.z - 1.8, arrows: 8 });
  root.add(createStreetNameSign(wx(14.5), wz(78.5), 0.65, "St John's House"));
  root.add(createStreetNameSign(wx(-9.0), wz(85.0), -0.35, 'Priory Park'));

  // Priory Park woodland benches & streetlamp
  root.add(createParkBench(wx(-16.5), wz(83.5), 0.35));
  root.add(createParkBench(wx(-22.5), wz(89.5), -0.9));
  root.add(createStreetlamp(wx(11.5), wz(81.0), -0.6, streetlampLights));
  root.add(createStreetlamp(wx(-3.5), wz(93.5), 0.4, streetlampLights));

  // South-west perimeter roadblock moved down past St John's House & Priory Park
  for (let bz = 94.0; bz <= 102.0; bz += 2.2) {
    const blk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 1.7), barrierMat);
    blk.position.set(wx(-21.5), 0.525, wz(bz));
    blk.castShadow = true;
    root.add(blk);
  }
  root.add(createTrafficCone(wx(-19.5), wz(94.8)));
  root.add(createTrafficCone(wx(-19.5), wz(101.2)));
  stampOrientedBox(world, wx(-21.5), wz(98.0), 1.4, 12.0, 0, WallType.BORDER_IMPASSABLE);

  // 10. Lush British Woodland Tree-Line ringing The Paddocks, St John's Verge & Railway!
  const treeRing: [number, number, number][] = [
    [-34, -22, 1.35], [-26, -27, 1.5], [-18, -30, 1.6], [-10, -32, 1.45],
    [-2, -33, 1.65], [6, -34, 1.5], [14, -34, 1.4], [22, -32, 1.6],
    [30, -28, 1.5], [34, -36, 1.6],
    [-30, -33, 1.7], [-14, -38, 1.8], [2, -39, 1.75], [18, -38, 1.8],
    [-38, -12, 1.5], [-39, -2, 1.6], [-38, 8, 1.5], [-36, 18, 1.45], [-32, 27, 1.55],
    [-22, 36, 1.55], [-10, 41, 1.6], [2, 36, 1.5], [12, 34, 1.55],
    [22.0, -11.5, 1.15],
    // Leafy verge along East side of St John's service road (opposite shops!)
    [71, -24, 1.55], [71, -12, 1.5], [71, 6, 1.6], [71, 22, 1.55], [68, 38, 1.6],
    [60, 56, 1.55], [48, 69, 1.6], [34, 77, 1.55],
    [52, -48, 1.6], [70, -48, 1.65],
    // Priory Park mature British oak woodland & St John's House grounds!
    [-14, 74, 1.65], [-22, 76, 1.75], [-29, 80, 1.8], [-30, 89, 1.7],
    [-28, 99, 1.65], [-18, 92, 1.55], [-24, 85, 1.5], [-12, 80, 1.45],
    [16, 94, 1.6], [8, 104, 1.7], [-18, 112, 1.65], [2, 114, 1.7],
  ];
  for (const [tx, tz, sc] of treeRing) {
    root.add(createLeafyTree(wx(tx), wz(tz), sc, rand, mats));
  }

  // Outer perimeter collision bounds around the expanded Paddocks + Curved St John's + Railway slice
  const pad = 4;
  for (let gz = 0; gz < heightCells; gz++) {
    for (let gx = 0; gx < widthCells; gx++) {
      if (
        gx < pad ||
        gz < pad ||
        gx >= widthCells - pad ||
        gz >= heightCells - pad ||
        gx < Math.floor(wx(-34) / CELL_SIZE) ||
        gx > Math.floor(wx(69) / CELL_SIZE) ||
        gz < Math.floor(wz(-39) / CELL_SIZE) ||
        gz > Math.floor(wz(116) / CELL_SIZE)
      ) {
        world.wallLayer[gz * widthCells + gx] = WallType.BORDER_IMPASSABLE;
        world.hpLayer[gz * widthCells + gx] = 255;
      }
    }
  }

  // Register deterministic seeded zombie spawn points (indoor sleepers + night prowlers)
  zombies.seedPaddocksSpawns();

  // Spawn right on the south branch of The Paddocks (matching Image 1: 3 The Paddocks Street View!)
  world.spawnPoint = { x: wx(-10.0), y: wz(15.5) };

  scene.add(root);

  return {
    world,
    materials: mats,
    root,
    initialYaw: -0.36, // Looking NNE across turning circle, island + streetlamp on right, houses straight ahead!
    particles,
    destructibles,
    loot,
    zombies,
    barricades,
    interiors,
    decoys,
    projectiles,
    weather,
    traps,
    radio,
    policeBlueLight,
    checkpointPos,
    streetlampLights,
  };
}
