// ui.js — every screen that is not the HUD: title and race select, pause, help, settings, the
// Market, Blacksmith and Guild panels, the Workbench recipe book, inventory, map and end screens.
// Buttons are collected into game.uiButtons while drawing and read back on the next click.

import {
  VIEW_W, VIEW_H, ITEMS, RACES, RARITIES, PALETTE, RARITY, WEAPON_TYPES,
  ARMOR_TABLE, QUESTS, MAX_FLOOR, KEY_TIERS, TILE, CYCLE, DEADLINE,
} from './config.js';
import { drawTitleScene, RARITY_COLORS } from './render.js';
import { drawIcon, panel } from './hud.js';
import { money, sellPrice, sellItem, buyItem, blacksmithStock, buyGear, forgeGear, questProgress, claimQuest } from './village.js';
import { gearPrice, gearValueLine } from './gear.js';
import { ALL_RECIPES, canCraft, craft, STATION_NAME } from './crafting.js';
import { KEY_NAME_FOR_FLOOR } from './dungeon.js';
import { hasSave } from './save.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
export const C = {
  gold: '#e8c46a', text: '#f2e7cf', dim: '#a99f8e', ink: '#1c1622',
  red: '#e0503a', green: '#7fbf55', blue: '#9fd0ff', purple: '#c9a0ff',
};

function text(ctx, str, x, y, size = 13, color = C.text, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function button(game, ctx, label, x, y, w, h, onClick, opts = {}) {
  const m = game.input.mouse;
  const hover = m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
  const enabled = opts.enabled !== false;
  ctx.fillStyle = !enabled ? 'rgba(40,34,44,0.7)' : hover ? (opts.hot || 'rgba(120,80,180,0.55)') : (opts.fill || 'rgba(48,38,58,0.92)');
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = !enabled ? 'rgba(120,110,100,0.3)' : hover ? '#e8c46a' : (opts.edge || 'rgba(200,162,92,0.6)');
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, label, x + w / 2, y + h / 2 + 4.5, opts.size || 13, enabled ? (opts.color || C.text) : 'rgba(160,150,140,0.5)', 'center', true);
  if (enabled) game.uiButtons.push({ x, y, w, h, fn: onClick });
}

function screenPanel(ctx, x, y, w, h, title, subtitle) {
  ctx.fillStyle = 'rgba(10,8,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, x, y, w, h, { fill: 'rgba(26,21,31,0.97)', edge: 'rgba(200,162,92,0.7)', lw: 2, inner: true });
  ctx.fillStyle = 'rgba(48,38,58,0.95)';
  ctx.fillRect(x + 4, y + 4, w - 8, 36);
  text(ctx, title, x + 18, y + 28, 15, C.gold, 'left', true);
  if (subtitle) text(ctx, subtitle, x + w - 18, y + 28, 11, C.dim, 'right');
}

function closeButton(game, ctx, x, y) {
  button(game, ctx, '✕', x, y, 28, 24, () => { game.dialogs.open = null; game.audio.play('open'); });
}

// ---------------- title ----------------

export function drawTitle(ctx, game) {
  drawTitleScene(ctx, game, game.titleTime);
  const t = game.titleTime;

  // Vignette
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 280, VIEW_W / 2, VIEW_H / 2, 800);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(6,2,14,0.75)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Title
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `bold 66px ${FONT}`;
  ctx.shadowBlur = 34;
  ctx.shadowColor = '#a468ff';
  ctx.strokeStyle = 'rgba(40,20,70,0.9)';
  ctx.lineWidth = 8;
  ctx.strokeText('ISEKAI GATE', VIEW_W / 2, 104);
  const grad = ctx.createLinearGradient(0, 52, 0, 116);
  grad.addColorStop(0, '#fff4d0');
  grad.addColorStop(0.55, '#e8c46a');
  grad.addColorStop(1, '#b98a3a');
  ctx.fillStyle = grad;
  ctx.fillText('ISEKAI GATE', VIEW_W / 2, 104);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = '#d9b6ff';
  ctx.fillText('THE GATE THAT CHANGES THE WORLD EVERY NIGHT', VIEW_W / 2, 130);
  ctx.restore();

  // Pitch line, verbatim from the brief
  ctx.font = `13px ${FONT}`;
  const pitch = 'ISEKAI GATE - the gate that changes the world every night: survive 5 nights in Desa Arunika, descend 25 floors of the Ancient Ruins, and return home through the Return Portal before dawn of day 6.';
  wrapText(ctx, pitch, VIEW_W / 2, 160, 900, 18, '#f2e7cf', 'center', 3);

  if (game.titleMode === 'menu') {
    // Menu plate on the left, so the gate and the wanderer stay in view.
    const bx = 92, bw = 372;
    ctx.fillStyle = 'rgba(14,10,22,0.55)';
    ctx.fillRect(bx - 22, 246, bw + 44, 300);
    ctx.strokeStyle = 'rgba(200,162,92,0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - 21.5, 246.5, bw + 43, 299);
    text(ctx, 'A SURVIVAL TALE IN FIVE NIGHTS', bx, 272, 10, C.dim, 'left', true);
    button(game, ctx, 'MASUK GERBANG', bx, 288, bw, 56, () => {
      game.audio.ensure(); game.audio.play('portal');
      game.titleMode = 'race';
    }, { size: 20, fill: 'rgba(110,60,180,0.85)', hot: 'rgba(150,90,230,0.95)', edge: '#d9b6ff', color: '#fff4e0' });

    const save = game.peekSave ? game.peekSave() : null;
    button(game, ctx, save ? `CONTINUE · Day ${Math.floor((save.time || 0) / CYCLE) + 1} · ${save.race || 'human'}` : 'CONTINUE (no save yet)', bx, 356, bw, 42, () => {
      if (!save) { game.toast('No save found. Start a new journey.'); game.audio.play('deny'); return; }
      game.audio.ensure(); game.continueGame(save);
    }, { enabled: !!save, size: 14 });

    button(game, ctx, 'CARA BERMAIN · HOW TO PLAY', bx, 406, bw, 38, () => { game.titleMode = 'help'; game.audio.play('open'); }, { size: 14 });
    if (save) button(game, ctx, 'HAPUS SAVE · DELETE SAVE', bx, 452, bw, 30, () => { game.deleteSave(); }, { size: 11, color: '#d09aa0' });
    button(game, ctx, 'MUTE', bx + bw - 74, 452, 74, 30, () => { game.audio.ensure(); game.audio.setMuted(!game.audio.muted); }, { size: 11 });
    text(ctx, 'The gate pulses purple at nightfall. That is when they come.', bx, 512, 10, '#c0a0ff', 'left');
  } else if (game.titleMode === 'race') {
    drawRaceSelect(ctx, game);
  } else if (game.titleMode === 'help') {
    drawTitleHelp(ctx, game);
  }

  // Tagline over the gate, always visible
  text(ctx, 'SURVIVE 5 NIGHTS · DESCEND 25 FLOORS · RETURN HOME', VIEW_W * 0.655, 262, 11, 'rgba(217,182,255,0.9)', 'center', true);

  // Footer
  text(ctx, 'WASD move · Mouse aim / attack · E interact · Space dash · Shift sprint · P pause · M mute', VIEW_W / 2, VIEW_H - 22, 11, 'rgba(242,231,207,0.55)', 'center');
  text(ctx, 'Desa Arunika · a make.fun survival game', VIEW_W / 2, VIEW_H - 6, 10, 'rgba(200,162,92,0.6)', 'center');
}

function drawRaceSelect(ctx, game) {
  panel(ctx, VIEW_W / 2 - 470, 252, 940, 342, { fill: 'rgba(22,17,28,0.96)', edge: 'rgba(200,162,92,0.7)', inner: true });
  text(ctx, 'CHOOSE YOUR RACE', VIEW_W / 2, 282, 18, C.gold, 'center', true);
  text(ctx, 'Each blood carries a different gift into the isekai world.', VIEW_W / 2, 302, 11, C.dim, 'center');
  const keys = Object.keys(RACES);
  const cw = 218, gap = 12;
  const startX = VIEW_W / 2 - (keys.length * cw + (keys.length - 1) * gap) / 2;
  keys.forEach((key, i) => {
    const r = RACES[key];
    const x = startX + i * (cw + gap), y = 316;
    const selected = game.selectedRace === key;
    const hover = game.input.mouse.x >= x && game.input.mouse.x <= x + cw && game.input.mouse.y >= y && game.input.mouse.y <= y + 208;
    ctx.fillStyle = selected ? 'rgba(90,55,140,0.85)' : hover ? 'rgba(58,46,70,0.95)' : 'rgba(40,33,48,0.95)';
    ctx.fillRect(x, y, cw, 208);
    ctx.strokeStyle = selected ? '#d9b6ff' : hover ? '#c8a25c' : 'rgba(200,162,92,0.35)';
    ctx.lineWidth = selected ? 2.5 : 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, 207);
    // Portrait: blocky head in the race colour
    const px = x + cw / 2, py = y + 56;
    ctx.fillStyle = 'rgba(10,8,14,0.35)';
    ctx.beginPath(); ctx.ellipse(px, py + 34, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = r.color; ctx.fillRect(px - 16, py - 24, 32, 30);
    ctx.fillStyle = r.accent; ctx.fillRect(px - 14, py + 8, 28, 14);
    ctx.fillStyle = '#2a2233'; ctx.fillRect(px - 9, py - 12, 4, 5); ctx.fillRect(px + 5, py - 12, 4, 5);
    ctx.fillStyle = key === 'elf' ? '#e8dcb0' : key === 'dwarf' ? '#8a5a32' : '#3a2a20';
    ctx.fillRect(px - 17, py - 28, 34, 8);
    text(ctx, r.name.toUpperCase(), x + cw / 2, y + 106, 17, C.gold, 'center', true);
    wrapText(ctx, r.blurb, x + 12, y + 126, cw - 24, 15, C.text, 'left', 3, 11);
    text(ctx, selected ? 'SELECTED' : 'CLICK TO CHOOSE', x + cw / 2, y + 198, 9, selected ? '#d9b6ff' : C.dim, 'center', true);
    game.uiButtons.push({ x, y, w: cw, h: 208, fn: () => { game.selectedRace = key; game.audio.play('open'); } });
  });

  button(game, ctx, 'ENTER THE GATE', VIEW_W / 2 - 150, 536, 300, 44, () => {
    game.audio.ensure(); game.audio.play('portal');
    game.startNewGame(game.selectedRace);
  }, { size: 17, fill: 'rgba(110,60,180,0.9)', hot: 'rgba(150,90,230,0.95)', edge: '#d9b6ff', color: '#fff4e0' });
  button(game, ctx, 'BACK', VIEW_W / 2 - 60, 592, 120, 26, () => { game.titleMode = 'menu'; }, { size: 11 });
}

function drawTitleHelp(ctx, game) {
  panel(ctx, VIEW_W / 2 - 420, 226, 840, 400, { fill: 'rgba(22,17,28,0.97)', edge: 'rgba(200,162,92,0.7)', inner: true });
  text(ctx, 'HOW TO SURVIVE', VIEW_W / 2, 258, 18, C.gold, 'center', true);
  const lines = [
    ['CONTROLS', 'WASD / arrows move · mouse aims and attacks · E interacts · Space dashes (invulnerable, 15 stamina) · Shift sprints · Q or right mouse blocks 70-90% · R weapon skill · 1-6 hotbar · P pause · H help · M mute · I inventory · C craft book · M map'],
    ['THE NIGHTS', 'A day is 150 seconds: 90 of daylight, 60 of night. The Arunika Gate pulses purple at nightfall and monsters pour out of it toward the village. Five nightfalls charge the gate.'],
    ['THE WORLD', 'Desa Arunika in the centre, the Magic Forest west, Grassland east, Mana Crystal Field north, Lake and Spring south, and the Ancient Ruins north-east.'],
    ['THE RUINS', '25 floors are open. Each floor is a few rooms with monsters, a chest and a sealed stair. Craft the key that matches the depth at a Workbench.'],
    ['TO RETURN HOME', 'Survive five nightfalls, reach floor 25, defeat the Ogre King and stand on the Return Portal before dawn of day 6.'],
  ];
  let y = 284;
  for (const [head, body] of lines) {
    text(ctx, head, VIEW_W / 2 - 390, y, 12, C.gold, 'left', true);
    const used = wrapText(ctx, body, VIEW_W / 2 - 390, y + 19, 780, 17, C.text, 'left', 4, 11);
    y = used + 16;
  }
  button(game, ctx, 'BACK', VIEW_W / 2 - 60, 590, 120, 28, () => { game.titleMode = 'menu'; }, { size: 12 });
}

// ---------------- in-game overlays ----------------

export function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(8,6,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 360, h = 388;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'PAUSED', `Day ${game.day} · ${game.gateCharge}/5 nights charged`);
  let by = y + 58;
  const bw = w - 40;
  button(game, ctx, 'RESUME', x + 20, by, bw, 40, () => { game.state = 'playing'; }); by += 48;
  button(game, ctx, 'SAVE GAME', x + 20, by, bw, 36, () => { game.doSave(true); }); by += 44;
  button(game, ctx, 'HOW TO PLAY', x + 20, by, bw, 36, () => { game.state = 'help'; }); by += 44;
  button(game, ctx, 'SETTINGS', x + 20, by, bw, 36, () => { game.state = 'settings'; }); by += 44;
  button(game, ctx, 'COLLECT ECHOES', x + 20, by, bw, 1, () => {}, { enabled: false }); by += 8;
  button(game, ctx, 'SAVE & QUIT TO TITLE', x + 20, by, bw, 36, () => {
    game.doSave(true);
    game.toTitle();
  }, { color: '#d09aa0' }); by += 56;
  text(ctx, `Weapons: ${Object.values(game.player.equipment).filter((g) => g).length} equipped · Kills ${game.stats.kills} · Depth ${game.dungeon.maxFloor}/25`, x + w / 2, y + h - 18, 10, C.dim, 'center');
}

export function drawHelp(ctx, game) {
  ctx.fillStyle = 'rgba(8,6,12,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 860, h = 584;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'FIELD MANUAL · HOW TO PLAY', 'H or Esc to close');
  const rows = [
    ['MOVE', 'WASD or arrow keys. Shift to sprint (spends stamina).'],
    ['DASH', 'Space: 0.3 s roll, briefly invulnerable, 15 stamina, 1 s cooldown.'],
    ['FIGHT', 'Left mouse attacks or gathers. Right mouse or Q raises your shield (-70% to -90% damage).'],
    ['SKILL', 'R, with a Legendary weapon: Storm Spin hits everything around you.'],
    ['GATHER', 'Axe on trees, Pickaxe on stone and ore, bare hands for fruit and herbs. Click a node.'],
    ['BUILD', 'Craft torches, campfires, shelters, fences and traps anywhere; a Workbench or Campfire must be near for advanced recipes.'],
    ['NEEDS', 'Hunger falls 1 per 20 s, thirst 1 per 15 s. At zero you lose 1 HP a second. Warmth falls at night: stand by fire.'],
    ['REST', 'A Shelter restores stamina and 20 HP over 10 s. Time does not stop and monsters can break it.'],
    ['MONEY', '1 Upe Gold = 100 Silver = 100 Silver... 1 Gold = 100 Silver, 1 Silver = 100 Bronze. Sell at the Market, buy at 2x.'],
    ['SAVE', 'Auto-saves every 30 s and on big events; the pause menu has a Save button. Continue lives on the title screen.'],
  ];
  let ry = y + 62;
  for (const [k, v] of rows) {
    text(ctx, k, x + 24, ry, 12, C.gold, 'left', true);
    wrapText(ctx, v, x + 130, ry, w - 160, 16, C.text, 'left', 2, 12);
    ry += 44;
  }
  button(game, ctx, 'BACK TO GAME', x + w / 2 - 90, y + h - 46, 180, 32, () => { game.state = game.returnState || 'playing'; }, { size: 12 });
}

export function drawSettings(ctx, game) {
  ctx.fillStyle = 'rgba(8,6,12,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 460, h = 330;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'SETTINGS', '');
  let ry = y + 62;
  const row = (label, value, fn) => {
    text(ctx, label, x + 24, ry + 12, 12, C.text, 'left');
    button(game, ctx, value, x + w - 190, ry, 160, 30, fn, { size: 12 });
    ry += 42;
  };
  row('Music & sound', game.audio.muted ? 'MUTED' : `${Math.round(game.audio.volume * 100)}%`, () => {
    if (game.audio.volume > 0.75 && !game.audio.muted) { game.audio.volume = 0.35; }
    else if (game.audio.volume > 0.4) { game.audio.volume = 0.15; }
    else { game.audio.volume = 0.7; }
    game.audio.setMuted(false);
    game.audio.master.gain.value = game.audio.volume;
  });
  row('Mute', game.audio.muted ? 'ON' : 'OFF', () => { game.audio.setMuted(!game.audio.muted); });
  row('Screen shake', game.settings.shake ? 'ON' : 'OFF', () => { game.settings.shake = !game.settings.shake; });
  row('Damage numbers', game.settings.numbers ? 'ON' : 'OFF', () => { game.settings.numbers = !game.settings.numbers; });
  row('Show minimap', game.settings.minimap ? 'ON' : 'OFF', () => { game.settings.minimap = !game.settings.minimap; });
  text(ctx, 'Settings are saved with your run.', x + w / 2, y + h - 52, 10, C.dim, 'center');
  button(game, ctx, 'BACK', x + w / 2 - 70, y + h - 40, 140, 28, () => { game.state = game.returnState || 'paused'; }, { size: 12 });
}

// ---------------- shops and panels ----------------

export function openDialog(game, kind, data = {}) {
  game.dialogs.open = kind;
  game.dialogs.scroll = 0;
  game.dialogs.data = data;
  game.dialogs.tab = data.tab || 0;
  game.audio.play('open');
}

export function drawDialogs(ctx, game) {
  const kind = game.dialogs.open;
  if (!kind) return;
  if (kind === 'market') drawMarket(ctx, game);
  else if (kind === 'blacksmith') drawBlacksmith(ctx, game);
  else if (kind === 'guild') drawGuild(ctx, game);
  else if (kind === 'craft') drawCraft(ctx, game);
  else if (kind === 'inventory') drawInventory(ctx, game);
  else if (kind === 'map') drawMap(ctx, game);
  else if (kind === 'loot') drawLootWindow(ctx, game);
  else if (kind === 'repair') drawRepair(ctx, game);
}

function scrollable(ctx, game, x, y, w, h, contentH, drawRows) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  drawRows(y - game.dialogs.scroll);
  ctx.restore();
  const maxScroll = Math.max(0, contentH - h);
  game.dialogs.scroll = Math.max(0, Math.min(maxScroll, game.dialogs.scroll));
  if (maxScroll > 0) {
    const sx = x + w - 5;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(sx, y, 5, h);
    const thumb = Math.max(24, (h * h) / contentH);
    const ty = y + (game.dialogs.scroll / maxScroll) * (h - thumb);
    ctx.fillStyle = 'rgba(200,162,92,0.55)';
    ctx.fillRect(sx, ty, 5, thumb);
  }
}

function drawMarket(ctx, game) {
  const w = 860, h = 540;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'MARKET · Ibu Sari & Aelrin', 'Buy at twice the sell price · click rows to trade');
  closeButton(game, ctx, x + w - 38, y + 197 - 189);

  // Left: sell your goods
  text(ctx, 'SELL YOUR GOODS', x + 22, y + 62, 12, C.gold, 'left', true);
  const sellIds = Object.keys(ITEMS).filter((id) => game.player.countItem(id) > 0 && !ITEMS[id].place && !ITEMS[id].use && !ITEMS[id].tool);
  const rowH = 30;
  const listH = h - 116;
  scrollable(ctx, game, x + 16, y + 72, 400, listH, sellIds.length * rowH, (top) => {
    sellIds.forEach((id, i) => {
      const ry = top + i * rowH;
      if (ry < y + 60 || ry > y + 60 + listH) return;
      const def = ITEMS[id];
      const count = game.player.countItem(id);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 16, ry, 400, rowH - 2);
      drawIcon(ctx, id, x + 22, ry + 3, 22);
      text(ctx, def.name, x + 50, ry + 15, 11.5, C.text, 'left', true);
      text(ctx, `${count}x`, x + 50, ry + 25, 9, C.dim, 'left');
      const price = sellPrice(id);
      text(ctx, price > 0 ? money(price) : '—', x + 250, ry + 19, 10.5, price > 0 ? C.gold : C.dim, 'right');
      const btnY = ry + 3;
      button(game, ctx, 'SELL', x + 296, btnY, 54, 24, () => sellItem(game, id, 1), { size: 10, enabled: price > 0 });
      button(game, ctx, 'ALL', x + 354, btnY, 52, 24, () => sellItem(game, id, count), { size: 10, enabled: price > 0 });
    });
  });

  // Right: buy what the village carries
  text(ctx, 'BUY SUPPLIES', x + 442, y + 62, 12, C.gold, 'left', true);
  const stock = game.marketStock;
  scrollable(ctx, game, x + 436, y + 72, 408, listH, stock.length * rowH, (top) => {
    stock.forEach((entry, i) => {
      const ry = top + i * rowH;
      if (ry < y + 60 || ry > y + 60 + listH) return;
      const def = ITEMS[entry.id];
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 436, ry, 408, rowH - 2);
      drawIcon(ctx, entry.id, x + 442, ry + 3, 22);
      text(ctx, def.name, x + 470, ry + 14, 11.5, C.text, 'left', true);
      text(ctx, def.desc ? def.desc.slice(0, 42) : '', x + 470, ry + 25, 8.5, C.dim, 'left');
      text(ctx, money(entry.price), x + 738, ry + 19, 10.5, game.player.bronze >= entry.price ? C.gold : C.red, 'right');
      button(game, ctx, 'BUY', x + 752, ry + 3, 80, 24, () => buyItem(game, entry), { size: 10 });
    });
  });

  // Wallet footer
  text(ctx, `YOUR PURSE: ${money(game.player.bronze)}`, x + 22, y + h - 16, 12, C.gold, 'left', true);
  text(ctx, 'Scroll or use the wheel to see more rows', x + w - 22, y + h - 16, 10, C.dim, 'right');
}

function drawBlacksmith(ctx, game) {
  const w = 880, h = 560;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'BLACKSMITH · Brakk son of Durn', 'Common to Epic stock · forging raises a piece by one rarity');
  closeButton(game, ctx, x + w - 38, y + 8);

  const tab = game.dialogs.tab;
  button(game, ctx, 'BUY GEAR', x + 20, y + 50, 150, 30, () => { game.dialogs.tab = 0; game.dialogs.scroll = 0; }, { size: 11, fill: tab === 0 ? 'rgba(110,70,160,0.8)' : undefined });
  button(game, ctx, 'FORGE & UPGRADE', x + 178, y + 50, 170, 30, () => { game.dialogs.tab = 1; game.dialogs.scroll = 0; }, { size: 11, fill: tab === 1 ? 'rgba(110,70,160,0.8)' : undefined });
  text(ctx, `PURSE ${money(game.player.bronze)}`, x + w - 22, y + 70, 12, C.gold, 'right', true);

  const rowH = 46;
  const listH = h - 128;
  if (tab === 0) {
    const stock = game.smithStock;
    scrollable(ctx, game, x + 16, y + 88, w - 32, listH, stock.length * rowH, (top) => {
      stock.forEach((gear, i) => {
        const ry = top + i * rowH;
        if (ry < y + 78 || ry > y + 88 + listH) return;
        const price = gearPrice(gear);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 16, ry, w - 32, rowH - 2);
        const col = RARITY_COLORS[gear.rarity];
        ctx.fillStyle = col;
        ctx.fillRect(x + 16, ry, 4, rowH - 2);
        // Mini icon by slot
        const iconId = gear.slot === 'weapon' ? (gear.wtype === 'bow' ? 'axe_0' : gear.wtype === 'staff' ? 'pick_0' : 'axe_0')
          : gear.slot === 'shield' ? 'pine' : gear.slot === 'ring' ? 'core' : gear.slot === 'amulet' ? 'essence' : 'hide';
        drawIcon(ctx, ITEMS[iconId] ? iconId : 'stone', x + 28, ry + 10, 24);
        text(ctx, gear.name, x + 62, ry + 20, 13, col, 'left', true);
        text(ctx, gearValueLine(gear), x + 62, ry + 36, 9.5, C.dim, 'left');
        text(ctx, money(price), x + w - 190, ry + 27, 11, game.player.bronze >= price ? C.gold : C.red, 'right');
        button(game, ctx, 'BUY', x + w - 168, ry + 10, 92, 26, () => buyGear(game, gear), { size: 11, enabled: game.player.bronze >= price });
      });
    });
  } else {
    const gear = game.player.gear;
    if (gear.length === 0) text(ctx, 'Nothing in your pack to forge. Buy gear first.', x + w / 2, y + 140, 13, C.dim, 'center');
    scrollable(ctx, game, x + 16, y + 88, w - 32, listH, gear.length * rowH, (top) => {
      gear.forEach((g, i) => {
        const ry = top + i * rowH;
        if (ry < y + 78 || ry > y + 88 + listH) return;
        const nextRarity = g.rarity + 1;
        const price = Math.round(gearPrice({ ...g, rarity: nextRarity }) * 1.3);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 16, ry, w - 32, rowH - 2);
        ctx.fillStyle = RARITY_COLORS[g.rarity];
        ctx.fillRect(x + 16, ry, 4, rowH - 2);
        text(ctx, g.name, x + 30, ry + 20, 12.5, RARITY_COLORS[g.rarity], 'left', true);
        text(ctx, gearValueLine(g), x + 30, ry + 36, 9.5, C.dim, 'left');
        if (g.rarity < 4) {
          text(ctx, `→ ${RARITIES[nextRarity]} · ${money(price)}`, x + w - 196, ry + 27, 10.5, game.player.bronze >= price ? C.gold : C.red, 'right');
          button(game, ctx, 'FORGE', x + w - 112, ry + 10, 78, 26, () => forgeGear(game, g), { size: 11, enabled: game.player.bronze >= price });
        } else {
          text(ctx, 'Highest smithable rarity', x + w - 30, ry + 27, 10, C.dim, 'right');
        }
        button(game, ctx, 'EQUIP', x + w - 200, ry + 10, 62, 26, () => { game.player.equip(g); game.audio.play('craft'); }, { size: 10 });
      });
    });
  }
}

function drawGuild(ctx, game) {
  const w = 800, h = 500;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'GUILD · Gorran the Hunter', 'Mission board of Desa Arunika');
  closeButton(game, ctx, x + w - 38, y + 8);

  text(ctx, 'MISSION BOARD', x + 22, y + 66, 12, C.gold, 'left', true);
  QUESTS.forEach((q, i) => {
    const ry = y + 78 + i * 62;
    const prog = Math.min(questProgress(game, q), q.target);
    const done = prog >= q.target;
    const qs = game.quests.find((qq) => qq.id === q.id);
    const claimed = qs?.claimed;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(x + 18, ry, w - 36, 56);
    ctx.fillStyle = claimed ? 'rgba(120,190,120,0.8)' : done ? '#e8c46a' : 'rgba(160,140,110,0.6)';
    ctx.fillRect(x + 18, ry, 4, 56);
    text(ctx, q.text, x + 32, ry + 20, 12.5, claimed ? C.dim : C.text, 'left', true);
    // progress bar
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 32, ry + 30, 380, 8);
    ctx.fillStyle = done ? '#7fbf55' : '#a468ff';
    ctx.fillRect(x + 32, ry + 30, 380 * (prog / q.target), 8);
    text(ctx, `${prog}/${q.target}`, x + 420, ry + 38, 10, C.dim, 'left');
    text(ctx, `PURSE ${money(q.reward)}`, x + 560, ry + 38, 11, C.gold, 'right');
    if (claimed) text(ctx, 'CLAIMED', x + w - 34, ry + 24, 11, C.green, 'right', true);
    else button(game, ctx, done ? 'CLAIM' : 'IN PROGRESS', x + w - 140, ry + 14, 104, 30, () => claimQuest(game, q), {
      size: 10.5, enabled: done, fill: done ? 'rgba(90,140,70,0.7)' : undefined,
    });
  });

  text(ctx, 'WORD AROUND THE WELL', x + 22, y + 348, 11, C.gold, 'left', true);
  const lore = 'The Arunika Gate was a wedding gift from the old kingdom. Every night it remembers a war and spits out what it remembers. Five nights of memory will charge it enough to send one soul home. Nobody has counted a sixth.';
  wrapText(ctx, lore, x + 22, y + 368, w - 44, 17, C.text, 'left', 4, 11);
  text(ctx, `Deepest floor reached: ${game.dungeon.maxFloor}/25 · Gate charge ${game.gateCharge}/5`, x + 22, y + h - 16, 11, C.dim, 'left');
}

function drawCraft(ctx, game) {
  const w = 840, h = 540;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'WORKBENCH & CAMPFIRE', 'stand beside the station · keys are made only at a Workbench');
  closeButton(game, ctx, x + w - 38, y + 8);

  const tabs = ['ALL', 'WORKBENCH', 'CAMPFIRE', 'ANYWHERE'];
  const tabKeys = ['all', 'workbench', 'campfire', 'hand'];
  tabs.forEach((label, i) => {
    const tx = x + 20 + i * 128;
    const active = game.dialogs.data.station === tabKeys[i];
    button(game, ctx, label, tx, y + 50, 118, 28, () => { game.dialogs.data.station = tabKeys[i]; game.dialogs.scroll = 0; }, {
      size: 10.5, fill: active ? 'rgba(110,70,160,0.85)' : undefined,
    });
  });

  const station = game.dialogs.data.station || 'all';
  const list = ALL_RECIPES.filter((r) => station === 'all' || r.station === station);
  const rowH = 54;
  const listH = h - 126;
  scrollable(ctx, game, x + 16, y + 86, w - 32, listH, list.length * rowH, (top) => {
    list.forEach((r, i) => {
      const ry = top + i * rowH;
      if (ry < y + 76 || ry > y + 86 + listH) return;
      const check = canCraft(game, r);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
      ctx.fillRect(x + 16, ry, w - 32, rowH - 3);
      if (r.key) {
        ctx.fillStyle = RARITY_COLORS[r.rarity ?? 0];
        ctx.fillRect(x + 16, ry, 4, rowH - 3);
      }
      const outId = Object.keys(r.out)[0];
      drawIcon(ctx, outId, x + 28, ry + 14, 26, true);
      text(ctx, r.name, x + 64, ry + 20, 12.5, r.key ? RARITY_COLORS[r.rarity ?? 0] : C.text, 'left', true);
      const costStr = Object.entries(r.cost).map(([id, n]) => {
        const have = game.player.countItem(id);
        return `${n}x ${ITEMS[id].name}${have < n ? ` (${have})` : ''}`;
      }).join('  ·  ');
      text(ctx, costStr, x + 64, ry + 36, 9.5, check.ok ? C.dim : '#c08a8a', 'left');
      if (r.key && r.floors) {
        text(ctx, `opens floors ${r.floors[0]}-${r.floors[1]}`, x + w - 340, ry + 36, 9, C.purple, 'left');
      }
      text(ctx, STATION_NAME[r.station], x + w - 250, ry + 20, 9.5, C.dim, 'right');
      button(game, ctx, 'CRAFT', x + w - 240, ry + 12, 88, 30, () => craft(game, r), {
        size: 11, enabled: check.ok, fill: check.ok ? 'rgba(90,140,70,0.7)' : undefined,
      });
      if (!check.ok) text(ctx, check.why, x + w - 30, ry + 20, 9, '#c08a8a', 'right');
    });
  });
  text(ctx, 'Tip: craft a Workbench first (8 Magic Wood, 5 Stone), place it with 1-6, then stand beside it.', x + 22, y + h - 16, 10, C.dim, 'left');
}

function drawInventory(ctx, game) {
  const w = 860, h = 540;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  const p = game.player;
  screenPanel(ctx, x, y, w, h, 'PACK & EQUIPMENT', `Level ${p.level} · DEF ${p.defense()} · ${money(p.bronze)}`);
  closeButton(game, ctx, x + w - 38, y + 8);

  // Equipment column
  text(ctx, 'EQUIPPED', x + 22, y + 64, 11, C.gold, 'left', true);
  const slots = [['weapon', 'Weapon'], ['body', 'Body'], ['helmet', 'Helmet'], ['shield', 'Shield'], ['ring', 'Ring'], ['amulet', 'Amulet']];
  slots.forEach(([slot, label], i) => {
    const sy = y + 74 + i * 46;
    const g = p.equipment[slot];
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 20, sy, 340, 42);
    ctx.strokeStyle = g ? RARITY_COLORS[g.rarity] : 'rgba(200,162,92,0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 20.5, sy + 0.5, 339, 41);
    text(ctx, label.toUpperCase(), x + 30, sy + 15, 9, C.dim, 'left', true);
    if (g) {
      text(ctx, g.name, x + 30, sy + 29, 11.5, RARITY_COLORS[g.rarity], 'left', true);
      text(ctx, gearValueLine(g), x + 30, sy + 39, 8, C.dim, 'left');
      button(game, ctx, 'UNEQUIP', x + 278, sy + 8, 74, 24, () => { p.unequip(slot); game.audio.play('open'); }, { size: 9 });
    } else {
      text(ctx, `— empty —`, x + 30, sy + 30, 10, 'rgba(169,159,142,0.5)', 'left');
    }
  });
  text(ctx, `AXE TIER ${p.tools.axe + 1} · PICK TIER ${p.tools.pick + 1}`, x + 22, y + 356, 10, C.gold, 'left', true);
  text(ctx, 'Tools are upgraded at the Blacksmith and crafted at a Workbench.', x + 22, y + 372, 9, C.dim, 'left');
  text(ctx, `Crit ${Math.round((0.05 + p.equipBonus().crit) * 100)}% · Move +${Math.round(p.equipBonus().speed * 100)}% · HP regen ${p.equipBonus().regen.toFixed(1)}/s`, x + 22, y + 390, 9, C.blue, 'left');

  // Gear list
  text(ctx, 'SPARE GEAR', x + 386, y + 64, 11, C.gold, 'left', true);
  const rowH = 42;
  const gearList = p.gear;
  if (gearList.length === 0) text(ctx, 'Nothing spare. The Blacksmith sells more.', x + 386, y + 92, 10, C.dim, 'left');
  scrollable(ctx, game, x + 380, y + 70, 462, 210, gearList.length * rowH, (top) => {
    gearList.forEach((g, i) => {
      const ry = top + i * rowH;
      if (ry < y + 62 || ry > y + 280) return;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
      ctx.fillRect(x + 380, ry, 462, rowH - 2);
      ctx.fillStyle = RARITY_COLORS[g.rarity];
      ctx.fillRect(x + 380, ry, 3, rowH - 2);
      text(ctx, g.name, x + 392, ry + 17, 11.5, RARITY_COLORS[g.rarity], 'left', true);
      text(ctx, gearValueLine(g), x + 392, ry + 32, 8.5, C.dim, 'left');
      button(game, ctx, 'EQUIP', x + 744, ry + 7, 82, 26, () => { p.equip(g); game.audio.play('craft'); }, { size: 10 });
      button(game, ctx, 'SELL', x + 688, ry + 7, 52, 26, () => {
        p.sellGear(g);
        const v = Math.round(gearPrice(g) * 0.4);
        p.addBronze(v);
        game.toast(`Sold ${g.name} for ${money(v)}.`);
        game.audio.play('coin');
      }, { size: 9 });
    });
  });

  // Consumables
  text(ctx, 'PACK', x + 386, y + 300, 11, C.gold, 'left', true);
  const ids = Object.keys(p.inventory).filter((id) => p.countItem(id) > 0 && !ITEMS[id].tool);
  const cols = 8;
  ids.slice(0, 32).forEach((id, i) => {
    const cx = x + 386 + (i % cols) * 56;
    const cy = y + 310 + Math.floor(i / cols) * 52;
    const hover = game.input.mouse.x >= cx && game.input.mouse.x <= cx + 50 && game.input.mouse.y >= cy && game.input.mouse.y <= cy + 46;
    ctx.fillStyle = hover ? 'rgba(90,60,130,0.5)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(cx, cy, 50, 46);
    ctx.strokeStyle = ITEMS[id].rarity !== undefined ? RARITY_COLORS[ITEMS[id].rarity] : 'rgba(200,162,92,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, 49, 45);
    drawIcon(ctx, id, cx + 14, cy + 4, 22, true);
    text(ctx, `${p.countItem(id)}`, cx + 44, cy + 42, 10, '#fff', 'right', true);
    game.uiButtons.push({
      x: cx, y: cy, w: 50, h: 46,
      fn: () => {
        if (ITEMS[id].use) { if (p.useItem(id, game)) game.toast(`Used ${ITEMS[id].name}.`); }
        else if (ITEMS[id].place) { game.placeBuilding(id); game.dialogs.open = null; }
        else if (ITEMS[id].tool) { p.tools[ITEMS[id].tool] = Math.max(p.tools[ITEMS[id].tool], ITEMS[id].tier); game.toast(`Equipped ${ITEMS[id].name}.`); }
        else game.toast(`${ITEMS[id].name}: ${ITEMS[id].desc || 'material'}`);
      },
    });
  });
  // Hovered item description
  const hoverId = ids.find((id, i) => {
    const cx = x + 386 + (i % cols) * 56, cy = y + 310 + Math.floor(i / cols) * 52;
    return game.input.mouse.x >= cx && game.input.mouse.x <= cx + 50 && game.input.mouse.y >= cy && game.input.mouse.y <= cy + 46;
  });
  if (hoverId) {
    const d = ITEMS[hoverId];
    text(ctx, `${d.name}${d.desc ? ' — ' + d.desc : ''}`, x + 386, y + 520, 10, C.blue, 'left');
  }
}

function drawMap(ctx, game) {
  const w = 760, h = 620;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'MAP OF THE REGION', 'the gate is the purple star · ruins to the north-east');
  closeButton(game, ctx, x + w - 38, y + 8);
  const size = 470;
  const mx = x + 24, my = y + 62;
  ctx.fillStyle = '#0c0a12';
  ctx.fillRect(mx, my, size, size);
  ctx.drawImage(game.minimapCanvas, mx, my, size, size);
  const s = size / 160;
  const mark = (tx, ty, col, label, r = 4) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(mx + tx * s, my + ty * s, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    if (label) {
      ctx.font = `bold 10px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3;
      ctx.strokeText(label, mx + tx * s, my + ty * s - 8);
      ctx.fillStyle = col;
      ctx.fillText(label, mx + tx * s, my + ty * s - 8);
    }
  };
  mark(80, 78, '#e8c46a', 'Desa Arunika', 6);
  mark(80, 59, '#a468ff', 'Arunika Gate', 6);
  mark(128, 30, '#d9b6ff', 'Ancient Ruins', 6);
  mark(26, 80, '#6aac56', 'Magic Forest', 5);
  mark(80, 22, '#c9a0ff', 'Mana Field', 5);
  mark(120, 80, '#9fcf8f', 'Grassland', 5);
  mark(80, 130, '#5aa8e8', 'Lake & Spring', 5);
  // Player
  const px = mx + (game.player.x / TILE) * s, py = my + (game.player.y / TILE) * s;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.player.facing + Math.PI / 2);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Side panel: dungeon progress + gate
  const sx = x + 512;
  text(ctx, 'THE ARUNIKA GATE', sx, my + 16, 11, C.gold, 'left', true);
  text(ctx, `${game.gateCharge} / 5 nights charged`, sx, my + 36, 12, C.purple, 'left', true);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < game.gateCharge ? '#a468ff' : 'rgba(120,100,140,0.3)';
    ctx.fillRect(sx + i * 30, my + 44, 24, 8);
  }
  wrapText(ctx, 'Every nightfall the gate drinks one night of light. When the fifth is drunk, the Return Portal on floor 25 wakes.', sx, my + 70, 200, 15, C.text, 'left', 6, 10);
  text(ctx, 'ANCIENT RUINS', sx, my + 168, 11, C.gold, 'left', true);
  text(ctx, `Deepest floor ${game.dungeon.maxFloor} / 25`, sx, my + 188, 12, C.text, 'left', true);
  text(ctx, `Next stair needs: ${KEY_NAME_FOR_FLOOR(Math.min(25, game.dungeon.maxFloor + 1))}`, sx, my + 206, 10, C.dim, 'left');
  for (let i = 1; i <= 25; i++) {
    const ry = my + 216 + Math.floor((i - 1) / 5) * 16;
    const rx = sx + ((i - 1) % 5) * 40;
    ctx.fillStyle = i <= game.dungeon.maxFloor ? '#a468ff' : 'rgba(120,110,140,0.25)';
    ctx.fillRect(rx, ry, 34, 12);
    text(ctx, `${i}`, rx + 17, ry + 10, 8.5, '#fff', 'center', true);
  }
  text(ctx, 'LEGEND', sx, my + 316, 10, C.gold, 'left', true);
  const legend = [
    ['#e8c46a', 'Village & services'], ['#a468ff', 'Gate / portal'], ['#d9b6ff', 'Ruins entrance'],
    ['#5aa8e8', 'Water'], ['#6aac56', 'Forest'], ['#e05a4a', 'Monsters nearby'],
  ];
  legend.forEach(([col, label], i) => {
    ctx.fillStyle = col;
    ctx.fillRect(sx, my + 326 + i * 18, 10, 10);
    text(ctx, label, sx + 18, my + 335 + i * 18, 9.5, C.text, 'left');
  });
  text(ctx, `Region: ${game.dungeon.active ? game.dungeon.floorData.name : game.world.regionName(game.player.x / TILE, game.player.y / TILE)}`, x + 24, y + h - 18, 11, C.gold, 'left', true);
  text(ctx, `Clock ${game.clockString()} · Day ${game.day} · Dawn of day 6 in ${Math.max(0, Math.floor(DEADLINE - game.time))}s`, x + w - 24, y + h - 18, 10, C.dim, 'right');
}

function drawLootWindow(ctx, game) {
  const data = game.dialogs.data;
  const w = 340, h = 92 + Math.max(1, data.items.length) * 30;
  // Left of the scene, so the fight and the player stay visible.
  const x = 20, y = 168;
  screenPanel(ctx, x, y, w, h, data.title || 'CHEST OPENED', '');
  closeButton(game, ctx, x + w - 38, y + 8);
  data.items.forEach(([id, n], i) => {
    const ry = y + 56 + i * 30;
    drawIcon(ctx, id, x + 20, ry, 22);
    text(ctx, `${n}x ${ITEMS[id].name}`, x + 50, ry + 15, 12, C.text, 'left', true);
    text(ctx, ITEMS[id].sell ? money(ITEMS[id].sell) : '', x + w - 22, ry + 15, 10, C.gold, 'right');
  });
  button(game, ctx, 'TAKE ALL', x + w / 2 - 70, y + h - 34, 140, 26, () => { game.dialogs.open = null; }, { size: 11 });
}

function drawRepair(ctx, game) {
  const w = 380, h = 220;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  screenPanel(ctx, x, y, w, h, 'SHELTER', 'rest 10 seconds');
  text(ctx, 'Resting restores your stamina and 20 HP.', x + 20, y + 70, 12, C.text, 'left');
  text(ctx, 'The world keeps turning and monsters can break the shelter.', x + 20, y + 90, 11, C.dim, 'left');
  button(game, ctx, 'REST 10s', x + 20, y + 120, 150, 34, () => {
    game.player.startResting(game, game.dialogs.data.shelter);
    game.dialogs.open = null;
  }, { size: 12 });
  button(game, ctx, 'LEAVE', x + 190, y + 120, 150, 34, () => { game.dialogs.open = null; }, { size: 12 });
}

// ---------------- end screens ----------------

export function drawEnd(ctx, game) {
  const won = game.state === 'win';
  ctx.fillStyle = won ? 'rgba(20,14,34,0.82)' : 'rgba(16,6,10,0.85)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 720, h = 520;
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  panel(ctx, x, y, w, h, { fill: 'rgba(24,19,29,0.97)', edge: won ? '#d9b6ff' : '#c2453f', lw: 2, inner: true });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `bold 34px ${FONT}`;
  ctx.shadowBlur = 24;
  ctx.shadowColor = won ? '#a468ff' : '#c2453f';
  ctx.fillStyle = won ? '#f6e6ff' : '#ffd0c8';
  ctx.fillText(won ? 'YOU CAME HOME' : 'THE GATE CLOSED', VIEW_W / 2, y + 62);
  ctx.restore();
  ctx.font = `12px ${FONT}`;
  text(ctx, won
    ? 'You stepped through the Return Portal before dawn of day 6. Desa Arunika remembers you.'
    : game.endReason || 'The dark took you before the gate could open.',
    VIEW_W / 2, y + 86, 13, won ? C.purple : '#f0b0a8', 'center');

  const stats = [
    ['Nights survived', `${game.nightsSurvived} / 5`],
    ['Gate charge', `${game.gateCharge} / 5`],
    ['Deepest floor', `${game.dungeon.maxFloor} / 25`],
    ['Enemies defeated', `${game.stats.kills}`],
    ['Materials gathered', `${game.stats.gathered}`],
    ['Upe earned', money(game.stats.moneyEarned)],
    ['Level reached', `${game.player.level}`],
    ['Time in world', `${Math.floor(game.time / 60)}m ${Math.floor(game.time % 60)}s`],
  ];
  stats.forEach(([label, value], i) => {
    const cx = x + 40 + (i % 2) * 330;
    const cy = y + 126 + Math.floor(i / 2) * 52;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(cx, cy, 310, 42);
    text(ctx, label, cx + 12, cy + 16, 10, C.dim, 'left', true);
    text(ctx, value, cx + 12, cy + 34, 14, C.gold, 'left', true);
  });

  // Drawn title art echo
  text(ctx, 'ISEKAI GATE', VIEW_W / 2, y + 372, 20, C.gold, 'center', true);
  text(ctx, 'the gate that changes the world every night', VIEW_W / 2, y + 392, 10, C.dim, 'center');

  button(game, ctx, won ? 'RETURN TO TITLE' : 'TRY AGAIN', VIEW_W / 2 - 190, y + h - 76, 180, 42, () => {
    game.toTitle();
  }, { size: 13 });
  button(game, ctx, 'NEW JOURNEY', VIEW_W / 2 + 10, y + h - 76, 180, 42, () => {
    game.startNewGame(game.selectedRace);
  }, { size: 13, fill: 'rgba(110,60,180,0.8)', edge: '#d9b6ff' });
}

// ---------------- text wrapping ----------------

export function wrapText(ctx, str, x, y, maxW, lineH, color, align = 'left', maxLines = 99, size = 13) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const words = str.split(' ');
  let line = '';
  let lines = 0;
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineH;
      lines++;
      if (lines >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineH;
}

// ---------------- input ----------------

export function uiClick(game, mx, my) {
  for (let i = game.uiButtons.length - 1; i >= 0; i--) {
    const b = game.uiButtons[i];
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      b.fn();
      return true;
    }
  }
  return false;
}

export function drawUi(ctx, game) {
  if (game.state === 'title') { drawTitle(ctx, game); return; }
  if (game.state === 'paused') { drawPause(ctx, game); return; }
  if (game.state === 'help') { drawHelp(ctx, game); return; }
  if (game.state === 'settings') { drawSettings(ctx, game); return; }
  if (game.state === 'win' || game.state === 'gameover') { drawEnd(ctx, game); return; }
  drawDialogs(ctx, game);
}
