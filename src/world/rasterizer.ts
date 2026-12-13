import { BuildingInfo, OsmBuilding, WarwickSliceData } from '../types/map';
import { CELL_SIZE, GroundType, WALL_MAX_HP, WallType } from './constants';
import { World } from './World';

const ROAD_HIGHWAYS = new Set([
  'primary',
  'secondary',
  'tertiary',
  'residential',
  'unclassified',
  'service',
  'living_street',
  'trunk',
]);

function paintDisk(
  world: World,
  cx: number,
  cy: number,
  radiusCells: number,
  painter: (idx: number, x: number, y: number) => void
): void {
  const r = Math.ceil(radiusCells);
  const rSq = radiusCells * radiusCells;
  const minX = Math.max(0, cx - r);
  const maxX = Math.min(world.widthCells - 1, cx + r);
  const minY = Math.max(0, cy - r);
  const maxY = Math.min(world.heightCells - 1, cy + r);

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    const rowOffset = y * world.widthCells;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        painter(rowOffset + x, x, y);
      }
    }
  }
}

function rasterizePolyline(
  world: World,
  points: [number, number][],
  halfWidthMeters: number,
  painter: (idx: number, x: number, y: number) => void
): void {
  const radiusCells = Math.max(0.5, halfWidthMeters / CELL_SIZE);
  for (let i = 0; i < points.length - 1; i++) {
    const [x0m, y0m] = points[i];
    const [x1m, y1m] = points[i + 1];
    const x0 = x0m / CELL_SIZE;
    const y0 = y0m / CELL_SIZE;
    const x1 = x1m / CELL_SIZE;
    const y1 = y1m / CELL_SIZE;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist * 1.5));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = Math.round(x0 + dx * t);
      const cy = Math.round(y0 + dy * t);
      paintDisk(world, cx, cy, radiusCells, painter);
    }
  }
}

function rasterizeLineThin(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  painter: (idx: number, x: number, y: number) => void
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);

  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (world.inBounds(ix0, iy0)) {
      painter(iy0 * world.widthCells + ix0, ix0, iy0);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillPolygon(
  world: World,
  polygon: [number, number][],
  painter: (idx: number, x: number, y: number) => void
): { minCx: number; maxCx: number; minCy: number; maxCy: number; count: number } {
  if (polygon.length < 3) {
    return { minCx: 0, maxCx: 0, minCy: 0, maxCy: 0, count: 0 };
  }

  let minY = Infinity;
  let maxY = -Infinity;
  const polyCells: [number, number][] = [];

  for (const [xm, ym] of polygon) {
    const cx = xm / CELL_SIZE;
    const cy = ym / CELL_SIZE;
    polyCells.push([cx, cy]);
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  const startY = Math.max(0, Math.floor(minY));
  const endY = Math.min(world.heightCells - 1, Math.ceil(maxY));

  let minCx = world.widthCells;
  let maxCx = 0;
  let minCy = world.heightCells;
  let maxCy = 0;
  let count = 0;

  const intersections: number[] = [];
  const n = polyCells.length;

  for (let y = startY; y <= endY; y++) {
    intersections.length = 0;
    const scanY = y + 0.5;

    for (let i = 0; i < n; i++) {
      const [x1, y1] = polyCells[i];
      const [x2, y2] = polyCells[(i + 1) % n];

      if ((y1 <= scanY && y2 > scanY) || (y2 <= scanY && y1 > scanY)) {
        const xInt = x1 + ((scanY - y1) / (y2 - y1)) * (x2 - x1);
        intersections.push(xInt);
      }
    }

    if (intersections.length < 2) continue;
    intersections.sort((a, b) => a - b);

    const rowOffset = y * world.widthCells;
    for (let k = 0; k < intersections.length - 1; k += 2) {
      const xStart = Math.max(0, Math.floor(intersections[k]));
      const xEnd = Math.min(world.widthCells - 1, Math.ceil(intersections[k + 1]));
      for (let x = xStart; x <= xEnd; x++) {
        painter(rowOffset + x, x, y);
        if (x < minCx) minCx = x;
        if (x > maxCx) maxCx = x;
        if (y < minCy) minCy = y;
        if (y > maxCy) maxCy = y;
        count++;
      }
    }
  }

  return { minCx, maxCx, minCy, maxCy, count };
}

function rasterizeBuilding(world: World, b: OsmBuilding): BuildingInfo | null {
  const floorType = b.kind === 'shop' ? GroundType.FLOOR_TILE : GroundType.FLOOR_WOOD;
  const bid = b.id & 0xffff;

  const bounds = fillPolygon(world, b.polygon, (idx) => {
    world.groundLayer[idx] = floorType;
    world.roofLayer[idx] = bid;
    // Clear any barrier that might have overlapped building interior
    world.wallLayer[idx] = WallType.EMPTY;
    world.hpLayer[idx] = 0;
  });

  if (bounds.count < 4) return null;

  // Trace perimeter onto wallLayer as BRICK_WALL
  const n = b.polygon.length;
  for (let i = 0; i < n; i++) {
    const [x0m, y0m] = b.polygon[i];
    const [x1m, y1m] = b.polygon[(i + 1) % n];
    rasterizeLineThin(
      world,
      x0m / CELL_SIZE,
      y0m / CELL_SIZE,
      x1m / CELL_SIZE,
      y1m / CELL_SIZE,
      (idx) => {
        world.wallLayer[idx] = WallType.BRICK_WALL;
        world.hpLayer[idx] = WALL_MAX_HP[WallType.BRICK_WALL];
        world.roofLayer[idx] = bid;
      }
    );
  }

  const centerX = ((bounds.minCx + bounds.maxCx) * 0.5 + 0.5) * CELL_SIZE;
  const centerY = ((bounds.minCy + bounds.maxCy) * 0.5 + 0.5) * CELL_SIZE;

  const info: BuildingInfo = {
    id: bid,
    kind: b.kind,
    name: b.name,
    street: b.street,
    housenumber: b.housenumber,
    shop: b.shop,
    minCx: bounds.minCx,
    maxCx: bounds.maxCx,
    minCy: bounds.minCy,
    maxCy: bounds.maxCy,
    centerX,
    centerY,
    roofAlpha: 1,
  };
  world.buildings.set(bid, info);
  return info;
}

function findNearestWalkablePoint(world: World, targetX: number, targetY: number): { x: number; y: number } {
  const radius = 0.4;
  if (!world.isSolidCircle(targetX, targetY, radius)) {
    return { x: targetX, y: targetY };
  }

  // Spiral search outward in 0.5m increments
  for (let dist = 1; dist <= 60; dist += 1) {
    const steps = Math.max(8, dist * 4);
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const wx = targetX + Math.cos(angle) * dist * CELL_SIZE;
      const wy = targetY + Math.sin(angle) * dist * CELL_SIZE;
      if (
        wx > 4 &&
        wy > 4 &&
        wx < world.widthMeters - 4 &&
        wy < world.heightMeters - 4 &&
        !world.isSolidCircle(wx, wy, radius)
      ) {
        return { x: wx, y: wy };
      }
    }
  }
  return { x: world.widthMeters * 0.5, y: world.heightMeters * 0.5 };
}

export function rasterizeSlice(data: WarwickSliceData): World {
  const widthCells = Math.max(64, Math.ceil(data.meta.widthMeters / CELL_SIZE));
  const heightCells = Math.max(64, Math.ceil(data.meta.heightMeters / CELL_SIZE));
  const world = new World(data.meta, widthCells, heightCells);

  // 1. Base ground is already GRASS (0). Rasterize explicit areas (parks/parking).
  for (const area of data.areas) {
    const ground =
      area.kind === 'parking'
        ? GroundType.ASPHALT
        : area.kind === 'paved'
          ? GroundType.PAVEMENT
          : GroundType.GRASS;
    fillPolygon(world, area.polygon, (idx) => {
      world.groundLayer[idx] = ground;
    });
  }

  // 2. Rasterize highways: pavement sidewalks first, then asphalt roadways on top.
  for (const hw of data.highways) {
    const isPaddocks = hw.name.toLowerCase().includes('paddocks');
    const roadW = isPaddocks ? 4.4 : hw.widthMeters;
    const sidewalkExtra = isPaddocks ? 0.95 : 1.3;

    if (ROAD_HIGHWAYS.has(hw.highway)) {
      rasterizePolyline(world, hw.points, roadW * 0.5 + sidewalkExtra, (idx) => {
        if (world.groundLayer[idx] === GroundType.GRASS) {
          world.groundLayer[idx] = GroundType.PAVEMENT;
        }
      });
    } else {
      rasterizePolyline(world, hw.points, Math.max(1.0, hw.widthMeters * 0.5), (idx) => {
        if (world.groundLayer[idx] === GroundType.GRASS) {
          world.groundLayer[idx] = GroundType.PAVEMENT;
        }
      });
    }
  }

  for (const hw of data.highways) {
    const isPaddocks = hw.name.toLowerCase().includes('paddocks');
    const roadW = isPaddocks ? 4.4 : hw.widthMeters;
    if (ROAD_HIGHWAYS.has(hw.highway)) {
      rasterizePolyline(world, hw.points, roadW * 0.5, (idx) => {
        world.groundLayer[idx] = GroundType.ASPHALT;
      });
    }

    if (hw.name && hw.points.length >= 2) {
      const mid = hw.points[Math.floor(hw.points.length / 2)];
      world.streetLabels.push({ name: hw.name, x: mid[0], y: mid[1] });
    }
  }

  // 2b. Preserve the iconic teardrop central grass island in The Paddocks turning circle
  const paddocksLoop = data.highways.find(
    (h) => h.name.toLowerCase().includes('paddocks') && h.points.length >= 12
  );
  if (paddocksLoop) {
    const islandPolygon: [number, number][] = [
      [176.2, 366.2],
      [175.6, 363.2],
      [178.4, 359.6],
      [184.8, 356.6],
      [187.2, 358.2],
      [188.2, 364.8],
      [184.5, 366.6],
      [178.8, 367.2],
    ];
    fillPolygon(world, islandPolygon, (idx) => {
      world.groundLayer[idx] = GroundType.GRASS;
    });
  }

  // 3. Rasterize barriers (fences, hedges, garden walls)
  for (const barrier of data.barriers) {
    const wallType =
      barrier.barrier === 'wall' || barrier.barrier === 'retaining_wall'
        ? WallType.BRICK_WALL
        : WallType.FENCE;
    const hp = WALL_MAX_HP[wallType];
    for (let i = 0; i < barrier.points.length - 1; i++) {
      const [x0m, y0m] = barrier.points[i];
      const [x1m, y1m] = barrier.points[i + 1];
      rasterizeLineThin(
        world,
        x0m / CELL_SIZE,
        y0m / CELL_SIZE,
        x1m / CELL_SIZE,
        y1m / CELL_SIZE,
        (idx) => {
          if (world.groundLayer[idx] !== GroundType.ASPHALT) {
            world.wallLayer[idx] = wallType;
            world.hpLayer[idx] = hp;
          }
        }
      );
    }
  }

  // 4. Rasterize buildings (floors, roofLayer IDs, brick perimeters)
  for (const b of data.buildings) {
    rasterizeBuilding(world, b);
  }

  // 5. Rasterize northern railway embankment as RAILWAY + BORDER_IMPASSABLE
  for (const rail of data.railways) {
    rasterizePolyline(world, rail.points, 3.0, (idx) => {
      world.groundLayer[idx] = GroundType.RAILWAY;
      world.roofLayer[idx] = 0;
    });
    rasterizePolyline(world, rail.points, 1.5, (idx) => {
      world.wallLayer[idx] = WallType.BORDER_IMPASSABLE;
      world.hpLayer[idx] = 255;
    });
  }

  // 6. Outer map perimeter border (3 cells thick) marked BORDER_IMPASSABLE
  const borderThickness = 3;
  for (let y = 0; y < world.heightCells; y++) {
    for (let x = 0; x < world.widthCells; x++) {
      if (
        x < borderThickness ||
        y < borderThickness ||
        x >= world.widthCells - borderThickness ||
        y >= world.heightCells - borderThickness
      ) {
        const idx = y * world.widthCells + x;
        world.wallLayer[idx] = WallType.BORDER_IMPASSABLE;
        world.hpLayer[idx] = 255;
      }
    }
  }

  // 7. Pick spawn point on The Paddocks cul-de-sac matching the iconic Street View angle
  let spawnTargetX = world.widthMeters * 0.5;
  let spawnTargetY = world.heightMeters * 0.5;

  const paddocksWays = data.highways.filter((h) =>
    h.name.toLowerCase().includes('paddocks')
  );
  if (paddocksWays.length > 0) {
    // Spawn on the south stub of The Paddocks (near #3 The Paddocks) looking NNE
    // across the turning circle and central grass island toward the houses
    const southStub = paddocksWays.find((w) =>
      w.points.some((p) => p[1] > 374)
    );
    if (southStub && southStub.points.length >= 2) {
      const pt = southStub.points[Math.min(2, southStub.points.length - 1)];
      spawnTargetX = pt[0];
      spawnTargetY = pt[1];
    } else {
      let bestPt: [number, number] | null = null;
      for (const way of paddocksWays) {
        for (const pt of way.points) {
          if (!bestPt || pt[1] < bestPt[1]) {
            bestPt = pt;
          }
        }
      }
      if (bestPt) {
        spawnTargetX = bestPt[0];
        spawnTargetY = bestPt[1];
      }
    }
  }

  // Find closest residential building to spawnTarget as Home House
  let bestHomeDistSq = Infinity;
  for (const b of world.buildings.values()) {
    if (b.kind !== 'residential') continue;
    const dx = b.centerX - spawnTargetX;
    const dy = b.centerY - spawnTargetY;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestHomeDistSq) {
      bestHomeDistSq = dSq;
      world.homeBuildingId = b.id;
    }
  }

  world.spawnPoint = findNearestWalkablePoint(world, spawnTargetX, spawnTargetY);
  return world;
}
