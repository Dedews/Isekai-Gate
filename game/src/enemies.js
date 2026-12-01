// enemies.js — monsters in five tiers, their chase/attack AI, night raids out of the Arunika Gate
// and the populations that fill the dungeon floors. Deeper floors scale HP and damage by ~3%.

import { ENEMY_TYPES, NIGHT_POOLS, DUNGEON_POOLS, TILE, WORLD_W, WORLD_H } from './config.js';
import { GATE_POS } from './world.js';
import { floatingText, particles, Projectile, damageAfterDefense } from './combat.js';

let enemyId = 1;

export class Enemy {
  constructor(typeId, x, y, floor = 0) {
    const type = ENEMY_TYPES[typeId];
    this.id = enemyId++;
    this.typeId = typeId;
    this.type = type;
    this.x = x; this.y = y;
    this.floor = floor;
    // Monsters grow ~3% per floor; the Ogre King keeps the numbers the design gives him.
    const scale = type.fixed ? 1 : 1 + Math.max(0, floor - 1) * 0.03;
    this.maxHp = Math.round(type.hp * scale);
    this.hp = this.maxHp;
    this.dmg = Math.round(type.dmg * scale);
    this.speed = type.speed;
    this.radius = type.radius;
    this.aggro = type.aggro;
    this.boss = !!type.boss;
    this.ranged = !!type.ranged;
    this.homeX = x; this.homeY = y;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.wanderTimer = Math.random() * 2;
    this.attackCd = 0.6;
    this.windup = 0;
    this.hitFlash = 0;
    this.dead = false;
    this.animT = Math.random() * 6;
    this.facing = 0;
    this.shootCd = 2;
    this.slamCd = 4;
    this.stunned = 0;
    this.nightRaider = false;
  }

  hurt(game, amount, opts = {}) {
    if (this.dead) return;
    const dmg = Math.max(1, Math.round(amount));
    this.hp -= dmg;
    this.hitFlash = 0.18;
    game.audio.play(opts.crit ? 'crit' : 'hit');
    floatingText(game, this.x, this.y - this.radius - 8,
      opts.crit ? `${dmg}!` : `${dmg}`, opts.crit ? '#ffd166' : '#ffe9e0', opts.crit ? 19 : 15, -38);
    particles(game, this.x, this.y - 6, opts.crit ? '#ffd166' : '#d06050', opts.crit ? 10 : 6, 130, 3, 0.4);
    if (this.hp <= 0) this.die(game);
    else if (this.boss) { /* stays engaged */ }
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    game.audio.play(this.boss ? 'boss' : 'die');
    particles(game, this.x, this.y, this.type.color, this.boss ? 40 : 14, this.boss ? 220 : 120, 4, 0.7);
    game.stats.kills++;
    game.stats.killsByType[this.typeId] = (game.stats.killsByType[this.typeId] || 0) + 1;
    game.player.gainXp(this.type.xp, game);
    const weapon = game.player.equipment.weapon;
    if (weapon?.healOnKill) game.player.heal(weapon.healOnKill);
    for (const drop of this.type.drop || []) {
      if (Math.random() < drop.chance) game.spawnLoot(this.x, this.y, drop.id, 1 + Math.floor(Math.random() * 2));
    }
    if (this.boss) {
      game.onBossDefeated(this);
      game.camera.shake = 16;
    }
    // Fleeing wave members leave the field.
    game.floaters.push({
      x: this.x, y: this.y - 30, text: this.type.name.toUpperCase() + ' DOWN',
      color: '#ffcf8a', size: 13, life: 1.2, maxLife: 1.2, vy: -20,
    });
  }

  update(dt, game) {
    if (this.dead) return;
    const p = game.player;
    if (this.hitFlash > 0) this.hitFlash -= dt;
    if (this.stunned > 0) { this.stunned -= dt; return; }
    if (this.attackCd > 0) this.attackCd -= dt;
    this.animT += dt;

    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy);
    const engaged = dist < this.aggro || (this.boss && dist < 1200);
    this.facing = Math.atan2(dy, dx);

    if (this.windup > 0) {
      this.windup -= dt;
      if (this.windup <= 0) this.strike(game);
      return;
    }

    // Boss: ground slam telegraph.
    if (this.boss) {
      this.slamCd -= dt;
      if (this.slamCd <= 0 && dist < 220) {
        this.slamCd = 6.5;
        this.windup = 0.85;
        this.slam = true;
        game.audio.play('gate');
      }
      this.chargeCd = (this.chargeCd || 0) - dt;
      if (this.chargeCd <= 0 && dist > 240 && dist < 700) {
        this.chargeCd = 5;
        this.chargeT = 0.7;
        this.chargeDir = Math.atan2(dy, dx);
        game.bossTelegraph = { x: this.x, y: this.y, dir: this.chargeDir, t: 0.7 };
      }
      if (this.chargeT > 0) {
        this.chargeT -= dt;
        const sp = 470;
        game.moveEntity(this, Math.cos(this.chargeDir) * sp * dt, Math.sin(this.chargeDir) * sp * dt, this.radius * 0.8);
        if (Math.hypot(p.x - this.x, p.y - this.y) < this.radius + 26 && this.chargeHitT !== p) {
          p.takeDamage(game, this.dmg * 0.8, { angle: Math.atan2(this.y - p.y, this.x - p.x), kind: 'charge' });
          this.chargeHitT = p;
        }
        return;
      }
    }

    if (this.ranged && engaged) {
      this.shootCd -= dt;
      const want = 220;
      const move = dist > want + 30 ? 1 : dist < want - 60 ? -0.8 : 0;
      if (move !== 0) {
        game.moveEntity(this, Math.cos(this.facing) * this.speed * move * dt, Math.sin(this.facing) * this.speed * move * dt, this.radius);
      }
      if (this.shootCd <= 0) {
        this.shootCd = 1.9;
        game.projectiles.push(new Projectile({
          x: this.x, y: this.y,
          vx: Math.cos(this.facing) * 330, vy: Math.sin(this.facing) * 330,
          dmg: this.dmg, from: 'enemy', kind: 'bolt', color: '#c05ce0', life: 2.2,
        }));
        game.audio.play('swing');
      }
      return;
    }

    if (engaged) {
      const stop = this.radius + 18;
      if (dist > stop) {
        // Chase, sliding along whatever blocks the way.
        const sp = this.speed * (this.nightRaider ? 1.06 : 1);
        game.moveEntity(this, Math.cos(this.facing) * sp * dt, Math.sin(this.facing) * sp * dt, this.radius);
      } else if (this.attackCd <= 0) {
        this.attackCd = this.boss ? 1.5 : 1.15;
        this.windup = 0.32;
        this.slam = false;
      }
      // Monsters smash fences and shelters in their path.
      for (const b of game.built) {
        if ((b.type !== 'fence' && b.type !== 'shelter') || b.hp <= 0) continue;
        if (Math.hypot(b.x - this.x, b.y - this.y) < 34 && this.attackCd <= 0.4) {
          b.hp -= this.dmg;
          particles(game, b.x, b.y, '#c8a25c', 5, 70, 2, 0.3);
          if (b.hp <= 0) { game.toast(`A ${b.name || b.type} was destroyed!`); game.audio.play('trap'); }
        }
      }
    } else {
      // Idle wander around the spawn point.
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) {
        this.wanderTimer = 1.4 + Math.random() * 2.6;
        this.wanderAngle = Math.random() * Math.PI * 2;
      }
      if (Math.hypot(this.x - this.homeX, this.y - this.homeY) > 120) {
        this.wanderAngle = Math.atan2(this.homeY - this.y, this.homeX - this.x);
      }
      game.moveEntity(this, Math.cos(this.wanderAngle) * this.speed * 0.32 * dt, Math.sin(this.wanderAngle) * this.speed * 0.32 * dt, this.radius);
    }
  }

  strike(game) {
    const p = game.player;
    const dist = Math.hypot(p.x - this.x, p.y - this.y);
    if (this.slam) {
      this.slam = false;
      const radius = 150;
      game.rings.push({ x: this.x, y: this.y, r: 10, maxR: radius, color: '#ff8a4a', life: 0.5 });
      game.camera.shake = 12;
      game.audio.play('trap');
      if (dist < radius) p.takeDamage(game, this.dmg * 1.2, { kind: 'slam', angle: Math.atan2(this.y - p.y, this.x - p.x) });
      return;
    }
    const reach = this.radius + 34;
    // A short forward cone, so sidestepping a wind-up works.
    const ang = Math.atan2(p.y - this.y, p.x - this.x);
    const diff = Math.abs(((ang - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (dist < reach && diff < 1.1) {
      game.lastHitX = this.x; game.lastHitY = this.y;
      // The angle is the direction from the player to the attacker, which is what a block faces.
      p.takeDamage(game, this.dmg, { angle: Math.atan2(this.y - p.y, this.x - p.x), kind: 'melee' });
    }
  }

  drawBody(ctx, screenX, screenY, flash) {
    // Drawn by render.js through drawEnemy(); this exists so renderers share the data.
    return { x: screenX, y: screenY, flash };
  }
}

// --- spawners ---

export function spawnNightRaid(game, nightIndex) {
  const pool = NIGHT_POOLS[Math.min(nightIndex - 1, NIGHT_POOLS.length - 1)];
  const count = 2 + nightIndex;
  const gx = GATE_POS.tx * TILE + 16;
  const gy = GATE_POS.ty * TILE + 16;
  const spawned = [];
  for (let i = 0; i < count; i++) {
    const typeId = pool[Math.floor(Math.random() * pool.length)];
    const ang = Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    const ex = gx + Math.cos(ang) * (60 + Math.random() * 90);
    const ey = gy + Math.abs(Math.sin(ang)) * (40 + Math.random() * 60);
    const e = new Enemy(typeId, ex, ey, 0);
    e.nightRaider = true;
    e.aggro = 900;
    const hpScale = 1 + nightIndex * 0.12;
    e.maxHp = Math.round(e.maxHp * hpScale);
    e.hp = e.maxHp;
    e.dmg = Math.round(e.dmg * (1 + nightIndex * 0.08));
    game.enemies.push(e);
    spawned.push(e);
  }
  return spawned;
}

export function spawnDungeonPopulation(game, floor) {
  const band = Math.min(DUNGEON_POOLS.length - 1, Math.floor((floor - 1) / 4));
  const pool = DUNGEON_POOLS[band];
  const count = floor >= 25 ? 0 : 3 + Math.min(4, Math.floor(floor / 5));
  const room = game.dungeon.floorData;
  const made = [];
  for (let i = 0; i < count; i++) {
    const r = room.rooms[1 + Math.floor(Math.random() * Math.max(1, room.rooms.length - 1))] || room.rooms[0];
    const typeId = pool[Math.floor(Math.random() * pool.length)];
    let x = (r.x + 1 + Math.random() * (r.w - 2)) * TILE + 16;
    let y = (r.y + 1 + Math.random() * (r.h - 2)) * TILE + 16;
    for (let tries = 0; tries < 20 && game.areaSolidAt(x, y, 16); tries++) {
      x = (r.x + 1 + Math.random() * (r.w - 2)) * TILE + 16;
      y = (r.y + 1 + Math.random() * (r.h - 2)) * TILE + 16;
    }
    made.push(new Enemy(typeId, x, y, floor));
  }
  if (floor === 25) {
    const boss = new Enemy('ogre_king', (room.rooms[0].x + room.rooms[0].w / 2) * TILE, (room.rooms[0].y + room.rooms[0].h / 2) * TILE, 25);
    game.enemies.push(boss);
    game.dungeon.boss = boss;
    made.push(boss);
  }
  game.enemies.push(...made.filter((e) => e.typeId !== 'ogre_king'));
  return made;
}

// Keeps monsters inside the map and away from the village well.
export function clampToWorld(e) {
  e.x = Math.max(TILE, Math.min((WORLD_W - 1) * TILE, e.x));
  e.y = Math.max(TILE, Math.min((WORLD_H - 1) * TILE, e.y));
}

export { damageAfterDefense };
