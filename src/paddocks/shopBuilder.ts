import * as THREE from 'three';
import { DestructibleManager } from '../gameplay/destruction';
import { InteriorRegistry } from '../gameplay/interiors';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { PaddocksMaterials } from './paddocksMaterials';

export interface ShopSpec {
  x: number;
  z: number;
  yaw: number; // local +Z faces St John's street, local -Z faces rear service alley!
  width: number;
  depth: number;
  shopName: string;
  fasciaColor: string;
  accentColor: string;
  interiorTheme: 'takeaway' | 'hardware' | 'grocery' | 'pharmacy' | 'sandwich';
}

export function shopLocalToWorld(
  spec: ShopSpec,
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

function createShopSignMaterial(
  shopName: string,
  bgHex: string,
  accentHex: string
): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 82, 512, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 38px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shopName.toUpperCase(), 256, 44);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(bgHex),
    emissiveMap: tex,
    emissiveIntensity: 0.28,
    roughness: 0.42,
  });
}

function createAwningMaterial(colorA: string, colorB: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x, 0, 16, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 56, 128, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
}

function createTileFloorMaterial(theme: ShopSpec['interiorTheme']): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const c1 =
      theme === 'hardware'
        ? '#949aa0'
        : theme === 'takeaway'
          ? '#e2e8f0'
          : theme === 'sandwich'
            ? '#d6d3c8'
            : '#d8dee6';
    const c2 =
      theme === 'hardware'
        ? '#858b92'
        : theme === 'takeaway'
          ? '#cbd5e1'
          : theme === 'sandwich'
            ? '#c7c2b4'
            : '#bfc8d2';
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? c1 : c2;
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
}

function stampShopRoof(world: World, spec: ShopSpec, buildingId: number): void {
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
        world.groundLayer[idx] = GroundType.FLOOR_TILE;
      }
    }
  }
}

export function buildRetailShop(
  spec: ShopSpec,
  mats: PaddocksMaterials,
  world: World,
  destructibles: DestructibleManager,
  interiors: InteriorRegistry,
  buildingId: number
): THREE.Group {
  const shop = new THREE.Group();
  const w = spec.width;
  const d = spec.depth;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const hGround = 3.1;
  const hUpper = 2.6;
  const totalH = hGround + hUpper;
  const wallT = 0.28;

  stampShopRoof(world, spec, buildingId);

  const tileMat = createTileFloorMaterial(spec.interiorTheme);
  const plasterMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.9 });
  const fasciaMat = createShopSignMaterial(spec.shopName, spec.fasciaColor, spec.accentColor);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.55,
    transparent: true,
    opacity: 0.38,
  });

  // 1. Tiled Floor & Ceiling
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.1, d - 0.1), tileMat);
  floor.position.y = 0.05;
  floor.receiveShadow = true;
  shop.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2), plasterMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = hGround - 0.02;
  shop.add(ceiling);

  // 2. Front Shopfront (+Z): Large Breakable Display Window + Hinged Glass Shop Door + Signboard Fascia!
  const doorW = 1.25;
  const doorH = 2.28;
  const doorX = halfW - 1.25;
  const winW = Math.max(2.2, w - doorW - 1.5);
  const winX = -halfW + 0.55 + winW * 0.5;

  const stall = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.2, 0.58, wallT), mats.brickRed);
  stall.position.set(winX, 0.29, halfD - wallT * 0.5);
  stall.castShadow = true;
  stall.receiveShadow = true;
  shop.add(stall);

  const stallCenter = shopLocalToWorld(spec, winX, 0.4, halfD - wallT * 0.5);
  destructibles.register({
    name: 'Shopfront Wall',
    material: 'brick',
    maxHp: 150,
    root: stall,
    worldCenter: stallCenter,
    footprint: { cx: stallCenter.x, cz: stallCenter.z, w: winW + 0.2, d: wallT + 0.25, yaw: spec.yaw },
    wallType: WallType.BRICK_WALL,
    drops: { scrap: 1 },
  });

  const winH = 1.85;
  const winY = 0.58 + winH * 0.5;
  const winGroup = new THREE.Group();
  const bigGlass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.05), glassMat);
  bigGlass.position.set(winX, winY, halfD - wallT * 0.5);
  winGroup.add(bigGlass);

  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, 0.08), frameMat);
  mullion.position.set(winX, winY, halfD - wallT * 0.5);
  winGroup.add(mullion);
  shop.add(winGroup);

  const winCenter = shopLocalToWorld(spec, winX, winY, halfD - wallT * 0.5);
  destructibles.register({
    name: `${spec.shopName} Window`,
    material: 'glass',
    maxHp: 40,
    root: winGroup,
    worldCenter: winCenter,
  });

  interiors.registerSocket({
    kind: 'window',
    position: shopLocalToWorld(spec, winX, winY, halfD - wallT - 0.05),
    yaw: spec.yaw,
    width: Math.min(2.6, winW),
    height: winH,
  });

  const piers: [number, number][] = [
    [-halfW + 0.28, 0.56],
    [doorX - doorW * 0.5 - 0.22, 0.46],
    [halfW - 0.3, 0.62],
  ];
  for (const [px, pw] of piers) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(pw, hGround, wallT), mats.brickRed);
    p.position.set(px, hGround * 0.5, halfD - wallT * 0.5);
    p.castShadow = true;
    shop.add(p);
    const pPos = shopLocalToWorld(spec, px, 1.4, halfD - wallT * 0.5);
    destructibles.register({
      name: 'Brick Pier',
      material: 'brick',
      maxHp: 160,
      root: p,
      worldCenter: pPos,
      footprint: { cx: pPos.x, cz: pPos.z, w: pw + 0.1, d: wallT + 0.25, yaw: spec.yaw },
      wallType: WallType.BRICK_WALL,
    });
  }

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.72, 0.34), fasciaMat);
  fascia.position.set(0, hGround - 0.32, halfD - 0.04);
  fascia.castShadow = true;
  shop.add(fascia);

  // Classic striped British high-street shop awning over display window!
  if (
    spec.interiorTheme === 'takeaway' ||
    spec.interiorTheme === 'grocery' ||
    spec.interiorTheme === 'sandwich'
  ) {
    const awningMat = createAwningMaterial(spec.fasciaColor, '#f8fafc');
    const awning = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.3, 0.08, 1.25), awningMat);
    awning.position.set(winX, hGround - 0.72, halfD + 0.52);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    shop.add(awning);
  }

  // Shopfront vertical drainpipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, totalH, 7), mats.darkTrim);
  pipe.position.set(-halfW + 0.1, totalH * 0.5, halfD + 0.06);
  shop.add(pipe);

  // Hinged Front Shop Door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(doorX - doorW * 0.5 + 0.04, 0, halfD - wallT * 0.5);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.08, doorH, 0.08), frameMat);
  doorFrame.position.set((doorW - 0.08) * 0.5, doorH * 0.5 + 0.04, 0);
  doorPivot.add(doorFrame);
  const doorPane = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.3, doorH - 0.45, 0.1), glassMat);
  doorPane.position.set((doorW - 0.08) * 0.5, doorH * 0.55, 0);
  doorPivot.add(doorPane);
  shop.add(doorPivot);

  const doorCenter = shopLocalToWorld(spec, doorX, 1.15, halfD - wallT * 0.5);
  const doorTarget = destructibles.register({
    name: `${spec.shopName} Front Door`,
    material: 'wood',
    maxHp: 85,
    root: doorPivot,
    worldCenter: doorCenter,
    footprint: { cx: doorCenter.x, cz: doorCenter.z, w: doorW, d: wallT + 0.25, yaw: spec.yaw },
    wallType: WallType.DOOR_CLOSED,
    drops: { wood: 2, scrap: 2 },
    isDoor: true,
    doorPivot,
  });

  interiors.registerSocket({
    kind: 'door',
    position: shopLocalToWorld(spec, doorX, 1.15, halfD - wallT - 0.08),
    yaw: spec.yaw,
    width: doorW + 0.1,
    height: doorH,
    doorDestructibleId: doorTarget.id,
  });

  // 3. Back Wall (-Z) with Hinged Rear Service Alley Delivery Door!
  const backDoorW = 1.1;
  const backDoorH = 2.15;
  const backSideW = (w - backDoorW) * 0.5;

  for (const side of [-1, 1]) {
    const bx = side * (backDoorW * 0.5 + backSideW * 0.5);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(backSideW, hGround, wallT), mats.brickWarm);
    seg.position.set(bx, hGround * 0.5, -halfD + wallT * 0.5);
    seg.castShadow = true;
    seg.receiveShadow = true;
    shop.add(seg);

    const pos = shopLocalToWorld(spec, bx, 1.4, -halfD + wallT * 0.5);
    destructibles.register({
      name: 'Shop Back Wall',
      material: 'brick',
      maxHp: 170,
      root: seg,
      worldCenter: pos,
      footprint: { cx: pos.x, cz: pos.z, w: backSideW + 0.1, d: wallT + 0.2, yaw: spec.yaw },
      wallType: WallType.BRICK_WALL,
      drops: { scrap: 1 },
    });
  }

  const backHeader = new THREE.Mesh(
    new THREE.BoxGeometry(backDoorW, hGround - backDoorH, wallT),
    mats.brickWarm
  );
  backHeader.position.set(0, backDoorH + (hGround - backDoorH) * 0.5, -halfD + wallT * 0.5);
  shop.add(backHeader);

  const backDoorPivot = new THREE.Group();
  backDoorPivot.position.set(-backDoorW * 0.5 + 0.04, 0, -halfD + wallT * 0.5);
  const backLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(backDoorW - 0.08, backDoorH, 0.09),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.45, roughness: 0.6 })
  );
  backLeaf.position.set((backDoorW - 0.08) * 0.5, backDoorH * 0.5 + 0.04, 0);
  backDoorPivot.add(backLeaf);
  shop.add(backDoorPivot);

  const backDoorCenter = shopLocalToWorld(spec, 0, 1.1, -halfD + wallT * 0.5);
  destructibles.register({
    name: 'Rear Delivery Door',
    material: 'wood',
    maxHp: 90,
    root: backDoorPivot,
    worldCenter: backDoorCenter,
    footprint: { cx: backDoorCenter.x, cz: backDoorCenter.z, w: backDoorW, d: wallT + 0.25, yaw: spec.yaw },
    wallType: WallType.DOOR_CLOSED,
    drops: { wood: 2, scrap: 2 },
    isDoor: true,
    doorPivot: backDoorPivot,
  });

  interiors.registerSocket({
    kind: 'door',
    position: shopLocalToWorld(spec, 0, 1.1, -halfD + wallT + 0.08),
    yaw: spec.yaw + Math.PI,
    width: backDoorW + 0.1,
    height: backDoorH,
  });

  // Side walls (-X, +X)
  const addSideSegs = (fixedX: number) => {
    const segLen = (d - wallT * 2) / 2;
    for (let i = 0; i < 2; i++) {
      const lz = -(d - wallT * 2) * 0.5 + segLen * (i + 0.5);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(wallT, hGround, segLen), mats.brickWarm);
      seg.position.set(fixedX, hGround * 0.5, lz);
      seg.castShadow = true;
      shop.add(seg);
      const pos = shopLocalToWorld(spec, fixedX, 1.4, lz);
      destructibles.register({
        name: 'Shop Brick Wall',
        material: 'brick',
        maxHp: 170,
        root: seg,
        worldCenter: pos,
        footprint: { cx: pos.x, cz: pos.z, w: wallT + 0.12, d: segLen + 0.12, yaw: spec.yaw },
        wallType: WallType.BRICK_WALL,
        drops: { scrap: 1 },
      });
    }
  };
  addSideSegs(-halfW + wallT * 0.5);
  addSideSegs(halfW - wallT * 0.5);

  // 4. Unique Themed Shop Interiors (All Destructible for Wood & Scrap!)
  const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.3 });
  const counterMat = new THREE.MeshStandardMaterial({ color: spec.fasciaColor, roughness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c5230', roughness: 0.85 });

  if (spec.interiorTheme === 'takeaway') {
    // St John's Fish Bar: stainless steel fryer counter + glowing menu board + waiting bench
    const fryer = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 1.05, 0.85), steelMat);
    fryer.position.set(-0.4, 0.56, -0.6);
    fryer.castShadow = true;
    shop.add(fryer);
    destructibles.register({
      name: 'Steel Fryer Counter',
      material: 'metal',
      maxHp: 85,
      root: fryer,
      worldCenter: shopLocalToWorld(spec, -0.4, 0.6, -0.6),
      drops: { scrap: 4 },
    });

    const menuBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.65, 0.08), fasciaMat);
    menuBoard.position.set(-0.4, 2.25, -halfD + 0.45);
    shop.add(menuBoard);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.52), woodMat);
    bench.position.set(-1.4, 0.28, halfD - 1.35);
    shop.add(bench);
    destructibles.register({
      name: 'Waiting Bench',
      material: 'wood',
      maxHp: 40,
      root: bench,
      worldCenter: shopLocalToWorld(spec, -1.4, 0.3, halfD - 1.35),
      drops: { wood: 3 },
    });
  } else if (spec.interiorTheme === 'hardware') {
    // Warwick Hardware: timber workbench + heavy steel tool racks (rich Wood & Scrap!)
    const workbench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 0.85), woodMat);
    workbench.position.set(-1.2, 0.5, -1.2);
    workbench.castShadow = true;
    shop.add(workbench);
    destructibles.register({
      name: 'Timber Workbench',
      material: 'wood',
      maxHp: 65,
      root: workbench,
      worldCenter: shopLocalToWorld(spec, -1.2, 0.55, -1.2),
      drops: { wood: 5, scrap: 2 },
    });

    for (const rx of [-2.2, 0.6]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.95, 2.4), steelMat);
      rack.position.set(rx, 1.02, 0.9);
      rack.castShadow = true;
      shop.add(rack);
      destructibles.register({
        name: 'Steel Tool Rack',
        material: 'metal',
        maxHp: 75,
        root: rack,
        worldCenter: shopLocalToWorld(spec, rx, 1.0, 0.9),
        drops: { scrap: 4, wood: 1 },
      });
    }
  } else if (spec.interiorTheme === 'sandwich') {
    // Subway: glass sandwich prep counter + two diner booth tables
    const prep = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 1.05, 0.85), counterMat);
    prep.position.set(-0.6, 0.56, -0.8);
    shop.add(prep);
    const sneezeGuard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.45, 0.06), glassMat);
    sneezeGuard.position.set(-0.6, 1.28, -0.4);
    shop.add(sneezeGuard);
    destructibles.register({
      name: 'Sandwich Counter',
      material: 'wood',
      maxHp: 65,
      root: prep,
      worldCenter: shopLocalToWorld(spec, -0.6, 0.6, -0.8),
      drops: { wood: 3, scrap: 2 },
    });

    for (const tx of [-2.0, 0.4]) {
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.78, 0.9), woodMat);
      table.position.set(tx, 0.44, 1.4);
      shop.add(table);
      destructibles.register({
        name: 'Cafe Table',
        material: 'wood',
        maxHp: 35,
        root: table,
        worldCenter: shopLocalToWorld(spec, tx, 0.45, 1.4),
        drops: { wood: 2 },
      });
    }
  } else {
    // Grocery / Pharmacy: service counter + 2 stocked shelving aisles
    const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.98, 0.72), counterMat);
    counter.position.set(-0.8, 0.54, -1.6);
    shop.add(counter);
    destructibles.register({
      name: 'Checkout Counter',
      material: 'wood',
      maxHp: 65,
      root: counter,
      worldCenter: shopLocalToWorld(spec, -0.8, 0.55, -1.6),
      drops: { wood: 3, scrap: 2 },
    });

    const shelfMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.65 });
    for (const sx of [-2.1, 0.3]) {
      const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.85, 2.3), shelfMat);
      aisle.position.set(sx, 0.98, 0.6);
      aisle.castShadow = true;
      shop.add(aisle);
      destructibles.register({
        name: 'Shop Shelving',
        material: 'metal',
        maxHp: 60,
        root: aisle,
        worldCenter: shopLocalToWorld(spec, sx, 0.95, 0.6),
        drops: { scrap: 3, wood: 1 },
      });
    }
  }

  // 5. Upper Brick Flats + Flat Commercial Roof (matching the real St John's parade!)
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w, hUpper, d), mats.brickRed);
  upperBox.position.y = hGround + hUpper * 0.5;
  upperBox.castShadow = true;
  upperBox.receiveShadow = true;
  shop.add(upperBox);

  for (const ux of [-w * 0.25, w * 0.25]) {
    const uw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 0.12), mats.whiteUpvc);
    uw.position.set(ux, hGround + 1.35, halfD + 0.02);
    shop.add(uw);
    const ug = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.0, 0.14), mats.windowGlass);
    ug.position.set(ux, hGround + 1.35, halfD + 0.03);
    shop.add(ug);
  }

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.32, d + 0.25), mats.roofSlate);
  roofCap.position.y = totalH + 0.14;
  roofCap.castShadow = true;
  shop.add(roofCap);

  shop.position.set(spec.x, 0, spec.z);
  shop.rotation.y = spec.yaw;
  return shop;
}
