import * as THREE from 'three';
import { DestructibleManager } from '../gameplay/destruction';
import { InteriorRegistry } from '../gameplay/interiors';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { PaddocksMaterials } from './paddocksMaterials';

export type WallStyle = 'brickRed' | 'brickWarm' | 'whiteRender' | 'darkCladding';

export interface HouseSpec {
  x: number;
  z: number;
  yaw: number; // rotation.y: local +Z faces the street!
  width: number;
  depth: number;
  lowerLeft: WallStyle;
  upperLeft: WallStyle;
  lowerRight?: WallStyle;
  upperRight?: WallStyle;
  roof: 'brown' | 'slate';
  frontGable?: 'none' | 'left' | 'right' | 'center';
  frontGableStyle?: WallStyle;
  garage?: 'none' | 'left' | 'right';
  solarPanels?: boolean;
  chimney?: boolean;
  isHome?: boolean;
}

function getWallMat(mats: PaddocksMaterials, style: WallStyle): THREE.MeshStandardMaterial {
  switch (style) {
    case 'brickRed':
      return mats.brickRed;
    case 'brickWarm':
      return mats.brickWarm;
    case 'whiteRender':
      return mats.whiteRender;
    case 'darkCladding':
      return mats.darkCladding;
  }
}

export function localToWorldPos(
  spec: HouseSpec,
  lx: number,
  ly: number,
  lz: number
): THREE.Vector3 {
  const cos = Math.cos(spec.yaw);
  const sin = Math.sin(spec.yaw);
  return new THREE.Vector3(
    spec.x + lx * cos + lz * sin,
    ly,
    spec.z - lx * sin + lz * cos
  );
}

function createPitchedRoofPrism(
  widthX: number,
  depthZ: number,
  ridgeH: number,
  roofMat: THREE.Material,
  gableMat: THREE.Material,
  ridgeAlongX = true
): THREE.Group {
  const group = new THREE.Group();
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

  const tri = (
    pos: number[], norm: number[], uv: number[], idx: number[],
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number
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
    const uSpan = widthX * 0.4;
    const vSpan = Math.hypot(hd, ridgeH) * 0.4;
    tri(sPos, sNorm, sUv, sIdx, -hw, 0, hd, hw, 0, hd, hw, ridgeH, 0, 0, 0, uSpan, 0, uSpan, vSpan);
    tri(sPos, sNorm, sUv, sIdx, -hw, 0, hd, hw, ridgeH, 0, -hw, ridgeH, 0, 0, 0, uSpan, vSpan, 0, vSpan);
    tri(sPos, sNorm, sUv, sIdx, hw, 0, -hd, -hw, 0, -hd, -hw, ridgeH, 0, 0, 0, uSpan, 0, uSpan, vSpan);
    tri(sPos, sNorm, sUv, sIdx, hw, 0, -hd, -hw, ridgeH, 0, hw, ridgeH, 0, 0, 0, uSpan, vSpan, 0, vSpan);
    tri(gPos, gNorm, gUv, gIdx, -hw + 0.15, 0, -hd + 0.15, -hw + 0.15, 0, hd - 0.15, -hw + 0.15, ridgeH, 0, 0, 0, 1, 0, 0.5, 1);
    tri(gPos, gNorm, gUv, gIdx, hw - 0.15, 0, hd - 0.15, hw - 0.15, 0, -hd + 0.15, hw - 0.15, ridgeH, 0, 0, 0, 1, 0, 0.5, 1);
  } else {
    const uSpan = depthZ * 0.4;
    const vSpan = Math.hypot(hw, ridgeH) * 0.4;
    tri(sPos, sNorm, sUv, sIdx, hw, 0, hd, hw, 0, -hd, 0, ridgeH, -hd, 0, 0, uSpan, 0, uSpan, vSpan);
    tri(sPos, sNorm, sUv, sIdx, hw, 0, hd, 0, ridgeH, -hd, 0, ridgeH, hd, 0, 0, uSpan, vSpan, 0, vSpan);
    tri(sPos, sNorm, sUv, sIdx, -hw, 0, -hd, -hw, 0, hd, 0, ridgeH, hd, 0, 0, uSpan, 0, uSpan, vSpan);
    tri(sPos, sNorm, sUv, sIdx, -hw, 0, -hd, 0, ridgeH, hd, 0, ridgeH, -hd, 0, 0, uSpan, vSpan, 0, vSpan);
    tri(gPos, gNorm, gUv, gIdx, -hw + 0.12, 0, hd - 0.12, hw - 0.12, 0, hd - 0.12, 0, ridgeH, hd - 0.12, 0, 0, 1, 0, 0.5, 1);
    tri(gPos, gNorm, gUv, gIdx, hw - 0.12, 0, -hd + 0.12, -hw + 0.12, 0, -hd + 0.12, 0, ridgeH, -hd + 0.12, 0, 0, 1, 0, 0.5, 1);
  }

  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  sGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sNorm, 3));
  sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  sGeo.setIndex(sIdx);
  const sMesh = new THREE.Mesh(sGeo, roofMat);
  sMesh.castShadow = true;
  sMesh.receiveShadow = true;
  group.add(sMesh);

  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gGeo.setAttribute('normal', new THREE.Float32BufferAttribute(gNorm, 3));
  gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
  gGeo.setIndex(gIdx);
  const gMesh = new THREE.Mesh(gGeo, gableMat);
  gMesh.castShadow = true;
  gMesh.receiveShadow = true;
  group.add(gMesh);

  return group;
}

function stampRoofInterior(world: World, spec: HouseSpec, buildingId: number): void {
  const cos = Math.cos(spec.yaw);
  const sin = Math.sin(spec.yaw);
  const radius = Math.hypot(spec.width * 0.5, spec.depth * 0.5) + 0.5;
  const minGx = Math.max(0, Math.floor((spec.x - radius) / CELL_SIZE));
  const maxGx = Math.min(world.widthCells - 1, Math.ceil((spec.x + radius) / CELL_SIZE));
  const minGz = Math.max(0, Math.floor((spec.z - radius) / CELL_SIZE));
  const maxGz = Math.min(world.heightCells - 1, Math.ceil((spec.z + radius) / CELL_SIZE));

  for (let gz = minGz; gz <= maxGz; gz++) {
    const wz = (gz + 0.5) * CELL_SIZE;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const wx = (gx + 0.5) * CELL_SIZE;
      const dx = wx - spec.x;
      const dz = wz - spec.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= spec.width * 0.5 && Math.abs(lz) <= spec.depth * 0.5) {
        const idx = gz * world.widthCells + gx;
        world.roofLayer[idx] = buildingId;
        world.groundLayer[idx] = GroundType.FLOOR_WOOD;
      }
    }
  }
}

export function buildBritishHouse(
  spec: HouseSpec,
  mats: PaddocksMaterials,
  world: World,
  destructibles: DestructibleManager,
  interiors: InteriorRegistry,
  buildingId: number
): THREE.Group {
  const house = new THREE.Group();
  const w = spec.width;
  const d = spec.depth;
  const hLower = 2.65;
  const hUpper = 2.45;
  const floor2Y = hLower + 0.08; // 2.73m walkable second floor
  const eaveY = hLower + hUpper; // 5.1m
  const wallT = 0.28;
  const halfW = w * 0.5;
  const halfD = d * 0.5;

  stampRoofInterior(world, spec, buildingId);

  // Interior materials
  const floorMat = new THREE.MeshStandardMaterial({ color: '#7c5a3c', roughness: 0.85 });
  const carpetMat = new THREE.MeshStandardMaterial({ color: '#8f897e', roughness: 0.95 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: '#dcd6cb', roughness: 0.92 });
  const woodFurnMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#452b17', roughness: 0.85 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
  const rugMat = new THREE.MeshStandardMaterial({
    color: spec.isHome ? '#7c3a2d' : '#3b4d5e',
    roughness: 0.96,
  });
  const duvetMat = new THREE.MeshStandardMaterial({
    color: spec.isHome ? '#2b4c7e' : '#4a6050',
    roughness: 0.9,
  });
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.92 });
  const fridgeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.3,
    metalness: 0.25,
  });
  const glassPaneMat = new THREE.MeshStandardMaterial({
    color: '#6ca6cd',
    roughness: 0.12,
    metalness: 0.5,
    transparent: true,
    opacity: 0.44,
  });

  // 1. Ground Floor Slab
  const floor1 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.1, d - 0.1), floorMat);
  floor1.position.y = 0.05;
  floor1.receiveShadow = true;
  house.add(floor1);

  // 2. Modular Ground-Floor Front Wall (+Z)
  const numBays = w >= 12 ? 4 : w >= 9 ? 3 : 2;
  const bayW = w / numBays;
  const doorBayIdx = Math.floor(numBays / 2);

  for (let i = 0; i < numBays; i++) {
    const bx = -halfW + bayW * (i + 0.5);
    const isRightHalf = bx >= 0;
    const lowerStyle = isRightHalf && spec.lowerRight ? spec.lowerRight : spec.lowerLeft;
    const wMat = getWallMat(mats, lowerStyle);

    if (i === doorBayIdx) {
      const doorW = 1.15;
      const doorH = 2.18;
      const pierW = Math.max(0.2, (bayW - doorW) * 0.5);

      const leftPier = new THREE.Mesh(new THREE.BoxGeometry(pierW, hLower, wallT), wMat);
      leftPier.position.set(bx - doorW * 0.5 - pierW * 0.5, hLower * 0.5, halfD - wallT * 0.5);
      leftPier.castShadow = true;
      leftPier.receiveShadow = true;
      house.add(leftPier);

      const rightPier = new THREE.Mesh(new THREE.BoxGeometry(pierW, hLower, wallT), wMat);
      rightPier.position.set(bx + doorW * 0.5 + pierW * 0.5, hLower * 0.5, halfD - wallT * 0.5);
      rightPier.castShadow = true;
      rightPier.receiveShadow = true;
      house.add(rightPier);

      const header = new THREE.Mesh(new THREE.BoxGeometry(doorW, hLower - doorH, wallT), wMat);
      header.position.set(bx, doorH + (hLower - doorH) * 0.5, halfD - wallT * 0.5);
      header.castShadow = true;
      house.add(header);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.72), mats.whiteUpvc);
      canopy.position.set(bx, doorH + 0.18, halfD + 0.3);
      canopy.castShadow = true;
      house.add(canopy);

      // Warm glowing porch lantern on Home House so you can spot your safehouse at night!
      if (spec.isHome) {
        const lantern = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.24, 0.16),
          new THREE.MeshBasicMaterial({ color: '#fde68a' })
        );
        lantern.position.set(bx + 0.65, doorH - 0.12, halfD + 0.14);
        house.add(lantern);
        const porchLight = new THREE.PointLight('#fbbf24', 9, 13, 1.6);
        porchLight.position.set(bx + 0.65, doorH - 0.2, halfD + 0.45);
        house.add(porchLight);
      }

      const lpPos = localToWorldPos(spec, bx - doorW * 0.5 - pierW * 0.5, 1.2, halfD - wallT * 0.5);
      destructibles.register({
        name: 'Brick Wall',
        material: 'brick',
        maxHp: 150,
        root: leftPier,
        worldCenter: lpPos,
        footprint: { cx: lpPos.x, cz: lpPos.z, w: pierW + 0.1, d: wallT + 0.25, yaw: spec.yaw },
        wallType: WallType.BRICK_WALL,
      });

      const rpPos = localToWorldPos(spec, bx + doorW * 0.5 + pierW * 0.5, 1.2, halfD - wallT * 0.5);
      destructibles.register({
        name: 'Brick Wall',
        material: 'brick',
        maxHp: 150,
        root: rightPier,
        worldCenter: rpPos,
        footprint: { cx: rpPos.x, cz: rpPos.z, w: pierW + 0.1, d: wallT + 0.25, yaw: spec.yaw },
        wallType: WallType.BRICK_WALL,
      });

      // Hinged Front Door
      const doorPivot = new THREE.Group();
      doorPivot.position.set(bx - doorW * 0.5 + 0.04, 0, halfD - wallT * 0.5);
      const doorLeaf = new THREE.Mesh(
        new THREE.BoxGeometry(doorW - 0.08, doorH - 0.04, 0.09),
        mats.darkTrim
      );
      doorLeaf.position.set((doorW - 0.08) * 0.5, (doorH - 0.04) * 0.5 + 0.04, 0);
      doorLeaf.castShadow = true;
      doorPivot.add(doorLeaf);

      const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 0.11), glassPaneMat);
      doorGlass.position.set((doorW - 0.08) * 0.5, 1.48, 0);
      doorPivot.add(doorGlass);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.16), mats.whiteUpvc);
      handle.position.set(doorW - 0.2, 1.05, 0);
      doorPivot.add(handle);
      house.add(doorPivot);

      const doorCenter = localToWorldPos(spec, bx, 1.1, halfD - wallT * 0.5);
      const doorTarget = destructibles.register({
        name: 'Front Door',
        material: 'wood',
        maxHp: 75,
        root: doorPivot,
        worldCenter: doorCenter,
        footprint: { cx: doorCenter.x, cz: doorCenter.z, w: doorW, d: wallT + 0.25, yaw: spec.yaw },
        wallType: WallType.DOOR_CLOSED,
        drops: { wood: 3 },
        isDoor: true,
        doorPivot,
      });

      interiors.registerSocket({
        kind: 'door',
        position: localToWorldPos(spec, bx, 1.1, halfD - wallT - 0.08),
        yaw: spec.yaw,
        width: doorW + 0.12,
        height: doorH,
        doorDestructibleId: doorTarget.id,
      });
    } else if (
      (spec.garage === 'left' && i === 0) ||
      (spec.garage === 'right' && i === numBays - 1)
    ) {
      const gW = Math.min(2.45, bayW - 0.4);
      const gH = 2.2;
      const pierW = (bayW - gW) * 0.5;

      const leftP = new THREE.Mesh(new THREE.BoxGeometry(pierW, hLower, wallT), wMat);
      leftP.position.set(bx - gW * 0.5 - pierW * 0.5, hLower * 0.5, halfD - wallT * 0.5);
      house.add(leftP);

      const rightP = new THREE.Mesh(new THREE.BoxGeometry(pierW, hLower, wallT), wMat);
      rightP.position.set(bx + gW * 0.5 + pierW * 0.5, hLower * 0.5, halfD - wallT * 0.5);
      house.add(rightP);

      const header = new THREE.Mesh(new THREE.BoxGeometry(gW, hLower - gH, wallT), wMat);
      header.position.set(bx, gH + (hLower - gH) * 0.5, halfD - wallT * 0.5);
      house.add(header);

      const garageDoor = new THREE.Group();
      garageDoor.position.set(bx, 0, halfD - wallT * 0.5);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(gW, gH, 0.1), mats.whiteRender);
      panel.position.y = gH * 0.5;
      panel.castShadow = true;
      garageDoor.add(panel);
      for (let ry = 0.4; ry < 2.0; ry += 0.36) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(gW - 0.08, 0.025, 0.12), mats.kerb);
        rib.position.y = ry;
        garageDoor.add(rib);
      }
      house.add(garageDoor);

      const gCenter = localToWorldPos(spec, bx, 1.1, halfD - wallT * 0.5);
      destructibles.register({
        name: 'Garage Door',
        material: 'wood',
        maxHp: 100,
        root: garageDoor,
        worldCenter: gCenter,
        footprint: { cx: gCenter.x, cz: gCenter.z, w: bayW - 0.2, d: wallT + 0.25, yaw: spec.yaw },
        wallType: WallType.DOOR_CLOSED,
        drops: { wood: 4, scrap: 2 },
      });
    } else {
      const winW = Math.min(1.85, bayW - 0.65);
      const winH = 1.22;
      const sillY = 0.92;
      const pierW = (bayW - winW) * 0.5;

      const wallPanel = new THREE.Group();
      const sillWall = new THREE.Mesh(new THREE.BoxGeometry(bayW, sillY, wallT), wMat);
      sillWall.position.set(bx, sillY * 0.5, halfD - wallT * 0.5);
      sillWall.castShadow = true;
      sillWall.receiveShadow = true;
      wallPanel.add(sillWall);

      const headH = hLower - (sillY + winH);
      const headWall = new THREE.Mesh(new THREE.BoxGeometry(bayW, headH, wallT), wMat);
      headWall.position.set(bx, sillY + winH + headH * 0.5, halfD - wallT * 0.5);
      headWall.castShadow = true;
      wallPanel.add(headWall);

      const lp = new THREE.Mesh(new THREE.BoxGeometry(pierW, winH, wallT), wMat);
      lp.position.set(bx - winW * 0.5 - pierW * 0.5, sillY + winH * 0.5, halfD - wallT * 0.5);
      wallPanel.add(lp);

      const rp = new THREE.Mesh(new THREE.BoxGeometry(pierW, winH, wallT), wMat);
      rp.position.set(bx + winW * 0.5 + pierW * 0.5, sillY + winH * 0.5, halfD - wallT * 0.5);
      wallPanel.add(rp);

      const sillStone = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, 0.08, wallT + 0.1), mats.kerb);
      sillStone.position.set(bx, sillY, halfD - wallT * 0.5 + 0.04);
      wallPanel.add(sillStone);

      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.08, 0.12), mats.whiteUpvc);
      frameTop.position.set(bx, sillY + winH - 0.04, halfD - wallT * 0.5);
      wallPanel.add(frameTop);

      const frameBot = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.08, 0.12), mats.whiteUpvc);
      frameBot.position.set(bx, sillY + 0.04, halfD - wallT * 0.5);
      wallPanel.add(frameBot);
      house.add(wallPanel);

      const wallCenter = localToWorldPos(spec, bx, 1.2, halfD - wallT * 0.5);
      destructibles.register({
        name: 'Brick Wall',
        material: 'brick',
        maxHp: 150,
        root: wallPanel,
        worldCenter: wallCenter,
        footprint: { cx: wallCenter.x, cz: wallCenter.z, w: bayW, d: wallT + 0.25, yaw: spec.yaw },
        wallType: WallType.BRICK_WALL,
        drops: { scrap: 1 },
      });

      const glassGroup = new THREE.Group();
      const glassPane = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.12, winH - 0.14, 0.04), glassPaneMat);
      glassPane.position.set(bx, sillY + winH * 0.5, halfD - wallT * 0.5);
      glassGroup.add(glassPane);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH - 0.14, 0.06), mats.whiteUpvc);
      mullion.position.set(bx, sillY + winH * 0.5, halfD - wallT * 0.5);
      glassGroup.add(mullion);
      house.add(glassGroup);

      destructibles.register({
        name: 'Window Glass',
        material: 'glass',
        maxHp: 35,
        root: glassGroup,
        worldCenter: localToWorldPos(spec, bx, sillY + winH * 0.5, halfD - wallT * 0.5),
      });

      interiors.registerSocket({
        kind: 'window',
        position: localToWorldPos(spec, bx, sillY + winH * 0.5, halfD - wallT - 0.04),
        yaw: spec.yaw,
        width: winW + 0.12,
        height: winH + 0.08,
      });
    }
  }

  // 3. Modular Ground-Floor Side & Back Brick Walls
  const addBrickSegments = (
    count: number,
    length: number,
    isAlongX: boolean,
    fixedCoord: number,
    style: WallStyle
  ) => {
    const segLen = length / count;
    const mat = getWallMat(mats, style);
    for (let i = 0; i < count; i++) {
      const offset = -length * 0.5 + segLen * (i + 0.5);
      const lx = isAlongX ? offset : fixedCoord;
      const lz = isAlongX ? fixedCoord : offset;
      const segW = isAlongX ? segLen : wallT;
      const segD = isAlongX ? wallT : segLen;

      const segMesh = new THREE.Mesh(new THREE.BoxGeometry(segW, hLower, segD), mat);
      segMesh.position.set(lx, hLower * 0.5, lz);
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      house.add(segMesh);

      const center = localToWorldPos(spec, lx, 1.2, lz);
      destructibles.register({
        name: 'Brick Wall',
        material: 'brick',
        maxHp: 150,
        root: segMesh,
        worldCenter: center,
        footprint: { cx: center.x, cz: center.z, w: segW + 0.12, d: segD + 0.12, yaw: spec.yaw },
        wallType: WallType.BRICK_WALL,
        drops: { scrap: 1 },
      });
    }
  };

  addBrickSegments(3, w, true, -halfD + wallT * 0.5, spec.lowerLeft);
  addBrickSegments(2, d - wallT * 2, false, -halfW + wallT * 0.5, spec.lowerLeft);
  addBrickSegments(2, d - wallT * 2, false, halfW - wallT * 0.5, spec.lowerRight ?? spec.lowerLeft);

  // 4. Dedicated Wall Separating Garage from Living Room!
  if (spec.garage === 'left' || spec.garage === 'right') {
    const gWallX = spec.garage === 'left' ? -halfW + bayW : halfW - bayW;
    // Front solid section separating garage from living room (leaves a 1.3m passage near the back)
    const gWallLen = d - wallT * 2 - 1.5;
    const gWallZ = halfD - wallT - gWallLen * 0.5;
    const garagePartition = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, hLower, gWallLen),
      plasterMat
    );
    garagePartition.position.set(gWallX, hLower * 0.5, gWallZ);
    garagePartition.castShadow = true;
    garagePartition.receiveShadow = true;
    house.add(garagePartition);

    const gCenter = localToWorldPos(spec, gWallX, 1.2, gWallZ);
    destructibles.register({
      name: 'Garage Partition Wall',
      material: 'wood',
      maxHp: 70,
      root: garagePartition,
      worldCenter: gCenter,
      footprint: { cx: gCenter.x, cz: gCenter.z, w: 0.3, d: gWallLen, yaw: spec.yaw },
      wallType: WallType.INTERIOR_WALL,
      drops: { wood: 3 },
    });
  }

  // 5. Living Room Furniture (placed cleanly in the open Living Room opposite the garage!)
  const livingSide = spec.garage === 'left' ? 1 : -1;
  const livingX = livingSide * (halfW - bayW * 0.55);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.02, 2.0), rugMat);
  rug.position.set(livingX, 0.11, 1.55);
  rug.receiveShadow = true;
  house.add(rug);

  // Destructible Sofa (+2 Wood)
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(livingX, 0.1, 0.85);
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.44, 0.82), sofaMat);
  sofaBase.position.y = 0.22;
  sofaBase.castShadow = true;
  sofaGroup.add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.45, 0.2), sofaMat);
  sofaBack.position.set(0, 0.58, -0.32);
  sofaGroup.add(sofaBack);
  house.add(sofaGroup);
  destructibles.register({
    name: 'Living Room Sofa',
    material: 'wood',
    maxHp: 45,
    root: sofaGroup,
    worldCenter: localToWorldPos(spec, livingX, 0.5, 0.85),
    drops: { wood: 2 },
  });

  // Destructible Coffee Table (+2 Wood)
  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.6), woodFurnMat);
  coffeeTable.position.set(livingX, 0.31, 1.9);
  coffeeTable.castShadow = true;
  house.add(coffeeTable);
  destructibles.register({
    name: 'Coffee Table',
    material: 'wood',
    maxHp: 35,
    root: coffeeTable,
    worldCenter: localToWorldPos(spec, livingX, 0.35, 1.9),
    drops: { wood: 2 },
  });

  // 6. Kitchen & Dining Area (Back of ground floor) — ALL Destructible for Wood & Metal!
  const kitchenX = livingX;
  const kitchenGroup = new THREE.Group();
  kitchenGroup.position.set(kitchenX, 0.1, -halfD + 0.65);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 0.64), mats.whiteRender);
  counter.position.y = 0.44;
  kitchenGroup.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.06, 0.68), darkWoodMat);
  counterTop.position.y = 0.9;
  kitchenGroup.add(counterTop);
  house.add(kitchenGroup);
  destructibles.register({
    name: 'Kitchen Cabinets',
    material: 'wood',
    maxHp: 65,
    root: kitchenGroup,
    worldCenter: localToWorldPos(spec, kitchenX, 0.55, -halfD + 0.65),
    drops: { wood: 3, scrap: 2 },
  });

  const fridgeX = livingSide * (halfW - 0.72);
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.72, 0.68), fridgeMat);
  fridge.position.set(fridgeX, 0.96, -halfD + 1.55);
  fridge.castShadow = true;
  house.add(fridge);
  destructibles.register({
    name: 'Fridge',
    material: 'metal',
    maxHp: 75,
    root: fridge,
    worldCenter: localToWorldPos(spec, fridgeX, 0.96, -halfD + 1.55),
    drops: { scrap: 4 },
  });

  // Destructible Dining Table (+3 Wood) + 2 Dining Chairs (+1 Wood each)
  const diningX = -livingSide * 1.4;
  const diningZ = -halfD + 1.55;
  const tableGroup = new THREE.Group();
  tableGroup.position.set(diningX, 0.1, diningZ);
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.07, 0.92), woodFurnMat);
  tTop.position.y = 0.74;
  tTop.castShadow = true;
  tableGroup.add(tTop);
  for (const [lx, lz] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), darkWoodMat);
    leg.position.set(lx, 0.36, lz);
    tableGroup.add(leg);
  }
  house.add(tableGroup);
  destructibles.register({
    name: 'Dining Table',
    material: 'wood',
    maxHp: 45,
    root: tableGroup,
    worldCenter: localToWorldPos(spec, diningX, 0.5, diningZ),
    drops: { wood: 3 },
  });

  for (const czOff of [-0.72, 0.72]) {
    const chair = new THREE.Group();
    chair.position.set(diningX, 0.1, diningZ + czOff);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.44), woodFurnMat);
    seat.position.y = 0.46;
    chair.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.06), darkWoodMat);
    back.position.set(0, 0.7, czOff > 0 ? 0.19 : -0.19);
    chair.add(back);
    const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), darkWoodMat);
    cLeg.position.y = 0.22;
    chair.add(cLeg);
    house.add(chair);
    destructibles.register({
      name: 'Dining Chair',
      material: 'wood',
      maxHp: 22,
      root: chair,
      worldCenter: localToWorldPos(spec, diningX, 0.45, diningZ + czOff),
      drops: { wood: 1 },
    });
  }

  // 7. Wooden Staircase rising from Ground Hallway to Second Floor!
  const stairX = -livingSide * 0.45;
  const stairW = 1.15;
  const stairZBottom = 1.65;
  const stairZTop = -1.35;
  const stepCount = 12;
  const stairGroup = new THREE.Group();
  for (let s = 0; s < stepCount; s++) {
    const t = (s + 0.5) / stepCount;
    const sy = 0.1 + t * (floor2Y - 0.1);
    const sz = stairZBottom + t * (stairZTop - stairZBottom);
    const stepMesh = new THREE.Mesh(
      new THREE.BoxGeometry(stairW, 0.22, (stairZBottom - stairZTop) / stepCount + 0.06),
      woodFurnMat
    );
    stepMesh.position.set(stairX, sy - 0.11, sz);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    stairGroup.add(stepMesh);
  }
  // Wooden handrail along outer stair edge
  const railLen = Math.hypot(stairZBottom - stairZTop, floor2Y - 0.1);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, railLen), darkWoodMat);
  rail.position.set(
    stairX + stairW * 0.5,
    0.95 + (floor2Y - 0.1) * 0.5,
    (stairZBottom + stairZTop) * 0.5
  );
  rail.rotation.x = Math.atan2(floor2Y - 0.1, stairZBottom - stairZTop);
  stairGroup.add(rail);
  house.add(stairGroup);

  // Register 2nd-floor walkable zone & staircase ramp
  interiors.registerUpperFloor({
    houseX: spec.x,
    houseZ: spec.z,
    yaw: spec.yaw,
    halfW,
    halfD,
    floorY: floor2Y,
    stairX,
    stairHalfW: stairW * 0.52,
    stairZBottom,
    stairZTop,
  });

  // 8. Second Floor Slab with Open Stairwell Cutout!
  const sMinX = stairX - stairW * 0.55;
  const sMaxX = stairX + stairW * 0.55;
  const sMinZ = stairZTop - 0.15;
  const sMaxZ = stairZBottom + 0.15;
  const addFloor2Rect = (x0: number, x1: number, z0: number, z1: number) => {
    const rw = x1 - x0;
    const rd = z1 - z0;
    if (rw <= 0.05 || rd <= 0.05) return;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, rd), carpetMat);
    slab.position.set((x0 + x1) * 0.5, hLower + 0.01, (z0 + z1) * 0.5);
    slab.receiveShadow = true;
    house.add(slab);
  };
  addFloor2Rect(-halfW + 0.15, sMinX, -halfD + 0.15, halfD - 0.15); // Left of stairwell
  addFloor2Rect(sMaxX, halfW - 0.15, -halfD + 0.15, halfD - 0.15);  // Right of stairwell
  addFloor2Rect(sMinX, sMaxX, -halfD + 0.15, sMinZ);                // Back landing behind stairs
  addFloor2Rect(sMinX, sMaxX, sMaxZ, halfD - 0.15);                 // Front hallway above entrance

  // Upstairs ceiling
  const ceiling2 = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), plasterMat);
  ceiling2.rotation.x = Math.PI / 2;
  ceiling2.position.y = eaveY - 0.02;
  house.add(ceiling2);

  // 9. Hollow Second-Floor Exterior Walls (with real see-through breakable 2nd-floor windows!)
  // Back, Left, Right upper walls
  const backUpper = new THREE.Mesh(
    new THREE.BoxGeometry(w, hUpper, wallT),
    getWallMat(mats, spec.upperLeft)
  );
  backUpper.position.set(0, hLower + hUpper * 0.5, -halfD + wallT * 0.5);
  backUpper.castShadow = true;
  house.add(backUpper);

  const leftUpper = new THREE.Mesh(
    new THREE.BoxGeometry(wallT, hUpper, d - wallT * 2),
    getWallMat(mats, spec.upperLeft)
  );
  leftUpper.position.set(-halfW + wallT * 0.5, hLower + hUpper * 0.5, 0);
  leftUpper.castShadow = true;
  house.add(leftUpper);

  const rightUpper = new THREE.Mesh(
    new THREE.BoxGeometry(wallT, hUpper, d - wallT * 2),
    getWallMat(mats, spec.upperRight ?? spec.upperLeft)
  );
  rightUpper.position.set(halfW - wallT * 0.5, hLower + hUpper * 0.5, 0);
  rightUpper.castShadow = true;
  house.add(rightUpper);

  // Front upper wall with real open window bays (look down onto The Paddocks from upstairs!)
  for (let i = 0; i < numBays; i++) {
    const bx = -halfW + bayW * (i + 0.5);
    const isRightHalf = bx >= 0;
    const uStyle = isRightHalf && spec.upperRight ? spec.upperRight : spec.upperLeft;
    const uMat = getWallMat(mats, uStyle);

    const winW = Math.min(1.75, bayW - 0.65);
    const winH = 1.18;
    const sillY = hLower + 0.78;
    const pierW = (bayW - winW) * 0.5;

    const uSill = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.78, wallT), uMat);
    uSill.position.set(bx, hLower + 0.39, halfD - wallT * 0.5);
    uSill.castShadow = true;
    house.add(uSill);

    const uHeadH = eaveY - (sillY + winH);
    const uHead = new THREE.Mesh(new THREE.BoxGeometry(bayW, uHeadH, wallT), uMat);
    uHead.position.set(bx, sillY + winH + uHeadH * 0.5, halfD - wallT * 0.5);
    house.add(uHead);

    const ulp = new THREE.Mesh(new THREE.BoxGeometry(pierW, winH, wallT), uMat);
    ulp.position.set(bx - winW * 0.5 - pierW * 0.5, sillY + winH * 0.5, halfD - wallT * 0.5);
    house.add(ulp);

    const urp = new THREE.Mesh(new THREE.BoxGeometry(pierW, winH, wallT), uMat);
    urp.position.set(bx + winW * 0.5 + pierW * 0.5, sillY + winH * 0.5, halfD - wallT * 0.5);
    house.add(urp);

    const sillStone = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, 0.08, wallT + 0.1), mats.kerb);
    sillStone.position.set(bx, sillY, halfD - wallT * 0.5 + 0.04);
    house.add(sillStone);

    // Breakable 2nd-floor Window Glass
    const uGlassGroup = new THREE.Group();
    const uGlass = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.1, winH - 0.1, 0.04), glassPaneMat);
    uGlass.position.set(bx, sillY + winH * 0.5, halfD - wallT * 0.5);
    uGlassGroup.add(uGlass);
    const uMullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH - 0.1, 0.06), mats.whiteUpvc);
    uMullion.position.set(bx, sillY + winH * 0.5, halfD - wallT * 0.5);
    uGlassGroup.add(uMullion);
    house.add(uGlassGroup);

    destructibles.register({
      name: 'Upstairs Window Glass',
      material: 'glass',
      maxHp: 35,
      root: uGlassGroup,
      worldCenter: localToWorldPos(spec, bx, sillY + winH * 0.5, halfD - wallT * 0.5),
    });

    interiors.registerSocket({
      kind: 'window',
      position: localToWorldPos(spec, bx, sillY + winH * 0.5, halfD - wallT - 0.04),
      yaw: spec.yaw,
      width: winW + 0.12,
      height: winH + 0.08,
    });
  }

  // 10. Upstairs Master Bedroom: Usable Bed + Destructible Wardrobe!
  const bedLocalX = livingSide * (halfW - 2.1);
  const bedLocalZ = -halfD + 1.65;
  const bedGroup = new THREE.Group();
  bedGroup.position.set(bedLocalX, floor2Y, bedLocalZ);

  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.32, 2.05), darkWoodMat);
  bedFrame.position.y = 0.16;
  bedGroup.add(bedFrame);

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.1), darkWoodMat);
  headboard.position.set(0, 0.48, -0.98);
  bedGroup.add(headboard);

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.2, 1.94), pillowMat);
  mattress.position.y = 0.4;
  bedGroup.add(mattress);

  const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 1.38), duvetMat);
  duvet.position.set(0, 0.48, 0.26);
  bedGroup.add(duvet);

  for (const px of [-0.36, 0.36]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.38), pillowMat);
    pillow.position.set(px, 0.55, -0.68);
    bedGroup.add(pillow);
  }
  house.add(bedGroup);

  interiors.registerBed(
    spec.isHome ? 'Master Bedroom Bed' : `House ${buildingId} Bed`,
    localToWorldPos(spec, bedLocalX, floor2Y + 0.5, bedLocalZ)
  );

  // Destructible Upstairs Wardrobe (+3 Wood)
  const wardX = -livingSide * (halfW - 1.2);
  const wardZ = 1.6;
  const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.95, 0.6), darkWoodMat);
  wardrobe.position.set(wardX, floor2Y + 0.975, wardZ);
  house.add(wardrobe);
  destructibles.register({
    name: 'Wooden Wardrobe',
    material: 'wood',
    maxHp: 50,
    root: wardrobe,
    worldCenter: localToWorldPos(spec, wardX, floor2Y + 1.0, wardZ),
    drops: { wood: 3 },
  });

  // Warm interior ceiling lights inside Home House (ground + upstairs)
  if (spec.isHome) {
    const groundLight = new THREE.PointLight('#ffe7c2', 3.0, 11, 1.6);
    groundLight.position.set(0, hLower - 0.35, 0.4);
    house.add(groundLight);

    const upperLight = new THREE.PointLight('#ffebd0', 2.8, 11, 1.6);
    upperLight.position.set(bedLocalX * 0.5, eaveY - 0.35, 0);
    house.add(upperLight);
  }

  // 11. White roofline fascia, gutter, Pitched Roof, Front Gable, Chimney & Solar Panels
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.18, d + 0.5), mats.whiteUpvc);
  fascia.position.y = eaveY + 0.04;
  fascia.castShadow = true;
  house.add(fascia);

  const gutterFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.09, 0.12), mats.darkTrim);
  gutterFront.position.set(0, eaveY + 0.08, halfD + 0.28);
  house.add(gutterFront);

  // Vertical black PVC rainwater downpipes at both front corners + dark damp-proof plinth trim
  for (const dx of [-halfW + 0.12, halfW - 0.12]) {
    const downpipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, eaveY, 7),
      mats.darkTrim
    );
    downpipe.position.set(dx, eaveY * 0.5, halfD + 0.06);
    downpipe.castShadow = true;
    house.add(downpipe);
  }

  // Subtle dark base plinth around ground perimeter for crisp grounded contact
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#33302c', roughness: 0.95 });
  const sidePlinthL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, d + 0.04), plinthMat);
  sidePlinthL.position.set(-halfW + 0.14, 0.09, 0);
  house.add(sidePlinthL);
  const sidePlinthR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, d + 0.04), plinthMat);
  sidePlinthR.position.set(halfW - 0.14, 0.09, 0);
  house.add(sidePlinthR);

  const ridgeH = Math.min(2.7, d * 0.32);
  const roofMat = spec.roof === 'brown' ? mats.roofBrown : mats.roofSlate;
  const mainRoof = createPitchedRoofPrism(
    w + 0.6,
    d + 0.7,
    ridgeH,
    roofMat,
    getWallMat(mats, spec.upperLeft),
    true
  );
  mainRoof.position.y = eaveY + 0.12;
  house.add(mainRoof);

  if (spec.frontGable && spec.frontGable !== 'none') {
    const gw = Math.min(4.6, w * 0.42);
    const gx =
      spec.frontGable === 'left'
        ? -w * 0.25
        : spec.frontGable === 'right'
          ? w * 0.25
          : 0;
    const gStyle = spec.frontGableStyle ?? 'whiteRender';

    const wingRoof = createPitchedRoofPrism(
      gw + 0.45,
      2.6,
      ridgeH * 0.85,
      roofMat,
      getWallMat(mats, gStyle),
      false
    );
    wingRoof.position.set(gx, eaveY + 0.08, halfD - 0.6);
    house.add(wingRoof);
  }

  if (spec.chimney !== false) {
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.35, 0.7), mats.brickRed);
    chimney.position.set(w * 0.22, eaveY + ridgeH + 0.15, -0.4);
    chimney.castShadow = true;
    house.add(chimney);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.35, 8), mats.roofBrown);
    pot.position.set(w * 0.22, eaveY + ridgeH + 0.95, -0.4);
    house.add(pot);
  }

  if (spec.solarPanels) {
    const slopeAngle = Math.atan2(ridgeH, (d + 0.7) * 0.5);
    const panelW = Math.min(5.2, w * 0.55);
    const panelD = Math.min(2.1, d * 0.32);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.07, panelD), mats.solarPanel);
    panel.position.set(
      spec.frontGable === 'left' ? w * 0.22 : spec.frontGable === 'right' ? -w * 0.22 : 0,
      eaveY + 0.18 + ridgeH * 0.52,
      (d + 0.7) * 0.24
    );
    panel.rotation.x = slopeAngle;
    house.add(panel);
  }

  house.position.set(spec.x, 0, spec.z);
  house.rotation.y = spec.yaw;
  return house;
}
