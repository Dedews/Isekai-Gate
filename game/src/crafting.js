// crafting.js — recipes at the Workbench and Campfire, plus placing torches, fires, shelters,
// fences and traps in the world. A station must be built and stood beside; keys need a workbench.

import { RECIPES, ITEMS, TILE } from './config.js';
import { makeWeapon, makeArmor } from './gear.js';

export const EXTRA_RECIPES = [
  { id: 'large_mana_crystal', out: { large_mana_crystal: 1 }, station: 'workbench', cost: { mana_crystal: 10 }, name: 'Large Mana Crystal' },
  { id: 'axe_0', out: { axe_0: 1 }, station: 'workbench', cost: { magic_wood: 4, stone: 3 }, name: 'Common Axe' },
  { id: 'pick_0', out: { pick_0: 1 }, station: 'workbench', cost: { magic_wood: 4, stone: 3 }, name: 'Common Pickaxe' },
  { id: 'axe_1', out: { axe_1: 1 }, station: 'workbench', cost: { iron: 4, magic_wood: 3 }, name: 'Uncommon Axe' },
  { id: 'pick_1', out: { pick_1: 1 }, station: 'workbench', cost: { iron: 4, magic_wood: 3 }, name: 'Uncommon Pickaxe' },
  { id: 'axe_2', out: { axe_2: 1 }, station: 'workbench', cost: { silver: 3, iron: 2, magic_wood: 4 }, name: 'Rare Axe' },
  { id: 'pick_2', out: { pick_2: 1 }, station: 'workbench', cost: { silver: 3, iron: 2, magic_wood: 4 }, name: 'Rare Pickaxe' },
  { id: 'snack', out: { water_flask: 2, fruit: 1 }, station: 'campfire', cost: { fruit: 3 }, name: 'Fruit Water x2' },
];

export const ALL_RECIPES = [...RECIPES, ...EXTRA_RECIPES];

export const STATION_NAME = { hand: 'Anywhere', workbench: 'Workbench', campfire: 'Campfire' };

export function stationNear(game, station, x, y) {
  if (station === 'hand') return true;
  for (const b of game.built) {
    if (b.type !== station || b.hp <= 0) continue;
    if (Math.hypot(b.x - x, b.y - y) < 110) return true;
  }
  return false;
}

export function canCraft(game, recipe) {
  const p = game.player;
  if (!p.hasItems(recipe.cost)) return { ok: false, why: 'Missing materials' };
  if (!stationNear(game, recipe.station, p.x, p.y)) return { ok: false, why: `Need a ${STATION_NAME[recipe.station]}` };
  return { ok: true };
}

export function craft(game, recipe) {
  const check = canCraft(game, recipe);
  if (!check.ok) { game.audio.play('deny'); game.toast(check.why); return false; }
  game.player.payItems(recipe.cost);
  for (const [id, n] of Object.entries(recipe.out)) {
    if (ITEMS[id] && ITEMS[id].place) game.player.addItem(id, n);
    else game.player.addItem(id, n);
  }
  game.audio.play('craft');
  game.stats.crafted++;
  const names = Object.entries(recipe.out).map(([id, n]) => `${n}x ${ITEMS[id].name}`).join(', ');
  game.toast(`Crafted ${names}`);
  return true;
}

export function craftKeyForFloor(game, floor) {
  const { KEY_FOR_FLOOR } = game.dungeonApi;
  return KEY_FOR_FLOOR(floor);
}

const PLACE_RULES = {
  torch:    { radius: 16, hp: 1, solid: false, heat: 105, light: 120, name: 'Torch' },
  campfire: { radius: 22, hp: 70, solid: false, heat: 175, light: 190, name: 'Campfire' },
  workbench:{ radius: 24, hp: 80, solid: false, heat: 0, light: 60, name: 'Workbench' },
  shelter:  { radius: 30, hp: 140, solid: false, heat: 60, light: 70, name: 'Shelter' },
  fence:    { radius: 15, hp: 120, solid: true, heat: 0, light: 0, name: 'Fence' },
  trap:     { radius: 14, hp: 1, solid: false, heat: 0, light: 0, name: 'Trap' },
};

export function placeBuilding(game, itemId) {
  const def = ITEMS[itemId];
  if (!def || !def.place) return false;
  const p = game.player;
  if (!p.countItem(itemId)) return false;
  if (game.dungeon.active) {
    // A workbench on a cleared dungeon floor is the difference between a 30-second descent and
    // a hike back to the village, so building below is allowed.
    const d = game.dungeon.floorData;
    if (!d) return false;
  }
  const dist = 58;
  let x = p.x + Math.cos(p.facing) * dist;
  let y = p.y + Math.sin(p.facing) * dist;
  const rule = PLACE_RULES[def.place];
  if (game.world.solidAt(x, y, rule.radius * 0.6, true)) {
    game.toast('No room to build there.');
    return false;
  }
  for (const b of game.built) {
    if (b.hp > 0 && Math.hypot(b.x - x, b.y - y) < (PLACE_RULES[b.type]?.radius || 15) + rule.radius * 0.7) {
      game.toast('Too close to another structure.');
      return false;
    }
  }
  p.removeItem(itemId, 1);
  game.built.push({
    type: def.place, item: itemId, x, y, hp: rule.hp, maxHp: rule.hp,
    name: rule.name, t: Math.random() * 10, heat: rule.heat, light: rule.light,
  });
  game.audio.play('craft');
  game.toast(`Placed ${rule.name}.`);
  return true;
}

export function heatNear(game, x, y) {
  let heat = 0;
  for (const b of game.built) {
    if (b.hp <= 0 || !b.heat) continue;
    if (Math.hypot(b.x - x, b.y - y) < b.heat) heat = Math.max(heat, b.heat);
  }
  return heat > 0 ? heat : 0;
}

export function lightNear(game, x, y) {
  let best = 0;
  for (const b of game.built) {
    if (b.hp <= 0 || !b.light) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < b.light) best = Math.max(best, 1 - d / b.light);
  }
  return best;
}

export function updateBuilt(game, dt) {
  for (const b of game.built) {
    b.t += dt;
    if (b.type === 'trap' && b.hp > 0) continue;
    if (b.hp <= 0) continue;
  }
  // Traps fire once on the first enemy that steps on them.
  for (const b of game.built) {
    if (b.type !== 'trap' || b.hp <= 0) continue;
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) < 26) {
        e.hurt(game, 20, {});
        b.hp = 0;
        game.audio.play('trap');
        game.toast('Trap sprung!');
        break;
      }
    }
  }
  game.built = game.built.filter((b) => b.hp > 0 || b.type === 'trap' ? b.hp > 0 : true);
}

export { makeWeapon, makeArmor };
