/* Monster Survivor v2.0 — Centralized Placeholder Canvas Art & Procedural Sprites */
(function (global) {
  'use strict';

  const SPRITE_SCALE = 1.35;
  let GROUND_STAMPS = null;

  function hash2D(ix, iy, seed = 0) {
    let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    h = (h ^ (h >> 13)) * 1274126177;
    h = h ^ (h >> 16);
    return (h >>> 0) / 4294967296;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // ==================== Procedural Ground (Pre-baked Stamps) ====================
  function createGroundStamp(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    drawFn(gctx, size);
    return c;
  }

  function initGroundSprites() {
    if (GROUND_STAMPS) return;
    const mkRadial = (stops) =>
      createGroundStamp(128, (gctx, s) => {
        const r = s * 0.5;
        const grad = gctx.createRadialGradient(r, r, 2, r, r, r);
        for (let i = 0; i < stops.length; i++) {
          grad.addColorStop(stops[i][0], stops[i][1]);
        }
        gctx.fillStyle = grad;
        gctx.fillRect(0, 0, s, s);
      });

    GROUND_STAMPS = {
      lightPool: mkRadial([
        [0, 'rgba(232, 250, 155, 0.24)'],
        [0.45, 'rgba(175, 232, 120, 0.10)'],
        [1, 'rgba(175, 232, 120, 0)']
      ]),
      mossBright: mkRadial([
        [0, 'rgba(84, 162, 92, 0.36)'],
        [0.55, 'rgba(60, 128, 72, 0.14)'],
        [1, 'rgba(60, 128, 72, 0)']
      ]),
      mossDeep: mkRadial([
        [0, 'rgba(32, 76, 48, 0.28)'],
        [0.65, 'rgba(32, 76, 48, 0.10)'],
        [1, 'rgba(32, 76, 48, 0)']
      ]),
      dirtPatch: mkRadial([
        [0, 'rgba(178, 152, 102, 0.24)'],
        [0.55, 'rgba(154, 130, 86, 0.08)'],
        [1, 'rgba(154, 130, 86, 0)']
      ]),
      canopyShade: mkRadial([
        [0, 'rgba(16, 38, 26, 0.18)'],
        [0.65, 'rgba(16, 38, 26, 0.06)'],
        [1, 'rgba(16, 38, 26, 0)']
      ])
    };
  }

  function drawProceduralGround(ctx, camX, camY, viewW, viewH, animClock) {
    if (!GROUND_STAMPS) initGroundSprites();

    ctx.fillStyle = '#2a4d36';
    ctx.fillRect(0, 0, viewW, viewH);

    const tileSize = 180;
    const halfTile = 90;
    const startTx = Math.floor(camX / tileSize) - 1;
    const endTx = Math.floor((camX + viewW) / tileSize) + 1;
    const startTy = Math.floor(camY / tileSize) - 1;
    const endTy = Math.floor((camY + viewH) / tileSize) + 1;

    const flowerPalette = ['#ffe169', '#8ce2ff', '#e2abff', '#ffa3b8', '#fff9e8'];

    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const baseX = tx * tileSize - camX;
        const baseY = ty * tileSize - camY;
        const h0 = hash2D(tx, ty, 1);

        if (((tx + ty) & 1) === 0) {
          ctx.fillStyle = 'rgba(74, 134, 82, 0.16)';
          ctx.fillRect(baseX, baseY, tileSize, tileSize);
        }
        ctx.fillStyle = 'rgba(240, 255, 200, 0.035)';
        ctx.fillRect(baseX, baseY, halfTile, halfTile);
        ctx.fillRect(baseX + halfTile, baseY + halfTile, halfTile, halfTile);

        const pathWave = Math.abs(Math.sin(tx * 0.34 + ty * 0.19) + Math.cos(ty * 0.29 - tx * 0.15));
        if (pathWave < 0.32) {
          const dx = baseX + (0.2 + hash2D(tx, ty, 14) * 0.6) * tileSize;
          const dy = baseY + (0.2 + hash2D(tx, ty, 15) * 0.6) * tileSize;
          const dr = 115 + hash2D(tx, ty, 16) * 55;
          ctx.drawImage(GROUND_STAMPS.dirtPatch, dx - dr * 0.5, dy - dr * 0.5, dr, dr);

          if (hash2D(tx, ty, 17) > 0.42) {
            const stepCount = hash2D(tx, ty, 18) > 0.5 ? 2 : 1;
            for (let s = 0; s < stepCount; s++) {
              const fx = baseX + hash2D(tx, ty, 50 + s * 3) * (tileSize - 44) + 22;
              const fy = baseY + hash2D(tx, ty, 51 + s * 3) * (tileSize - 44) + 22;
              const fw = 12 + hash2D(tx, ty, 52 + s * 3) * 8;
              const fh = fw * 0.68;
              const rot = hash2D(tx, ty, 53 + s * 3) * 0.8 - 0.4;
              ctx.fillStyle = 'rgba(18, 32, 22, 0.22)';
              ctx.beginPath();
              ctx.ellipse(fx + 1.5, fy + 2, fw, fh, rot, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#758577';
              ctx.beginPath();
              ctx.ellipse(fx, fy, fw, fh, rot, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#98a99a';
              ctx.beginPath();
              ctx.ellipse(fx - fw * 0.16, fy - fh * 0.2, fw * 0.65, fh * 0.45, rot, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        if (h0 > 0.22) {
          const mx = baseX + hash2D(tx, ty, 2) * tileSize;
          const my = baseY + hash2D(tx, ty, 4) * tileSize;
          const mr = 95 + hash2D(tx, ty, 7) * 80;
          ctx.drawImage(GROUND_STAMPS.mossBright, mx - mr * 0.5, my - mr * 0.5, mr, mr);
        }
        if (hash2D(tx, ty, 3) > 0.52) {
          const mx2 = baseX + hash2D(tx, ty, 11) * tileSize;
          const my2 = baseY + hash2D(tx, ty, 12) * tileSize;
          const mr2 = 95 + hash2D(tx, ty, 13) * 75;
          ctx.drawImage(GROUND_STAMPS.mossDeep, mx2 - mr2 * 0.5, my2 - mr2 * 0.5, mr2, mr2);
        }
        if (hash2D(tx, ty, 5) > 0.36) {
          const lx = baseX + hash2D(tx, ty, 6) * tileSize;
          const ly = baseY + hash2D(tx, ty, 19) * tileSize;
          const lr = 110 + hash2D(tx, ty, 20) * 90;
          ctx.drawImage(GROUND_STAMPS.lightPool, lx - lr * 0.5, ly - lr * 0.5, lr, lr);
        }
        if (hash2D(tx, ty, 8) > 0.72) {
          const sx = baseX + hash2D(tx, ty, 21) * tileSize;
          const sy = baseY + hash2D(tx, ty, 22) * tileSize;
          const sr = 105 + hash2D(tx, ty, 23) * 55;
          ctx.drawImage(GROUND_STAMPS.canopyShade, sx - sr * 0.5, sy - sr * 0.5, sr, sr);
        }

        if (hash2D(tx, ty, 9) > 0.38) {
          const rx = baseX + hash2D(tx, ty, 10) * (tileSize - 32) + 16;
          const ry = baseY + hash2D(tx, ty, 24) * (tileSize - 32) + 16;
          const rw = 8.5 + hash2D(tx, ty, 25) * 9.5;
          const rh = rw * 0.66;

          ctx.fillStyle = 'rgba(10, 22, 14, 0.28)';
          ctx.beginPath();
          ctx.ellipse(rx + 2, ry + 3, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#52665b';
          ctx.beginPath();
          ctx.ellipse(rx, ry, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#789082';
          ctx.beginPath();
          ctx.ellipse(rx - rw * 0.08, ry - rh * 0.22, rw * 0.82, rh * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();

          if (hash2D(tx, ty, 26) > 0.45) {
            ctx.fillStyle = '#4f9458';
            ctx.beginPath();
            ctx.ellipse(rx + rw * 0.28, ry - rh * 0.36, rw * 0.36, rh * 0.28, 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (let f = 0; f < 2; f++) {
          if (hash2D(tx, ty, 40 + f * 5) > 0.28) {
            const cx = baseX + hash2D(tx, ty, 41 + f * 5) * (tileSize - 32) + 16;
            const cy = baseY + hash2D(tx, ty, 42 + f * 5) * (tileSize - 32) + 16;
            const blossoms = hash2D(tx, ty, 43 + f * 5) > 0.45 ? 3 : 2;
            const paletteIdx = Math.floor(hash2D(tx, ty, 44 + f * 5) * flowerPalette.length) % flowerPalette.length;
            const petalColor = flowerPalette[paletteIdx];

            for (let b = 0; b < blossoms; b++) {
              const bx = cx + (hash2D(tx, ty, 70 + f * 10 + b * 2) - 0.5) * 20;
              const by = cy + (hash2D(tx, ty, 71 + f * 10 + b * 2) - 0.5) * 16;

              ctx.fillStyle = '#3f8a4e';
              ctx.beginPath();
              ctx.arc(bx - 2.6, by + 2.4, 1.8, 0, Math.PI * 2);
              ctx.arc(bx + 2.6, by + 2.2, 1.7, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = petalColor;
              for (let p = 0; p < 4; p++) {
                const a = (p * Math.PI) / 2 + b * 0.35;
                ctx.beginPath();
                ctx.arc(bx + Math.cos(a) * 2.5, by + Math.sin(a) * 2.5, 1.9, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = '#fff5bd';
              ctx.beginPath();
              ctx.arc(bx, by, 1.55, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }

    const grassLayers = [
      { color: '#3d7d4b', count: 2, seedBase: 100 },
      { color: '#529c5b', count: 3, seedBase: 130 },
      { color: '#6eb86a', count: 2, seedBase: 160 }
    ];
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let l = 0; l < grassLayers.length; l++) {
      const layer = grassLayers[l];
      ctx.strokeStyle = layer.color;
      ctx.beginPath();
      for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
          const baseX = tx * tileSize - camX;
          const baseY = ty * tileSize - camY;
          for (let g = 0; g < layer.count; g++) {
            const s = layer.seedBase + g * 4;
            const gx = baseX + hash2D(tx, ty, s) * (tileSize - 18) + 9;
            const gy = baseY + hash2D(tx, ty, s + 1) * (tileSize - 18) + 9;
            const h = 9 + hash2D(tx, ty, s + 2) * 5;
            const sway = Math.sin(animClock * 2.3 + gx * 0.025 + gy * 0.02) * 2.4;
            ctx.moveTo(gx, gy);
            ctx.quadraticCurveTo(gx - 3.5 + sway * 0.6, gy - h * 0.6, gx - 5.5 + sway, gy - h * 0.88);
            ctx.moveTo(gx, gy);
            ctx.quadraticCurveTo(gx + sway * 0.6, gy - h * 0.65, gx + sway, gy - h);
            ctx.moveTo(gx, gy);
            ctx.quadraticCurveTo(gx + 3.5 + sway * 0.6, gy - h * 0.58, gx + 5.5 + sway, gy - h * 0.84);
          }
        }
      }
      ctx.stroke();
    }
  }

  // ==================== 6 Playable Heroes (Stage 1 -> 2 -> 3) ====================
  function drawHero(ctx, heroId, stage, x, y, opts) {
    const o = opts || {};
    const facing = o.facing !== undefined ? o.facing : 1;
    const walkPhase = o.walkPhase || 0;
    const hurtTimer = o.hurtTimer || 0;
    const invulnTimer = o.invulnTimer || 0;
    const clock = o.clock || 0;
    const silhouette = !!o.silhouette;
    const stageIdx = Math.max(1, Math.min(3, stage || 1));
    const stageMult = stageIdx === 3 ? 1.38 : stageIdx === 2 ? 1.18 : 1.0;
    const baseScale = (o.spriteScale || SPRITE_SCALE) * stageMult;

    ctx.save();
    if (invulnTimer > 0 && Math.floor(invulnTimer * 24) % 2 === 1 && hurtTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    const bounce = Math.abs(Math.sin(walkPhase)) * 3.2;
    const footOffset = Math.sin(walkPhase) * 4.2;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + 17 * baseScale, 17 * baseScale, 7 * baseScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stage 3 elemental floor magic ring
    if (stageIdx === 3 && !silhouette) {
      const theme = global.MS_THEME ? global.MS_THEME.getElementStyle(getHeroElem(heroId)) : { color: '#ffd644' };
      ctx.save();
      ctx.translate(x, y + 14 * baseScale);
      ctx.strokeStyle = theme.color;
      ctx.globalAlpha = 0.35 + Math.sin(clock * 4) * 0.12;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22 * baseScale, 9 * baseScale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(x, y - bounce * baseScale);
    ctx.scale(facing * baseScale, baseScale);

    // Stage 2/3 glowing aura halo behind body
    if (stageIdx >= 2 && !silhouette) {
      const elemColor = (global.MS_THEME && global.MS_THEME.getElementStyle(getHeroElem(heroId)).color) || '#ffe29a';
      const aura = ctx.createRadialGradient(0, -2, 6, 0, -2, stageIdx === 3 ? 34 : 26);
      aura.addColorStop(0, elemColor + '44');
      aura.addColorStop(1, elemColor + '00');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -2, stageIdx === 3 ? 34 : 26, 0, Math.PI * 2);
      ctx.fill();
    }

    const bodyColor = (c1, c2) => {
      if (silhouette) return '#131d19';
      if (hurtTimer > 0) return '#ff6e7f';
      return [c1, c2];
    };

    if (heroId === 'ember_horn') {
      drawEmberHorn(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette);
    } else if (heroId === 'tide_penguin') {
      drawTidePenguin(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette);
    } else if (heroId === 'volt_fox') {
      drawVoltFox(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette);
    } else if (heroId === 'astral_cat') {
      drawAstralCat(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette);
    } else if (heroId === 'crag_armadillo') {
      drawCragArmadillo(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette);
    } else {
      // leaf_slime (evolved v1 slime knight)
      drawLeafSlime(ctx, stageIdx, clock, footOffset, hurtTimer, silhouette, walkPhase);
    }

    // Stage 3 floating sacred crown/ring above head
    if (stageIdx === 3 && !silhouette) {
      const floatY = -27 + Math.sin(clock * 4.5) * 1.8;
      ctx.strokeStyle = '#ffe588';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, floatY, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Mini HP bar in battle
    if (o.showMiniHp && o.hp < o.maxHp && o.maxHp > 0) {
      const bw = 46 * stageMult;
      const bh = 5;
      const bx = x - bw / 2;
      const by = y + 23 * baseScale;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#ff5666';
      ctx.fillRect(bx, by, bw * Math.max(0, Math.min(1, o.hp / o.maxHp)), bh);
    }
  }

  function getHeroElem(heroId) {
    if (global.MS_DATA && global.MS_DATA.HERO_MAP[heroId]) {
      return global.MS_DATA.HERO_MAP[heroId].element;
    }
    return 'grass';
  }

  function drawHeroEyes(ctx, lx, rx, y, silhouette, eyeColor = '#fff', pupilColor = '#101815') {
    if (silhouette) return;
    ctx.fillStyle = pupilColor;
    ctx.beginPath();
    ctx.ellipse(lx, y, 2.2, 3.0, 0, 0, Math.PI * 2);
    ctx.ellipse(rx, y, 2.2, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(lx + 0.7, y - 1.0, 0.95, 0, Math.PI * 2);
    ctx.arc(rx + 0.7, y - 1.0, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLeafSlime(ctx, stage, clock, footOffset, hurtTimer, sil, walkPhase) {
    const squash = 1 + Math.sin(walkPhase * 2) * 0.05;
    // Stage 3 fairy leaf wings
    if (stage === 3) {
      const flap = Math.sin(clock * 7) * 3;
      ctx.fillStyle = sil ? '#15201b' : 'rgba(138, 255, 198, 0.72)';
      ctx.strokeStyle = sil ? '#0c1310' : '#1b7a52';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.quadraticCurveTo(-28, -18 + flap, -23, 3 + flap);
      ctx.quadraticCurveTo(-15, 6, -8, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Cape (Stage 2+ longer emerald-crimson cape)
    const capeWave = Math.sin(clock * 8) * 2.5;
    ctx.fillStyle = sil ? '#131d19' : stage >= 2 ? '#1f8a58' : '#a8223b';
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.quadraticCurveTo(-19, 6 + capeWave, -16, (stage >= 2 ? 17 : 14) + capeWave * 0.6);
    ctx.lineTo(-4, 11);
    ctx.closePath();
    ctx.fill();

    // Boots
    ctx.fillStyle = sil ? '#111a16' : '#485664';
    ctx.beginPath();
    ctx.ellipse(-5 - footOffset, 14, 5.2, 3.6, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + footOffset, 14, 5.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.save();
    ctx.scale(squash, 2 - squash);
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff7282';
    } else {
      const g = ctx.createRadialGradient(-4, -5, 3, 0, 2, 18);
      g.addColorStop(0, '#b8ffe8');
      g.addColorStop(0.55, '#2ed198');
      g.addColorStop(1, '#147252');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.moveTo(-14, 8);
    ctx.quadraticCurveTo(-16, -9, 0, -13);
    ctx.quadraticCurveTo(16, -9, 14, 8);
    ctx.quadraticCurveTo(13, 14, 0, 14);
    ctx.quadraticCurveTo(-13, 14, -14, 8);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : 'rgba(10, 34, 24, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Helmet + Leaf sprout / thorns
    ctx.fillStyle = sil ? '#18241e' : stage >= 2 ? '#d6e8dc' : '#b8cadb';
    ctx.beginPath();
    ctx.arc(0, -9, 13, Math.PI * 1.04, -0.04);
    ctx.lineTo(12.5, -6);
    ctx.quadraticCurveTo(0, -3, -12.5, -6);
    ctx.closePath();
    ctx.fill();

    // Sprout / Antler horns by stage
    ctx.fillStyle = sil ? '#1a2720' : '#58f29e';
    ctx.beginPath();
    ctx.ellipse(-4, -22, 4.5, 2.3, -0.5, 0, Math.PI * 2);
    ctx.ellipse(4, -22, 4.5, 2.3, 0.5, 0, Math.PI * 2);
    ctx.fill();
    if (stage >= 2) {
      ctx.fillStyle = sil ? '#18241e' : '#ffe29a';
      ctx.beginPath();
      ctx.moveTo(-10, -14); ctx.quadraticCurveTo(-18, -24, -10, -25); ctx.lineTo(-6, -16); ctx.closePath();
      ctx.moveTo(10, -14); ctx.quadraticCurveTo(18, -24, 10, -25); ctx.lineTo(6, -16); ctx.closePath();
      ctx.fill();
    }

    drawHeroEyes(ctx, 2, 9, 1, sil);

    // Floating staff
    if (!sil) {
      const wb = Math.sin(clock * 4.5) * 2.2;
      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, 8 + wb);
      ctx.lineTo(18, -8 + wb);
      ctx.stroke();
      ctx.fillStyle = stage >= 2 ? '#7cffbe' : '#57d8ff';
      ctx.beginPath();
      ctx.arc(18.5, -10.5 + wb, stage === 3 ? 4.8 : 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEmberHorn(ctx, stage, clock, footOffset, hurtTimer, sil) {
    // Stage 3 dragon fire wings
    if (stage === 3) {
      const flap = Math.sin(clock * 8) * 3.5;
      ctx.fillStyle = sil ? '#15201b' : '#ff6b2c';
      ctx.strokeStyle = sil ? '#0c1310' : '#7a190a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-7, -3);
      ctx.lineTo(-27, -17 + flap);
      ctx.lineTo(-21, -2 + flap * 0.6);
      ctx.lineTo(-24, 7 + flap * 0.4);
      ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Flame tail (grows longer & brighter with stage)
    const flicker = Math.sin(clock * 12) * 2.5;
    ctx.fillStyle = sil ? '#16221d' : '#ff4c1f';
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.quadraticCurveTo(-22, 2, -23 - stage * 2, -6 + flicker);
    ctx.quadraticCurveTo(-16, 11, -9, 10);
    ctx.closePath();
    ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#ffe56b';
      ctx.beginPath();
      ctx.arc(-22 - stage * 1.5, -5 + flicker, 3.2 + stage * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Feet
    ctx.fillStyle = sil ? '#111a16' : '#592319';
    ctx.beginPath();
    ctx.ellipse(-5 - footOffset, 14, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + footOffset, 14, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff808e';
    } else {
      const g = ctx.createRadialGradient(-3, -4, 3, 0, 2, 18);
      g.addColorStop(0, '#ffd494');
      g.addColorStop(0.55, '#ff6d36');
      g.addColorStop(1, '#a62614');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.ellipse(0, 1, 14, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : 'rgba(62, 14, 8, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Belly plate
    if (!sil) {
      ctx.fillStyle = '#ffe2a6';
      ctx.beginPath();
      ctx.ellipse(3, 5, 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horns (grow from stubby to fierce curved dragon horns)
    const hornLen = stage === 1 ? 8 : stage === 2 ? 14 : 19;
    ctx.fillStyle = sil ? '#1b2822' : stage >= 2 ? '#ffd24c' : '#ffeab3';
    ctx.beginPath();
    ctx.moveTo(-6, -10);
    ctx.quadraticCurveTo(-13, -12 - hornLen, -4, -13 - hornLen);
    ctx.lineTo(-1, -11);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(5, -10);
    ctx.quadraticCurveTo(13, -12 - hornLen, 7, -13 - hornLen);
    ctx.lineTo(1, -11);
    ctx.closePath();
    ctx.fill();

    // Stage 2+ chest armor ridge
    if (stage >= 2 && !sil) {
      ctx.fillStyle = '#ffbe4d';
      ctx.beginPath();
      ctx.moveTo(-9, -4); ctx.lineTo(0, -1); ctx.lineTo(10, -4); ctx.lineTo(0, 2); ctx.closePath();
      ctx.fill();
    }

    drawHeroEyes(ctx, 2, 9, -2, sil, '#fff', '#2e0c05');
  }

  function drawTidePenguin(ctx, stage, clock, footOffset, hurtTimer, sil) {
    // Stage 3 hydro cape / crest
    if (stage >= 2) {
      const wave = Math.sin(clock * 6) * 2.5;
      ctx.fillStyle = sil ? '#15201b' : '#2f98e0';
      ctx.beginPath();
      ctx.moveTo(-6, -5);
      ctx.quadraticCurveTo(-22, 4 + wave, -19, 15 + wave);
      ctx.lineTo(-5, 11);
      ctx.closePath();
      ctx.fill();
    }

    // Orange webbed feet
    ctx.fillStyle = sil ? '#111a16' : '#ff9b3d';
    ctx.beginPath();
    ctx.ellipse(-5 - footOffset, 14, 5.8, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + footOffset, 14, 5.8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Penguin body
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff7b8e';
    } else {
      const g = ctx.createRadialGradient(-3, -5, 3, 0, 2, 18);
      g.addColorStop(0, '#9eeeff');
      g.addColorStop(0.55, '#2b95db');
      g.addColorStop(1, '#144478');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, 13.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : '#0f2d52';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // White belly
    if (!sil) {
      ctx.fillStyle = '#f2fbff';
      ctx.beginPath();
      ctx.ellipse(3, 3, 8.2, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flipper wings
    const flap = Math.sin(clock * 8) * 0.15;
    ctx.fillStyle = sil ? '#141e19' : '#1b6aa8';
    ctx.beginPath();
    ctx.ellipse(-11, 2, 4.2, 8.5, 0.35 + flap, 0, Math.PI * 2);
    ctx.ellipse(11, 2, 4.2, 8.5, -0.35 - flap, 0, Math.PI * 2);
    ctx.fill();

    // Bubble scarf / stage 2+ ice fins / stage 3 trident crown
    if (!sil) {
      ctx.fillStyle = stage >= 2 ? '#9ef5ff' : '#d6f8ff';
      ctx.beginPath();
      ctx.ellipse(0, -4, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stage === 3) {
      ctx.fillStyle = sil ? '#18241e' : '#7ae8ff';
      ctx.beginPath();
      ctx.moveTo(-6, -13); ctx.lineTo(-8, -23); ctx.lineTo(-2, -16);
      ctx.lineTo(0, -25); ctx.lineTo(3, -16); ctx.lineTo(8, -23); ctx.lineTo(6, -13);
      ctx.closePath();
      ctx.fill();
    }

    drawHeroEyes(ctx, 1, 8, -7, sil);
    if (!sil) {
      // Beak
      ctx.fillStyle = '#ffb838';
      ctx.beginPath();
      ctx.moveTo(5, -5); ctx.lineTo(13, -3); ctx.lineTo(5, -1); ctx.closePath();
      ctx.fill();
    }
  }

  function drawVoltFox(ctx, stage, clock, footOffset, hurtTimer, sil) {
    // Tails (1 -> 2 -> 3 lightning tails)
    const tailCount = stage;
    for (let t = 0; t < tailCount; t++) {
      const angOff = (t - (tailCount - 1) * 0.5) * 0.38;
      const wag = Math.sin(clock * 11 + t) * 2.5;
      ctx.save();
      ctx.rotate(angOff);
      ctx.fillStyle = sil ? '#15201b' : '#ffe14f';
      ctx.strokeStyle = sil ? '#0c1310' : '#946800';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.lineTo(-21, -3 + wag);
      ctx.lineTo(-17, 4 + wag);
      ctx.lineTo(-23, 8 + wag);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Stage 3 thunder drum ring behind back
    if (stage === 3 && !sil) {
      ctx.strokeStyle = '#ffea75';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-2, -2, 18, Math.PI * 0.6, Math.PI * 1.6);
      ctx.stroke();
    }

    // Paws
    ctx.fillStyle = sil ? '#111a16' : '#574211';
    ctx.beginPath();
    ctx.ellipse(-5 - footOffset, 14, 4.4, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + footOffset, 14, 4.4, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fox body & head
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff7b8e';
    } else {
      const g = ctx.createRadialGradient(-3, -5, 3, 0, 1, 17);
      g.addColorStop(0, '#fff7ad');
      g.addColorStop(0.55, '#ffd238');
      g.addColorStop(1, '#c78100');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.ellipse(0, 3, 12, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2, -7, 11.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : '#734f00';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Pointed lightning ears
    ctx.fillStyle = sil ? '#192620' : '#ffcf2e';
    ctx.beginPath();
    ctx.moveTo(-6, -13); ctx.lineTo(-10, -25); ctx.lineTo(-1, -15); ctx.closePath();
    ctx.moveTo(4, -14); ctx.lineTo(10, -26); ctx.lineTo(10, -14); ctx.closePath();
    ctx.fill();
    if (!sil) {
      ctx.fillStyle = '#2d2318';
      ctx.beginPath();
      ctx.moveTo(-8.5, -21); ctx.lineTo(-10, -25); ctx.lineTo(-5.8, -20); ctx.closePath();
      ctx.moveTo(7.5, -20); ctx.lineTo(10, -26); ctx.lineTo(10, -19.5); ctx.closePath();
      ctx.fill();
    }

    drawHeroEyes(ctx, 1, 8, -7, sil, '#fff', '#1d1504');
  }

  function drawAstralCat(ctx, stage, clock, footOffset, hurtTimer, sil) {
    // Stage 3 cosmic star wings
    if (stage === 3 && !sil) {
      const flap = Math.sin(clock * 6.5) * 3;
      ctx.fillStyle = 'rgba(202, 134, 255, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-7, -3);
      ctx.quadraticCurveTo(-26, -16 + flap, -22, 4 + flap);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
    }

    // Stage 2+ psychic rune ring behind
    if (stage >= 2 && !sil) {
      ctx.save();
      ctx.rotate(clock * 1.4);
      ctx.strokeStyle = 'rgba(224, 174, 255, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, -1, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Tails (split tail at stage 2+)
    const tails = stage >= 2 ? 2 : 1;
    for (let t = 0; t < tails; t++) {
      const dy = t === 0 ? 0 : -5;
      ctx.strokeStyle = sil ? '#15201b' : '#b76cff';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.quadraticCurveTo(-19, 2 + dy + Math.sin(clock * 6 + t) * 3, -17, -7 + dy);
      ctx.stroke();
    }

    // Paws
    ctx.fillStyle = sil ? '#111a16' : '#572882';
    ctx.beginPath();
    ctx.ellipse(-4.5 - footOffset, 14, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(5.5 + footOffset, 14, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cat body & head
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff7b8e';
    } else {
      const g = ctx.createRadialGradient(-3, -5, 3, 0, 1, 17);
      g.addColorStop(0, '#f3dcff');
      g.addColorStop(0.55, '#b66bff');
      g.addColorStop(1, '#581f8f');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.ellipse(0, 3, 11.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1.5, -7, 11, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : '#3d1366';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Ears
    ctx.beginPath();
    ctx.moveTo(-6, -13); ctx.lineTo(-9, -23); ctx.lineTo(-1, -15); ctx.closePath();
    ctx.moveTo(4, -14); ctx.lineTo(10, -23); ctx.lineTo(10, -13); ctx.closePath();
    ctx.fill();

    // Forehead star gem
    if (!sil) {
      ctx.fillStyle = '#ffe582';
      ctx.beginPath();
      ctx.arc(3.5, -12, stage >= 2 ? 2.6 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    drawHeroEyes(ctx, 0.5, 7.5, -7, sil, '#ffe89c', '#2a0845');
  }

  function drawCragArmadillo(ctx, stage, clock, footOffset, hurtTimer, sil) {
    // Heavy legs
    ctx.fillStyle = sil ? '#111a16' : '#634d34';
    ctx.beginPath();
    ctx.ellipse(-6 - footOffset, 14, 5.5, 3.8, 0, 0, Math.PI * 2);
    ctx.ellipse(7 + footOffset, 14, 5.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Armored body
    if (sil) {
      ctx.fillStyle = '#18241e';
    } else if (hurtTimer > 0) {
      ctx.fillStyle = '#ff7b8e';
    } else {
      const g = ctx.createRadialGradient(-4, -5, 3, 0, 1, 19);
      g.addColorStop(0, '#f2d39c');
      g.addColorStop(0.58, '#bd8946');
      g.addColorStop(1, '#61411c');
      ctx.fillStyle = g;
    }
    ctx.beginPath();
    ctx.arc(0, 4, 15.5, Math.PI, 0);
    ctx.quadraticCurveTo(16, 13, 0, 13);
    ctx.quadraticCurveTo(-16, 13, -15.5, 4);
    ctx.fill();
    ctx.strokeStyle = sil ? '#0c1310' : '#3d2810';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Stage 2+ dorsal crystal rock spikes
    if (stage >= 2) {
      ctx.fillStyle = sil ? '#192620' : stage === 3 ? '#ffd466' : '#e6b86e';
      ctx.beginPath();
      ctx.moveTo(-12, -4); ctx.lineTo(-16, -14); ctx.lineTo(-6, -8);
      ctx.lineTo(-2, -18); ctx.lineTo(3, -9);
      ctx.lineTo(9, -15); ctx.lineTo(11, -5);
      ctx.closePath();
      ctx.fill();
    }

    // Armored head
    ctx.fillStyle = sil ? '#18241e' : '#d4a359';
    ctx.beginPath();
    ctx.ellipse(9, 2, 8, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawHeroEyes(ctx, 8.5, 13.5, 1, sil, '#fff', '#2b1b0a');
  }

  // ==================== Enemies & Bosses Rendering ====================
  function drawEnemy(ctx, e, sx, sy, clock) {
    ctx.save();

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + e.radius * 0.88, e.radius * 1.0, e.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elite glowing aura ring
    if (e.isElite && !e.isBoss) {
      ctx.strokeStyle = 'rgba(255, 206, 74, 0.82)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy, e.radius + 5 + Math.sin(clock * 8) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wolf dash telegraph
    if (e.type === 'shadow_wolf' && e.aiState === 'windup') {
      ctx.strokeStyle = 'rgba(255, 86, 128, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(sx, sy, e.radius + 8 + Math.sin(clock * 26) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boss charge red warning lane / summon ring
    if (e.isBoss) {
      if (e.aiState === 'chargeWindup') {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.atan2(e.dashDirY, e.dashDirX));
        const laneGrad = ctx.createLinearGradient(0, 0, 360, 0);
        laneGrad.addColorStop(0, 'rgba(255, 62, 42, 0.52)');
        laneGrad.addColorStop(1, 'rgba(255, 62, 42, 0.06)');
        ctx.fillStyle = laneGrad;
        ctx.fillRect(0, -44, 360, 88);
        ctx.strokeStyle = 'rgba(255, 165, 80, 0.88)';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(0, -44, 360, 88);
        ctx.restore();
      } else if (e.aiState === 'summon' || e.aiState === 'abilityWindup') {
        ctx.strokeStyle = 'rgba(255, 138, 56, 0.88)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 96 + Math.sin(clock * 16) * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const isHurt = e.hurtTimer > 0;
    const isSlow = e.slowTimer > 0;
    const scaleMult = e.isBoss ? 1.0 : e.isElite ? SPRITE_SCALE * 1.28 : SPRITE_SCALE;

    ctx.translate(sx, sy);
    ctx.scale(e.facing * scaleMult, scaleMult);

    if (e.type === 'slime') {
      drawEnemySlime(ctx, e, isHurt, isSlow);
    } else if (e.type === 'bat') {
      drawEnemyBat(ctx, e, isHurt, isSlow);
    } else if (e.type === 'ember_imp') {
      drawEnemyEmberImp(ctx, e, isHurt, isSlow);
    } else if (e.type === 'tide_crab') {
      drawEnemyTideCrab(ctx, e, isHurt, isSlow);
    } else if (e.type === 'rock_turtle') {
      drawEnemyRockTurtle(ctx, e, isHurt, isSlow);
    } else if (e.type === 'psy_wisp') {
      drawEnemyPsyWisp(ctx, e, isHurt, isSlow);
    } else if (e.type === 'shadow_wolf') {
      drawEnemyWolf(ctx, e, isHurt, isSlow);
    } else if (e.isBoss) {
      drawBossSprite(ctx, e, isHurt, clock);
    }

    ctx.restore();

    // Slow ring
    if (isSlow && !e.isBoss) {
      ctx.strokeStyle = 'rgba(130, 228, 255, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, e.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mini HP bar for Elite enemies
    if (e.isElite && !e.isBoss && e.hp < e.maxHp) {
      const bw = 42;
      const bh = 4.5;
      const bx = sx - bw * 0.5;
      const by = sy - e.radius - 13;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#ffd24c';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
    }
  }

  function drawEnemySlime(ctx, e, isHurt, isSlow) {
    const hop = Math.abs(Math.sin(e.animPhase)) * 5;
    const sqX = 1 + Math.sin(e.animPhase * 2) * 0.12;
    ctx.translate(0, -hop + 11);
    ctx.scale(sqX, 1 / sqX);
    ctx.translate(0, -11);

    const g = ctx.createRadialGradient(-4, -5, 2, 0, 1, 16);
    if (isHurt) {
      g.addColorStop(0, '#fff');
      g.addColorStop(1, '#ff7388');
    } else if (isSlow) {
      g.addColorStop(0, '#d8f6ff');
      g.addColorStop(1, '#4ca3d9');
    } else {
      g.addColorStop(0, '#c6ffd6');
      g.addColorStop(0.55, '#43cc79');
      g.addColorStop(1, '#186b3a');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 2, 14.5, Math.PI, 0);
    ctx.quadraticCurveTo(15, 13, 0, 13);
    ctx.quadraticCurveTo(-15, 13, -14.5, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 46, 22, 0.78)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Leaf sprout
    ctx.fillStyle = '#7dff9e';
    ctx.beginPath();
    ctx.ellipse(0, -14, 4, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#0c2615';
    ctx.beginPath();
    ctx.arc(2, 3, 2.1, 0, Math.PI * 2);
    ctx.arc(8.8, 3, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemyBat(ctx, e, isHurt, isSlow) {
    const flap = Math.sin(e.animPhase) * 9.5;
    ctx.translate(0, Math.cos(e.animPhase * 0.5) * 3);
    ctx.fillStyle = isHurt ? '#ffb8c4' : isSlow ? '#6dc2e8' : '#3a4a7a';
    ctx.strokeStyle = '#12182e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(-14, -12 + flap, -20, -2 + flap * 0.85);
    ctx.quadraticCurveTo(-13, 6 + flap * 0.4, -4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.quadraticCurveTo(14, -12 + flap, 20, -2 + flap * 0.85);
    ctx.quadraticCurveTo(13, 6 + flap * 0.4, 4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHurt ? '#ff7c8e' : '#ffd242';
    ctx.beginPath();
    ctx.ellipse(0, 1, 8.2, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#241400';
    ctx.beginPath();
    ctx.arc(2, -1, 1.8, 0, Math.PI * 2);
    ctx.arc(6.5, -1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemyEmberImp(ctx, e, isHurt, isSlow) {
    const bob = Math.abs(Math.sin(e.animPhase)) * 3;
    ctx.translate(0, -bob);
    const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, 16);
    g.addColorStop(0, isHurt ? '#fff' : isSlow ? '#b3e8ff' : '#ffb86c');
    g.addColorStop(1, isHurt ? '#ff5568' : isSlow ? '#3f7ea6' : '#a82315');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 1, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#400b06';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Little horns
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.moveTo(-7, -9); ctx.lineTo(-11, -18); ctx.lineTo(-2, -11); ctx.closePath();
    ctx.moveTo(7, -9); ctx.lineTo(11, -18); ctx.lineTo(2, -11); ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff59c';
    ctx.beginPath();
    ctx.arc(2.5, 0, 2.2, 0, Math.PI * 2);
    ctx.arc(8.2, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemyTideCrab(ctx, e, isHurt, isSlow) {
    const scuttle = Math.sin(e.animPhase) * 2.5;
    ctx.strokeStyle = '#14446b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, 6); ctx.lineTo(-16, 12 + scuttle);
    ctx.moveTo(10, 6); ctx.lineTo(16, 12 - scuttle);
    ctx.stroke();

    // Claws
    ctx.fillStyle = isHurt ? '#ffa8b8' : '#35b4f2';
    ctx.beginPath();
    ctx.arc(-14, -3 + scuttle * 0.5, 5.2, 0, Math.PI * 2);
    ctx.arc(14, -3 - scuttle * 0.5, 5.2, 0, Math.PI * 2);
    ctx.fill();

    // Shell
    ctx.fillStyle = isHurt ? '#ff7c8e' : isSlow ? '#8ae0ff' : '#2680c4';
    ctx.strokeStyle = '#0f2e4a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 14.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(2, -1, 2.2, 0, Math.PI * 2);
    ctx.arc(8, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemyRockTurtle(ctx, e, isHurt, isSlow) {
    const stomp = Math.sin(e.animPhase) * 2.2;
    ctx.fillStyle = '#4e5948';
    ctx.beginPath();
    ctx.ellipse(-9, 13 + stomp * 0.4, 5.5, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(9, 13 - stomp * 0.4, 5.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isHurt ? '#ffd6dc' : '#7c8270';
    ctx.beginPath();
    ctx.ellipse(16, 3, 7.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const sg = ctx.createRadialGradient(-5, -8, 3, 0, 0, 20);
    sg.addColorStop(0, isHurt ? '#fff' : isSlow ? '#b5ebff' : '#b89b6e');
    sg.addColorStop(1, isHurt ? '#ff7383' : isSlow ? '#39627d' : '#4a3d28');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#241e14';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 6, 18.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f5c458';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.lineTo(-2, -6); ctx.lineTo(6, -2);
    ctx.stroke();
  }

  function drawEnemyPsyWisp(ctx, e, isHurt, isSlow) {
    const hover = Math.sin(e.animPhase) * 4;
    ctx.translate(0, hover);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
    g.addColorStop(0, isHurt ? '#fff' : '#f3c4ff');
    g.addColorStop(0.55, isHurt ? '#ff6978' : isSlow ? '#73d6ff' : '#a94fff');
    g.addColorStop(1, 'rgba(90, 20, 150, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22063d';
    ctx.beginPath();
    ctx.ellipse(2, 0, 5.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe96b';
    ctx.beginPath();
    ctx.arc(2.5, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemyWolf(ctx, e, isHurt, isSlow) {
    const runBob = Math.abs(Math.sin(e.animPhase)) * 3.2;
    ctx.translate(0, -runBob);
    const leg = Math.sin(e.animPhase) * 5.5;
    ctx.strokeStyle = '#261742';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, 7); ctx.lineTo(-12 + leg, 15);
    ctx.moveTo(6, 7); ctx.lineTo(8 - leg, 15);
    ctx.stroke();

    ctx.fillStyle = isHurt ? '#ff758a' : isSlow ? '#6dbbe6' : '#4a2980';
    ctx.strokeStyle = '#180c2e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 15, 9.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(11, -3, 8.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd24c';
    ctx.beginPath();
    ctx.arc(14, -4, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBossSprite(ctx, e, isHurt, clock) {
    const elem = e.element || 'fire';
    const elemTheme = global.MS_THEME ? global.MS_THEME.getElementStyle(elem) : { color: '#ff6b3d', dark: '#3d1510' };
    const stomp = Math.abs(Math.sin(e.animPhase * 0.7)) * 4;
    ctx.translate(0, -stomp);

    const aura = ctx.createRadialGradient(0, 0, 18, 0, 0, 68);
    aura.addColorStop(0, elemTheme.color + '66');
    aura.addColorStop(1, elemTheme.color + '00');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.fill();

    const bg = ctx.createRadialGradient(-10, -14, 6, 0, 0, 48);
    if (isHurt) {
      bg.addColorStop(0, '#fff');
      bg.addColorStop(1, '#ff5568');
    } else {
      bg.addColorStop(0, elemTheme.color);
      bg.addColorStop(0.65, elemTheme.dark);
      bg.addColorStop(1, '#120d14');
    }
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#10080c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 2, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Giant horns/fins depending on boss type
    ctx.fillStyle = elemTheme.light || '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(-20, -28); ctx.quadraticCurveTo(-40, -56, -14, -60); ctx.quadraticCurveTo(-22, -45, -11, -34); ctx.closePath();
    ctx.moveTo(20, -28); ctx.quadraticCurveTo(40, -56, 14, -60); ctx.quadraticCurveTo(22, -45, 11, -34); ctx.closePath();
    ctx.fill();

    // Glowing cracks
    const pulse = 0.65 + Math.sin(clock * 5) * 0.35;
    ctx.strokeStyle = `rgba(255, 240, 180, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, 16); ctx.lineTo(-8, 4); ctx.lineTo(4, 14); ctx.lineTo(22, 2);
    ctx.stroke();

    // Fierce eyes
    ctx.fillStyle = '#ffe97d';
    ctx.beginPath();
    ctx.ellipse(-11, -8, 5.8, 3.8, 0.25, 0, Math.PI * 2);
    ctx.ellipse(11, -8, 5.8, 3.8, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // ==================== Field Items, Gems, Coins, Chests ====================
  function drawFieldItem(ctx, g, sx, sy, clock) {
    const bob = Math.sin(g.phase + clock * 2) * 2.5;
    const r = g.size;
    ctx.save();
    ctx.translate(sx, sy + bob);

    if (g.type === 'heal') {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2);
      glow.addColorStop(0, 'rgba(92, 255, 158, 0.55)');
      glow.addColorStop(1, 'rgba(92, 255, 158, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#48f092';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(-1.8, -r * 0.48, 3.6, r * 0.96);
      ctx.fillRect(-r * 0.48, -1.8, r * 0.96, 3.6);
    } else if (g.type === 'coin') {
      const spin = Math.max(0.25, Math.abs(Math.cos(clock * 4 + g.phase)));
      ctx.fillStyle = 'rgba(255, 215, 72, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.scale(spin, 1);
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#996600';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff4b8';
      ctx.fillRect(-1.5, -r * 0.45, 3, r * 0.9);
    } else if (g.type === 'magnet') {
      ctx.fillStyle = 'rgba(130, 190, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff5268';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 8, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#dcefff';
      ctx.fillRect(-10, 0, 4, 6);
      ctx.fillRect(6, 0, 4, 6);
    } else if (g.type === 'bomb') {
      ctx.fillStyle = 'rgba(255, 95, 55, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d323b';
      ctx.beginPath();
      ctx.arc(0, 2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff9c3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.quadraticCurveTo(4, -14, 8, -12);
      ctx.stroke();
      ctx.fillStyle = '#ffe56b';
      ctx.beginPath();
      ctx.arc(8, -12, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (g.type === 'haste') {
      ctx.fillStyle = 'rgba(255, 224, 92, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe259';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        ctx.lineTo(Math.cos(a1) * 11, Math.sin(a1) * 11);
        ctx.lineTo(Math.cos(a2) * 5, Math.sin(a2) * 5);
      }
      ctx.closePath();
      ctx.fill();
    } else if (g.type === 'chest') {
      const pulse = 1 + Math.sin(clock * 6) * 0.08;
      ctx.scale(pulse, pulse);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      glow.addColorStop(0, 'rgba(255, 215, 78, 0.65)');
      glow.addColorStop(1, 'rgba(255, 215, 78, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      roundRectPath(ctx, -14, -10, 28, 20, 4);
      ctx.fillStyle = '#8b4d1d';
      ctx.fill();
      ctx.strokeStyle = '#ffd257';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#ffd257';
      ctx.fillRect(-14, -2, 28, 4);
      ctx.fillRect(-3, -5, 6, 8);
    } else {
      // XP Gem
      const isBig = g.xp >= 10;
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.1);
      glow.addColorStop(0, isBig ? 'rgba(255, 212, 92, 0.5)' : 'rgba(84, 222, 255, 0.48)');
      glow.addColorStop(1, 'rgba(84, 222, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isBig ? '#ffd257' : '#57d8ff';
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.78, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.78, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== Gacha Egg Drawing ====================
  function drawEgg(ctx, x, y, shakePhase, crackLevel, clock) {
    ctx.save();
    ctx.translate(x, y);
    const tilt = Math.sin(shakePhase * 18) * (crackLevel > 0 ? 0.16 : 0.04);
    ctx.rotate(tilt);

    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 62);
    glow.addColorStop(0, crackLevel >= 2 ? 'rgba(255, 224, 96, 0.68)' : 'rgba(87, 216, 255, 0.35)');
    glow.addColorStop(1, 'rgba(87, 216, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();

    const eg = ctx.createRadialGradient(-12, -18, 6, 0, 0, 44);
    eg.addColorStop(0, '#fff9db');
    eg.addColorStop(0.55, '#f2c85b');
    eg.addColorStop(1, '#9c5a18');
    ctx.fillStyle = eg;
    ctx.strokeStyle = '#4f2c09';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 41, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Decorative spots
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-12, -16, 8, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(130, 232, 180, 0.45)';
    ctx.beginPath();
    ctx.arc(13, 10, 7, 0, Math.PI * 2);
    ctx.arc(-14, 16, 5, 0, Math.PI * 2);
    ctx.fill();

    // Cracks when opening
    if (crackLevel >= 1) {
      ctx.strokeStyle = '#fff8c9';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-6, -24); ctx.lineTo(2, -8); ctx.lineTo(-8, 4); ctx.lineTo(5, 18);
      ctx.stroke();
    }
    if (crackLevel >= 2) {
      ctx.strokeStyle = '#ffe566';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-24, -4); ctx.lineTo(-8, 4); ctx.lineTo(14, -6); ctx.lineTo(26, 5);
      ctx.stroke();
    }

    // Orbiting sparkles
    for (let i = 0; i < 4; i++) {
      const a = clock * 2.5 + (i * Math.PI) / 2;
      ctx.fillStyle = '#fff0a6';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 44, Math.sin(a) * 22, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== Skill Icons (Inline SVG) ====================
  const ICON_SVGS = {
    arcane_bolt: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="5" fill="#57d8ff"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="#b5f2ff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    chain_lightning: '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2L5 13h6l-1 9 9-11h-6l0-9z" fill="#ffd644" stroke="#fff7ba" stroke-width="1.2"/></svg>',
    orbit_blades: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l3 9-3 9-3-9 3-9z" fill="#6effb8"/><circle cx="12" cy="12" r="8" stroke="#3ee296" stroke-width="1.6" stroke-dasharray="3 3"/></svg>',
    flame_nova: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2c3 4 6 7 6 11a6 6 0 11-12 0c0-3 2-6 4-8 0 2 1 3 2 3 0-2 0-4 0-6z" fill="#ff743d"/></svg>',
    frost_aura: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10" stroke="#7de8ff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    homing_orbs: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.5" fill="#d48fff"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)" stroke="#e9c4ff" stroke-width="1.5"/></svg>',
    quake_zone: '<svg viewBox="0 0 24 24" fill="none"><path d="M3 17l5-8 4 5 4-7 5 10H3z" fill="#d4a359" stroke="#f7deb0" stroke-width="1.3"/></svg>',
    solar_beam: '<svg viewBox="0 0 24 24" fill="none"><path d="M2 12h20" stroke="#ffb357" stroke-width="5" stroke-linecap="round"/><path d="M2 12h20" stroke="#fff6cf" stroke-width="2" stroke-linecap="round"/></svg>',
    atk_power: '<svg viewBox="0 0 24 24" fill="none"><path d="M18 4l2 2-9 9-2-2 9-9zM7 13l4 4-5 3 1-7z" fill="#ff7373"/></svg>',
    cooldown: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="13" r="8" stroke="#63e2ff" stroke-width="2"/><path d="M12 9v4l3 2M10 3h4" stroke="#c8f6ff" stroke-width="2" stroke-linecap="round"/></svg>',
    move_speed: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 15h8l5-6-3-2-4 5H4v3z" fill="#7cffb8"/></svg>',
    max_hp: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 20s-7-4.5-7-9.5A4.2 4.2 0 0112 7a4.2 4.2 0 017 3.5C19 15.5 12 20 12 20z" fill="#ff7597"/></svg>',
    magnet: '<svg viewBox="0 0 24 24" fill="none"><path d="M7 5v7a5 5 0 0010 0V5" stroke="#ff5e7a" stroke-width="3.2" stroke-linecap="round"/><path d="M7 5v3M17 5v3" stroke="#e4f2ff" stroke-width="3.2"/></svg>',
    xp_boost: '<svg viewBox="0 0 24 24" fill="none"><rect x="5" y="4" width="14" height="16" rx="2" fill="#ffe078" stroke="#997014" stroke-width="1.5"/><path d="M9 9h6M9 13h6" stroke="#755208" stroke-width="1.8" stroke-linecap="round"/></svg>',
    crit_rate: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3z" fill="#ffd159"/></svg>',
    armor: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" fill="#9db8c9" stroke="#e1f0fa" stroke-width="1.4"/></svg>',
    ultimate: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2l3 6 6.5 1-4.8 4.5 1.2 6.5L12 17l-5.9 3 1.2-6.5L2.5 9 9 8l3-6z" fill="#ffe066" stroke="#fff9c9" stroke-width="1.3"/></svg>',
    fallback: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" fill="#ff90e8"/><circle cx="12" cy="12" r="3.5" fill="#fff"/></svg>'
  };

  function getSkillIconSvg(id) {
    if (ICON_SVGS[id]) return ICON_SVGS[id];
    if (id && id.indexOf('ult_') === 0) return ICON_SVGS.ultimate;
    return ICON_SVGS.fallback;
  }

  global.MS_SPRITES = {
    SPRITE_SCALE,
    roundRectPath,
    initGroundSprites,
    drawProceduralGround,
    drawHero,
    drawEnemy,
    drawFieldItem,
    drawEgg,
    getSkillIconSvg
  };
})(window);
