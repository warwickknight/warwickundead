import { WeaponId } from '../gameplay/destruction';
import { computeTotalArmor, createStarterGear, EquippedGear } from '../gameplay/gear';
import { InteriorRegistry } from '../gameplay/interiors';
import { GroundType } from '../world/constants';
import { World } from '../world/World';

export class Player {
  x: number;
  y: number; // maps to 3D Z (south)
  floorY = 0; // vertical elevation (0 = ground floor, ~2.7 = 2nd floor)
  readonly radius = 0.34; // meters
  eyeHeight = 1.65; // meters (smoothly lowers to 1.12m when crouching)

  yaw = -0.35; // Looking NNE across The Paddocks turning circle & grass island (Street View angle)
  pitch = 0;

  baseSpeed = 4.6; // meters/sec
  walkBobPhase = 0;
  lastStepHalfCycle = 0;
  isMoving = false;
  isSprinting = false;
  isCrouching = false;
  swingTimer = 0;
  attackCooldown = 0;

  activeWeapon: WeaponId = 'crowbar';
  hasSledgehammer = false;
  hasAxe = false;
  hasBow = false;
  hasCrossbow = false;
  hasShotgun = false;

  hp = 100;
  maxHp = 100;
  stamina = 100;
  maxStamina = 100;
  hunger = 100;
  maxHunger = 100;
  wood = 16;
  scrap = 4;
  food = 2;
  bandages = 1;
  arrows = 8;
  shells = 0;
  fuel = 1;
  molotovs = 1;

  gear: EquippedGear = createStarterGear();

  get totalArmor(): number {
    return computeTotalArmor(this.gear);
  }

  constructor(startX: number, startY: number) {
    this.x = startX;
    this.y = startY;
  }

  hasWeapon(id: WeaponId): boolean {
    switch (id) {
      case 'crowbar':
        return true;
      case 'sledgehammer':
        return this.hasSledgehammer;
      case 'axe':
        return this.hasAxe;
      case 'bow':
        return this.hasBow;
      case 'crossbow':
        return this.hasCrossbow;
      case 'shotgun':
        return this.hasShotgun;
    }
  }

  equipWeapon(id: WeaponId): void {
    if (!this.hasWeapon(id)) return;
    this.activeWeapon = id;
  }

  triggerSwing(cooldown = 0.3): boolean {
    if (this.attackCooldown > 0) return false;
    this.swingTimer = Math.min(0.32, cooldown);
    this.attackCooldown = cooldown;
    return true;
  }

  update(
    dt: number,
    forwardInput: number,
    strafeInput: number,
    yawDelta: number,
    pitchDelta: number,
    world: World,
    interiors?: InteriorRegistry,
    wantsSprint = false,
    wantsCrouch = false
  ): { stepTriggered: boolean } {
    this.yaw += yawDelta;
    this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch + pitchDelta));

    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
    }
    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    }

    this.isCrouching = wantsCrouch;
    const targetEye = this.isCrouching ? 1.12 : 1.65;
    this.eyeHeight += (targetEye - this.eyeHeight) * (1 - Math.exp(-14 * dt));

    const mag = Math.hypot(forwardInput, strafeInput);
    const canSprint = wantsSprint && !this.isCrouching && mag > 0.2 && this.stamina > 4;
    this.isSprinting = canSprint;

    this.hunger = Math.max(0, this.hunger - (canSprint ? 0.85 : 0.35) * dt);
    const staminaRegenMult = this.hunger > 25 ? 1.0 : 0.45;

    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(
        this.maxStamina,
        this.stamina + (mag > 0.1 ? 14 : 22) * staminaRegenMult * dt
      );
    }

    let stepTriggered = false;

    if (mag > 0.01) {
      const clampedMag = Math.min(1, mag);
      const nf = forwardInput / mag;
      const ns = strafeInput / mag;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const wx = -sinY * nf + cosY * ns;
      const wy = -cosY * nf - sinY * ns;

      const cx = world.worldToCellX(this.x);
      const cy = world.worldToCellY(this.y);
      const ground = world.getGround(cx, cy);
      let speedMult = ground === GroundType.RUBBLE && this.floorY < 0.5 ? 0.72 : 1.0;
      if (this.isSprinting) speedMult *= 1.48;
      else if (this.isCrouching) speedMult *= 0.56;

      const step = this.baseSpeed * speedMult * clampedMag * dt;
      const nextX = this.x + wx * step;
      const nextY = this.y + wy * step;

      const isUpstairs = this.floorY > 1.35;
      let moved = false;

      if (isUpstairs && interiors) {
        const testX = interiors.sampleVerticalZone(nextX, this.y, this.floorY);
        if (testX.onStairs || testX.insideUpperBounds) {
          this.x = nextX;
          moved = true;
        }
        const testZ = interiors.sampleVerticalZone(this.x, nextY, this.floorY);
        if (testZ.onStairs || testZ.insideUpperBounds) {
          this.y = nextY;
          moved = true;
        }
      } else {
        if (!world.isSolidCircle(nextX, this.y, this.radius)) {
          this.x = nextX;
          moved = true;
        }
        if (!world.isSolidCircle(this.x, nextY, this.radius)) {
          this.y = nextY;
          moved = true;
        }
      }

      this.isMoving = moved;
      if (moved) {
        const bobRate = this.isSprinting ? 13.5 : this.isCrouching ? 6.5 : 9.5;
        this.walkBobPhase += dt * bobRate * clampedMag;
        const halfCycle = Math.floor(this.walkBobPhase / Math.PI);
        if (halfCycle !== this.lastStepHalfCycle) {
          this.lastStepHalfCycle = halfCycle;
          stepTriggered = true;
        }
      }
    } else {
      this.isMoving = false;
    }

    if (interiors) {
      const sample = interiors.sampleVerticalZone(this.x, this.y, this.floorY);
      const lerpFactor = 1 - Math.exp(-18 * dt);
      this.floorY += (sample.targetFloorY - this.floorY) * lerpFactor;
      if (Math.abs(this.floorY - sample.targetFloorY) < 0.005) {
        this.floorY = sample.targetFloorY;
      }
    }

    return { stepTriggered };
  }
}
