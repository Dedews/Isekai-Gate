// shots.js — preset scenes for the four hand-in screenshots. Each one builds a real game state
// (same code paths as play) and freezes the simulation so the frame can be captured.

import { TILE, ENEMY_TYPES } from './config.js';
import { Enemy } from './enemies.js';
import { makeWeapon, makeArmor } from './gear.js';
import { openDialog } from './ui.js';
import { GATE_POS } from './world.js';

function freeze(game) {
  game.shotMode = true;
  game.dialogs.scroll = 0;
}

export function applyShot(game, params) {
  const mode = params.get('shot');
  if (mode === 'title') {
    game.state = 'title';
    game.titleMode = 'menu';
    freeze(game);
    return;
  }

  game.startNewGame('human');
  game.audio.muted = true;
  game.settings.shake = false;
  freeze(game);

  const give = (id, n) => game.player.addItem(id, n);

  if (mode === 'village') {
    // Late morning in Desa Arunika: the plaza, the four service buildings, villagers, full HUD,
    // a campfire and fence the player built, and a wolf prowling at the edge of the grassland.
    game.time = 34;
    game.player.x = 80 * TILE + 16;
    game.player.y = 66 * TILE;
    game.player.facing = -Math.PI / 2;
    game.player.hp = 86;
    game.player.hunger = 72;
    game.player.thirst = 64;
    game.player.stamina = 78;
    game.player.warmth = 91;
    game.player.rest = 83;
    game.player.xp = 96;
    game.player.level = 4;
    game.player.bronze = 1247;
    game.player.tools = { axe: 1, pick: 1 };
    const sword = makeWeapon('sword', 2);
    game.player.addGear(sword, true);
    game.player.equip(sword);
    game.player.addGear(makeArmor('body', 1), true);
    game.player.addGear(makeArmor('helmet', 1), true);
    const shield = makeArmor('shield', 2);
    game.player.addGear(shield, true);
    game.player.equip(shield);
    ['magic_wood', 'stone', 'iron', 'mana_crystal', 'fruit', 'herbal', 'meat', 'hide', 'water_flask', 'charcoal'].forEach((id, i) => give(id, [14, 9, 4, 3, 5, 6, 3, 2, 2, 4][i]));
    give('potion_hp_s', 3);
    give('potion_stamina', 2);
    give('key_wooden', 1);
    give('torch', 2);
    game.built.push({ type: 'campfire', item: 'campfire', x: 76 * TILE + 8, y: 68 * TILE + 12, hp: 70, maxHp: 70, name: 'Campfire', t: 1, heat: 175, light: 190 });
    game.built.push({ type: 'fence', item: 'fence', x: 84 * TILE, y: 68 * TILE, hp: 120, maxHp: 120, name: 'Fence', t: 2, heat: 0, light: 0 });
    game.built.push({ type: 'fence', item: 'fence', x: 85 * TILE + 8, y: 68 * TILE, hp: 120, maxHp: 120, name: 'Fence', t: 3, heat: 0, light: 0 });
    game.built.push({ type: 'workbench', item: 'workbench', x: 83 * TILE + 6, y: 70 * TILE, hp: 80, maxHp: 80, name: 'Workbench', t: 4, heat: 0, light: 60 });
    // Villagers stand at their posts around the plaza, clear of the gate arch.
    const posts = [[73, 65], [85, 65], [71, 75], [88, 74], [79, 79], [83, 71]];
    game.npcs.forEach((n, i) => {
      const [tx, ty] = posts[i % posts.length];
      n.x = tx * TILE + 16;
      n.y = ty * TILE + 16;
      n.facing = i % 2 ? Math.PI : 0;
    });
    // A threat within sight but not on top of the camera.
    const wolf = new Enemy('wolf', game.player.x + 300, game.player.y - 130, 0);
    wolf.aggro = 10;
    game.enemies.push(wolf);
    // Frame the gate at the top, the plaza with the player, and the shops below.
    game.camera = { x: 80 * TILE - 640, y: 1778, shake: 0 };
    game.toasts = [];
    game.toast('Day 1 · Market, Blacksmith and Guild are open. Nightfall charges the gate: 0/5.', '#ffe9a8');
    return;
  }

  if (mode === 'dungeon') {
    game.dungeon.active = true;
    game.dungeon.maxFloor = 7;
    game.dungeon.bossDead = false;
    game.loadFloor(7);
    game.time = 74; // mid-afternoon above, dark below
    game.player.maxHp = 136;
    game.player.hp = 102;
    game.player.level = 7;
    game.player.xp = 180;
    game.player.bronze = 4380;
    game.player.stamina = 62;
    game.player.hunger = 58;
    game.player.thirst = 49;
    const bow = makeWeapon('bow', 3); // epic bow, glowing
    game.player.addGear(bow, true);
    game.player.equip(bow);
    const body2 = makeArmor('body', 2);
    game.player.addGear(body2, true);
    game.player.equip(body2);
    game.player.addGear(makeArmor('helmet', 2), true);
    give('potion_hp_l', 2);
    give('key_iron', 1);
    give('mana_crystal', 6);
    give('silver', 3);
    give('gold_ore', 2);
    // Put the player in the first room with a pack of floor-7 monsters around.
    const d = game.dungeon.floorData;
    const room = d.rooms[Math.min(1, d.rooms.length - 1)];
    game.player.x = (room.x + 2.5) * TILE;
    game.player.y = (room.y + room.h - 3.5) * TILE;
    game.player.facing = -Math.PI / 2;
    game.enemies = [];
    const types = ['wolf', 'spider', 'bandit'];
    types.forEach((type, i) => {
      const e = new Enemy(type, game.player.x + 70 + i * 96, game.player.y + 30 - (i % 2) * 54, 7);
      e.hp = Math.round(e.maxHp * (0.45 + i * 0.2));
      e.aggro = 40;
      game.enemies.push(e);
    });
    game.toasts = [];
    game.dialogs.open = 'loot';
    game.dialogs.data = {
      title: 'CHEST · FLOOR 7',
      items: [['mana_crystal', 3], ['silver', 2], ['potion_hp_l', 1], ['gold_ore', 1]],
    };
    game.camera = { x: Math.max(0, game.player.x - 413), y: Math.max(0, game.player.y - 232), shake: 0 };
    game.toast('Floor 7/25 · the stair wants an Iron Key.', '#d9b6ff');
    game.floaters.push({ x: game.player.x + 60, y: game.player.y - 120, text: '38!', color: '#ffd166', size: 20, life: 1.1, maxLife: 1.1, vy: -30 });
    return;
  }

  if (mode === 'boss' || mode === 'night') {
    game.dungeon.active = true;
    game.dungeon.maxFloor = 25;
    game.dungeon.bossDead = false;
    game.loadFloor(25);
    game.time = 716; // deep in the fifth night
    game.player.maxHp = 188;
    game.player.hp = 118;
    game.player.level = 11;
    game.player.xp = 320;
    game.player.bronze = 11450;
    game.player.stamina = 54;
    game.player.hunger = 44;
    game.player.thirst = 36;
    game.player.warmth = 62;
    const axe = makeWeapon('axe', 4); // legendary axe
    game.player.addGear(axe, true);
    game.player.equip(axe);
    game.player.addGear(makeArmor('body', 3), true);
    game.player.addGear(makeArmor('helmet', 3), true);
    game.player.addGear(makeArmor('ring', 3), true);
    give('potion_hp_l', 3);
    give('large_mana_crystal', 2);
    give('ogre_crown', 1);
    const d = game.dungeon.floorData;
    game.player.x = d.portal.x - 196;
    game.player.y = d.portal.y + 74;
    game.player.facing = -Math.PI / 2;
    const boss = game.dungeon.boss;
    if (boss) {
      boss.hp = Math.round(boss.maxHp * 0.62);
      boss.x = d.portal.x - 40;
      boss.y = d.portal.y + 40;
      boss.facing = Math.PI / 2;
      boss.windup = 0.5;
    }
    game.enemies = game.enemies.filter((e) => e === boss);
    for (let i = 0; i < 2; i++) {
      const e = new Enemy('dark_elf', d.portal.x - 130 + i * 270, d.portal.y - 10, 22);
      game.enemies.push(e);
    }
    game.camera = { x: Math.max(0, d.portal.x - 452), y: Math.max(0, d.portal.y - 280), shake: 0 };
    game.toasts = [];
    const bx = boss ? boss.x : game.player.x;
    const by = boss ? boss.y : game.player.y;
    game.floaters.push({ x: bx + 54, y: by - 120, text: '67!', color: '#ffd166', size: 24, life: 1.1, maxLife: 1.1, vy: -30 });
    game.rings.push({ x: boss ? boss.x : game.player.x, y: boss ? boss.y : game.player.y, r: 90, maxR: 150, color: '#ff8a4a', life: 0.4 });
    return;
  }
}
