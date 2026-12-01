// dungeon.js — the Ancient Ruins dungeon below the north-east plateau. Each floor is a small
// 2-4 room layout with a chest, monsters and a key-locked stair; floor 25 holds the Ogre King
// and the Return Portal. Floors 26-100 exist in the design but are locked in this build.

import { TILE, MAX_FLOOR } from './config.js';
import { makeRng } from './rng.js';

export const DUNGEON_W = 40;
export const DUNGEON_H = 24;

export const KEY_FOR_FLOOR = (floor) => {
  if (floor <= 4) return 'key_wooden';
  if (floor <= 8) return 'key_iron';
  if (floor <= 12) return 'key_silver';
  if (floor <= 16) return 'key_gold';
  if (floor <= 20) return 'key_crystal';
  if (floor <= 24) return 'key_shadow';
  return 'key_gate';
};

export const KEY_NAME_FOR_FLOOR = (floor) => ({
  key_wooden: 'Wooden Key', key_iron: 'Iron Key', key_silver: 'Silver Key',
  key_gold: 'Gold Key', key_crystal: 'Crystal Key', key_shadow: 'Shadow Key', key_gate: 'Gate Key',
}[KEY_FOR_FLOOR(floor)]);

export function generateFloor(floor, seed) {
  const rng = makeRng(seed * 977 + floor * 131);
  const w = DUNGEON_W, h = DUNGEON_H;
  const tiles = new Uint8Array(w * h); // 0 rock, 1 floor, 2 wall pillar, 3 rubble
  const at = (x, y) => y * w + x;
  const set = (x, y, v) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) tiles[at(x, y)] = v; };
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : tiles[at(x, y)];

  const roomCount = floor === 25 ? 1 : 2 + Math.floor(rng() * 3); // 2-4
  const rooms = [];
  const fits = (r) => rooms.every((o) =>
    r.x > o.x + o.w + 2 || r.x + r.w + 2 < o.x || r.y > o.y + o.h + 2 || r.y + r.h + 2 < o.y);

  // Floor 25 is one big throne hall holding the Ogre King and the Return Portal.
  if (floor === 25) rooms.push({ x: 2, y: 2, w: 36, h: 20 });

  // Every other floor is a 2x2 grid of chambers with 2-4 of them dug out, so a floor always has
  // at least two rooms and they never overlap.
  if (floor !== 25) {
    const cellW = Math.floor((w - 2) / 2), cellH = Math.floor((h - 2) / 2);
    const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
    rng.shuffle(cells);
    for (let i = 0; i < roomCount; i++) {
      const [cx, cy] = cells[i];
      const rw = Math.round(Math.min(cellW - 5, 8 + rng() * 6));
      const rh = Math.round(Math.min(cellH - 4, 6 + rng() * 4));
      const rx = 2 + cx * cellW + Math.round(rng() * Math.max(0, cellW - rw - 5));
      const ry = 2 + cy * cellH + Math.round(rng() * Math.max(0, cellH - rh - 4));
      const room = { x: rx, y: ry, w: rw, h: rh };
      if (fits(room)) rooms.push(room);
      else {
        // Nudge it into the cell's top-left corner and try once more.
        const alt = { x: 2 + cx * cellW, y: 2 + cy * cellH, w: Math.max(6, rw - 2), h: Math.max(5, rh - 1) };
        if (fits(alt)) rooms.push(alt);
      }
    }
    if (rooms.length === 0) rooms.push({ x: 6, y: 6, w: 10, h: 8 });
  }

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) set(x, y, 1);
    }
  }

  // Connect rooms in the order they were made, so every floor is a short walk.
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1], b = rooms[i];
    const ax = Math.floor(a.x + a.w / 2), ay = Math.floor(a.y + a.h / 2);
    const bx = Math.floor(b.x + b.w / 2), by = Math.floor(b.y + b.h / 2);
    const route = rng() < 0.5 ? 'h' : 'v';
    if (route === 'h') {
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) { set(x, ay, 1); set(x, ay + 1, 1); }
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) { set(bx, y, 1); set(bx + 1, y, 1); }
    } else {
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) { set(ax, y, 1); set(ax + 1, y, 1); }
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) { set(x, by, 1); set(x, by + 1, 1); }
    }
  }

  // Walls: any rock tile touching a floor becomes a drawn wall; deeper rubble pillars for texture.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (get(x, y) !== 0) continue;
      let touch = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (get(x + dx, y + dy) === 1) touch = true;
      if (touch) set(x, y, 2);
    }
  }

  // A few pillars inside big rooms, never sealing a doorway (the throne hall stays open).
  for (const r of rooms) {
    if (floor !== 25 && r.w >= 9 && r.h >= 8) {
      const px = r.x + Math.floor(r.w / 2), py = r.y + Math.floor(r.h / 2);
      if (get(px, py) === 1) set(px, py, 3);
    }
  }

  const entryRoom = rooms[0];
  const stairRoom = rooms[rooms.length - 1];
  const chestRoom = rooms.length >= 3 ? rooms[1] : rooms[rooms.length - 1];
  const entry = { x: (entryRoom.x + 1.5) * TILE, y: (entryRoom.y + 1.5) * TILE };
  const stairs = floor === 25 ? {
    x: -9999, y: -9999, locked: false, opened: true, key: 'key_gate', name: 'last room',
  } : {
    x: (stairRoom.x + stairRoom.w - 1.5) * TILE,
    y: (stairRoom.y + stairRoom.h - 1.5) * TILE,
    locked: floor < MAX_FLOOR,
    opened: false,
    key: KEY_FOR_FLOOR(floor + 1),
  };
  // Put the chest on a real floor tile, never inside a pillar or a wall.
  const findFloor = (room) => {
    const cx = room.x + Math.floor(room.w / 2), cy = room.y + Math.floor(room.h / 2);
    for (let r = 0; r < 9; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (get(cx + dx, cy + dy) === 1) return { x: cx + dx, y: cy + dy };
        }
      }
    }
    return { x: cx, y: cy };
  };
  const chestTile = floor === 25 ? { x: entryRoom.x + 2, y: entryRoom.y + entryRoom.h - 3 } : findFloor(chestRoom);
  const chest = {
    x: chestTile.x * TILE + 16,
    y: chestTile.y * TILE + 16,
    opened: false,
  };
  const rune = floor === 25
    ? { x: (entryRoom.x + 2) * TILE, y: (entryRoom.y + 2) * TILE }
    : { x: (entryRoom.x + entryRoom.w - 1.5) * TILE, y: (entryRoom.y + entryRoom.h - 1.5) * TILE };
  const portal = floor === 25 ? {
    x: (entryRoom.x + Math.floor(entryRoom.w * 0.56)) * TILE,
    y: (entryRoom.y + entryRoom.h / 2) * TILE,
  } : null;

  return {
    floor, w, h, tiles, rooms, entry, stairs, chest, rune, portal,
    name: floor === 25 ? 'Throne of the Ogre King' : `Ruins Depth ${floor}`,
    at, get,
    isWall: (x, y) => get(x, y) !== 1,
  };
}

export function floorSolidAt(floorData, px, py, r = 10) {
  const minTx = Math.floor((px - r) / TILE), maxTx = Math.floor((px + r) / TILE);
  const minTy = Math.floor((py - r) / TILE), maxTy = Math.floor((py + r) / TILE);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (floorData.isWall(tx, ty)) return true;
    }
  }
  return false;
}

export function chestLoot(floor, rng) {
  const roll = rng();
  const loot = [];
  const band = Math.min(5, Math.floor((floor - 1) / 5));
  const shards = 1 + Math.floor(rng() * 3) + Math.floor(floor / 6);
  loot.push(['mana_crystal', shards]);
  if (floor >= 17 && rng() < 0.5) loot.push(['large_mana_crystal', 1]);
  if (floor >= 5 && rng() < 0.6) loot.push([floor >= 13 ? 'gold_ore' : 'silver', 1 + Math.floor(rng() * 2)]);
  if (floor >= 9 && rng() < 0.55) loot.push(['gold_ore', 1]);
  if (rng() < 0.5) loot.push(['potion_hp_s', 1]);
  if (floor >= 9 && rng() < 0.35) loot.push(['potion_hp_l', 1]);
  if (floor >= 13 && rng() < 0.3) loot.push(['potion_strength', 1]);
  if (band >= 2 && rng() < 0.35) loot.push(['dark_elf_essence', 1]);
  if (roll < 0.3 && floor >= 5) loot.push(['gold_ore', 1]);
  return loot;
}
