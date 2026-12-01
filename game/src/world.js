// world.js — the handcrafted 160x160 overworld: Desa Arunika in the centre, Magic Forest west,
// Grassland east, Mana Crystal Field north, Lake and Spring south, Ancient Ruins north-east.
// It owns terrain, resource nodes, buildings, wildlife and all collision queries.

import { TILE, WORLD_W, WORLD_H, TERRAIN } from './config.js';
import { makeRng, valueNoise, hash2 } from './rng.js';

export const T = {
  GRASS: 0, FOREST: 1, PATH: 2, STONE: 3, WATER: 4, SAND: 5, RUINS: 6, VILLAGE: 7, FARM: 8,
};

export const TILE_INFO = {
  [T.GRASS]:  { name: 'grass', walk: true },
  [T.FOREST]: { name: 'forest', walk: true },
  [T.PATH]:   { name: 'path', walk: true },
  [T.STONE]:  { name: 'stone', walk: true },
  [T.WATER]:  { name: 'water', walk: false },
  [T.SAND]:   { name: 'sand', walk: true },
  [T.RUINS]:  { name: 'ruins', walk: true },
  [T.VILLAGE]:{ name: 'village', walk: true },
  [T.FARM]:   { name: 'farm', walk: true },
};

export const NODE_DEFS = {
  tree:    { name: 'Magic Tree', hp: 4, tool: 'axe', solid: true, r: 13, respawn: 95, drops: [['magic_wood', 1, 2, 1]] },
  stone:   { name: 'Stone Node', hp: 3, tool: 'pick', solid: true, r: 12, respawn: 80, drops: [['stone', 1, 2, 1]] },
  iron:    { name: 'Iron Vein', hp: 4, tool: 'pick', solid: true, r: 12, respawn: 120, drops: [['iron', 1, 2, 0.9]] },
  silver:  { name: 'Silver Vein', hp: 5, tool: 'pick', solid: true, r: 12, respawn: 150, drops: [['silver', 1, 1, 1]] },
  gold:    { name: 'Gold Vein', hp: 5, tool: 'pick', solid: true, r: 12, respawn: 190, drops: [['gold_ore', 1, 1, 0.85]] },
  crystal: { name: 'Mana Crystal', hp: 4, tool: 'pick', solid: true, r: 14, respawn: 100, drops: [['mana_crystal', 2, 3, 1], ['large_mana_crystal', 1, 1, 0.12]] },
  fruit:   { name: 'Fruit Bush', hp: 1, tool: 'hand', solid: false, r: 10, respawn: 70, drops: [['fruit', 1, 2, 1]] },
  herbal:  { name: 'Herbal', hp: 1, tool: 'hand', solid: false, r: 9, respawn: 55, drops: [['herbal', 1, 2, 1]] },
};

export const BUILDINGS = [
  { kind: 'townhall',  name: 'Town Hall',  tx: 66, ty: 61, tw: 7, th: 4, roof: '#8a4a3a' },
  { kind: 'market',    name: 'Market',     tx: 66, ty: 72, tw: 7, th: 4, roof: '#b0723c' },
  { kind: 'blacksmith',name: 'Blacksmith', tx: 89, ty: 72, tw: 6, th: 4, roof: '#6a5a52' },
  { kind: 'guild',     name: 'Guild',      tx: 89, ty: 83, tw: 6, th: 4, roof: '#5a6a8a' },
  { kind: 'house',     name: 'House',      tx: 66, ty: 83, tw: 4, th: 3, roof: '#9a5a42' },
  { kind: 'house',     name: 'House',      tx: 72, ty: 89, tw: 4, th: 3, roof: '#a06448' },
  { kind: 'barn',      name: 'Barn',       tx: 62, ty: 90, tw: 5, th: 3, roof: '#7a4a32' },
  { kind: 'watchtower',name: 'Watchtower', tx: 95, ty: 62, tw: 3, th: 3, roof: '#6a4a3a' },
  { kind: 'house',     name: 'House',      tx: 94, ty: 89, tw: 4, th: 3, roof: '#95604a' },
];

export const GATE_POS = { tx: 80, ty: 61 };
export const RUINS_ENTRANCE = { tx: 128, ty: 30 };
export const SPRING = { tx: 80, ty: 122 };
export const SPAWN = { tx: 80, ty: 65 };

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.tiles = new Uint8Array(WORLD_W * WORLD_H);
    this.nodes = [];
    this.buildings = [];
    this.wildlife = [];
    this.harvested = new Set();
    this.collected = new Set();
    this.generate();
  }

  idx(tx, ty) { return ty * WORLD_W + tx; }

  tile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return T.WATER;
    return this.tiles[ty * WORLD_W + tx];
  }

  setTile(tx, ty, v) {
    if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return;
    this.tiles[ty * WORLD_W + tx] = v;
  }

  generate() {
    const rng = this.rng;
    // --- base terrain: grass with gentle noise patches ---
    for (let ty = 0; ty < WORLD_H; ty++) {
      for (let tx = 0; tx < WORLD_W; tx++) {
        const n = valueNoise(tx / 14, ty / 14, this.seed);
        this.setTile(tx, ty, n > 0.62 ? T.FOREST : T.GRASS);
      }
    }

    // --- region dressing ---
    for (let ty = 0; ty < WORLD_H; ty++) {
      for (let tx = 0; tx < WORLD_W; tx++) {
        const n = valueNoise(tx / 9 + 40, ty / 9 + 40, this.seed + 7);
        // Magic Forest (west)
        if (tx < 54) {
          if (n > 0.34) this.setTile(tx, ty, T.FOREST);
        }
        // Grassland (east)
        if (tx > 102 && ty > 52 && ty < 112) {
          if (n > 0.72) this.setTile(tx, ty, T.FOREST);
          else this.setTile(tx, ty, T.GRASS);
        }
        // Mana Crystal Field (north): pale stone with crystal ground
        if (ty < 46 && tx > 34 && tx < 126) {
          if (n > 0.55) this.setTile(tx, ty, T.STONE);
        }
        // Ancient Ruins plateau (north-east)
        if (tx > 110 && ty < 52) {
          const edge = valueNoise(tx / 6, ty / 6, this.seed + 21);
          if (edge > 0.3) this.setTile(tx, ty, T.RUINS);
          else this.setTile(tx, ty, T.STONE);
        }
        // Lake / Spring (south)
        const dx = (tx - 80) / 46, dy = (ty - 141) / 17;
        const lakeEdge = dx * dx + dy * dy + (valueNoise(tx / 6, ty / 6, this.seed + 3) - 0.5) * 0.28;
        if (lakeEdge < 1) this.setTile(tx, ty, T.WATER);
        else if (lakeEdge < 1.22) this.setTile(tx, ty, T.SAND);
        // Small pond near the spring head
        const sx = (tx - 80) / 8, sy = (ty - 126) / 4;
        if (sx * sx + sy * sy < 1) this.setTile(tx, ty, T.WATER);
      }
    }

    // --- village ground and roads ---
    // The village itself stays green; only the roads, the plaza and a dirt apron around each
    // building are trodden earth, so the settlement reads as a place inside a meadow.
    for (let ty = 59; ty <= 97; ty++) {
      for (let tx = 59; tx <= 101; tx++) {
        this.setTile(tx, ty, T.GRASS);
      }
    }
    for (const b of BUILDINGS) {
      for (let ty = b.ty - 1; ty <= b.ty + b.th + 1; ty++) {
        for (let tx = b.tx - 1; tx <= b.tx + b.tw; tx++) this.setTile(tx, ty, T.VILLAGE);
      }
    }
    // Two worked fields on the village edge, with furrows.
    for (let ty = 89; ty <= 95; ty++) {
      for (let tx = 58; tx <= 64; tx++) this.setTile(tx, ty, T.FARM);
    }
    for (let ty = 61; ty <= 65; ty++) {
      for (let tx = 96; tx <= 102; tx++) this.setTile(tx, ty, T.FARM);
    }
    // Dirt around the well and the plaza edges
    for (let ty = 75; ty <= 81; ty++) {
      for (let tx = 77; tx <= 84; tx++) this.setTile(tx, ty, T.VILLAGE);
    }
    // Plaza in front of the gate
    for (let ty = 60; ty <= 70; ty++) {
      for (let tx = 73; tx <= 87; tx++) this.setTile(tx, ty, T.PATH);
    }
    // Ring road through the village
    for (let tx = 62; tx <= 98; tx++) {
      this.setTile(tx, 70, T.PATH); this.setTile(tx, 81, T.PATH); this.setTile(tx, 93, T.PATH);
    }
    for (let ty = 60; ty <= 95; ty++) {
      this.setTile(65, ty, T.PATH); this.setTile(95, ty, T.PATH); this.setTile(80, ty, T.PATH);
    }
    // Road north through the gate into the crystal field
    for (let ty = 20; ty <= 60; ty++) {
      for (let tx = 78; tx <= 82; tx++) {
        if (this.tile(tx, ty) === T.WATER) continue;
        this.setTile(tx, ty, T.PATH);
      }
    }
    // Road west into the Magic Forest
    for (let tx = 40; tx <= 62; tx++) {
      for (let ty = 79; ty <= 83; ty++) if (this.tile(tx, ty) === T.WATER) this.setTile(tx, ty, T.PATH);
      this.setTile(tx, 80, T.PATH); this.setTile(tx, 81, T.PATH);
    }
    // Road east into the Grassland
    for (let tx = 98; tx <= 122; tx++) {
      this.setTile(tx, 80, T.PATH); this.setTile(tx, 81, T.PATH);
    }
    // Road north-east toward the Ancient Ruins
    for (let i = 0; i <= 46; i++) {
      const tx = Math.round(80 + i * 1.05);
      const ty = Math.round(60 - i * 0.68);
      this.setTile(tx, ty, T.PATH); this.setTile(tx + 1, ty, T.PATH);
    }
    // Road south to the lake shore
    for (let ty = 93; ty <= 120; ty++) {
      this.setTile(80, ty, T.PATH); this.setTile(81, ty, T.PATH);
    }

    // --- buildings ---
    this.buildings = BUILDINGS.map((b) => ({
      ...b,
      w: b.tw * TILE, h: b.th * TILE,
      x: b.tx * TILE, y: b.ty * TILE,
      door: { x: (b.tx + b.tw / 2) * TILE, y: (b.ty + b.th) * TILE + 14 },
    }));

    // --- resource nodes ---
    this.nodes = [];
    const placed = [];
    const farFrom = (px, py, d) => placed.every((p) => (p.x - px) ** 2 + (p.y - py) ** 2 > d * d);
    const addNode = (kind, tx, ty, extra = {}) => {
      const def = NODE_DEFS[kind];
      const node = {
        kind, tx, ty,
        x: tx * TILE + TILE / 2 + (rng() - 0.5) * 14,
        y: ty * TILE + TILE / 2 + (rng() - 0.5) * 14,
        hp: def.hp, maxHp: def.hp, r: def.r,
        seed: Math.floor(rng() * 9999),
        ...extra,
      };
      this.nodes.push(node);
      placed.push({ x: node.x, y: node.y });
      return node;
    };
    const inVillage = (tx, ty) => tx > 57 && tx < 103 && ty > 55 && ty < 100;
    const nearBuilding = (tx, ty) => this.buildings.some((b) =>
      tx >= b.tx - 1 && tx <= b.tx + b.tw && ty >= b.ty - 1 && ty <= b.ty + b.th + 1);
    const walkable = (tx, ty) => TILE_INFO[this.tile(tx, ty)].walk && !nearBuilding(tx, ty);

    const tryPlace = (kind, tx, ty, spacing = 34) => {
      if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) return;
      if (!walkable(tx, ty)) return;
      const px = tx * TILE + 16, py = ty * TILE + 16;
      if (farFrom(px, py, spacing)) addNode(kind, tx, ty);
    };

    for (let i = 0; i < 900; i++) {
      const tx = rng.int(2, WORLD_W - 3), ty = rng.int(2, WORLD_H - 3);
      if (inVillage(tx, ty)) continue;
      const reg = this.regionOf(tx, ty);
      const roll = rng();
      if (reg === 'forest') {
        if (roll < 0.62) tryPlace('tree', tx, ty, 30);
        else if (roll < 0.70) tryPlace('herbal', tx, ty, 30);
        else if (roll < 0.76) tryPlace('fruit', tx, ty, 30);
        else if (roll < 0.82) tryPlace('iron', tx, ty, 40);
        else if (roll < 0.86) tryPlace('stone', tx, ty, 40);
      } else if (reg === 'grassland') {
        if (roll < 0.16) tryPlace('tree', tx, ty, 44);
        else if (roll < 0.34) tryPlace('stone', tx, ty, 38);
        else if (roll < 0.42) tryPlace('iron', tx, ty, 46);
        else if (roll < 0.50) tryPlace('herbal', tx, ty, 34);
        else if (roll < 0.58) tryPlace('fruit', tx, ty, 34);
      } else if (reg === 'crystal') {
        if (roll < 0.30) tryPlace('crystal', tx, ty, 42);
        else if (roll < 0.40) tryPlace('stone', tx, ty, 42);
        else if (roll < 0.44) tryPlace('silver', tx, ty, 70);
        else if (roll < 0.48) tryPlace('gold', tx, ty, 90);
      } else if (reg === 'ruins') {
        if (roll < 0.20) tryPlace('silver', tx, ty, 55);
        else if (roll < 0.30) tryPlace('gold', tx, ty, 65);
        else if (roll < 0.42) tryPlace('iron', tx, ty, 45);
        else if (roll < 0.52) tryPlace('stone', tx, ty, 40);
        else if (roll < 0.56) tryPlace('crystal', tx, ty, 60);
      } else if (reg === 'lake') {
        if (roll < 0.16) tryPlace('herbal', tx, ty, 40);
      } else {
        if (roll < 0.10) tryPlace('tree', tx, ty, 46);
        else if (roll < 0.18) tryPlace('stone', tx, ty, 44);
        else if (roll < 0.22) tryPlace('fruit', tx, ty, 40);
      }
    }

    // A guaranteed starter patch just west of the gate, so a new player can craft at once.
    addNode('tree', 75, 67); addNode('tree', 74, 68); addNode('tree', 76, 68);
    addNode('stone', 84, 67); addNode('stone', 85, 68);
    addNode('fruit', 71, 69); addNode('herbal', 72, 68);

    // Keep the Ancient Ruins entrance clear, so the gate is visible from the road.
    const ex = RUINS_ENTRANCE.tx * TILE + 16, ey = RUINS_ENTRANCE.ty * TILE + 16;
    this.nodes = this.nodes.filter((n) => Math.hypot(n.x - ex, n.y - ey) > 100);

    // --- wildlife ---
    this.wildlife = [];
    const kinds = ['deer', 'rabbit', 'boar'];
    for (let i = 0; i < 34; i++) {
      const tx = rng.int(10, WORLD_W - 10), ty = rng.int(8, WORLD_H - 8);
      if (!walkable(tx, ty) || inVillage(tx, ty)) continue;
      const kind = kinds[i % 3];
      this.wildlife.push({
        kind, x: tx * TILE + 16, y: ty * TILE + 16, hp: kind === 'boar' ? 30 : 16,
        maxHp: kind === 'boar' ? 30 : 16, dir: rng() * 6.28, timer: rng.range(1, 4),
        speed: kind === 'rabbit' ? 92 : kind === 'deer' ? 78 : 62, alive: true, hitFlash: 0,
      });
    }
  }

  regionOf(tx, ty) {
    if (tx >= 57 && tx <= 103 && ty >= 55 && ty <= 100) return 'village';
    if (ty > 118 && (tx > 40 && tx < 122)) return 'lake';
    if (tx > 108 && ty < 54) return 'ruins';
    if (ty < 48 && tx > 32 && tx < 124) return 'crystal';
    if (tx < 56) return 'forest';
    if (tx > 100 && ty >= 48 && ty <= 118) return 'grassland';
    return 'plains';
  }

  regionName(tx, ty) {
    const r = this.regionOf(tx, ty);
    return {
      village: 'Desa Arunika', lake: 'Lake Arunika', ruins: 'Ancient Ruins',
      crystal: 'Mana Crystal Field', forest: 'Magic Forest', grassland: 'Grassland', plains: 'Open Plains',
    }[r];
  }

  isNodeSolid(node) {
    if (!NODE_DEFS[node.kind].solid) return false;
    return !this.harvested.has(`${node.tx},${node.ty}`);
  }

  // Solid query for a circle: tiles, building walls (doors excluded), trees, rocks, gate posts.
  solidAt(px, py, r = 10, ignoreNodes = false) {
    const minTx = Math.floor((px - r) / TILE), maxTx = Math.floor((px + r) / TILE);
    const minTy = Math.floor((py - r) / TILE), maxTy = Math.floor((py + r) / TILE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!TILE_INFO[this.tile(tx, ty)].walk) return true;
      }
    }
    for (const b of this.buildings) {
      if (px + r > b.x && px - r < b.x + b.w && py + r > b.y && py - r < b.y + b.h) {
        const door = b.door;
        if (Math.abs(px - door.x) < 22 && py > b.y + b.h - 20) continue;
        return true;
      }
    }
    if (!ignoreNodes) {
      for (const n of this.nodes) {
        if (!this.isNodeSolid(n)) continue;
        const dx = n.x - px, dy = n.y - py;
        if (dx * dx + dy * dy < (n.r + r * 0.7) ** 2) return true;
      }
    }
    // The Arunika Gate's stone posts are solid; the arch itself is walk-through.
    const gx = GATE_POS.tx * TILE + 16, gy = GATE_POS.ty * TILE + 16;
    if (Math.abs(px - (gx - 74)) < 20 && Math.abs(py - gy) < 26) return true;
    if (Math.abs(px - (gx + 74)) < 20 && Math.abs(py - gy) < 26) return true;
    return false;
  }

  nodeAt(px, py, range = 46) {
    let best = null, bestD = range * range;
    for (const n of this.nodes) {
      if (this.harvested.has(`${n.tx},${n.ty}`)) continue;
      const d = (n.x - px) ** 2 + (n.y - py) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  buildingAt(px, py, range = 66) {
    let best = null, bestD = range * range;
    for (const b of this.buildings) {
      const d = (b.door.x - px) ** 2 + (b.door.y - py) ** 2;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  nearGate(px, py) {
    const gx = GATE_POS.tx * TILE + 16, gy = GATE_POS.ty * TILE + 16;
    return Math.abs(px - gx) < 110 && Math.abs(py - gy) < 110;
  }

  nearRuinsEntrance(px, py) {
    const ex = RUINS_ENTRANCE.tx * TILE + 16, ey = RUINS_ENTRANCE.ty * TILE + 16;
    return Math.hypot(px - ex, py - ey) < 60;
  }

  nearSpring(px, py) {
    const sx = SPRING.tx * TILE + 16, sy = SPRING.ty * TILE + 16;
    return Math.hypot(px - sx, py - sy) < 70;
  }

  // Nearest walkable point, used when placing the player and to unstick enemies.
  findOpenSpot(px, py, r = 12) {
    if (!this.solidAt(px, py, r)) return { x: px, y: py };
    for (let ring = 1; ring < 12; ring++) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + ring * 0.3;
        const x = px + Math.cos(ang) * ring * TILE * 0.9;
        const y = py + Math.sin(ang) * ring * TILE * 0.9;
        if (!this.solidAt(x, y, r)) return { x, y };
      }
    }
    return { x: px, y: py };
  }

  update(dt, player, game) {
    // Nodes regrow.
    for (const n of this.nodes) {
      if (!this.harvested.has(`${n.tx},${n.ty}`)) continue;
      n.respawnTimer = (n.respawnTimer ?? NODE_DEFS[n.kind].respawn) - dt;
      if (n.respawnTimer <= 0) {
        this.harvested.delete(`${n.tx},${n.ty}`);
        n.hp = n.maxHp;
        n.respawnTimer = undefined;
        n.shakeT = 0;
      }
    }
    // Wildlife wanders and flees from the player.
    for (const w of this.wildlife) {
      if (!w.alive) { w.respawn = (w.respawn ?? 60) - dt; if (w.respawn <= 0) { w.alive = true; w.hp = w.maxHp; w.respawn = undefined; } continue; }
      w.timer -= dt;
      const d = Math.hypot(player.x - w.x, player.y - w.y);
      if (d < 150) {
        const a = Math.atan2(w.y - player.y, w.x - player.x);
        w.dir = a;
        w.timer = Math.max(w.timer, 0.2);
      } else if (w.timer <= 0) {
        w.dir = Math.random() * Math.PI * 2;
        w.timer = 1 + Math.random() * 3;
      }
      const sp = d < 150 ? w.speed * 1.15 : w.speed * 0.4;
      const nx = w.x + Math.cos(w.dir) * sp * dt;
      const ny = w.y + Math.sin(w.dir) * sp * dt;
      if (!this.solidAt(nx, w.y, 9, true)) w.x = nx;
      if (!this.solidAt(w.x, ny, 9, true)) w.y = ny;
      w.x = Math.max(40, Math.min(WORLD_W * TILE - 40, w.x));
      w.y = Math.max(40, Math.min(WORLD_H * TILE - 40, w.y));
      if (w.hitFlash > 0) w.hitFlash -= dt;
    }
  }

  harvestedList() { return [...this.harvested]; }
  collectedList() { return [...this.collected]; }
  restore(list) { this.harvested = new Set(list || []); for (const n of this.nodes) if (this.harvested.has(`${n.tx},${n.ty}`)) n.hp = 0; }

  // Slow tint colour for ground, used by minimap and the map screen.
  tileColor(t) {
    switch (t) {
      case T.GRASS: return TERRAIN.grass;
      case T.FOREST: return TERRAIN.forest;
      case T.PATH: return TERRAIN.path;
      case T.STONE: return TERRAIN.stone;
      case T.WATER: return TERRAIN.water;
      case T.SAND: return TERRAIN.sand;
      case T.RUINS: return TERRAIN.ruins;
      case T.VILLAGE: return TERRAIN.village;
      case T.FARM: return TERRAIN.farm;
      default: return TERRAIN.grass;
    }
  }
}

export { hash2 };
