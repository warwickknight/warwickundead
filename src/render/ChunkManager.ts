import * as THREE from 'three';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { WorldMaterials3D } from './materials3d';

const CHUNK_CELLS = 32; // 16m x 16m per chunk
const LOAD_RADIUS = 5; // 80m visibility radius
const UNLOAD_RADIUS = 7;

interface GeometryBucket {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function createBucket(): GeometryBucket {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function pushQuad(
  b: GeometryBucket,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  x3: number, y3: number, z3: number,
  nx: number, ny: number, nz: number,
  u0: number, v0: number,
  u1: number, v1: number
): void {
  const base = b.positions.length / 3;
  b.positions.push(
    x0, y0, z0,
    x1, y1, z1,
    x2, y2, z2,
    x3, y3, z3
  );
  b.normals.push(
    nx, ny, nz,
    nx, ny, nz,
    nx, ny, nz,
    nx, ny, nz
  );
  b.uvs.push(
    u0, v0,
    u1, v0,
    u1, v1,
    u0, v1
  );
  b.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function groundHeight(g: number): number {
  switch (g) {
    case GroundType.ASPHALT:
      return 0.0;
    case GroundType.PAVEMENT:
      return 0.08;
    case GroundType.GRASS:
      return 0.05;
    case GroundType.FLOOR_WOOD:
    case GroundType.FLOOR_TILE:
      return 0.1;
    case GroundType.RUBBLE:
      return 0.12;
    case GroundType.RAILWAY:
      return 0.35;
    default:
      return 0.0;
  }
}

function wallHeight(w: number, buildingKind?: string): number {
  switch (w) {
    case WallType.EMPTY:
    case WallType.DOOR_OPEN:
      return 0;
    case WallType.BRICK_WALL:
      return buildingKind === 'shop' ? 5.0 : 4.6;
    case WallType.INTERIOR_WALL:
      return 3.4;
    case WallType.FENCE:
      return 1.6;
    case WallType.WINDOW:
      return buildingKind === 'shop' ? 5.0 : 4.6;
    case WallType.DOOR_CLOSED:
      return 2.2;
    case WallType.BARRICADE_WOOD:
    case WallType.BARRICADE_SCRAP:
      return 1.7;
    case WallType.CAR_HULL:
      return 1.45;
    case WallType.BORDER_IMPASSABLE:
      return 2.6;
    default:
      return 2.0;
  }
}

export class ChunkManager {
  private world: World;
  private materials: WorldMaterials3D;
  private parent: THREE.Group;
  private chunks = new Map<string, THREE.Group>();
  private dirtyChunks = new Set<string>();
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;

  constructor(world: World, materials: WorldMaterials3D, scene: THREE.Scene) {
    this.world = world;
    this.materials = materials;
    this.parent = new THREE.Group();
    scene.add(this.parent);
  }

  private chunkKey(chX: number, chZ: number): string {
    return `${chX},${chZ}`;
  }

  markCellDirty(cx: number, cy: number): void {
    const chX = Math.floor(cx / CHUNK_CELLS);
    const chZ = Math.floor(cy / CHUNK_CELLS);
    this.dirtyChunks.add(this.chunkKey(chX, chZ));
    if (cx % CHUNK_CELLS === 0) this.dirtyChunks.add(this.chunkKey(chX - 1, chZ));
    if (cx % CHUNK_CELLS === CHUNK_CELLS - 1) this.dirtyChunks.add(this.chunkKey(chX + 1, chZ));
    if (cy % CHUNK_CELLS === 0) this.dirtyChunks.add(this.chunkKey(chX, chZ - 1));
    if (cy % CHUNK_CELLS === CHUNK_CELLS - 1) this.dirtyChunks.add(this.chunkKey(chX, chZ + 1));
  }

  update(playerX: number, playerZ: number): void {
    const maxChX = Math.ceil(this.world.widthCells / CHUNK_CELLS) - 1;
    const maxChZ = Math.ceil(this.world.heightCells / CHUNK_CELLS) - 1;
    const pChX = Math.floor(playerX / (CHUNK_CELLS * CELL_SIZE));
    const pChZ = Math.floor(playerZ / (CHUNK_CELLS * CELL_SIZE));

    // Rebuild any dirty loaded chunks first
    if (this.dirtyChunks.size > 0) {
      for (const key of this.dirtyChunks) {
        if (this.chunks.has(key)) {
          const [sx, sz] = key.split(',').map(Number);
          this.disposeChunk(key);
          this.buildChunk(sx, sz);
        }
      }
      this.dirtyChunks.clear();
    }

    if (pChX === this.lastPlayerChunkX && pChZ === this.lastPlayerChunkZ) {
      return;
    }
    this.lastPlayerChunkX = pChX;
    this.lastPlayerChunkZ = pChZ;

    // Unload distant chunks
    for (const key of Array.from(this.chunks.keys())) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - pChX) > UNLOAD_RADIUS || Math.abs(cz - pChZ) > UNLOAD_RADIUS) {
        this.disposeChunk(key);
      }
    }

    // Load nearby chunks
    const minX = Math.max(0, pChX - LOAD_RADIUS);
    const maxX = Math.min(maxChX, pChX + LOAD_RADIUS);
    const minZ = Math.max(0, pChZ - LOAD_RADIUS);
    const maxZ = Math.min(maxChZ, pChZ + LOAD_RADIUS);

    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.chunkKey(cx, cz);
        if (!this.chunks.has(key)) {
          this.buildChunk(cx, cz);
        }
      }
    }
  }

  private disposeChunk(key: string): void {
    const group = this.chunks.get(key);
    if (!group) return;
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    this.parent.remove(group);
    this.chunks.delete(key);
  }

  private getMaterialForKey(key: keyof WorldMaterials3D): THREE.Material {
    return this.materials[key];
  }

  private groundMaterialKey(g: number): keyof WorldMaterials3D {
    switch (g) {
      case GroundType.ASPHALT:
        return 'asphalt';
      case GroundType.PAVEMENT:
        return 'pavement';
      case GroundType.FLOOR_WOOD:
        return 'floorWood';
      case GroundType.FLOOR_TILE:
        return 'floorTile';
      case GroundType.RUBBLE:
        return 'rubble';
      case GroundType.RAILWAY:
        return 'railway';
      default:
        return 'grass';
    }
  }

  private wallMaterialKey(
    w: number,
    buildingId: number,
    buildingKind?: string
  ): keyof WorldMaterials3D {
    if (w === WallType.BRICK_WALL && buildingId > 0) {
      if (buildingKind === 'shop') return 'facadeShop';
      const styles: (keyof WorldMaterials3D)[] = [
        'facadeBrick',
        'facadeHalfWhite',
        'facadeDarkClad',
        'facadeWhiteRender',
      ];
      return styles[buildingId % styles.length];
    }
    switch (w) {
      case WallType.BRICK_WALL:
        return 'brickWall';
      case WallType.INTERIOR_WALL:
        return 'interiorWall';
      case WallType.FENCE:
        return 'fence';
      case WallType.WINDOW:
        return 'windowGlass';
      case WallType.DOOR_CLOSED:
        return 'doorWood';
      case WallType.BARRICADE_WOOD:
        return 'barricadeWood';
      case WallType.BARRICADE_SCRAP:
        return 'barricadeScrap';
      case WallType.CAR_HULL:
        return 'carHull';
      case WallType.BORDER_IMPASSABLE:
        return 'border';
      default:
        return 'brickWall';
    }
  }

  private buildChunk(chX: number, chZ: number): void {
    const startCx = chX * CHUNK_CELLS;
    const startCy = chZ * CHUNK_CELLS;
    const endCx = Math.min(this.world.widthCells, startCx + CHUNK_CELLS);
    const endCy = Math.min(this.world.heightCells, startCy + CHUNK_CELLS);

    const buckets = new Map<keyof WorldMaterials3D, GeometryBucket>();
    const getBucket = (matKey: keyof WorldMaterials3D): GeometryBucket => {
      let b = buckets.get(matKey);
      if (!b) {
        b = createBucket();
        buckets.set(matKey, b);
      }
      return b;
    };

    const s = CELL_SIZE;
    const world = this.world;

    const getCellWallH = (cx: number, cy: number): number => {
      if (!world.inBounds(cx, cy)) return 0;
      const w = world.getWall(cx, cy);
      if (w === WallType.EMPTY || w === WallType.DOOR_OPEN) return 0;
      const bid = world.getRoof(cx, cy);
      const bInfo = bid > 0 ? world.buildings.get(bid) : undefined;
      return wallHeight(w, bInfo?.kind);
    };

    for (let cy = startCy; cy < endCy; cy++) {
      const z0 = cy * s;
      const z1 = z0 + s;

      for (let cx = startCx; cx < endCx; cx++) {
        const x0 = cx * s;
        const x1 = x0 + s;

        // 1. Ground top face + subtle curb edges
        const g = world.getGround(cx, cy);
        const gy = groundHeight(g);
        const gBucket = getBucket(this.groundMaterialKey(g));
        const u0 = x0 * 0.5;
        const u1 = x1 * 0.5;
        const v0 = z0 * 0.5;
        const v1 = z1 * 0.5;

        pushQuad(
          gBucket,
          x0, gy, z0,
          x0, gy, z1,
          x1, gy, z1,
          x1, gy, z0,
          0, 1, 0,
          u0, v0, u1, v1
        );

        // Emit curb side faces if neighbor ground is lower
        if (gy > 0.01) {
          const nNorth = groundHeight(world.getGround(cx, cy - 1));
          if (nNorth < gy) {
            pushQuad(gBucket, x1, nNorth, z0, x0, nNorth, z0, x0, gy, z0, x1, gy, z0, 0, 0, -1, 0, 0, 0.5, 0.2);
          }
          const nSouth = groundHeight(world.getGround(cx, cy + 1));
          if (nSouth < gy) {
            pushQuad(gBucket, x0, nSouth, z1, x1, nSouth, z1, x1, gy, z1, x0, gy, z1, 0, 0, 1, 0, 0, 0.5, 0.2);
          }
          const nWest = groundHeight(world.getGround(cx - 1, cy));
          if (nWest < gy) {
            pushQuad(gBucket, x0, nWest, z0, x0, nWest, z1, x0, gy, z1, x0, gy, z0, -1, 0, 0, 0, 0, 0.5, 0.2);
          }
          const nEast = groundHeight(world.getGround(cx + 1, cy));
          if (nEast < gy) {
            pushQuad(gBucket, x1, nEast, z1, x1, nEast, z0, x1, gy, z0, x1, gy, z1, 1, 0, 0, 0, 0, 0.5, 0.2);
          }
        }

        // 2. Wall faces (culled against neighboring walls)
        const w = world.getWall(cx, cy);
        const bid = world.getRoof(cx, cy);
        const bInfo = bid > 0 ? world.buildings.get(bid) : undefined;
        const h = wallHeight(w, bInfo?.kind);

        if (h > 0) {
          const wBucket = getBucket(this.wallMaterialKey(w, bid, bInfo?.kind));
          const baseY = gy;
          const topY = gy + h;
          const isFacade = w === WallType.BRICK_WALL && bid > 0;
          const uScale = isFacade ? 0.22 : 0.5;

          // Top cap (only if not covered by a roof right above it)
          if (bid === 0) {
            pushQuad(
              wBucket,
              x0, topY, z0,
              x0, topY, z1,
              x1, topY, z1,
              x1, topY, z0,
              0, 1, 0,
              u0, v0, u1, v1
            );
          }

          const hNorth = getCellWallH(cx, cy - 1);
          if (hNorth < h) {
            const yBot = baseY + hNorth;
            const vBot = isFacade ? hNorth / h : yBot * 0.5;
            const vTop = isFacade ? 1 : topY * 0.5;
            pushQuad(
              wBucket,
              x1, yBot, z0,
              x0, yBot, z0,
              x0, topY, z0,
              x1, topY, z0,
              0, 0, -1,
              x0 * uScale, vBot, x1 * uScale, vTop
            );
          }

          const hSouth = getCellWallH(cx, cy + 1);
          if (hSouth < h) {
            const yBot = baseY + hSouth;
            const vBot = isFacade ? hSouth / h : yBot * 0.5;
            const vTop = isFacade ? 1 : topY * 0.5;
            pushQuad(
              wBucket,
              x0, yBot, z1,
              x1, yBot, z1,
              x1, topY, z1,
              x0, topY, z1,
              0, 0, 1,
              x0 * uScale, vBot, x1 * uScale, vTop
            );
          }

          const hWest = getCellWallH(cx - 1, cy);
          if (hWest < h) {
            const yBot = baseY + hWest;
            const vBot = isFacade ? hWest / h : yBot * 0.5;
            const vTop = isFacade ? 1 : topY * 0.5;
            pushQuad(
              wBucket,
              x0, yBot, z0,
              x0, yBot, z1,
              x0, topY, z1,
              x0, topY, z0,
              -1, 0, 0,
              z0 * uScale, vBot, z1 * uScale, vTop
            );
          }

          const hEast = getCellWallH(cx + 1, cy);
          if (hEast < h) {
            const yBot = baseY + hEast;
            const vBot = isFacade ? hEast / h : yBot * 0.5;
            const vTop = isFacade ? 1 : topY * 0.5;
            pushQuad(
              wBucket,
              x1, yBot, z1,
              x1, yBot, z0,
              x1, topY, z0,
              x1, topY, z1,
              1, 0, 0,
              z0 * uScale, vBot, z1 * uScale, vTop
            );
          }
        }

        // 3. Roof base / flat shop parapet (pitched residential roofs are added as 3D gables in WorldProps3D)
        if (bid > 0) {
          const isShop = bInfo?.kind === 'shop';
          const roofBase = isShop ? 5.1 : 4.7;
          const roofTop = isShop ? 5.45 : 4.82;
          const rBucket = getBucket(
            isShop ? 'roofShop' : bid % 2 === 0 ? 'roofResidential' : 'roofSlate'
          );

          // Top of roof cap
          pushQuad(
            rBucket,
            x0, roofTop, z0,
            x0, roofTop, z1,
            x1, roofTop, z1,
            x1, roofTop, z0,
            0, 1, 0,
            u0, v0, u1, v1
          );

          // Underside ceiling (visible when inside buildings in M2+)
          const cBucket = getBucket('interiorWall');
          pushQuad(
            cBucket,
            x0, roofBase, z0,
            x1, roofBase, z0,
            x1, roofBase, z1,
            x0, roofBase, z1,
            0, -1, 0,
            u0, v0, u1, v1
          );

          // Roof fascia edges where adjacent cell is outdoors
          if (world.getRoof(cx, cy - 1) !== bid) {
            pushQuad(rBucket, x1, roofBase, z0, x0, roofBase, z0, x0, roofTop, z0, x1, roofTop, z0, 0, 0, -1, 0, 0, 0.5, 0.25);
          }
          if (world.getRoof(cx, cy + 1) !== bid) {
            pushQuad(rBucket, x0, roofBase, z1, x1, roofBase, z1, x1, roofTop, z1, x0, roofTop, z1, 0, 0, 1, 0, 0, 0.5, 0.25);
          }
          if (world.getRoof(cx - 1, cy) !== bid) {
            pushQuad(rBucket, x0, roofBase, z0, x0, roofBase, z1, x0, roofTop, z1, x0, roofTop, z0, -1, 0, 0, 0, 0, 0.5, 0.25);
          }
          if (world.getRoof(cx + 1, cy) !== bid) {
            pushQuad(rBucket, x1, roofBase, z1, x1, roofBase, z0, x1, roofTop, z0, x1, roofTop, z1, 1, 0, 0, 0, 0, 0.5, 0.25);
          }
        }
      }
    }

    const group = new THREE.Group();
    for (const [matKey, b] of buckets.entries()) {
      if (b.indices.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
      geo.setIndex(b.indices);

      const mesh = new THREE.Mesh(geo, this.getMaterialForKey(matKey));
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
    }

    this.parent.add(group);
    this.chunks.set(this.chunkKey(chX, chZ), group);
  }
}
