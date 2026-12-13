import { Player } from '../entities/Player';
import { BarricadeBuilder, SavedBarricadeRecord } from './barricades';
import { DayNightCycle } from './dayNight';
import { WeaponId } from './destruction';
import { EquippedGear } from './gear';
import { RadioObjectiveManager } from './objectives';
import { ZombieManager } from './zombies';

const SAVE_KEY = 'warwick_dead_save_v3';

export interface SavedState {
  dayCount: number;
  timeOfDay: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  hp: number;
  wood: number;
  scrap: number;
  food: number;
  bandages: number;
  arrows: number;
  shells: number;
  fuel?: number;
  molotovs?: number;
  hasSledgehammer: boolean;
  hasAxe: boolean;
  hasBow: boolean;
  hasCrossbow: boolean;
  hasShotgun: boolean;
  activeWeapon: WeaponId;
  gear: EquippedGear;
  clearedZombieNodeIds: number[];
  killCount: number;
  barricades: SavedBarricadeRecord[];
  completedObjectives?: string[];
}

export function saveGameState(
  player: Player,
  dayNight: DayNightCycle,
  zombies: ZombieManager,
  barricades: BarricadeBuilder,
  radio?: RadioObjectiveManager
): void {
  try {
    const state: SavedState = {
      dayCount: dayNight.dayCount,
      timeOfDay: dayNight.timeOfDay,
      playerX: player.x,
      playerZ: player.y,
      playerYaw: player.yaw,
      hp: player.hp,
      wood: player.wood,
      scrap: player.scrap,
      food: player.food,
      bandages: player.bandages,
      arrows: player.arrows,
      shells: player.shells,
      fuel: player.fuel,
      molotovs: player.molotovs,
      hasSledgehammer: player.hasSledgehammer,
      hasAxe: player.hasAxe,
      hasBow: player.hasBow,
      hasCrossbow: player.hasCrossbow,
      hasShotgun: player.hasShotgun,
      activeWeapon: player.activeWeapon,
      gear: { ...player.gear },
      clearedZombieNodeIds: zombies.getClearedNodeIds(),
      killCount: zombies.killCount,
      barricades: barricades.exportSavedBarricades(),
      completedObjectives: radio?.exportCompletedIds() ?? [],
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGameState(): SavedState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedState;
    if (typeof parsed.dayCount !== 'number' || typeof parsed.playerX !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearGameState(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}
