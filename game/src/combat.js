// combat.js — the damage formula, hit sparks, floating numbers and projectiles.
// Anything that hurts or is hurt goes through here, so the numbers stay consistent.

import { VIEW_W, VIEW_H, PALETTE } from './config.js';

export function damageAfterDefense(raw, def) {
  return Math.max(1, Math.round(raw * 100 / (def + 100)));
}

export function critChance(base, gear) {
  return Math.min(0.85, base + (gear.crit || 0));
}

export function floatingText(game, x, y, text, color = '#fff', size = 16, vy = -34) {
  game.floaters.push({ x, y, text, color, size, life: 1.1, maxLife: 1.1, vy });
}

export function particles(game, x, y, color, count = 8, speed = 90, size = 3, life = 0.5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.9);
    game.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: life * (0.6 + Math.random() * 0.8), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.9),
    });
  }
}

export function ringEffect(game, x, y, radius, color = '#ffe9a8') {
  game.rings.push({ x, y, r: 6, maxR: radius, color, life: 0.35 });
}

export class Projectile {
  constructor(opts) {
    this.x = opts.x; this.y = opts.y;
    this.vx = opts.vx; this.vy = opts.vy;
    this.dmg = opts.dmg;
    this.from = opts.from; // 'player' | 'enemy'
    this.kind = opts.kind || 'arrow';
    this.color = opts.color || '#e8dbb0';
    this.life = opts.life ?? 1.5;
    this.radius = opts.radius ?? 6;
    this.pierce = opts.pierce ?? false;
    this.dead = false;
    this.trail = [];
  }

  update(dt, game) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 6) this.trail.shift();
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Terrain and built walls stop projectiles.
    if (game.areaSolidAt(this.x, this.y, 3)) {
      particles(game, this.x, this.y, this.color, 5, 60, 2, 0.3);
      this.dead = true; return;
    }

    if (this.from === 'player') {
      for (const e of game.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - this.x, e.y - this.y) < e.radius + this.radius) {
          e.hurt(game, this.dmg, { source: 'ranged' });
          ringEffect(game, this.x, this.y, 18, this.color);
          if (!this.pierce) this.dead = true;
          break;
        }
      }
    } else {
      const p = game.player;
      if (Math.hypot(p.x - this.x, p.y - this.y) < 16 + this.radius) {
        p.takeDamage(game, this.dmg, { kind: 'projectile', angle: Math.atan2(this.y - p.y, this.x - p.x) });
        this.dead = true;
      }
      for (const b of game.built) {
        if (b.type !== 'fence' || b.hp <= 0) continue;
        if (Math.hypot(b.x - this.x, b.y - this.y) < 20) {
          b.hp -= this.dmg;
          particles(game, this.x, this.y, '#c8a25c', 6, 70, 2, 0.4);
          this.dead = true;
        }
      }
    }
  }

  draw(ctx, cam) {
    const x = this.x - cam.x, y = this.y - cam.y;
    if (x < -50 || y < -50 || x > VIEW_W + 50 || y > VIEW_H + 50) return;
    ctx.save();
    ctx.strokeStyle = this.color;
    ctx.lineWidth = this.kind === 'bolt' ? 5 : 3;
    ctx.globalAlpha = 0.9;
    const ang = Math.atan2(this.vy, this.vx);
    if (this.kind === 'bolt') {
      ctx.shadowBlur = 14; ctx.shadowColor = this.color;
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fillStyle = this.color; ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(ang) * 18, y - Math.sin(ang) * 18);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function updateEffects(game, dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
    p.vy += 30 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  for (const f of game.floaters) {
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= 0.92;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);

  for (const r of game.rings) {
    r.life -= dt;
    r.r += (r.maxR - r.r) * Math.min(1, dt * 14);
  }
  game.rings = game.rings.filter((r) => r.life > 0);

  for (const pr of game.projectiles) pr.update(dt, game);
  game.projectiles = game.projectiles.filter((p) => !p.dead);

  // Ground loot drifts toward the player when close, then is collected.
  const p = game.player;
  for (const it of game.loot) {
    it.life -= dt;
    it.z = Math.max(0, it.z - dt * 40);
    const d = Math.hypot(p.x - it.x, p.y - it.y);
    if (d < 96) {
      const a = Math.atan2(p.y - it.y, p.x - it.x);
      it.x += Math.cos(a) * 180 * dt;
      it.y += Math.sin(a) * 180 * dt;
    }
    if (d < 26) {
      p.addItem(it.id, it.count);
      game.stats.gathered += it.count;
      game.audio.play('pickup');
      floatingText(game, it.x, it.y - 8, `+${it.count} ${it.name || ''}`.trim(), '#ffe9a8', 13, -24);
      it.dead = true;
    }
  }
  game.loot = game.loot.filter((it) => !it.dead && it.life > 0);

  // Hit flashes on corpses and enemies.
  for (const e of game.enemies) if (e.hitFlash > 0) e.hitFlash -= dt;
}

export function spawnLoot(game, x, y, id, count, name) {
  game.loot.push({
    x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20,
    z: 10, id, count, name, life: 30,
  });
}

export function drawParticles(ctx, cam, game) {
  for (const p of game.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const x = p.x - cam.x, y = p.y - cam.y;
    ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  for (const r of game.rings) {
    ctx.globalAlpha = Math.max(0, r.life / 0.35) * 0.7;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x - cam.x, r.y - cam.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawFloaters(ctx, cam, game) {
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    const a = Math.max(0, Math.min(1, f.life / f.maxLife * 1.6));
    ctx.globalAlpha = a;
    ctx.font = `bold ${f.size}px "Trebuchet MS", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,14,24,0.85)';
    const x = f.x - cam.x, y = f.y - cam.y;
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}

export function drawLoot(ctx, cam, game, time) {
  for (const it of game.loot) {
    const x = it.x - cam.x, y = it.y - cam.y - it.z;
    const bob = Math.sin(time * 4 + it.x) * 2;
    ctx.globalAlpha = Math.min(1, it.life / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + it.z + 6, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x - 4, y - 4 + bob, 8, 8);
    ctx.fillStyle = '#c8963a';
    ctx.fillRect(x - 2, y - 2 + bob, 4, 4);
    ctx.globalAlpha = 1;
  }
}

export { PALETTE };
