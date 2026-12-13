export const CELL_SIZE = 0.5; // meters per grid cell

export const GroundType = {
  GRASS: 0,
  ASPHALT: 1,
  PAVEMENT: 2,
  FLOOR_WOOD: 3,
  FLOOR_TILE: 4,
  RUBBLE: 5,
  RAILWAY: 6,
} as const;

export type GroundTypeValue = (typeof GroundType)[keyof typeof GroundType];

export const WallType = {
  EMPTY: 0,
  BRICK_WALL: 1,
  INTERIOR_WALL: 2,
  FENCE: 3,
  WINDOW: 4,
  DOOR_CLOSED: 5,
  DOOR_OPEN: 6,
  BARRICADE_WOOD: 7,
  BARRICADE_SCRAP: 8,
  CAR_HULL: 9,
  BORDER_IMPASSABLE: 10,
} as const;

export type WallTypeValue = (typeof WallType)[keyof typeof WallType];

export const WALL_MAX_HP: Record<number, number> = {
  [WallType.EMPTY]: 0,
  [WallType.BRICK_WALL]: 200,
  [WallType.INTERIOR_WALL]: 100,
  [WallType.FENCE]: 60,
  [WallType.WINDOW]: 40,
  [WallType.DOOR_CLOSED]: 80,
  [WallType.DOOR_OPEN]: 60,
  [WallType.BARRICADE_WOOD]: 120,
  [WallType.BARRICADE_SCRAP]: 220,
  [WallType.CAR_HULL]: 180,
  [WallType.BORDER_IMPASSABLE]: 255,
};

export function isWallSolid(wall: number): boolean {
  return wall !== WallType.EMPTY && wall !== WallType.DOOR_OPEN;
}
