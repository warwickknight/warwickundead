import './style.css';
import { sfx } from './audio/sfx';
import { Player } from './entities/Player';
import { DayNightCycle } from './gameplay/dayNight';
import { WEAPONS, WeaponId } from './gameplay/destruction';
import { equipIfBetter, GEAR_CATALOG } from './gameplay/gear';
import { clearGameState, loadGameState, saveGameState } from './gameplay/saveLoad';
import { InputManager } from './input/InputManager';
import { TouristMap } from './render/Minimap';
import { Renderer3D } from './render/Renderer3D';

function compassLabel(yaw: number): string {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function bootstrap(): void {
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');
  const startBtn = document.getElementById('btn-start-game');
  const locationEl = document.getElementById('hud-location');
  const coordsEl = document.getElementById('hud-coords');
  const dayLabelEl = document.getElementById('hud-day-label');
  const sunFillEl = document.getElementById('hud-sun-fill');
  const hpFillEl = document.getElementById('hud-hp-fill');
  const staminaFillEl = document.getElementById('hud-stamina-fill');
  const hpTextEl = document.getElementById('hud-hp-text');
  const armorValEl = document.getElementById('hud-armor-val');

  const woodEl = document.getElementById('hud-wood');
  const scrapEl = document.getElementById('hud-scrap');
  const foodEl = document.getElementById('hud-food');
  const bandagesEl = document.getElementById('hud-bandages');
  const arrowsEl = document.getElementById('hud-arrows');
  const shellsEl = document.getElementById('hud-shells');
  const fuelEl = document.getElementById('hud-fuel');
  const molotovsEl = document.getElementById('hud-molotovs');

  const crosshairEl = document.getElementById('crosshair');
  const damageArcEl = document.getElementById('damage-arc');
  const dawnBannerEl = document.getElementById('dawn-banner');
  const dawnTitleEl = document.getElementById('dawn-title');
  const dawnSubEl = document.getElementById('dawn-sub');
  const targetHud = document.getElementById('target-hud');
  const targetName = document.getElementById('target-name');
  const targetAction = document.getElementById('target-action');
  const toastEl = document.getElementById('hud-toast');
  const vignetteEl = document.getElementById('damage-vignette');
  const gameOverEl = document.getElementById('gameover-overlay');
  const gameOverStatsEl = document.getElementById('gameover-stats');
  const restartBtn = document.getElementById('btn-restart');
  const sleepOverlay = document.getElementById('sleep-overlay');
  const sleepStatusEl = document.getElementById('sleep-status');
  const wakeBtn = document.getElementById('btn-wake');
  const interactBtn = document.getElementById('btn-interact') as HTMLButtonElement | null;
  const interactLbl = document.getElementById('btn-interact-lbl');
  const attackBtnTitle = document.querySelector('#btn-attack .btn-title');
  const resetSaveBtn = document.getElementById('btn-reset-save');
  const buildBar = document.getElementById('build-bar');
  const buildWoodBtn = document.getElementById('build-wood-btn');
  const buildScrapBtn = document.getElementById('build-scrap-btn');

  // Weapon Dock slots
  const slot1Btn = document.getElementById('weapon-slot-1');
  const slot2Btn = document.getElementById('weapon-slot-2');
  const slot3Btn = document.getElementById('weapon-slot-3');
  const slot4Btn = document.getElementById('weapon-slot-4');
  const slot5Btn = document.getElementById('weapon-slot-5');
  const slot6Btn = document.getElementById('weapon-slot-6');
  const dockAmmoBow = document.getElementById('dock-ammo-bow');
  const dockAmmoXbow = document.getElementById('dock-ammo-xbow');
  const dockAmmoShotgun = document.getElementById('dock-ammo-shotgun');

  // Gear & Crafting Drawer
  const gearDrawer = document.getElementById('gear-drawer');
  const closeGearBtn = document.getElementById('btn-close-gear');
  const gearArmorTotal = document.getElementById('gear-armor-total');
  const craftArrowsBtn = document.getElementById('btn-craft-arrows');
  const craftMolotovBtn = document.getElementById('btn-craft-molotov');
  const craftSpikesBtn = document.getElementById('btn-craft-spikes');
  const objectivesListEl = document.getElementById('objectives-list');
  const useBandageDrawerBtn = document.getElementById('btn-use-bandage-drawer');
  const useFoodDrawerBtn = document.getElementById('btn-use-food-drawer');
  const drawerBandageCount = document.getElementById('drawer-bandage-count');
  const drawerFoodCount = document.getElementById('drawer-food-count');
  const cycleWeatherBtn = document.getElementById('btn-cycle-weather');
  const drawerWeatherLabel = document.getElementById('drawer-weather-label');

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }

  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      clearGameState();
      window.location.reload();
    });
  }
  if (resetSaveBtn) {
    resetSaveBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      clearGameState();
      window.location.reload();
    });
  }

  let toastTimer = 0;
  const showToast = (msg: string, duration = 2.4) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    toastTimer = duration;
  };

  let vignetteTimer = 0;
  const flashDamage = () => {
    if (!vignetteEl) return;
    vignetteEl.classList.add('flash');
    vignetteTimer = 0.25;
  };

  let hitMarkerTimer = 0;
  const flashHitMarker = (headshot = false) => {
    sfx.playHitConfirm(headshot);
    if (!crosshairEl) return;
    crosshairEl.classList.remove('hit', 'headshot');
    crosshairEl.classList.add(headshot ? 'headshot' : 'hit');
    hitMarkerTimer = 0.17;
  };

  let damageArcTimer = 0;
  const showDamageDirection = (ax: number, az: number, px: number, pz: number, playerYaw: number) => {
    if (!damageArcEl) return;
    const dx = ax - px;
    const dz = az - pz;
    // Forward vector is (-sin(yaw), -cos(yaw)); right vector is (cos(yaw), -sin(yaw))
    const sinY = Math.sin(playerYaw);
    const cosY = Math.cos(playerYaw);
    const forwardDot = dx * -sinY + dz * -cosY;
    const rightDot = dx * cosY + dz * -sinY;
    const angleDeg = (Math.atan2(rightDot, forwardDot) * 180) / Math.PI;
    damageArcEl.style.transform = `rotate(${angleDeg}deg)`;
    damageArcEl.classList.add('visible');
    damageArcTimer = 0.65;
  };

  let dawnBannerTimer = 0;
  const showDawnBanner = (dayNum: number, kills: number, remaining: number) => {
    if (!dawnBannerEl || !dawnTitleEl || !dawnSubEl) return;
    dawnTitleEl.textContent = `DAWN OF DAY ${dayNum}`;
    dawnSubEl.textContent = `Survived the night · ${kills} Slain · ${remaining} Remaining in Warwick`;
    dawnBannerEl.classList.remove('hidden');
    dawnBannerTimer = 4.2;
  };

  try {
    if (loadingStatus) {
      loadingStatus.textContent = "Building The Paddocks & St John's...";
    }

    const renderer = new Renderer3D(canvas);
    const touristMap = new TouristMap();
    const closeMapBtn = document.getElementById('btn-close-map');
    if (closeMapBtn) {
      closeMapBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        touristMap.close();
      });
    }
    const {
      world,
      initialYaw,
      particles,
      destructibles,
      loot,
      zombies,
      barricades,
      interiors,
      decoys,
      projectiles,
      weather,
      traps,
      radio,
      checkpointPos,
    } = renderer.paddocks;
    const dayNight = new DayNightCycle();

    const player = new Player(world.spawnPoint.x, world.spawnPoint.y);
    player.yaw = initialYaw;

    const saved = loadGameState();
    if (saved) {
      dayNight.dayCount = saved.dayCount;
      dayNight.timeOfDay = saved.timeOfDay;
      player.x = saved.playerX;
      player.y = saved.playerZ;
      player.yaw = saved.playerYaw;
      player.hp = saved.hp;
      player.wood = saved.wood;
      player.scrap = saved.scrap;
      player.food = saved.food;
      player.bandages = saved.bandages ?? 1;
      player.arrows = saved.arrows ?? 8;
      player.shells = saved.shells ?? 0;
      player.fuel = saved.fuel ?? 1;
      player.molotovs = saved.molotovs ?? 1;
      player.hasSledgehammer = saved.hasSledgehammer;
      player.hasAxe = saved.hasAxe;
      player.hasBow = saved.hasBow ?? false;
      player.hasCrossbow = saved.hasCrossbow ?? false;
      player.hasShotgun = saved.hasShotgun ?? false;
      if (saved.gear) {
        player.gear = { ...player.gear, ...saved.gear };
      }
      player.equipWeapon(saved.activeWeapon);
      zombies.applyClearedNodeIds(saved.clearedZombieNodeIds, saved.killCount);
      if (Array.isArray(saved.barricades) && saved.barricades.length > 0) {
        barricades.restoreSavedBarricades(saved.barricades);
      }
      if (Array.isArray(saved.completedObjectives)) {
        radio.restoreCompletedIds(saved.completedObjectives);
      }
    }

    const input = new InputManager(canvas);
    let isGameOver = false;
    let isSleeping = false;
    let gearOpen = false;
    let hasStarted = false;

    const setSleeping = (sleep: boolean, reason?: string) => {
      isSleeping = sleep;
      if (sleepOverlay) sleepOverlay.classList.toggle('hidden', !sleep);
      if (!sleep && reason) showToast(reason, 2.6);
    };

    const syncResourceHud = () => {
      if (woodEl) woodEl.textContent = String(player.wood);
      if (scrapEl) scrapEl.textContent = String(player.scrap);
      if (foodEl) foodEl.textContent = String(player.food);
      if (bandagesEl) bandagesEl.textContent = String(player.bandages);
      if (arrowsEl) arrowsEl.textContent = String(player.arrows);
      if (shellsEl) shellsEl.textContent = String(player.shells);
      if (fuelEl) fuelEl.textContent = String(player.fuel);
      if (molotovsEl) molotovsEl.textContent = String(player.molotovs);
      if (dockAmmoBow) dockAmmoBow.textContent = String(player.arrows);
      if (dockAmmoXbow) dockAmmoXbow.textContent = String(player.arrows);
      if (dockAmmoShotgun) dockAmmoShotgun.textContent = String(player.shells);
      if (drawerBandageCount) drawerBandageCount.textContent = `${player.bandages} left`;
      if (drawerFoodCount) drawerFoodCount.textContent = `${player.food} left`;
    };

    const syncHpHud = () => {
      const pct = Math.max(0, Math.round((player.hp / player.maxHp) * 100));
      if (hpFillEl) hpFillEl.style.width = `${pct}%`;
      if (hpTextEl) hpTextEl.textContent = String(Math.max(0, Math.ceil(player.hp)));
      if (vignetteEl) vignetteEl.classList.toggle('low-hp', player.hp > 0 && player.hp <= 30);
    };

    const syncGearHud = () => {
      const armor = player.totalArmor;
      if (armorValEl) armorValEl.textContent = `${armor}%`;
      if (gearArmorTotal) gearArmorTotal.textContent = `${armor}%`;

      const slots: ('head' | 'torso' | 'legs' | 'feet')[] = ['head', 'torso', 'legs', 'feet'];
      for (const s of slots) {
        const item = GEAR_CATALOG[player.gear[s]];
        const nameEl = document.getElementById(`gs-${s}`);
        const armEl = document.getElementById(`gs-${s}-arm`);
        if (nameEl && item) nameEl.textContent = item.name;
        if (armEl && item) armEl.textContent = `+${item.armor}%`;
      }
    };

    const syncWeaponHud = () => {
      slot1Btn?.classList.toggle('active', player.activeWeapon === 'crowbar');

      slot2Btn?.classList.toggle('hidden', !player.hasSledgehammer);
      slot2Btn?.classList.toggle('active', player.activeWeapon === 'sledgehammer');

      slot3Btn?.classList.toggle('hidden', !player.hasAxe);
      slot3Btn?.classList.toggle('active', player.activeWeapon === 'axe');

      slot4Btn?.classList.toggle('hidden', !player.hasBow);
      slot4Btn?.classList.toggle('active', player.activeWeapon === 'bow');

      slot5Btn?.classList.toggle('hidden', !player.hasCrossbow);
      slot5Btn?.classList.toggle('active', player.activeWeapon === 'crossbow');

      slot6Btn?.classList.toggle('hidden', !player.hasShotgun);
      slot6Btn?.classList.toggle('active', player.activeWeapon === 'shotgun');

      const def = WEAPONS[player.activeWeapon];
      crosshairEl?.classList.toggle('ranged', def.isRanged && !input.buildMode);
    };

    const syncBuildHud = () => {
      if (buildBar) buildBar.classList.toggle('hidden', !input.buildMode);
      if (buildWoodBtn) buildWoodBtn.classList.toggle('active', barricades.activeKind === 'wood');
      if (buildScrapBtn) buildScrapBtn.classList.toggle('active', barricades.activeKind === 'scrap');
      const def = WEAPONS[player.activeWeapon];
      if (attackBtnTitle) {
        attackBtnTitle.textContent = input.buildMode ? 'PLACE' : def.isRanged ? 'FIRE' : 'SMASH';
      }
      crosshairEl?.classList.toggle('ranged', def.isRanged && !input.buildMode);
    };

    const syncObjectivesHud = () => {
      if (!objectivesListEl) return;
      objectivesListEl.innerHTML = radio.objectives
        .map(
          (o) =>
            `<div class="obj-item${o.completed ? ' done' : ''}"><span class="obj-check">${o.completed ? '✓' : '○'}</span><div><b>${o.title}</b><div style="font-size:10px;opacity:0.75">${o.detail}</div></div></div>`
        )
        .join('');
    };

    const completeObjective = (id: string) => {
      const done = radio.complete(id);
      if (done) {
        sfx.playLoot();
        syncObjectivesHud();
        saveGameState(player, dayNight, zombies, barricades, radio);
        showToast(`OBJECTIVE COMPLETE: ${done.title}!`, 3.2);
      }
    };

    const tryPlaceSpikes = () => {
      if (player.wood >= 3 && player.scrap >= 2) {
        player.wood -= 3;
        player.scrap -= 2;
        const px = player.x - Math.sin(player.yaw) * 2.0;
        const pz = player.y - Math.cos(player.yaw) * 2.0;
        traps.placeSpikeTrap(px, pz, player.yaw);
        sfx.playBuild();
        syncResourceHud();
        completeObjective('fortify');
        saveGameState(player, dayNight, zombies, barricades, radio);
        showToast('Placed Floor Spike Trap (-3 Wood, -2 Scrap)!', 1.8);
      } else {
        sfx.playEmptyClick();
        showToast('Need 3 Wood & 2 Scrap for Spike Trap', 1.8);
      }
    };

    const setGearOpen = (open: boolean) => {
      gearOpen = open;
      gearDrawer?.classList.toggle('hidden', !open);
      if (open) {
        syncGearHud();
        syncResourceHud();
        syncObjectivesHud();
        if (document.pointerLockElement) document.exitPointerLock();
      }
    };

    const useFood = () => {
      if (player.food > 0 && (player.hp < player.maxHp || player.hunger < 90)) {
        player.food -= 1;
        player.hp = Math.min(player.maxHp, player.hp + 35);
        player.hunger = Math.min(player.maxHunger, player.hunger + 45);
        syncResourceHud();
        syncHpHud();
        sfx.playLoot();
        showToast('Ate Canned Food (+35 HP · Restored Energy)', 1.8);
      } else if (player.food <= 0) {
        showToast("No Food left — scavenge St John's shops!", 1.8);
      } else {
        showToast('Well fed & full health', 1.4);
      }
    };

    const useBandage = () => {
      if (player.bandages > 0 && player.hp < player.maxHp) {
        player.bandages -= 1;
        player.hp = Math.min(player.maxHp, player.hp + 55);
        syncResourceHud();
        syncHpHud();
        sfx.playLoot();
        showToast('Applied Medical Bandage (+55 HP)', 1.8);
      } else if (player.bandages <= 0) {
        showToast('No Bandages — check Warwick Pharmacy!', 1.8);
      } else {
        showToast('Health is already full', 1.4);
      }
    };

    if (wakeBtn) {
      wakeBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        setSleeping(false, 'Woke up');
      });
    }
    if (closeGearBtn) {
      closeGearBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        setGearOpen(false);
      });
    }
    if (craftArrowsBtn) {
      craftArrowsBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (player.wood >= 1 && player.scrap >= 1) {
          player.wood -= 1;
          player.scrap -= 1;
          player.arrows += 4;
          sfx.playBuild();
          syncResourceHud();
          saveGameState(player, dayNight, zombies, barricades, radio);
          showToast('Crafted +4 Arrows / Bolts!', 1.8);
        } else {
          sfx.playEmptyClick();
          showToast('Need 1 Wood & 1 Scrap to craft Arrows', 1.8);
        }
      });
    }
    if (craftMolotovBtn) {
      craftMolotovBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (player.fuel >= 1 && player.wood >= 1) {
          player.fuel -= 1;
          player.wood -= 1;
          player.molotovs += 2;
          sfx.playBuild();
          syncResourceHud();
          saveGameState(player, dayNight, zombies, barricades, radio);
          showToast('Crafted +2 Molotov Cocktails!', 1.8);
        } else {
          sfx.playEmptyClick();
          showToast('Need 1 Fuel & 1 Wood to craft Molotovs', 1.8);
        }
      });
    }
    if (craftSpikesBtn) {
      craftSpikesBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        setGearOpen(false);
        tryPlaceSpikes();
      });
    }
    if (useBandageDrawerBtn) {
      useBandageDrawerBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        useBandage();
      });
    }
    if (useFoodDrawerBtn) {
      useFoodDrawerBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        useFood();
      });
    }
    if (cycleWeatherBtn) {
      cycleWeatherBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const msg = weather.cycleWeather();
        if (drawerWeatherLabel) drawerWeatherLabel.textContent = weather.kind.toUpperCase();
        showToast(msg, 2.0);
      });
    }

    syncResourceHud();
    syncHpHud();
    syncGearHud();
    syncWeaponHud();
    syncBuildHud();

    renderer.render(player, 0.016, dayNight);

    // Show atmospheric Enter / Resume button over live 3D Paddocks backdrop
    if (loadingStatus) {
      loadingStatus.textContent = saved
        ? `Day ${saved.dayCount} · ${zombies.remainingCount} infected remaining in Warwick`
        : "Scavenge The Paddocks & St John's by day. Fortify and survive the night.";
    }
    if (startBtn) {
      startBtn.textContent = saved ? `RESUME DAY ${saved.dayCount}` : 'ENTER THE PADDOCKS';
      startBtn.classList.remove('hidden');
      startBtn.addEventListener('click', () => {
        sfx.unlock();
        hasStarted = true;
        loadingOverlay?.classList.add('hidden');
        showToast('Check Home House for Bow & Helmet · Search parked car boots [E] · [Tab] Map', 4.5);
      });
    } else {
      hasStarted = true;
      loadingOverlay?.classList.add('hidden');
    }

    let lastTime = performance.now();
    let hudTimer = 0;
    let autoSaveTimer = 0;
    let windTimer = 7.0;
    let heartbeatTimer = 1.0;
    const weaponOrder: WeaponId[] = ['crowbar', 'sledgehammer', 'axe', 'bow', 'crossbow', 'shotgun'];

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (isGameOver || !hasStarted) {
        renderer.render(player, dt, dayNight);
        requestAnimationFrame(frame);
        return;
      }

      const frameInput = input.consumeFrameInput(dt);

      if (frameInput.gearTogglePressed) {
        setGearOpen(!gearOpen);
      }
      if (gearOpen) {
        renderer.render(player, dt, dayNight);
        requestAnimationFrame(frame);
        return;
      }

      if (frameInput.muteTogglePressed) {
        sfx.muted = !sfx.muted;
        showToast(sfx.muted ? 'Audio Muted' : 'Audio On', 1.4);
      }

      if (frameInput.minimapTogglePressed) {
        const opened = touristMap.toggle();
        if (opened && document.pointerLockElement) {
          document.exitPointerLock();
        }
      }

      if (frameInput.barricadeKindSelect) {
        barricades.setKind(frameInput.barricadeKindSelect);
      }
      if (frameInput.rotateBuildPressed && input.buildMode) {
        barricades.rotateStep();
      }

      if (frameInput.weaponSelect) {
        player.equipWeapon(frameInput.weaponSelect);
        syncWeaponHud();
      } else if (frameInput.weaponCycleDelta !== 0 && !input.buildMode) {
        const unlocked = weaponOrder.filter((id) => player.hasWeapon(id));
        if (unlocked.length > 1) {
          const curIdx = unlocked.indexOf(player.activeWeapon);
          const nextIdx = (curIdx + frameInput.weaponCycleDelta + unlocked.length) % unlocked.length;
          player.equipWeapon(unlocked[nextIdx]);
          syncWeaponHud();
        }
      }
      syncBuildHud();

      if (frameInput.skipTimePressed) {
        showToast(dayNight.skipToNextPhase(), 2.2);
      }

      if (frameInput.weatherCyclePressed) {
        const msg = weather.cycleWeather();
        if (drawerWeatherLabel) drawerWeatherLabel.textContent = weather.kind.toUpperCase();
        showToast(msg, 2.0);
      }

      if (frameInput.flashlightTogglePressed) {
        const on = renderer.toggleFlashlight(dayNight);
        showToast(on ? 'Flashlight ON' : 'Flashlight OFF', 1.2);
      }

      if (frameInput.healPressed) useFood();
      if (frameInput.useBandagePressed) useBandage();

      if (!isSleeping && frameInput.throwDecoyPressed) {
        if (decoys.throwDecoy(renderer.camera)) {
          showToast('Threw Glass Bottle Decoy!', 1.4);
        }
      }

      if (!isSleeping && frameInput.throwMolotovPressed) {
        if (player.molotovs > 0) {
          if (traps.throwMolotov(renderer.camera)) {
            player.molotovs -= 1;
            syncResourceHud();
            completeObjective('fire_or_power');
            showToast('Threw Molotov Cocktail!', 1.6);
          }
        } else {
          sfx.playEmptyClick();
          showToast('No Molotovs — craft in [I] Gear (1 Fuel + 1 Wood)', 2.0);
        }
      }

      if (!isSleeping && frameInput.placeSpikesPressed) {
        tryPlaceSpikes();
      }

      // Sleeping loop (time accelerates, HP recovers, zombies STILL prowl!)
      const simDt = isSleeping ? dt * 5.5 : dt;
      if (isSleeping) {
        if (frameInput.interactPressed || frameInput.attackPressed) {
          setSleeping(false, 'Woke up');
        } else {
          if (player.hp < player.maxHp) {
            player.hp = Math.min(player.maxHp, player.hp + 9 * dt);
            syncHpHud();
          }
          if (sleepStatusEl) {
            sleepStatusEl.textContent = `HP ${Math.ceil(player.hp)}/${player.maxHp} · Day ${dayNight.dayCount} ${dayNight.phase} · Listen for zombies...`;
          }
          if (zombies.hasNearbyThreat(player.x, player.y, 4.6)) {
            sfx.playZombieGroan();
            setSleeping(false, 'Woken up! Infected right nearby!');
          }
        }
      }

      const { dawnTriggered, nightTriggered } = dayNight.update(simDt);
      if (nightTriggered) {
        renderer.flashlightManualOverride = null;
        showToast('Night has fallen! Zombies are hunting!', 3.6);
      } else if (dawnTriggered) {
        renderer.flashlightManualOverride = null;
        showDawnBanner(dayNight.dayCount, zombies.killCount, zombies.remainingCount);
        if (isSleeping) {
          setSleeping(false, `Woke up at Dawn of Day ${dayNight.dayCount}!`);
        } else {
          showToast(`Dawn of Day ${dayNight.dayCount}! Sunlight burns outdoor zombies!`, 3.6);
        }
      }

      const activeWeapon = WEAPONS[player.activeWeapon];
      const preview = barricades.updatePreview(input.buildMode, player);

      // Primary Action: Place Barricade OR Fire Ranged Weapon OR Melee Smash
      if (!isSleeping && frameInput.attackPressed) {
        if (input.buildMode) {
          const placed = barricades.tryPlace(player);
          if (placed.placed) {
            sfx.playBuild();
            syncResourceHud();
            completeObjective('fortify');
            saveGameState(player, dayNight, zombies, barricades, radio);
            showToast(placed.message, 1.6);
          } else {
            sfx.playMetalClank();
            showToast(placed.message, 1.6);
          }
        } else if (activeWeapon.isRanged) {
          if (player.attackCooldown <= 0) {
            if (activeWeapon.ammoType === 'arrows') {
              if (player.arrows > 0) {
                player.arrows -= 1;
                player.attackCooldown = activeWeapon.cooldown;
                const isBolt = activeWeapon.id === 'crossbow';
                projectiles.fireArrowOrBolt(renderer.camera, isBolt);
                renderer.triggerShotRecoil(isBolt ? 0.14 : 0.08, false);
                syncResourceHud();
              } else {
                sfx.playEmptyClick();
                showToast('Out of Arrows — craft more in [I] Gear!', 2.0);
              }
            } else if (activeWeapon.ammoType === 'shells') {
              if (player.shells > 0) {
                player.shells -= 1;
                player.attackCooldown = activeWeapon.cooldown;
                const res = projectiles.fireShotgun(renderer.camera);
                renderer.triggerShotRecoil(0.32, true);
                renderer.triggerShake(0.22);
                if (res.dropsWood || res.dropsScrap) {
                  player.wood += res.dropsWood;
                  player.scrap += res.dropsScrap;
                }
                syncResourceHud();
                if (res.headshots > 0) {
                  flashHitMarker(true);
                  showToast('HEADSHOT!', 1.4);
                } else if (res.zombiesKilled > 0) {
                  flashHitMarker(false);
                  showToast(`Blasted ${res.zombiesKilled} infected!`, 1.4);
                } else if (res.zombiesHit > 0) {
                  flashHitMarker(false);
                }
              } else {
                sfx.playEmptyClick();
                showToast("Out of 12g Shells — check St John's shops!", 2.0);
              }
            }
          }
        } else if (player.triggerSwing(activeWeapon.cooldown)) {
          const zHit = zombies.tryPlayerMeleeHit(renderer.camera, activeWeapon);
          if (zHit.hit) {
            sfx.playZombieHit(zHit.killed);
            flashHitMarker(false);
            renderer.triggerShake(zHit.killed ? 0.14 : 0.08);
            if (zHit.killed) {
              showToast(`Zombie eliminated! (${zombies.killCount} slain)`, 1.5);
            }
          } else {
            const outcome = destructibles.attackFromCamera(renderer.camera, activeWeapon);
            if (outcome.hit && outcome.target) {
              if (outcome.blockedByMaterial) {
                sfx.playMetalClank();
                renderer.triggerShake(0.04);
                if (outcome.message) showToast(outcome.message, 2.2);
              } else {
                if (outcome.exploded) {
                  sfx.playExplosion();
                  zombies.alertNoise(outcome.target.worldCenter.x, outcome.target.worldCenter.z, 38);
                } else if (outcome.target.material === 'glass') {
                  sfx.playGlassBreak();
                  zombies.alertNoise(outcome.target.worldCenter.x, outcome.target.worldCenter.z, 18);
                } else if (outcome.target.material === 'wood') {
                  sfx.playWoodHit(outcome.destroyed);
                  if (outcome.destroyed) {
                    zombies.alertNoise(outcome.target.worldCenter.x, outcome.target.worldCenter.z, 16);
                  }
                } else if (outcome.target.material === 'metal') {
                  sfx.playMetalClank();
                } else if (outcome.target.material === 'brick') {
                  sfx.playBrickHit(outcome.destroyed);
                }

                renderer.triggerShake(outcome.exploded ? 0.35 : outcome.destroyed ? 0.14 : 0.06);
                if (outcome.drops) {
                  player.wood += outcome.drops.wood;
                  player.scrap += outcome.drops.scrap;
                  syncResourceHud();
                }
                if (outcome.message) showToast(outcome.message, outcome.exploded ? 2.8 : 1.8);
              }
            } else {
              sfx.playSwing();
            }
          }
        }
      }

      // Check nearby loot, bed, radio, generator & aimed destructible
      const nearbyLoot = loot.findNearest(player.x, player.y, 2.6);
      const nearbyBed = interiors.findNearestBed(player.x, player.floorY, player.y, 2.6);
      const nearRadio = radio.isNearRadio(player.x, player.floorY, player.y, 2.6);
      const nearGenerator = traps.isNearGenerator(player.x, player.y, 2.8);
      const aimed = destructibles.raycastFromCamera(
        renderer.camera,
        activeWeapon.isRanged ? 3.2 : activeWeapon.reach + 0.4
      );

      // Interact [E]
      if (!isSleeping && frameInput.interactPressed) {
        if (nearbyLoot) {
          loot.collect(nearbyLoot);
          sfx.playLoot();
          if (nearbyLoot.wood) player.wood += nearbyLoot.wood;
          if (nearbyLoot.scrap) player.scrap += nearbyLoot.scrap;
          if (nearbyLoot.food) player.food += nearbyLoot.food;
          if (nearbyLoot.bandages) player.bandages += nearbyLoot.bandages;
          if (nearbyLoot.arrows) player.arrows += nearbyLoot.arrows;
          if (nearbyLoot.shells) player.shells += nearbyLoot.shells;
          if (nearbyLoot.fuel) player.fuel += nearbyLoot.fuel;
          if (nearbyLoot.molotovs) player.molotovs += nearbyLoot.molotovs;

          if (nearbyLoot.gearId) {
            const res = equipIfBetter(player.gear, nearbyLoot.gearId);
            syncGearHud();
            showToast(
              res.upgraded
                ? `Equipped ${res.item.name} (Armour: ${player.totalArmor}%)!`
                : `Found ${res.item.name} (current gear is stronger)`,
              2.8
            );
          } else if (nearbyLoot.weapon) {
            if (nearbyLoot.weapon === 'sledgehammer') player.hasSledgehammer = true;
            if (nearbyLoot.weapon === 'axe') player.hasAxe = true;
            if (nearbyLoot.weapon === 'bow') player.hasBow = true;
            if (nearbyLoot.weapon === 'crossbow') player.hasCrossbow = true;
            if (nearbyLoot.weapon === 'shotgun') player.hasShotgun = true;
            player.equipWeapon(nearbyLoot.weapon);
            syncWeaponHud();
            completeObjective('arm_up');
            showToast(`Equipped ${WEAPONS[nearbyLoot.weapon].label}!`, 3.0);
          } else {
            showToast(`Picked up ${nearbyLoot.label}`, 1.8);
          }
          syncResourceHud();
          saveGameState(player, dayNight, zombies, barricades, radio);
        } else if (nearRadio) {
          sfx.playRadioStatic();
          showToast(radio.nextDispatch(), 6.0);
        } else if (nearGenerator) {
          if (player.fuel > 0) {
            player.fuel -= 1;
            traps.refuelGenerator();
            sfx.playBuild();
            syncResourceHud();
            completeObjective('fire_or_power');
            showToast('Refuelled Home Floodlight Generator! (+90s Light)', 2.4);
          } else {
            sfx.playEmptyClick();
            showToast('Out of Petrol! Siphon parked car boots [E] or find Jerrycans', 2.4);
          }
        } else if (aimed && aimed.target.isBarricade && aimed.target.hp < aimed.target.maxHp) {
          const isWood = aimed.target.material === 'wood';
          if (isWood && player.wood >= 1) {
            player.wood -= 1;
            destructibles.repairTarget(aimed.target, 70);
            sfx.playBuild();
            syncResourceHud();
            showToast(`Repaired ${aimed.target.name} (-1 Wood)`, 1.6);
          } else if (!isWood && player.scrap >= 1) {
            player.scrap -= 1;
            destructibles.repairTarget(aimed.target, 90);
            sfx.playBuild();
            syncResourceHud();
            showToast(`Repaired ${aimed.target.name} (-1 Scrap)`, 1.6);
          } else if (aimed.target.isDoor) {
            destructibles.toggleDoor(aimed.target);
            sfx.playDoor();
          } else {
            showToast(`Need 1 ${isWood ? 'Wood' : 'Scrap'} to repair`, 1.5);
          }
        } else if (aimed && aimed.target.isCar && !aimed.target.carSearched) {
          const searchRes = destructibles.searchCarBoot(aimed.target);
          if (searchRes.searched) {
            sfx.playDoor();
            player.scrap += searchRes.reward.scrap;
            player.bandages += searchRes.reward.bandages;
            player.food += searchRes.reward.food;
            player.shells += searchRes.reward.shells;
            player.fuel += searchRes.reward.fuel;
            syncResourceHud();
            completeObjective('raid_shops');
            saveGameState(player, dayNight, zombies, barricades, radio);
            showToast(
              searchRes.alarmSetOff
                ? `ALARM! Found ${searchRes.reward.label}!`
                : `Searched Boot: ${searchRes.reward.label}`,
              2.8
            );
          }
        } else if (aimed && aimed.target.isDoor) {
          destructibles.toggleDoor(aimed.target);
          sfx.playDoor();
        } else if (nearbyBed) {
          if (zombies.hasNearbyThreat(player.x, player.y, 4.6)) {
            showToast("Can't sleep — infected too close!", 2.0);
          } else {
            setSleeping(true);
          }
        }
      }

      // Context Interact button label & center minimal prompt
      const canRepair = Boolean(aimed && aimed.target.isBarricade && aimed.target.hp < aimed.target.maxHp);
      const canSearchCar = Boolean(aimed && aimed.target.isCar && !aimed.target.carSearched);
      const canInteract = Boolean(
        nearbyLoot || nearRadio || nearGenerator || nearbyBed || canRepair || canSearchCar || (aimed && aimed.target.isDoor)
      );
      if (interactBtn) interactBtn.disabled = !canInteract;
      if (interactLbl) {
        if (nearbyLoot) interactLbl.textContent = 'LOOT';
        else if (nearRadio) interactLbl.textContent = 'RADIO';
        else if (nearGenerator) interactLbl.textContent = 'FUEL';
        else if (canSearchCar) interactLbl.textContent = 'BOOT';
        else if (canRepair) interactLbl.textContent = 'FIX';
        else if (aimed && aimed.target.isDoor) interactLbl.textContent = aimed.target.doorOpen ? 'CLOSE' : 'OPEN';
        else if (nearbyBed) interactLbl.textContent = 'SLEEP';
        else interactLbl.textContent = 'USE';
      }

      if (targetHud && targetName && targetAction) {
        if (isSleeping) {
          targetHud.classList.add('hidden');
        } else if (input.buildMode) {
          targetHud.classList.remove('hidden');
          targetName.textContent = preview.label;
          targetAction.textContent = preview.valid
            ? preview.snappedKind === 'free'
              ? '[LMB] Place · [R] Rotate'
              : `[LMB] Snap to ${preview.snappedKind === 'door' ? 'Door' : 'Window'}`
            : preview.reason || 'Blocked';
        } else if (nearbyLoot) {
          targetHud.classList.remove('hidden');
          targetName.textContent = nearbyLoot.label;
          targetAction.textContent = '[E] Pick up';
        } else if (nearRadio) {
          targetHud.classList.remove('hidden');
          targetName.textContent = 'Emergency Survivor Radio';
          targetAction.textContent = '[E] Listen to Broadcast';
        } else if (nearGenerator) {
          targetHud.classList.remove('hidden');
          const secs = Math.ceil(traps.generator?.fuelSeconds ?? 0);
          targetName.textContent = secs > 0 ? `Floodlight Generator (${secs}s)` : 'Floodlight Generator (Off)';
          targetAction.textContent = '[E] Add 1 Petrol Fuel (+90s Light)';
        } else if (aimed) {
          const t = aimed.target;
          const canBreak = activeWeapon.damage[t.material] > 0;
          targetHud.classList.remove('hidden');
          targetName.textContent = t.name;
          if (t.isCar && !t.carSearched) {
            targetAction.textContent = '[E] Search Boot · [LMB] Smash';
          } else if (t.isBarricade && t.hp < t.maxHp) {
            targetAction.textContent =
              t.material === 'wood' ? '[E] Repair (-1 Wood)' : '[E] Repair (-1 Scrap)';
          } else if (t.isDoor) {
            if (t.lockBar) {
              targetAction.textContent = t.doorOpen ? '[E] Close & Lock Bar' : '[E] Lift Locking Bar';
            } else {
              targetAction.textContent = t.doorOpen ? '[E] Close Door' : '[E] Open Door';
            }
          } else {
            targetAction.textContent = canBreak
              ? activeWeapon.isRanged
                ? ''
                : '[LMB] Smash'
              : t.material === 'brick'
                ? 'Needs Sledgehammer'
                : '';
          }
        } else if (nearbyBed) {
          targetHud.classList.remove('hidden');
          targetName.textContent = nearbyBed.houseName;
          targetAction.textContent = '[E] Sleep (Recover HP)';
        } else {
          targetHud.classList.add('hidden');
        }
      }

      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0 && toastEl) toastEl.classList.add('hidden');
      }
      if (vignetteTimer > 0) {
        vignetteTimer -= dt;
        if (vignetteTimer <= 0 && vignetteEl) vignetteEl.classList.remove('flash');
      }
      if (hitMarkerTimer > 0) {
        hitMarkerTimer -= dt;
        if (hitMarkerTimer <= 0 && crosshairEl) crosshairEl.classList.remove('hit', 'headshot');
      }
      if (damageArcTimer > 0) {
        damageArcTimer -= dt;
        if (damageArcTimer <= 0 && damageArcEl) damageArcEl.classList.remove('visible');
      }
      if (dawnBannerTimer > 0) {
        dawnBannerTimer -= dt;
        if (dawnBannerTimer <= 0 && dawnBannerEl) dawnBannerEl.classList.add('hidden');
      }
      if (player.hp > 0 && player.hp <= 30) {
        heartbeatTimer -= dt;
        if (heartbeatTimer <= 0) {
          heartbeatTimer = 1.15;
          sfx.playHeartbeat();
        }
      }

      if (!isSleeping) {
        const moveStep = player.update(
          dt,
          frameInput.forward,
          frameInput.strafe,
          frameInput.yawDelta,
          frameInput.pitchDelta,
          world,
          interiors,
          frameInput.sprinting,
          frameInput.crouching
        );
        if (moveStep.stepTriggered) {
          const indoors = world.getRoof(world.worldToCellX(player.x), world.worldToCellY(player.y)) > 0;
          sfx.playFootstep(indoors, player.isSprinting, player.isCrouching);
        }
      }

      if (staminaFillEl) {
        staminaFillEl.style.width = `${Math.round((player.stamina / player.maxStamina) * 100)}%`;
      }

      // Step flying arrows/bolts
      const projRes = projectiles.update(dt);
      if (projRes.headshots > 0) {
        flashHitMarker(true);
        showToast('HEADSHOT!', 1.3);
      } else if (projRes.zombiesKilled > 0) {
        flashHitMarker(false);
        showToast(`Infected dropped! (${zombies.killCount} slain)`, 1.4);
      } else if (projRes.zombiesHit > 0) {
        flashHitMarker(false);
      }
      if (projRes.dropsWood || projRes.dropsScrap) {
        player.wood += projRes.dropsWood;
        player.scrap += projRes.dropsScrap;
        syncResourceHud();
      }

      // Step thrown glass bottle decoys
      const decoyHits = decoys.update(dt);
      for (const hit of decoyHits) {
        const lured = zombies.alertNoise(hit.x, hit.z, 28);
        if (lured > 0) showToast(`Lured ${lured} infected toward the bottle!`, 1.8);
      }

      if (dayNight.nightFactor > 0.5) {
        windTimer -= dt;
        if (windTimer <= 0) {
          windTimer = 8 + Math.random() * 8;
          sfx.playNightWindGust();
        }
      }

      // Step Molotovs, Fire Patches, Spike Traps & Home Floodlight Generator
      traps.update(dt);

      // Check location-based survival objectives (St John's shops & Police Checkpoint)
      if (Math.hypot(player.x - checkpointPos.x, player.y - checkpointPos.z) < 14) {
        completeObjective('checkpoint');
      }

      // Update Zombies + apply UK Clothing/Armour damage mitigation!
      const zStep = zombies.update(dt, player.x, player.y, dayNight, player.isCrouching);
      if (zStep.areaJustCleared) {
        completeObjective('clear_warwick');
        sfx.playLoot();
        showToast('WARWICK SLICE CLEARED! Every seeded infected eliminated!', 5.0);
      }
      if (zStep.playerDamageTaken > 0) {
        if (isSleeping) setSleeping(false, 'Attacked in your sleep!');
        const mitigated = Math.max(2, Math.round(zStep.playerDamageTaken * (1 - player.totalArmor / 100)));
        player.hp = Math.max(0, player.hp - mitigated);
        syncHpHud();
        flashDamage();
        if (zStep.lastAttackerPos) {
          showDamageDirection(
            zStep.lastAttackerPos.x,
            zStep.lastAttackerPos.z,
            player.x,
            player.y,
            player.yaw
          );
        }
        sfx.playPlayerHurt();
        renderer.triggerShake(0.18);
        if (player.hp <= 0) {
          isGameOver = true;
          if (document.pointerLockElement) document.exitPointerLock();
          if (gameOverStatsEl) {
            gameOverStatsEl.textContent = `Survived to Day ${dayNight.dayCount} · ${zombies.killCount} Zombies Slain`;
          }
          gameOverEl?.classList.remove('hidden');
        }
      }

      particles.update(dt);
      const dStep = destructibles.update(dt);
      for (const alarmPos of dStep.alarmPositions) {
        zombies.alertNoise(alarmPos.x, alarmPos.z, 36);
      }
      const playerIndoors =
        world.getRoof(world.worldToCellX(player.x), world.worldToCellY(player.y)) > 0;
      weather.update(dt, player.x, player.y, playerIndoors);
      loot.update(dt);
      renderer.render(player, dt, dayNight);
      touristMap.render(world, destructibles);

      autoSaveTimer += dt;
      if (autoSaveTimer >= 10) {
        autoSaveTimer = 0;
        saveGameState(player, dayNight, zombies, barricades, radio);
      }

      hudTimer += dt;
      if (hudTimer >= 0.15) {
        hudTimer = 0;
        if (dayLabelEl) dayLabelEl.textContent = `DAY ${dayNight.dayCount} · ${dayNight.phase}`;
        if (sunFillEl) {
          sunFillEl.style.width = `${Math.round(dayNight.timeOfDay * 100)}%`;
          sunFillEl.classList.toggle('night', !dayNight.isDaylight);
        }
        if (locationEl) {
          const cx = world.worldToCellX(player.x);
          const cy = world.worldToCellY(player.y);
          const inBuilding = world.getRoof(cx, cy) > 0;
          const rem = zombies.remainingCount;
          const status = rem === 0 ? 'ALL CLEAR' : `${rem} Remaining`;
          const areaName = world.getNearestStreetName(player.x, player.y);
          const floorLabel = player.floorY > 1.35 ? 'Upstairs (2F)' : 'Indoors (1F)';
          locationEl.textContent = inBuilding ? `${floorLabel} · ${status}` : `${areaName} · ${status}`;
        }
        if (coordsEl) {
          coordsEl.textContent = `${compassLabel(player.yaw)} · ${Math.round(player.x)}m, ${Math.round(player.y)}m`;
        }
      }

      requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (loadingStatus) loadingStatus.textContent = `Error: ${message}`;
    console.error(err);
  }
}

bootstrap();
