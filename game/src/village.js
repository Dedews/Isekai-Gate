// village.js — Desa Arunika's people and its three services: the Market (barter and trade),
// the Blacksmith (weapons, armour, upgrades) and the Guild (a board of missions and lore).

import { ITEMS, RARITIES, QUESTS, TILE, WEAPON_TYPES, ARMOR_TABLE, SELL_MULT_BUY } from './config.js';
import { makeWeapon, makeArmor, gearPrice, gearValueLine } from './gear.js';

export function money(bronze) {
  const g = Math.floor(bronze / 10000);
  const s = Math.floor((bronze % 10000) / 100);
  const b = bronze % 100;
  return `${g}G ${s}S ${b}B`;
}

export function shortMoney(bronze) {
  if (bronze >= 10000) return `${(bronze / 10000).toFixed(bronze % 10000 === 0 ? 0 : 1)}G`;
  if (bronze >= 100) return `${(bronze / 100).toFixed(bronze % 100 === 0 ? 0 : 1)}S`;
  return `${bronze}B`;
}

export const NPC_DEFS = [
  { name: 'Ibu Sari', race: 'Human', role: 'Merchant', color: '#e0b088', accent: '#b0723c', b: 'market' },
  { name: 'Aelrin', race: 'Elf', role: 'Herbalist', color: '#d8c9a6', accent: '#5faf7a', b: 'market' },
  { name: 'Brakk', race: 'Dwarf', role: 'Blacksmith', color: '#c99a72', accent: '#8a6a52', b: 'blacksmith' },
  { name: 'Gorran', race: 'Beast', role: 'Hunter', color: '#b98a5c', accent: '#a04a38', b: 'guild' },
  { name: 'Lurah Damar', race: 'Human', role: 'Village Head', color: '#d8a078', accent: '#5a6a8a', b: 'townhall' },
  { name: 'Nira', race: 'Elf', role: 'Gate Keeper', color: '#d8c9a6', accent: '#8a5cd0', b: 'gate' },
];

export function createNpcs(world) {
  const npcs = [];
  for (const def of NPC_DEFS) {
    const b = world.buildings.find((x) => x.kind === def.b);
    let x, y;
    if (b) { x = b.door.x + (Math.random() - 0.5) * 40; y = b.door.y + 26; }
    else { x = 80 * TILE + 16; y = 62 * TILE; }
    npcs.push({
      ...def, x, y, homeX: x, homeY: y, dir: Math.random() * 6.28, timer: 1 + Math.random() * 2,
      anim: Math.random() * 5,
    });
  }
  return npcs;
}

export function updateNpcs(game, dt) {
  for (const n of game.npcs) {
    n.anim += dt;
    n.timer -= dt;
    if (n.timer <= 0) {
      n.timer = 1.6 + Math.random() * 3.2;
      n.dir = Math.random() * Math.PI * 2;
      if (Math.random() < 0.35) n.dir = Math.atan2(game.player.y - n.y, game.player.x - n.x);
    }
    if (game.isNight()) {
      // Villagers hurry home at nightfall.
      const d = Math.hypot(n.homeX - n.x, n.homeY - n.y);
      if (d > 12) {
        n.x += (n.homeX - n.x) / d * 46 * dt;
        n.y += (n.homeY - n.y) / d * 46 * dt;
      }
      continue;
    }
    const nx = n.x + Math.cos(n.dir) * 14 * dt;
    const ny = n.y + Math.sin(n.dir) * 14 * dt;
    if (Math.hypot(nx - n.homeX, ny - n.homeY) < 70 && !game.world.solidAt(nx, ny, 8, true)) {
      n.x = nx; n.y = ny;
    }
  }
}

// ---------- Market ----------

export function marketStock() {
  const materials = ['magic_wood', 'stone', 'iron', 'silver', 'gold_ore', 'mana_crystal', 'large_mana_crystal', 'fruit', 'herbal', 'meat', 'hide', 'water_flask', 'charcoal'];
  const buy = materials.map((id) => ({ id, price: Math.max(2, ITEMS[id].sell * SELL_MULT_BUY) }));
  const potions = ['potion_hp_s', 'potion_hp_l', 'potion_stamina', 'potion_warmth'];
  for (const id of potions) buy.push({ id, price: ITEMS[id].sell * SELL_MULT_BUY });
  const tools = ['axe_0', 'pick_0'];
  for (const id of tools) buy.push({ id, price: ITEMS[id].sell * SELL_MULT_BUY });
  buy.push({ id: 'torch', price: 20 }, { id: 'campfire', price: 70 }, { id: 'shelter', price: 130 }, { id: 'fence', price: 18 }, { id: 'trap', price: 80 });
  return buy;
}

export function sellPrice(id) {
  if (id === 'ogre_crown') return 0;
  return ITEMS[id]?.sell || 0;
}

export function sellItem(game, id, count = 1) {
  const p = game.player;
  const n = Math.min(count, p.countItem(id));
  if (n <= 0) return;
  const unit = sellPrice(id);
  if (unit <= 0) { game.toast('Nobody will buy that.'); return; }
  p.removeItem(id, n);
  const total = unit * n;
  p.addBronze(total);
  game.stats.moneyEarned += total;
  game.audio.play('coin');
  game.toast(`Sold ${n}x ${ITEMS[id].name} for ${money(total)}`);
}

export function buyItem(game, entry) {
  const p = game.player;
  if (p.bronze < entry.price) { game.audio.play('deny'); game.toast('Not enough Upe money.'); return; }
  p.addBronze(-entry.price);
  p.addItem(entry.id, 1);
  game.audio.play('coin');
  game.toast(`Bought ${ITEMS[entry.id].name} for ${money(entry.price)}`);
}

// ---------- Blacksmith ----------

const SMITH_WEAPONS = ['sword', 'bow', 'staff', 'spear', 'axe', 'dagger'];

export function blacksmithStock(game) {
  const level = game.player.level;
  const maxRarity = level >= 12 ? 4 : level >= 8 ? 3 : level >= 5 ? 2 : 1;
  const stock = [];
  for (let r = 0; r <= maxRarity; r++) {
    for (const wtype of SMITH_WEAPONS) {
      if (r > 0 && (wtype === 'dagger' || wtype === 'spear') && r % 2 === 1) continue;
      stock.push(makeWeapon(wtype, r));
    }
    for (const slot of ['body', 'helmet', 'shield']) {
      stock.push(makeArmor(slot, r));
    }
    if (r >= 2) stock.push(makeArmor('ring', r), makeArmor('amulet', r));
  }
  // Only the strongest few of each slot are shown, so the list stays readable.
  const bySlot = {};
  for (const g of stock) {
    const key = g.slot + (g.wtype || '');
    if (!bySlot[key] || bySlot[key].rarity < g.rarity) bySlot[key] = g;
  }
  return Object.values(bySlot).sort((a, b) => a.rarity - b.rarity);
}

export function buyGear(game, gear) {
  const p = game.player;
  const price = gearPrice(gear);
  if (p.bronze < price) { game.audio.play('deny'); game.toast(`Need ${money(price)}.`); return; }
  p.addBronze(-price);
  p.addGear(gear, true);
  game.audio.play('coin');
  game.toast(`Bought ${gear.name}.`);
}

export function forgeGear(game, gear) {
  const p = game.player;
  if (gear.rarity >= 4) { game.toast('Already at the highest smithable rarity.'); return; }
  const price = Math.round(gearPrice({ ...gear, rarity: gear.rarity + 1 }) * 1.3);
  if (p.bronze < price) { game.audio.play('deny'); game.toast(`Forging needs ${money(price)}.`); return; }
  p.addBronze(-price);
  gear.rarity += 1;
  const rarity = RARITIES[gear.rarity];
  if (gear.kind === 'weapon') {
    const base = WEAPON_TYPES[gear.wtype].dmg;
    const mult = [1, 1.5, 2.2, 3.2, 4.5, 6.5][gear.rarity];
    gear.dmg = Math.round(base * mult * 10) / 10;
    gear.crit = [0, 0.05, 0.10, 0.15, 0.20, 0.30][gear.rarity];
    gear.healOnKill = [0, 0, 1, 2, 3, 5][gear.rarity];
    gear.speed = [0, 0, 0, 0.10, 0.15, 0.20][gear.rarity];
    if (gear.rarity >= 4) gear.skill = 'Storm Spin';
    gear.name = `${rarity} ${WEAPON_TYPES[gear.wtype].name}`;
  } else {
    const table = ARMOR_TABLE[gear.slot];
    gear.def = table.def[gear.rarity];
    gear.hp = table.hp[gear.rarity];
    if (gear.slot === 'shield') gear.block = table.block[gear.rarity];
    if (gear.slot === 'ring') { gear.crit = 0.02 * (gear.rarity + 1); gear.speed = 0.02 * (gear.rarity + 1); }
    gear.name = `${rarity} ${table.name}`;
  }
  game.audio.play('craft');
  game.player.maxHp = game.player.maxHpTotal();
  game.toast(`Forged ${gear.name}.`);
}

// ---------- Guild ----------

export function questProgress(game, quest) {
  if (quest.stat === 'magic_wood') return game.player.countItem('magic_wood') + (game.stats.soldWood || 0);
  if (quest.stat === 'floors') return game.dungeon.maxFloor;
  if (quest.stat === 'ogre_king') return game.stats.killsByType.ogre_king || 0;
  return game.stats.killsByType[quest.stat] || 0;
}

export function claimQuest(game, quest) {
  const q = game.quests.find((x) => x.id === quest.id);
  if (!q || q.claimed) return;
  if (questProgress(game, quest) < quest.target) { game.audio.play('deny'); return; }
  q.claimed = true;
  game.player.addBronze(quest.reward);
  game.stats.moneyEarned += quest.reward;
  game.audio.play('coin');
  game.toast(`Guild purse: ${money(quest.reward)}.`);
}

export function openQuestQuests(game) {
  game.quests = QUESTS.map((q) => ({ id: q.id, claimed: false }));
}

export { QUESTS, gearValueLine, gearPrice };
