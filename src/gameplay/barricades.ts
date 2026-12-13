import * as THREE from 'three';
import { Player } from '../entities/Player';
import { WallType } from '../world/constants';
import { World } from '../world/World';
import { DestructibleManager } from './destruction';
import { BarricadeSocket, InteriorRegistry } from './interiors';
import { ParticleSystem } from './particles';

export type BarricadeKind = 'wood' | 'scrap';

export interface BarricadeDef {
  kind: BarricadeKind;
  name: string;
  costWood: number;
  costScrap: number;
  hp: number;
  width: number;
  height: number;
  thickness: number;
}

export const BARRICADES: Record<BarricadeKind, BarricadeDef> = {
  wood: {
    kind: 'wood',
    name: 'Wood Barricade',
    costWood: 4,
    costScrap: 0,
    hp: 130,
    width: 1.85,
    height: 1.55,
    thickness: 0.28,
  },
  scrap: {
    kind: 'scrap',
    name: 'Scrap Barricade',
    costWood: 0,
    costScrap: 3,
    hp: 240,
    width: 1.85,
    height: 1.65,
    thickness: 0.3,
  },
};

export interface BuildPreviewState {
  valid: boolean;
  reason: string;
  label: string;
  snappedKind: 'free' | 'door' | 'window';
}

export interface SavedBarricadeRecord {
  kind: BarricadeKind;
  mode: 'free' | 'door' | 'window';
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
}

export class BarricadeBuilder {
  activeKind: BarricadeKind = 'wood';
  rotationOffset = 0;

  private ghostMesh: THREE.Mesh;
  private ghostMat: THREE.MeshBasicMaterial;
  private placedGroup = new THREE.Group();
  private placedRecords: { rec: SavedBarricadeRecord; targetId: number }[] = [];

  private world: World;
  private destructibles: DestructibleManager;
  private interiors: InteriorRegistry;
  private particles: ParticleSystem;

  private lastX = 0;
  private lastY = 0.8;
  private lastZ = 0;
  private lastYaw = 0;
  private lastValid = false;
  private lastReason = '';
  private lastSocket: BarricadeSocket | null = null;

  constructor(
    world: World,
    destructibles: DestructibleManager,
    interiors: InteriorRegistry,
    particles: ParticleSystem,
    scene: THREE.Scene
  ) {
    this.world = world;
    this.destructibles = destructibles;
    this.interiors = interiors;
    this.particles = particles;

    this.ghostMat = new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    this.ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.ghostMat);
    this.ghostMesh.visible = false;
    scene.add(this.ghostMesh);
    scene.add(this.placedGroup);
  }

  rotateStep(): void {
    this.rotationOffset = (this.rotationOffset + Math.PI / 4) % (Math.PI * 2);
  }

  setKind(kind: BarricadeKind): void {
    this.activeKind = kind;
  }

  exportSavedBarricades(): SavedBarricadeRecord[] {
    return this.placedRecords.map((p) => p.rec);
  }

  restoreSavedBarricades(records: SavedBarricadeRecord[]): void {
    for (const r of records) {
      this.spawnBarricadeFromRecord(r);
    }
  }

  private spawnBarricadeFromRecord(r: SavedBarricadeRecord, socket?: BarricadeSocket): void {
    const wallType = r.kind === 'wood' ? WallType.BARRICADE_WOOD : WallType.BARRICADE_SCRAP;
    const matClass = r.kind === 'wood' ? 'wood' : 'metal';

    if (r.mode === 'window') {
      const mesh = this.createWindowBoardMesh(r.kind, r.width, r.height);
      mesh.position.set(r.x, r.y, r.z);
      mesh.rotation.y = r.yaw;
      this.placedGroup.add(mesh);

      const t = this.destructibles.register({
        name: r.kind === 'wood' ? 'Boarded Window' : 'Steel Window Barricade',
        material: matClass,
        maxHp: r.kind === 'wood' ? 140 : 240,
        root: mesh,
        worldCenter: new THREE.Vector3(r.x, r.y, r.z),
        drops: r.kind === 'wood' ? { wood: 1 } : { scrap: 1 },
        isBarricade: true,
        onDestroyed: () => {
          if (socket) socket.occupied = false;
          this.placedRecords = this.placedRecords.filter((p) => p.targetId !== t.id);
        },
      });
      this.placedRecords.push({ rec: r, targetId: t.id });
      return;
    }

    if (r.mode === 'door') {
      const { root, pivot, lockBar } = this.createFortifiedDoorMesh(r.kind, r.width, r.height);
      root.position.set(r.x, 0, r.z);
      root.rotation.y = r.yaw;
      this.placedGroup.add(root);

      const t = this.destructibles.register({
        name: r.kind === 'wood' ? 'Fortified Door (Locked)' : 'Steel Door Barricade',
        material: matClass,
        maxHp: r.kind === 'wood' ? 185 : 290,
        root,
        worldCenter: new THREE.Vector3(r.x, r.y, r.z),
        footprint: { cx: r.x, cz: r.z, w: r.width, d: 0.45, yaw: r.yaw },
        wallType: WallType.DOOR_CLOSED,
        drops: r.kind === 'wood' ? { wood: 2 } : { scrap: 1 },
        isDoor: true,
        doorPivot: pivot,
        lockBar,
        isBarricade: true,
        onDestroyed: () => {
          if (socket) socket.occupied = false;
          this.placedRecords = this.placedRecords.filter((p) => p.targetId !== t.id);
        },
      });
      this.placedRecords.push({ rec: r, targetId: t.id });
      return;
    }

    const def = BARRICADES[r.kind];
    const mesh = this.createFreeBarricadeMesh(r.kind);
    mesh.position.set(r.x, 0, r.z);
    mesh.rotation.y = r.yaw;
    this.placedGroup.add(mesh);

    const t = this.destructibles.register({
      name: def.name,
      material: matClass,
      maxHp: def.hp,
      root: mesh,
      worldCenter: new THREE.Vector3(r.x, def.height * 0.5, r.z),
      footprint: { cx: r.x, cz: r.z, w: def.width, d: def.thickness + 0.25, yaw: r.yaw },
      wallType,
      drops: r.kind === 'wood' ? { wood: 2 } : { scrap: 1 },
      isBarricade: true,
      onDestroyed: () => {
        this.placedRecords = this.placedRecords.filter((p) => p.targetId !== t.id);
      },
    });
    this.placedRecords.push({ rec: r, targetId: t.id });
  }

  private getCost(socket: BarricadeSocket | null): { wood: number; scrap: number } {
    if (socket?.kind === 'window') {
      return this.activeKind === 'wood' ? { wood: 2, scrap: 0 } : { wood: 0, scrap: 2 };
    }
    if (socket?.kind === 'door') {
      return this.activeKind === 'wood' ? { wood: 3, scrap: 0 } : { wood: 0, scrap: 2 };
    }
    const def = BARRICADES[this.activeKind];
    return { wood: def.costWood, scrap: def.costScrap };
  }

  private createFreeBarricadeMesh(kind: BarricadeKind): THREE.Group {
    const def = BARRICADES[kind];
    const group = new THREE.Group();

    if (kind === 'wood') {
      const plankMat = new THREE.MeshStandardMaterial({ color: '#a8723e', roughness: 0.88 });
      const postMat = new THREE.MeshStandardMaterial({ color: '#6b4726', roughness: 0.92 });

      for (const px of [-def.width * 0.4, def.width * 0.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, def.height + 0.08, 0.16), postMat);
        post.position.set(px, (def.height + 0.08) * 0.5, 0);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);
      }

      for (let i = 0; i < 4; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(def.width, 0.28, 0.09), plankMat);
        plank.position.set(0, 0.24 + i * 0.36, i % 2 === 0 ? 0.05 : -0.05);
        plank.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.02;
        plank.castShadow = true;
        plank.receiveShadow = true;
        group.add(plank);
      }

      const brace = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.9, 0.14, 0.08), postMat);
      brace.position.set(0, def.height * 0.5, 0.1);
      brace.rotation.z = 0.52;
      brace.castShadow = true;
      group.add(brace);
    } else {
      const steelMat = new THREE.MeshStandardMaterial({
        color: '#64748b',
        metalness: 0.65,
        roughness: 0.45,
      });
      const rustMat = new THREE.MeshStandardMaterial({
        color: '#7c4a32',
        metalness: 0.45,
        roughness: 0.72,
      });

      for (const px of [-def.width * 0.42, 0, def.width * 0.42]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, def.height + 0.1, 0.14), rustMat);
        post.position.set(px, (def.height + 0.1) * 0.5, 0);
        post.castShadow = true;
        group.add(post);
      }

      for (let i = 0; i < 3; i++) {
        const sheet = new THREE.Mesh(
          new THREE.BoxGeometry(def.width, 0.46, 0.07),
          i === 1 ? rustMat : steelMat
        );
        sheet.position.set(0, 0.3 + i * 0.5, i === 1 ? 0.06 : -0.04);
        sheet.castShadow = true;
        sheet.receiveShadow = true;
        group.add(sheet);
      }
    }

    return group;
  }

  private createWindowBoardMesh(kind: BarricadeKind, w: number, h: number): THREE.Group {
    const group = new THREE.Group();
    const mat =
      kind === 'wood'
        ? new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.88 })
        : new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.45 });

    // 4 horizontal nailed boards spanning flush across the window frame
    const boardCount = 4;
    const step = h / boardCount;
    for (let i = 0; i < boardCount; i++) {
      const y = -h * 0.5 + step * (i + 0.5);
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, step * 0.72, 0.08), mat);
      board.position.set(0, y, 0);
      board.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.03;
      board.castShadow = true;
      group.add(board);
    }
    return group;
  }

  private createFortifiedDoorMesh(
    kind: BarricadeKind,
    w: number,
    h: number
  ): { root: THREE.Group; pivot: THREE.Group; lockBar: THREE.Group } {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    // Hinge on left edge (-w/2) so it swings smoothly inward!
    pivot.position.set(-w * 0.5, 0, 0);
    root.add(pivot);

    const plankMat =
      kind === 'wood'
        ? new THREE.MeshStandardMaterial({ color: '#a8723e', roughness: 0.86 })
        : new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.68, roughness: 0.4 });
    const barMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.75,
      roughness: 0.35,
    });
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.8,
      roughness: 0.3,
    });

    // Horizontal reinforced planks evenly spanning door height
    const plankCount = 5;
    const stepY = h / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.06, stepY * 0.78, 0.08),
        plankMat
      );
      plank.position.set(w * 0.5, stepY * (i + 0.5), 0);
      plank.castShadow = true;
      pivot.add(plank);
    }

    // Iron brackets holding the locking bar
    for (const bx of [0.16, w - 0.16]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.14), bracketMat);
      bracket.position.set(bx, 1.12, -0.05);
      pivot.add(bracket);
    }

    // Heavy horizontal locking bar (rotates/lifts up when unlocked!)
    const lockBar = new THREE.Group();
    lockBar.position.set(0.16, 1.12, -0.09);
    const barBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.11, 0.07), barMat);
    barBeam.position.set((w - 0.32) * 0.5, 0, 0);
    barBeam.castShadow = true;
    lockBar.add(barBeam);
    pivot.add(lockBar);

    return { root, pivot, lockBar };
  }

  updatePreview(buildMode: boolean, player: Player): BuildPreviewState {
    if (!buildMode) {
      this.ghostMesh.visible = false;
      this.lastValid = false;
      this.lastSocket = null;
      return { valid: false, reason: '', label: '', snappedKind: 'free' };
    }

    // Check if player is aiming near an unoccupied Door or Window socket first!
    const socket = this.interiors.findAimedSocket(
      player.x,
      player.floorY,
      player.y,
      player.yaw,
      3.4
    );
    this.lastSocket = socket;

    const cost = this.getCost(socket);
    const kindLabel = this.activeKind === 'wood' ? 'Wood' : 'Scrap';
    const costLabel = cost.wood > 0 ? `${cost.wood}W` : `${cost.scrap}S`;

    let label = `${kindLabel} Barricade (${costLabel})`;
    let snappedKind: 'free' | 'door' | 'window' = 'free';

    if (socket) {
      snappedKind = socket.kind;
      this.lastX = socket.position.x;
      this.lastY = socket.position.y;
      this.lastZ = socket.position.z;
      this.lastYaw = socket.yaw;

      this.ghostMesh.scale.set(socket.width, socket.height, 0.12);
      label =
        socket.kind === 'door'
          ? `Fortified ${kindLabel} Door w/ Lock Bar (${costLabel})`
          : `${kindLabel} Window Boards (${costLabel})`;
    } else {
      const def = BARRICADES[this.activeKind];
      const forwardX = -Math.sin(player.yaw);
      const forwardZ = -Math.cos(player.yaw);
      const rawX = player.x + forwardX * 2.3;
      const rawZ = player.y + forwardZ * 2.3;
      this.lastX = Math.round(rawX * 2) / 2;
      this.lastY = def.height * 0.5;
      this.lastZ = Math.round(rawZ * 2) / 2;
      this.lastYaw =
        Math.round(player.yaw / (Math.PI / 4)) * (Math.PI / 4) + this.rotationOffset;
      this.ghostMesh.scale.set(def.width, def.height, def.thickness);
    }

    this.ghostMesh.visible = true;
    this.ghostMesh.position.set(this.lastX, this.lastY, this.lastZ);
    this.ghostMesh.rotation.y = this.lastYaw;

    // Validate resources & placement
    let valid = true;
    let reason = '';

    if (player.wood < cost.wood) {
      valid = false;
      reason = `Need ${cost.wood} Wood`;
    } else if (player.scrap < cost.scrap) {
      valid = false;
      reason = `Need ${cost.scrap} Scrap`;
    } else if (!socket) {
      if (Math.hypot(this.lastX - player.x, this.lastZ - player.y) < 1.1) {
        valid = false;
        reason = 'Too close';
      } else {
        const cx = this.world.worldToCellX(this.lastX);
        const cy = this.world.worldToCellY(this.lastZ);
        const w = this.world.getWall(cx, cy);
        if (
          w === WallType.BRICK_WALL ||
          w === WallType.CAR_HULL ||
          w === WallType.BORDER_IMPASSABLE ||
          w === WallType.BARRICADE_WOOD ||
          w === WallType.BARRICADE_SCRAP
        ) {
          valid = false;
          reason = 'Blocked';
        }
      }
    }

    this.lastValid = valid;
    this.lastReason = reason;
    this.ghostMat.color.set(valid ? '#22c55e' : '#ef4444');
    return { valid, reason, label, snappedKind };
  }

  tryPlace(player: Player): { placed: boolean; message: string } {
    if (!this.lastValid) {
      return { placed: false, message: this.lastReason || 'Cannot place here' };
    }

    const socket = this.lastSocket;
    const cost = this.getCost(socket);
    player.wood -= cost.wood;
    player.scrap -= cost.scrap;

    if (socket && socket.kind === 'window') {
      socket.occupied = true;
      this.spawnBarricadeFromRecord(
        {
          kind: this.activeKind,
          mode: 'window',
          x: socket.position.x,
          y: socket.position.y,
          z: socket.position.z,
          yaw: socket.yaw,
          width: socket.width,
          height: socket.height,
        },
        socket
      );
      this.particles.spawnDebris(socket.position, '#b47b44', 8, 2.0, 0.07);
      return { placed: true, message: 'Boarded up Window!' };
    }

    if (socket && socket.kind === 'door') {
      socket.occupied = true;
      this.spawnBarricadeFromRecord(
        {
          kind: this.activeKind,
          mode: 'door',
          x: socket.position.x,
          y: socket.position.y,
          z: socket.position.z,
          yaw: socket.yaw,
          width: socket.width,
          height: socket.height,
        },
        socket
      );
      this.particles.spawnDebris(socket.position, '#b47b44', 10, 2.2, 0.08);
      return { placed: true, message: 'Fortified Door with Locking Bar! ([E] to Open/Lock)' };
    }

    const def = BARRICADES[this.activeKind];
    this.spawnBarricadeFromRecord({
      kind: this.activeKind,
      mode: 'free',
      x: this.lastX,
      y: def.height * 0.5,
      z: this.lastZ,
      yaw: this.lastYaw,
      width: def.width,
      height: def.height,
    });
    this.particles.spawnDebris(
      new THREE.Vector3(this.lastX, 0.7, this.lastZ),
      this.activeKind === 'wood' ? '#b47b44' : '#94a3b8',
      8,
      2.2,
      0.08
    );

    return { placed: true, message: `Built ${def.name}` };
  }
}
