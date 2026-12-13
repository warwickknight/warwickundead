import { sfx } from '../audio/sfx';
import { BarricadeKind } from '../gameplay/barricades';
import { WeaponId } from '../gameplay/destruction';

export interface FrameInput {
  forward: number;
  strafe: number;
  yawDelta: number;
  pitchDelta: number;
  attackPressed: boolean;
  interactPressed: boolean;
  weaponSelect: WeaponId | null;
  weaponCycleDelta: number;
  skipTimePressed: boolean;
  flashlightTogglePressed: boolean;
  healPressed: boolean;
  rotateBuildPressed: boolean;
  barricadeKindSelect: BarricadeKind | null;
  muteTogglePressed: boolean;
  minimapTogglePressed: boolean;
  sprinting: boolean;
  crouching: boolean;
  throwDecoyPressed: boolean;
  throwMolotovPressed: boolean;
  placeSpikesPressed: boolean;
  useBandagePressed: boolean;
  gearTogglePressed: boolean;
  weatherCyclePressed: boolean;
}

export class InputManager {
  private keys = new Set<string>();

  // Left-half floating virtual thumbstick (movement)
  private movePointerId: number | null = null;
  private moveOriginX = 0;
  private moveOriginY = 0;
  private touchForward = 0;
  private touchStrafe = 0;
  private readonly maxRadius = 54;

  // Right-half touch-drag look (camera)
  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  // Desktop mouse drag fallback when pointer lock isn't engaged
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private pendingYawDelta = 0;
  private pendingPitchDelta = 0;
  private pendingAttack = false;
  private pendingInteract = false;
  private pendingWeapon: WeaponId | null = null;
  private pendingWeaponCycle = 0;
  private pendingSkipTime = false;
  private pendingFlashlight = false;
  private pendingHeal = false;
  private pendingRotateBuild = false;
  private pendingBarricadeKind: BarricadeKind | null = null;
  private pendingMuteToggle = false;
  private pendingMinimapToggle = false;
  private pendingThrowDecoy = false;
  private pendingThrowMolotov = false;
  private pendingPlaceSpikes = false;
  private pendingUseBandage = false;
  private pendingGearToggle = false;
  private pendingWeatherCycle = false;
  private sprintToggled = false;
  private crouchToggled = false;

  buildMode = false;
  pointerLocked = false;

  private canvas: HTMLCanvasElement;
  private joyEl: HTMLElement | null;
  private joyKnobEl: HTMLElement | null;
  private lockHintEl: HTMLElement | null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.joyEl = document.getElementById('virtual-joystick');
    this.joyKnobEl = document.getElementById('virtual-joystick-knob');
    this.lockHintEl = document.getElementById('fps-hint');
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      sfx.unlock();
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'b') {
        this.toggleBuildMode();
      } else if (k === ' ') {
        this.pendingAttack = true;
      } else if (k === 'e' || k === 'f') {
        this.pendingInteract = true;
      } else if (k === '1') {
        if (this.buildMode) this.pendingBarricadeKind = 'wood';
        else this.pendingWeapon = 'crowbar';
      } else if (k === '2') {
        if (this.buildMode) this.pendingBarricadeKind = 'scrap';
        else this.pendingWeapon = 'sledgehammer';
      } else if (k === '3') {
        if (!this.buildMode) this.pendingWeapon = 'axe';
      } else if (k === '4') {
        if (!this.buildMode) this.pendingWeapon = 'bow';
      } else if (k === '5') {
        if (!this.buildMode) this.pendingWeapon = 'crossbow';
      } else if (k === '6') {
        if (!this.buildMode) this.pendingWeapon = 'shotgun';
      } else if (k === 'i') {
        this.pendingGearToggle = true;
      } else if (k === 'y') {
        this.pendingWeatherCycle = true;
      } else if (k === 'tab') {
        e.preventDefault();
        this.pendingMinimapToggle = true;
      } else if (k === 'r') {
        this.pendingRotateBuild = true;
      } else if (k === 't') {
        this.pendingSkipTime = true;
      } else if (k === 'l') {
        this.pendingFlashlight = true;
      } else if (k === 'h') {
        this.pendingHeal = true;
      } else if (k === 'm') {
        this.pendingMuteToggle = true;
      } else if (k === 'g') {
        this.pendingThrowDecoy = true;
      } else if (k === 'x') {
        this.pendingThrowMolotov = true;
      } else if (k === 'p') {
        this.pendingPlaceSpikes = true;
      } else if (k === 'v') {
        this.pendingUseBandage = true;
      } else if (k === 'c') {
        this.crouchToggled = !this.crouchToggled;
        if (this.crouchToggled) this.sprintToggled = false;
        this.syncStanceButtons();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetMoveStick();
      this.lookPointerId = null;
      this.mouseDragging = false;
    });

    // Pointer Lock state for desktop FPS mouselook
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.lockHintEl) {
        this.lockHintEl.classList.toggle('hidden', this.pointerLocked);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        const sens = 0.0024;
        this.pendingYawDelta -= e.movementX * sens;
        this.pendingPitchDelta -= e.movementY * sens;
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) < 4) return;
        this.pendingWeaponCycle += e.deltaY > 0 ? 1 : -1;
      },
      { passive: true }
    );

    this.canvas.addEventListener('pointerdown', (e) => {
      sfx.unlock();
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        if (this.lockHintEl) this.lockHintEl.classList.add('hidden');
        // Left half: floating virtual thumbstick
        if (this.movePointerId === null && e.clientX <= window.innerWidth * 0.5) {
          this.movePointerId = e.pointerId;
          this.moveOriginX = e.clientX;
          this.moveOriginY = e.clientY;
          this.touchForward = 0;
          this.touchStrafe = 0;
          this.showJoystick(e.clientX, e.clientY, 0, 0);
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        } else if (this.lookPointerId === null && e.clientX > window.innerWidth * 0.5) {
          // Right half: touch drag to look around
          this.lookPointerId = e.pointerId;
          this.lastLookX = e.clientX;
          this.lastLookY = e.clientY;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
      } else if (e.pointerType === 'mouse') {
        if (this.pointerLocked) {
          if (e.button === 0) {
            this.pendingAttack = true;
          }
        } else {
          // Request pointer lock on desktop click; also enable drag-look fallback
          if (this.canvas.requestPointerLock) {
            try {
              this.canvas.requestPointerLock();
            } catch {
              // ignore
            }
          }
          this.mouseDragging = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
        }
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.movePointerId) {
        const dx = e.clientX - this.moveOriginX;
        const dy = e.clientY - this.moveOriginY;
        const dist = Math.hypot(dx, dy);
        const maxR = this.maxRadius;

        const clampedX = dist > maxR ? (dx / dist) * maxR : dx;
        const clampedY = dist > maxR ? (dy / dist) * maxR : dy;
        this.showJoystick(this.moveOriginX, this.moveOriginY, clampedX, clampedY);

        const deadzone = 8;
        if (dist < deadzone) {
          this.touchStrafe = 0;
          this.touchForward = 0;
        } else {
          const norm = Math.min(1, (dist - deadzone) / (maxR - deadzone));
          this.touchStrafe = (dx / dist) * norm;
          this.touchForward = -(dy / dist) * norm;
        }
      } else if (e.pointerId === this.lookPointerId) {
        const dx = e.clientX - this.lastLookX;
        const dy = e.clientY - this.lastLookY;
        this.lastLookX = e.clientX;
        this.lastLookY = e.clientY;
        const touchSens = 0.0055;
        this.pendingYawDelta -= dx * touchSens;
        this.pendingPitchDelta -= dy * touchSens;
      } else if (e.pointerType === 'mouse' && this.mouseDragging && !this.pointerLocked) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        const dragSens = 0.004;
        this.pendingYawDelta -= dx * dragSens;
        this.pendingPitchDelta -= dy * dragSens;
      }
    });

    const endPointer = (e: PointerEvent) => {
      if (e.pointerId === this.movePointerId) {
        this.resetMoveStick();
      }
      if (e.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
      }
      if (e.pointerType === 'mouse') {
        this.mouseDragging = false;
      }
    };
    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    // Wire bottom-right touch action buttons
    const buildBtn = document.getElementById('btn-build');
    if (buildBtn) {
      buildBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.toggleBuildMode();
      });
    }

    const attackBtn = document.getElementById('btn-attack');
    if (attackBtn) {
      attackBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingAttack = true;
        attackBtn.classList.add('active');
        setTimeout(() => attackBtn.classList.remove('active'), 140);
      });
    }

    const interactBtn = document.getElementById('btn-interact');
    if (interactBtn) {
      interactBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingInteract = true;
      });
    }

    const slot1 = document.getElementById('weapon-slot-1');
    if (slot1) {
      slot1.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'crowbar';
      });
    }
    const slot2 = document.getElementById('weapon-slot-2');
    if (slot2) {
      slot2.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'sledgehammer';
      });
    }

    const slot3 = document.getElementById('weapon-slot-3');
    if (slot3) {
      slot3.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'axe';
      });
    }
    const slot4 = document.getElementById('weapon-slot-4');
    if (slot4) {
      slot4.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'bow';
      });
    }
    const slot5 = document.getElementById('weapon-slot-5');
    if (slot5) {
      slot5.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'crossbow';
      });
    }
    const slot6 = document.getElementById('weapon-slot-6');
    if (slot6) {
      slot6.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingWeapon = 'shotgun';
      });
    }

    const decoyBtn = document.getElementById('btn-decoy');
    if (decoyBtn) {
      decoyBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingThrowDecoy = true;
      });
    }

    const molotovBtn = document.getElementById('btn-molotov');
    if (molotovBtn) {
      molotovBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingThrowMolotov = true;
      });
    }

    const buildSpikesBtn = document.getElementById('build-spikes-btn');
    if (buildSpikesBtn) {
      buildSpikesBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingPlaceSpikes = true;
      });
    }

    const gearBtn = document.getElementById('hud-gear-btn');
    if (gearBtn) {
      gearBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingGearToggle = true;
      });
    }

    const sprintBtn = document.getElementById('btn-sprint');
    if (sprintBtn) {
      sprintBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.sprintToggled = !this.sprintToggled;
        if (this.sprintToggled) this.crouchToggled = false;
        this.syncStanceButtons();
      });
    }

    const crouchBtn = document.getElementById('btn-crouch');
    if (crouchBtn) {
      crouchBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.crouchToggled = !this.crouchToggled;
        if (this.crouchToggled) this.sprintToggled = false;
        this.syncStanceButtons();
      });
    }

    const mapBtn = document.getElementById('hud-map-btn');
    if (mapBtn) {
      mapBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingMinimapToggle = true;
      });
    }

    const bandChip = document.getElementById('res-bandage-chip');
    if (bandChip) {
      bandChip.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingUseBandage = true;
      });
    }

    const dayPill = document.getElementById('hud-day-pill');
    if (dayPill) {
      dayPill.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingSkipTime = true;
      });
    }

    const foodChip = document.getElementById('res-food-chip');
    if (foodChip) {
      foodChip.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingHeal = true;
      });
    }

    const buildWoodBtn = document.getElementById('build-wood-btn');
    if (buildWoodBtn) {
      buildWoodBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingBarricadeKind = 'wood';
      });
    }

    const buildScrapBtn = document.getElementById('build-scrap-btn');
    if (buildScrapBtn) {
      buildScrapBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingBarricadeKind = 'scrap';
      });
    }

    const buildRotBtn = document.getElementById('build-rotate-btn');
    if (buildRotBtn) {
      buildRotBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pendingRotateBuild = true;
      });
    }
  }

  private syncStanceButtons(): void {
    document.getElementById('btn-sprint')?.classList.toggle('active', this.sprintToggled);
    document.getElementById('btn-crouch')?.classList.toggle('active', this.crouchToggled);
  }

  private showJoystick(ox: number, oy: number, kx: number, ky: number): void {
    if (!this.joyEl || !this.joyKnobEl) return;
    this.joyEl.classList.add('visible');
    this.joyEl.style.left = `${ox}px`;
    this.joyEl.style.top = `${oy}px`;
    this.joyKnobEl.style.transform = `translate(${kx}px, ${ky}px)`;
  }

  private resetMoveStick(): void {
    this.movePointerId = null;
    this.touchForward = 0;
    this.touchStrafe = 0;
    if (this.joyEl) {
      this.joyEl.classList.remove('visible');
    }
  }

  private toggleBuildMode(): void {
    this.buildMode = !this.buildMode;
    const buildBtn = document.getElementById('btn-build');
    if (buildBtn) {
      buildBtn.classList.toggle('active', this.buildMode);
    }
  }

  consumeFrameInput(dt: number): FrameInput {
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) forward += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) forward -= 1;
    if (this.keys.has('d')) strafe += 1;
    if (this.keys.has('a')) strafe -= 1;

    // Optional keyboard turn keys (Q or Left/Right arrows)
    const keyTurnSpeed = 2.2;
    let keyYaw = 0;
    if (this.keys.has('arrowleft') || this.keys.has('q')) keyYaw += keyTurnSpeed * dt;
    if (this.keys.has('arrowright')) keyYaw -= keyTurnSpeed * dt;

    if (forward === 0 && strafe === 0) {
      forward = this.touchForward;
      strafe = this.touchStrafe;
    }

    const result: FrameInput = {
      forward,
      strafe,
      yawDelta: this.pendingYawDelta + keyYaw,
      pitchDelta: this.pendingPitchDelta,
      attackPressed: this.pendingAttack,
      interactPressed: this.pendingInteract,
      weaponSelect: this.pendingWeapon,
      weaponCycleDelta: this.pendingWeaponCycle,
      skipTimePressed: this.pendingSkipTime,
      flashlightTogglePressed: this.pendingFlashlight,
      healPressed: this.pendingHeal,
      rotateBuildPressed: this.pendingRotateBuild,
      barricadeKindSelect: this.pendingBarricadeKind,
      muteTogglePressed: this.pendingMuteToggle,
      minimapTogglePressed: this.pendingMinimapToggle,
      sprinting: this.sprintToggled || this.keys.has('shift'),
      crouching: this.crouchToggled || this.keys.has('control'),
      throwDecoyPressed: this.pendingThrowDecoy,
      throwMolotovPressed: this.pendingThrowMolotov,
      placeSpikesPressed: this.pendingPlaceSpikes,
      useBandagePressed: this.pendingUseBandage,
      gearTogglePressed: this.pendingGearToggle,
      weatherCyclePressed: this.pendingWeatherCycle,
    };

    this.pendingYawDelta = 0;
    this.pendingPitchDelta = 0;
    this.pendingAttack = false;
    this.pendingInteract = false;
    this.pendingWeapon = null;
    this.pendingWeaponCycle = 0;
    this.pendingSkipTime = false;
    this.pendingFlashlight = false;
    this.pendingHeal = false;
    this.pendingRotateBuild = false;
    this.pendingBarricadeKind = null;
    this.pendingMuteToggle = false;
    this.pendingMinimapToggle = false;
    this.pendingThrowDecoy = false;
    this.pendingThrowMolotov = false;
    this.pendingPlaceSpikes = false;
    this.pendingUseBandage = false;
    this.pendingGearToggle = false;
    this.pendingWeatherCycle = false;
    return result;
  }
}
