import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { World } from '../world/World';
import { DayNightCycle } from './dayNight';
import { DestructibleManager, WeaponDef } from './destruction';
import { ParticleSystem } from './particles';
import { findGridPath } from './pathfinding';

export type ZombieArchetype = 'shambler' | 'runner' | 'brute';

export interface ZombieSpawnNode {
  id: number;
  x: number;
  z: number;
  kind: 'indoor' | 'night_prowler';
  archetype: ZombieArchetype;
  triggerRadius: number;
  status: 'untriggered' | 'alive' | 'cleared';
}

export interface Zombie {
  id: number;
  spawnNodeId: number;
  archetype: ZombieArchetype;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  bashDamage: number;
  meleeDamage: number;
  radius: number;
  state: 'sleeper' | 'hunting' | 'investigating';
  investigateX: number;
  investigateZ: number;
  investigateTimer: number;
  root: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torsoMat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  walkPhase: number;
  path: { x: number; z: number }[];
  repathTimer: number;
  attackTimer: number;
  bashTimer: number;
  hitFlashTimer: number;
  burnSmokeTimer: number;
  knockVx: number;
  knockVz: number;
  dead: boolean;
}

export interface FallenCorpse {
  root: THREE.Group;
  fallProgress: number;
  fallDir: number;
  despawnTimer: number;
}

export class ZombieManager {
  private zombies: Zombie[] = [];
  private corpses: FallenCorpse[] = [];
  private spawnNodes: ZombieSpawnNode[] = [];
  private nextId = 1;
  private nextNodeId = 1;
  private group = new THREE.Group();
  private splatterGroup = new THREE.Group();
  private splatterGeo = new THREE.CircleGeometry(0.45, 9);
  private splatterMat = new THREE.MeshBasicMaterial({
    color: '#4c0d0d',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  private world: World;
  private particles: ParticleSystem;
  private destructibles: DestructibleManager;
  private groanTimer = 3.5;

  killCount = 0;
  areaClearedNotified = false;
  onZombieKilled?: (x: number, z: number, archetype: ZombieArchetype, byArrow: boolean) => void;

  constructor(
    world: World,
    particles: ParticleSystem,
    destructibles: DestructibleManager,
    scene: THREE.Scene
  ) {
    this.world = world;
    this.particles = particles;
    this.destructibles = destructibles;
    this.splatterGeo.rotateX(-Math.PI / 2);
    scene.add(this.group);
    scene.add(this.splatterGroup);
  }

  private spawnBloodSplatter(x: number, z: number, scale = 1): void {
    if (this.splatterGroup.children.length > 48) {
      this.splatterGroup.remove(this.splatterGroup.children[0]);
    }
    const splat = new THREE.Mesh(this.splatterGeo, this.splatterMat);
    splat.position.set(x + (Math.random() - 0.5) * 0.35, 0.055, z + (Math.random() - 0.5) * 0.35);
    const s = scale * (0.65 + Math.random() * 0.7);
    splat.scale.set(s, 1, s * (0.75 + Math.random() * 0.5));
    splat.rotation.y = Math.random() * Math.PI * 2;
    this.splatterGroup.add(splat);
  }

  /** Active spawned zombies currently alive in the world */
  get activeCount(): number {
    return this.zombies.length;
  }

  /** Total zombies still un-cleared in the area (untriggered seed points + currently alive) */
  get remainingCount(): number {
    let count = 0;
    for (const node of this.spawnNodes) {
      if (node.status !== 'cleared') count++;
    }
    return count;
  }

  get totalSeeded(): number {
    return this.spawnNodes.length;
  }

  getClearedNodeIds(): number[] {
    return this.spawnNodes.filter((n) => n.status === 'cleared').map((n) => n.id);
  }

  getActiveHuntingPositions(): { x: number; z: number }[] {
    return this.zombies
      .filter((z) => !z.dead && z.state !== 'sleeper')
      .map((z) => ({ x: z.x, z: z.z }));
  }

  /**
   * Alerts zombies within `radius` meters of a loud sound (decoy bottle, car blast, breaking glass).
   */
  alertNoise(x: number, z: number, radius: number): number {
    let alerted = 0;
    const rSq = radius * radius;
    for (const zmb of this.zombies) {
      if (zmb.dead) continue;
      const dx = zmb.x - x;
      const dz = zmb.z - z;
      if (dx * dx + dz * dz <= rSq) {
        zmb.state = 'investigating';
        zmb.investigateX = x;
        zmb.investigateZ = z;
        zmb.investigateTimer = 8.0;
        zmb.repathTimer = 0;
        alerted++;
      }
    }
    return alerted;
  }

  applyClearedNodeIds(ids: number[], savedKills: number): void {
    const idSet = new Set(ids);
    for (const node of this.spawnNodes) {
      if (idSet.has(node.id)) {
        node.status = 'cleared';
      }
    }
    this.killCount = savedKills;
  }

  hasNearbyThreat(x: number, z: number, radius = 4.6): boolean {
    const rSq = radius * radius;
    for (const zmb of this.zombies) {
      if (zmb.dead) continue;
      const dx = zmb.x - x;
      const dz = zmb.z - z;
      if (dx * dx + dz * dz <= rSq) return true;
    }
    return false;
  }

  private createZombieMesh(archetype: ZombieArchetype): {
    root: THREE.Group;
    upperBody: THREE.Group;
    headGroup: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    torsoMat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
  } {
    const root = new THREE.Group();
    const variant = this.nextId;

    // Archetype-distinct clothing & eyes
    const coatPalette =
      archetype === 'brute'
        ? ['#a16207', '#713f12', '#3f3f46'] // Hi-vis / heavy workman jackets
        : archetype === 'runner'
          ? ['#1e293b', '#312e81', '#3f1d2b'] // Dark hoodies
          : ['#394635', '#4b3f36', '#2b3847', '#4e483c', '#3b333d', '#34413e'];
    const pantsPalette = ['#23272e', '#2d3138', '#332d28', '#1f2937'];
    const skinPalette = ['#7d8d73', '#849178', '#707d68', '#89927c'];

    const baseHex = coatPalette[variant % coatPalette.length];
    const baseColor = new THREE.Color(baseHex);

    const torsoMat = new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.92 });
    const innerShirtMat = new THREE.MeshStandardMaterial({ color: '#5c3b34', roughness: 0.95 });
    const skinMat = new THREE.MeshStandardMaterial({
      color: skinPalette[variant % skinPalette.length],
      roughness: 0.85,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsPalette[variant % pantsPalette.length],
      roughness: 0.95,
    });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88 });
    const hairMat = new THREE.MeshStandardMaterial({
      color: variant % 3 === 0 ? '#27201c' : variant % 3 === 1 ? '#3f3832' : '#52525b',
      roughness: 0.96,
    });
    const socketMat = new THREE.MeshBasicMaterial({ color: '#181a17' });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: archetype === 'runner' ? '#f87171' : archetype === 'brute' ? '#fb923c' : '#fde047',
    });

    // Articulated Legs with boots
    const makeLeg = (side: -1 | 1): THREE.Group => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, 0.82, 0);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), pantsMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      hip.add(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.36, 7), pantsMat);
      shin.position.set(0, -0.56, -0.02);
      shin.castShadow = true;
      hip.add(shin);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.24), bootMat);
      boot.position.set(0, -0.77, 0.04);
      boot.castShadow = true;
      hip.add(boot);

      return hip;
    };

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    root.add(leftLeg);
    root.add(rightLeg);

    // Pelvis
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
    pelvis.position.set(0, 0.84, 0);
    root.add(pelvis);

    // Upper body group (hunches forward & sways as zombie shambles)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.9, 0);
    upperBody.rotation.x = 0.18;
    root.add(upperBody);

    // Torso coat + stained undershirt V-panel + ragged shoulders
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), torsoMat);
    torso.position.set(0, 0.28, 0);
    torso.castShadow = true;
    upperBody.add(torso);

    const chestStain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.255), innerShirtMat);
    chestStain.position.set(0, 0.28, 0.005);
    upperBody.add(chestStain);

    // Coat collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 8), torsoMat);
    collar.position.set(0, 0.57, 0.01);
    upperBody.add(collar);

    // Gaunt Head Group (tilted eerily to one side)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.62, 0.04);
    headGroup.rotation.z = (variant % 2 === 0 ? 1 : -1) * 0.12;
    upperBody.add(headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 7), skinMat);
    neck.position.y = 0.03;
    headGroup.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.26, 0.24), skinMat);
    skull.position.set(0, 0.19, 0.02);
    skull.castShadow = true;
    headGroup.add(skull);

    // Gaunt jaw
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.18), skinMat);
    jaw.position.set(0, 0.06, 0.04);
    headGroup.add(jaw);

    // Dark mouth cavity
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.02), socketMat);
    mouth.position.set(0, 0.09, 0.142);
    headGroup.add(mouth);

    // Sparse disheveled hair cap
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.09, 0.255), hairMat);
    hair.position.set(0, 0.3, 0.01);
    headGroup.add(hair);

    // Sunken eye sockets + pale glowing pupils
    for (const ex of [-0.055, 0.055]) {
      const sock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), socketMat);
      sock.position.set(ex, 0.2, 0.136);
      headGroup.add(sock);

      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.022), eyeMat);
      eye.position.set(ex, 0.2, 0.142);
      headGroup.add(eye);
    }

    // Articulated Outstretched Arms (upper arm + bent forearm + pale clawing hand)
    const makeArm = (side: -1 | 1): THREE.Group => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.5, 0.02);
      shoulder.rotation.x = -Math.PI * 0.42;
      shoulder.rotation.z = side * 0.08;

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.32, 7), torsoMat);
      upper.position.y = -0.15;
      upper.castShadow = true;
      shoulder.add(upper);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.28, 7), skinMat);
      forearm.position.set(0, -0.4, 0.05);
      forearm.rotation.x = -0.28;
      forearm.castShadow = true;
      shoulder.add(forearm);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.05), skinMat);
      hand.position.set(0, -0.56, 0.1);
      shoulder.add(hand);

      return shoulder;
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    upperBody.add(leftArm);
    upperBody.add(rightArm);

    // Archetype proportions
    if (archetype === 'brute') {
      root.scale.set(1.22, 1.12, 1.22);
    } else if (archetype === 'runner') {
      root.scale.set(0.88, 0.96, 0.9);
    } else {
      const heightScale = 0.93 + (variant % 5) * 0.035;
      root.scale.set(heightScale, heightScale, heightScale);
    }

    return { root, upperBody, headGroup, leftArm, rightArm, leftLeg, rightLeg, torsoMat, baseColor };
  }

  /**
   * Registers deterministic seeded zombie spawn points across The Paddocks.
   * Each node spawns at most once when the player is within its vicinity,
   * and stays permanently cleared once that zombie is killed.
   */
  seedPaddocksSpawns(): void {
    // 1. Indoor sleeper seeds inside non-Home Paddocks houses
    for (const b of this.world.buildings.values()) {
      if (b.id === this.world.homeBuildingId) continue;

      const candidateOffsets: [number, number][] = [
        [0.4, 1.2],
        [-1.3, -1.6],
      ];
      let placedForHouse = 0;
      for (const [ox, oz] of candidateOffsets) {
        const sx = b.centerX + ox;
        const sz = b.centerY + oz;
        const cx = this.world.worldToCellX(sx);
        const cy = this.world.worldToCellY(sz);
        if (this.world.getRoof(cx, cy) === b.id && !this.world.isSolidCircle(sx, sz, 0.35)) {
          const archetype: ZombieArchetype =
            b.kind === 'shop' && placedForHouse === 1
              ? 'brute'
              : this.nextNodeId % 5 === 0
                ? 'runner'
                : 'shambler';
          this.spawnNodes.push({
            id: this.nextNodeId++,
            x: sx,
            z: sz,
            kind: 'indoor',
            archetype,
            triggerRadius: 24,
            status: 'untriggered',
          });
          placedForHouse++;
          if (placedForHouse >= (b.id % 2 === 0 || b.kind === 'shop' ? 2 : 1)) break;
        }
      }
    }

    // 2. Fixed outdoor night-prowler seeds around The Paddocks, St John's curving parade & rear alley
    const outdoorSeeds: [number, number, ZombieArchetype][] = [
      [115.5, 66.0, 'shambler'], // Mouth of The Paddocks
      [104.0, 67.5, 'runner'],   // Entrance road
      [81.5, 44.5, 'shambler'],  // North-east cul-de-sac stub
      [48.5, 66.5, 'shambler'],  // West cul-de-sac stub
      [108.0, 36.0, 'brute'],    // NE Car Park
      [130.0, 82.0, 'shambler'], // St John's service road
      [126.0, 102.0, 'runner'],  // St John's Fish Bar / Hardware curve
      [110.0, 126.0, 'brute'],   // St John's Subway curve
      [103.0, 104.0, 'runner'],  // Rear service alley behind shops
      [84.0, 145.0, 'runner'],   // Approach to Police Checkpoint
      [74.0, 152.0, 'brute'],    // Wrecked Police Checkpoint guard
      [66.0, 162.0, 'shambler'], // St John's House courtyard
      [52.0, 150.0, 'runner'],   // Priory Park footpath
    ];
    for (const [sx, sz, archetype] of outdoorSeeds) {
      if (!this.world.isSolidCircle(sx, sz, 0.35)) {
        this.spawnNodes.push({
          id: this.nextNodeId++,
          x: sx,
          z: sz,
          kind: 'night_prowler',
          archetype,
          triggerRadius: 42,
          status: 'untriggered',
        });
      }
    }
  }

  private materializeNode(node: ZombieSpawnNode, initialState: 'sleeper' | 'hunting'): void {
    node.status = 'alive';
    const id = this.nextId++;
    const parts = this.createZombieMesh(node.archetype);
    parts.root.position.set(node.x, 0, node.z);
    this.group.add(parts.root);

    const isRunner = node.archetype === 'runner';
    const isBrute = node.archetype === 'brute';
    const hp = isBrute ? 150 : isRunner ? 55 : 80;
    const speed = isRunner ? 3.35 : isBrute ? 1.65 : 2.15 + Math.random() * 0.45;

    this.zombies.push({
      id,
      spawnNodeId: node.id,
      archetype: node.archetype,
      x: node.x,
      z: node.z,
      yaw: Math.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      speed,
      bashDamage: isBrute ? 40 : 22,
      meleeDamage: isBrute ? 20 : 12,
      radius: isBrute ? 0.38 : 0.32,
      state: initialState,
      investigateX: node.x,
      investigateZ: node.z,
      investigateTimer: 0,
      ...parts,
      walkPhase: Math.random() * Math.PI * 2,
      path: [],
      repathTimer: Math.random() * 0.6,
      attackTimer: 0,
      bashTimer: 0,
      hitFlashTimer: 0,
      burnSmokeTimer: 0,
      knockVx: 0,
      knockVz: 0,
      dead: false,
    });
  }

  /**
   * Damages all living zombies within `radius` meters of `(x, z)` (used by Molotov fire & Spike Traps).
   * Returns how many zombies were killed (or hit if countHitsOnly is false).
   */
  damageZombiesInRadius(
    x: number,
    z: number,
    radius: number,
    damage: number,
    isFire: boolean
  ): number {
    const rSq = radius * radius;
    let count = 0;
    for (const zmb of this.zombies) {
      if (zmb.dead) continue;
      const dx = zmb.x - x;
      const dz = zmb.z - z;
      if (dx * dx + dz * dz > rSq) continue;

      zmb.hp -= damage;
      zmb.state = 'hunting';
      zmb.hitFlashTimer = 0.14;
      if (isFire) {
        zmb.torsoMat.color.set('#ea580c');
      } else {
        // Spike trap slows zombie briefly
        zmb.knockVx *= 0.3;
        zmb.knockVz *= 0.3;
      }

      if (zmb.hp <= 0) {
        this.killZombie(zmb, isFire, false);
        count++;
      } else if (!isFire) {
        count++;
      }
    }
    return count;
  }

  /**
   * Checks whether a point (arrow/bolt) or ray (shotgun pellet) hits any living zombie.
   * Supports 2x headshot damage when hitting above y = 1.38m!
   */
  damageZombieAtPoint(
    point: THREE.Vector3,
    baseDamage: number,
    knockDirX: number,
    knockDirZ: number,
    knockStrength: number,
    isArrow = false
  ): { hit: boolean; killed: boolean; headshot: boolean } {
    for (const z of this.zombies) {
      if (z.dead) continue;
      if (point.y < 0.05 || point.y > 1.95) continue;
      const dx = point.x - z.x;
      const dz = point.z - z.z;
      const hitR = z.radius + 0.16;
      if (dx * dx + dz * dz > hitR * hitR) continue;

      const headshot = point.y >= 1.36;
      const dmg = headshot ? baseDamage * 2 : baseDamage;
      z.hp -= dmg;
      z.state = 'hunting';
      z.hitFlashTimer = 0.18;
      z.knockVx += knockDirX * knockStrength;
      z.knockVz += knockDirZ * knockStrength;

      this.particles.spawnDebris(
        point.clone(),
        headshot ? '#ef4444' : '#7f1d1d',
        headshot ? 14 : 8,
        headshot ? 4.2 : 3.0,
        0.07
      );
      this.spawnBloodSplatter(z.x, z.z, headshot ? 1.25 : 0.85);

      if (z.hp <= 0) {
        this.killZombie(z, false, isArrow);
        return { hit: true, killed: true, headshot };
      }
      return { hit: true, killed: false, headshot };
    }
    return { hit: false, killed: false, headshot: false };
  }

  raycastZombie(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number
  ): { zombie: Zombie; distance: number; point: THREE.Vector3; headshot: boolean } | null {
    let best: { zombie: Zombie; distance: number; point: THREE.Vector3; headshot: boolean } | null =
      null;
    let bestDist = maxDist;

    for (const z of this.zombies) {
      if (z.dead) continue;
      // Project zombie center onto ray
      const toZx = z.x - origin.x;
      const toZy = 1.0 - origin.y;
      const toZz = z.z - origin.z;
      const proj = toZx * direction.x + toZy * direction.y + toZz * direction.z;
      if (proj < 0.2 || proj > bestDist) continue;

      const px = origin.x + direction.x * proj;
      const py = origin.y + direction.y * proj;
      const pz = origin.z + direction.z * proj;
      if (py < 0.05 || py > 1.92) continue;

      const dHoriz = Math.hypot(px - z.x, pz - z.z);
      if (dHoriz <= z.radius + 0.18) {
        bestDist = proj;
        best = {
          zombie: z,
          distance: proj,
          point: new THREE.Vector3(px, py, pz),
          headshot: py >= 1.36,
        };
      }
    }
    return best;
  }

  tryPlayerMeleeHit(
    camera: THREE.Camera,
    weapon: WeaponDef
  ): { hit: boolean; killed: boolean; zombie?: Zombie } {
    const camPos = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    camera.getWorldPosition(camPos);
    camera.getWorldDirection(camDir);

    let best: Zombie | null = null;
    let bestDist = weapon.reach + 0.35;

    for (const z of this.zombies) {
      if (z.dead) continue;
      const toZ = new THREE.Vector3(z.x - camPos.x, 1.15 - camPos.y, z.z - camPos.z);
      const dist = toZ.length();
      if (dist > bestDist) continue;
      toZ.normalize();
      if (camDir.dot(toZ) > 0.78) {
        bestDist = dist;
        best = z;
      }
    }

    if (!best) return { hit: false, killed: false };

    const dmg = weapon.id === 'sledgehammer' ? 80 : weapon.id === 'axe' ? 58 : 42;
    best.hp -= dmg;
    best.state = 'hunting';
    best.hitFlashTimer = 0.16;

    const kx = best.x - camPos.x;
    const kz = best.z - camPos.z;
    const kLen = Math.hypot(kx, kz) || 1;
    const impulse = weapon.id === 'sledgehammer' ? 7.8 : weapon.id === 'axe' ? 5.6 : 4.2;
    best.knockVx = (kx / kLen) * impulse;
    best.knockVz = (kz / kLen) * impulse;
    // Heavy weapons stagger the zombie briefly, interrupting its swipe!
    if (weapon.id === 'sledgehammer' || weapon.id === 'axe') {
      best.attackTimer = Math.max(best.attackTimer, weapon.id === 'sledgehammer' ? 0.75 : 0.45);
    }

    this.particles.spawnDebris(
      new THREE.Vector3(best.x, 1.25, best.z),
      '#7f1d1d',
      10,
      3.4,
      0.07
    );
    this.spawnBloodSplatter(best.x, best.z, 0.9);

    if (best.hp <= 0) {
      this.killZombie(best, false);
      return { hit: true, killed: true, zombie: best };
    }
    return { hit: true, killed: false, zombie: best };
  }

  private killZombie(z: Zombie, burned: boolean, byArrow = false): void {
    if (z.dead) return;
    z.dead = true;
    this.killCount += 1;

    const node = this.spawnNodes.find((n) => n.id === z.spawnNodeId);
    if (node) {
      node.status = 'cleared';
    }

    this.particles.spawnDebris(
      new THREE.Vector3(z.x, 0.9, z.z),
      burned ? '#f97316' : '#52525b',
      14,
      3.2,
      0.1
    );

    if (burned) {
      this.group.remove(z.root);
    } else {
      // Dramatic collapse onto the ground instead of vanishing instantly!
      z.torsoMat.color.copy(z.baseColor).multiplyScalar(0.65);
      this.corpses.push({
        root: z.root,
        fallProgress: 0,
        fallDir: Math.random() < 0.5 ? -1 : 1,
        despawnTimer: 16.0,
      });
    }

    if (this.onZombieKilled && !burned) {
      this.onZombieKilled(z.x, z.z, z.archetype, byArrow);
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    dayNight: DayNightCycle,
    playerCrouching = false
  ): {
    playerDamageTaken: number;
    burnedDeaths: number;
    areaJustCleared: boolean;
    lastAttackerPos: { x: number; z: number } | null;
  } {
    let playerDamageTaken = 0;
    let burnedDeaths = 0;
    let lastAttackerPos: { x: number; z: number } | null = null;

    // 1. Trigger untriggered seed spawn points when player enters their vicinity
    for (const node of this.spawnNodes) {
      if (node.status !== 'untriggered') continue;
      const dist = Math.hypot(node.x - playerX, node.z - playerZ);
      if (dist > node.triggerRadius) continue;

      if (node.kind === 'indoor') {
        this.materializeNode(node, dayNight.isDaylight ? 'sleeper' : 'hunting');
      } else if (!dayNight.isDaylight && dist > 11) {
        // Outdoor night prowlers only materialize at night when player is in the vicinity (not right on top)
        this.materializeNode(node, 'hunting');
      }
    }

    // Occasional eerie zombie groan when hunting nearby
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) {
      this.groanTimer = 4.5 + Math.random() * 5.0;
      const nearbyHunting = this.zombies.some(
        (z) => !z.dead && z.state === 'hunting' && Math.hypot(z.x - playerX, z.z - playerZ) < 22
      );
      if (nearbyHunting) {
        sfx.playZombieGroan();
      }
    }

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.dead) {
        this.zombies.splice(i, 1);
        continue;
      }

      // Sunlight burn mechanic
      const cx = this.world.worldToCellX(z.x);
      const cy = this.world.worldToCellY(z.z);
      const inSunlight = dayNight.isDaylight && this.world.getRoof(cx, cy) === 0;

      if (inSunlight) {
        z.hp -= 34 * dt;
        z.burnSmokeTimer += dt;
        if (z.burnSmokeTimer >= 0.09) {
          z.burnSmokeTimer = 0;
          this.particles.spawnFireSmoke(new THREE.Vector3(z.x, 1.0, z.z));
        }
        z.torsoMat.color.set('#ea580c');
        if (z.hp <= 0) {
          this.killZombie(z, true);
          this.zombies.splice(i, 1);
          burnedDeaths++;
          continue;
        }
      } else if (z.hitFlashTimer > 0) {
        z.hitFlashTimer -= dt;
        z.torsoMat.color.set('#dc2626');
      } else {
        z.torsoMat.color.copy(z.baseColor);
      }

      // Knockback velocity
      if (Math.hypot(z.knockVx, z.knockVz) > 0.1) {
        const nx = z.x + z.knockVx * dt;
        const nz = z.z + z.knockVz * dt;
        if (!this.world.isSolidCircle(nx, z.z, z.radius)) z.x = nx;
        if (!this.world.isSolidCircle(z.x, nz, z.radius)) z.z = nz;
        const decay = Math.exp(-8 * dt);
        z.knockVx *= decay;
        z.knockVz *= decay;
      }

      const distToPlayer = Math.hypot(playerX - z.x, playerZ - z.z);
      // During daytime, indoor sleepers stay calm unless you get very close (same room) or make loud noise!
      const detectRange = dayNight.isDaylight
        ? playerCrouching
          ? 2.2
          : 3.8
        : playerCrouching
          ? 5.0
          : 11.5;

      if (z.state === 'sleeper') {
        if (!dayNight.isDaylight || distToPlayer < detectRange) {
          z.state = 'hunting';
        }
      } else if (z.state === 'investigating') {
        z.investigateTimer -= dt;
        if (distToPlayer < detectRange) {
          z.state = 'hunting';
        } else if (
          z.investigateTimer <= 0 ||
          Math.hypot(z.investigateX - z.x, z.investigateZ - z.z) < 1.2
        ) {
          z.state = dayNight.isDaylight ? 'sleeper' : 'hunting';
        }
      } else if (dayNight.isDaylight && !inSunlight && distToPlayer > 9.5) {
        // If player retreats well outside during daytime, indoor zombies calm back down in the shade
        z.state = 'sleeper';
      }

      if (z.attackTimer > 0) z.attackTimer -= dt;
      if (z.bashTimer > 0) z.bashTimer -= dt;

      let isWalking = false;
      if (z.state === 'hunting' || z.state === 'investigating') {
        const goalX = z.state === 'investigating' ? z.investigateX : playerX;
        const goalZ = z.state === 'investigating' ? z.investigateZ : playerZ;

        if (z.state === 'hunting' && distToPlayer <= 1.38) {
          z.yaw = Math.atan2(playerX - z.x, playerZ - z.z);
          if (z.attackTimer <= 0) {
            z.attackTimer = 1.15;
            playerDamageTaken += z.meleeDamage;
            lastAttackerPos = { x: z.x, z: z.z };
          }
        } else {
          z.repathTimer -= dt;
          if (z.repathTimer <= 0) {
            z.repathTimer = 0.65 + Math.random() * 0.35;
            z.path = findGridPath(this.world, z.x, z.z, goalX, goalZ, 500);
          }

          let targetX = goalX;
          let targetZ = goalZ;
          if (z.path.length > 0) {
            const wp = z.path[0];
            if (Math.hypot(wp.x - z.x, wp.z - z.z) < 0.55) {
              z.path.shift();
            }
            if (z.path.length > 0) {
              targetX = z.path[0].x;
              targetZ = z.path[0].z;
            }
          }

          const dx = targetX - z.x;
          const dz = targetZ - z.z;
          const dLen = Math.hypot(dx, dz);
          if (dLen > 0.05) {
            const dirX = dx / dLen;
            const dirZ = dz / dLen;
            z.yaw = Math.atan2(dirX, dirZ);

            const wounded = z.hp < z.maxHp * 0.45;
            const step = z.speed * (wounded ? 0.72 : 1.0) * dt;
            const nextX = z.x + dirX * step;
            const nextZ = z.z + dirZ * step;
            const nextRoof = this.world.getRoof(
              this.world.worldToCellX(nextX),
              this.world.worldToCellY(nextZ)
            );
            // Strictly refuse to step outside into direct daytime sunlight!
            const avoidSun = dayNight.isDaylight && !inSunlight && nextRoof === 0;

            if (!avoidSun) {
              let blocked = false;
              if (!this.world.isSolidCircle(nextX, z.z, z.radius)) {
                z.x = nextX;
                isWalking = true;
              } else {
                blocked = true;
              }
              if (!this.world.isSolidCircle(z.x, nextZ, z.radius)) {
                z.z = nextZ;
                isWalking = true;
              } else {
                blocked = true;
              }

              if (blocked && z.bashTimer <= 0) {
                const bashed = this.destructibles.damageNearestBashable(
                  z.x + dirX * 0.65,
                  z.z + dirZ * 0.65,
                  1.35,
                  z.bashDamage
                );
                if (bashed) {
                  z.bashTimer = 1.05;
                  sfx.playWoodHit(false);
                }
              }
            }
          }
        }
      }

      const wounded = z.hp < z.maxHp * 0.45;
      if (isWalking) {
        z.walkPhase += dt * (wounded ? 5.2 : 6.8);
        const swing = Math.sin(z.walkPhase) * (wounded ? 0.34 : 0.48);
        const sway = Math.cos(z.walkPhase) * (wounded ? 0.16 : 0.08);
        z.leftLeg.rotation.x = swing;
        z.rightLeg.rotation.x = -swing * (wounded ? 0.55 : 1.0);
        z.leftArm.rotation.x = -Math.PI * 0.42 + swing * 0.28;
        z.rightArm.rotation.x = -Math.PI * 0.42 - swing * 0.22;
        z.upperBody.rotation.z = sway;
        z.upperBody.rotation.x = wounded ? 0.34 : 0.18;
        z.headGroup.rotation.x = Math.sin(z.walkPhase * 2) * 0.08;
      } else {
        z.walkPhase += dt * 1.4;
        z.leftLeg.rotation.x *= 0.85;
        z.rightLeg.rotation.x *= 0.85;
        z.upperBody.rotation.z = Math.sin(z.walkPhase) * 0.025;
        z.upperBody.rotation.x = z.state === 'sleeper' ? 0.24 : wounded ? 0.3 : 0.18;
        // Calm daytime sleepers let their arms hang relaxed until woken!
        const targetArm = z.state === 'sleeper' ? -0.18 : -Math.PI * 0.42;
        z.leftArm.rotation.x += (targetArm - z.leftArm.rotation.x) * Math.min(1, dt * 5);
        z.rightArm.rotation.x += (targetArm - z.rightArm.rotation.x) * Math.min(1, dt * 5);
      }

      z.root.position.set(z.x, 0, z.z);
      z.root.rotation.y = z.yaw;
    }

    // Animate collapsed zombie corpses falling smoothly & eventually despawning
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      if (c.fallProgress < 1) {
        c.fallProgress = Math.min(1, c.fallProgress + dt * 2.6);
        const eased = 1 - Math.pow(1 - c.fallProgress, 2);
        c.root.rotation.x = c.fallDir * eased * (Math.PI * 0.48);
        c.root.position.y = eased * 0.14;
      } else {
        c.despawnTimer -= dt;
        if (c.despawnTimer <= 0) {
          this.group.remove(c.root);
          this.corpses.splice(i, 1);
        }
      }
    }

    let areaJustCleared = false;
    if (!this.areaClearedNotified && this.spawnNodes.length > 0 && this.remainingCount === 0) {
      this.areaClearedNotified = true;
      areaJustCleared = true;
    }

    return { playerDamageTaken, burnedDeaths, areaJustCleared, lastAttackerPos };
  }
}
