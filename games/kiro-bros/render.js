// render.js: draws a Kiro Bros fight: the editor background and stage, the
// fighters (pixel art, squash and stretch, a shield bubble, the hit circles
// of an attack), projectiles, markers for a fighter off screen, and the HUD.
// It reads the world and never changes it.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const W = Kit.WIDTH;
  const H = Kit.HEIGHT;
  const SPRITE_W = 14;
  const SPRITE_H = 18;
  const PURPLE = '#9046ff';
  const TOKEN_COLORS = ['#3b2a6e', '#2f4a7a', '#47306e', '#2a5a5a', '#5a3a6a'];

  const codeLines = Array.from({ length: 22 }, (_, i) => {
    const tokens = [];
    let x = 0;
    const count = 3 + Math.floor(Kit.random(0, 4));
    for (let t = 0; t < count; t++) {
      const width = 8 + Math.floor(Kit.random(0, 26));
      tokens.push({ x, width, color: TOKEN_COLORS[Math.floor(Kit.random(0, TOKEN_COLORS.length))] });
      x += width + 4;
    }
    return { y: i * 9, indent: Math.floor(Kit.random(0, 3)) * 8, tokens };
  });
  const whitePalettes = {};

  /** Draw the editor: dark bands, faint code, a gutter of line numbers. */
  function background(ctx, time) {
    ctx.fillStyle = '#120d20';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#17112a';
    ctx.fillRect(0, 60, W, 60);
    const scroll = Math.floor(time * 4) % 9;
    codeLines.forEach((line) => {
      const y = line.y - scroll;
      line.tokens.forEach((t) => {
        ctx.fillStyle = t.color;
        ctx.fillRect(22 + line.indent + t.x, y + 2, t.width, 3);
      });
    });
    ctx.fillStyle = '#0d0918';
    ctx.fillRect(0, 0, 18, H);
    for (let i = 0; i < 20; i++) Kit.text(ctx, String(i + 1 + Math.floor(time / 2.25)), 15, i * 9 + 1, { color: '#3a2d63', align: 'right' });
    ctx.fillStyle = '#0d0918';
    ctx.fillRect(W - 14, 0, 14, H);
  }

  /** Draw the stage: the main block, the tabs (soft platforms) and the respawn platform. */
  function stage(ctx, st, world) {
    st.solids.forEach((s) => {
      ctx.fillStyle = '#251a45';
      ctx.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
      ctx.fillStyle = '#322560';
      for (let y = s.y0 + 6; y < s.y1 - 2; y += 6) ctx.fillRect(s.x0 + 6, y, ((y * 7) % 70) + 30, 2);
      ctx.fillStyle = '#b58cff';
      ctx.fillRect(s.x0, s.y0, s.x1 - s.x0, 2);
      ctx.fillStyle = PURPLE;
      ctx.fillRect(s.x0, s.y0 + 2, s.x1 - s.x0, 1);
    });
    st.platforms.forEach((p) => {
      ctx.fillStyle = '#3a2a70';
      ctx.fillRect(p.x0, p.y, p.x1 - p.x0, 9);
      ctx.fillStyle = '#c9a8ff';
      ctx.fillRect(p.x0, p.y, p.x1 - p.x0, 2);
      Kit.text(ctx, p.label.replace('requirements', 'reqs'), (p.x0 + p.x1) / 2, p.y + 3, { color: '#a58ae0', align: 'center' });
    });
    world.plats.forEach((p) => {
      ctx.fillStyle = p.life < 40 && p.life % 6 < 3 ? '#ffffff' : '#ffcf3f';
      ctx.fillRect(p.x0, p.y, p.x1 - p.x0, 3);
      ctx.fillStyle = '#7a5a10';
      ctx.fillRect(p.x0 + 2, p.y + 3, p.x1 - p.x0 - 4, 1);
    });
  }

  function white(sprite) {
    if (!whitePalettes[sprite.color]) {
      whitePalettes[sprite.color] = Object.fromEntries(Object.keys(sprite.palette).map((k) => [k, '#ffffff']));
    }
    return whitePalettes[sprite.color];
  }

  /** Draw fighter `f`; `alpha` and `time` are the loop's step fraction and the seconds since the page started. */
  function fighter(ctx, f, alpha, time) {
    if (f.state === 'dead') return;
    const sprite = KB.SPRITES[f.char.id];
    const x = Kit.feel.drawX(f, alpha);
    const y = Kit.feel.drawY(f, alpha);
    const moving = f.state === 'idle' && Math.abs(f.vx) > 0.3;
    const bob = f.state === 'idle' && !moving ? Math.floor(time * 2.5) % 2 : 0;
    const sx = f.sq.x * (f.crouch && f.state === 'idle' ? 1.15 : 1);
    const sy = f.sq.y * (f.crouch && f.state === 'idle' ? 0.8 : 1) * (moving && Math.floor(f.t / 5) % 2 ? 0.94 : 1);
    const blink = (f.invuln > 0 && f.respawning === false && f.invuln % 6 < 3 && f.state !== 'ledge') || (f.respawning && f.invuln % 10 < 3);
    const palette = f.flash > 0 && f.flash % 2 === 0 ? white(sprite) : f.alt ? sprite.alt : sprite.palette;

    ctx.save();
    if (f.dodgeInv) ctx.globalAlpha = 0.45;
    else if (blink) ctx.globalAlpha = 0.55;
    const tumbling = f.state === 'hitstun' && f.hitstun > 8;
    if (tumbling || f.state === 'shieldbreak') {
      const spin = f.state === 'shieldbreak' ? 0 : Math.floor(f.t / 4) % 4;
      ctx.translate(Math.round(x), Math.round(y - SPRITE_H / 2));
      ctx.rotate((spin * Math.PI) / 2 * f.face);
      Kit.sprite(ctx, sprite.rows, palette, -SPRITE_W / 2, -SPRITE_H / 2, 1, f.face < 0);
    } else {
      const lean = f.state === 'attack' && f.move ? Math.round(Math.min(3, f.mt / 3)) * f.face : 0;
      const left = Math.round(x - (SPRITE_W * sx) / 2) + lean + (f.state === 'ledge' ? 0 : 0);
      const top = Math.round(y - SPRITE_H * sy) + bob;
      Kit.sprite(ctx, sprite.rows, palette, left, top, [sx, sy], f.face < 0);
    }
    ctx.restore();

    if (f.state === 'shield' || f.shieldstun > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      Kit.disc(ctx, x, y - 9, Math.round(7 + 7 * (f.shield / KB.PHYS.SHIELD_MAX)), Kit.playerColor(f.index + 1));
      ctx.restore();
    }
    if (f.state === 'attack' || f.ledgeAttack) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      KB.activeHitsOf(f).forEach((hb) => Kit.disc(ctx, hb.x, hb.y, Math.round(hb.r), sprite.color));
      ctx.restore();
    }
    if (f.state === 'ledge') {
      ctx.fillStyle = Kit.playerColor(f.index + 1);
      ctx.fillRect(Math.round(f.ledge.x - 1), Math.round(f.ledge.y - 1), 2, 2);
    }
    Kit.text(ctx, `P${f.index + 1}`, x, y - SPRITE_H - 9, { color: Kit.playerColor(f.index + 1), align: 'center', shadow: '#000' });
  }

  function projectile(ctx, p, world) {
    if (p.kind === 'bolt') {
      Kit.text(ctx, p.text, p.x, p.y - 3, { color: '#9fd0ff', align: 'center', shadow: '#10204a' });
    } else if (p.kind === 'mine') {
      ctx.fillStyle = p.armed && Math.floor(p.t / 6) % 2 ? '#ff5a5a' : '#ffd27a';
      ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 4), 6, 4);
      ctx.fillStyle = '#0b6b5e';
      ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 1), 6, 1);
    } else if (p.kind === 'blast') {
      ctx.save();
      ctx.globalAlpha = 0.6;
      Kit.disc(ctx, p.x, p.y, Math.round(p.r), '#ffcf7a');
      ctx.restore();
    }
    void world;
  }

  /** Draw a small marker at the screen edge for each fighter who is off screen. */
  function offscreen(ctx, world) {
    world.fighters.forEach((f) => {
      if (f.state === 'dead') return;
      if (f.x >= 4 && f.x <= W - 4 && f.y >= 8 && f.y <= H + 18) return;
      const mx = Math.max(6, Math.min(W - 6, f.x));
      const my = Math.max(10, Math.min(H - 26, f.y - 9));
      ctx.fillStyle = Kit.playerColor(f.index + 1);
      ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 7, 7);
      ctx.fillStyle = '#000';
      ctx.fillRect(Math.round(mx - 1), Math.round(my - 1), 3, 3);
    });
  }

  /** Draw the damage and stocks of both fighters along the bottom. */
  function hud(ctx, world) {
    world.fighters.forEach((f, i) => {
      const color = Kit.playerColor(i + 1);
      const x = i === 0 ? 14 : W - 14 - 74;
      ctx.fillStyle = 'rgb(6 6 18 / 70%)';
      ctx.fillRect(x - 3, 154, 80, 25);
      Kit.text(ctx, `P${i + 1} ${f.char.name}`, x, 156, { color, shadow: '#000' });
      const heat = Math.min(1, f.percent / 150);
      const percentColor = `rgb(255 ${Math.round(255 - 170 * heat)} ${Math.round(255 - 200 * heat)})`;
      const shake = f.flash > 0 ? Math.round(Math.sin(f.flash * 3)) : 0;
      Kit.text(ctx, `${Math.floor(f.percent)}%`, x + shake, 165, { color: percentColor, scale: 2, shadow: '#000' });
      for (let s = 0; s < 3; s++) {
        const alive = s < f.stocks;
        ctx.fillStyle = alive ? KB.SPRITES[f.char.id].color : '#2a2440';
        ctx.fillRect(x + 56 + s * 6, 166, 5, 6);
        ctx.fillStyle = alive ? '#fff' : '#2a2440';
        ctx.fillRect(x + 57 + s * 6, 167, 1, 2);
        ctx.fillRect(x + 59 + s * 6, 167, 1, 2);
      }
    });
  }

  KB.render = { background, stage, fighter, projectile, offscreen, hud };
})();
