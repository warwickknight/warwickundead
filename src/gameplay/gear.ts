export type GearSlot = 'head' | 'torso' | 'legs' | 'feet';

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  armor: number; // Damage reduction percentage points (e.g., 15 = 15% reduction)
  rarity: 'common' | 'uncommon' | 'rare';
  description: string;
}

export const GEAR_CATALOG: Record<string, GearItem> = {
  // Starter clothes
  beanie: {
    id: 'beanie',
    name: 'Wool Beanie',
    slot: 'head',
    armor: 4,
    rarity: 'common',
    description: 'Warm Warwick winter knit.',
  },
  hoodie: {
    id: 'hoodie',
    name: 'Cotton Hoodie',
    slot: 'torso',
    armor: 5,
    rarity: 'common',
    description: 'Light everyday layer.',
  },
  jeans: {
    id: 'jeans',
    name: 'Denim Jeans',
    slot: 'legs',
    armor: 6,
    rarity: 'common',
    description: 'Thick denim resists light scratches.',
  },
  trainers: {
    id: 'trainers',
    name: 'Running Trainers',
    slot: 'feet',
    armor: 4,
    rarity: 'common',
    description: 'Quiet and light for sprinting.',
  },

  // Lootable UK Upgrades
  cycle_helmet: {
    id: 'cycle_helmet',
    name: 'Cycling Helmet',
    slot: 'head',
    armor: 11,
    rarity: 'uncommon',
    description: 'Solid shell from a Paddocks garage.',
  },
  hard_hat: {
    id: 'hard_hat',
    name: 'Site Hard Hat',
    slot: 'head',
    armor: 16,
    rarity: 'rare',
    description: 'Industrial impact protection.',
  },
  leather_jacket: {
    id: 'leather_jacket',
    name: 'Leather Biker Jacket',
    slot: 'torso',
    armor: 16,
    rarity: 'uncommon',
    description: 'Tough hide resists zombie bites.',
  },
  hivis_coat: {
    id: 'hivis_coat',
    name: 'Padded Work Coat',
    slot: 'torso',
    armor: 21,
    rarity: 'uncommon',
    description: 'Heavy weatherproof council parka.',
  },
  stab_vest: {
    id: 'stab_vest',
    name: 'Security Stab Vest',
    slot: 'torso',
    armor: 30,
    rarity: 'rare',
    description: 'Kevlar-lined vest from St John\'s.',
  },
  cargo_trousers: {
    id: 'cargo_trousers',
    name: 'Reinforced Work Trousers',
    slot: 'legs',
    armor: 13,
    rarity: 'uncommon',
    description: 'Cordura knee pads and heavy canvas.',
  },
  moto_trousers: {
    id: 'moto_trousers',
    name: 'Armoured Biker Trousers',
    slot: 'legs',
    armor: 18,
    rarity: 'rare',
    description: 'Abrasion-proof Kevlar touring pants.',
  },
  steel_boots: {
    id: 'steel_boots',
    name: 'Steel-Toe Work Boots',
    slot: 'feet',
    armor: 11,
    rarity: 'uncommon',
    description: 'Heavy-duty safety boots.',
  },
};

export interface EquippedGear {
  head: string;
  torso: string;
  legs: string;
  feet: string;
}

export function createStarterGear(): EquippedGear {
  return {
    head: 'beanie',
    torso: 'hoodie',
    legs: 'jeans',
    feet: 'trainers',
  };
}

export function computeTotalArmor(equipped: EquippedGear): number {
  const sum =
    (GEAR_CATALOG[equipped.head]?.armor ?? 0) +
    (GEAR_CATALOG[equipped.torso]?.armor ?? 0) +
    (GEAR_CATALOG[equipped.legs]?.armor ?? 0) +
    (GEAR_CATALOG[equipped.feet]?.armor ?? 0);
  return Math.min(70, sum); // Cap at 70% max damage mitigation
}

export function equipIfBetter(
  equipped: EquippedGear,
  itemId: string
): { upgraded: boolean; item: GearItem; previous?: GearItem } {
  const item = GEAR_CATALOG[itemId];
  if (!item) {
    return { upgraded: false, item: GEAR_CATALOG.hoodie };
  }
  const current = GEAR_CATALOG[equipped[item.slot]];
  if (!current || item.armor > current.armor) {
    equipped[item.slot] = item.id;
    return { upgraded: true, item, previous: current };
  }
  return { upgraded: false, item, previous: current };
}
