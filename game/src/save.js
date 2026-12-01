// save.js — the whole run lives in one localStorage key; the title screen's Continue reads it.

const KEY = 'isekai-gate-save-v1';

export function saveGame(game) {
  const p = game.player;
  const data = {
    version: 1,
    seed: game.seed,
    time: game.time,
    race: p.race,
    name: p.name,
    night: game.nightsSurvived,
    gateCharge: game.gateCharge,
    player: {
      x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, stamina: p.stamina,
      hunger: p.hunger, thirst: p.thirst, warmth: p.warmth, rest: p.rest,
      xp: p.xp, level: p.level, bronze: p.bronze,
      inventory: p.inventory, gear: p.gear, equipment: p.equipment,
      hotbar: p.hotbar, tools: p.tools, effects: p.effects,
    },
    stats: game.stats,
    quests: game.quests,
    dungeon: { floor: game.dungeon.floor, maxFloor: game.dungeon.maxFloor },
    built: game.built.map((b) => ({ type: b.type, x: b.x, y: b.y, hp: b.hp })),
    harvested: game.world.harvestedList(),
    collected: game.world.collectedList(),
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return null;
    return data;
  } catch {
    return null;
  }
}

export function hasSave() {
  try { return localStorage.getItem(KEY) !== null; } catch { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* storage may be blocked */ }
}
