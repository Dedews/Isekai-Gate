// main.js — the game object: the loop, the day/night clock, the night raids, entering the ruins,
// interaction targets, saving and every hook the other modules call.

import {
  VIEW_W, VIEW_H, TILE, CYCLE, DAY_LEN, NIGHT_LEN, DEADLINE, MAX_FLOOR,
  ITEMS, NIGHT_POOLS, QUESTS,
} from './config.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { saveGame, loadSave, clearSave } from './save.js';
import { World, NODE_DEFS, RUINS_ENTRANCE, GATE_POS as GATE_TILE } from './world.js';
import { Player } from './player.js';
import { Enemy, spawnNightRaid, spawnDungeonPopulation } from './enemies.js';
import { generateFloor, floorSolidAt, chestLoot, KEY_FOR_FLOOR, KEY_NAME_FOR_FLOOR } from './dungeon.js';
import { makeRng } from './rng.js';
import { updateCamera, drawWorld, drawWeather, drawLighting } from './render.js';
import { updateEffects, drawParticles, drawFloaters, drawLoot } from './combat.js';
import { drawHud, buildMinimap } from './hud.js';
import { drawUi, openDialog, uiClick } from './ui.js';
import { createNpcs, updateNpcs, marketStock, blacksmithStock, questProgress } from './village.js';
import { updateBuilt, placeBuilding, heatNear as heatNearBuilt } from './crafting.js';
import { applyShot } from './shots.js';

const SETTINGS_KEY = 'isekai-gate-settings-v1';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.audio = new Audio();
    this.state = 'title';
    this.titleMode = 'menu';
    this.titleTime = 0;
    this.selectedRace = 'human';
    this.seed = 20261130;
    this.time = 0;
    this.settings = { shake: true, numbers: true, minimap: true };
    this.loadSettings();
    this.uiButtons = [];
    this.dialogs = { open: null, scroll: 0, data: {} };
    this.toasts = [];
    this.camera = { x: 0, y: 0, shake: 0 };
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.projectiles = [];
    this.loot = [];
    this.enemies = [];
    this.built = [];
    this.stats = this.freshStats();
    this.quests = [];
    this.weather = this.freshWeather();
    this.weatherLabel = 'Clear';
    this.nightWaveTimer = 0;
    this.radTimer = 0;
    this.autosaveTimer = 0;
    this.interactTarget = null;
    this.lastNight = false;
    this.dungeon = { active: false, floor: 0, maxFloor: 0, floorData: null, boss: null, bossDead: false, cleared: new Set() };
    this.timeFrozenNote = false;
    this.initTitleWorld();
    this.bindCanvas();
    window.__isekai = this;
  }

  freshStats() {
    return {
      kills: 0, killsByType: {}, gathered: 0, hunted: 0, moneyEarned: 0,
      crafted: 0, swings: 0, floors: 0, sheltersBuilt: 0,
    };
  }

  freshWeather() {
    return { kind: 'clear', drops: [], leaves: [], fog: [], timer: 30 };
  }

  initTitleWorld() {
    // The title screen needs a game clock and a gate to glow; a light world is enough.
    this.world = new World(20261130);
    this.player = new Player('human', 'Wanderer');
    this.player.x = GATE_TILE.tx * TILE + 16;
    this.player.y = (GATE_TILE.ty + 2) * TILE;
    this.npcs = createNpcs(this.world);
    this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
    this.minimapCanvas = buildMinimap(this.world);
    this.marketStock = marketStock();
    this.smithStock = [];
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) Object.assign(this.settings, JSON.parse(raw));
    } catch { /* storage may be unavailable */ }
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
  }

  peekSave() { return loadSave(); }
  deleteSave() { clearSave(); this.toast('Save deleted.'); this.titleMode = 'menu'; }

  // ---------------- clock ----------------

  isNight() { return (this.time % CYCLE) >= DAY_LEN; }
  get day() { return Math.min(6, Math.floor(this.time / CYCLE) + 1); }
  get gateCharge() {
    const done = Math.floor(this.time / CYCLE);
    return Math.max(0, Math.min(5, done + (this.isNight() ? 1 : 0)));
  }
  get nightsSurvived() { return Math.max(0, Math.min(5, Math.floor(this.time / CYCLE))); }
  dayRemaining() { return Math.max(0, DAY_LEN - (this.time % CYCLE)); }
  nightRemaining() { return Math.max(0, CYCLE - (this.time % CYCLE)); }
  deadlineRemaining() { return Math.max(0, DEADLINE - this.time); }
  nightAmount() {
    const local = this.time % CYCLE;
    if (local < DAY_LEN) return 0;
    const t = (local - DAY_LEN) / NIGHT_LEN;
    return Math.min(1, Math.min(t * 9, (1 - t) * 9)) * 0.95;
  }
  clockString() {
    const local = this.time % CYCLE;
    const hours = (6 + (local / CYCLE) * 24) % 24;
    const h = Math.floor(hours), m = Math.floor((hours % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  weatherLine() {
    if (this.weather.kind === 'rain') return 'Rain — the ground is slick';
    if (this.weather.kind === 'fog') return 'Fog — sight is short';
    if (this.weather.kind === 'leaves') return 'Falling leaves';
    return 'Clear skies';
  }

  // ---------------- run setup ----------------

  startNewGame(race) {
    this.seed = (Math.random() * 2 ** 31) | 0;
    this.world = new World(this.seed);
    this.player = new Player(race, { human: 'Arun', elf: 'Sylva', beast: 'Kara', dwarf: 'Dorn' }[race] || 'Arun');
    this.npcs = createNpcs(this.world);
    this.minimapCanvas = buildMinimap(this.world);
    this.time = 0;
    this.stats = this.freshStats();
    this.quests = QUESTS.map((q) => ({ id: q.id, claimed: false }));
    this.built = [];
    this.placeVillageWorkbench();
    this.enemies = [];
    this.particles = [];
    this.floaters = [];
    this.projectiles = [];
    this.loot = [];
    this.rings = [];
    this.toasts = [];
    this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
    this.dungeon = { active: false, floor: 0, maxFloor: 0, floorData: null, boss: null, bossDead: false, cleared: new Set() };
    this.weather = this.freshWeather();
    this.weatherLabel = 'Clear';
    this.nightWaveTimer = 6;
    this.radTimer = 30;
    this.autosaveTimer = 0;
    this.state = 'playing';
    this.dialogs.open = null;
    this.lastNight = false;
    this.marketStock = marketStock();
    this.smithStock = blacksmithStock(this);
    this.seedFieldEnemies();
    this.toast('You step out of the gate into Desa Arunika. Talk to the village, gather, and prepare.');
    this.toast('Nightfall charges the Arunika Gate. Five nights will open your way home.');
    this.toast('A Workbench stands beside the Blacksmith — keys and tools are made there.');
    this.audio.ensure();
  }

  placeVillageWorkbench() {
    // A Workbench is easy to miss in the recipe book, and without one no dungeon key can be made,
    // so the village keeps a public bench beside the Blacksmith from the first day.
    const smith = this.world.buildings.find((b) => b.kind === 'blacksmith');
    if (!smith) return;
    const x = smith.door.x - 104;
    const y = smith.door.y + 18;
    if (this.built.some((b) => b.type === 'workbench' && Math.hypot(b.x - x, b.y - y) < 120)) return;
    this.built.push({
      type: 'workbench', item: 'workbench', x, y, hp: 80, maxHp: 80,
      name: 'Workbench', t: Math.random() * 10, heat: 0, light: 60,
    });
  }

  continueGame(save) {
    try {
      this.seed = save.seed;
      this.world = new World(save.seed);
      this.world.restore(save.harvested || []);
      this.player = new Player(save.race, save.name);
      const p = save.player || {};
      Object.assign(this.player, {
        x: p.x ?? this.player.x, y: p.y ?? this.player.y,
        hp: p.hp ?? this.player.hp, stamina: p.stamina ?? 100,
        hunger: p.hunger ?? 100, thirst: p.thirst ?? 100, warmth: p.warmth ?? 100, rest: p.rest ?? 100,
        xp: p.xp || 0, level: p.level || 1, bronze: p.bronze || 0,
        inventory: p.inventory || {}, gear: p.gear || [], equipment: p.equipment || this.player.equipment,
        hotbar: p.hotbar || this.player.hotbar, tools: p.tools || { axe: 0, pick: 0 },
        effects: p.effects || { speed: 0, strength: 0, fire: 0, warmth: 0, poison: 0 },
      });
      this.player.maxHp = this.player.maxHpTotal();
      this.time = save.time || 0;
      this.stats = Object.assign(this.freshStats(), save.stats || {});
      this.quests = (save.quests && save.quests.length) ? save.quests : QUESTS.map((q) => ({ id: q.id, claimed: false }));
      this.built = (save.built || []).map((b) => ({ ...b }));
      this.placeVillageWorkbench();
      this.dungeon = {
        active: false, floor: 0, maxFloor: save.dungeon?.maxFloor || 0,
        floorData: null, boss: null, bossDead: false, cleared: new Set(),
      };
      this.npcs = createNpcs(this.world);
      this.minimapCanvas = buildMinimap(this.world);
      this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
      this.enemies = [];
      this.particles = []; this.floaters = []; this.projectiles = []; this.loot = []; this.rings = [];
      this.toasts = [];
      this.state = 'playing';
      this.dialogs.open = null;
      this.lastNight = this.isNight();
      this.marketStock = marketStock();
      this.smithStock = blacksmithStock(this);
      this.seedFieldEnemies();
      this.audio.ensure();
      this.toast(`Welcome back — day ${this.day}, gate charge ${this.gateCharge}/5.`);
    } catch (err) {
      console.error(err);
      this.toast('That save could not be read. Starting fresh.');
      this.startNewGame(this.selectedRace);
    }
  }

  doSave(manual = false) {
    if (this.state === 'title') return;
    const ok = saveGame(this);
    this.toast(ok ? (manual ? 'Game saved.' : 'Auto-saved.') : 'Save failed (storage blocked).');
    if (ok) this.audio.play('coin');
  }

  toTitle() {
    this.state = 'title';
    this.titleMode = 'menu';
    this.dialogs.open = null;
    this.audio.musicTimer = 0;
  }

  activeQuest() {
    return QUESTS.find((q) => !(this.quests.find((x) => x.id === q.id)?.claimed)) || null;
  }

  questProgressOf(quest) {
    return questProgress(this, quest);
  }

  spawnFieldDusk() {
    // A few extra field monsters at dusk, away from the village square.
    const rng = makeRng((Math.random() * 1e9) | 0);
    for (let i = 0; i < 2; i++) {
      const region = rng.pick(['forest', 'grassland', 'ruins', 'crystal', 'lake']);
      for (let tries = 0; tries < 50; tries++) {
        const tx = rng.int(6, 153), ty = rng.int(6, 153);
        if (this.world.regionOf(tx, ty) !== region) continue;
        const x = tx * TILE + 16, y = ty * TILE + 16;
        if (this.world.solidAt(x, y, 16)) continue;
        const pool = NIGHT_POOLS[rng.int(0, 2)];
        this.enemies.push(new Enemy(pool[rng.int(0, pool.length - 1)], x, y, 0));
        break;
      }
    }
  }

  seedFieldEnemies() {
    const rng = makeRng(this.seed ^ 0x9e37);
    const spots = [
      ['forest', 'goblin'], ['forest', 'spider'], ['grassland', 'wolf'], ['grassland', 'bandit'],
      ['ruins', 'bandit'], ['crystal', 'goblin'], ['lake', 'spider'], ['forest', 'wolf'],
    ];
    for (const [region, type] of spots) {
      for (let tries = 0; tries < 40; tries++) {
        const tx = rng.int(8, 151), ty = rng.int(8, 151);
        if (this.world.regionOf(tx, ty) !== region) continue;
        const x = tx * TILE + 16, y = ty * TILE + 16;
        if (this.world.solidAt(x, y, 16)) continue;
        this.enemies.push(new Enemy(type, x, y, 0));
        break;
      }
    }
  }

  // ---------------- helpers used across modules ----------------

  toast(msg, color) {
    this.toasts.push({ text: msg, life: 3.6, color });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  hasHeatNear(x, y) { return heatNearBuilt(this, x, y) > 0; }
  heatNear(x, y) { return heatNearBuilt(this, x, y); }
  nearShelter(x, y) {
    return this.built.some((b) => (b.type === 'shelter' || b.type === 'campfire') && b.hp > 0 && Math.hypot(b.x - x, b.y - y) < 90);
  }

  screenToWorld(mx, my) {
    const zoom = this.dungeon.active ? 1.55 : 1;
    return { x: this.camera.x + mx / zoom, y: this.camera.y + my / zoom };
  }

  areaSolidAt(x, y, r = 10) {
    if (this.dungeon.active) return floorSolidAt(this.dungeon.floorData, x, y, r);
    if (this.world.solidAt(x, y, r)) return true;
    for (const b of this.built) {
      if (!b.hp || b.hp <= 0) continue;
      if (b.type !== 'fence' && b.type !== 'shelter') continue;
      const rad = b.type === 'fence' ? 15 : 22;
      if (Math.hypot(b.x - x, b.y - y) < rad + r * 0.5) return true;
    }
    return false;
  }

  moveEntity(e, dx, dy, r) {
    const nx = e.x + dx;
    if (!this.areaSolidAt(nx, e.y, r)) e.x = nx;
    const ny = e.y + dy;
    if (!this.areaSolidAt(e.x, ny, r)) e.y = ny;
    if (this.dungeon.active) {
      const d = this.dungeon.floorData;
      e.x = Math.max(TILE, Math.min((d.w - 1) * TILE, e.x));
      e.y = Math.max(TILE, Math.min((d.h - 1) * TILE, e.y));
    } else {
      e.x = Math.max(TILE, Math.min(159 * TILE, e.x));
      e.y = Math.max(TILE, Math.min(159 * TILE, e.y));
    }
  }

  spawnLoot(x, y, id, count) {
    this.loot.push({
      x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 24,
      z: 12, id, count, life: 40, name: ITEMS[id]?.name || '',
    });
  }

  placeBuilding(id) {
    const placed = placeBuilding(this, id);
    if (placed) this.autosaveTimer = Math.max(this.autosaveTimer, 0);
    return placed;
  }

  harvestNode(node) {
    const p = this.player;
    const def = NODE_DEFS[node.kind];
    const toolKind = def.tool === 'hand' ? null : def.tool;
    const mult = toolKind ? p.toolMult(toolKind) : 1;
    node.hp -= Math.max(0.5, mult);
    node.hitShake = 0.2;
    this.audio.play(node.kind === 'tree' ? 'chop' : 'mine');
    this.particles.push(...[]);
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: node.x + (Math.random() - 0.5) * 18, y: node.y - 8 + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 80,
        life: 0.45, maxLife: 0.45, color: node.kind === 'tree' ? '#8a6a42' : '#a8a8b0', size: 3,
      });
    }
    if (node.hp > 0) return;
    this.world.harvested.add(`${node.tx},${node.ty}`);
    node.respawnTimer = NODE_DEFS[node.kind].respawn;
    node.hp = 0;
    const rng = Math.random;
    for (const [id, min, max, chance] of def.drops) {
      if (rng() > chance) continue;
      const n = min + Math.floor(rng() * (max - min + 1));
      this.spawnLoot(node.x, node.y, id, n);
      this.stats.gathered += n;
    }
    p.gainXp(node.kind === 'crystal' ? 6 : 3, this);
    this.audio.play('pickup');
  }

  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    this.endReason = this.isNight() ? 'The night monsters reached you before the gate could open.' : 'Your wounds were too deep to carry you home.';
    this.audio.play('die');
    clearSave();
  }

  onBossDefeated(boss) {
    this.dungeon.bossDead = true;
    this.toast('The Ogre King falls. His crown is yours — the Return Portal is unwarded.', '#ffd166');
    this.toast('Stand on the Return Portal once five nights have charged the gate.');
    this.spawnLoot(boss.x, boss.y, 'ogre_crown', 1);
    this.spawnLoot(boss.x + 24, boss.y, 'large_mana_crystal', 2);
    this.doSave();
  }

  // ---------------- dungeon ----------------

  enterDungeon() {
    const startFloor = Math.max(1, this.dungeon.maxFloor);
    this.loadFloor(startFloor);
    this.dungeon.active = true;
    this.enemies = this.enemies.filter((e) => false);
    this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
    this.audio.play('portal');
    this.toast(startFloor > 1
      ? `The ruins remember you. You descend straight to floor ${startFloor}.`
      : 'The stair swallows the daylight. Floors 1-25 are open.');
    this.doSave();
  }

  loadFloor(floor) {
    const data = generateFloor(floor, this.seed);
    data.stairKeyName = floor < MAX_FLOOR ? KEY_NAME_FOR_FLOOR(floor + 1) : 'the portal';
    data.chest.opened = this.dungeon.cleared.has(`chest${floor}`);
    this.dungeon.floorData = data;
    this.dungeon.floor = floor;
    this.dungeon.maxFloor = Math.max(this.dungeon.maxFloor, floor);
    this.player.x = data.entry.x;
    this.player.y = data.entry.y;
    this.enemies = [];
    this.loot = [];
    this.projectiles = [];
    this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
    spawnDungeonPopulation(this, floor);
    if (floor === 25 && this.dungeon.bossDead) {
      this.enemies = this.enemies.filter((e) => !e.boss);
      this.dungeon.boss = null;
    }
    this.dungeon.boss = this.enemies.find((e) => e.boss) || null;
    if (floor === 24) this.toast('A mythic lock bars the last stair. It wants the Gate Key.', '#f0c040');
    if (floor === 25) {
      this.audio.play('boss');
      this.toast('Floor 25: the Throne of the Ogre King. The Return Portal waits behind him.', '#ffd166');
    }
  }

  descend() {
    const d = this.dungeon.floorData;
    if (this.dungeon.floor >= MAX_FLOOR) return;
    const dest = this.dungeon.floor + 1;
    const keyId = KEY_FOR_FLOOR(dest);
    if (!d.stairs.opened) {
      if (this.player.countItem(keyId) <= 0) {
        this.audio.play('deny');
        this.toast(`The stair is sealed. Craft a ${ITEMS[keyId].name}.`, '#f0a0a0');
        return;
      }
      this.player.removeItem(keyId, 1);
      d.stairs.opened = true;
      this.dungeon.cleared.add(`stair${this.dungeon.floor}`);
      this.audio.play('craft');
      this.toast(`${ITEMS[keyId].name} turns in the lock.`);
      this.stats.floors = Math.max(this.stats.floors, dest - 1);
    }
    this.loadFloor(dest);
    this.toast(`Floor ${dest}/25. The air grows heavier.`);
    this.doSave();
  }

  exitDungeon() {
    this.dungeon.active = false;
    this.enemies = [];
    this.projectiles = [];
    this.loot = [];
    const ex = RUINS_ENTRANCE.tx * TILE + 16;
    const ey = (RUINS_ENTRANCE.ty + 3) * TILE;
    const spot = this.world.findOpenSpot(ex, ey, 14);
    this.player.x = spot.x;
    this.player.y = spot.y;
    this.camera = { x: this.player.x - VIEW_W / 2, y: this.player.y - VIEW_H / 2, shake: 0 };
    this.toast('You surface at the Ancient Ruins, blinking in the light.');
    this.audio.play('portal');
  }

  openChest() {
    const c = this.dungeon.floorData.chest;
    if (!c || c.opened) { this.toast('Already emptied.'); return; }
    c.opened = true;
    this.dungeon.cleared.add(`chest${this.dungeon.floor}`);
    const loot = chestLoot(this.dungeon.floor, Math.random);
    for (const [id, n] of loot) this.player.addItem(id, n);
    this.audio.play('level');
    this.dialogs.open = 'loot';
    this.dialogs.data = { items: loot, title: `CHEST · FLOOR ${this.dungeon.floor}` };
    this.stats.gathered += loot.reduce((s, [, n]) => s + n, 0);
  }

  tryPortal() {
    if (this.gateCharge < 5) {
      this.audio.play('deny');
      this.toast(`The Return Portal is dim. Gate charging: ${this.gateCharge}/5 nights.`, '#c0a0ff');
      return;
    }
    if (this.dungeon.boss && !this.dungeon.boss.dead) {
      this.audio.play('deny');
      this.toast('The Ogre King\'s ward still holds the portal. Kill him.', '#ffb0a0');
      return;
    }
    this.state = 'win';
    this.audio.play('portal');
    clearSave();
  }

  // ---------------- interaction ----------------

  computeInteractTarget() {
    const p = this.player;
    if (this.dialogs.open) return null;
    if (this.dungeon.active) {
      const d = this.dungeon.floorData;
      if (d.chest && !d.chest.opened && Math.hypot(p.x - d.chest.x, p.y - d.chest.y) < 62) {
        return { kind: 'chest', label: 'Open the chest' };
      }
      if (Math.hypot(p.x - d.stairs.x, p.y - d.stairs.y) < 60) {
        const next = this.dungeon.floor + 1;
        if (this.dungeon.floor === 25) return { kind: 'stairs-last', label: 'The stair ends here' };
        return {
          kind: 'stairs',
          label: d.stairs.opened ? `Descend to floor ${next}` : `Sealed stair · ${KEY_NAME_FOR_FLOOR(next)}`,
        };
      }
      if (Math.hypot(p.x - d.rune.x, p.y - d.rune.y) < 58) return { kind: 'rune', label: 'Return rune · leave the ruins' };
      if (d.portal && Math.hypot(p.x - d.portal.x, p.y - d.portal.y) < 80) {
        return { kind: 'portal', label: this.gateCharge >= 5 ? 'Activate the Return Portal' : `Return Portal · ${this.gateCharge}/5 nights` };
      }
      return null;
    }
    // Built stations
    for (const b of this.built) {
      if (b.hp <= 0) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) > 54) continue;
      if (b.type === 'workbench' || b.type === 'campfire') {
        return { kind: 'craft', station: b.type, label: b.type === 'campfire' ? 'Use the campfire' : 'Use the workbench' };
      }
      if (b.type === 'shelter') return { kind: 'shelter', shelter: b, label: 'Rest in the shelter' };
    }
    // Buildings
    const b = this.world.buildingAt(p.x, p.y, 74);
    if (b) {
      const labels = { market: 'Enter the Market', blacksmith: 'Enter the Blacksmith', guild: 'Enter the Guild', townhall: 'Read the town notice', house: 'Knock (nobody answers)', barn: 'Inspect the barn', watchtower: 'Climb the watchtower' };
      return { kind: `building:${b.kind}`, label: labels[b.kind] || 'Enter' };
    }
    // NPCs
    for (const n of this.npcs) {
      if (Math.hypot(p.x - n.x, p.y - n.y) < 64) return { kind: 'npc', npc: n, label: `Talk to ${n.name}` };
    }
    if (this.world.nearRuinsEntrance(p.x, p.y)) return { kind: 'ruins', label: 'Descend into the Ancient Ruins' };
    if (this.world.nearSpring(p.x, p.y)) return { kind: 'spring', label: 'Drink from the spring' };
    if (this.world.nearGate(p.x, p.y)) return { kind: 'gate', label: 'Touch the Arunika Gate' };
    return null;
  }

  interact() {
    const t = this.interactTarget;
    if (!t) return;
    const p = this.player;
    this.audio.ensure();
    if (t.kind === 'chest') this.openChest();
    else if (t.kind === 'stairs') this.descend();
    else if (t.kind === 'stairs-last') this.toast('Floors 26-100 are still sealed. A later age will open them.');
    else if (t.kind === 'rune') this.exitDungeon();
    else if (t.kind === 'portal') this.tryPortal();
    else if (t.kind === 'craft') {
      this.dialogs.tab = 0;
      this.dialogs.data.station = t.station;
      openDialog(this, 'craft');
    } else if (t.kind === 'shelter') { this.dialogs.data = { shelter: t.shelter }; openDialog(this, 'repair'); }
    else if (t.kind === 'ruins') this.enterDungeon();
    else if (t.kind === 'spring') {
      p.thirst = 100;
      p.addItem('water_flask', 1);
      this.toast('You drink deep. Thirst restored and one flask filled.');
      this.audio.play('pickup');
    } else if (t.kind === 'gate') {
      this.toast(`The Arunika Gate hums. Gate charging: ${this.gateCharge}/5 nights. It pulls at your bones.`, '#d9b6ff');
      this.audio.play('gate');
    } else if (t.kind === 'npc') {
      const n = t.npc;
      const lines = {
        Merchant: 'Wood, ore, hide — I buy it all, and sell what a traveller needs.',
        Herbalist: 'Herbs by the lake. Potions brew best at a campfire.',
        Blacksmith: 'Bring me iron and Upe. I will make you something that bites.',
        Hunter: 'The gate spits goblins every night. Take the guild coin to thin them.',
        'Village Head': 'Five nights, wanderer. The gate needs five nights of memory to send you home.',
        'Gate Keeper': 'I keep the plaza. You keep your life. Do not stand at the arch at midnight.',
      };
      this.toast(`${n.name} (${n.race} ${n.role}): ${lines[n.role] || 'Welcome to Desa Arunika.'}`, '#ffe9a8');
      const shop = { Merchant: 'market', Herbalist: 'market', Blacksmith: 'blacksmith', Hunter: 'guild' }[n.role];
      if (shop) {
        this.marketStock = marketStock();
        this.smithStock = blacksmithStock(this);
        openDialog(this, shop);
      }
    } else if (t.kind.startsWith('building:')) {
      const kind = t.kind.split(':')[1];
      if (kind === 'market') { this.marketStock = marketStock(); openDialog(this, 'market'); }
      else if (kind === 'blacksmith') { this.smithStock = blacksmithStock(this); openDialog(this, 'blacksmith'); }
      else if (kind === 'guild') openDialog(this, 'guild');
      else if (kind === 'townhall') {
        this.toast('Notice: "By order of the Head — no one walks the north road after dark. The gate is hungry."', '#ffe9a8');
      } else if (kind === 'watchtower') {
        this.toast('From the tower you can see the gate pulse purple, and shapes moving out of it.', '#ffb0a0');
      } else if (kind === 'barn') {
        this.toast('The barn is warm and smells of hay. You feel briefly safe.');
        p.warmth = Math.min(100, p.warmth + 25);
      } else {
        this.toast('The door is barred from inside. A family sleeps.');
      }
    }
  }

  // ---------------- update ----------------

  updateWeather(dt) {
    const w = this.weather;
    w.timer -= dt;
    if (w.timer <= 0) {
      const night = this.isNight();
      const roll = Math.random();
      let kind = 'clear';
      if (night && roll < 0.45) kind = 'fog';
      else if (roll < 0.22) kind = 'rain';
      else if (roll < 0.38 && this.world.regionOf(this.player.x / TILE, this.player.y / TILE) === 'forest') kind = 'leaves';
      else if (roll < 0.5) kind = 'rain';
      w.kind = kind;
      w.timer = 26 + Math.random() * 34;
      w.drops = [];
      w.leaves = [];
      w.fog = [];
      if (kind === 'rain') for (let i = 0; i < 160; i++) w.drops.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, v: 420 + Math.random() * 260 });
      if (kind === 'leaves') for (let i = 0; i < 46; i++) w.leaves.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2, color: Math.random() < 0.5 ? '#c89a4a' : '#a8c46a', vx: -20 - Math.random() * 30, vy: 26 + Math.random() * 26 });
      if (kind === 'fog') for (let i = 0; i < 9; i++) w.fog.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, r: 140 + Math.random() * 160, vx: 8 + Math.random() * 12 });
      this.weatherLabel = { clear: 'Clear', rain: 'Rain', fog: 'Night Fog', leaves: 'Falling Leaves' }[kind];
    }
    if (w.kind === 'rain') {
      for (const d of w.drops) {
        d.y += d.v * dt;
        d.x -= d.v * 0.12 * dt;
        if (d.y > VIEW_H) { d.y = -10; d.x = Math.random() * VIEW_W; }
        if (d.x < 0) d.x += VIEW_W;
      }
    } else if (w.kind === 'leaves') {
      for (const l of w.leaves) {
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.rot += l.vr * dt * 2;
        if (l.y > VIEW_H + 10) { l.y = -10; l.x = Math.random() * VIEW_W; }
        if (l.x < -10) l.x = VIEW_W + 10;
      }
    } else if (w.kind === 'fog') {
      for (const f of w.fog) {
        f.x += f.vx * dt;
        if (f.x - f.r > VIEW_W) f.x = -f.r;
      }
    }
    this.rainSnare = w.kind === 'rain';
  }

  update(dt) {
    this.titleTime += dt;
    if (this.shotMode) return;
    if (this.state === 'title') {
      this.player.animT += dt;
      this.audio.update(dt, 'day', false);
      if (this.input.hit('pause') && this.titleMode !== 'menu') this.titleMode = 'menu';
      return;
    }
    if (this.state === 'gameover' || this.state === 'win') {
      updateEffects(this, dt);
      this.audio.update(dt, this.isNight() ? 'night' : 'day', false);
      return;
    }
    if (this.state === 'paused' || this.state === 'help' || this.state === 'settings') {
      this.audio.update(dt, this.isNight() ? 'night' : 'day', false);
      return;
    }

    // toasts always tick
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);

    if (this.dialogs.open) {
      // The world waits while a panel is open, but the weather keeps moving.
      this.updateWeather(dt * 0.2);
      updateEffects(this, dt * 0.15);
      if (this.input.wheel) this.dialogs.scroll += this.input.wheel * 44;
      if (this.input.hit('pause') || this.input.hit('inventory') || this.input.hit('craft') || this.input.hit('map')) {
        this.dialogs.open = null;
        this.audio.play('open');
      }
      this.interactTarget = null;
      this.audio.musicTimer = Math.max(this.audio.musicTimer, 0.2);
      return;
    }

    // Clock: the ruins hold it still.
    if (!this.dungeon.active) this.time += dt;
    if (this.time >= DEADLINE && this.state === 'playing' && !this.dungeon.active) {
      this.time = DEADLINE;
      this.state = 'gameover';
      this.endReason = 'Dawn of day 6 broke over Desa Arunika. The Arunika Gate closed, and home is on the other side of it.';
      this.audio.play('die');
      clearSave();
      return;
    }

    const nightNow = this.isNight();
    if (nightNow && !this.lastNight) {
      this.lastNight = true;
      this.audio.play('gate');
      this.nightWaveTimer = 4;
      this.toast('Night falls. The Arunika Gate pulses purple — monsters are coming out of it.', '#d9b6ff');
      this.toast(`Gate charging: ${this.gateCharge}/5 nights.`, '#c9a0ff');
      this.spawnFieldDusk();
      this.doSave();
    } else if (!nightNow && this.lastNight) {
      this.lastNight = false;
      this.toast(`Dawn. You survived night ${Math.max(1, this.nightsSurvived)}. Gate charging: ${this.gateCharge}/5.`, '#ffe9a8');
      // Night raiders scatter at dawn.
      for (const e of this.enemies) {
        if (!e.nightRaider) continue;
        e.dead = true;
      }
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.doSave();
    }

    if (nightNow && !this.dungeon.active) {
      this.nightWaveTimer -= dt;
      if (this.nightWaveTimer <= 0) {
        const wave = spawnNightRaid(this, Math.max(1, this.gateCharge));
        this.nightWaveTimer = 26 + Math.random() * 10;
        this.toast(`${wave.length} monsters leave the gate.`, '#ffb0a0');
      }
    }

    // Field monsters respawn slowly by day.
    this.radTimer -= dt;
    if (this.radTimer <= 0 && !this.dungeon.active) {
      this.radTimer = 35;
      const fieldCount = this.enemies.filter((e) => !e.nightRaider).length;
      if (fieldCount < 9 && !nightNow) {
        const rng = makeRng((Math.random() * 1e9) | 0);
        const region = ['forest', 'grassland', 'ruins', 'crystal'][rng.int(0, 3)];
        for (let tries = 0; tries < 60; tries++) {
          const tx = rng.int(6, 153), ty = rng.int(6, 153);
          if (this.world.regionOf(tx, ty) !== region) continue;
          const x = tx * TILE + 16, y = ty * TILE + 16;
          if (this.world.solidAt(x, y, 16)) continue;
          const pool = NIGHT_POOLS[rng.int(0, 2)];
          this.enemies.push(new Enemy(pool[rng.int(0, pool.length - 1)], x, y, 0));
          break;
        }
      }
    }

    this.updateWeather(dt);

    // Aim target for harvesting
    if (!this.dungeon.active) {
      const w = this.screenToWorld(this.input.mouse.x, this.input.mouse.y);
      this.player.aimNode = this.world.nodeAt(w.x, w.y, 46);
    } else {
      this.player.aimNode = null;
    }

    this.player.update(dt, this);
    if (this.state !== 'playing') return;
    this.world.update(dt, this.player, this);
    updateNpcs(this, dt);
    updateBuilt(this, dt);

    for (const e of this.enemies) e.update(dt, this);
    this.enemies = this.enemies.filter((e) => !e.dead || e.boss);

    updateEffects(this, dt);
    if (this.camera.shake > 0 && !this.settings.shake) this.camera.shake = 0;
    updateCamera(this, dt);
    this.interactTarget = this.computeInteractTarget();

    // Input: menus and interaction
    if (this.input.hit('pause')) { this.state = 'paused'; this.audio.play('open'); }
    else if (this.input.hit('help')) { this.returnState = 'playing'; this.state = 'help'; }
    else if (this.input.hit('inventory')) openDialog(this, 'inventory');
    else if (this.input.hit('map')) openDialog(this, 'map');
    else if (this.input.hit('craft')) {
      this.dialogs.data.station = 'all';
      this.dialogs.tab = 0;
      openDialog(this, 'craft');
    } else if (this.input.hit('interact')) this.interact();
    if (this.input.hit('mute')) {
      this.audio.setMuted(!this.audio.muted);
      this.toast(this.audio.muted ? 'Sound muted.' : 'Sound on.');
    }
    for (let i = 0; i < 6; i++) {
      if (this.input.hit(`slot${i + 1}`)) this.player.useHotbar(i, this);
    }

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 30) {
      this.autosaveTimer = 0;
      this.doSave();
    }
    this.audio.update(dt, this.isNight() ? 'night' : 'day', this.dungeon.active);
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (this.state === 'title') {
      drawUi(ctx, this);
      return;
    }
    // The ruins are drawn closer, so rooms and monsters read at a glance.
    const zoom = this.dungeon.active ? 1.55 : 1;
    ctx.save();
    if (zoom !== 1) ctx.scale(zoom, zoom);
    const cam = drawWorld(ctx, this);
    drawLoot(ctx, cam, this, this.time);
    for (const pr of this.projectiles) pr.draw(ctx, cam);
    drawParticles(ctx, cam, this);
    if (this.settings.numbers) drawFloaters(ctx, cam, this);
    ctx.restore();
    if (this.dungeon.active) {
      const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 400, VIEW_W / 2, VIEW_H / 2, 860);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(5,3,10,0.5)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else {
      drawWeather(ctx, this, cam);
      drawLighting(ctx, this, cam);
    }
    drawHud(ctx, this);
    drawUi(ctx, this);
  }

  bindCanvas() {
    const handler = () => {
      this.audio.ensure();
      if (this.input.mouse.rightPressed && !this.dialogs.open && this.state === 'playing') {
        // right click blocks; no UI
      }
      if (!this.input.mouse.pressed) return;
      const mx = this.input.mouse.x, my = this.input.mouse.y;
      if (this.state === 'title' || this.state === 'paused' || this.state === 'help' || this.state === 'settings' || this.state === 'win' || this.state === 'gameover') {
        uiClick(this, mx, my);
        return;
      }
      if (this.dialogs.open) {
        if (!uiClick(this, mx, my)) {
          // A click on empty space closes the panel.
          this.dialogs.open = null;
        }
      }
    };
    this.canvas.addEventListener('mousedown', handler);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.dialogs.open) this.dialogs.open = null;
    });
  }
}

// ---------------- boot ----------------

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const game = new Game(canvas);

const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  applyShot(game, params);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.uiButtons = [];
  try {
    game.update(dt);
    game.draw();
  } catch (err) {
    console.error(err);
    if (!game._errShown) {
      game._errShown = true;
      document.title = 'ERROR: ' + err.message;
    }
  }
  game.input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
