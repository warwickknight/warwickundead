import * as THREE from 'three';

export interface BedSpot {
  id: number;
  houseName: string;
  position: THREE.Vector3;
}

export interface BarricadeSocket {
  id: number;
  kind: 'door' | 'window';
  position: THREE.Vector3;
  yaw: number;
  width: number;
  height: number;
  occupied: boolean;
  doorDestructibleId?: number;
}

export interface UpperFloorZone {
  houseX: number;
  houseZ: number;
  yaw: number;
  halfW: number;
  halfD: number;
  floorY: number;
  // Staircase local bounds (bottom at stairZ0 -> top at stairZ1)
  stairX: number;
  stairHalfW: number;
  stairZBottom: number;
  stairZTop: number;
}

export class InteriorRegistry {
  readonly beds: BedSpot[] = [];
  readonly sockets: BarricadeSocket[] = [];
  readonly upperFloors: UpperFloorZone[] = [];
  private nextBedId = 1;
  private nextSocketId = 1;

  registerBed(houseName: string, position: THREE.Vector3): BedSpot {
    const bed: BedSpot = {
      id: this.nextBedId++,
      houseName,
      position: position.clone(),
    };
    this.beds.push(bed);
    return bed;
  }

  registerSocket(opts: Omit<BarricadeSocket, 'id' | 'occupied'>): BarricadeSocket {
    const socket: BarricadeSocket = {
      id: this.nextSocketId++,
      occupied: false,
      ...opts,
    };
    this.sockets.push(socket);
    return socket;
  }

  registerUpperFloor(zone: UpperFloorZone): void {
    this.upperFloors.push(zone);
  }

  findNearestBed(x: number, y: number, z: number, maxRange = 2.6): BedSpot | null {
    let best: BedSpot | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const bed of this.beds) {
      if (Math.abs(bed.position.y - (y + 0.5)) > 1.8) continue; // Same floor
      const dx = bed.position.x - x;
      const dz = bed.position.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = bed;
      }
    }
    return best;
  }

  findAimedSocket(
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    maxRange = 3.4
  ): BarricadeSocket | null {
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    let best: BarricadeSocket | null = null;
    let bestScore = Infinity;

    for (const s of this.sockets) {
      if (s.occupied) continue;
      if (Math.abs(s.position.y - (playerY + 1.2)) > 1.7) continue; // Same floor
      const dx = s.position.x - playerX;
      const dz = s.position.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange || dist < 0.4) continue;

      const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
      if (dot < 0.62) continue;

      const score = dist * (1.4 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  /**
   * Evaluates staircase ramp height and upper-floor containment for 2-storey houses.
   */
  sampleVerticalZone(
    wx: number,
    wz: number,
    currentFloorY: number
  ): {
    inUpperZone: UpperFloorZone | null;
    onStairs: boolean;
    targetFloorY: number;
    insideUpperBounds: boolean;
  } {
    for (const z of this.upperFloors) {
      const dx = wx - z.houseX;
      const dz = wz - z.houseZ;
      const cos = Math.cos(z.yaw);
      const sin = Math.sin(z.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      if (Math.abs(lx) > z.halfW + 0.5 || Math.abs(lz) > z.halfD + 0.5) continue;

      const minStairZ = Math.min(z.stairZBottom, z.stairZTop);
      const maxStairZ = Math.max(z.stairZBottom, z.stairZTop);
      const onStairs =
        Math.abs(lx - z.stairX) <= z.stairHalfW &&
        lz >= minStairZ - 0.25 &&
        lz <= maxStairZ + 0.25;

      if (onStairs) {
        const t = Math.max(
          0,
          Math.min(1, (lz - z.stairZBottom) / (z.stairZTop - z.stairZBottom))
        );
        return {
          inUpperZone: z,
          onStairs: true,
          targetFloorY: 0.08 + t * (z.floorY - 0.08),
          insideUpperBounds: true,
        };
      }

      if (currentFloorY >= z.floorY * 0.55) {
        const insideUpperBounds =
          Math.abs(lx) <= z.halfW - 0.55 && Math.abs(lz) <= z.halfD - 0.55;
        return {
          inUpperZone: z,
          onStairs: false,
          targetFloorY: z.floorY,
          insideUpperBounds,
        };
      }
    }

    return {
      inUpperZone: null,
      onStairs: false,
      targetFloorY: 0,
      insideUpperBounds: false,
    };
  }
}
