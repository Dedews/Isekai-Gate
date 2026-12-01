// hud.js — the always-on interface: needs bars, weapon and hotbar, Upe wallet, level bar,
// quest tracker, day/night clock with the gate charge and dawn countdown, and the minimap.

import {
  VIEW_W, VIEW_H, ITEMS, RARITIES, PALETTE, RARITY, WEAPON_TYPES, TILE,
  WORLD_W, WORLD_H, DAY_LEN, CYCLE,
} from './config.js';
import { RUINS_ENTRANCE, GATE_POS as GATE_TILE } from './world.js';
import { money } from './village.js';
import { RARITY_COLORS } from './render.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const text = (ctx, str, x, y, size = 12, color = PALETTE.text, align = 'left', bold = false) => {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
};

export function panel(ctx, x, y, w, h, opts = {}) {
  ctx.fillStyle = opts.fill || 'rgba(24,19,29,0.90)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = opts.edge || 'rgba(200,162,92,0.55)';
  ctx.lineWidth = opts.lw || 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (opts.inner) {
    ctx.strokeStyle = 'rgba(200,162,92,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
  }
}

// ---------- item icons drawn from code ----------

export function drawIcon(ctx, id, x, y, s = 22, glow = false) {
  const def = ITEMS[id];
  if (!def) return;
  const cx = x + s / 2, cy = y + s / 2;
  ctx.save();
  if (glow) {
    ctx.shadowBlur = 10;
    ctx.shadowColor = def.rarity !== undefined ? RARITY_COLORS[def.rarity] : '#c8a25c';
  }
  switch (def.icon) {
    case 'wood':
      ctx.fillStyle = '#8a5a30'; ctx.fillRect(x + 2, y + s * 0.32, s - 4, s * 0.3);
      ctx.fillStyle = '#b8814a'; ctx.fillRect(x + 2, y + s * 0.32, s - 4, s * 0.12);
      ctx.fillStyle = '#6a4224';
      ctx.beginPath(); ctx.ellipse(x + s * 0.22, cy, s * 0.11, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'stone':
      ctx.fillStyle = '#8d877c';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.2, y + s * 0.75); ctx.lineTo(x + s * 0.28, y + s * 0.35);
      ctx.lineTo(x + s * 0.62, y + s * 0.24); ctx.lineTo(x + s * 0.82, y + s * 0.55);
      ctx.lineTo(x + s * 0.7, y + s * 0.78); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a9a397';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.28, y + s * 0.35); ctx.lineTo(x + s * 0.62, y + s * 0.24);
      ctx.lineTo(x + s * 0.66, y + s * 0.44); ctx.lineTo(x + s * 0.36, y + s * 0.5);
      ctx.closePath(); ctx.fill();
      break;
    case 'ore':
      ctx.fillStyle = '#6a665e';
      ctx.beginPath(); ctx.ellipse(cx, cy + 1, s * 0.3, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.color || '#b9bcc4';
      ctx.fillRect(x + s * 0.3, y + s * 0.34, s * 0.16, s * 0.16);
      ctx.fillRect(x + s * 0.52, y + s * 0.46, s * 0.14, s * 0.14);
      ctx.fillRect(x + s * 0.4, y + s * 0.58, s * 0.1, s * 0.1);
      break;
    case 'crystal':
    case 'bigcrystal': {
      const big = def.icon === 'bigcrystal';
      const k = big ? 1 : 0.72;
      ctx.fillStyle = '#7a4ac0';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.42 * k); ctx.lineTo(cx + s * 0.2 * k, cy - s * 0.05 * k);
      ctx.lineTo(cx + s * 0.12 * k, cy + s * 0.36 * k); ctx.lineTo(cx - s * 0.14 * k, cy + s * 0.32 * k);
      ctx.lineTo(cx - s * 0.2 * k, cy - s * 0.08 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9a0ff';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.42 * k); ctx.lineTo(cx + s * 0.09 * k, cy - s * 0.02 * k);
      ctx.lineTo(cx - s * 0.02 * k, cy + s * 0.06 * k); ctx.closePath(); ctx.fill();
      if (big) {
        ctx.fillStyle = '#9a6ae0';
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.24, cy - s * 0.02); ctx.lineTo(cx - s * 0.34, cy + s * 0.3);
        ctx.lineTo(cx - s * 0.16, cy + s * 0.34); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'fruit':
      ctx.fillStyle = '#4f8a4a';
      ctx.beginPath(); ctx.arc(x + s * 0.62, y + s * 0.3, s * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cf4a3a';
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.08, s * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a72';
      ctx.beginPath(); ctx.arc(cx - s * 0.08, cy - s * 0.02, s * 0.08, 0, Math.PI * 2); ctx.fill();
      break;
    case 'herb':
      ctx.strokeStyle = '#6a9a4a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, y + s * 0.82); ctx.lineTo(cx, y + s * 0.3); ctx.stroke();
      ctx.fillStyle = '#8fbf5a';
      ctx.beginPath(); ctx.ellipse(cx - s * 0.14, cy, s * 0.14, s * 0.09, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + s * 0.14, cy - s * 0.1, s * 0.14, s * 0.09, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9d878';
      ctx.beginPath(); ctx.arc(cx, y + s * 0.26, s * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    case 'meat':
      ctx.fillStyle = '#b8503f';
      ctx.beginPath(); ctx.ellipse(cx, cy + 1, s * 0.3, s * 0.22, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8d0b0';
      ctx.fillRect(x + s * 0.62, y + s * 0.58, s * 0.14, s * 0.1);
      break;
    case 'hide':
      ctx.fillStyle = '#a88050';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y + s * 0.3); ctx.lineTo(x + s * 0.7, y + s * 0.24);
      ctx.lineTo(x + s * 0.76, y + s * 0.62); ctx.lineTo(x + s * 0.36, y + s * 0.74);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c8a878';
      ctx.fillRect(x + s * 0.34, y + s * 0.42, s * 0.24, s * 0.12);
      break;
    case 'water':
      ctx.fillStyle = '#3a7ab0';
      ctx.fillRect(x + s * 0.34, y + s * 0.3, s * 0.32, s * 0.46);
      ctx.fillStyle = '#6ab0e0';
      ctx.fillRect(x + s * 0.38, y + s * 0.44, s * 0.24, s * 0.28);
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(x + s * 0.42, y + s * 0.2, s * 0.16, s * 0.12);
      break;
    case 'coal':
      ctx.fillStyle = '#3a3a42';
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.26, s * 0.2, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a5a66';
      ctx.fillRect(cx - s * 0.1, cy - s * 0.08, s * 0.12, s * 0.08);
      break;
    case 'potion': {
      ctx.fillStyle = 'rgba(220,230,240,0.35)';
      ctx.fillRect(x + s * 0.38, y + s * 0.18, s * 0.24, s * 0.2);
      ctx.fillStyle = def.tint || '#d3403a';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.3, y + s * 0.8);
      ctx.lineTo(x + s * 0.3, y + s * 0.5);
      ctx.lineTo(x + s * 0.4, y + s * 0.38);
      ctx.lineTo(x + s * 0.6, y + s * 0.38);
      ctx.lineTo(x + s * 0.7, y + s * 0.5);
      ctx.lineTo(x + s * 0.7, y + s * 0.8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + s * 0.36, y + s * 0.55, s * 0.08, s * 0.18);
      break;
    }
    case 'key': {
      const col = RARITY_COLORS[def.rarity ?? 0];
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx - s * 0.18, cy - s * 0.1, s * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.02, cy + s * 0.02); ctx.lineTo(cx + s * 0.3, cy + s * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.2, cy + s * 0.2); ctx.lineTo(cx + s * 0.3, cy + s * 0.1); ctx.stroke();
      break;
    }
    case 'axe':
    case 'pick':
      ctx.fillStyle = '#7a5230'; ctx.fillRect(x + s * 0.22, y + s * 0.2, s * 0.1, s * 0.66);
      ctx.fillStyle = '#b9bcc4';
      if (def.icon === 'axe') {
        ctx.beginPath();
        ctx.moveTo(x + s * 0.3, y + s * 0.24); ctx.lineTo(x + s * 0.78, y + s * 0.3);
        ctx.lineTo(x + s * 0.72, y + s * 0.56); ctx.lineTo(x + s * 0.3, y + s * 0.44);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x + s * 0.16, y + s * 0.42); ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.06, x + s * 0.84, y + s * 0.4);
        ctx.lineTo(x + s * 0.78, y + s * 0.5); ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.24, x + s * 0.22, y + s * 0.52);
        ctx.closePath(); ctx.fill();
      }
      break;
    case 'torch':
      ctx.fillStyle = '#7a5230'; ctx.fillRect(x + s * 0.44, y + s * 0.4, s * 0.12, s * 0.44);
      ctx.fillStyle = '#ff9a3a';
      ctx.beginPath(); ctx.arc(cx, y + s * 0.34, s * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath(); ctx.arc(cx, y + s * 0.32, s * 0.08, 0, Math.PI * 2); ctx.fill();
      break;
    case 'fire':
      ctx.fillStyle = '#6a4a2c';
      ctx.fillRect(x + s * 0.2, y + s * 0.7, s * 0.6, s * 0.1);
      ctx.fillStyle = '#ff8a3a';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.2, y + s * 0.72); ctx.lineTo(cx, y + s * 0.2); ctx.lineTo(cx + s * 0.2, y + s * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.1, y + s * 0.72); ctx.lineTo(cx + s * 0.02, y + s * 0.4); ctx.lineTo(cx + s * 0.1, y + s * 0.72);
      ctx.closePath(); ctx.fill();
      break;
    case 'bench':
      ctx.fillStyle = '#8a5a30'; ctx.fillRect(x + s * 0.16, y + s * 0.5, s * 0.68, s * 0.1);
      ctx.fillRect(x + s * 0.22, y + s * 0.6, s * 0.1, s * 0.24);
      ctx.fillRect(x + s * 0.68, y + s * 0.6, s * 0.1, s * 0.24);
      ctx.fillStyle = '#b9bcc4'; ctx.fillRect(x + s * 0.46, y + s * 0.3, s * 0.1, s * 0.2);
      ctx.fillRect(x + s * 0.38, y + s * 0.28, s * 0.26, s * 0.08);
      break;
    case 'tent':
      ctx.fillStyle = '#a88050';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.14, y + s * 0.8); ctx.lineTo(cx, y + s * 0.18);
      ctx.lineTo(x + s * 0.86, y + s * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3018';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.12, y + s * 0.8); ctx.lineTo(cx, y + s * 0.46);
      ctx.lineTo(cx + s * 0.12, y + s * 0.8); ctx.closePath(); ctx.fill();
      break;
    case 'fence':
      ctx.fillStyle = '#8a5a30';
      ctx.fillRect(x + s * 0.24, y + s * 0.24, s * 0.08, s * 0.56);
      ctx.fillRect(x + s * 0.68, y + s * 0.24, s * 0.08, s * 0.56);
      ctx.fillRect(x + s * 0.18, y + s * 0.36, s * 0.64, s * 0.08);
      ctx.fillRect(x + s * 0.18, y + s * 0.56, s * 0.64, s * 0.08);
      break;
    case 'trap':
      ctx.strokeStyle = '#c8c8d0'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.moveTo(cx + Math.cos(a) * s * 0.1, cy + Math.sin(a) * s * 0.1);
        ctx.lineTo(cx + Math.cos(a) * s * 0.3, cy + Math.sin(a) * s * 0.3);
      }
      ctx.stroke();
      ctx.fillStyle = '#6b665d';
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.12, 0, Math.PI * 2); ctx.fill();
      break;
    case 'ear':
      ctx.fillStyle = '#8fb45a';
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.16, s * 0.26, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c24a3a';
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.04, s * 0.06, 0, Math.PI * 2); ctx.fill();
      break;
    case 'gel':
      ctx.fillStyle = 'rgba(140,220,140,0.75)';
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.06, s * 0.26, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d8ffd8';
      ctx.beginPath(); ctx.arc(cx - s * 0.08, cy - s * 0.04, s * 0.06, 0, Math.PI * 2); ctx.fill();
      break;
    case 'tusk':
      ctx.fillStyle = '#e8e0c0';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.14, y + s * 0.72); ctx.quadraticCurveTo(cx + s * 0.06, y + s * 0.4, cx + s * 0.24, y + s * 0.24);
      ctx.lineTo(cx + s * 0.16, y + s * 0.5); ctx.lineTo(cx + s * 0.02, y + s * 0.78);
      ctx.closePath(); ctx.fill();
      break;
    case 'essence':
      ctx.fillStyle = '#a05ce0';
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0c0ff';
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    case 'core':
      ctx.fillStyle = '#c9a0ff';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(cx + Math.cos(a) * s * 0.28, cy + Math.sin(a) * s * 0.28);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a2a70';
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    case 'heart':
      ctx.fillStyle = '#c2453f';
      ctx.beginPath(); ctx.arc(cx - s * 0.1, cy - s * 0.04, s * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + s * 0.1, cy - s * 0.04, s * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.23, cy); ctx.lineTo(cx, cy + s * 0.26); ctx.lineTo(cx + s * 0.23, cy);
      ctx.closePath(); ctx.fill();
      break;
    case 'crown':
      ctx.fillStyle = '#f0c040';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.3, y + s * 0.7); ctx.lineTo(cx - s * 0.28, y + s * 0.34);
      ctx.lineTo(cx - s * 0.12, y + s * 0.5); ctx.lineTo(cx, y + s * 0.26);
      ctx.lineTo(cx + s * 0.12, y + s * 0.5); ctx.lineTo(cx + s * 0.28, y + s * 0.34);
      ctx.lineTo(cx + s * 0.3, y + s * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8504a';
      ctx.fillRect(cx - s * 0.05, y + s * 0.56, s * 0.1, s * 0.08);
      break;
    default:
      ctx.fillStyle = '#c8a25c';
      ctx.fillRect(x + s * 0.24, y + s * 0.24, s * 0.52, s * 0.52);
  }
  ctx.restore();
}

// ---------- bars ----------

function statBar(ctx, x, y, w, frac, color, label, value, icon) {
  const h = 12;
  ctx.fillStyle = 'rgba(10,8,14,0.75)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, frac))), h - 2);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, frac))), 2);
  ctx.strokeStyle = 'rgba(200,162,92,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  // Segment ticks every 25%
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 1; i < 4; i++) ctx.fillRect(x + (w * i) / 4, y + 1, 1, h - 2);
  text(ctx, label, x + 4, y + 10, 9, 'rgba(242,231,207,0.9)', 'left', true);
  text(ctx, value, x + w - 4, y + 10, 9, '#ffffff', 'right', true);
  if (icon) drawIcon(ctx, icon, x - 2, y - 1, 14);
}

// ---------- minimap ----------

export function buildMinimap(world) {
  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext('2d');
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      g.fillStyle = world.tileColor(world.tile(x, y));
      g.fillRect(x, y, 1, 1);
    }
  }
  // Roads stand out
  g.globalAlpha = 0.5;
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (world.tile(x, y) === 2) { g.fillStyle = '#d8c9a6'; g.fillRect(x, y, 1, 1); }
    }
  }
  g.globalAlpha = 1;
  return c;
}

function drawPlayerArrow(ctx, px, py, facing) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(facing + Math.PI / 2);
  ctx.fillStyle = 'rgba(255,240,180,0.35)';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -7); ctx.lineTo(5, 5.5); ctx.lineTo(0, 2.5); ctx.lineTo(-5, 5.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1c1622'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

function drawDungeonMini(ctx, game, x, y, size) {
  const d = game.dungeon.floorData;
  const cw = size / d.w, ch = size / d.h;
  ctx.fillStyle = '#100d16';
  ctx.fillRect(x, y, size, size);
  for (let ty = 0; ty < d.h; ty++) {
    for (let tx = 0; tx < d.w; tx++) {
      const v = d.get(tx, ty);
      if (v === 0) continue;
      ctx.fillStyle = v === 1 ? '#6b625a' : '#3b3442';
      ctx.fillRect(x + tx * cw, y + ty * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }
  const mark = (wx, wy, col, r = 3.5) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + (wx / TILE) * cw, y + (wy / TILE) * ch, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1; ctx.stroke();
  };
  if (d.chest && !d.chest.opened) mark(d.chest.x, d.chest.y, '#f0c040', 4);
  mark(d.rune.x, d.rune.y, '#6ab0e0', 3);
  mark(d.stairs.x, d.stairs.y, d.stairs.opened ? '#9fe0a0' : '#c9a0ff', 4);
  if (d.portal) mark(d.portal.x, d.portal.y, '#d9b6ff', 5);
  for (const e of game.enemies) {
    if (e.dead) continue;
    mark(e.x, e.y, e.boss ? '#ff4a3a' : '#e05a4a', e.boss ? 5 : 2.6);
  }
  drawPlayerArrow(ctx, x + (game.player.x / TILE) * cw, y + (game.player.y / TILE) * ch, game.player.facing);
}

function drawMinimap(ctx, game) {
  const size = 176;
  const x = VIEW_W - size - 18, y = 16;
  panel(ctx, x - 4, y + 18, size + 8, size + 34, { inner: true });
  text(ctx, game.dungeon.active ? `RUINS FLOOR ${game.dungeon.floor}` : 'DESA ARUNIKA', x + 2, y + 14, 11, PALETTE.gold, 'left', true);
  text(ctx, 'MAP · M', x + size - 2, y + 14, 9, PALETTE.textDim, 'right');

  ctx.save();
  ctx.fillStyle = '#0e0c14';
  ctx.fillRect(x, y + 22, size, size);

  if (game.dungeon.active) {
    drawDungeonMini(ctx, game, x, y + 22, size);
  } else {
    const scale = size / WORLD_W;
    ctx.drawImage(game.minimapCanvas, x, y + 22, size, size);

    // Ruins / gate markers
    const dot = (tx, ty, col, r = 3) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x + tx * scale, y + 22 + ty * scale, r, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(RUINS_ENTRANCE.tx, RUINS_ENTRANCE.ty, '#d9b6ff', 4);
    dot(GATE_TILE.tx, GATE_TILE.ty, '#a468ff', 4);
    dot(80, 78, '#e8c46a', 3);
    dot(80, 122, '#5aa8e8', 3);

    // Enemies within a readable distance
    for (const e of game.enemies) {
      if (e.dead) continue;
      const ex = x + (e.x / TILE) * scale, ey = y + 22 + (e.y / TILE) * scale;
      ctx.fillStyle = e.boss ? '#ff4a3a' : e.typeId === 'wolf' ? '#8fb0e0' : '#e05a4a';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    }
    // Built fires
    for (const b of game.built) {
      if (!b.heat) continue;
      dot(b.x / TILE, b.y / TILE, '#ffb44a', 1.6);
    }
    drawPlayerArrow(ctx, x + (game.player.x / TILE) * scale, y + 22 + (game.player.y / TILE) * scale, game.player.facing);
  }
  ctx.restore();

  // Region label + coordinates
  const region = game.dungeon.active ? game.dungeon.floorData.name : game.world.regionName(game.player.x / TILE, game.player.y / TILE);
  text(ctx, region, x + 2, y + size + 42, 11, PALETTE.text, 'left', true);
  text(ctx, `${Math.floor(game.player.x / TILE)}, ${Math.floor(game.player.y / TILE)}`, x + size - 2, y + size + 42, 10, PALETTE.textDim, 'right');

  // Region compass
  text(ctx, 'N', x + size / 2, y + 30, 9, 'rgba(242,231,207,0.5)', 'center', true);
  text(ctx, 'W', x + 5, y + 22 + size / 2, 9, 'rgba(242,231,207,0.5)', 'left', true);
  text(ctx, 'E', x + size - 5, y + 22 + size / 2, 9, 'rgba(242,231,207,0.5)', 'right', true);
  text(ctx, 'S', x + size / 2, y + 22 + size - 4, 9, 'rgba(242,231,207,0.5)', 'center', true);
}

// ---------- clock ----------

function drawClockPanel(ctx, game) {
  const x = 18, y = 16, w = 306, h = 104;
  panel(ctx, x, y, w, h, { inner: true });
  const night = game.isNight();
  const frac = (game.time % CYCLE) / CYCLE;

  // Sun / moon disc
  const cx = x + 30, cy = y + 34, r = 17;
  ctx.fillStyle = night ? '#c8d0e8' : '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(24,19,29,0.94)';
    ctx.beginPath(); ctx.arc(cx + 7, cy - 5, r - 2, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,240,180,0.6)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + game.time * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4));
      ctx.lineTo(cx + Math.cos(a) * (r + 8), cy + Math.sin(a) * (r + 8));
      ctx.stroke();
    }
  }

  text(ctx, `DAY ${game.day}`, x + 56, y + 26, 16, PALETTE.gold, 'left', true);
  const phase = night ? 'NIGHT' : 'DAYLIGHT';
  text(ctx, phase, x + 56, y + 42, 11, night ? '#b09aff' : '#ffe0a0', 'left', true);
  const clock = game.clockString();
  text(ctx, clock, x + w - 12, y + 26, 18, PALETTE.text, 'right', true);
  const left = night ? game.nightRemaining() : game.dayRemaining();
  text(ctx, night ? `dawn in ${Math.ceil(left)}s` : `dusk in ${Math.ceil(left)}s`, x + w - 12, y + 42, 10, PALETTE.textDim, 'right');

  // Gate charge pips
  text(ctx, 'GATE CHARGING', x + 12, y + 62, 9, PALETTE.textDim, 'left', true);
  for (let i = 0; i < 5; i++) {
    const px = x + 108 + i * 22;
    const filled = i < game.gateCharge;
    ctx.fillStyle = filled ? '#a468ff' : 'rgba(120,100,140,0.3)';
    ctx.fillRect(px, y + 54, 16, 10);
    if (filled) {
      ctx.fillStyle = 'rgba(230,210,255,0.8)';
      ctx.fillRect(px + 2, y + 56, 3, 6);
    }
    ctx.strokeStyle = 'rgba(200,162,92,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, y + 54.5, 15, 9);
  }
  text(ctx, `${game.gateCharge}/5`, x + w - 12, y + 63, 11, '#d9b6ff', 'right', true);

  // Live countdown to the hard deadline
  const dl = Math.max(0, game.deadlineRemaining());
  text(ctx, `GATE CLOSES (DAWN DAY 6) IN ${Math.floor(dl / 60)}:${String(Math.floor(dl % 60)).padStart(2, '0')}`, x + 12, y + 82, 10, dl < 90 ? '#ff8a7a' : PALETTE.textDim, 'left', true);
  // Day/night strip
  const sw = w - 24;
  const dayFrac = DAY_LEN / CYCLE;
  ctx.fillStyle = 'rgba(255,209,102,0.55)';
  ctx.fillRect(x + 12, y + 90, sw * dayFrac, 6);
  ctx.fillStyle = 'rgba(120,90,220,0.6)';
  ctx.fillRect(x + 12 + sw * dayFrac, y + 90, sw * (1 - dayFrac), 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 12 + sw * frac - 1, y + 88, 2, 10);
}

// ---------- needs + hotbar + wallet ----------

function drawNeeds(ctx, game) {
  const p = game.player;
  const x = 18, y = VIEW_H - 172, w = 268, h = 154;
  panel(ctx, x, y, w, h, { inner: true });
  text(ctx, `${p.name.toUpperCase()}  ·  LV ${p.level}`, x + 10, y + 18, 11, PALETTE.gold, 'left', true);
  text(ctx, `${p.race.toUpperCase()}`, x + w - 10, y + 18, 10, PALETTE.textDim, 'right');

  const bx = x + 10, bw = w - 20;
  let by = y + 26;
  statBar(ctx, bx, by, bw, p.hp / p.maxHp, '#c2453f', 'HEALTH', `${Math.ceil(p.hp)}/${p.maxHp}`, 'potion_hp_s');
  by += 18;
  statBar(ctx, bx, by, bw, p.hunger / 100, '#d58a3a', 'HUNGER', `${Math.round(p.hunger)}%`, 'meat');
  by += 18;
  statBar(ctx, bx, by, bw, p.thirst / 100, '#4a9ad4', 'THIRST', `${Math.round(p.thirst)}%`, 'water_flask');
  by += 18;
  statBar(ctx, bx, by, bw, p.stamina / p.maxStamina, '#7fbf55', 'STAMINA', `${Math.round(p.stamina)}`, null);
  by += 18;
  statBar(ctx, bx, by, bw, p.warmth / 100, '#d4683c', 'WARMTH', `${Math.round(p.warmth)}%`, 'torch');
  by += 18;
  statBar(ctx, bx, by, bw, p.rest / 100, '#8f7fd4', 'SLEEP', `${Math.round(p.rest)}%`, 'tent');

  // Status chips
  const chips = [];
  if (p.effects.speed > 0) chips.push(['SPEED', '#5fc8d8', p.effects.speed]);
  if (p.effects.strength > 0) chips.push(['STR', '#e08a3a', p.effects.strength]);
  if (p.effects.fire > 0) chips.push(['FIRE RES', '#e05a2a', p.effects.fire]);
  if (p.effects.poison > 0) chips.push(['POISON', '#a05ce0', p.effects.poison]);
  if (p.blocking) chips.push(['BLOCK', '#9fd0ff', 99]);
  let chipX = x + 10;
  for (const [label, col, tleft] of chips.slice(0, 4)) {
    const cw = ctx.measureText(label).width + 26;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(chipX, y + h - 17, cw, 13);
    ctx.fillStyle = col;
    ctx.fillRect(chipX, y + h - 17, 3, 13);
    text(ctx, label, chipX + 6, y + h - 7, 8, col, 'left', true);
    if (tleft < 90) text(ctx, `${Math.ceil(tleft)}s`, chipX + cw - 4, y + h - 7, 8, PALETTE.textDim, 'right');
    chipX += cw + 5;
  }
}

function drawHotbar(ctx, game) {
  const p = game.player;
  const slots = 6;
  const sw = 54, gap = 6;
  const totalW = slots * sw + (slots - 1) * gap + 96;
  const x0 = VIEW_W / 2 - totalW / 2;
  const y = VIEW_H - 78;

  // Weapon slot
  panel(ctx, x0, y, 78, 66, { edge: RARITY_COLORS[p.equipment.weapon?.rarity ?? 0] });
  if (p.equipment.weapon) {
    const w = p.equipment.weapon;
    drawIcon(ctx, w.wtype === 'axe' ? 'axe_0' : w.wtype === 'bow' ? 'axe_0' : w.wtype === 'staff' ? 'pick_0' : 'pick_0', x0 + 26, y + 8, 26, true);
    text(ctx, WEAPON_TYPES[w.wtype].name.toUpperCase(), x0 + 39, y + 52, 9, RARITY_COLORS[w.rarity], 'center', true);
    text(ctx, `${w.dmg} DMG`, x0 + 39, y + 62, 9, PALETTE.textDim, 'center');
  }
  // Re-draw a proper weapon silhouette over the generic icon
  if (p.equipment.weapon) {
    const w = p.equipment.weapon;
    ctx.save();
    ctx.translate(x0 + 39, y + 30);
    ctx.rotate(-0.7);
    ctx.fillStyle = RARITY_COLORS[w.rarity];
    if (w.wtype === 'bow') {
      ctx.strokeStyle = RARITY_COLORS[w.rarity]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 16, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = '#e8dbb0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(6, -15); ctx.lineTo(6, 15); ctx.stroke();
    } else if (w.wtype === 'staff') {
      ctx.fillStyle = '#7a5230'; ctx.fillRect(-16, -2, 32, 4);
      ctx.fillStyle = RARITY_COLORS[w.rarity];
      ctx.beginPath(); ctx.arc(16, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#8a6a42'; ctx.fillRect(-14, -2, 10, 4);
      ctx.fillStyle = RARITY_COLORS[w.rarity]; ctx.fillRect(-4, -2.5, 22, 5);
      ctx.fillStyle = '#c8a25c'; ctx.fillRect(-6, -6, 4, 12);
    }
    ctx.restore();
  }

  // Consumable slots
  for (let i = 0; i < slots; i++) {
    const x = x0 + 84 + i * (sw + gap);
    const id = p.hotbar[i];
    const count = id ? p.countItem(id) : 0;
    panel(ctx, x, y, sw, 66, { edge: id ? 'rgba(200,162,92,0.8)' : 'rgba(120,110,95,0.35)' });
    text(ctx, `${i + 1}`, x + 5, y + 13, 10, PALETTE.textDim, 'left', true);
    if (id && count > 0) {
      drawIcon(ctx, id, x + 8, y + 16, 30);
      text(ctx, `${count}`, x + sw - 6, y + 58, 13, '#ffffff', 'right', true);
      const name = ITEMS[id].name.replace('Potion', '').trim();
      text(ctx, name.slice(0, 11), x + sw / 2, y + 63, 8, PALETTE.textDim, 'center');
    } else {
      text(ctx, '—', x + sw / 2, y + 42, 14, 'rgba(200,190,170,0.25)', 'center');
    }
  }
}

function drawWallet(ctx, game) {
  const p = game.player;
  const w = 208, h = 96;
  const x = VIEW_W - w - 18, y = VIEW_H - h - 16;
  panel(ctx, x, y, w, h, { inner: true });
  text(ctx, 'UPE WALLET', x + 10, y + 17, 10, PALETTE.gold, 'left', true);
  const g = Math.floor(p.bronze / 10000), s = Math.floor((p.bronze % 10000) / 100), b = p.bronze % 100;
  const coin = (cx, cy, r, col, inner) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = inner;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  coin(x + 22, y + 38, 8, '#e8c46a', '#f6e0a0');
  coin(x + 90, y + 38, 7, '#c8cdd6', '#e8ecf2');
  coin(x + 150, y + 38, 6, '#c88a52', '#e0a878');
  text(ctx, `${g}`, x + 34, y + 43, 15, '#f6e0a0', 'left', true);
  text(ctx, `G`, x + 34 + ctx.measureText(`${g}`).width + 4, y + 43, 10, PALETTE.textDim, 'left');
  text(ctx, `${s}`, x + 101, y + 43, 14, '#e8ecf2', 'left', true);
  text(ctx, `${b}`, x + 160, y + 43, 13, '#e0a878', 'left', true);
  text(ctx, `${g}G ${s}S ${b}B`, x + w - 10, y + 62, 10, PALETTE.textDim, 'right');

  // XP bar
  const need = p.xpToNext();
  text(ctx, 'XP', x + 10, y + 80, 9, PALETTE.textDim, 'left', true);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x + 28, y + 72, w - 100, 9);
  ctx.fillStyle = '#e8c46a';
  ctx.fillRect(x + 29, y + 73, (w - 102) * Math.min(1, p.xp / need), 7);
  text(ctx, `${p.xp}/${need}`, x + w - 10, y + 81, 9, PALETTE.text, 'right', true);

  // Active effects row
  text(ctx, `DEF ${p.defense()}`, x + 10, y + 92, 9, '#9fd0ff', 'left', true);
  text(ctx, `CRIT ${Math.round((0.05 + p.equipBonus().crit + (RARITY[RARITIES[p.equipment.weapon?.rarity ?? 0]]?.crit || 0)) * 100)}%`, x + 70, y + 92, 9, '#ffcf8a', 'left', true);
  text(ctx, `KILLS ${game.stats.kills}`, x + w - 10, y + 92, 9, PALETTE.textDim, 'right');
}

function drawQuestTracker(ctx, game) {
  const list = [];
  if (game.gateCharge >= 5) list.push(['Return through the portal on floor 25', '#a468ff', true]);
  if (game.dungeon.active) {
    list.push([`Clear floor ${game.dungeon.floor}, open the sealed stair`, '#e8c46a', false]);
  } else if (game.dungeon.maxFloor < 25) {
    list.push([`Descend the Ancient Ruins (deepest: ${game.dungeon.maxFloor}/25)`, '#e8c46a', false]);
  } else {
    list.push(['Slay the Ogre King on floor 25', '#e8c46a', false]);
  }
  const quest = game.activeQuest();
  if (quest) {
    const prog = game.questProgressOf(quest);
    list.push([`${quest.text} (${Math.min(prog, quest.target)}/${quest.target})`, '#9fd0ff', false]);
  }
  list.push([`Survive the night raids (${game.nightsSurvived} cleared)`, '#d09aa0', false]);

  const w = 286;
  const h = 22 + list.length * 30;
  const x = VIEW_W - w - 18, y = VIEW_H - 112 - h - 12;
  panel(ctx, x, y, w, h, { inner: true });
  text(ctx, 'ACTIVE QUESTS', x + 10, y + 17, 10, PALETTE.gold, 'left', true);
  list.forEach(([label, col, done], i) => {
    const ly = y + 34 + i * 30;
    ctx.fillStyle = col;
    ctx.fillRect(x + 10, ly - 8, 4, 18);
    text(ctx, label, x + 20, ly + 4, 10.5, done ? '#d9b6ff' : PALETTE.text, 'left');
  });
}

function drawFloorBadge(ctx, game) {
  if (!game.dungeon.active) return;
  const w = 250, h = 46;
  const x = VIEW_W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, h, { edge: 'rgba(160,110,220,0.8)' });
  text(ctx, `FLOOR ${game.dungeon.floor}/25`, x + w / 2, y + 22, 17, '#d9b6ff', 'center', true);
  text(ctx, game.dungeon.floorData.name, x + w / 2, y + 37, 10, PALETTE.textDim, 'center');
  // Depth rail
  for (let i = 1; i <= 25; i++) {
    const px = x + 8 + (i - 1) * ((w - 16) / 25);
    ctx.fillStyle = i <= game.dungeon.floor ? '#a468ff' : 'rgba(150,140,170,0.22)';
    ctx.fillRect(px, y + 42, (w - 16) / 25 - 1.5, 2.5);
  }
}

function drawBossBar(ctx, game) {
  const boss = game.dungeon.boss;
  if (!boss || boss.dead || !game.dungeon.active) return;
  const w = 620, h = 54;
  const x = VIEW_W / 2 - w / 2, y = 74;
  panel(ctx, x, y, w, h, { edge: 'rgba(220,90,60,0.9)', fill: 'rgba(30,12,14,0.9)' });
  text(ctx, 'OGRE KING  ·  WARDEN OF THE RETURN PORTAL', x + w / 2, y + 20, 14, '#ffd166', 'center', true);
  const frac = Math.max(0, boss.hp / boss.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x + 14, y + 28, w - 28, 16);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#8a1f2a');
  grad.addColorStop(0.5, '#e0503a');
  grad.addColorStop(1, '#8a1f2a');
  ctx.fillStyle = grad;
  ctx.fillRect(x + 15, y + 29, (w - 30) * frac, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 15, y + 29, (w - 30) * frac, 3);
  text(ctx, `${Math.ceil(boss.hp)} / ${boss.maxHp}`, x + w / 2, y + 48, 11, '#ffe9e0', 'center', true);
}

function drawToasts(ctx, game) {
  const list = game.toasts.slice(-3);
  let y = VIEW_H - 196;
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    const a = Math.min(1, t.life / 0.6);
    ctx.globalAlpha = a;
    ctx.font = `bold 12px ${FONT}`;
    const w = ctx.measureText(t.text).width + 26;
    ctx.fillStyle = 'rgba(22,18,28,0.92)';
    ctx.fillRect(VIEW_W / 2 - w / 2, y - 14, w, 24);
    ctx.strokeStyle = 'rgba(200,162,92,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(VIEW_W / 2 - w / 2 + 0.5, y - 13.5, w - 1, 23);
    ctx.fillStyle = t.color || PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillText(t.text, VIEW_W / 2, y + 2);
    ctx.globalAlpha = 1;
    y -= 28;
  }
}

function drawInteractPrompt(ctx, game) {
  const target = game.interactTarget;
  if (!target || game.dialogs.open) return;
  const label = `[E] ${target.label}`;
  ctx.font = `bold 14px ${FONT}`;
  const w = ctx.measureText(label).width + 34;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H - 116;
  ctx.fillStyle = 'rgba(28,22,34,0.94)';
  ctx.fillRect(x, y, w, 30);
  ctx.strokeStyle = '#c8a25c';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 29);
  ctx.fillStyle = '#e8c46a';
  ctx.textAlign = 'center';
  ctx.fillText(label, VIEW_W / 2, y + 20);
}

export function drawHud(ctx, game) {
  if (game.state === 'title') return;
  drawClockPanel(ctx, game);
  drawMinimap(ctx, game);
  drawNeeds(ctx, game);
  drawHotbar(ctx, game);
  drawWallet(ctx, game);
  drawQuestTracker(ctx, game);
  drawFloorBadge(ctx, game);
  drawBossBar(ctx, game);
  drawInteractPrompt(ctx, game);
  drawToasts(ctx, game);

  // Weather chip, bottom-left above the needs panel
  const wx = 18, wy = VIEW_H - 196;
  panel(ctx, wx, wy, 268, 20, { fill: 'rgba(24,19,29,0.75)', edge: 'rgba(200,162,92,0.3)' });
  const icon = { clear: '○', rain: '☂', fog: '≈', leaves: '❧', snow: '✳' }[game.weather.kind] || '○';
  text(ctx, `${icon}  ${game.weatherLabel}`, wx + 8, wy + 14, 10, PALETTE.textDim, 'left');
  text(ctx, game.isNight() ? 'NIGHT — MONSTERS STIR' : 'SAFE ENOUGH TO EXPLORE', wx + 260, wy + 14, 9, game.isNight() ? '#d09aa0' : '#9fcf8f', 'right', true);
}
