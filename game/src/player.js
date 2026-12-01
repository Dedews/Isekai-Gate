// player.js — the one character you control: movement, the six needs, inventory, equipment,
// melee and ranged attacks, blocking, dashing, resting, leveling and loot pickup.

import {
  PLAYER_BASE_HP, PLAYER_BASE_STAMINA, PLAYER_SPEED, SPRINT_MULT, DASH_TIME, DASH_COST,
  DASH_COOLDOWN, CRIT_BASE, CRIT_MULT, RACES, ITEMS, RARITY, RARITIES, WEAPON_TYPES, TILE,
} from './config.js';
import { SPAWN as WORLD_SPAWN } from './world.js';
import { makeWeapon, makeArmor } from './gear.js';
import { Projectile, floatingText, particles, damageAfterDefense, ringEffect } from './combat.js';

export class Player {
  constructor(raceKey, name) {
    const race = RACES[raceKey] || RACES.human;
    this.race = raceKey in RACES ? raceKey : 'human';
    this.name = name || 'Wanderer';
    this.x = WORLD_SPAWN.tx * TILE + 16;
    this.y = WORLD_SPAWN.ty * TILE + 16;
    this.r = 12;
    this.facing = -Math.PI / 2;
    this.moving = false;
    this.walkT = 0;
    this.attackCd = 0;
    this.swingT = 0;
    this.swingDir = this.facing;
    this.dashT = 0;
    this.dashCd = 0;
    this.dashDir = { x: 0, y: 0 };
    this.invuln = 0;
    this.blocking = false;
    this.hurtFlash = 0;
    this.animT = 0;

    this.maxHp = PLAYER_BASE_HP * race.hpMult;
    this.hp = this.maxHp;
    this.stamina = PLAYER_BASE_STAMINA;
    this.maxStamina = PLAYER_BASE_STAMINA;
    this.hunger = 100;
    this.thirst = 100;
    this.warmth = 100;
    this.rest = 100;

    this.xp = 0;
    this.level = 1;
    this.bronze = 300; // 3 Silver
    this.inventory = {};
    this.gear = [];
    this.equipment = { weapon: null, body: null, helmet: null, shield: null, ring: null, amulet: null };
    this.tools = { axe: 0, pick: 0 }; // tier index -> TOOL_TIERS
    this.hotbar = ['potion_hp_s', 'potion_stamina', 'torch', 'campfire', 'cooked_meat', null];
    this.effects = { speed: 0, strength: 0, fire: 0, warmth: 0, poison: 0 };
    this.skillCd = 0;
    this.resting = null; // { shelter, t }
    this.deaths = 0;

    this.addItem('potion_hp_s', 3);
    this.addItem('torch', 2);
    this.addItem('water_flask', 1);
    this.addGear(makeWeapon('sword', 0), true);
    this.addGear(makeArmor('body', 0), true);
  }

  // ---------- derived stats ----------
  equipBonus() {
    const b = { def: 0, hp: 0, crit: 0, speed: 0, heal: 0, regen: 0, resist: 0, block: 0 };
    for (const slot of Object.keys(this.equipment)) {
      const g = this.equipment[slot];
      if (!g) continue;
      b.def += g.def || 0;
      b.hp += g.hp || 0;
      b.crit += g.crit || 0;
      b.speed += g.speed || 0;
      b.heal += g.healOnKill || 0;
      b.regen += g.regen || 0;
      b.resist += g.resist || 0;
      if (g.block) b.block = Math.max(b.block, g.block);
    }
    return b;
  }

  maxHpTotal() {
    const race = RACES[this.race];
    return Math.round(PLAYER_BASE_HP * race.hpMult + this.equipBonus().hp + (this.level - 1) * 8);
  }

  defense() {
    const race = RACES[this.race];
    const g = this.equipment;
    const shieldDef = (g.shield && !(g.weapon && g.weapon.twoHanded)) ? g.shield.def || 0 : 0;
    const armorDef = (g.body ? g.body.def || 0 : 0) + (g.helmet ? g.helmet.def || 0 : 0);
    return Math.round((armorDef + shieldDef + this.level * 1.5) * race.defMult);
  }

  damageOf(weapon) {
    const w = weapon || this.equipment.weapon;
    if (!w) return 4;
    const race = RACES[this.race];
    const mult = w.ranged ? race.bowMult : race.meleeMult;
    return w.dmg * mult * (this.effects.strength > 0 ? 1.4 : 1);
  }

  speedNow() {
    const race = RACES[this.race];
    const bonus = 1 + this.equipBonus().speed + (this.equipment.weapon?.speed || 0);
    let s = PLAYER_SPEED * race.speedMult * bonus;
    if (this.effects.speed > 0) s *= 1.35;
    if (this.hunger <= 0 || this.thirst <= 0) s *= 0.72;
    if (this.rest < 20) s *= 0.9;
    return s;
  }

  blockReduction() {
    if (this.equipment.weapon?.twoHanded) return 0;
    return this.equipment.shield?.block || 0;
  }

  toolMult(kind) {
    const tier = this.tools[kind] || 0;
    const base = [1, 1.5, 2, 3][tier] || 1;
    return base * (kind === 'pick' ? RACES[this.race].mineMult : 1);
  }

  // ---------- inventory ----------
  addItem(id, count = 1) {
    if (!ITEMS[id] || count <= 0) return;
    this.inventory[id] = (this.inventory[id] || 0) + count;
    this.autoHotbar(id);
  }

  autoHotbar(id) {
    const def = ITEMS[id];
    if (!def || (!def.use && !def.place)) return;
    if (this.hotbar.includes(id)) return;
    const slot = this.hotbar.indexOf(null);
    if (slot !== -1) this.hotbar[slot] = id;
  }

  countItem(id) { return this.inventory[id] || 0; }

  removeItem(id, count = 1) {
    if ((this.inventory[id] || 0) < count) return false;
    this.inventory[id] -= count;
    if (this.inventory[id] <= 0) {
      delete this.inventory[id];
      const h = this.hotbar.indexOf(id);
      if (h !== -1) this.hotbar[h] = null;
    }
    return true;
  }

  hasItems(cost) {
    return Object.entries(cost).every(([id, n]) => this.countItem(id) >= n);
  }

  payItems(cost) {
    if (!this.hasItems(cost)) return false;
    for (const [id, n] of Object.entries(cost)) this.removeItem(id, n);
    return true;
  }

  addGear(gear, autoEquip = true) {
    this.gear.push(gear);
    if (autoEquip && !this.equipment[gear.slot]) this.equip(gear);
    return gear;
  }

  equip(gear) {
    if (!gear) return;
    if (gear.kind === 'weapon' && gear.twoHanded && this.equipment.shield) {
      const shield = this.equipment.shield;
      this.equipment.shield = null;
      this.gear.push(shield);
    }
    const prev = this.equipment[gear.slot];
    this.gear = this.gear.filter((g) => g.id !== gear.id);
    this.equipment[gear.slot] = gear;
    if (prev) this.gear.push(prev);
    this.maxHp = this.maxHpTotal();
    if (this.hp > this.maxHp) this.hp = this.maxHp;
  }

  unequip(slot) {
    const g = this.equipment[slot];
    if (!g) return;
    this.equipment[slot] = null;
    this.gear.push(g);
    this.maxHp = this.maxHpTotal();
    if (this.hp > this.maxHp) this.hp = this.maxHp;
  }

  sellGear(gear) {
    this.gear = this.gear.filter((g) => g.id !== gear.id);
    return 0;
  }

  // ---------- consumables ----------
  useItem(id, game) {
    const def = ITEMS[id];
    if (!def || !def.use || this.countItem(id) <= 0) return false;
    if (!this.removeItem(id, 1)) return false;
    switch (def.use) {
      case 'heal':
        this.heal(def.amount);
        floatingText(game, this.x, this.y - 30, `+${def.amount} HP`, '#8fe08f', 15);
        break;
      case 'stamina':
        this.stamina = Math.min(this.maxStamina, this.stamina + def.amount);
        floatingText(game, this.x, this.y - 30, `+${def.amount} STA`, '#b6e08a', 15);
        break;
      case 'cure':
        this.effects.poison = 0;
        this.heal(20);
        floatingText(game, this.x, this.y - 30, 'Cured', '#c0b0f0', 15);
        break;
      case 'speed': this.effects.speed = 20; break;
      case 'strength': this.effects.strength = 20; break;
      case 'fire': this.effects.fire = 45; break;
      case 'warmth': this.warmth = 100; this.effects.warmth = 40; break;
      default: break;
    }
    game.audio.play('pickup');
    return true;
  }

  useHotbar(index, game) {
    const id = this.hotbar[index];
    if (!id) return false;
    const def = ITEMS[id];
    if (!def) return false;
    if (def.place) return game.placeBuilding(id);
    return this.useItem(id, game);
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  takeDamage(game, raw, opts = {}) {
    if (this.invuln > 0 || game.state === 'gameover') return;
    let dmg = raw;
    const sourceAngle = opts.angle ?? Math.atan2(game.lastHitY - this.y, game.lastHitX - this.x);

    if (this.blocking && this.blockReduction() > 0) {
      let diff = Math.abs(((sourceAngle - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 1.3) {
        dmg *= 1 - this.blockReduction();
        this.stamina = Math.max(0, this.stamina - 8);
        floatingText(game, this.x, this.y - 34, 'BLOCK', '#9fd0ff', 14, -30);
        particles(game, this.x + Math.cos(this.facing) * 18, this.y + Math.sin(this.facing) * 18, '#9fd0ff', 6, 80, 2, 0.25);
      }
    }
    const def = this.defense();
    dmg = damageAfterDefense(dmg, def);
    if (this.effects.fire > 0 && opts.kind === 'fire') dmg = Math.round(dmg * 0.5);
    dmg = Math.max(1, dmg);
    this.hp -= dmg;
    this.hurtFlash = 0.25;
    game.camera.shake = Math.min(10, game.camera.shake + 5);
    game.audio.play('hurt');
    floatingText(game, this.x, this.y - 26, `-${dmg}`, '#ff8a7a', 16, -34);
    particles(game, this.x, this.y, '#c2453f', 8, 110, 3, 0.4);
    if (this.resting) this.stopResting(game);
    if (this.hp <= 0) {
      this.hp = 0;
      game.onPlayerDeath();
    }
  }

  gainXp(n, game) {
    const mult = RACES[this.race].xpMult;
    this.xp += Math.round(n * mult);
    let need = this.xpToNext();
    while (this.xp >= need) {
      this.xp -= need;
      this.level++;
      this.maxHp = this.maxHpTotal();
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.maxStamina += 3;
      this.stamina = this.maxStamina;
      need = this.xpToNext();
      game.audio.play('level');
      floatingText(game, this.x, this.y - 46, `LEVEL ${this.level}!`, '#ffe07a', 20, -40);
      game.toast(`Level ${this.level}! Max HP ${this.maxHp}.`);
      ringEffect(game, this.x, this.y, 60, '#ffe07a');
    }
  }

  xpToNext() { return 55 + this.level * 48; }

  addBronze(n) {
    this.bronze += n;
    if (this.bronze < 0) this.bronze = 0;
  }

  // ---------- per-frame ----------
  update(dt, game) {
    this.animT += dt;
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.swingT > 0) this.swingT -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.skillCd > 0) this.skillCd -= dt;
    for (const k of Object.keys(this.effects)) {
      if (this.effects[k] > 0) this.effects[k] = Math.max(0, this.effects[k] - dt);
    }

    // --- needs ---
    this.hunger = Math.max(0, this.hunger - dt / 20);
    this.thirst = Math.max(0, this.thirst - dt / 15);
    const night = game.isNight();
    const heat = game.heatNear(this.x, this.y);
    const indoors = game.nearShelter(this.x, this.y) || this.resting;
    if (this.effects.warmth <= 0) {
      if (heat) this.warmth = Math.min(100, this.warmth + dt * 9);
      else if (indoors) this.warmth = Math.min(100, this.warmth + dt * 3);
      else if (night) this.warmth = Math.max(0, this.warmth - dt * 1.15);
      else this.warmth = Math.min(100, this.warmth + dt * 1.4);
    }
    this.rest = Math.max(0, this.rest - dt / 40 * (this.resting ? 0 : 1));
    if (this.resting) this.rest = Math.min(100, this.rest + dt * 8);

    if (this.hunger <= 0) this.hp -= dt;
    if (this.thirst <= 0) this.hp -= dt;
    if (this.warmth <= 0) this.hp -= dt;
    if (this.effects.poison > 0) this.hp -= dt * 1.2;
    const regen = this.equipBonus().regen;
    if (regen > 0 && this.hunger > 25 && this.thirst > 25) this.hp += regen * dt;
    if (this.hp <= 0) { this.hp = 0; game.onPlayerDeath(); return; }
    this.hp = Math.min(this.maxHp, this.hp);

    // Stamina.
    const sprinting = game.input.down('sprint') && this.moving && this.stamina > 1;
    if (!sprinting && !this.blocking) this.stamina = Math.min(this.maxStamina, this.stamina + dt * 13);

    // --- movement ---
    if (this.resting) {
      this.resting.t += dt;
      if (this.resting.t >= 10) this.finishResting(game);
      if (game.input.axis().x || game.input.axis().y || game.input.hit('interact')) this.stopResting(game);
    }

    let ax = 0, ay = 0;
    if (!this.resting && game.state === 'playing') {
      const a = game.input.axis();
      ax = a.x; ay = a.y;
    }
    this.moving = ax !== 0 || ay !== 0;
    if (this.moving) {
      this.walkT += dt * (sprinting ? 11 : 8);
      this.facing = Math.atan2(ay, ax);
      if (sprinting) this.stamina = Math.max(0, this.stamina - dt * 11);
    }

    if (game.input.mouse.x !== undefined && game.state === 'playing' && !this.resting) {
      const w = game.screenToWorld(game.input.mouse.x, game.input.mouse.y);
      const aim = Math.atan2(w.y - this.y, w.x - this.x);
      if (!this.moving || this.attackCd > 0) this.facing = aim;
      this.aim = aim;
    }

    // Dash.
    if (game.input.hit('dash') && this.dashCd <= 0 && this.stamina >= DASH_COST && game.state === 'playing') {
      this.stamina -= DASH_COST;
      this.dashT = DASH_TIME;
      this.dashCd = DASH_COOLDOWN;
      this.invuln = DASH_TIME + 0.05;
      this.dashDir = this.moving ? { x: ax, y: ay } : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
      game.audio.play('swing');
      particles(game, this.x, this.y, '#d8c9a6', 8, 90, 3, 0.35);
    }

    let sp = this.speedNow() * (sprinting ? SPRINT_MULT : 1);
    if (this.effects.poison > 0) sp *= 0.9;
    if (this.dashT > 0) {
      this.dashT -= dt;
      const dashSpeed = 520;
      game.moveEntity(this, this.dashDir.x * dashSpeed * dt, this.dashDir.y * dashSpeed * dt, this.r);
    } else {
      game.moveEntity(this, ax * sp * dt, ay * sp * dt, this.r);
    }

    // Blocking.
    this.blocking = (game.input.down('block') || game.input.mouse.right) && this.blockReduction() > 0 && !this.resting;

    // Attacks.
    if (game.state === 'playing' && !this.resting) {
      if (game.input.mouse.down) this.attack(game);
      if (game.input.hit('skill')) this.useSkill(game);
    }
  }

  startResting(game, shelter) {
    if (!shelter || shelter.hp <= 0) return;
    this.resting = { shelter, t: 0 };
    game.toast('Resting in the shelter — monsters can still reach you.');
  }

  stopResting(game) {
    if (!this.resting) return;
    this.resting = null;
    game.toast('You get up.');
  }

  finishResting(game) {
    this.stamina = this.maxStamina;
    this.heal(20);
    this.rest = 100;
    this.resting = null;
    game.audio.play('level');
    game.toast('Rested: stamina refilled and 20 HP restored.');
    floatingText(game, this.x, this.y - 34, '+20 HP', '#8fe08f', 16);
  }

  attack(game) {
    if (this.attackCd > 0) return;
    const weapon = this.equipment.weapon;
    const wtype = weapon ? weapon.wtype : 'fist';
    const def = weapon ? WEAPON_TYPES[wtype] : { dmg: 4, reach: 36, arc: 1.4, cd: 0.45, ranged: false };
    const cost = def.ranged ? 2 : 3;
    if (this.stamina < cost) {
      if (this.stamina <= 0) return;
    }
    this.stamina = Math.max(0, this.stamina - cost);
    this.attackCd = def.cd;
    this.swingT = 0.22;
    this.swingDir = this.facing;
    const dmg = this.damageOf(weapon);
    const crit = CRIT_BASE + this.equipBonus().crit + (RARITY[RARITIES[weapon?.rarity ?? 0]].crit || 0);
    const isCrit = Math.random() < crit;
    const finalDmg = Math.round(dmg * (isCrit ? CRIT_MULT : 1));
    game.stats.swings++;

    game.audio.play('swing');

    if (def.ranged) {
      const projColor = wtype === 'staff' ? '#c08cff' : '#e6d7ae';
      game.projectiles.push(new Projectile({
        x: this.x + Math.cos(this.facing) * 22,
        y: this.y + Math.sin(this.facing) * 22,
        vx: Math.cos(this.facing) * 620,
        vy: Math.sin(this.facing) * 620,
        dmg: finalDmg, from: 'player',
        kind: wtype === 'staff' ? 'bolt' : 'arrow',
        color: projColor, life: def.reach / 620,
      }));
      return;
    }

    const reach = def.reach;
    const arc = def.arc;
    let hitAny = false;

    // Enemies in the swing arc.
    for (const e of game.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d > reach + e.radius) continue;
      const ang = Math.atan2(e.y - this.y, e.x - this.x);
      const diff = Math.abs(((ang - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > arc / 2 + 0.25) continue;
      e.hurt(game, finalDmg, { crit: isCrit, angle: ang });
      hitAny = true;
      if (weapon?.healOnKill) { /* applied on kill below */ }
    }

    // Wildlife in the swing arc.
    for (const w of game.world.wildlife) {
      if (!w.alive) continue;
      const d = Math.hypot(w.x - this.x, w.y - this.y);
      if (d > reach + 16) continue;
      const ang = Math.atan2(w.y - this.y, w.x - this.x);
      const diff = Math.abs(((ang - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > arc / 2 + 0.3) continue;
      w.hp -= finalDmg;
      w.hitFlash = 0.2;
      game.audio.play('hit');
      particles(game, w.x, w.y, '#c2453f', 5, 70, 2, 0.3);
      if (w.hp <= 0) {
        w.alive = false;
        w.respawn = 70;
        game.stats.hunted++;
        const loot = w.kind === 'boar' ? [['meat', 2], ['hide', 1]] : w.kind === 'deer' ? [['meat', 2], ['hide', 1]] : [['meat', 1], ['hide', 1]];
        for (const [id, n] of loot) game.spawnLoot(w.x, w.y, id, n);
        this.gainXp(10, game);
      }
      hitAny = true;
    }

    // Resource nodes clickable with a swing.
    const node = game.world.nodeAt(this.x + Math.cos(this.facing) * reach * 0.6, this.y + Math.sin(this.facing) * reach * 0.6, reach);
    const aimNode = this.aimNode;
    const target = aimNode || node;
    if (target) {
      game.harvestNode(target);
      hitAny = true;
    }

    if (hitAny) {
      ringEffect(game, this.x + Math.cos(this.facing) * reach * 0.5, this.y + Math.sin(this.facing) * reach * 0.5, reach * 0.7, isCrit ? '#ffd166' : '#f0e6c8');
    }
  }

  useSkill(game) {
    const w = this.equipment.weapon;
    if (!w || !w.skill) { game.toast('No weapon skill. A Legendary weapon carries one.'); return; }
    if (this.skillCd > 0) { game.toast(`Storm Spin ready in ${this.skillCd.toFixed(1)}s`); return; }
    if (this.stamina < 30) { game.toast('Not enough stamina for Storm Spin.'); return; }
    this.skillCd = 12;
    this.stamina -= 30;
    game.audio.play('crit');
    ringEffect(game, this.x, this.y, 130, '#ef9a3c');
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - this.x, e.y - this.y) < 140) e.hurt(game, this.damageOf(w) * 2, { crit: true });
    }
    particles(game, this.x, this.y, '#ef9a3c', 26, 200, 4, 0.6);
    game.toast('Storm Spin!');
  }
}
