// gear.js — builds weapon and armour items from the rarity tables, and prices them.
// A gear object is a plain record so it save/loads as JSON without conversion.

import { RARITY, RARITIES, WEAPON_TYPES, ARMOR_TABLE, ARMOR_TABLE as AT } from './config.js';

let uid = 1;
export function nextGearId() { return `g${uid++}`; }

export function makeWeapon(wtype, rarityIndex) {
  const base = WEAPON_TYPES[wtype];
  const rarity = RARITIES[Math.min(rarityIndex, RARITIES.length - 1)];
  const r = RARITY[rarity];
  return {
    id: nextGearId(), kind: 'weapon', slot: 'weapon', wtype, rarity: rarityIndex,
    name: `${r.name} ${base.name}`,
    dmg: Math.round(base.dmg * r.dmg * 10) / 10,
    crit: r.crit, speed: r.speed, healOnKill: r.heal,
    twoHanded: base.twoHanded, ranged: base.ranged,
    skill: rarityIndex >= 4 ? 'Storm Spin' : null,
  };
}

export function makeArmor(slot, rarityIndex) {
  const rarity = RARITIES[Math.min(rarityIndex, RARITIES.length - 1)];
  const table = AT[slot];
  const r = RARITY[rarity];
  const gear = {
    id: nextGearId(), kind: 'armor', slot, rarity: rarityIndex,
    name: `${r.name} ${table.name}`,
    def: table.def[rarityIndex], hp: table.hp[rarityIndex],
    crit: 0, speed: 0,
  };
  if (slot === 'shield') gear.block = table.block[rarityIndex];
  if (slot === 'ring') { gear.crit = 0.02 * (rarityIndex + 1); gear.speed = 0.02 * (rarityIndex + 1); }
  if (slot === 'amulet') { gear.regen = 0.4 * (rarityIndex + 1); gear.resist = 0.06 * (rarityIndex + 1); }
  return gear;
}

export function gearPrice(gear) {
  if (gear.kind === 'weapon') {
    const mult = [1, 3, 9, 26, 90, 260][gear.rarity] || 1;
    return Math.round(WEAPON_TYPES[gear.wtype].dmg * 26 * mult);
  }
  const mult = [1, 3, 9, 26, 90, 260][gear.rarity] || 1;
  return Math.round((AT[gear.slot].def[gear.rarity] + 4) * 34 * mult);
}

export function gearValueLine(gear) {
  const parts = [];
  if (gear.dmg) parts.push(`DMG ${gear.dmg}`);
  if (gear.def) parts.push(`DEF ${gear.def}`);
  if (gear.hp) parts.push(`+${gear.hp} HP`);
  if (gear.crit) parts.push(`+${Math.round(gear.crit * 100)}% crit`);
  if (gear.speed) parts.push(`+${Math.round(gear.speed * 100)}% move`);
  if (gear.block) parts.push(`block -${Math.round(gear.block * 100)}%`);
  if (gear.regen) parts.push(`+${gear.regen.toFixed(1)} HP/s`);
  if (gear.healOnKill) parts.push(`+${gear.healOnKill} HP/kill`);
  if (gear.twoHanded) parts.push('two-handed');
  if (gear.skill) parts.push(`skill: ${gear.skill}`);
  return parts.join('  ');
}

export function rarityColor(index) {
  return RARITY[RARITIES[index]].color;
}

export function mugName(raceKey) {
  return { human: 'Arunika Wanderer', elf: 'Sylvan Ranger', beast: 'Clawbound', dwarf: 'Deepstone' }[raceKey] || 'Wanderer';
}

export { ARMOR_TABLE };
