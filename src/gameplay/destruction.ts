import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { CarVisualHandles, updateCarDamageVisuals } from '../paddocks/carBuilder';
import { CELL_SIZE, GroundType, WallType } from '../world/constants';
import { World } from '../world/World';
import { ParticleSystem } from './particles';

export type MaterialClass = 'glass' | 'wood' | 'metal' | 'brick';

export type WeaponId =
  | 'crowbar'
  | 'sledgehammer'
  | 'axe'
  | 'bow'
  | 'crossbow'
  | 'shotgun';

export type AmmoType = 'none' | 'arrows' | 'shells';

export interface WeaponDef {
  id: WeaponId;
  label: string;
  shortLabel: string;
  isRanged: boolean;
  ammoType: AmmoType;
  reach: number;
  cooldown: number;
  noiseRadius: number;
  damage: Record<MaterialClass, number>;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  crowbar: {
    id: 'crowbar',
    label: 'Crowbar',
    shortLabel: 'Crowbar',
    isRanged: false,
    ammoType: 'none',
    reach: 2.75,
    cooldown: 0.3,
    noiseRadius: 10,
    damage: { glass: 40, wood: 28, metal: 14, brick: 0 },
  },
  sledgehammer: {
    id: 'sledgehammer',
    label: 'Sledgehammer',
    shortLabel: 'Sledge',
    isRanged: false,
    ammoType: 'none',
    reach: 2.95,
    cooldown: 0.55,
    noiseRadius: 18,
    damage: { glass: 65, wood: 60, metal: 36, brick: 55 },
  },
  axe: {
    id: 'axe',
    label: 'Fire Axe',
    shortLabel: 'Axe',
    isRanged: false,
    ammoType: 'none',
    reach: 2.85,
    cooldown: 0.36,
    noiseRadius: 14,
    damage: { glass: 55, wood: 58, metal: 18, brick: 0 },
  },
  bow: {
    id: 'bow',
    label: 'Hunting Bow',
    shortLabel: 'Bow',
    isRanged: true,
    ammoType: 'arrows',
    reach: 45,
    cooldown: 0.72,
    noiseRadius: 0, // Silent stealth weapon!
    damage: { glass: 40, wood: 8, metal: 0, brick: 0 },
  },
  crossbow: {
    id: 'crossbow',
    label: 'Crossbow',
    shortLabel: 'X-Bow',
    isRanged: true,
    ammoType: 'arrows',
    reach: 65,
    cooldown: 1.05,
    noiseRadius: 5,
    damage: { glass: 50, wood: 14, metal: 4, brick: 0 },
  },
  shotgun: {
    id: 'shotgun',
    label: '12g Shotgun',
    shortLabel: 'Shotgun',
    isRanged: true,
    ammoType: 'shells',
    reach: 28,
    cooldown: 0.92,
    noiseRadius: 44, // Loud UK countryside 12-gauge blast!
    damage: { glass: 80, wood: 48, metal: 24, brick: 0 },
  },
};

export interface OrientedFootprint {
  cx: number;
  cz: number;
  w: number;
  d: number;
  yaw: number;
}

export interface DestructibleTarget {
  id: number;
  name: string;
  material: MaterialClass;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  root: THREE.Object3D;
  hitMeshes: THREE.Object3D[];
  worldCenter: THREE.Vector3;
  footprint?: OrientedFootprint;
  drops?: { wood?: number; scrap?: number };
  isDoor?: boolean;
  doorPivot?: THREE.Object3D;
  lockBar?: THREE.Object3D;
  doorOpen?: boolean;
  isCar?: boolean;
  carVisuals?: CarVisualHandles;
  carSearched?: boolean;
  alarmTriggered?: boolean;
  alarmTimer?: number;
  alarmBeepTimer?: number;
  isBarricade?: boolean;
  smoking?: boolean;
  burning?: boolean;
  fireTimer?: number;
  joltTimer?: number;
  basePos?: THREE.Vector3;
  damageMarks?: THREE.Mesh[];
  onDestroyed?: () => void;
}

export interface HitOutcome {
  hit: boolean;
  target?: DestructibleTarget;
  blockedByMaterial?: boolean;
  destroyed?: boolean;
  exploded?: boolean;
  drops?: { wood: number; scrap: number };
  message?: string;
}

function setFootprintCells(
  world: World,
  fp: OrientedFootprint,
  wallType: number,
  setRubble = false
): void {
  const cos = Math.cos(fp.yaw);
  const sin = Math.sin(fp.yaw);
  const radius = Math.hypot(fp.w * 0.5, fp.d * 0.5) + 0.5;
  const minGx = Math.max(0, Math.floor((fp.cx - radius) / CELL_SIZE));
  const maxGx = Math.min(world.widthCells - 1, Math.ceil((fp.cx + radius) / CELL_SIZE));
  const minGz = Math.max(0, Math.floor((fp.cz - radius) / CELL_SIZE));
  const maxGz = Math.min(world.heightCells - 1, Math.ceil((fp.cz + radius) / CELL_SIZE));

  for (let gz = minGz; gz <= maxGz; gz++) {
    const wz = (gz + 0.5) * CELL_SIZE;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const wx = (gx + 0.5) * CELL_SIZE;
      const dx = wx - fp.cx;
      const dz = wz - fp.cz;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= fp.w * 0.5 && Math.abs(lz) <= fp.d * 0.5) {
        const idx = gz * world.widthCells + gx;
        world.wallLayer[idx] = wallType;
        world.hpLayer[idx] = wallType === WallType.EMPTY ? 0 : 180;
        if (setRubble) {
          world.groundLayer[idx] = GroundType.RUBBLE;
        }
      }
    }
  }
}

export class DestructibleManager {
  private targets = new Map<number, DestructibleTarget>();
  private raycastMeshes: THREE.Object3D[] = [];
  private nextId = 1;
  private raycaster = new THREE.Raycaster();
  private rubbleGroup = new THREE.Group();
  private rubbleGeo = new THREE.BoxGeometry(0.28, 0.14, 0.24);
  private crackGeo = new THREE.BoxGeometry(0.32, 0.055, 0.055);
  private crackMat = new THREE.MeshBasicMaterial({ color: '#1a1412' });
  private marksGroup = new THREE.Group();

  private world: World;
  private particles: ParticleSystem;

  constructor(world: World, particles: ParticleSystem, scene: THREE.Scene) {
    this.world = world;
    this.particles = particles;
    scene.add(this.rubbleGroup);
    scene.add(this.marksGroup);
  }

  register(opts: {
    name: string;
    material: MaterialClass;
    maxHp: number;
    root: THREE.Object3D;
    hitMeshes?: THREE.Object3D[];
    worldCenter: THREE.Vector3;
    footprint?: OrientedFootprint;
    wallType?: number;
    drops?: { wood?: number; scrap?: number };
    isDoor?: boolean;
    doorPivot?: THREE.Object3D;
    lockBar?: THREE.Object3D;
    isCar?: boolean;
    carVisuals?: CarVisualHandles;
    isBarricade?: boolean;
    onDestroyed?: () => void;
  }): DestructibleTarget {
    const id = this.nextId++;
    const hitMeshes: THREE.Object3D[] = [];

    if (opts.hitMeshes && opts.hitMeshes.length > 0) {
      for (const m of opts.hitMeshes) {
        m.userData.destructibleId = id;
        hitMeshes.push(m);
        this.raycastMeshes.push(m);
      }
    } else {
      opts.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.userData.destructibleId = id;
          hitMeshes.push(obj);
          this.raycastMeshes.push(obj);
        }
      });
    }

    const target: DestructibleTarget = {
      id,
      name: opts.name,
      material: opts.material,
      hp: opts.maxHp,
      maxHp: opts.maxHp,
      destroyed: false,
      root: opts.root,
      hitMeshes,
      worldCenter: opts.worldCenter.clone(),
      footprint: opts.footprint,
      drops: opts.drops,
      isDoor: opts.isDoor,
      doorPivot: opts.doorPivot,
      lockBar: opts.lockBar,
      doorOpen: false,
      isCar: opts.isCar,
      carVisuals: opts.carVisuals,
      isBarricade: opts.isBarricade,
      smoking: false,
      burning: false,
      fireTimer: 0,
      joltTimer: 0,
      basePos: opts.root.position.clone(),
      damageMarks: [],
      onDestroyed: opts.onDestroyed,
    };

    if (opts.footprint && opts.wallType !== undefined) {
      setFootprintCells(this.world, opts.footprint, opts.wallType, false);
    }

    this.targets.set(id, target);
    return target;
  }

  raycastFromRay(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number
  ): { target: DestructibleTarget; point: THREE.Vector3; distance: number } | null {
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(this.raycastMeshes, false);
    for (const h of hits) {
      const id = h.object.userData.destructibleId as number | undefined;
      if (id === undefined) continue;
      const target = this.targets.get(id);
      if (!target || target.destroyed || !h.object.visible) continue;
      return { target, point: h.point, distance: h.distance };
    }
    return null;
  }

  damageTargetDirectly(
    target: DestructibleTarget,
    dmg: number,
    hitPoint: THREE.Vector3
  ): HitOutcome {
    return this.applyDamage(target, dmg, hitPoint);
  }

  raycastFromCamera(
    camera: THREE.Camera,
    maxDistance: number
  ): { target: DestructibleTarget; point: THREE.Vector3; distance: number } | null {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(this.raycastMeshes, false);
    for (const h of hits) {
      const id = h.object.userData.destructibleId as number | undefined;
      if (id === undefined) continue;
      const target = this.targets.get(id);
      if (!target || target.destroyed || !h.object.visible) continue;
      return { target, point: h.point, distance: h.distance };
    }
    return null;
  }

  searchCarBoot(target: DestructibleTarget): {
    searched: boolean;
    alarmSetOff: boolean;
    reward: { scrap: number; bandages: number; food: number; shells: number; fuel: number; label: string };
  } {
    if (!target.isCar || target.destroyed || target.carSearched) {
      return {
        searched: false,
        alarmSetOff: false,
        reward: { scrap: 0, bandages: 0, food: 0, shells: 0, fuel: 0, label: '' },
      };
    }
    target.carSearched = true;
    let alarmSetOff = false;
    if (!target.alarmTriggered && Math.random() < 0.3) {
      target.alarmTriggered = true;
      target.alarmTimer = 8.0;
      target.alarmBeepTimer = 0;
      alarmSetOff = true;
    }

    const r = Math.random();
    if (r < 0.32) {
      return {
        searched: true,
        alarmSetOff,
        reward: { scrap: 3, bandages: 0, food: 0, shells: 0, fuel: 1, label: 'Toolbox + Siphoned Petrol (+3 Scrap, +1 Fuel)' },
      };
    } else if (r < 0.56) {
      return {
        searched: true,
        alarmSetOff,
        reward: { scrap: 0, bandages: 1, food: 0, shells: 0, fuel: 1, label: 'First-Aid Kit + Siphoned Petrol (+1 Bandage, +1 Fuel)' },
      };
    } else if (r < 0.78) {
      return {
        searched: true,
        alarmSetOff,
        reward: { scrap: 0, bandages: 0, food: 1, shells: 0, fuel: 1, label: 'Shopping Bag + Siphoned Petrol (+1 Food, +1 Fuel)' },
      };
    } else {
      return {
        searched: true,
        alarmSetOff,
        reward: { scrap: 0, bandages: 0, food: 0, shells: 2, fuel: 1, label: 'Glovebox Shells + Siphoned Petrol (+2 Shells, +1 Fuel)' },
      };
    }
  }

  toggleDoor(target: DestructibleTarget): boolean {
    if (!target.isDoor || target.destroyed || !target.doorPivot) return false;
    target.doorOpen = !target.doorOpen;
    target.doorPivot.rotation.y = target.doorOpen ? -Math.PI * 0.52 : 0;
    if (target.lockBar) {
      // Lift locking bar when opened, drop flat across frame when locked!
      target.lockBar.rotation.z = target.doorOpen ? 0.65 : 0;
      target.lockBar.position.y = target.doorOpen ? 1.48 : 1.12;
    }
    if (target.footprint) {
      setFootprintCells(
        this.world,
        target.footprint,
        target.doorOpen ? WallType.DOOR_OPEN : WallType.DOOR_CLOSED,
        false
      );
    }
    return true;
  }

  attackFromCamera(camera: THREE.Camera, weapon: WeaponDef): HitOutcome {
    const hit = this.raycastFromCamera(camera, weapon.reach);
    if (!hit) return { hit: false };

    const { target, point } = hit;
    const dmg = weapon.damage[target.material];

    if (dmg <= 0) {
      this.particles.spawnSparks(point, 9);
      return {
        hit: true,
        target,
        blockedByMaterial: true,
        message: `${weapon.label} can't break ${target.material} — find a Sledgehammer!`,
      };
    }

    return this.applyDamage(target, dmg, point);
  }

  private materialDebrisColor(mat: MaterialClass): string {
    switch (mat) {
      case 'glass':
        return '#93c5fd';
      case 'wood':
        return '#9a6b3e';
      case 'metal':
        return '#64748b';
      case 'brick':
        return '#8f4c3a';
    }
  }

  private spawnRubblePile(center: THREE.Vector3, mat: MaterialClass): void {
    const color = this.materialDebrisColor(mat);
    const rubbleMat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const count = mat === 'glass' ? 5 : 8;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.rubbleGeo, rubbleMat);
      const s = 0.6 + Math.random() * 0.9;
      m.scale.set(s, mat === 'glass' ? 0.18 : s * 0.7, s);
      m.position.set(
        center.x + (Math.random() - 0.5) * 1.1,
        0.07,
        center.z + (Math.random() - 0.5) * 1.1
      );
      m.rotation.set(
        Math.random() * 0.4,
        Math.random() * Math.PI * 2,
        Math.random() * 0.4
      );
      m.receiveShadow = true;
      this.rubbleGroup.add(m);
    }
  }

  private applyDamage(
    target: DestructibleTarget,
    dmg: number,
    hitPoint: THREE.Vector3
  ): HitOutcome {
    if (target.destroyed) return { hit: false };

    target.hp = Math.max(0, target.hp - dmg);
    target.joltTimer = 0.14;

    this.particles.spawnDebris(
      hitPoint,
      this.materialDebrisColor(target.material),
      target.material === 'glass' ? 14 : 9,
      target.material === 'glass' ? 4.0 : 3.0,
      target.material === 'glass' ? 0.06 : 0.09
    );

    const hpRatio = target.hp / target.maxHp;

    // Diegetic visual damage directly on the object!
    if (target.isCar && target.carVisuals) {
      // Trigger blaring UK Car Alarm on first hit!
      if (!target.alarmTriggered && target.hp > 0) {
        target.alarmTriggered = true;
        if (Math.random() < 0.7) {
          target.alarmTimer = 8.0;
          target.alarmBeepTimer = 0;
        }
      }
      const stageChanged = updateCarDamageVisuals(target.carVisuals, hpRatio);
      if (stageChanged && target.carVisuals.damageStage === 1) {
        // Shatter windscreen glass burst when car enters stage 1 damage
        this.particles.spawnDebris(
          new THREE.Vector3(target.worldCenter.x, 1.15, target.worldCenter.z),
          '#93c5fd',
          14,
          3.8,
          0.06
        );
      }
      if (hpRatio <= 0.72 && target.hp > 0) {
        target.smoking = true;
      }
      if (hpRatio <= 0.35 && target.hp > 0) {
        target.burning = true;
      }
    } else if (target.hp > 0 && target.material !== 'glass') {
      // Spawn visible jagged crack/splinter marks directly at the impact spot!
      const marks = target.damageMarks ?? (target.damageMarks = []);
      if (marks.length < 10) {
        const crack = new THREE.Mesh(this.crackGeo, this.crackMat);
        crack.position.copy(hitPoint);
        crack.rotation.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI
        );
        const s = 0.75 + (1 - hpRatio) * 0.9;
        crack.scale.set(s, s * 0.85, s * 0.85);
        this.marksGroup.add(crack);
        marks.push(crack);
      }
    }

    if (target.hp > 0) {
      return { hit: true, target };
    }

    // Destroyed!
    target.destroyed = true;
    target.root.visible = false;
    for (const m of target.hitMeshes) {
      m.visible = false;
    }
    if (target.damageMarks) {
      for (const mk of target.damageMarks) {
        this.marksGroup.remove(mk);
      }
      target.damageMarks.length = 0;
    }
    if (target.onDestroyed) {
      target.onDestroyed();
    }

    if (target.footprint) {
      setFootprintCells(this.world, target.footprint, WallType.EMPTY, true);
    }

    this.spawnRubblePile(target.worldCenter, target.material);

    const drops = {
      wood: target.drops?.wood ?? 0,
      scrap: target.drops?.scrap ?? 0,
    };

    let exploded = false;
    if (target.isCar) {
      exploded = true;
      this.particles.spawnExplosion(target.worldCenter);
      // AoE blast damages nearby destructibles within 5.0m!
      for (const other of this.targets.values()) {
        if (other.destroyed || other.id === target.id) continue;
        const dist = other.worldCenter.distanceTo(target.worldCenter);
        if (dist <= 5.2) {
          this.applyDamage(other, 160, other.worldCenter);
        }
      }
    }

    return {
      hit: true,
      target,
      destroyed: true,
      exploded,
      drops,
      message: exploded
        ? 'Car exploded!'
        : `Smashed ${target.name}${drops.wood ? ` (+${drops.wood} Wood)` : ''}${drops.scrap ? ` (+${drops.scrap} Scrap)` : ''}`,
    };
  }

  getActiveBarricadePositions(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const t of this.targets.values()) {
      if (!t.destroyed && t.isBarricade) {
        out.push({ x: t.worldCenter.x, z: t.worldCenter.z });
      }
    }
    return out;
  }

  repairTarget(target: DestructibleTarget, amount: number): boolean {
    if (target.destroyed || target.hp >= target.maxHp) return false;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    // Clear damage crack marks as it gets repaired
    if (target.damageMarks && target.damageMarks.length > 0 && target.hp > target.maxHp * 0.7) {
      for (const mk of target.damageMarks) {
        this.marksGroup.remove(mk);
      }
      target.damageMarks.length = 0;
    }
    return true;
  }

  /**
   * Used by zombies to bash closed doors, fences, interior walls, or barricades blocking their path.
   */
  damageNearestBashable(x: number, z: number, radius: number, dmg: number): boolean {
    let best: DestructibleTarget | null = null;
    let bestDist = radius;
    for (const t of this.targets.values()) {
      if (t.destroyed) continue;
      if (t.material !== 'wood' && t.material !== 'glass' && !t.isBarricade) continue;
      if (t.isDoor && t.doorOpen) continue;
      const dist = Math.hypot(t.worldCenter.x - x, t.worldCenter.z - z);
      if (dist < bestDist) {
        bestDist = dist;
        best = t;
      }
    }
    if (!best) return false;
    this.applyDamage(best, dmg, best.worldCenter);
    return true;
  }

  update(dt: number): { alarmPositions: THREE.Vector3[] } {
    const alarmPositions: THREE.Vector3[] = [];
    for (const target of this.targets.values()) {
      if (target.destroyed) continue;

      // Blaring UK Car Alarm!
      if (target.alarmTimer && target.alarmTimer > 0) {
        target.alarmTimer = Math.max(0, target.alarmTimer - dt);
        target.alarmBeepTimer = (target.alarmBeepTimer ?? 0) - dt;
        if (target.alarmBeepTimer <= 0) {
          target.alarmBeepTimer = 0.65;
          sfx.playCarAlarmBeep();
          alarmPositions.push(target.worldCenter);
        }
      }

      // Subtle tactile hit-jolt rattle on struck objects
      if (target.joltTimer && target.joltTimer > 0 && target.basePos && !target.isDoor) {
        target.joltTimer = Math.max(0, target.joltTimer - dt);
        if (target.joltTimer > 0) {
          const amp = target.joltTimer * 0.16;
          target.root.position.set(
            target.basePos.x + (Math.random() - 0.5) * amp,
            target.basePos.y,
            target.basePos.z + (Math.random() - 0.5) * amp
          );
        } else {
          target.root.position.copy(target.basePos);
        }
      }

      if (target.burning) {
        target.fireTimer = (target.fireTimer ?? 0) + dt;
        if (target.fireTimer >= 0.07) {
          target.fireTimer = 0;
          this.particles.spawnFireSmoke(target.worldCenter);
        }
        this.applyDamage(target, 6 * dt, target.worldCenter);
      } else if (target.smoking) {
        target.fireTimer = (target.fireTimer ?? 0) + dt;
        if (target.fireTimer >= 0.24) {
          target.fireTimer = 0;
          this.particles.spawnFireSmoke(target.worldCenter);
        }
      }
    }
    return { alarmPositions };
  }
}
