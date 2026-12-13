import { WallType } from '../world/constants';
import { World } from '../world/World';

interface NodeRecord {
  cx: number;
  cy: number;
  g: number;
  f: number;
  parent: number;
}

const DIRS: [number, number, number][] = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, 1.414],
  [-1, 1, 1.414],
  [1, -1, 1.414],
  [-1, -1, 1.414],
];

function cellTraversalCost(wall: number): number {
  switch (wall) {
    case WallType.EMPTY:
    case WallType.DOOR_OPEN:
      return 1.0;
    case WallType.DOOR_CLOSED:
    case WallType.INTERIOR_WALL:
    case WallType.FENCE:
    case WallType.BARRICADE_WOOD:
      return 7.5; // Zombies prefer open routes but will bash through if needed
    case WallType.BARRICADE_SCRAP:
      return 13.0;
    default:
      return Infinity; // BRICK_WALL, CAR_HULL, BORDER_IMPASSABLE
  }
}

/**
 * Fast, bounded 2D grid A* returning world-meter waypoints (excluding start cell).
 */
export function findGridPath(
  world: World,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  maxExpansions = 550
): { x: number; z: number }[] {
  const sCx = world.worldToCellX(startX);
  const sCy = world.worldToCellY(startZ);
  const gCx = world.worldToCellX(goalX);
  const gCy = world.worldToCellY(goalZ);

  if (sCx === gCx && sCy === gCy) {
    return [{ x: goalX, z: goalZ }];
  }

  const w = world.widthCells;
  const startIdx = sCy * w + sCx;
  const goalIdx = gCy * w + gCx;

  const gScore = new Map<number, number>();
  const closed = new Set<number>();
  const parentMap = new Map<number, number>();

  const open: NodeRecord[] = [];
  const hStart = Math.hypot(gCx - sCx, gCy - sCy);
  gScore.set(startIdx, 0);
  open.push({ cx: sCx, cy: sCy, g: 0, f: hStart, parent: -1 });

  let bestIdx = startIdx;
  let bestH = hStart;
  let expansions = 0;

  while (open.length > 0 && expansions < maxExpansions) {
    // Pop lowest f-score (small open list, simple linear scan is very fast)
    let minI = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[minI].f) minI = i;
    }
    const cur = open[minI];
    open[minI] = open[open.length - 1];
    open.pop();

    const curIdx = cur.cy * w + cur.cx;
    if (closed.has(curIdx)) continue;
    closed.add(curIdx);
    expansions++;

    if (curIdx === goalIdx) {
      bestIdx = curIdx;
      break;
    }

    const hCur = Math.hypot(gCx - cur.cx, gCy - cur.cy);
    if (hCur < bestH) {
      bestH = hCur;
      bestIdx = curIdx;
    }

    for (const [dx, dy, stepBase] of DIRS) {
      const nx = cur.cx + dx;
      const ny = cur.cy + dy;
      if (!world.inBounds(nx, ny)) continue;
      const nIdx = ny * w + nx;
      if (closed.has(nIdx)) continue;

      const cost = cellTraversalCost(world.wallLayer[nIdx]);
      if (!Number.isFinite(cost)) continue;

      // Prevent diagonal corner cutting through solid walls
      if (dx !== 0 && dy !== 0) {
        const c1 = cellTraversalCost(world.wallLayer[cur.cy * w + nx]);
        const c2 = cellTraversalCost(world.wallLayer[ny * w + cur.cx]);
        if (c1 > 2 || c2 > 2) continue;
      }

      const tentativeG = cur.g + stepBase * cost;
      const prevG = gScore.get(nIdx);
      if (prevG === undefined || tentativeG < prevG) {
        gScore.set(nIdx, tentativeG);
        parentMap.set(nIdx, curIdx);
        const h = Math.hypot(gCx - nx, gCy - ny);
        open.push({ cx: nx, cy: ny, g: tentativeG, f: tentativeG + h, parent: curIdx });
      }
    }
  }

  // Reconstruct path from bestIdx back to startIdx
  const raw: { x: number; z: number }[] = [];
  let trace = bestIdx;
  let guard = 0;
  while (trace !== startIdx && guard++ < 250) {
    const cy = Math.floor(trace / w);
    const cx = trace - cy * w;
    raw.push({ x: (cx + 0.5) * 0.5, z: (cy + 0.5) * 0.5 });
    const p = parentMap.get(trace);
    if (p === undefined) break;
    trace = p;
  }

  raw.reverse();
  // Subsample every 2nd cell for smoother movement while preserving last waypoint
  const smoothed: { x: number; z: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (i % 2 === 1 || i === raw.length - 1) {
      smoothed.push(raw[i]);
    }
  }
  return smoothed;
}
