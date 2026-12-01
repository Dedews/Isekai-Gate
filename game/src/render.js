// render.js — everything you see: the tiled world, the warm village, the pulsing Arunika Gate,
// blocky box characters, monsters, dungeon walls, the day/night light pass and weather.

import {
  TILE, VIEW_W, VIEW_H, TERRAIN, PALETTE, RARITIES, ITEMS,
} from './config.js';
import { T, GATE_POS as GATE_TILE, RUINS_ENTRANCE } from './world.js';
import { hash2 } from './rng.js';

const SKY_NIGHT = 'rgba(14, 12, 42, 0.62)';
export const DUNGEON_ZOOM = 1.55;

function viewSize(game) {
  const zoom = game.dungeon.active ? DUNGEON_ZOOM : 1;
  return { w: VIEW_W / zoom, h: VIEW_H / zoom, zoom };
}

export function updateCamera(game, dt) {
  const p = game.player;
  const cam = game.camera;
  const view = viewSize(game);
  const lead = 62;
  const tx = p.x - view.w / 2 + Math.cos(p.facing) * lead * (p.moving ? 1 : 0.4);
  const ty = p.y - view.h / 2 + Math.sin(p.facing) * lead * (p.moving ? 1 : 0.4);
  cam.x += (tx - cam.x) * Math.min(1, dt * 6.5);
  cam.y += (ty - cam.y) * Math.min(1, dt * 6.5);
  const maxX = (game.dungeon.active ? game.dungeon.floorData.w : 160) * TILE - view.w;
  const maxY = (game.dungeon.active ? game.dungeon.floorData.h : 160) * TILE - view.h;
  cam.x = Math.max(0, Math.min(Math.max(0, maxX), cam.x));
  cam.y = Math.max(0, Math.min(Math.max(0, maxY), cam.y));
  if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 26);
}

export function cameraOffset(game) {
  const cam = game.camera;
  const s = cam.shake;
  return {
    x: cam.x + (s > 0 ? (Math.random() - 0.5) * s : 0),
    y: cam.y + (s > 0 ? (Math.random() - 0.5) * s : 0),
  };
}

function box(ctx, x, y, w, h, color, edge) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
}

// ---------------- terrain ----------------

export function drawWorld(ctx, game) {
  const cam = cameraOffset(game);
  if (game.dungeon.active) drawDungeon(ctx, game, cam);
  else drawOverworld(ctx, game, cam);
  return cam;
}

function drawOverworld(ctx, game, cam) {
  const w = game.world;
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(159, Math.ceil((cam.x + VIEW_W) / TILE));
  const y1 = Math.min(159, Math.ceil((cam.y + VIEW_H) / TILE));
  const t = game.time;

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const tile = w.tile(tx, ty);
      const sx = Math.floor(tx * TILE - cam.x);
      const sy = Math.floor(ty * TILE - cam.y);
      const n = hash2(tx, ty, 17);
      drawGroundTile(ctx, tile, sx, sy, n, t, tx, ty);
    }
  }

  // Village plaza pattern in front of the gate
  const gx = GATE_TILE.tx * TILE, gy = GATE_TILE.ty * TILE;
  if (Math.abs(gx - cam.x) < VIEW_W + 400 && Math.abs(gy - cam.y) < VIEW_H + 400) {
    drawGatePlaza(ctx, gx - cam.x, gy - cam.y, t, game);
  }

  // Building shadows and structures, then everything that sorts by depth.
  const drawables = [];
  for (const b of w.buildings) {
    if (b.x + b.w < cam.x - 100 || b.x > cam.x + VIEW_W + 100) continue;
    if (b.y + b.h < cam.y - 300 || b.y > cam.y + VIEW_H + 100) continue;
    drawables.push({ y: b.y + b.h, draw: () => drawBuilding(ctx, b, cam, t) });
  }
  for (const node of w.nodes) {
    if (node.x < cam.x - 90 || node.x > cam.x + VIEW_W + 90) continue;
    if (node.y < cam.y - 120 || node.y > cam.y + VIEW_H + 90) continue;
    if (w.harvested.has(`${node.tx},${node.ty}`)) {
      drawables.push({ y: node.y, draw: () => drawStump(ctx, node, cam, t) });
      continue;
    }
    drawables.push({ y: node.y, draw: () => drawNode(ctx, node, cam, t) });
  }
  // The gate sorts with the world so you can walk behind its arch.
  drawables.push({ y: GATE_TILE.ty * TILE + 54, draw: () => drawGate(ctx, game, cam) });
  drawables.push({ y: RUINS_ENTRANCE.ty * TILE + 30, draw: () => drawRuinsEntrance(ctx, game, cam) });
  for (const prop of villageProps(game)) {
    if (prop.x < cam.x - 80 || prop.x > cam.x + VIEW_W + 80) continue;
    if (prop.y < cam.y - 120 || prop.y > cam.y + VIEW_H + 80) continue;
    drawables.push({ y: prop.y, draw: () => drawProp(ctx, prop, cam, t, game) });
  }
  for (const b of game.built) {
    drawables.push({ y: b.y, draw: () => drawBuilt(ctx, b, cam, game, t) });
  }
  for (const npc of game.npcs) {
    drawables.push({ y: npc.y, draw: () => drawNpc(ctx, npc, cam, game) });
  }
  for (const wl of w.wildlife) {
    if (!wl.alive) continue;
    drawables.push({ y: wl.y, draw: () => drawWildlife(ctx, wl, cam) });
  }
  for (const e of game.enemies) {
    if (e.dead) continue;
    drawables.push({ y: e.y, draw: () => drawEnemy(ctx, e, cam) });
  }
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, cam, game) });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
}

function drawGroundTile(ctx, tile, x, y, n, t, tx, ty) {
  let color;
  switch (tile) {
    case T.FOREST: color = n > 0.5 ? TERRAIN.forest : TERRAIN.forestAlt; break;
    case T.PATH: color = n > 0.5 ? TERRAIN.path : '#9d8358'; break;
    case T.STONE: color = n > 0.5 ? TERRAIN.stone : TERRAIN.stoneAlt; break;
    case T.SAND: color = n > 0.4 ? TERRAIN.sand : '#c4ac7c'; break;
    case T.RUINS: color = n > 0.5 ? TERRAIN.ruins : TERRAIN.ruinsAlt; break;
    case T.VILLAGE: color = n > 0.6 ? TERRAIN.village : '#94815f'; break;
    case T.FARM: color = n > 0.5 ? TERRAIN.farm : '#7c5f38'; break;
    case T.GRASS: default: color = n > 0.55 ? TERRAIN.grass : TERRAIN.grassAlt; break;
  }
  if (tile === T.WATER) {
    const wave = Math.sin(t * 1.6 + tx * 0.7 + ty * 0.9) * 0.5 + 0.5;
    color = wave > 0.5 ? TERRAIN.water : TERRAIN.waterDeep;
  }
  ctx.fillStyle = color;
  ctx.fillRect(x, y, TILE + 1, TILE + 1);

  // Small ground detail: grass tufts, pebbles, planks, cracks.
  if (tile === T.GRASS || tile === T.FOREST) {
    if (n > 0.72) {
      ctx.fillStyle = tile === T.GRASS ? 'rgba(40,70,30,0.35)' : 'rgba(24,52,26,0.4)';
      const ox = (n * 977) % 22, oy = (n * 631) % 22;
      ctx.fillRect(x + ox, y + oy, 2, 7);
      ctx.fillRect(x + ox + 4, y + oy + 2, 2, 5);
    }
  } else if (tile === T.PATH) {
    // Cobblestones: a few rounded stones per tile, lighter than the packed earth.
    ctx.fillStyle = 'rgba(255,245,220,0.13)';
    ctx.beginPath(); ctx.ellipse(x + 8 + (n * 9) % 5, y + 9, 5, 3.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(60,44,26,0.16)';
    ctx.beginPath(); ctx.ellipse(x + 21, y + 19, 5, 3.5, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 12, y + 26, 4, 2.5, 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (tile === T.VILLAGE) {
    if (n > 0.55) {
      ctx.fillStyle = 'rgba(60,44,26,0.16)';
      ctx.beginPath(); ctx.ellipse(x + 10 + (n * 13) % 9, y + 12 + (n * 7) % 8, 4, 2.5, 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (n > 0.9) {
      ctx.fillStyle = 'rgba(120,170,90,0.25)';
      ctx.fillRect(x + 22, y + 24, 2, 6);
    }
  } else if (tile === T.RUINS) {
    if (n > 0.66) {
      ctx.strokeStyle = 'rgba(30,26,30,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 8); ctx.lineTo(x + 18, y + 20); ctx.lineTo(x + 27, y + 15);
      ctx.stroke();
    }
  } else if (tile === T.WATER) {
    if (n > 0.6) {
      ctx.fillStyle = 'rgba(200,235,255,0.18)';
      ctx.fillRect(x + ((n * 53) % 24), y + ((n * 91) % 24), 7, 2);
    }
  } else if (tile === T.FARM) {
    ctx.fillStyle = 'rgba(50,34,18,0.25)';
    ctx.fillRect(x, y + 8, TILE, 3);
    ctx.fillRect(x, y + 21, TILE, 3);
  }
}

function drawGatePlaza(ctx, x, y, t, game) {
  // Purple rune ring on the ground below the gate; brightens at night.
  const night = game.isNight() ? 1 : 0.45;
  ctx.save();
  ctx.translate(x, y + 110);
  ctx.strokeStyle = `rgba(170,110,255,${0.25 + night * 0.4})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 128, 42, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120,80,220,${0.18 + night * 0.3})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 92, 30, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = t * 0.3 + (i / 6) * Math.PI * 2;
    ctx.fillStyle = `rgba(200,160,255,${0.35 + night * 0.5})`;
    ctx.fillRect(Math.cos(a) * 108 - 3, Math.sin(a) * 32 - 3, 6, 6);
  }
  ctx.restore();
}

// ---------------- the gate ----------------

export function drawGate(ctx, game, cam, scale = 1) {
  const gx = GATE_TILE.tx * TILE + 16 - cam.x;
  const gy = GATE_TILE.ty * TILE + 16 - cam.y;
  const night = game.isNight() ? 1 : 0;
  const nightPulse = 0.5 + 0.5 * Math.sin(game.time * 2.1);
  const strength = 0.35 + night * (0.45 + nightPulse * 0.2);
  drawGateAt(ctx, gx, gy, scale, strength, game.time, night);
}

export function drawGateAt(ctx, gx, gy, scale, strength, time, night) {
  ctx.save();
  ctx.translate(gx, gy);
  ctx.scale(scale, scale);

  // Glow behind the arch
  const grad = ctx.createRadialGradient(0, 10, 10, 0, 10, 150);
  grad.addColorStop(0, `rgba(180,120,255,${0.45 * strength + 0.15})`);
  grad.addColorStop(0.5, `rgba(130,70,220,${0.18 * strength})`);
  grad.addColorStop(1, 'rgba(90,40,160,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-160, -150, 320, 320);

  // Stone pillars
  box(ctx, -84, -96, 30, 150, '#6d6558', '#4a443a');
  box(ctx, -84, -96, 30, 12, '#837a68', '#4a443a');
  box(ctx, 54, -96, 30, 150, '#6d6558', '#4a443a');
  box(ctx, 54, -96, 30, 12, '#837a68', '#4a443a');

  // Arch stone
  box(ctx, -84, -108, 168, 24, '#7b7263', '#4a443a');
  box(ctx, -96, -116, 192, 14, '#867c6c', '#4a443a');

  // The portal field, shaped like an arched doorway inside the stone frame
  const arch = (inset = 0) => {
    ctx.beginPath();
    ctx.moveTo(-54 + inset, 4);
    ctx.lineTo(-54 + inset, -58);
    ctx.arc(0, -58, 54 - inset, Math.PI, 0);
    ctx.lineTo(54 - inset, 4);
    ctx.closePath();
  };
  ctx.save();
  arch();
  ctx.clip();
  const pg = ctx.createLinearGradient(0, -112, 0, 4);
  pg.addColorStop(0, night ? '#4a1f8a' : '#5d2f9e');
  pg.addColorStop(0.55, night ? '#9a52ea' : '#8f5ae0');
  pg.addColorStop(1, night ? '#2c1058' : '#3a1a6a');
  ctx.fillStyle = pg;
  ctx.fillRect(-54, -112, 108, 118);
  // Swirling bands of light drifting upward
  for (let i = 0; i < 6; i++) {
    const a = time * 0.7 + i * 0.9;
    ctx.fillStyle = `rgba(235,215,255,${0.10 + 0.07 * Math.sin(a)})`;
    ctx.beginPath();
    ctx.ellipse(Math.sin(a) * 16, ((time * 22 + i * 21) % 112) - 110, 34 + i * 2, 7 + i, a * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bright inner core
  const core = ctx.createRadialGradient(0, -40, 2, 0, -40, 76);
  core.addColorStop(0, `rgba(246,236,255,${0.30 + 0.22 * strength})`);
  core.addColorStop(1, 'rgba(200,150,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(-54, -112, 108, 118);
  ctx.restore();

  // Rune-lit rim around the doorway
  ctx.save();
  arch(2);
  ctx.strokeStyle = `rgba(220,180,255,${0.35 + 0.45 * strength})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Worn stone threshold
  box(ctx, -56, 0, 112, 10, '#8b8271', '#4a443a');

  // Runes climbing the pillars
  for (let i = 0; i < 5; i++) {
    const pulse = 0.4 + 0.6 * Math.max(0, Math.sin(time * 2.4 - i * 0.6));
    ctx.fillStyle = `rgba(205,165,255,${0.25 + pulse * 0.65 * (0.4 + night * 0.6)})`;
    ctx.fillRect(-74, -78 + i * 26, 10, 4);
    ctx.fillRect(64, -78 + i * 26, 10, 4);
  }

  // Spill of light on the ground
  const floor = ctx.createRadialGradient(0, 70, 4, 0, 70, 120);
  floor.addColorStop(0, `rgba(185,130,255,${0.25 * (0.4 + night * 0.6)})`);
  floor.addColorStop(1, 'rgba(120,70,200,0)');
  ctx.fillStyle = floor;
  ctx.fillRect(-120, 20, 240, 120);

  // Lintel sign
  ctx.fillStyle = '#2a2233';
  ctx.fillRect(-60, -140, 120, 22);
  ctx.strokeStyle = '#c8a25c';
  ctx.lineWidth = 2;
  ctx.strokeRect(-59, -139, 118, 20);
  ctx.fillStyle = '#e8c46a';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ARUNIKA GATE', 0, -124);

  ctx.restore();
}

// ---------------- the ruins entrance ----------------

function drawRuinsEntrance(ctx, game, cam) {
  const ex = RUINS_ENTRANCE.tx * TILE + 16 - cam.x;
  const ey = RUINS_ENTRANCE.ty * TILE + 16 - cam.y;
  if (ex < -320 || ex > VIEW_W + 320 || ey < -320 || ey > VIEW_H + 320) return;
  const t = game.time;
  const night = game.isNight() ? 1 : 0;
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.9);
  const glow = 0.45 + 0.4 * pulse * (0.55 + night * 0.45);

  ctx.save();
  ctx.translate(ex, ey);

  // Shadow and the violet light leaking up out of the stairwell.
  ctx.fillStyle = 'rgba(24,20,26,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 28, 108, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  const spill = ctx.createRadialGradient(0, 6, 4, 0, 6, 150);
  spill.addColorStop(0, `rgba(150,120,225,${0.32 * glow})`);
  spill.addColorStop(0.6, `rgba(110,80,180,${0.10 * glow})`);
  spill.addColorStop(1, 'rgba(80,50,140,0)');
  ctx.fillStyle = spill;
  ctx.fillRect(-160, -110, 320, 280);

  // Worn paving slabs leading into the doorway.
  for (let i = 0; i < 5; i++) {
    const px = -90 + i * 37, py = 22 + (i % 2) * 5;
    ctx.fillStyle = i % 2 ? '#7a7367' : '#6d665b';
    ctx.fillRect(px, py, 35, 15);
    ctx.strokeStyle = 'rgba(30,26,30,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, 34, 14);
  }

  // The doorway: a dark shaft with stone steps sinking out of sight.
  const arch = (inset = 0) => {
    ctx.beginPath();
    ctx.moveTo(-44 + inset, 10);
    ctx.lineTo(-44 + inset, -40);
    ctx.arc(0, -40, 44 - inset, Math.PI, 0);
    ctx.lineTo(44 - inset, 10);
    ctx.closePath();
  };
  ctx.save();
  arch();
  ctx.clip();
  const dark = ctx.createLinearGradient(0, -84, 0, 10);
  dark.addColorStop(0, '#0a0710');
  dark.addColorStop(0.55, '#161029');
  dark.addColorStop(1, '#2c2244');
  ctx.fillStyle = dark;
  ctx.fillRect(-44, -84, 88, 94);
  for (let i = 0; i < 7; i++) {
    const sy = 6 - i * 12, inset = i * 1.6;
    ctx.fillStyle = `rgb(${64 - i * 7}, ${58 - i * 6}, ${82 - i * 7})`;
    ctx.fillRect(-44 + inset, sy, 88 - inset * 2, 5);
    ctx.fillStyle = `rgba(200,180,240,${0.15 - i * 0.018})`;
    ctx.fillRect(-44 + inset, sy, 88 - inset * 2, 1.5);
  }
  const core = ctx.createRadialGradient(0, -4, 2, 0, -4, 62);
  core.addColorStop(0, `rgba(205,168,255,${0.20 + 0.22 * pulse})`);
  core.addColorStop(1, 'rgba(140,90,220,0)');
  ctx.fillStyle = core;
  ctx.fillRect(-44, -84, 88, 94);
  ctx.restore();

  // Weathered stone frame: two pillars under a cracked lintel.
  box(ctx, -78, -84, 34, 108, '#6b6459', '#3e3933');
  box(ctx, -78, -84, 34, 9, '#847c6d', '#3e3933');
  box(ctx, 44, -84, 34, 108, '#6b6459', '#3e3933');
  box(ctx, 44, -84, 34, 9, '#847c6d', '#3e3933');
  box(ctx, -94, -100, 158, 18, '#7d7567', '#3e3933');
  box(ctx, -94, -106, 96, 7, '#8b8373', '#3e3933');
  box(ctx, 70, -96, 26, 14, '#736b5e', '#3e3933');

  // Rune-lit rim around the opening.
  ctx.save();
  arch(3);
  ctx.strokeStyle = `rgba(214,180,255,${0.22 + 0.4 * glow})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Carved runes on both pillars.
  for (let i = 0; i < 5; i++) {
    const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 - i * 0.8));
    ctx.fillStyle = `rgba(206,168,255,${0.2 + a * (0.35 + night * 0.4)})`;
    ctx.fillRect(-70, -74 + i * 20, 9, 4);
    ctx.fillRect(61, -74 + i * 20, 9, 4);
  }

  // Rubble at the foot of the gate.
  box(ctx, -98, 8, 16, 10, '#6d665b', '#3e3933');
  box(ctx, 80, 4, 20, 12, '#736b5e', '#3e3933');
  box(ctx, -110, 18, 10, 7, '#6b6459', '#3e3933');

  // Carved sign band over the arch.
  ctx.fillStyle = '#241d2c';
  ctx.fillRect(-62, -97, 124, 13);
  ctx.strokeStyle = '#8f7a52';
  ctx.lineWidth = 1;
  ctx.strokeRect(-61.5, -96.5, 123, 12);
  ctx.fillStyle = '#d8c184';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ANCIENT RUINS', 0, -87);

  ctx.restore();
}

// ---------------- village buildings ----------------

function drawBuilding(ctx, b, cam, t) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x > VIEW_W + 200 || x + b.w < -200) return;
  const wall = '#a8834f';
  const wallDark = '#7d5f36';
  const wood = '#6b4a2c';

  // Shadow
  ctx.fillStyle = 'rgba(20,16,24,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + b.w / 2, y + b.h + 6, b.w * 0.55, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Walls
  box(ctx, x, y + 10, b.w, b.h - 10, wall, '#5d4526');
  // Timber framing
  ctx.fillStyle = wallDark;
  for (let i = 0; i <= b.w; i += 44) ctx.fillRect(x + i, y + 10, 5, b.h - 10);
  ctx.fillRect(x, y + b.h - 10, b.w, 6);

  // Roof
  const roofH = b.h * 0.62;
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 12);
  ctx.lineTo(x + b.w / 2, y - roofH);
  ctx.lineTo(x + b.w + 8, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,20,16,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Roof shingles
  ctx.strokeStyle = 'rgba(30,20,16,0.22)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const yy = y + 12 - (roofH * i) / 5;
    const half = (b.w / 2 + 8) * (1 - i / 5);
    ctx.beginPath();
    ctx.moveTo(x + b.w / 2 - half, yy);
    ctx.lineTo(x + b.w / 2 + half, yy);
    ctx.stroke();
  }

  // Door
  const dw = 26, dh = 30;
  ctx.fillStyle = '#4a3320';
  ctx.fillRect(b.door.x - cam.x - dw / 2, y + b.h - dh - 2, dw, dh);
  ctx.fillStyle = '#c8a25c';
  ctx.fillRect(b.door.x - cam.x + 6, y + b.h - dh / 2 - 8, 3, 3);

  // Windows with warm lantern light
  const lit = game_isNightCached ? 1 : 0;
  for (let i = 0; i < 2; i++) {
    const wx = x + 20 + i * (b.w - 60);
    const wy = y + 26;
    ctx.fillStyle = '#ffe0a0';
    ctx.fillRect(wx, wy, 16, 14);
    ctx.globalAlpha = 0.25 + lit * 0.3;
    const g = ctx.createRadialGradient(wx + 8, wy + 7, 2, wx + 8, wy + 7, 44);
    g.addColorStop(0, 'rgba(255,214,138,0.9)');
    g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(wx + 8, wy + 7, 44, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(wx + 7, wy, 2, 14);
    ctx.fillRect(wx, wy + 6, 16, 2);
  }

  // Name board
  const label = b.name;
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  const tw = ctx.measureText(label).width + 16;
  const lx = x + b.w / 2 - tw / 2, ly = y + b.h - 6;
  ctx.fillStyle = 'rgba(28,22,34,0.88)';
  ctx.fillRect(lx, ly, tw, 17);
  ctx.strokeStyle = 'rgba(200,162,92,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(lx + 0.5, ly + 0.5, tw - 1, 16);
  ctx.fillStyle = '#f2e7cf';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + b.w / 2, ly + 12);

  // Decorative details per building
  if (b.kind === 'blacksmith') {
    ctx.fillStyle = '#4a4a52';
    ctx.fillRect(x + b.w - 22, y - 10, 12, 24);
    ctx.fillStyle = 'rgba(255,150,70,0.5)';
    ctx.fillRect(x + b.w - 20, y - 8, 8, 6);
  } else if (b.kind === 'market') {
    // Awning stripes
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e8c46a' : '#b8503f';
      ctx.fillRect(x + 6 + i * 26, y + b.h - 44, 26, 12);
    }
  } else if (b.kind === 'watchtower') {
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(x + 10, y + 12, 10, b.h);
    ctx.fillRect(x + b.w - 20, y + 18, 8, b.h - 6);
  } else if (b.kind === 'barn') {
    ctx.fillStyle = '#5a3e26';
    ctx.fillRect(x + 14, y + b.h - 34, b.w - 28, 34);
    ctx.strokeStyle = '#c8a25c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + b.h - 30); ctx.lineTo(x + b.w - 20, y + b.h - 4);
    ctx.moveTo(x + b.w - 20, y + b.h - 30); ctx.lineTo(x + 20, y + b.h - 4);
    ctx.stroke();
  } else if (b.kind === 'townhall') {
    ctx.fillStyle = '#8a5cd0';
    ctx.fillRect(x + b.w / 2 - 4, y - roofH - 22, 8, 24);
    ctx.fillStyle = '#d9b6ff';
    ctx.beginPath();
    ctx.moveTo(x + b.w / 2, y - roofH - 40);
    ctx.lineTo(x + b.w / 2 + 14, y - roofH - 26);
    ctx.lineTo(x + b.w / 2 - 14, y - roofH - 26);
    ctx.closePath();
    ctx.fill();
  }

  // Town well beside the town hall
  if (b.kind === 'townhall') {
    const wx = x + b.w + 40, wy = y + b.h + 10;
    ctx.fillStyle = '#6d6558';
    ctx.beginPath(); ctx.ellipse(wx, wy, 24, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a4a66';
    ctx.beginPath(); ctx.ellipse(wx, wy - 2, 17, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wx - 20, wy - 8); ctx.lineTo(wx - 20, wy - 46);
    ctx.moveTo(wx + 20, wy - 8); ctx.lineTo(wx + 20, wy - 46);
    ctx.moveTo(wx - 24, wy - 46); ctx.lineTo(wx + 24, wy - 46); ctx.stroke();
  }
}

let game_isNightCached = 0;

// Fixed village dressing: barrels, crates, a cart, sacks and lantern posts. Built once per run.
function villageProps(game) {
  if (game._villageProps) return game._villageProps;
  const w = game.world;
  const props = [];
  const market = w.buildings.find((b) => b.kind === 'market');
  const smith = w.buildings.find((b) => b.kind === 'blacksmith');
  const barn = w.buildings.find((b) => b.kind === 'barn');
  if (market) {
    props.push({ kind: 'barrel', x: market.x + 18, y: market.y + market.h + 10 });
    props.push({ kind: 'barrel', x: market.x + 34, y: market.y + market.h + 16 });
    props.push({ kind: 'crate', x: market.x + market.w - 26, y: market.y + market.h + 12 });
    props.push({ kind: 'crate', x: market.x + market.w - 46, y: market.y + market.h + 18, small: true });
  }
  if (smith) {
    props.push({ kind: 'barrel', x: smith.x + 16, y: smith.y + smith.h + 14 });
    props.push({ kind: 'rack', x: smith.x + smith.w - 14, y: smith.y + smith.h + 8 });
  }
  if (barn) {
    props.push({ kind: 'sack', x: barn.x + 16, y: barn.y + barn.h + 14 });
    props.push({ kind: 'sack', x: barn.x + 32, y: barn.y + barn.h + 10 });
  }
  // A cart on the road east of the plaza
  props.push({ kind: 'cart', x: 86 * TILE, y: 72 * TILE });
  // Lantern posts around the plaza and the gate approach
  for (const [tx, ty] of [[73, 68], [87, 68], [73, 80], [87, 80], [77, 63], [83, 63]]) {
    props.push({ kind: 'lantern', x: tx * TILE + 16, y: ty * TILE + 16 });
  }
  game._villageProps = props;
  return props;
}

function drawProp(ctx, p, cam, t, game) {
  const x = p.x - cam.x, y = p.y - cam.y;
  const night = game.isNight();
  switch (p.kind) {
    case 'barrel':
      ctx.fillStyle = 'rgba(20,16,24,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
      box(ctx, x - 10, y - 22, 20, 24, '#8a5a30', '#4a2e14');
      ctx.fillStyle = '#b07a42';
      ctx.fillRect(x - 10, y - 18, 20, 3);
      ctx.fillRect(x - 10, y - 6, 20, 3);
      break;
    case 'crate': {
      const s = p.small ? 16 : 22;
      box(ctx, x - s / 2, y - s, s, s, '#a87a4a', '#5a3a1c');
      ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - s / 2 + 2, y - s + 2); ctx.lineTo(x + s / 2 - 2, y - 2);
      ctx.moveTo(x + s / 2 - 2, y - s + 2); ctx.lineTo(x - s / 2 + 2, y - 2);
      ctx.stroke();
      break;
    }
    case 'sack':
      ctx.fillStyle = '#c8b48a';
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 2); ctx.quadraticCurveTo(x - 12, y - 24, x, y - 26);
      ctx.quadraticCurveTo(x + 12, y - 24, x + 10, y - 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a7448';
      ctx.fillRect(x - 4, y - 28, 8, 4);
      break;
    case 'rack':
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 16, y - 44, 4, 46);
      ctx.fillRect(x + 12, y - 44, 4, 46);
      ctx.fillRect(x - 16, y - 40, 32, 4);
      ctx.fillStyle = '#c8c8d0';
      ctx.fillRect(x - 8, y - 38, 3, 22);
      ctx.fillRect(x + 2, y - 38, 3, 18);
      break;
    case 'cart':
      box(ctx, x - 26, y - 20, 52, 18, '#8a5a30', '#4a2e14');
      ctx.fillStyle = '#5a3a1c';
      ctx.beginPath(); ctx.arc(x - 16, y - 2, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 16, y - 2, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 24, y - 18); ctx.lineTo(x + 48, y - 30); ctx.stroke();
      ctx.fillStyle = '#c8b48a';
      ctx.fillRect(x - 20, y - 32, 18, 12);
      break;
    case 'lantern': {
      ctx.fillStyle = '#5a3a24';
      ctx.fillRect(x - 2, y - 50, 4, 52);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x - 7, y - 58, 14, 10);
      const flick = 0.75 + 0.25 * Math.sin(t * 5 + p.x);
      ctx.fillStyle = `rgba(255,206,120,${0.75 * flick})`;
      ctx.fillRect(x - 5, y - 56, 10, 7);
      if (night) {
        const g = ctx.createRadialGradient(x, y - 52, 2, x, y - 52, 70);
        g.addColorStop(0, 'rgba(255,190,100,0.32)');
        g.addColorStop(1, 'rgba(255,180,90,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y - 52, 70, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    default: break;
  }
}

// ---------------- resource nodes ----------------

function drawNode(ctx, node, cam, t) {
  const x = node.x - cam.x, y = node.y - cam.y;
  const sway = Math.sin(t * 1.3 + node.seed) * 1.6;
  switch (node.kind) {
    case 'tree': {
      ctx.fillStyle = 'rgba(16,24,16,0.28)';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
      box(ctx, x - 5, y - 26, 10, 34, '#5d4228', '#3e2c1b');
      ctx.fillStyle = '#4a3420';
      ctx.fillRect(x - 8, y + 2, 16, 5);
      const leafA = '#4f8a4a', leafB = '#3c6b3c', leafC = '#6aac56';
      ctx.fillStyle = leafB;
      ctx.beginPath(); ctx.arc(x + sway, y - 44, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = leafA;
      ctx.beginPath(); ctx.arc(x - 10 + sway, y - 40, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 12 + sway, y - 42, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = leafC;
      ctx.beginPath(); ctx.arc(x + 2 + sway, y - 56, 13, 0, Math.PI * 2); ctx.fill();
      // Faint mana motes in the Magic Forest canopy
      if ((node.seed % 4) === 0) {
        ctx.fillStyle = `rgba(190,150,255,${0.35 + 0.3 * Math.sin(t * 2 + node.seed)})`;
        ctx.fillRect(x - 14 + sway, y - 40, 3, 3);
        ctx.fillRect(x + 10 + sway, y - 26, 3, 3);
      }
      break;
    }
    case 'stone':
    case 'iron':
    case 'silver':
    case 'gold': {
      const colors = {
        stone: ['#8d877c', '#6b665d'], iron: ['#a8adb8', '#757a84'],
        silver: ['#d8e2ec', '#9aa8b8'], gold: ['#e8c04a', '#b08820'],
      }[node.kind];
      ctx.fillStyle = 'rgba(20,18,24,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colors[1];
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 6); ctx.lineTo(x - 10, y - 14); ctx.lineTo(x + 8, y - 18);
      ctx.lineTo(x + 18, y - 2); ctx.lineTo(x + 10, y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors[0];
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 14); ctx.lineTo(x + 8, y - 18); ctx.lineTo(x + 12, y - 6);
      ctx.lineTo(x - 4, y - 2); ctx.closePath(); ctx.fill();
      if (node.kind !== 'stone') {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x - 4, y - 12, 3, 3);
      }
      break;
    }
    case 'crystal': {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.2 + node.seed);
      const g = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 46);
      g.addColorStop(0, `rgba(180,130,255,${0.35 * pulse})`);
      g.addColorStop(1, 'rgba(120,70,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y - 10, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a5cd0';
      ctx.beginPath();
      ctx.moveTo(x, y - 34); ctx.lineTo(x + 12, y - 6); ctx.lineTo(x + 4, y + 8);
      ctx.lineTo(x - 10, y + 4); ctx.lineTo(x - 12, y - 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9a0ff';
      ctx.beginPath();
      ctx.moveTo(x, y - 34); ctx.lineTo(x + 6, y - 10); ctx.lineTo(x - 2, y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8d9ff';
      ctx.fillRect(x - 1, y - 28, 2, 10);
      break;
    }
    case 'fruit': {
      ctx.fillStyle = '#3c6b3c';
      ctx.beginPath(); ctx.arc(x, y - 6, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4f8a4a';
      ctx.beginPath(); ctx.arc(x - 6, y - 10, 9, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#d8483a';
        ctx.beginPath();
        ctx.arc(x - 8 + i * 8, y - 8 + (i % 2) * 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'herbal': {
      ctx.strokeStyle = '#6a9a4a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.35;
        ctx.beginPath();
        ctx.moveTo(x, y + 4);
        ctx.lineTo(x + Math.cos(a) * 14, y + 4 + Math.sin(a) * 16);
        ctx.stroke();
      }
      ctx.fillStyle = '#b9d878';
      ctx.beginPath(); ctx.arc(x, y - 12, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  if (node.hitShake > 0) node.hitShake -= 0.016;
}

function drawStump(ctx, node, cam, t) {
  const x = node.x - cam.x, y = node.y - cam.y;
  if (node.kind === 'tree') {
    ctx.fillStyle = '#5d4228';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath(); ctx.ellipse(x, y, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(110,104,96,0.55)';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------------- built structures ----------------

function drawBuilt(ctx, b, cam, game, t) {
  const x = b.x - cam.x, y = b.y - cam.y;
  switch (b.type) {
    case 'campfire': {
      ctx.fillStyle = '#4a4a52';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.fillRect(x + Math.cos(a) * 14 - 3, y + Math.sin(a) * 8 - 3, 6, 6);
      }
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x - 10, y - 4, 20, 6);
      const flick = 0.8 + 0.2 * Math.sin(t * 9 + b.t);
      ctx.fillStyle = '#ff8a3a';
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 2); ctx.lineTo(x, y - 26 * flick); ctx.lineTo(x + 8, y + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 2); ctx.lineTo(x + 1, y - 15 * flick); ctx.lineTo(x + 5, y + 2);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'torch': {
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 2, y - 28, 4, 26);
      const flick = 0.75 + 0.25 * Math.sin(t * 11 + b.t);
      ctx.fillStyle = '#ff9a3a';
      ctx.beginPath(); ctx.arc(x, y - 32, 6 * flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath(); ctx.arc(x, y - 32, 3 * flick, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'workbench': {
      box(ctx, x - 24, y - 8, 48, 14, '#7a5230', '#4a3018');
      box(ctx, x - 22, y - 22, 44, 8, '#9a6a40', '#5a3a20');
      ctx.fillStyle = '#6b665d';
      ctx.fillRect(x - 18, y - 30, 10, 8);
      ctx.fillStyle = '#b9bcc4';
      ctx.fillRect(x + 4, y - 30, 12, 4);
      break;
    }
    case 'shelter': {
      ctx.fillStyle = 'rgba(20,16,24,0.2)';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.moveTo(x - 30, y + 6); ctx.lineTo(x, y - 44); ctx.lineTo(x + 30, y + 6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath();
      ctx.moveTo(x - 10, y + 6); ctx.lineTo(x, y - 18); ctx.lineTo(x + 10, y + 6);
      ctx.closePath(); ctx.fill();
      // health thread
      const frac = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 22, y - 56, 44, 5);
      ctx.fillStyle = frac > 0.5 ? '#7fbf55' : '#d05a45'; ctx.fillRect(x - 22, y - 56, 44 * frac, 5);
      break;
    }
    case 'fence': {
      box(ctx, x - 18, y - 20, 5, 26, '#7a5230', '#4a3018');
      box(ctx, x + 13, y - 20, 5, 26, '#7a5230', '#4a3018');
      box(ctx, x - 20, y - 14, 40, 5, '#94683c', '#5a3a20');
      box(ctx, x - 20, y - 4, 40, 5, '#94683c', '#5a3a20');
      const frac = Math.max(0, b.hp / b.maxHp);
      if (frac < 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 18, y - 30, 36, 4);
        ctx.fillStyle = '#d05a45'; ctx.fillRect(x - 18, y - 30, 36 * frac, 4);
      }
      break;
    }
    case 'trap': {
      ctx.fillStyle = '#6b665d';
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3a42';
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b9bcc4'; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
        ctx.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11);
        ctx.stroke();
      }
      break;
    }
    default: break;
  }
}

// ---------------- characters ----------------

function drawShadow(ctx, x, y, rx) {
  ctx.fillStyle = 'rgba(16,20,16,0.32)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, rx, rx * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

// A box-built character: legs, body, arms, head, held weapon. Reads at a glance at 32 px tiles.
export function drawBlockFigure(ctx, x, y, opts) {
  const {
    skin = '#e0b088', shirt = '#4f7fbf', pants = '#3a3244', hair = '#3a2a20',
    walk = 0, moving = false, facing = 0, scale = 1, flash = false, hat = null,
    extra = null, hurt = false, swing = 0, weapon = null, block = false,
  } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const bob = moving ? Math.sin(walk * 2) * 1.6 : Math.sin(walk * 0.4) * 0.6;
  const legSwing = moving ? Math.sin(walk) * 5 : 0;
  const facingRight = Math.cos(facing) > 0;
  const scaleX = facingRight ? 1 : -1;

  drawShadow(ctx, 0, 0, 13);

  // Legs
  box(ctx, -8, -14 + Math.max(0, legSwing) * 0.3, 7, 15, pants, 'rgba(0,0,0,0.35)');
  box(ctx, 1, -14 + Math.max(0, -legSwing) * 0.3, 7, 15, pants, 'rgba(0,0,0,0.35)');

  // Back arm (shield side) with shield
  if (block) {
    const bx = scaleX * -12;
    box(ctx, bx - 5, -33 + bob, 8, 18, '#c8a25c', '#8a6a30');
    ctx.fillStyle = '#d9c08a';
    ctx.beginPath(); ctx.arc(bx - 1, -26 + bob, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a30'; ctx.lineWidth = 2; ctx.stroke();
  }

  // Body
  box(ctx, -10, -32 + bob, 20, 20, shirt, 'rgba(0,0,0,0.4)');
  // Belt
  box(ctx, -10, -15 + bob, 20, 4, '#5a3a20');

  // Head
  box(ctx, -8, -48 + bob, 16, 17, skin, 'rgba(70,40,20,0.55)');
  // Hair
  box(ctx, -9, -50 + bob, 18, 7, hair, 'rgba(0,0,0,0.3)');
  // Eyes
  ctx.fillStyle = '#2a2233';
  const eyeOff = facingRight ? 2 : -2;
  ctx.fillRect(-4 + eyeOff, -42 + bob, 2.5, 3);
  ctx.fillRect(2 + eyeOff, -42 + bob, 2.5, 3);

  if (hat === 'crown') {
    ctx.fillStyle = '#f0c040';
    ctx.fillRect(-9, -54 + bob, 18, 5);
    for (let i = 0; i < 3; i++) ctx.fillRect(-8 + i * 7, -58 + bob, 3, 4);
  }
  if (hat === 'hood') {
    ctx.fillStyle = '#3a2a50';
    ctx.beginPath();
    ctx.moveTo(-10, -46 + bob); ctx.lineTo(0, -58 + bob); ctx.lineTo(10, -46 + bob);
    ctx.closePath(); ctx.fill();
  }
  if (hat === 'horn') {
    ctx.fillStyle = '#d8c9a6';
    ctx.fillRect(-11, -54 + bob, 4, 8);
    ctx.fillRect(7, -54 + bob, 4, 8);
  }

  // Front arm and weapon
  const armX = scaleX * 11;
  box(ctx, armX - 4, -32 + bob, 8, 16, shirt, 'rgba(0,0,0,0.35)');
  if (weapon) {
    ctx.save();
    const handX = armX + scaleX * 3;
    const handY = -22 + bob;
    ctx.translate(handX, handY);
    const swingAng = swing > 0 ? (-0.9 + (1 - swing / 0.22) * 2.0) * scaleX : -0.3 * scaleX;
    ctx.rotate(facing + swingAng);
    const len = weapon.len || 26;
    if (weapon.kind === 'axe') {
      ctx.fillStyle = '#6b4a2c'; ctx.fillRect(0, -2, len, 4);
      ctx.fillStyle = weapon.color || '#b9bcc4';
      ctx.beginPath();
      ctx.moveTo(len - 4, -10); ctx.lineTo(len + 8, 0); ctx.lineTo(len - 4, 10);
      ctx.closePath(); ctx.fill();
    } else if (weapon.kind === 'staff') {
      ctx.fillStyle = '#7a5230'; ctx.fillRect(0, -2, len, 4);
      ctx.fillStyle = weapon.color || '#c08cff';
      ctx.shadowBlur = 10; ctx.shadowColor = weapon.color || '#c08cff';
      ctx.beginPath(); ctx.arc(len, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (weapon.kind === 'bow') {
      ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(6, 0, 12, -1.1, 1.1); ctx.stroke();
      ctx.strokeStyle = '#e8dbb0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(10, 10); ctx.stroke();
    } else {
      ctx.fillStyle = '#8a6a42'; ctx.fillRect(0, -2, 8, 4);
      ctx.fillStyle = weapon.color || '#d8d8e0';
      ctx.fillRect(6, -2, len - 4, 4);
      ctx.fillStyle = '#c8a25c'; ctx.fillRect(8, -5, 4, 10);
    }
    ctx.restore();
  }

  if (extra === 'pickaxe') {
    ctx.save();
    ctx.translate(armX * 0.8, -24 + bob);
    ctx.rotate(-0.4 * scaleX);
    ctx.fillStyle = '#7a5230'; ctx.fillRect(0, -1, 22, 3);
    ctx.fillStyle = '#b9bcc4';
    ctx.beginPath(); ctx.moveTo(18, -8); ctx.quadraticCurveTo(28, 0, 18, 8); ctx.lineTo(21, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  if (hurt) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ff6a5a';
    ctx.fillRect(-14, -50 + bob, 28, 44);
    ctx.globalAlpha = 1;
  }
  if (flash) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-12, -52 + bob, 24, 46);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

export function drawPlayer(ctx, p, cam, game) {
  const x = p.x - cam.x, y = p.y - cam.y;
  // A soft gold ring marks the character you control among the villagers.
  const ring = ctx.createRadialGradient(x, y + 2, 2, x, y + 2, 22);
  ring.addColorStop(0, 'rgba(255,215,120,0.28)');
  ring.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.ellipse(x, y + 2, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,150,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(x, y + 3, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
  const race = { human: '#e0b088', elf: '#d8c9a6', beast: '#b98a5c', dwarf: '#c99a72' }[p.race];
  const shirt = { human: '#4f7fbf', elf: '#4a8a62', beast: '#9a4a38', dwarf: '#8a6a3c' }[p.race];
  const weapon = p.equipment.weapon;
  let wobj = null;
  if (weapon) {
    wobj = {
      kind: weapon.wtype === 'staff' ? 'staff' : weapon.wtype === 'bow' ? 'bow' : weapon.wtype === 'axe' ? 'axe' : 'sword',
      color: RARITIES[weapon.rarity] === 'legendary' ? '#ffb44a' : weapon.rarity >= 2 ? '#9fd0ff' : '#d8d8e0',
      len: weapon.wtype === 'spear' ? 40 : 26,
    };
  }
  drawBlockFigure(ctx, x, y, {
    skin: race, shirt, hair: p.race === 'elf' ? '#e8dcb0' : p.race === 'dwarf' ? '#8a5a32' : '#3a2a20',
    walk: p.walkT, moving: p.moving, facing: p.facing, hurt: p.hurtFlash > 0.12,
    swing: p.swingT, weapon: wobj, block: p.blocking,
  });

  // Dash after-image
  if (p.dashT > 0) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#d8c9a6';
    for (let i = 1; i <= 3; i++) {
      ctx.fillRect(x - 8 - Math.cos(p.facing) * i * 10, y - 36 - Math.sin(p.facing) * i * 4, 16, 30);
    }
    ctx.globalAlpha = 1;
  }

  // Weapon rarity glow at the feet
  if (weapon && weapon.rarity >= 2) {
    const col = RARITY_COLORS[weapon.rarity];
    const g = ctx.createRadialGradient(x, y, 2, x, y, 34);
    g.addColorStop(0, col + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
  }
}

export const RARITY_COLORS = ['#b9b9c0', '#6ec46e', '#5aa8e8', '#b073ea', '#ef9a3c', '#e8504a'];

export function drawNpc(ctx, n, cam, game) {
  const x = n.x - cam.x, y = n.y - cam.y;
  drawBlockFigure(ctx, x, y, {
    skin: n.color, shirt: n.accent, hair: '#3a2a20',
    walk: n.anim * 2, moving: false, facing: n.dir,
  });
  // Interaction hint
  const d = Math.hypot(game.player.x - n.x, game.player.y - n.y);
  if (d < 90 && !game.dialogs.open) {
    ctx.fillStyle = 'rgba(28,22,34,0.9)';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    const label = `${n.name} · ${n.role}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillRect(x - w / 2, y - 78, w, 18);
    ctx.strokeStyle = '#c8a25c'; ctx.lineWidth = 1;
    ctx.strokeRect(x - w / 2 + 0.5, y - 77.5, w - 1, 17);
    ctx.fillStyle = '#f2e7cf';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 65);
    ctx.fillStyle = '#e8c46a';
    ctx.fillText('[E]', x, y - 82);
  }
}

export function drawWildlife(ctx, w, cam) {
  const x = w.x - cam.x, y = w.y - cam.y;
  drawShadow(ctx, x, y, w.kind === 'rabbit' ? 8 : 13);
  if (w.kind === 'rabbit') {
    box(ctx, x - 7, y - 12, 14, 11, '#b8a894', '#8a7a66');
    box(ctx, x - 2, y - 20, 7, 8, '#c8b8a4', '#8a7a66');
    box(ctx, x + 3, y - 18, 3, 7, '#d8c8b4');
  } else if (w.kind === 'deer') {
    box(ctx, x - 14, y - 18, 26, 12, '#a87a4a', '#6a4a2a');
    box(ctx, x + 8, y - 28, 10, 12, '#b88a5a', '#6a4a2a');
    ctx.strokeStyle = '#d8c9a6'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, y - 28); ctx.lineTo(x + 12, y - 38);
    ctx.moveTo(x + 12, y - 34); ctx.lineTo(x + 17, y - 40);
    ctx.moveTo(x + 15, y - 30); ctx.lineTo(x + 20, y - 34);
    ctx.stroke();
    ctx.strokeStyle = '#6a4a2a';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 8); ctx.lineTo(x - 10, y + 2);
    ctx.moveTo(x + 6, y - 8); ctx.lineTo(x + 6, y + 2);
    ctx.stroke();
  } else {
    box(ctx, x - 15, y - 20, 30, 16, '#6a5a48', '#3a2e22');
    box(ctx, x + 10, y - 24, 12, 12, '#7a6a56', '#3a2e22');
    ctx.fillStyle = '#d8c9a6';
    ctx.fillRect(x + 19, y - 12, 3, 5);
  }
  if (w.hitFlash > 0) {
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff6a5a';
    ctx.fillRect(x - 16, y - 24, 32, 24); ctx.globalAlpha = 1;
  }
}

export function drawEnemy(ctx, e, cam) {
  const x = e.x - cam.x, y = e.y - cam.y;
  const s = e.typeId;
  const flash = e.hitFlash > 0;
  drawShadow(ctx, x, y, e.radius + 4);
  ctx.save();
  ctx.translate(x, y);
  if (flash) ctx.globalAlpha = 0.85;

  if (s === 'goblin') {
    box(ctx, -9, -26, 18, 20, e.type.color, '#33481f');
    box(ctx, -7, -40, 14, 15, '#8fb45a', '#33481f');
    box(ctx, -12, -36, 5, 8, '#8fb45a');
    box(ctx, 7, -36, 5, 8, '#8fb45a');
    ctx.fillStyle = '#f0e0a0'; ctx.fillRect(-4, -35, 3, 3); ctx.fillRect(2, -35, 3, 3);
    ctx.fillStyle = e.type.accent; ctx.fillRect(-10, -12, 20, 4);
    box(ctx, 8, -22, 4, 16, '#b9bcc4');
  } else if (s === 'spider') {
    ctx.strokeStyle = '#2a2233'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const off = -8 + i * 6;
      ctx.beginPath();
      ctx.moveTo(off, -6); ctx.lineTo(off - 8, 4 + (i % 2) * 4); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(off, -6); ctx.lineTo(off + 8, 4 + (i % 2) * 4); ctx.stroke();
    }
    ctx.fillStyle = e.type.color;
    ctx.beginPath(); ctx.ellipse(0, -12, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2233';
    ctx.beginPath(); ctx.arc(0, -18, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e84a6a';
    ctx.fillRect(-4, -19, 3, 2); ctx.fillRect(2, -19, 3, 2);
  } else if (s === 'wolf') {
    box(ctx, -18, -20, 30, 14, e.type.color, '#1e2430');
    box(ctx, 8, -30, 14, 14, '#4a5568', '#1e2430');
    box(ctx, 12, -36, 4, 8, '#4a5568');
    box(ctx, 18, -34, 4, 6, '#4a5568');
    ctx.fillStyle = e.type.accent; ctx.fillRect(9, -25, 3, 3); ctx.fillRect(16, -25, 3, 3);
    ctx.strokeStyle = '#2a323e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-18, 4); ctx.moveTo(6, -6); ctx.lineTo(8, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, -14); ctx.lineTo(-30, -22); ctx.stroke();
  } else if (s === 'bandit') {
    drawBlockFigure(ctx, 0, 0, {
      skin: '#c89a72', shirt: '#6a5a48', hair: '#2a2018', hood: true,
      walk: e.animT * 6, moving: true, facing: e.facing,
    });
    ctx.save();
    ctx.translate(10, -22);
    ctx.rotate(e.facing);
    ctx.fillStyle = '#c8c8d0'; ctx.fillRect(0, -2, 20, 4);
    ctx.restore();
  } else if (s === 'orc') {
    box(ctx, -13, -34, 26, 28, e.type.color, '#2e3a1c');
    box(ctx, -9, -50, 18, 17, '#6a8a44', '#2e3a1c');
    ctx.fillStyle = '#d8d0a8';
    ctx.fillRect(-7, -40, 3, 5); ctx.fillRect(4, -40, 3, 5);
    ctx.fillStyle = e.type.accent; ctx.fillRect(-11, -18, 22, 5);
    box(ctx, 13, -30, 5, 22, '#7a5230');
    box(ctx, 11, -34, 9, 8, '#b9bcc4');
  } else if (s === 'troll') {
    box(ctx, -15, -38, 30, 32, e.type.color, '#3a3324');
    box(ctx, -10, -55, 20, 18, '#7a7052', '#3a3324');
    ctx.fillStyle = '#9ac06a'; ctx.fillRect(-6, -46, 4, 4); ctx.fillRect(3, -46, 4, 4);
    box(ctx, -22, -32, 8, 24, '#6a6046', '#3a3324');
    box(ctx, 14, -32, 8, 24, '#6a6046', '#3a3324');
  } else if (s === 'dark_elf') {
    drawBlockFigure(ctx, 0, 0, {
      skin: '#b8a8c8', shirt: '#3a2a50', hair: '#1a1020', hat: 'hood',
      walk: e.animT * 6, moving: true, facing: e.facing,
    });
    ctx.save();
    ctx.translate(10, -24);
    ctx.rotate(e.facing);
    ctx.fillStyle = '#5a3a70'; ctx.fillRect(0, -2, 24, 4);
    ctx.fillStyle = '#c05ce0';
    ctx.shadowBlur = 10; ctx.shadowColor = '#c05ce0';
    ctx.beginPath(); ctx.arc(24, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (s === 'ogre' || s === 'ogre_king') {
    const big = s === 'ogre_king' ? 1.5 : 1;
    ctx.scale(big, big);
    box(ctx, -20, -44, 40, 38, e.type.color, '#4a2418');
    box(ctx, -14, -64, 28, 22, '#b06a4a', '#4a2418');
    ctx.fillStyle = '#fff0d8'; ctx.fillRect(-9, -56, 5, 5); ctx.fillRect(5, -56, 5, 5);
    ctx.fillStyle = '#2a1a14'; ctx.fillRect(-7, -46, 15, 4);
    // Belt and club
    ctx.fillStyle = e.type.accent; ctx.fillRect(-20, -22, 40, 6);
    box(ctx, 22, -40, 8, 34, '#5a3a24');
    box(ctx, 18, -52, 16, 16, '#7a5230');
    if (s === 'ogre_king') {
      ctx.fillStyle = '#f0c040';
      ctx.fillRect(-16, -72, 32, 7);
      for (let i = 0; i < 4; i++) ctx.fillRect(-14 + i * 8, -78, 4, 7);
      // Cape
      ctx.fillStyle = '#8a1f2a';
      ctx.beginPath();
      ctx.moveTo(-20, -42); ctx.lineTo(-30, -6); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill();
    }
  }

  ctx.restore();

  // Enemy health bar
  if (e.hp < e.maxHp && !e.boss) {
    const w = e.radius * 2.2;
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(12,10,16,0.75)';
    ctx.fillRect(x - w / 2, y - e.radius - 26, w, 5);
    ctx.fillStyle = frac > 0.55 ? '#c2453f' : frac > 0.25 ? '#d08a3a' : '#e05040';
    ctx.fillRect(x - w / 2 + 1, y - e.radius - 25, (w - 2) * frac, 3);
  }
  if (e.windup > 0) {
    ctx.strokeStyle = '#ff8a5a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, e.radius + 12, -0.6, 0.6);
    ctx.stroke();
  }
}

// ---------------- dungeon ----------------

function drawDungeon(ctx, game, cam) {
  const d = game.dungeon.floorData;
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(d.w - 1, Math.ceil((cam.x + VIEW_W) / TILE));
  const y1 = Math.min(d.h - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  const t = game.time;

  ctx.fillStyle = '#15111a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = Math.floor(tx * TILE - cam.x), sy = Math.floor(ty * TILE - cam.y);
      const n = hash2(tx, ty, 91);
      const v = d.get(tx, ty);
      if (v === 1) {
        ctx.fillStyle = n > 0.5 ? '#6b625a' : '#635b54';
        ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
        // Flagstone seams
        ctx.fillStyle = 'rgba(30,24,28,0.20)';
        ctx.fillRect(sx, sy + TILE - 2, TILE, 2);
        ctx.fillRect(sx + ((tx + ty) % 2 ? 10 : 21), sy, 2, TILE);
        if (n > 0.78) {
          ctx.fillStyle = 'rgba(30,24,28,0.22)';
          ctx.fillRect(sx + 6, sy + 7, 8, 3);
          ctx.fillRect(sx + 18, sy + 20, 6, 3);
        }
        // Moss / old blood flecks
        if (n > 0.93) {
          ctx.fillStyle = 'rgba(120,40,40,0.22)';
          ctx.beginPath(); ctx.arc(sx + 16, sy + 16, 7, 0, Math.PI * 2); ctx.fill();
        }
      } else if (v === 2) {
        ctx.fillStyle = '#3b3442';
        ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
        ctx.fillStyle = '#514859';
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, 7);
        ctx.fillStyle = '#2a2432';
        ctx.fillRect(sx + 2, sy + TILE - 8, TILE - 4, 6);
        ctx.fillStyle = 'rgba(150,110,190,0.10)';
        ctx.fillRect(sx + 6, sy + 12, TILE - 12, 2);
      } else if (v === 3) {
        ctx.fillStyle = '#635b54';
        ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
        ctx.fillStyle = '#4a4050';
        ctx.beginPath(); ctx.arc(sx + 16, sy + 16, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5c5264';
        ctx.beginPath(); ctx.arc(sx + 14, sy + 13, 8, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = n > 0.5 ? '#221d2a' : '#1e1a25';
        ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
        if (n > 0.86) {
          ctx.strokeStyle = 'rgba(10,8,14,0.6)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx + 4, sy + 18); ctx.lineTo(sx + 14, sy + 12); ctx.lineTo(sx + 22, sy + 24);
          ctx.stroke();
        }
      }
    }
  }

  drawDungeonProps(ctx, game, cam, t);

  const drawables = [];
  for (const e of game.enemies) if (!e.dead) drawables.push({ y: e.y, draw: () => drawEnemy(ctx, e, cam) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, cam, game) });
  drawables.sort((a, b) => a.y - b.y);
  for (const dl of drawables) dl.draw();

  // Torch pools on the dungeon floor
  const lightLayer = (x, y, r, col) => {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  ctx.globalCompositeOperation = 'lighter';
  for (const p of d.torchProps || []) {
    lightLayer(p.x - cam.x, p.y - cam.y, 165, 'rgba(255,150,70,0.30)');
  }
  lightLayer(game.player.x - cam.x, game.player.y - cam.y, 250, 'rgba(255,200,140,0.14)');
  if (d.portal) {
    const active = game.gateCharge >= 5;
    lightLayer(d.portal.x - cam.x, d.portal.y - cam.y, 300, active ? 'rgba(190,130,255,0.20)' : 'rgba(140,90,210,0.10)');
  }
  lightLayer(VIEW_W / 2, VIEW_H / 2, 900, 'rgba(120,100,160,0.07)');
  ctx.globalCompositeOperation = 'source-over';

  // A warm ambient wash; the screen-space vignette is applied by the main renderer.
  ctx.fillStyle = 'rgba(255,186,120,0.05)';
  ctx.fillRect(-200, -200, VIEW_W + 400, VIEW_H + 400);
}

function drawDungeonProps(ctx, game, cam, t) {
  const d = game.dungeon.floorData;
  if (!d.torchProps) {
    d.torchProps = [];
    for (const r of d.rooms) {
      d.torchProps.push({ x: (r.x + 0.7) * TILE, y: (r.y + 0.7) * TILE });
      d.torchProps.push({ x: (r.x + r.w - 0.7) * TILE, y: (r.y + r.h - 0.7) * TILE });
    }
  }
  for (const p of d.torchProps) {
    const x = p.x - cam.x, y = p.y - cam.y;
    if (x < -40 || y < -40 || x > VIEW_W + 40 || y > VIEW_H + 40) continue;
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(x - 2, y - 24, 4, 22);
    const flick = 0.7 + 0.3 * Math.sin(t * 10 + p.x);
    ctx.fillStyle = 'rgba(255,150,60,0.9)';
    ctx.beginPath(); ctx.arc(x, y - 28, 5 * flick, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,224,160,0.95)';
    ctx.beginPath(); ctx.arc(x, y - 28, 2.5 * flick, 0, Math.PI * 2); ctx.fill();
  }

  // Entry rune (back to the ruins entrance)
  const rx = d.rune.x - cam.x, ry = d.rune.y - cam.y;
  ctx.fillStyle = 'rgba(90,160,220,0.16)';
  ctx.beginPath(); ctx.arc(rx, ry, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(rx, ry, 24 + Math.sin(t * 2) * 2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#bfe4ff';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RETURN RUNE', rx, ry - 36);

  // The throne hall of floor 25: banners, a throne and old bones.
  if (d.floor === 25) {
    const r = d.rooms[0];
    const wallY = (r.y + 0.35) * TILE - cam.y;
    for (let i = 0; i < 5; i++) {
      const bx = (r.x + 3 + i * 4.5) * TILE - cam.x;
      ctx.fillStyle = '#7a1f2a';
      ctx.beginPath();
      ctx.moveTo(bx - 13, wallY); ctx.lineTo(bx + 13, wallY);
      ctx.lineTo(bx + 10, wallY + 54); ctx.lineTo(bx, wallY + 70); ctx.lineTo(bx - 10, wallY + 54);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c8a25c';
      ctx.fillRect(bx - 13, wallY - 4, 26, 4);
      ctx.fillStyle = 'rgba(240,200,90,0.35)';
      ctx.beginPath(); ctx.arc(bx, wallY + 26, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Carpet leading from the entry to the throne
    ctx.fillStyle = 'rgba(120,30,40,0.55)';
    ctx.fillRect((r.x + 2) * TILE - cam.x, d.portal.y - cam.y - 34, (r.w - 8) * TILE, 68);
    ctx.fillStyle = 'rgba(200,162,92,0.35)';
    ctx.fillRect((r.x + 2) * TILE - cam.x, d.portal.y - cam.y - 34, (r.w - 8) * TILE, 4);
    ctx.fillRect((r.x + 2) * TILE - cam.x, d.portal.y - cam.y + 30, (r.w - 8) * TILE, 4);
    // Braziers flanking the portal
    for (const side of [-1, 1]) {
      const bx = d.portal.x - cam.x + side * 110, by = d.portal.y - cam.y + 40;
      ctx.fillStyle = '#4a4a52';
      ctx.fillRect(bx - 10, by - 16, 20, 18);
      const flick = 0.8 + 0.2 * Math.sin(t * 8 + side);
      ctx.fillStyle = 'rgba(255,140,60,0.9)';
      ctx.beginPath(); ctx.arc(bx, by - 24, 11 * flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.95)';
      ctx.beginPath(); ctx.arc(bx, by - 24, 5 * flick, 0, Math.PI * 2); ctx.fill();
    }
    // Throne behind the portal
    const tx = d.portal.x - cam.x + 24, ty = d.portal.y - cam.y - 78;
    box(ctx, tx - 58, ty - 4, 116, 16, '#6b6558', '#38342c');
    box(ctx, tx - 38, ty - 104, 76, 100, '#5a2a1c', '#2a120a');
    box(ctx, tx - 30, ty - 96, 60, 84, '#7d2030', '#3a0f16');
    ctx.strokeStyle = '#c8a25c';
    ctx.lineWidth = 3;
    ctx.strokeRect(tx - 32, ty - 98, 64, 88);
    // Crown emblem on the backrest
    ctx.fillStyle = '#e8c46a';
    ctx.beginPath();
    ctx.moveTo(tx - 16, ty - 58);
    ctx.lineTo(tx - 16, ty - 74);
    ctx.lineTo(tx - 8, ty - 66);
    ctx.lineTo(tx, ty - 80);
    ctx.lineTo(tx + 8, ty - 66);
    ctx.lineTo(tx + 16, ty - 74);
    ctx.lineTo(tx + 16, ty - 58);
    ctx.closePath();
    ctx.fill();
    // Armrests and seat
    box(ctx, tx - 50, ty - 48, 18, 48, '#5a3a24', '#2a1a10');
    box(ctx, tx + 32, ty - 48, 18, 48, '#5a3a24', '#2a1a10');
    box(ctx, tx - 30, ty - 22, 60, 20, '#8a6a3c', '#4a3018');
    // Old bones and skulls
    ctx.fillStyle = '#d8cfae';
    for (const [ox, oy] of [[-60, 60], [90, 120], [-120, 150], [40, -80]]) {
      const bx = d.portal.x - cam.x + ox, by = d.portal.y - cam.y + oy;
      ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(bx - 5, by, 10, 6);
      ctx.fillStyle = '#2a2233';
      ctx.fillRect(bx - 4, by - 2, 3, 3);
      ctx.fillRect(bx + 1, by - 2, 3, 3);
      ctx.fillStyle = '#d8cfae';
      ctx.fillRect(bx + 12, by + 6, 18, 3);
    }
  }

  // Chest
  if (d.chest) {
    const cx = d.chest.x - cam.x, cy = d.chest.y - cam.y;
    if (!d.chest.opened) {
      box(ctx, cx - 16, cy - 18, 32, 20, '#8a5a2c', '#4a2e14');
      box(ctx, cx - 16, cy - 24, 32, 8, '#a06a34', '#4a2e14');
      ctx.fillStyle = '#f0c040';
      ctx.fillRect(cx - 3, cy - 12, 6, 8);
      const gl = ctx.createRadialGradient(cx, cy - 8, 2, cx, cy - 8, 40);
      gl.addColorStop(0, 'rgba(255,200,80,0.28)');
      gl.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(cx, cy - 8, 40, 0, Math.PI * 2); ctx.fill();
    } else {
      box(ctx, cx - 16, cy - 14, 32, 16, '#6a4220', '#3a220e');
      box(ctx, cx - 16, cy - 26, 32, 8, '#7a5028', '#3a220e');
    }
  }

  // Stairs down, locked or open
  const sx = d.stairs.x - cam.x, sy = d.stairs.y - cam.y;
  ctx.fillStyle = '#1c1620';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 30, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(140,130,150,${0.35 - i * 0.06})`;
    ctx.fillRect(sx - 24 + i * 4, sy - 8 + i * 5, 48 - i * 8, 3);
  }
  if (d.floor === 25) {
    ctx.fillStyle = '#c9a0ff';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE LAST ROOM · 25/25', sx, sy - 28);
  } else if (!d.stairs.opened) {
    // Magical seal across the stair
    const pulse = 0.6 + 0.4 * Math.sin(t * 3);
    ctx.strokeStyle = `rgba(200,160,255,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx - 26, sy - 12); ctx.lineTo(sx + 26, sy + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 26, sy - 12); ctx.lineTo(sx - 26, sy + 12); ctx.stroke();
    ctx.fillStyle = '#d9b6ff';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SEALED · ${d.stairKeyName || ''}`, sx, sy - 28);
  } else {
    ctx.fillStyle = '#9fe0a0';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STAIRS DOWN · E', sx, sy - 28);
  }

  // Return portal on floor 25
  if (d.portal) {
    const px = d.portal.x - cam.x, py = d.portal.y - cam.y;
    const active = game.gateCharge >= 5;
    const glow = active ? 0.8 + 0.2 * Math.sin(t * 3) : 0.25;
    const g = ctx.createRadialGradient(px, py - 30, 4, px, py - 30, 140);
    g.addColorStop(0, `rgba(200,150,255,${0.55 * glow})`);
    g.addColorStop(1, 'rgba(120,60,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py - 30, 140, 0, Math.PI * 2); ctx.fill();
    // Stone arch
    box(ctx, px - 62, py - 130, 22, 130, '#6d6558', '#3c3630');
    box(ctx, px + 40, py - 130, 22, 130, '#6d6558', '#3c3630');
    box(ctx, px - 62, py - 146, 124, 20, '#7b7263', '#3c3630');
    // Field
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(px, py - 62, 40, 62, 0, 0, Math.PI * 2);
    ctx.clip();
    const fg = ctx.createLinearGradient(0, py - 124, 0, py);
    fg.addColorStop(0, active ? '#e8c8ff' : '#5a3a80');
    fg.addColorStop(0.5, active ? '#b06cff' : '#4a2a68');
    fg.addColorStop(1, active ? '#6a2ac0' : '#2a1a3a');
    ctx.fillStyle = fg;
    ctx.fillRect(px - 40, py - 124, 80, 124);
    ctx.fillStyle = `rgba(255,255,255,${0.1 * glow})`;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px - 40, py - 120 + ((t * 30 + i * 34) % 120), 80, 3);
    }
    ctx.restore();
    // Engraved plaque on the arch: short enough to stay inside the lintel.
    ctx.font = 'bold 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = active ? '#f5dfa8' : '#9d937f';
    ctx.fillText('RETURN PORTAL', px, py - 133);
  }
}

// ---------------- weather + light ----------------

export function drawWeather(ctx, game, cam) {
  const w = game.weather;
  if (w.kind === 'rain') {
    ctx.strokeStyle = 'rgba(170,200,230,0.45)';
    ctx.lineWidth = 1.4;
    for (const d of w.drops) {
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y + 12);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(60,80,110,0.10)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (w.kind === 'leaves') {
    for (const l of w.leaves) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.fillStyle = l.color;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else if (w.kind === 'fog') {
    for (const f of w.fog) {
      const g = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.r);
      g.addColorStop(0, 'rgba(200,205,220,0.16)');
      g.addColorStop(1, 'rgba(200,205,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawLighting(ctx, game, cam) {
  const night = game.nightAmount();
  if (night <= 0.01) return;
  game_isNightCached = night > 0.5 ? 1 : 0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(10,8,36,${0.70 * night})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Warm light pools cut through the night.
  ctx.globalCompositeOperation = 'lighter';
  const light = (x, y, r, col) => {
    if (x < -r || y < -r || x > VIEW_W + r || y > VIEW_H + r) return;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const b of game.built) {
    if (!b.light || b.hp <= 0) continue;
    light(b.x - cam.x, b.y - cam.y, b.light * (1 + Math.sin(game.time * 6 + b.t) * 0.04), 'rgba(255,178,90,0.34)');
  }
  // Village lanterns
  if (!game.dungeon.active) {
    for (const b of game.world.buildings) {
      light(b.door.x - cam.x, b.y + b.h - 24 - cam.y, 120, 'rgba(255,190,110,0.16)');
    }
    // The gate throws purple light all night.
    const gx = GATE_TILE.tx * TILE + 16 - cam.x;
    const gy = GATE_TILE.ty * TILE + 60 - cam.y;
    light(gx, gy, 220, `rgba(160,100,255,${0.26 * (game.isNight() ? 1 : 0.4)})`);
  }
  light(game.player.x - cam.x, game.player.y - 20 - cam.y, 120, 'rgba(255,210,150,0.10)');
  ctx.globalCompositeOperation = 'source-over';
}

// ---------------- title art ----------------

export function drawTitleScene(ctx, game, t) {
  const w = VIEW_W, h = VIEW_H;
  // Dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1c1430');
  sky.addColorStop(0.55, '#3a2246');
  sky.addColorStop(1, '#5a3a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Distant hills
  ctx.fillStyle = '#241a2e';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  for (let x = 0; x <= w; x += 40) {
    ctx.lineTo(x, h * 0.62 - Math.sin(x * 0.006 + 1) * 40 - Math.sin(x * 0.013) * 18);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  // Village silhouette with lanterns
  ctx.fillStyle = '#1a1220';
  for (let i = 0; i < 7; i++) {
    const bx = 80 + i * 170, bw = 90 + (i % 3) * 30, bh = 70 + (i % 4) * 26;
    ctx.fillRect(bx, h * 0.78 - bh, bw, bh);
    ctx.beginPath();
    ctx.moveTo(bx - 10, h * 0.78 - bh);
    ctx.lineTo(bx + bw / 2, h * 0.78 - bh - 34);
    ctx.lineTo(bx + bw + 10, h * 0.78 - bh);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,120,0.85)';
    ctx.fillRect(bx + bw * 0.4, h * 0.78 - bh * 0.6, 8, 10);
    ctx.fillStyle = '#1a1220';
  }
  ctx.fillStyle = '#1a2a16';
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  // Foreground glow
  const floorGlow = ctx.createRadialGradient(w * 0.655, h * 0.9, 20, w * 0.655, h * 0.9, 420);
  floorGlow.addColorStop(0, 'rgba(170,110,255,0.30)');
  floorGlow.addColorStop(1, 'rgba(90,40,160,0)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(0, h * 0.6, w, h * 0.4);
  // The gate, large and to the right of the menu
  const gcx = w * 0.655, gcy = h * 0.70;
  drawGateAt(ctx, gcx, gcy, 1.42, 1, t, 1);
  // A small blocky wanderer standing before it, seen from behind
  drawBlockFigure(ctx, gcx, h * 0.885, {
    skin: '#e0b088', shirt: '#4f7fbf', pants: '#3a3244', hair: '#3a2a20',
    walk: 0, moving: false, facing: Math.PI / 2,
  });
  // Drifting motes
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const a = t * 0.3 + i;
    const x = w * 0.655 + Math.sin(a * 0.7 + i) * (180 + (i % 5) * 30);
    const y = h * 0.7 + Math.cos(a * 0.5 + i * 1.7) * (120 + (i % 3) * 20);
    ctx.fillStyle = `rgba(200,160,255,${0.15 + 0.15 * Math.sin(a * 2)})`;
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.globalCompositeOperation = 'source-over';
}
