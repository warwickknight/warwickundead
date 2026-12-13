import { BuildingInfo, SliceMeta, StreetLabel } from '../types/map';
import { CELL_SIZE, GroundType, isWallSolid, WallType } from './constants';

export class World {
  readonly meta: SliceMeta;
  readonly widthCells: number;
  readonly heightCells: number;
  readonly widthMeters: number;
  readonly heightMeters: number;

  readonly groundLayer: Uint8Array;
  readonly wallLayer: Uint8Array;
  readonly hpLayer: Uint8Array;
  readonly roofLayer: Uint16Array;

  readonly buildings: Map<number, BuildingInfo> = new Map();
  readonly streetLabels: StreetLabel[] = [];

  spawnPoint: { x: number; y: number } = { x: 0, y: 0 };
  homeBuildingId = 0;

  constructor(meta: SliceMeta, widthCells: number, heightCells: number) {
    this.meta = meta;
    this.widthCells = widthCells;
    this.heightCells = heightCells;
    this.widthMeters = widthCells * CELL_SIZE;
    this.heightMeters = heightCells * CELL_SIZE;

    const total = widthCells * heightCells;
    this.groundLayer = new Uint8Array(total);
    this.wallLayer = new Uint8Array(total);
    this.hpLayer = new Uint8Array(total);
    this.roofLayer = new Uint16Array(total);
  }

  inBounds(cx: number, cy: number): boolean {
    return cx >= 0 && cy >= 0 && cx < this.widthCells && cy < this.heightCells;
  }

  cellIndex(cx: number, cy: number): number {
    return cy * this.widthCells + cx;
  }

  worldToCellX(wx: number): number {
    return Math.floor(wx / CELL_SIZE);
  }

  worldToCellY(wy: number): number {
    return Math.floor(wy / CELL_SIZE);
  }

  getGround(cx: number, cy: number): number {
    if (!this.inBounds(cx, cy)) return GroundType.GRASS;
    return this.groundLayer[cy * this.widthCells + cx];
  }

  getWall(cx: number, cy: number): number {
    if (!this.inBounds(cx, cy)) return WallType.BORDER_IMPASSABLE;
    return this.wallLayer[cy * this.widthCells + cx];
  }

  getHp(cx: number, cy: number): number {
    if (!this.inBounds(cx, cy)) return 255;
    return this.hpLayer[cy * this.widthCells + cx];
  }

  getRoof(cx: number, cy: number): number {
    if (!this.inBounds(cx, cy)) return 0;
    return this.roofLayer[cy * this.widthCells + cx];
  }

  isSolidCell(cx: number, cy: number): boolean {
    return isWallSolid(this.getWall(cx, cy));
  }

  /**
   * Checks whether a circle in world meters overlaps any solid grid cell.
   */
  isSolidCircle(wx: number, wy: number, radius: number): boolean {
    const minCx = Math.floor((wx - radius) / CELL_SIZE);
    const maxCx = Math.floor((wx + radius) / CELL_SIZE);
    const minCy = Math.floor((wy - radius) / CELL_SIZE);
    const maxCy = Math.floor((wy + radius) / CELL_SIZE);
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const cellTop = cy * CELL_SIZE;
      const cellBottom = cellTop + CELL_SIZE;
      const closestY = Math.max(cellTop, Math.min(wy, cellBottom));
      const dy = wy - closestY;

      for (let cx = minCx; cx <= maxCx; cx++) {
        if (!this.isSolidCell(cx, cy)) continue;
        const cellLeft = cx * CELL_SIZE;
        const cellRight = cellLeft + CELL_SIZE;
        const closestX = Math.max(cellLeft, Math.min(wx, cellRight));
        const dx = wx - closestX;
        if (dx * dx + dy * dy < rSq) {
          return true;
        }
      }
    }
    return false;
  }

  getNearestStreetName(wx: number, wy: number): string {
    let best = 'Warwick, CV34';
    let bestDistSq = Infinity;
    for (const label of this.streetLabels) {
      const dx = label.x - wx;
      const dy = label.y - wy;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = label.name;
      }
    }
    return best;
  }
}
