// tools/playtest.mjs — drives the real game in headless Chrome and checks the whole loop:
// new game, movement, gathering, crafting, shops, dungeon descent, the boss and the win condition.
// It evaluates against the live modules so it exercises the shipped code.

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const PORT = 9700 + Math.floor(Math.random() * 200);
const profile = join(tmpdir(), `isekai-test-${PORT}`);
const CHROME = process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome';
const url = process.argv[2] || 'http://localhost:8080/';

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, '--no-first-run', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--window-size=1280,720', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === 'page');
      if (p) return p;
    } catch { /* wait */ }
    await sleep(150);
  }
  throw new Error('no devtools');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.p = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.p.has(m.id)) { const { res, rej } = this.p.get(m.id); this.p.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') this.errors.push(m.params.args.map((a) => a.description || a.value).join(' '));
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.p.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (this.p.has(id)) { this.p.delete(id); rej(new Error(`${method} timeout`)); } }, 15000); });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

let failed = false;
try {
  const t = await target();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const cdp = new CDP(ws);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await sleep(1400);

  const booted = await cdp.eval('!!window.__isekai');
  check('game boots', booted);
  if (!booted) throw new Error('no game object');

  await cdp.eval('window.__isekai.startNewGame("human"); window.__isekai.audio.muted = true; "ok"');
  await sleep(150);
  check('new run starts', await cdp.eval('window.__isekai.state === "playing" && window.__isekai.player.hp > 0'));

  // --- the village keeps a public workbench beside the Blacksmith, so keys can be made at once ---
  const villageBench = await cdp.eval(`(async () => {
    const g = __isekai;
    const { craft, ALL_RECIPES, stationNear } = await import('/src/crafting.js');
    const smith = g.world.buildings.find(b => b.kind === 'blacksmith');
    const wb = g.built.find(b => b.type === 'workbench');
    if (!wb) return { wb: false };
    const p = g.player;
    p.x = wb.x + 30; p.y = wb.y + 10;
    p.addItem('magic_wood', 3);
    const madeKey = craft(g, ALL_RECIPES.find(r => r.id === 'key_wooden'));
    return {
      wb: true, madeKey, near: stationNear(g, 'workbench', p.x, p.y),
      distToSmith: Math.round(Math.hypot(wb.x - smith.door.x, wb.y - smith.door.y)),
    };
  })()`);
  check('village workbench beside blacksmith crafts a key', villageBench.wb && villageBench.near && villageBench.madeKey && villageBench.distToSmith < 200, JSON.stringify(villageBench));

  // --- movement through the real input path ---
  const pos0 = await cdp.eval('({x: __isekai.player.x, y: __isekai.player.y})');
  await cdp.eval(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}));
    return 'held';
  })()`);
  await sleep(420);
  await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'})); 'released'`);
  const pos1 = await cdp.eval('({x: __isekai.player.x, y: __isekai.player.y})');
  check('WASD movement', Math.abs(pos1.x - pos0.x) > 8, `dx=${Math.round(pos1.x - pos0.x)}`);

  // --- dash spends stamina and grants invulnerability ---
  const dash = await cdp.eval(`(() => {
    const p = __isekai.player; p.stamina = 100; __isekai.input.pressed.add('dash');
    const before = p.stamina; __isekai.update(0.016);
    return { stamina: p.stamina, invuln: p.invuln, before };
  })()`);
  check('dash costs stamina + i-frames', dash.stamina < dash.before && dash.invuln > 0, JSON.stringify(dash));

  // --- attack with the mouse cuts a nearby tree and drops wood ---
  const gather = await cdp.eval(`(async () => {
    const g = __isekai;
    const p = g.player;
    const node = g.world.nodes.find(n => n.kind === 'tree' && !g.world.harvested.has(n.tx + ',' + n.ty));
    p.x = node.x - 34; p.y = node.y; p.facing = 0; p.aim = 0;
    g.camera.x = p.x - 640; g.camera.y = p.y - 360;
    g.input.mouse.x = 640 + 34; g.input.mouse.y = 360;
    p.aimNode = node;
    let guard = 0;
    while (!g.world.harvested.has(node.tx + ',' + node.ty) && guard++ < 40) {
      p.attackCd = 0; p.stamina = 100; p.attack(g);
    }
    for (let i = 0; i < 30; i++) g.player.update(0.05, g);
    return { harvested: g.world.harvested.has(node.tx + ',' + node.ty), wood: p.countItem('magic_wood'), guard };
  })()`);
  check('gather tree with attack', gather.harvested, `wood=${gather.wood}`);

  // --- crafting a workbench, placing it, then forging a key beside it ---
  const craftRes = await cdp.eval(`(async () => {
    const g = __isekai;
    const { craft, ALL_RECIPES, stationNear } = await import('/src/crafting.js');
    const p = g.player;
    p.addItem('magic_wood', 40); p.addItem('stone', 30); p.addItem('iron', 12); p.addItem('silver', 6);
    const wbRecipe = ALL_RECIPES.find(r => r.id === 'workbench');
    const madeWb = craft(g, wbRecipe);
    p.facing = Math.PI / 2;
    const placed = g.placeBuilding('workbench');
    const wb = g.built.find(b => b.type === 'workbench' && Math.hypot(b.x - p.x, b.y - p.y) < 120);
    p.x = wb ? wb.x : p.x; p.y = wb ? wb.y + 30 : p.y;
    const keyRecipe = ALL_RECIPES.find(r => r.id === 'key_wooden');
    const near = stationNear(g, 'workbench', p.x, p.y);
    const madeKey = craft(g, keyRecipe);
    return { madeWb, placed, near, madeKey, keys: p.countItem('key_wooden') };
  })()`);
  check('craft + place workbench', craftRes.madeWb && craftRes.placed, JSON.stringify(craftRes));
  check('craft wooden key at workbench', craftRes.madeKey && craftRes.keys > 0, `keys=${craftRes.keys}`);

  // --- market: sell wood, buy a potion ---
  const trade = await cdp.eval(`(async () => {
    const g = __isekai;
    const v = await import('/src/village.js');
    const p = g.player;
    const before = p.bronze;
    p.addItem('magic_wood', 10);
    v.sellItem(g, 'magic_wood', 10);
    const afterSell = p.bronze;
    g.marketStock = v.marketStock();
    const potion = g.marketStock.find(e => e.id === 'potion_hp_s');
    v.buyItem(g, potion);
    return { gained: afterSell - before, bought: p.countItem('potion_hp_s'), after: p.bronze };
  })()`);
  check('market sell/buy', trade.gained > 0 && trade.bought > 0, JSON.stringify(trade));

  // --- dungeon: enter, clear floor, descend with a key ---
  const desc = await cdp.eval(`(async () => {
    const g = __isekai;
    const p = g.player;
    p.addItem('key_wooden', 4);
    const keysBefore = p.countItem('key_wooden');
    g.enterDungeon();
    const f1 = { active: g.dungeon.active, floor: g.dungeon.floor, enemies: g.enemies.length };
    const d = g.dungeon.floorData;
    p.x = d.stairs.x; p.y = d.stairs.y;
    g.interactTarget = g.computeInteractTarget();
    const label = g.interactTarget && g.interactTarget.label;
    g.interact();
    return { f1, label, floor2: g.dungeon.floor, active: g.dungeon.active, enemies: g.enemies.length, keys: p.countItem('key_wooden'), keysBefore };
  })()`);
  check('enter ruins', desc.f1.active && desc.f1.floor === 1, JSON.stringify(desc.f1));
  check('descend with key', desc.floor2 === 2 && desc.keys === desc.keysBefore - 1, `label=${desc.label} keys=${desc.keys}/${desc.keysBefore}`);

  // --- combat kills an enemy and grants xp/loot ---
  const fight = await cdp.eval(`(() => {
    const g = __isekai;
    const e = g.enemies.find(x => !x.dead);
    if (!e) return { none: true };
    const p = g.player;
    p.x = e.x - 30; p.y = e.y; p.aimNode = null;
    e.stunned = 99; e.aggro = 0;
    const xp = p.xp, kills = g.stats.kills, level = p.level;
    let guard = 0;
    while (!e.dead && guard++ < 80) {
      p.facing = Math.atan2(e.y - p.y, e.x - p.x);
      p.attackCd = 0; p.stamina = 100; p.attack(g);
    }
    return { dead: e.dead, xpGain: p.xp - xp + (p.level - level) * 100, kills: g.stats.kills - kills, guard };
  })()`);
  check('combat kills monster', fight.dead, JSON.stringify(fight));

  // --- save + continue round trip ---
  const save = await cdp.eval(`(async () => {
    const g = __isekai;
    g.player.addItem('gold_ore', 3);
    const { saveGame, loadSave } = await import('/src/save.js');
    const ok = saveGame(g);
    const data = loadSave();
    return { ok, level: data.player.level, gold: data.player.inventory.gold_ore, floor: data.dungeon.maxFloor };
  })()`);
  check('localStorage save', save.ok && save.gold === 3, JSON.stringify(save));

  // --- floor 25, boss, portal win ---
  const win = await cdp.eval(`(async () => {
    const g = __isekai;
    g.dungeon.maxFloor = 25;
    g.loadFloor(25);
    const boss = g.dungeon.boss;
    const info = { boss: !!boss, hp: boss && boss.maxHp, portal: !!g.dungeon.floorData.portal };
    // Five nights charged, standing on the portal.
    g.time = 700;
    g.player.x = g.dungeon.floorData.portal.x;
    g.player.y = g.dungeon.floorData.portal.y;
    g.interactTarget = g.computeInteractTarget();
    const beforeBossLabel = g.interactTarget && g.interactTarget.label;
    g.interact();
    const blockedByBoss = g.state === 'playing';
    if (boss) { boss.hp = 1; boss.hurt(g, 50, {}); }
    g.interactTarget = g.computeInteractTarget();
    g.interact();
    return { info, beforeBossLabel, blockedByBoss, state: g.state, charge: g.gateCharge, bossDead: g.dungeon.bossDead };
  })()`);
  check('floor 25 has boss + portal', win.info.boss && win.info.portal && win.info.hp === 500, JSON.stringify(win.info));
  check('portal blocked while boss lives', win.blockedByBoss, win.beforeBossLabel);
  check('portal wins after boss dies on night 5', win.state === 'win' && win.bossDead, JSON.stringify(win));

  // --- game over at dawn of day 6 ---
  const lose = await cdp.eval(`(() => {
    const g = __isekai;
    g.startNewGame('elf');
    g.time = 749.5;
    g.update(1.0);
    return { state: g.state, reason: g.endReason };
  })()`);
  check('game over at dawn of day 6', lose.state === 'gameover', lose.reason);

  // --- race bonuses ---
  const races = await cdp.eval(`(async () => {
    const g = __isekai;
    const out = {};
    for (const r of ['human','elf','beast','dwarf']) {
      g.startNewGame(r);
      const w = (await import('/src/gear.js')).makeWeapon(r === 'elf' ? 'bow' : 'sword', 0);
      g.player.addGear(w, true);
      g.player.equip(w);
      out[r] = { dmg: +g.player.damageOf().toFixed(1), def: g.player.defense(), speed: +g.player.speedNow().toFixed(1) };
    }
    return out;
  })()`);
  check('race bonuses differ', races.elf.dmg > races.human.dmg && races.dwarf.def > races.human.def, JSON.stringify(races));

  // --- survival systems ---
  const sys = await cdp.eval(`(async () => {
    const g = __isekai;
    const out = {};
    const tick = (p, secs) => { for (let i = 0; i < secs / 0.05; i++) p.update(0.05, g); };

    g.startNewGame('human');
    g.time = 30;
    g.player.hunger = 0; g.player.thirst = 0;
    const hp0 = g.player.hp;
    tick(g.player, 1.0);
    out.starveDamage = +(hp0 - g.player.hp).toFixed(1);

    g.startNewGame('human');
    g.time = 100; // night
    g.player.x = 80 * 32; g.player.y = 84 * 32;
    const w0 = g.player.warmth;
    tick(g.player, 2.0);
    out.warmthDrop = +(w0 - g.player.warmth).toFixed(1);
    g.player.warmth = 40;
    g.built.push({ type: 'campfire', x: g.player.x, y: g.player.y, hp: 70, maxHp: 70, heat: 175, light: 190, name: 'Campfire', t: 0 });
    tick(g.player, 1.0);
    out.warmthRise = +(g.player.warmth - 40).toFixed(1);

    // Nightfall charges the gate and starts a raid out of the gate.
    g.startNewGame('human');
    g.time = 89.5; g.lastNight = false;
    g.update(0.6);
    const first = { night: g.isNight(), charge: g.gateCharge, enemies: g.enemies.length };
    g.nightWaveTimer = 0;
    g.update(0.1);
    out.night = { ...first, spawned: g.enemies.length, raiders: g.enemies.filter(e => e.nightRaider).length };

    // Shelter rest heals 20 over 10 seconds.
    g.startNewGame('human');
    g.player.hp = 50; g.player.stamina = 10;
    const shelter = { type: 'shelter', x: g.player.x, y: g.player.y, hp: 140, maxHp: 140, heat: 60, light: 70, name: 'Shelter', t: 0 };
    g.built.push(shelter);
    g.player.startResting(g, shelter);
    tick(g.player, 10.5);
    out.rest = { hp: g.player.hp, stamina: Math.round(g.player.stamina), resting: !!g.player.resting };

    // Traps deal 20 once.
    g.startNewGame('human');
    const { Enemy } = await import('/src/enemies.js');
    const { updateBuilt } = await import('/src/crafting.js');
    g.built.push({ type: 'trap', x: 1000, y: 1000, hp: 1, maxHp: 1, name: 'Trap', t: 0 });
    const trapped = new Enemy('goblin', 1000, 1000, 1);
    g.enemies.push(trapped);
    const hpBefore = trapped.hp;
    updateBuilt(g, 0.016);
    out.trap = { lost: hpBefore - trapped.hp };

    // Ranged attack flies and hits.
    g.startNewGame('human');
    const { makeWeapon, makeArmor } = await import('/src/gear.js');
    const bow = makeWeapon('bow', 2);
    g.player.addGear(bow, true); g.player.equip(bow);
    const target = new Enemy('goblin', g.player.x + 150, g.player.y, 1);
    target.stunned = 99; target.aggro = 0;
    g.enemies.push(target);
    g.player.facing = 0; g.player.aimNode = null; g.player.attackCd = 0; g.player.stamina = 100;
    g.player.attack(g);
    const shots = g.projectiles.length;
    for (let i = 0; i < 40; i++) g.update(0.03);
    out.ranged = { shots, hit: target.hp < target.maxHp };

    // Shield blocking cuts incoming damage.
    g.startNewGame('human');
    const shield = makeArmor('shield', 3);
    g.player.addGear(shield, true); g.player.equip(shield);
    g.player.facing = 0;
    g.lastHitX = g.player.x + 20; g.lastHitY = g.player.y;
    const bhp = g.player.hp;
    g.player.blocking = true;
    g.player.takeDamage(g, 60, { angle: 0 });
    const blocked = bhp - g.player.hp;
    g.player.hp = 100; g.player.blocking = false; g.player.invuln = 0;
    g.player.takeDamage(g, 60, { angle: 0 });
    out.block = { blocked, unblocked: 100 - g.player.hp };

    // Death from damage.
    g.startNewGame('human');
    g.player.hp = 1;
    g.player.takeDamage(g, 50, {});
    out.death = g.state;

    // NPC / building interaction opens the shop panel and the buttons register.
    g.startNewGame('human');
    const market = g.world.buildings.find(b => b.kind === 'market');
    g.player.x = market.door.x; g.player.y = market.door.y - 10;
    g.interactTarget = g.computeInteractTarget();
    const targetLabel = g.interactTarget && g.interactTarget.label;
    g.interact();
    g.uiButtons = [];
    g.draw();
    out.market = { label: targetLabel, open: g.dialogs.open, buttons: g.uiButtons.length };
    g.dialogs.open = null;

    // Continue restores the saved run.
    const { saveGame, loadSave } = await import('/src/save.js');
    g.player.addBronze(1234);
    g.player.addItem('gold_ore', 2);
    const bronze = g.player.bronze;
    saveGame(g);
    const saved = loadSave();
    g.startNewGame('beast');
    g.continueGame(saved);
    out.continue = { bronzeMatch: g.player.bronze === bronze, gold: g.player.countItem('gold_ore'), race: g.player.race };
    return out;
  })()`);

  check('hunger/thirst zero drains HP', sys.starveDamage >= 1.5, `dmg=${sys.starveDamage}`);
  check('warmth falls at night, rises by fire', sys.warmthDrop > 2 && sys.warmthRise > 2, JSON.stringify({ drop: sys.warmthDrop, rise: sys.warmthRise }));
  check('nightfall charges gate + raid spawns', sys.night.night && sys.night.charge === 1 && sys.night.raiders > 0, JSON.stringify(sys.night));
  check('shelter rest heals 20 and refills stamina', sys.rest.hp >= 70 && sys.rest.stamina >= 100, JSON.stringify(sys.rest));
  check('trap hits for 20', sys.trap.lost === 20, JSON.stringify(sys.trap));
  check('ranged attack hits', sys.ranged.shots > 0 && sys.ranged.hit, JSON.stringify(sys.ranged));
  check('shield block reduces damage', sys.block.blocked < sys.block.unblocked, JSON.stringify(sys.block));
  check('death ends the run', sys.death === 'gameover', sys.death);
  check('market interaction opens panel', sys.market.open === 'market' && sys.market.buttons > 12, JSON.stringify(sys.market));
  check('continue restores saved run', sys.continue.bronzeMatch && sys.continue.gold === 2, JSON.stringify(sys.continue));

  // --- every panel draws and registers buttons ---
  const panels = await cdp.eval(`(async () => {
    const g = __isekai;
    const { openDialog } = await import('/src/ui.js');
    g.startNewGame('human');
    g.player.addItem('magic_wood', 20); g.player.addItem('stone', 12);
    const out = {};
    for (const kind of ['market', 'blacksmith', 'guild', 'craft', 'inventory', 'map']) {
      openDialog(g, kind);
      g.uiButtons = [];
      g.draw();
      out[kind] = g.uiButtons.length;
      g.dialogs.open = null;
    }
    for (const state of ['paused', 'help', 'settings', 'win', 'gameover']) {
      g.state = state;
      g.uiButtons = [];
      g.draw();
      out[state] = g.uiButtons.length;
      g.state = 'playing';
    }
    return out;
  })()`);
  const panelsOk = Object.values(panels).every((n) => n >= 1);
  check('all menus draw + have buttons', panelsOk, JSON.stringify(panels));

  if (cdp.errors.length) {
    console.log('\nBROWSER ERRORS:');
    for (const e of cdp.errors.slice(0, 20)) console.log('  ', e);
  }
  const fails = results.filter((r) => !r.ok);
  failed = fails.length > 0 || cdp.errors.length > 0;
  console.log(`\n${results.length - fails.length}/${results.length} checks passed, ${cdp.errors.length} browser errors`);
  ws.close();
} catch (err) {
  console.error('harness error:', err.message);
  failed = true;
} finally {
  chrome.kill();
  await sleep(300);
  process.exit(failed ? 1 : 0);
}
