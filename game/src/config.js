// config.js — every tuning number, name, colour and price in one place.
// The rest of the game reads from here; no drawing or simulation lives in this file.

export const TILE = 32;
export const WORLD_W = 160;
export const WORLD_H = 160;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const DAY_LEN = 90;          // seconds of daylight
export const NIGHT_LEN = 60;        // seconds of night
export const CYCLE = DAY_LEN + NIGHT_LEN; // 150 s per day
export const NIGHTS_TO_CHARGE = 5;
export const DEADLINE = CYCLE * NIGHTS_TO_CHARGE; // dawn of day 6
export const DUNGEON_TIME_SCALE = 0.25; // the ruins run on their own slow clock
export const MAX_FLOOR = 25;

export const PLAYER_BASE_HP = 100;
export const PLAYER_BASE_STAMINA = 100;
export const PLAYER_SPEED = 168;
export const SPRINT_MULT = 1.55;
export const DASH_TIME = 0.3;
export const DASH_COST = 15;
export const DASH_COOLDOWN = 1.0;
export const CRIT_BASE = 0.05;
export const CRIT_MULT = 2;

export const PALETTE = {
  ink: '#1c1622',
  ink2: '#2a2233',
  panel: 'rgba(26, 21, 30, 0.92)',
  panelEdge: '#6b5a44',
  panelEdgeLit: '#c8a25c',
  text: '#f2e7cf',
  textDim: '#a99f8e',
  gold: '#e8c46a',
  gate: '#a468ff',
  gateLight: '#d9b6ff',
  gateDeep: '#5a2a9c',
  blood: '#c2453f',
  health: '#c94b45',
  hunger: '#d58a3a',
  thirst: '#4a9ad4',
  stamina: '#7fbf55',
  warmth: '#d4683c',
  sleep: '#8f7fd4',
  xp: '#e8c46a',
};

// Terrain colours, warm village + cool wilds.
export const TERRAIN = {
  grass: '#5f8f45',
  grassAlt: '#699a4b',
  forest: '#3d6b34',
  forestAlt: '#45753a',
  path: '#b09a72',
  stone: '#8a8378',
  stoneAlt: '#7a746a',
  water: '#34638f',
  waterDeep: '#2a5278',
  sand: '#cfb886',
  ruins: '#6f6a66',
  ruinsAlt: '#7c7671',
  village: '#927d58',
  farm: '#8a6b3f',
};

export const RACES = {
  human: {
    name: 'Human', color: '#e0b088', accent: '#4f7fbf',
    blurb: 'Balanced in all things. +10% XP from every kill and harvest.',
    xpMult: 1.1, hpMult: 1, defMult: 1, meleeMult: 1, bowMult: 1,
    speedMult: 1, mineMult: 1,
  },
  elf: {
    name: 'Elf', color: '#d8c9a6', accent: '#5faf7a',
    blurb: 'Fast and precise. +25% bow damage, +10% movement speed.',
    xpMult: 1, hpMult: 1, defMult: 1, meleeMult: 1, bowMult: 1.25,
    speedMult: 1.1, mineMult: 1,
  },
  beast: {
    name: 'Beast', color: '#b98a5c', accent: '#b8543f',
    blurb: 'Claws and fury. +25% melee damage, +10 max HP.',
    xpMult: 1, hpMult: 1.1, defMult: 1, meleeMult: 1.25, bowMult: 1,
    speedMult: 1.02, mineMult: 1,
  },
  dwarf: {
    name: 'Dwarf', color: '#c99a72', accent: '#c8a25c',
    blurb: 'Stone in the blood. +25% DEF, mines 50% faster.',
    xpMult: 1, hpMult: 1, defMult: 1.25, meleeMult: 1, bowMult: 1,
    speedMult: 0.96, mineMult: 1.5,
  },
};

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
export const RARITY = {
  common:    { name: 'Common',    color: '#b9b9c0', dmg: 1.0, crit: 0,    heal: 0, speed: 0,    key: 0 },
  uncommon:  { name: 'Uncommon',  color: '#6ec46e', dmg: 1.5, crit: 0.05, heal: 0, speed: 0,    key: 1 },
  rare:      { name: 'Rare',      color: '#5aa8e8', dmg: 2.2, crit: 0.10, heal: 1, speed: 0,    key: 2 },
  epic:      { name: 'Epic',      color: '#b073ea', dmg: 3.2, crit: 0.15, heal: 2, speed: 0.10, key: 3 },
  legendary: { name: 'Legendary', color: '#ef9a3c', dmg: 4.5, crit: 0.20, heal: 3, speed: 0.15, key: 4 },
  mythic:    { name: 'Mythic',    color: '#e8504a', dmg: 6.5, crit: 0.30, heal: 5, speed: 0.20, key: 5 },
};

export const WEAPON_TYPES = {
  dagger: { name: 'Dagger', dmg: 8,  reach: 46,  arc: 1.5, cd: 0.28, ranged: false, twoHanded: false },
  sword:  { name: 'Sword',  dmg: 12, reach: 58,  arc: 1.7, cd: 0.42, ranged: false, twoHanded: false },
  spear:  { name: 'Spear',  dmg: 14, reach: 82,  arc: 0.9, cd: 0.55, ranged: false, twoHanded: false },
  bow:    { name: 'Bow',    dmg: 10, reach: 460, arc: 0,   cd: 0.7,  ranged: true,  twoHanded: false, proj: 'arrow' },
  staff:  { name: 'Staff',  dmg: 14, reach: 420, arc: 0,   cd: 0.85, ranged: true,  twoHanded: false, proj: 'bolt' },
  axe:    { name: 'Axe',    dmg: 20, reach: 66,  arc: 1.9, cd: 0.75, ranged: false, twoHanded: true },
};

// Defence values per rarity index for the four armour pieces.
export const ARMOR_TABLE = {
  body:    { name: 'Body Armor', def: [5, 10, 15, 25, 40, 60], hp: [10, 20, 30, 50, 80, 120] },
  helmet:  { name: 'Helmet',     def: [2, 4, 6, 10, 15, 25],   hp: [5, 10, 15, 25, 40, 60] },
  shield:  { name: 'Shield',     def: [3, 6, 9, 14, 20, 30],   hp: [0, 0, 0, 0, 0, 0], block: [0.70, 0.75, 0.80, 0.85, 0.88, 0.90] },
  ring:    { name: 'Ring',       def: [0, 0, 0, 0, 0, 0],      hp: [0, 0, 0, 0, 0, 0] },
  amulet:  { name: 'Amulet',     def: [0, 0, 0, 0, 0, 0],      hp: [0, 0, 0, 0, 0, 0] },
};

// Tool tiers (Common..Epic) and their gathering multiplier.
export const TOOL_TIERS = [
  { name: 'Common',    rarity: 0, mult: 1.0 },
  { name: 'Uncommon',  rarity: 1, mult: 1.5 },
  { name: 'Rare',      rarity: 2, mult: 2.0 },
  { name: 'Epic',      rarity: 3, mult: 3.0 },
];

export const ITEMS = {
  // --- gathered ---
  magic_wood:    { name: 'Magic Wood',   icon: 'wood',    sell: 5,   desc: 'Resin-sweet timber from the Magic Forest.' },
  stone:         { name: 'Stone',        icon: 'stone',   sell: 3,   desc: 'Common rock, found almost anywhere.' },
  iron:          { name: 'Iron Ore',     icon: 'ore',     sell: 15,  color: '#b9bcc4', desc: 'Heavy grey ore from forest seams.' },
  silver:        { name: 'Silver Ore',   icon: 'ore',     sell: 40,  color: '#dfe6ee', desc: 'Bright metal from deep nodes.' },
  gold_ore:      { name: 'Gold Ore',     icon: 'ore',     sell: 100, color: '#f0c24a', desc: 'Rare yellow vein.' },
  mana_crystal:  { name: 'Mana Crystal', icon: 'crystal', sell: 20,  desc: 'A shard humming with gate-magic.' },
  large_mana_crystal: { name: 'Large Mana Crystal', icon: 'bigcrystal', sell: 200, desc: 'Ten shards fused into one.' },
  fruit:         { name: 'Forest Fruit',  icon: 'fruit',  sell: 4,   desc: 'Sweet, and thirst-quenching.' },
  herbal:        { name: 'Herbal',        icon: 'herb',   sell: 6,   desc: 'Bitter leaf used in brews.' },
  meat:          { name: 'Raw Meat',      icon: 'meat',   sell: 8,   desc: 'Cook it before eating.' },
  cooked_meat:   { name: 'Roast Meat',    icon: 'meat',   sell: 14,  desc: 'Hot food. Restores a lot of hunger.' },
  hide:          { name: 'Hide',          icon: 'hide',   sell: 10,  desc: 'Cured animal hide.' },
  water_flask:   { name: 'Water Flask',   icon: 'water',  sell: 5,   desc: 'Spring water for brews and drinking.' },
  charcoal:      { name: 'Charcoal',      icon: 'coal',   sell: 4,   desc: 'Fuel for the campfire.' },
  // --- monster drops ---
  slime_gel:     { name: 'Slime Gel',     icon: 'gel',    sell: 10 },
  goblin_ear:    { name: 'Goblin Ear',    icon: 'ear',    sell: 20 },
  wolf_pelt:     { name: 'Wolf Pelt',     icon: 'hide',   sell: 200 },
  orc_tusk:      { name: 'Orc Tusk',      icon: 'tusk',   sell: 500 },
  dark_elf_essence: { name: 'Dark Elf Essence', icon: 'essence', sell: 10000 },
  crystal_core:  { name: 'Crystal Core',  icon: 'core',   sell: 30000 },
  wraith_essence:{ name: 'Wraith Essence',icon: 'essence', sell: 50000 },
  dragon_heart:  { name: 'Dragon Heart',  icon: 'heart',  sell: 150000 },
  ogre_crown:    { name: 'Ogre Crown',    icon: 'crown',  sell: 0,   desc: 'Not for sale. The Ogre King wore it.' },
  // --- potions ---
  potion_hp_s:    { name: 'Small HP Potion', icon: 'potion', tint: '#d3403a', use: 'heal', amount: 30,  sell: 60,   desc: 'Restores 30 HP.' },
  potion_hp_l:    { name: 'Large HP Potion', icon: 'potion', tint: '#f05a52', use: 'heal', amount: 80,  sell: 180,  desc: 'Restores 80 HP.' },
  potion_stamina: { name: 'Stamina Potion',  icon: 'potion', tint: '#7fbf55', use: 'stamina', amount: 60, sell: 80, desc: 'Refills 60 stamina.' },
  potion_antipoison: { name: 'Anti-Poison Potion', icon: 'potion', tint: '#8f7fd4', use: 'cure', sell: 120, desc: 'Clears poison and restores 20 HP.' },
  potion_speed:   { name: 'Speed Potion',    icon: 'potion', tint: '#5fc8d8', use: 'speed', sell: 150, desc: '+35% speed for 20 s.' },
  potion_strength:{ name: 'Strength Potion', icon: 'potion', tint: '#e08a3a', use: 'strength', sell: 200, desc: '+40% damage for 20 s.' },
  potion_fire:    { name: 'Fire Resistance Potion', icon: 'potion', tint: '#e05a2a', use: 'fire', sell: 160, desc: 'Halves burn damage for 45 s.' },
  potion_warmth:  { name: 'Warmth Potion',   icon: 'potion', tint: '#f0b040', use: 'warmth', sell: 140, desc: 'Warmth to full, warm blood for 40 s.' },
  // --- tools ---
  axe_0: { name: 'Common Axe',    icon: 'axe',    tool: 'axe',    tier: 0, sell: 120 },
  axe_1: { name: 'Uncommon Axe',  icon: 'axe',    tool: 'axe',    tier: 1, sell: 600 },
  axe_2: { name: 'Rare Axe',      icon: 'axe',    tool: 'axe',    tier: 2, sell: 2400 },
  axe_3: { name: 'Epic Axe',      icon: 'axe',    tool: 'axe',    tier: 3, sell: 9000 },
  pick_0: { name: 'Common Pickaxe', icon: 'pick',  tool: 'pick',   tier: 0, sell: 120 },
  pick_1: { name: 'Uncommon Pickaxe', icon: 'pick',tool: 'pick',   tier: 1, sell: 600 },
  pick_2: { name: 'Rare Pickaxe', icon: 'pick',   tool: 'pick',   tier: 2, sell: 2400 },
  pick_3: { name: 'Epic Pickaxe', icon: 'pick',   tool: 'pick',   tier: 3, sell: 9000 },
  // --- placeables ---
  torch:    { name: 'Torch',    icon: 'torch', place: 'torch',    sell: 10,  desc: 'Warmth and light where you stand it.' },
  campfire: { name: 'Campfire',  icon: 'fire',  place: 'campfire', sell: 30,  desc: 'Cooks food, brews potions, keeps you warm.' },
  workbench:{ name: 'Workbench', icon: 'bench', place: 'workbench',sell: 40,  desc: 'Crafts keys and tools.' },
  shelter:  { name: 'Shelter',  icon: 'tent',  place: 'shelter',  sell: 60,  desc: 'Rest here: stamina and 20 HP in 10 s.' },
  fence:    { name: 'Fence',    icon: 'fence', place: 'fence',    sell: 8,   desc: 'Blocks monster paths. Has 120 HP.' },
  trap:     { name: 'Trap',     icon: 'trap',  place: 'trap',     sell: 35,  desc: 'Deals 20 damage once to any monster that steps on it.' },
  // --- keys ---
  key_wooden:  { name: 'Wooden Key',  icon: 'key', rarity: 0, sell: 100,  desc: 'Opens the stair on floors 1-4.' },
  key_iron:    { name: 'Iron Key',    icon: 'key', rarity: 1, sell: 400,  desc: 'Opens the stair on floors 5-8.' },
  key_silver:  { name: 'Silver Key',  icon: 'key', rarity: 2, sell: 1200, desc: 'Opens the stair on floors 9-12.' },
  key_gold:    { name: 'Gold Key',    icon: 'key', rarity: 3, sell: 4000, desc: 'Opens the stair on floors 13-16.' },
  key_crystal: { name: 'Crystal Key', icon: 'key', rarity: 4, sell: 12000,desc: 'Opens the stair on floors 17-20.' },
  key_shadow:  { name: 'Shadow Key',  icon: 'key', rarity: 4, sell: 20000,desc: 'Opens the stair on floors 21-24.' },
  key_gate:    { name: 'Gate Key',    icon: 'key', rarity: 5, sell: 30000,desc: 'The mythic key that opens floor 25.' },
};

export const KEY_TIERS = [
  { item: 'key_wooden',  name: 'Wooden Key',  rarity: 0, floors: [1, 4],   cost: { magic_wood: 3 } },
  { item: 'key_iron',    name: 'Iron Key',    rarity: 1, floors: [5, 8],   cost: { iron: 2, magic_wood: 2 } },
  { item: 'key_silver',  name: 'Silver Key',  rarity: 2, floors: [9, 12],  cost: { silver: 2, iron: 2 } },
  { item: 'key_gold',    name: 'Gold Key',    rarity: 3, floors: [13, 16], cost: { gold_ore: 2, mana_crystal: 2 } },
  { item: 'key_crystal', name: 'Crystal Key', rarity: 4, floors: [17, 20], cost: { mana_crystal: 4, silver: 2 } },
  { item: 'key_shadow',  name: 'Shadow Key',  rarity: 4, floors: [21, 24], cost: { large_mana_crystal: 2, gold_ore: 4, dark_elf_essence: 2 } },
  { item: 'key_gate',    name: 'Gate Key',    rarity: 5, floors: [25, 25], cost: { large_mana_crystal: 2, gold_ore: 6, dark_elf_essence: 4 } },
];

// Recipes: station is 'workbench', 'campfire' or 'hand' (anywhere).
export const RECIPES = [
  { id: 'torch',      out: { torch: 3 },      station: 'hand',      cost: { magic_wood: 2, charcoal: 1 }, name: 'Torch x3' },
  { id: 'workbench',  out: { workbench: 1 },  station: 'hand',      cost: { magic_wood: 8, stone: 5 },    name: 'Workbench' },
  { id: 'campfire',   out: { campfire: 1 },   station: 'hand',      cost: { magic_wood: 4, stone: 8 },    name: 'Campfire' },
  { id: 'shelter',    out: { shelter: 1 },    station: 'hand',      cost: { magic_wood: 12, hide: 3 },    name: 'Shelter' },
  { id: 'fence',      out: { fence: 4 },      station: 'hand',      cost: { magic_wood: 4 },              name: 'Fence x4' },
  { id: 'trap',       out: { trap: 2 },       station: 'workbench', cost: { magic_wood: 4, iron: 2 },     name: 'Trap x2' },
  { id: 'charcoal',   out: { charcoal: 3 },   station: 'campfire',  cost: { magic_wood: 3 },              name: 'Charcoal x3' },
  { id: 'cooked_meat',out: { cooked_meat: 1 },station: 'campfire',  cost: { meat: 1, charcoal: 1 },       name: 'Roast Meat' },
  { id: 'water_flask',out: { water_flask: 3 },station: 'campfire',  cost: { fruit: 1, charcoal: 1 },      name: 'Water Flask x3' },
  { id: 'potion_hp_s',   out: { potion_hp_s: 1 },   station: 'campfire', cost: { herbal: 2, water_flask: 1 }, name: 'Small HP Potion' },
  { id: 'potion_hp_l',   out: { potion_hp_l: 1 },   station: 'campfire', cost: { herbal: 4, fruit: 2, mana_crystal: 1 }, name: 'Large HP Potion' },
  { id: 'potion_stamina',out: { potion_stamina: 1 },station: 'campfire', cost: { herbal: 2, fruit: 1 },        name: 'Stamina Potion' },
  { id: 'potion_antipoison', out: { potion_antipoison: 1 }, station: 'campfire', cost: { herbal: 3, charcoal: 1, water_flask: 1 }, name: 'Anti-Poison Potion' },
  { id: 'potion_speed',  out: { potion_speed: 1 },  station: 'campfire', cost: { herbal: 2, meat: 1, mana_crystal: 1 }, name: 'Speed Potion' },
  { id: 'potion_strength', out: { potion_strength: 1 }, station: 'campfire', cost: { meat: 2, mana_crystal: 1 }, name: 'Strength Potion' },
  { id: 'potion_fire',   out: { potion_fire: 1 },   station: 'campfire', cost: { hide: 1, herbal: 2, mana_crystal: 1 }, name: 'Fire Resistance Potion' },
  { id: 'potion_warmth', out: { potion_warmth: 1 }, station: 'campfire', cost: { hide: 1, fruit: 2, charcoal: 1 }, name: 'Warmth Potion' },
  ...KEY_TIERS.map((k) => ({
    id: k.item, out: { [k.item]: 1 }, station: 'workbench', cost: k.cost,
    name: k.name, key: true, floors: k.floors, rarity: k.rarity,
  })),
];

// Enemy families. Tier in the sense the design doc uses: sedang, normal, kuat, epic, boss.
export const ENEMY_TYPES = {
  goblin: {
    name: 'Goblin', tier: 'Sedang', hp: 36, dmg: 7, speed: 74, radius: 13, xp: 22,
    color: '#7ea24a', accent: '#c24a3a', aggro: 250, drop: [{ id: 'goblin_ear', chance: 0.6 }],
  },
  spider: {
    name: 'Forest Spider', tier: 'Sedang', hp: 32, dmg: 6, speed: 88, radius: 14, xp: 20,
    color: '#4a3a52', accent: '#c84a6a', aggro: 230, drop: [{ id: 'slime_gel', chance: 0.4 }],
  },
  wolf: {
    name: 'Shadow Wolf', tier: 'Normal', hp: 50, dmg: 10, speed: 116, radius: 15, xp: 36,
    color: '#3d4557', accent: '#8fb0e0', aggro: 330, drop: [{ id: 'wolf_pelt', chance: 0.5 }, { id: 'meat', chance: 0.5 }],
  },
  bandit: {
    name: 'Bandit', tier: 'Normal', hp: 52, dmg: 10, speed: 96, radius: 15, xp: 34,
    color: '#8a6a4a', accent: '#d0b060', aggro: 300, drop: [{ id: 'iron', chance: 0.5 }, { id: 'silver', chance: 0.15 }],
  },
  orc: {
    name: 'Orc', tier: 'Kuat', hp: 92, dmg: 16, speed: 90, radius: 18, xp: 80,
    color: '#5f7a3a', accent: '#d0c8a0', aggro: 380, drop: [{ id: 'orc_tusk', chance: 0.7 }, { id: 'gold_ore', chance: 0.2 }],
  },
  troll: {
    name: 'Small Troll', tier: 'Kuat', hp: 100, dmg: 16, speed: 78, radius: 20, xp: 84,
    color: '#6b6046', accent: '#9ac06a', aggro: 360, drop: [{ id: 'orc_tusk', chance: 0.5 }, { id: 'gold_ore', chance: 0.25 }],
  },
  dark_elf: {
    name: 'Dark Elf', tier: 'Epic', hp: 130, dmg: 21, speed: 118, radius: 16, xp: 160,
    color: '#3a2a50', accent: '#c05ce0', aggro: 460, ranged: true, drop: [{ id: 'dark_elf_essence', chance: 0.6 }, { id: 'mana_crystal', chance: 0.5 }],
  },
  ogre: {
    name: 'Ogre', tier: 'Epic', hp: 155, dmg: 23, speed: 82, radius: 22, xp: 170,
    color: '#8a6a4a', accent: '#e0b060', aggro: 420, drop: [{ id: 'gold_ore', chance: 0.5 }, { id: 'large_mana_crystal', chance: 0.2 }],
  },
  ogre_king: {
    name: 'Ogre King', tier: 'Boss', hp: 500, dmg: 45, speed: 78, radius: 34, xp: 1200, fixed: true,
    color: '#a0452f', accent: '#f0c040', aggro: 900, boss: true,
    drop: [{ id: 'ogre_crown', chance: 1 }, { id: 'large_mana_crystal', chance: 1 }, { id: 'gold_ore', chance: 1 }],
  },
};

// Field spawn pools for night raids out of the Arunika Gate.
export const NIGHT_POOLS = [
  ['goblin', 'spider'],
  ['goblin', 'spider', 'wolf'],
  ['wolf', 'bandit', 'goblin'],
  ['wolf', 'bandit', 'orc'],
  ['wolf', 'bandit', 'orc', 'troll'],
];

export const DUNGEON_POOLS = [
  ['goblin', 'spider'],          // 1-4
  ['spider', 'wolf'],            // 5-8
  ['wolf', 'bandit', 'orc'],     // 9-12
  ['orc', 'troll', 'dark_elf'],  // 13-16
  ['dark_elf', 'ogre', 'troll'], // 17-20
  ['dark_elf', 'ogre'],          // 21-24
];

export const QUESTS = [
  { id: 'wood', text: 'Gather 10 Magic Wood for the guild store', target: 10, stat: 'magic_wood', reward: 800 },
  { id: 'wolves', text: 'Cull 5 Shadow Wolves in the grassland', target: 5, stat: 'wolf', reward: 2600 },
  { id: 'floors', text: 'Reach dungeon floor 8', target: 8, stat: 'maxFloor', reward: 5000 },
  { id: 'ogre', text: 'Slay the Ogre King on floor 25', target: 1, stat: 'ogre_king', reward: 20000 },
];

export const WEATHER = ['clear', 'rain', 'fog', 'leaves', 'snow'];

export const SELL_MULT_BUY = 2;
