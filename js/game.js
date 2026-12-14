/* Monster Survivor v2.0 — Main Game Engine, Meta Systems, Combat & Audio */
(function (global) {
  'use strict';

  const THEME = global.MS_THEME;
  const DATA = global.MS_DATA;
  const SPRITES = global.MS_SPRITES;

  // ==================== Utilities ====================
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const distSq = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };
  const formatTime = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return distSq(px, py, x1, y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return distSq(px, py, projX, projY);
  }

  // ==================== Persistence (v2 Meta + v1 Migration) ====================
  const META_KEY = 'monster_survivor_meta_v2';
  const V1_KEY = 'monster_survivor_best_v1';

  const MetaStore = {
    data: null,
    defaultData() {
      const upgrades = {};
      for (const u of DATA.META_UPGRADES) upgrades[u.id] = 0;
      return {
        coins: 0,
        bestTime: 0,
        bestKills: 0,
        bestLevel: 1,
        selectedHero: DATA.HEROES[0].id,
        unlockedHeroes: DATA.HEROES.filter((h) => h.unlockedByDefault).map((h) => h.id),
        seenStages: { ember_horn: 1, leaf_slime: 1 },
        upgrades,
        gachaPity: 0
      };
    },
    load() {
      const def = this.defaultData();
      try {
        const raw = localStorage.getItem(META_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const merged = Object.assign({}, def, parsed);
          merged.upgrades = Object.assign({}, def.upgrades, parsed.upgrades || {});
          merged.seenStages = Object.assign({}, def.seenStages, parsed.seenStages || {});
          const unlocked = new Set(Array.isArray(parsed.unlockedHeroes) ? parsed.unlockedHeroes : def.unlockedHeroes);
          for (const h of DATA.HEROES) {
            if (h.unlockedByDefault) unlocked.add(h.id);
          }
          merged.unlockedHeroes = Array.from(unlocked);
          if (!DATA.HERO_MAP[merged.selectedHero] || !unlocked.has(merged.selectedHero)) {
            merged.selectedHero = DATA.HEROES[0].id;
          }
          merged.coins = Math.max(0, Number(merged.coins) || 0);
          merged.bestTime = Math.max(0, Number(merged.bestTime) || 0);
          merged.bestKills = Math.max(0, Number(merged.bestKills) || 0);
          merged.bestLevel = Math.max(1, Number(merged.bestLevel) || 1);
          merged.gachaPity = Math.max(0, Number(merged.gachaPity) || 0);
          this.data = merged;
          return this.data;
        }

        // First launch on v2: migrate v1 best records if present (non-destructive)
        const v1Raw = localStorage.getItem(V1_KEY);
        if (v1Raw) {
          const v1 = JSON.parse(v1Raw);
          def.bestTime = Math.max(0, Number(v1.bestTime) || 0);
          def.bestKills = Math.max(0, Number(v1.bestKills) || 0);
          def.bestLevel = Math.max(1, Number(v1.bestLevel) || 1);
        }
      } catch (_) {}
      this.data = def;
      this.save();
      return this.data;
    },
    save() {
      if (!this.data) return;
      try {
        localStorage.setItem(META_KEY, JSON.stringify(this.data));
      } catch (_) {}
    },
    saveRun(time, killsCount, level, earnedCoins) {
      if (!this.data) this.load();
      const t = Math.floor(time);
      const isNewRecord =
        t > this.data.bestTime ||
        killsCount > this.data.bestKills ||
        level > this.data.bestLevel;
      this.data.bestTime = Math.max(this.data.bestTime, t);
      this.data.bestKills = Math.max(this.data.bestKills, killsCount);
      this.data.bestLevel = Math.max(this.data.bestLevel, level);
      this.data.coins += Math.max(0, Math.floor(earnedCoins));
      this.save();
      return { isNewRecord, meta: this.data };
    }
  };

  // ==================== Web Audio Procedural SFX ====================
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastPlay = {};
      this.pickupChain = 0;
      this.lastPickupAt = 0;
      this.noiseBuffer = null;
    }

    unlock() {
      try {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return;
        if (!this.ctx) {
          this.ctx = new AC();
          this.noiseBuffer = this._createNoiseBuffer();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      } catch (_) {}
    }

    _createNoiseBuffer() {
      if (!this.ctx) return null;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 0.45);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    _canPlay(key, minGapMs) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
      const now = performance.now();
      if (now - (this.lastPlay[key] || 0) < minGapMs) return false;
      this.lastPlay[key] = now;
      return true;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _tone(freqStart, freqEnd, dur, type, vol, delay = 0) {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      }
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.015);
    }

    play(type) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;

      switch (type) {
        case 'shoot':
          if (!this._canPlay('shoot', 65)) return;
          this._tone(660, 290, 0.075, 'triangle', 0.07);
          break;
        case 'hit':
          if (!this._canPlay('hit', 55)) return;
          this._tone(190, 75, 0.045, 'sine', 0.055);
          break;
        case 'kill':
          if (!this._canPlay('kill', 55)) return;
          this._tone(320, 540, 0.065, 'sine', 0.065);
          break;
        case 'pickup': {
          if (!this._canPlay('pickup', 42)) return;
          const nowMs = performance.now();
          this.pickupChain = nowMs - this.lastPickupAt < 350 ? Math.min(8, this.pickupChain + 1) : 0;
          this.lastPickupAt = nowMs;
          const base = 720 + this.pickupChain * 55;
          this._tone(base, base * 1.32, 0.08, 'sine', 0.07);
          break;
        }
        case 'coin':
          if (!this._canPlay('coin', 50)) return;
          this._tone(988, 1318, 0.09, 'sine', 0.08);
          break;
        case 'levelup':
          if (!this._canPlay('levelup', 120)) return;
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(f, f, 0.22, 'triangle', 0.1, i * 0.065));
          break;
        case 'evolve':
          if (!this._canPlay('evolve', 200)) return;
          [440, 554.37, 659.25, 880, 1108.73, 1318.5].forEach((f, i) =>
            this._tone(f, f * 1.03, 0.28, 'triangle', 0.11, i * 0.075)
          );
          break;
        case 'ultimate':
          if (!this._canPlay('ultimate', 200)) return;
          [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            this._tone(f, f * 1.04, 0.3, 'sawtooth', 0.07, i * 0.06)
          );
          break;
        case 'chest':
          if (!this._canPlay('chest', 180)) return;
          [587.33, 739.99, 880, 1174.66].forEach((f, i) => this._tone(f, f, 0.25, 'triangle', 0.11, i * 0.07));
          break;
        case 'gacha':
          if (!this._canPlay('gacha', 120)) return;
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
            this._tone(f, f, 0.22, 'sine', 0.1, i * 0.055)
          );
          break;
        case 'hurt':
          if (!this._canPlay('hurt', 130)) return;
          this._tone(165, 52, 0.16, 'sawtooth', 0.12);
          break;
        case 'boss': {
          if (!this._canPlay('boss', 500)) return;
          const t = this.ctx.currentTime;
          [110, 164.81].forEach((freq) => {
            const osc = this.ctx.createOscillator();
            const filter = this.ctx.createBiquadFilter();
            const g = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.linearRampToValueAtTime(freq * 0.88, t + 0.65);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(220, t);
            filter.frequency.linearRampToValueAtTime(720, t + 0.22);
            filter.frequency.linearRampToValueAtTime(180, t + 0.72);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.12, t + 0.08);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
            osc.connect(filter).connect(g).connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.78);
          });
          break;
        }
        case 'nova':
        case 'bomb': {
          if (!this._canPlay(type, 150)) return;
          if (this.noiseBuffer) {
            const t = this.ctx.currentTime;
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(type === 'bomb' ? 600 : 900, t);
            filter.frequency.exponentialRampToValueAtTime(160, t + 0.32);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(type === 'bomb' ? 0.18 : 0.13, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
            src.connect(filter).connect(g).connect(this.ctx.destination);
            src.start(t);
            src.stop(t + 0.35);
          }
          break;
        }
        case 'lightning':
          if (!this._canPlay('lightning', 130)) return;
          this._tone(1180, 260, 0.095, 'square', 0.055);
          break;
        case 'gameover':
          if (!this._canPlay('gameover', 300)) return;
          [440, 349.23, 293.66, 220].forEach((f, i) => this._tone(f, f, 0.35, 'triangle', 0.1, i * 0.12));
          break;
      }
    }
  }

  const audio = new AudioEngine();

  // ==================== DOM References ====================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const previewCanvas = document.getElementById('heroPreview');
  const previewCtx = previewCanvas.getContext('2d');
  const gachaCanvas = document.getElementById('gachaCanvas');
  const gachaCtx = gachaCanvas.getContext('2d');
  const bestiaryCanvas = document.getElementById('bestiaryCanvas');
  const bestiaryCtx = bestiaryCanvas.getContext('2d');
  const evoCanvas = document.getElementById('evoCanvas');
  const evoCtx = evoCanvas.getContext('2d');

  const el = {
    hud: document.getElementById('hud'),
    hudHeroName: document.getElementById('hudHeroName'),
    hudHeroStage: document.getElementById('hudHeroStage'),
    hpText: document.getElementById('hpText'),
    hpBarFill: document.getElementById('hpBarFill'),
    lvlText: document.getElementById('lvlText'),
    xpText: document.getElementById('xpText'),
    xpBarFill: document.getElementById('xpBarFill'),
    skillBar: document.getElementById('skillBar'),
    timerText: document.getElementById('timerText'),
    bossHud: document.getElementById('bossHud'),
    bossNameText: document.getElementById('bossNameText'),
    bossHpText: document.getElementById('bossHpText'),
    bossHpFill: document.getElementById('bossHpFill'),
    killText: document.getElementById('killText'),
    runCoinText: document.getElementById('runCoinText'),
    btnHudMute: document.getElementById('btnHudMute'),
    btnHudPause: document.getElementById('btnHudPause'),
    waveBanner: document.getElementById('waveBanner'),

    screenStart: document.getElementById('screenStart'),
    metaCoinsHome: document.getElementById('metaCoinsHome'),
    btnStartMute: document.getElementById('btnStartMute'),
    selectedHeroName: document.getElementById('selectedHeroName'),
    selectedHeroElem: document.getElementById('selectedHeroElem'),
    selectedHeroEvo: document.getElementById('selectedHeroEvo'),
    selectedHeroSig: document.getElementById('selectedHeroSig'),
    heroRoster: document.getElementById('heroRoster'),
    btnStart: document.getElementById('btnStart'),
    btnOpenUpgrades: document.getElementById('btnOpenUpgrades'),
    btnOpenGacha: document.getElementById('btnOpenGacha'),
    btnOpenBestiary: document.getElementById('btnOpenBestiary'),
    bestTimeVal: document.getElementById('bestTimeVal'),
    bestKillsVal: document.getElementById('bestKillsVal'),
    bestLevelVal: document.getElementById('bestLevelVal'),

    screenUpgrades: document.getElementById('screenUpgrades'),
    btnBackFromUpgrades: document.getElementById('btnBackFromUpgrades'),
    metaCoinsUpgrades: document.getElementById('metaCoinsUpgrades'),
    upgradeList: document.getElementById('upgradeList'),

    screenGacha: document.getElementById('screenGacha'),
    btnBackFromGacha: document.getElementById('btnBackFromGacha'),
    metaCoinsGacha: document.getElementById('metaCoinsGacha'),
    pityText: document.getElementById('pityText'),
    pityBarFill: document.getElementById('pityBarFill'),
    gachaStatusMsg: document.getElementById('gachaStatusMsg'),
    gachaResults: document.getElementById('gachaResults'),
    btnPullOne: document.getElementById('btnPullOne'),
    btnPullTen: document.getElementById('btnPullTen'),

    screenBestiary: document.getElementById('screenBestiary'),
    btnBackFromBestiary: document.getElementById('btnBackFromBestiary'),
    bestiaryOwnedCount: document.getElementById('bestiaryOwnedCount'),
    bestiaryTabs: document.getElementById('bestiaryTabs'),
    bestiaryStagePills: document.getElementById('bestiaryStagePills'),
    bestiaryDetails: document.getElementById('bestiaryDetails'),

    screenEvo: document.getElementById('screenEvo'),
    evoSub: document.getElementById('evoSub'),
    evoNames: document.getElementById('evoNames'),
    evoBonus: document.getElementById('evoBonus'),
    btnEvoContinue: document.getElementById('btnEvoContinue'),

    screenLevelUp: document.getElementById('screenLevelUp'),
    levelUpSub: document.getElementById('levelUpSub'),
    levelUpCards: document.getElementById('levelUpCards'),

    screenChest: document.getElementById('screenChest'),
    chestSub: document.getElementById('chestSub'),
    chestCards: document.getElementById('chestCards'),

    screenPause: document.getElementById('screenPause'),
    pauseStats: document.getElementById('pauseStats'),
    btnResume: document.getElementById('btnResume'),
    btnPauseMute: document.getElementById('btnPauseMute'),
    btnPauseHome: document.getElementById('btnPauseHome'),

    screenGameOver: document.getElementById('screenGameOver'),
    newRecordBadge: document.getElementById('newRecordBadge'),
    overTime: document.getElementById('overTime'),
    overKills: document.getElementById('overKills'),
    overLevel: document.getElementById('overLevel'),
    overCoins: document.getElementById('overCoins'),
    overBestTime: document.getElementById('overBestTime'),
    overBestKills: document.getElementById('overBestKills'),
    overTotalCoins: document.getElementById('overTotalCoins'),
    btnReplay: document.getElementById('btnReplay'),
    btnOverHome: document.getElementById('btnOverHome')
  };

  // ==================== Viewport & DPR ====================
  let viewW = global.innerWidth;
  let viewH = global.innerHeight;
  let dpr = Math.min(global.devicePixelRatio || 1, 2);

  function handleResize() {
    viewW = global.innerWidth;
    viewH = global.innerHeight;
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
  }
  global.addEventListener('resize', handleResize);
  handleResize();

  // ==================== Game State ====================
  const MAX_ENEMIES = 120;
  const MAX_PARTICLES = 220;
  const MAX_DAMAGE_NUMS = 70;
  const MAX_PROJECTILES = 130;
  const MAX_ENEMY_PROJ = 60;
  const MAX_GEMS = 220;

  let state = 'start'; // 'start' | 'playing' | 'levelup' | 'chest' | 'evolving' | 'paused' | 'gameover'
  let activeMenu = 'start'; // 'start' | 'upgrades' | 'gacha' | 'bestiary'
  let bestiaryHeroId = DATA.HEROES[0].id;
  let bestiaryStage = 1;

  let gachaAnim = { pulling: false, timer: 0, crackLevel: 0 };

  let gameTime = 0;
  let animClock = 0;
  let lastWavePhaseIdx = -1;
  let endlessNotified = false;
  let triggeredBossIndices = new Set();
  let nextEndlessBossTime = 900;
  let triggeredEncircleIndices = new Set();
  let fieldDropTimer = 26;
  let fieldDropCycle = 0;

  let kills = 0;
  let bossesKilled = 0;
  let runCoins = 0;
  let spawnTimer = 0.6;
  let bannerTimer = 0;
  let shakeTimer = 0;
  let shakePower = 0;
  let damageFlash = 0;
  let bombFlash = 0;
  let cardUnlockAt = 0;
  let currentChoices = [];
  let pendingModals = [];
  let forceUltimateNext = false;

  const player = {
    heroId: 'ember_horn',
    evoStage: 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    radius: 17,
    hp: 115,
    maxHp: 115,
    baseSpeed: 192,
    level: 1,
    xp: 0,
    xpNeeded: 22,
    hurtTimer: 0,
    invulnTimer: 0,
    hasteBuffTimer: 0,
    walkPhase: 0,
    skills: {},
    ultimates: {},
    fallbacks: { overload: 0, vitality: 0 },
    cds: {
      arcane_bolt: 0.25,
      chain_lightning: 0.6,
      flame_nova: 0.5,
      frost_tick: 0.5,
      homing_orbs: 0.8,
      quake_zone: 1.0,
      solar_beam: 1.1,
      ult_pulse: 2.0
    },
    bladeAngle: 0,
    regenAccum: 0
  };

  let enemies = [];
  let projectiles = [];
  let enemyProjectiles = [];
  let gems = [];
  let particles = [];
  let damageNums = [];
  let lightningBolts = [];
  let novaRings = [];
  let groundZones = [];
  let beams = [];
  let aoeWarnings = [];
  let fireflies = [];

  // Spatial hash grid for O(N) separation & range lookups
  const CELL_SIZE = 72;
  const spatialGrid = new Map();

  function cellKey(cx, cy) {
    return (cx + 32768) * 65536 + (cy + 32768);
  }

  function rebuildSpatialGrid() {
    spatialGrid.clear();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const cx = Math.floor(e.x / CELL_SIZE);
      const cy = Math.floor(e.y / CELL_SIZE);
      const key = cellKey(cx, cy);
      let bucket = spatialGrid.get(key);
      if (!bucket) {
        bucket = [];
        spatialGrid.set(key, bucket);
      }
      bucket.push(e);
    }
  }

  function queryEnemiesInRadius(x, y, radius) {
    const result = [];
    const minCx = Math.floor((x - radius) / CELL_SIZE);
    const maxCx = Math.floor((x + radius) / CELL_SIZE);
    const minCy = Math.floor((y - radius) / CELL_SIZE);
    const maxCy = Math.floor((y + radius) / CELL_SIZE);
    const rSq = radius * radius;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = spatialGrid.get(cellKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const e = bucket[i];
          if (distSq(x, y, e.x, e.y) <= rSq) result.push(e);
        }
      }
    }
    return result;
  }

  // ==================== Input: Keyboard & Mobile Virtual Joystick ====================
  const keysHeld = new Set();
  const joystick = {
    active: false,
    touchId: null,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
    dx: 0,
    dy: 0,
    maxRadius: 54
  };

  function resetInputs() {
    keysHeld.clear();
    joystick.active = false;
    joystick.touchId = null;
    joystick.dx = 0;
    joystick.dy = 0;
  }

  global.addEventListener('blur', resetInputs);

  global.addEventListener('keydown', (e) => {
    audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keysHeld.add(e.code);

    if (e.code === 'KeyM') {
      toggleMuteAll();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    } else if ((state === 'levelup' || state === 'chest') && performance.now() >= cardUnlockAt) {
      if (e.code === 'Digit1' && currentChoices[0]) chooseRewardCard(currentChoices[0].id);
      else if (e.code === 'Digit2' && currentChoices[1]) chooseRewardCard(currentChoices[1].id);
      else if (e.code === 'Digit3' && currentChoices[2]) chooseRewardCard(currentChoices[2].id);
    } else if (state === 'evolving' && (e.code === 'Space' || e.code === 'Enter')) {
      closeEvolutionModal();
    }
  });

  global.addEventListener('keyup', (e) => {
    keysHeld.delete(e.code);
  });

  canvas.addEventListener(
    'touchstart',
    (e) => {
      audio.unlock();
      if (state !== 'playing') return;
      e.preventDefault();
      if (joystick.active) return;

      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.clientX <= viewW * 0.72 || e.changedTouches.length === 1) {
          joystick.active = true;
          joystick.touchId = t.identifier;
          joystick.originX = t.clientX;
          joystick.originY = t.clientY;
          joystick.currX = t.clientX;
          joystick.currY = t.clientY;
          joystick.dx = 0;
          joystick.dy = 0;
          break;
        }
      }
    },
    { passive: false }
  );

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (state !== 'playing') return;
      e.preventDefault();
      if (!joystick.active) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joystick.touchId) {
          const rx = t.clientX - joystick.originX;
          const ry = t.clientY - joystick.originY;
          const dist = Math.hypot(rx, ry);
          const clamped = Math.min(dist, joystick.maxRadius);
          if (dist > 6) {
            const nx = rx / dist;
            const ny = ry / dist;
            const strength = clamped / joystick.maxRadius;
            joystick.dx = nx * strength;
            joystick.dy = ny * strength;
            joystick.currX = joystick.originX + nx * clamped;
            joystick.currY = joystick.originY + ny * clamped;
          } else {
            joystick.dx = 0;
            joystick.dy = 0;
            joystick.currX = joystick.originX;
            joystick.currY = joystick.originY;
          }
          break;
        }
      }
    },
    { passive: false }
  );

  function endTouchJoystick(e) {
    if (!joystick.active) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joystick.touchId) {
        joystick.active = false;
        joystick.touchId = null;
        joystick.dx = 0;
        joystick.dy = 0;
        break;
      }
    }
  }
  canvas.addEventListener('touchend', endTouchJoystick, { passive: true });
  canvas.addEventListener('touchcancel', endTouchJoystick, { passive: true });

  let mouseJoyDown = false;
  canvas.addEventListener('mousedown', (e) => {
    audio.unlock();
    if (state !== 'playing' || e.button !== 0) return;
    mouseJoyDown = true;
    joystick.active = true;
    joystick.originX = e.clientX;
    joystick.originY = e.clientY;
    joystick.currX = e.clientX;
    joystick.currY = e.clientY;
    joystick.dx = 0;
    joystick.dy = 0;
  });
  global.addEventListener('mousemove', (e) => {
    if (!mouseJoyDown || state !== 'playing') return;
    const rx = e.clientX - joystick.originX;
    const ry = e.clientY - joystick.originY;
    const dist = Math.hypot(rx, ry);
    const clamped = Math.min(dist, joystick.maxRadius);
    if (dist > 6) {
      const nx = rx / dist;
      const ny = ry / dist;
      const strength = clamped / joystick.maxRadius;
      joystick.dx = nx * strength;
      joystick.dy = ny * strength;
      joystick.currX = joystick.originX + nx * clamped;
      joystick.currY = joystick.originY + ny * clamped;
    } else {
      joystick.dx = 0;
      joystick.dy = 0;
      joystick.currX = joystick.originX;
      joystick.currY = joystick.originY;
    }
  });
  global.addEventListener('mouseup', () => {
    if (mouseJoyDown) {
      mouseJoyDown = false;
      joystick.active = false;
      joystick.dx = 0;
      joystick.dy = 0;
    }
  });

  function getMoveInput() {
    let ix = 0;
    let iy = 0;
    if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) iy -= 1;
    if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) iy += 1;
    if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) ix -= 1;
    if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) ix += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      return { x: ix / len, y: iy / len };
    }
    if (joystick.active && (joystick.dx !== 0 || joystick.dy !== 0)) {
      return { x: joystick.dx, y: joystick.dy };
    }
    return { x: 0, y: 0 };
  }

  // ==================== Derived Player Stats ====================
  function skillLvl(id) {
    return player.skills[id] || 0;
  }

  function hasUlt(ultId) {
    return !!player.ultimates[ultId];
  }

  function getActiveHero() {
    return DATA.HERO_MAP[player.heroId] || DATA.HEROES[0];
  }

  function getActiveStageInfo() {
    const hero = getActiveHero();
    return hero.stages[clamp(player.evoStage - 1, 0, 2)];
  }

  function getStats() {
    const meta = MetaStore.data ? MetaStore.data.upgrades : {};
    const hero = getActiveHero();
    const atkLv = skillLvl('atk_power');
    const cdLv = skillLvl('cooldown');
    const spdLv = skillLvl('move_speed');
    const magLv = skillLvl('magnet');
    const xpLv = skillLvl('xp_boost');
    const critLv = skillLvl('crit_rate');
    const armLv = skillLvl('armor');
    const overload = player.fallbacks.overload || 0;

    const metaAtk = (meta.atk || 0) * 0.06;
    const metaSpeed = (meta.speed || 0) * 0.04;
    const metaMagnet = (meta.magnet || 0) * 0.12;
    const metaXp = (meta.xp || 0) * 0.08;
    const metaGold = (meta.gold || 0) * 0.12;

    const hasteBuff = player.hasteBuffTimer > 0 ? 1.45 : 1.0;

    return {
      dmgMult: (hero.baseAtk + atkLv * 0.14 + metaAtk + overload * 0.15),
      cdMult: Math.pow(0.91, cdLv) * Math.pow(0.94, overload),
      moveSpeed: hero.baseSpeed * (1 + spdLv * 0.09 + metaSpeed) * hasteBuff,
      pickupRadius: 96 * (1 + magLv * 0.28 + metaMagnet),
      xpMult: 1 + xpLv * 0.15 + metaXp,
      goldMult: 1 + metaGold,
      critChance: 0.08 + critLv * 0.08,
      critMult: 1.75 + critLv * 0.15,
      damageReduction: Math.min(0.6, (hero.baseArmor * 0.04) + armLv * 0.07),
      regenPerSec: armLv * 0.5
    };
  }

  // ==================== VFX & Banner Helpers ====================
  function addParticles(x, y, color, count, speedMin = 40, speedMax = 170, sizeMin = 2.5, sizeMax = 5.5, life = 0.45) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(speedMin, speedMax);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: rand(sizeMin, sizeMax),
        color,
        life: rand(life * 0.65, life),
        maxLife: life
      });
    }
  }

  function addDamageNum(x, y, text, opts = {}) {
    if (damageNums.length >= MAX_DAMAGE_NUMS) damageNums.shift();
    damageNums.push({
      x: x + rand(-8, 8),
      y: y - 12 + rand(-4, 4),
      vy: opts.isCrit || opts.isEffective ? -60 : -44,
      text: String(text),
      isCrit: !!opts.isCrit,
      isHeal: !!opts.isHeal,
      isPlayerHurt: !!opts.isPlayerHurt,
      isEffective: !!opts.isEffective,
      isResisted: !!opts.isResisted,
      life: opts.isEffective || opts.isCrit ? 0.85 : 0.62,
      maxLife: opts.isEffective || opts.isCrit ? 0.85 : 0.62
    });
  }

  function triggerShake(power, duration) {
    shakePower = Math.max(shakePower, power);
    shakeTimer = Math.max(shakeTimer, duration);
  }

  function showBanner(text, isBoss = false) {
    el.waveBanner.textContent = text;
    el.waveBanner.classList.toggle('boss-alert', isBoss);
    el.waveBanner.classList.add('show');
    bannerTimer = isBoss ? 3.5 : 2.7;
  }

  // ==================== Spawning & Field Drops ====================
  function spawnGem(x, y, xp, type = 'xp') {
    if (gems.length >= MAX_GEMS && type === 'xp') {
      const target = gems[randInt(0, Math.min(25, gems.length - 1))];
      if (target && target.type === 'xp') {
        target.xp += xp;
        target.size = Math.min(11, 5.2 + Math.log2(target.xp + 1) * 1.15);
        return;
      }
    }
    gems.push({
      x: x + rand(-10, 10),
      y: y + rand(-10, 10),
      xp,
      type, // 'xp' | 'coin' | 'heal' | 'magnet' | 'bomb' | 'haste' | 'chest'
      size:
        type === 'chest'
          ? 14
          : type === 'coin'
          ? 8
          : type === 'heal' || type === 'magnet' || type === 'bomb' || type === 'haste'
          ? 10
          : Math.min(10.5, 5.2 + Math.log2(xp + 1) * 1.1),
      phase: Math.random() * Math.PI * 2,
      magnetized: false
    });
  }

  function getWavePhase(sec) {
    for (let i = 0; i < DATA.WAVE_PHASES.length; i++) {
      const p = DATA.WAVE_PHASES[i];
      if (sec >= p.minSec && sec < p.maxSec) return { phase: p, idx: i };
    }
    return { phase: DATA.WAVE_PHASES[DATA.WAVE_PHASES.length - 1], idx: DATA.WAVE_PHASES.length - 1 };
  }

  function pickEnemyTypeForTime(sec) {
    const { phase } = getWavePhase(sec);
    let total = 0;
    for (let i = 0; i < phase.weights.length; i++) total += phase.weights[i][1];
    let roll = Math.random() * total;
    for (let i = 0; i < phase.weights.length; i++) {
      roll -= phase.weights[i][1];
      if (roll <= 0) return phase.weights[i][0];
    }
    return phase.weights[0][0];
  }

  function spawnEnemy(typeKey, customX, customY, opts = {}) {
    const isBoss = !!DATA.BOSS_TYPES[typeKey];
    if (!isBoss && enemies.length >= MAX_ENEMIES) return null;

    const tpl = isBoss ? DATA.BOSS_TYPES[typeKey] : DATA.ENEMY_TYPES[typeKey];
    if (!tpl) return null;

    const minute = gameTime / 60;
    const endlessMult = gameTime > 900 ? 1 + ((gameTime - 900) / 60) * 0.25 : 1;
    const isElite = !isBoss && !!opts.isElite;
    const isMinion = !!opts.isMinion;

    const hpScale = isBoss
      ? (1 + Math.max(0, minute - 3) * 0.14) * endlessMult
      : (1 + minute * 0.28 + minute * minute * 0.032) * endlessMult * (isElite ? 4.2 : isMinion ? 0.72 : 1);
    const spdScale = isBoss
      ? Math.min(1.35, 1 + minute * 0.025)
      : Math.min(1.5, 1 + minute * 0.045) * (isElite ? 1.12 : 1);
    const dmgScale = isBoss
      ? (1 + minute * 0.08) * endlessMult
      : (1 + minute * 0.14) * endlessMult * (isElite ? 1.45 : 1);

    let x = customX;
    let y = customY;
    if (x === undefined || y === undefined) {
      const ang = Math.random() * Math.PI * 2;
      const rx = viewW * 0.5 + 85;
      const ry = viewH * 0.5 + 85;
      x = player.x + Math.cos(ang) * rx;
      y = player.y + Math.sin(ang) * ry;
    }

    const maxHp = Math.round(tpl.hp * hpScale);
    const enemy = {
      id: Math.random(),
      type: typeKey,
      name: isElite ? `精英・${tpl.name}` : tpl.name,
      element: tpl.element,
      isBoss,
      isElite,
      abilityType: tpl.abilityType || null,
      x,
      y,
      kbVx: 0,
      kbVy: 0,
      radius: tpl.radius * (isElite ? 1.25 : 1),
      hp: maxHp,
      maxHp,
      speed: tpl.speed * spdScale,
      damage: Math.round(tpl.damage * dmgScale),
      xp: Math.round(tpl.xp * (1 + minute * 0.14) * (isElite ? 4 : 1)),
      coins: tpl.coins * (isElite ? 4 : 1),
      kbResist: isElite ? Math.min(0.85, tpl.kbResist + 0.3) : tpl.kbResist,
      facing: 1,
      animPhase: Math.random() * Math.PI * 2,
      hurtTimer: 0,
      slowTimer: 0,
      slowFactor: 0,
      aiState: 'chase',
      aiTimer: typeKey === 'shadow_wolf' ? rand(2.2, 4.0) : isBoss ? 3.8 : 0,
      dashDirX: 0,
      dashDirY: 0,
      bossActionToggle: 0
    };
    enemies.push(enemy);
    return enemy;
  }

  function triggerEncirclement(ev) {
    showBanner(ev.label, true);
    audio.play('boss');
    const radius = Math.min(viewW, viewH) * 0.52 + 80;
    for (let i = 0; i < ev.count; i++) {
      if (enemies.length >= MAX_ENEMIES) break;
      const ang = (i / ev.count) * Math.PI * 2;
      spawnEnemy(ev.typeKey, player.x + Math.cos(ang) * radius, player.y + Math.sin(ang) * radius, {
        isElite: i % 8 === 0
      });
    }
  }

  function spawnBossEncounter(bossKey) {
    const keys = Object.keys(DATA.BOSS_TYPES);
    const chosenKey = bossKey && DATA.BOSS_TYPES[bossKey] ? bossKey : keys[bossesKilled % keys.length];
    const boss = spawnEnemy(chosenKey);
    if (!boss) return null;
    const elemStyle = THEME.getElementStyle(boss.element);
    audio.play('boss');
    triggerShake(9, 0.45);
    showBanner(`${elemStyle.symbol} 警告！${boss.name} 降臨戰場！`, true);
    return boss;
  }

  // ==================== Combat & Elemental Damage ====================
  function damageEnemy(enemy, rawDmg, element, kbX = 0, kbY = 0, kbForce = 0) {
    if (!enemy || enemy.hp <= 0) return;
    const stats = getStats();
    const isCrit = Math.random() < stats.critChance;
    const elemMult = DATA.getTypeMultiplier(element, enemy.element);
    const dmg = Math.max(1, Math.round(rawDmg * stats.dmgMult * elemMult * (isCrit ? stats.critMult : 1)));
    enemy.hp -= dmg;
    enemy.hurtTimer = 0.12;

    const resist = 1 - enemy.kbResist;
    if (kbForce > 0 && resist > 0) {
      enemy.kbVx += kbX * kbForce * resist;
      enemy.kbVy += kbY * kbForce * resist;
    }

    const label = elemMult > 1 ? `${dmg} 剋制!` : `${dmg}`;
    addDamageNum(enemy.x, enemy.y - enemy.radius * 0.5, label, {
      isCrit,
      isEffective: elemMult > 1,
      isResisted: elemMult < 1
    });
    audio.play('hit');

    if (enemy.hp <= 0) {
      killEnemy(enemy);
    }
  }

  function killEnemy(enemy) {
    kills++;
    audio.play('kill');
    const elemTheme = THEME.getElementStyle(enemy.element);

    if (enemy.isBoss) {
      bossesKilled++;
      triggerShake(13, 0.5);
      addParticles(enemy.x, enemy.y, elemTheme.color, 36, 60, 290, 4, 9, 0.75);
      addParticles(enemy.x, enemy.y, '#ffe07d', 22, 40, 220, 3, 7, 0.6);
      for (let i = 0; i < 10; i++) {
        spawnGem(enemy.x + rand(-34, 34), enemy.y + rand(-34, 34), Math.max(14, Math.round(enemy.xp / 8)), 'xp');
      }
      for (let c = 0; c < 6; c++) {
        spawnGem(enemy.x + rand(-28, 28), enemy.y + rand(-28, 28), Math.max(4, Math.round(enemy.coins / 6)), 'coin');
      }
      spawnGem(enemy.x, enemy.y, 0, 'chest');
      showBanner(`🏆 擊敗 ${enemy.name}！掉落首領秘寶箱！`, false);
    } else if (enemy.isElite) {
      addParticles(enemy.x, enemy.y, '#ffd24c', 18, 45, 200, 3, 6.5, 0.5);
      spawnGem(enemy.x, enemy.y, enemy.xp, 'xp');
      for (let c = 0; c < 3; c++) {
        spawnGem(enemy.x + rand(-14, 14), enemy.y + rand(-14, 14), Math.max(1, Math.round(enemy.coins / 3)), 'coin');
      }
      const dropPool = ['heal', 'magnet', 'haste', 'bomb'];
      spawnGem(enemy.x, enemy.y, 1, dropPool[randInt(0, dropPool.length - 1)]);
    } else {
      addParticles(enemy.x, enemy.y, elemTheme.color, 8, 40, 150, 2.5, 5, 0.4);
      spawnGem(enemy.x, enemy.y, enemy.xp, 'xp');
      if (Math.random() < 0.18) {
        spawnGem(enemy.x, enemy.y, enemy.coins || 1, 'coin');
      } else if (Math.random() < 0.02) {
        spawnGem(enemy.x, enemy.y, 20, 'heal');
      }
    }
  }

  function hurtPlayer(rawDmg) {
    if (player.invulnTimer > 0 || state !== 'playing') return;
    const stats = getStats();
    const dmg = Math.max(1, Math.round(rawDmg * (1 - stats.damageReduction)));
    player.hp = Math.max(0, player.hp - dmg);
    player.hurtTimer = 0.24;
    player.invulnTimer = 0.45;
    damageFlash = 0.45;
    triggerShake(6, 0.2);
    addDamageNum(player.x, player.y - 34, dmg, { isPlayerHurt: true });
    audio.play('hurt');

    if (player.hp <= 0) {
      triggerGameOver();
    }
  }

  function findNearestEnemy(x, y, maxRange = 900) {
    let best = null;
    let bestSq = maxRange * maxRange;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.hp <= 0) continue;
      const dSq = distSq(x, y, e.x, e.y);
      if (dSq < bestSq) {
        bestSq = dSq;
        best = e;
      }
    }
    return best;
  }

  // ==================== 8 Active Weapons + 6 Awakened Ultimates ====================
  function getSkillData(id) {
    return DATA.SKILL_MAP[id];
  }

  function getSigBonus(skillId) {
    const hero = getActiveHero();
    if (hero.signatureSkill !== skillId) return { dmgMult: 1, radiusBonus: 0 };
    const st = getActiveStageInfo();
    return { dmgMult: st.sigBonus, radiusBonus: st.radiusBonus };
  }

  function fireArcaneBolt(stats) {
    const lvl = skillLvl('arcane_bolt') || 1;
    const cfg = getSkillData('arcane_bolt').levels[lvl - 1];
    const target = findNearestEnemy(player.x, player.y, 580);
    if (!target) return false;

    const hero = getActiveHero();
    const elemColor = THEME.getElementStyle(hero.element).color;
    const baseAngle = Math.atan2(target.y - player.y, target.x - player.x);
    const spread = 0.14;

    for (let i = 0; i < cfg.count; i++) {
      if (projectiles.length >= MAX_PROJECTILES) projectiles.shift();
      const ang = baseAngle + (i - (cfg.count - 1) / 2) * spread;
      projectiles.push({
        kind: 'bolt',
        element: hero.element,
        color: elemColor,
        x: player.x + Math.cos(ang) * 20,
        y: player.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * cfg.speed,
        vy: Math.sin(ang) * cfg.speed,
        radius: 7.5,
        dmg: cfg.dmg,
        pierce: cfg.pierce,
        hitIds: new Set(),
        life: 1.5
      });
    }
    audio.play('shoot');
    player.cds.arcane_bolt = cfg.cd * stats.cdMult;
    return true;
  }

  function triggerChainLightning(stats) {
    const lvl = skillLvl('chain_lightning');
    if (lvl <= 0) return false;
    const cfg = getSkillData('chain_lightning').levels[lvl - 1];
    const ult = hasUlt('ult_thunder_tempest');
    const sig = getSigBonus('chain_lightning');

    const first = findNearestEnemy(player.x, player.y, 480);
    if (!first) return false;

    const chains = ult ? 12 : cfg.chains;
    const jumpRange = (ult ? 310 : cfg.range) + sig.radiusBonus;
    const dmg = cfg.dmg * (ult ? 1.85 : 1) * sig.dmgMult;
    const hitSet = new Set();
    const points = [{ x: player.x, y: player.y - 12 }];

    let curr = first;
    for (let c = 0; c < chains && curr; c++) {
      hitSet.add(curr.id);
      points.push({ x: curr.x, y: curr.y });
      addParticles(curr.x, curr.y, '#ffe875', 6, 40, 140, 2, 4.5, 0.3);
      damageEnemy(curr, dmg * Math.pow(0.91, c), 'electric', 0, 0, 0);

      let next = null;
      let nextSq = jumpRange * jumpRange;
      const nearby = queryEnemiesInRadius(curr.x, curr.y, jumpRange);
      for (let i = 0; i < nearby.length; i++) {
        const cand = nearby[i];
        if (cand.hp <= 0 || hitSet.has(cand.id)) continue;
        const d = distSq(curr.x, curr.y, cand.x, cand.y);
        if (d < nextSq) {
          nextSq = d;
          next = cand;
        }
      }
      curr = next;
    }

    lightningBolts.push({ points, life: ult ? 0.32 : 0.22, maxLife: ult ? 0.32 : 0.22, isUlt: ult });
    if (ult) {
      // Extra sky strikes on random nearby foes
      const targets = queryEnemiesInRadius(player.x, player.y, 460);
      for (let k = 0; k < Math.min(4, targets.length); k++) {
        const t = targets[randInt(0, targets.length - 1)];
        if (t && t.hp > 0) {
          damageEnemy(t, dmg * 0.75, 'electric', 0, 0, 0);
          lightningBolts.push({
            points: [{ x: t.x + rand(-18, 18), y: t.y - 180 }, { x: t.x, y: t.y }],
            life: 0.25,
            maxLife: 0.25,
            isUlt: true
          });
        }
      }
    }

    audio.play('lightning');
    player.cds.chain_lightning = Math.max(0.55, cfg.cd * (ult ? 0.75 : 1) * stats.cdMult);
    return true;
  }

  function triggerFlameNova(stats) {
    const lvl = skillLvl('flame_nova');
    if (lvl <= 0) return false;
    const cfg = getSkillData('flame_nova').levels[lvl - 1];
    const ult = hasUlt('ult_inferno_cataclysm');
    const sig = getSigBonus('flame_nova');

    const radius = (ult ? 330 : cfg.radius) + sig.radiusBonus;
    const dmg = cfg.dmg * (ult ? 2.1 : 1) * sig.dmgMult;
    const nearby = queryEnemiesInRadius(player.x, player.y, radius + 30);

    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (e.hp <= 0) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= radius + e.radius) {
        damageEnemy(e, dmg, 'fire', dx / d, dy / d, ult ? 300 : 210);
      }
    }

    novaRings.push({ x: player.x, y: player.y, maxRadius: radius, life: 0.42, maxLife: 0.42, color: '#ff6b3d' });
    if (ult) {
      novaRings.push({ x: player.x, y: player.y, maxRadius: radius * 0.65, life: 0.55, maxLife: 0.55, color: '#ffe066' });
      groundZones.push({
        x: player.x,
        y: player.y,
        radius: radius * 0.52,
        dmg: dmg * 0.22,
        element: 'fire',
        color: '#ff6b3d',
        life: 3.0,
        maxLife: 3.0,
        tickCd: 0.45
      });
    }
    addParticles(player.x, player.y, '#ff8e3c', ult ? 30 : 18, 80, 260, 3, 6.5, 0.45);
    audio.play('nova');
    player.cds.flame_nova = Math.max(1.1, cfg.cd * (ult ? 0.78 : 1) * stats.cdMult);
    return true;
  }

  function updateOrbitingBlades(dt) {
    const lvl = skillLvl('orbit_blades');
    if (lvl <= 0) return;
    const cfg = getSkillData('orbit_blades').levels[lvl - 1];
    const ult = hasUlt('ult_emerald_storm');
    const sig = getSigBonus('orbit_blades');

    const count = ult ? 10 : cfg.count;
    const orbitR = cfg.radius + sig.radiusBonus + (ult ? 22 : 0);
    const rotSpeed = cfg.rotSpeed * (ult ? 1.4 : 1);
    player.bladeAngle += rotSpeed * dt;

    const bladeDmg = cfg.dmg * (ult ? 1.75 : 1) * sig.dmgMult;
    const candidates = queryEnemiesInRadius(player.x, player.y, orbitR + 65);

    for (let b = 0; b < count; b++) {
      const ringR = ult && b % 2 === 1 ? orbitR * 0.66 : orbitR;
      const ang = player.bladeAngle + (b * Math.PI * 2) / count;
      const bx = player.x + Math.cos(ang) * ringR;
      const by = player.y + Math.sin(ang) * ringR;

      for (let i = 0; i < candidates.length; i++) {
        const e = candidates[i];
        if (e.hp <= 0) continue;
        if (e.bladeHitAt && gameTime - e.bladeHitAt < 0.25) continue;
        const hitR = e.radius + (ult ? 18 : 14);
        if (distSq(bx, by, e.x, e.y) <= hitR * hitR) {
          e.bladeHitAt = gameTime;
          const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
          damageEnemy(e, bladeDmg, 'grass', (e.x - player.x) / d, (e.y - player.y) / d, 115);
          addParticles(bx, by, '#9effde', 4, 30, 100, 2, 4, 0.24);
        }
      }
    }

    if (ult) {
      player.cds.ult_pulse -= dt;
      if (player.cds.ult_pulse <= 0) {
        player.cds.ult_pulse = 0.85;
        for (let k = 0; k < 4; k++) {
          if (projectiles.length >= MAX_PROJECTILES) projectiles.shift();
          const ang = player.bladeAngle + (k * Math.PI) / 2;
          projectiles.push({
            kind: 'wind_blade',
            element: 'grass',
            color: '#52ffab',
            x: player.x,
            y: player.y,
            vx: Math.cos(ang) * 420,
            vy: Math.sin(ang) * 420,
            radius: 11,
            dmg: bladeDmg * 1.15,
            pierce: 4,
            hitIds: new Set(),
            life: 1.25
          });
        }
      }
    }
  }

  function updateFrostAura(dt) {
    const lvl = skillLvl('frost_aura');
    if (lvl <= 0) return;
    const cfg = getSkillData('frost_aura').levels[lvl - 1];
    const ult = hasUlt('ult_absolute_zero');
    const sig = getSigBonus('frost_aura');

    const radius = (ult ? 275 : cfg.radius) + sig.radiusBonus;
    const slow = ult ? 0.65 : cfg.slow;
    const nearby = queryEnemiesInRadius(player.x, player.y, radius + 30);

    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (e.hp <= 0) continue;
      if (distSq(player.x, player.y, e.x, e.y) <= (radius + e.radius) ** 2) {
        e.slowTimer = 0.35;
        e.slowFactor = Math.max(e.slowFactor, slow);
      }
    }

    player.cds.frost_tick -= dt;
    if (player.cds.frost_tick <= 0) {
      player.cds.frost_tick = cfg.tickCd;
      const tickDmg = cfg.dmg * (ult ? 2.1 : 1) * sig.dmgMult;
      for (let i = 0; i < nearby.length; i++) {
        const e = nearby[i];
        if (e.hp <= 0) continue;
        if (distSq(player.x, player.y, e.x, e.y) <= (radius + e.radius) ** 2) {
          damageEnemy(e, tickDmg, 'water', 0, 0, 0);
        }
      }
      if (ult && Math.random() < 0.35) {
        novaRings.push({ x: player.x, y: player.y, maxRadius: radius, life: 0.4, maxLife: 0.4, color: '#7ce8ff' });
      }
    }
  }

  function fireHomingOrbs(stats) {
    const lvl = skillLvl('homing_orbs');
    if (lvl <= 0) return false;
    const cfg = getSkillData('homing_orbs').levels[lvl - 1];
    const ult = hasUlt('ult_astral_singularity');
    const sig = getSigBonus('homing_orbs');

    const first = findNearestEnemy(player.x, player.y, 680);
    if (!first) return false;

    const count = ult ? 8 : cfg.count;
    const dmg = cfg.dmg * (ult ? 1.75 : 1) * sig.dmgMult;
    const spd = cfg.speed * (ult ? 1.25 : 1);

    for (let i = 0; i < count; i++) {
      if (projectiles.length >= MAX_PROJECTILES) projectiles.shift();
      const ang = Math.atan2(first.y - player.y, first.x - player.x) + ((i - (count - 1) / 2) * 0.35);
      projectiles.push({
        kind: 'homing',
        element: 'psychic',
        color: ult ? '#f2b8ff' : '#c77dff',
        x: player.x,
        y: player.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        speed: spd,
        radius: ult ? 10 : 8,
        dmg,
        pierce: ult ? 2 : 0,
        explodeRadius: ult ? 72 : 0,
        hitIds: new Set(),
        life: 2.3
      });
    }
    audio.play('shoot');
    player.cds.homing_orbs = Math.max(0.6, cfg.cd * (ult ? 0.78 : 1) * stats.cdMult);
    return true;
  }

  function triggerQuakeZone(stats) {
    const lvl = skillLvl('quake_zone');
    if (lvl <= 0) return false;
    const cfg = getSkillData('quake_zone').levels[lvl - 1];
    const ult = hasUlt('ult_tectonic_wrath');
    const sig = getSigBonus('quake_zone');

    const count = ult ? 4 : cfg.count;
    const radius = (ult ? 148 : cfg.radius) + sig.radiusBonus;
    const dmg = cfg.dmg * (ult ? 1.9 : 1) * sig.dmgMult;

    for (let i = 0; i < count; i++) {
      const target = findNearestEnemy(player.x + rand(-120, 120), player.y + rand(-120, 120), 420);
      const zx = target ? target.x : player.x + rand(-150, 150);
      const zy = target ? target.y : player.y + rand(-150, 150);
      groundZones.push({
        x: zx,
        y: zy,
        radius,
        dmg,
        element: 'rock',
        color: ult ? '#ff9d42' : '#d4a359',
        life: cfg.duration + (ult ? 1.5 : 0),
        maxLife: cfg.duration + (ult ? 1.5 : 0),
        tickCd: 0.45
      });
    }

    if (ult) {
      triggerShake(7, 0.25);
      novaRings.push({ x: player.x, y: player.y, maxRadius: 340, life: 0.45, maxLife: 0.45, color: '#f0b860' });
      const all = queryEnemiesInRadius(player.x, player.y, 350);
      for (let i = 0; i < all.length; i++) {
        const e = all[i];
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
        damageEnemy(e, dmg * 1.4, 'rock', (e.x - player.x) / d, (e.y - player.y) / d, 220);
      }
    }

    player.cds.quake_zone = Math.max(1.2, cfg.cd * stats.cdMult);
    return true;
  }

  function fireSolarBeam(stats) {
    const lvl = skillLvl('solar_beam');
    if (lvl <= 0) return false;
    const cfg = getSkillData('solar_beam').levels[lvl - 1];
    const target = findNearestEnemy(player.x, player.y, cfg.length);
    const ang = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.facing >= 0 ? 0 : Math.PI;
    const x2 = player.x + Math.cos(ang) * cfg.length;
    const y2 = player.y + Math.sin(ang) * cfg.length;

    const hitHalfW = cfg.width * 0.55;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.hp <= 0) continue;
      const d2 = pointToSegmentDistSq(e.x, e.y, player.x, player.y, x2, y2);
      const r = hitHalfW + e.radius;
      if (d2 <= r * r) {
        damageEnemy(e, cfg.dmg, 'fire', Math.cos(ang), Math.sin(ang), 140);
      }
    }

    beams.push({ x1: player.x, y1: player.y, x2, y2, width: cfg.width, life: 0.26, maxLife: 0.26 });
    audio.play('nova');
    player.cds.solar_beam = Math.max(0.95, cfg.cd * stats.cdMult);
    return true;
  }

  // ==================== Progression, Modals Queue & Evolution ====================
  function enqueueModal(modalObj) {
    pendingModals.push(modalObj);
    if (state === 'playing') {
      processPendingModals();
    }
  }

  function processPendingModals() {
    if (pendingModals.length === 0) {
      state = 'playing';
      syncSkillChips();
      syncHUD();
      return;
    }

    // Priority: evo > chest > levelup
    pendingModals.sort((a, b) => {
      const order = { evo: 0, chest: 1, levelup: 2 };
      return (order[a.type] ?? 9) - (order[b.type] ?? 9);
    });

    const next = pendingModals.shift();
    if (next.type === 'evo') {
      openEvolutionModal(next.stage);
    } else if (next.type === 'chest') {
      openChestModal(next.bonusCoins);
    } else if (next.type === 'levelup') {
      openLevelUpModal();
    }
  }

  function gainXp(amount) {
    if (state !== 'playing' && state !== 'levelup' && state !== 'chest' && state !== 'evolving') return;
    const stats = getStats();
    player.xp += amount * stats.xpMult;

    let leveled = false;
    while (player.xp >= player.xpNeeded) {
      player.xp -= player.xpNeeded;
      player.level++;
      player.xpNeeded = Math.round(16 + player.level * 11 + Math.pow(player.level, 1.35) * 2.5);
      leveled = true;
      checkLevelEvolution();
      pendingModals.push({ type: 'levelup' });
    }
    if (leveled && state === 'playing') {
      processPendingModals();
    }
  }

  function checkLevelEvolution() {
    if (player.level >= DATA.EVO_LEVELS[2] && player.evoStage < 3) {
      triggerEvolutionInternal(3, true);
    } else if (player.level >= DATA.EVO_LEVELS[1] && player.evoStage < 2) {
      triggerEvolutionInternal(2, true);
    }
  }

  function triggerEvolutionInternal(targetStage, fromQueue = false) {
    const stage = clamp(targetStage || player.evoStage + 1, 2, 3);
    if (stage <= player.evoStage) return false;
    const prevStageInfo = getActiveStageInfo();
    player.evoStage = stage;
    const nextStageInfo = getActiveStageInfo();

    // Stat & survival boost on evolution
    const hpBonus = stage === 2 ? 25 : 40;
    player.maxHp += hpBonus;
    player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.4));
    player.invulnTimer = Math.max(player.invulnTimer, 2.6);
    player.radius = Math.round(17 * nextStageInfo.scale);

    // Clear enemy projectiles & knockback surrounding monsters
    enemyProjectiles.length = 0;
    aoeWarnings.length = 0;
    const nearby = queryEnemiesInRadius(player.x, player.y, 260);
    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const resist = 1 - e.kbResist;
      e.kbVx += (dx / d) * 320 * resist;
      e.kbVy += (dy / d) * 320 * resist;
    }

    // Record unlocked stage in bestiary
    if (MetaStore.data) {
      MetaStore.data.seenStages[player.heroId] = Math.max(MetaStore.data.seenStages[player.heroId] || 1, stage);
      MetaStore.save();
    }

    const evoPayload = { type: 'evo', stage, prevName: prevStageInfo.name, nextInfo: nextStageInfo };
    if (fromQueue) {
      pendingModals.push(evoPayload);
    } else {
      openEvolutionModal(stage, prevStageInfo.name);
    }
    return true;
  }

  function openEvolutionModal(stage, prevNameOverride) {
    state = 'evolving';
    resetInputs();
    audio.play('evolve');
    triggerShake(8, 0.35);
    addParticles(player.x, player.y, '#ffe47a', 36, 80, 280, 3, 7, 0.75);

    const hero = getActiveHero();
    const info = hero.stages[stage - 1];
    const prevInfo = hero.stages[Math.max(0, stage - 2)];
    el.evoSub.textContent = `達成 Lv.${DATA.EVO_LEVELS[stage - 1]} 突破！短暫無敵並清除全場敵方彈幕`;
    el.evoNames.textContent = `${prevNameOverride || prevInfo.name} → ${info.name}`;
    el.evoBonus.innerHTML = `${info.desc}<br>體型強化 <b>${Math.round(info.scale * 100)}%</b> ｜ 招牌技能威力 <b>${Math.round(info.sigBonus * 100)}%</b>`;
    el.screenEvo.classList.remove('hidden');
    syncHUD();
  }

  function closeEvolutionModal() {
    el.screenEvo.classList.add('hidden');
    processPendingModals();
  }

  function getAvailableUltimates() {
    return DATA.ULTIMATES.filter(
      (u) => !hasUlt(u.id) && skillLvl(u.reqActive) >= 5 && skillLvl(u.reqPassive) >= u.reqPassiveLv
    );
  }

  function getRewardChoices(allowUltimates = true) {
    const picked = [];
    const ults = allowUltimates ? getAvailableUltimates() : [];

    if (forceUltimateNext) {
      forceUltimateNext = false;
      const forced = ults[0] || DATA.ULTIMATES.find((u) => !hasUlt(u.id)) || DATA.ULTIMATES[0];
      if (forced) picked.push(forced);
    } else if (ults.length > 0) {
      picked.push(ults[randInt(0, ults.length - 1)]);
    }

    const pool = [...DATA.ACTIVE_SKILLS, ...DATA.PASSIVE_SKILLS].filter(
      (s) => skillLvl(s.id) < s.maxLevel && !picked.some((p) => p.id === s.id)
    );

    while (picked.length < 3 && pool.length > 0) {
      const idx = randInt(0, pool.length - 1);
      picked.push(pool.splice(idx, 1)[0]);
    }

    for (const fb of DATA.FALLBACK_REWARDS) {
      if (picked.length < 3) picked.push(fb);
    }
    return picked;
  }

  function renderRewardCards(containerEl, choices) {
    containerEl.innerHTML = '';
    choices.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isUlt = item.kind === 'ultimate';
      btn.className = isUlt ? 'skill-card is-ultimate' : 'skill-card';

      let badgeHtml = '';
      let catLabel = THEME.CARD_THEMES[item.kind]?.label || '強化';
      let descHtml = '';
      let recipeHtml = '';

      if (isUlt) {
        badgeHtml = `<span class="badge-lvl badge-ult">★ 覺醒奧義 ★</span>`;
        descHtml = item.desc;
        const aName = DATA.SKILL_MAP[item.reqActive]?.name || '';
        const pName = DATA.SKILL_MAP[item.reqPassive]?.name || '';
        recipeHtml = `<div class="card-recipe">合成配方：${aName} Lv.5 + ${pName} Lv.${item.reqPassiveLv}</div>`;
      } else if (item.kind === 'fallback') {
        badgeHtml = `<span class="badge-lvl badge-new">滿級加成</span>`;
        descHtml = item.desc;
      } else {
        const curLv = skillLvl(item.id);
        const nextLv = curLv + 1;
        badgeHtml =
          curLv === 0
            ? `<span class="badge-lvl badge-new">NEW</span>`
            : `<span class="badge-lvl">Lv.${curLv} → Lv.${nextLv}</span>`;
        descHtml =
          item.kind === 'active'
            ? item.levels[nextLv - 1].desc
            : item.desc(nextLv);
        if (item.kind === 'active') {
          const elemKey = item.element === 'hero' ? getActiveHero().element : item.element;
          const elemInfo = THEME.getElementStyle(elemKey);
          catLabel = `${elemInfo.symbol} ${elemInfo.name}系主動`;
        }
      }

      btn.innerHTML = `
        <span class="card-keyhint">[${idx + 1}]</span>
        <div class="card-top">
          <div class="card-icon" style="border-color: ${item.color}66">${SPRITES.getSkillIconSvg(item.id)}</div>
          <div class="card-meta">
            <div class="card-name">${item.name}</div>
            <div class="card-badges">
              ${badgeHtml}
              <span class="badge-cat">${catLabel}</span>
            </div>
          </div>
        </div>
        <div class="card-desc">${descHtml}</div>
        ${recipeHtml}
      `;
      btn.addEventListener('click', () => {
        if (performance.now() < cardUnlockAt) return;
        chooseRewardCard(item.id);
      });
      containerEl.appendChild(btn);
    });
  }

  function openLevelUpModal() {
    state = 'levelup';
    resetInputs();
    audio.play('levelup');
    addParticles(player.x, player.y, '#ffe885', 24, 60, 220, 3, 6.5, 0.65);

    currentChoices = getRewardChoices(true);
    el.levelUpSub.textContent = `已達 Lv. ${player.level} — 點選一張卡牌強化戰力（按 1 / 2 / 3）`;
    renderRewardCards(el.levelUpCards, currentChoices);

    cardUnlockAt = performance.now() + 240;
    el.screenLevelUp.classList.remove('hidden');
    syncHUD();
  }

  function openChestModal(bonusCoins) {
    state = 'chest';
    resetInputs();
    audio.play('chest');
    const coinsGot = Math.round((bonusCoins || 35) * getStats().goldMult);
    runCoins += coinsGot;

    currentChoices = getRewardChoices(true);
    el.chestSub.textContent = `獲得 🪙 ${coinsGot} 金幣！請從以下三項秘寶中挑選一項（按 1 / 2 / 3）`;
    renderRewardCards(el.chestCards, currentChoices);

    cardUnlockAt = performance.now() + 240;
    el.screenChest.classList.remove('hidden');
    syncHUD();
  }

  function chooseRewardCard(id) {
    audio.unlock();
    const item = DATA.SKILL_MAP[id];
    if (!item) return;

    if (item.kind === 'ultimate') {
      player.ultimates[id] = true;
      // Ensure required active is at least Lv.5 if forced via debug
      if (skillLvl(item.reqActive) < 5) player.skills[item.reqActive] = 5;
      audio.play('ultimate');
      showBanner(`🌟 覺醒奧義習得：${item.name}！`, true);
      addParticles(player.x, player.y, item.color, 34, 80, 260, 3.5, 7, 0.7);
    } else if (item.kind === 'fallback') {
      if (id === 'fallback_overload') {
        player.fallbacks.overload++;
      } else {
        player.fallbacks.vitality++;
        player.maxHp += 25;
        player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.5));
        runCoins += 30;
      }
    } else {
      const nextLv = Math.min(item.maxLevel, skillLvl(id) + 1);
      player.skills[id] = nextLv;
      if (id === 'max_hp') {
        player.maxHp += 25;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        addDamageNum(player.x, player.y - 34, '+25', { isHeal: true });
      }
      if (player.cds[id] !== undefined && nextLv === 1) {
        player.cds[id] = 0.25;
      }
    }

    el.screenLevelUp.classList.add('hidden');
    el.screenChest.classList.add('hidden');
    processPendingModals();
  }

  // ==================== Update Loop ====================
  function update(dt) {
    animClock += dt;
    if (gachaAnim.pulling) {
      gachaAnim.timer += dt;
      gachaAnim.crackLevel = gachaAnim.timer > 0.42 ? 2 : gachaAnim.timer > 0.16 ? 1 : 0;
    }

    if (state !== 'playing') return;

    gameTime += dt;
    const stats = getStats();

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) el.waveBanner.classList.remove('show');
    }
    if (shakeTimer > 0) {
      shakeTimer -= dt;
      if (shakeTimer <= 0) shakePower = 0;
    }
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt * 1.4);
    if (bombFlash > 0) bombFlash = Math.max(0, bombFlash - dt * 2.2);
    if (player.hasteBuffTimer > 0) player.hasteBuffTimer = Math.max(0, player.hasteBuffTimer - dt);

    // Wave Phase transitions
    const { phase, idx: phaseIdx } = getWavePhase(gameTime);
    if (phaseIdx !== lastWavePhaseIdx) {
      lastWavePhaseIdx = phaseIdx;
      if (phaseIdx > 0) showBanner(`⚡ ${phase.label}`, false);
    }
    if (gameTime >= 900 && !endlessNotified) {
      endlessNotified = true;
      showBanner('🔥 15 分鐘突破！進入無盡狂暴強化模式！', true);
    }

    // Scheduled Bosses (3, 6, 9, 12 min) & Endless Bosses (15m+)
    for (let i = 0; i < DATA.BOSS_SCHEDULE.length; i++) {
      if (!triggeredBossIndices.has(i) && gameTime >= DATA.BOSS_SCHEDULE[i].time) {
        triggeredBossIndices.add(i);
        spawnBossEncounter(DATA.BOSS_SCHEDULE[i].bossKey);
      }
    }
    if (gameTime >= nextEndlessBossTime) {
      nextEndlessBossTime += 180;
      spawnBossEncounter();
    }

    // Encirclement Swarm Events
    for (let i = 0; i < DATA.ENCIRCLEMENT_EVENTS.length; i++) {
      if (!triggeredEncircleIndices.has(i) && gameTime >= DATA.ENCIRCLEMENT_EVENTS[i].time) {
        triggeredEncircleIndices.add(i);
        triggerEncirclement(DATA.ENCIRCLEMENT_EVENTS[i]);
      }
    }

    // Periodic Field Drop (Magnet, Bomb, Heal, Haste)
    fieldDropTimer -= dt;
    if (fieldDropTimer <= 0) {
      fieldDropTimer = 30;
      const cycle = ['magnet', 'heal', 'bomb', 'haste'];
      const dropType = cycle[fieldDropCycle % cycle.length];
      fieldDropCycle++;
      const ang = Math.random() * Math.PI * 2;
      spawnGem(player.x + Math.cos(ang) * 210, player.y + Math.sin(ang) * 210, 1, dropType);
    }

    // Player movement
    const move = getMoveInput();
    player.vx = move.x * stats.moveSpeed;
    player.vy = move.y * stats.moveSpeed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (Math.abs(move.x) > 0.08) player.facing = move.x >= 0 ? 1 : -1;
    const movingMag = Math.hypot(move.x, move.y);
    player.walkPhase += dt * (movingMag > 0.05 ? 9.5 + movingMag * 3 : 2.2);

    if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    // Passive HP regen
    if (stats.regenPerSec > 0 && player.hp < player.maxHp) {
      player.regenAccum += stats.regenPerSec * dt;
      if (player.regenAccum >= 1) {
        const heal = Math.floor(player.regenAccum);
        player.regenAccum -= heal;
        player.hp = Math.min(player.maxHp, player.hp + heal);
      }
    }

    // Enemy spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const span = Math.max(1, phase.maxSec - phase.minSec);
      const t = clamp((gameTime - phase.minSec) / span, 0, 1);
      spawnTimer = phase.spawnIntervalStart + (phase.spawnIntervalEnd - phase.spawnIntervalStart) * t;
      const batch = Math.random() < phase.batchChance ? 2 : 1;
      for (let b = 0; b < batch; b++) {
        const isElite = Math.random() < phase.eliteChance;
        spawnEnemy(pickEnemyTypeForTime(gameTime), undefined, undefined, { isElite });
      }
    }

    rebuildSpatialGrid();

    // Update Active Weapons
    player.cds.arcane_bolt -= dt;
    if (player.cds.arcane_bolt <= 0 && !fireArcaneBolt(stats)) player.cds.arcane_bolt = 0.14;

    if (skillLvl('chain_lightning') > 0) {
      player.cds.chain_lightning -= dt;
      if (player.cds.chain_lightning <= 0 && !triggerChainLightning(stats)) player.cds.chain_lightning = 0.2;
    }
    if (skillLvl('flame_nova') > 0) {
      player.cds.flame_nova -= dt;
      if (player.cds.flame_nova <= 0) triggerFlameNova(stats);
    }
    if (skillLvl('homing_orbs') > 0) {
      player.cds.homing_orbs -= dt;
      if (player.cds.homing_orbs <= 0 && !fireHomingOrbs(stats)) player.cds.homing_orbs = 0.25;
    }
    if (skillLvl('quake_zone') > 0) {
      player.cds.quake_zone -= dt;
      if (player.cds.quake_zone <= 0) triggerQuakeZone(stats);
    }
    if (skillLvl('solar_beam') > 0) {
      player.cds.solar_beam -= dt;
      if (player.cds.solar_beam <= 0) fireSolarBeam(stats);
    }
    updateOrbitingBlades(dt);
    updateFrostAura(dt);

    // Update Ground Zones (Quake Zone & Ultimate Fire Ring)
    for (let i = groundZones.length - 1; i >= 0; i--) {
      const gz = groundZones[i];
      gz.life -= dt;
      if (gz.life <= 0) {
        groundZones.splice(i, 1);
        continue;
      }
      gz.tickCd -= dt;
      if (gz.tickCd <= 0) {
        gz.tickCd = 0.48;
        const nearby = queryEnemiesInRadius(gz.x, gz.y, gz.radius + 25);
        for (let k = 0; k < nearby.length; k++) {
          const e = nearby[k];
          if (e.hp > 0 && distSq(gz.x, gz.y, e.x, e.y) <= (gz.radius + e.radius) ** 2) {
            damageEnemy(e, gz.dmg, gz.element, 0, 0, 0);
          }
        }
      }
    }

    // Update Player Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (p.kind === 'homing') {
        const tgt = findNearestEnemy(p.x, p.y, 460);
        if (tgt) {
          const desired = Math.atan2(tgt.y - p.y, tgt.x - p.x);
          const curAng = Math.atan2(p.vy, p.vx);
          let diff = desired - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = curAng + clamp(diff, -5.5 * dt, 5.5 * dt);
          p.vx = Math.cos(nextAng) * p.speed;
          p.vy = Math.sin(nextAng) * p.speed;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        projectiles.splice(i, 1);
        continue;
      }

      const nearby = queryEnemiesInRadius(p.x, p.y, p.radius + 60);
      let removed = false;
      for (let j = 0; j < nearby.length; j++) {
        const e = nearby[j];
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const hitR = p.radius + e.radius;
        if (distSq(p.x, p.y, e.x, e.y) <= hitR * hitR) {
          p.hitIds.add(e.id);
          const vLen = Math.hypot(p.vx, p.vy) || 1;
          damageEnemy(e, p.dmg, p.element, p.vx / vLen, p.vy / vLen, 125);
          addParticles(p.x, p.y, p.color, 4, 30, 110, 2, 4, 0.22);

          if (p.explodeRadius > 0) {
            novaRings.push({ x: p.x, y: p.y, maxRadius: p.explodeRadius, life: 0.24, maxLife: 0.24, color: '#e2a3ff' });
            const splash = queryEnemiesInRadius(p.x, p.y, p.explodeRadius);
            for (let s = 0; s < splash.length; s++) {
              if (splash[s] !== e && splash[s].hp > 0) {
                damageEnemy(splash[s], p.dmg * 0.5, 'psychic', 0, 0, 0);
              }
            }
          }

          if (p.pierce > 0) {
            p.pierce--;
          } else {
            projectiles.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }

    // Update AoE Boss Warnings
    for (let i = aoeWarnings.length - 1; i >= 0; i--) {
      const w = aoeWarnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        novaRings.push({ x: w.x, y: w.y, maxRadius: w.radius, life: 0.32, maxLife: 0.32, color: w.color });
        addParticles(w.x, w.y, w.color, 18, 60, 210, 3, 6, 0.4);
        if (distSq(player.x, player.y, w.x, w.y) <= (w.radius + player.radius * 0.7) ** 2) {
          hurtPlayer(w.dmg);
        }
        aoeWarnings.splice(i, 1);
      }
    }

    // Update Enemy Projectiles
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = enemyProjectiles[i];
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      ep.life -= dt;
      if (ep.life <= 0) {
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (distSq(ep.x, ep.y, player.x, player.y) <= (ep.radius + player.radius * 0.8) ** 2) {
        hurtPlayer(ep.dmg);
        enemyProjectiles.splice(i, 1);
      }
    }

    // Update Enemies & Boss AI + Soft Separation
    const maxDistLimit = Math.max(viewW, viewH) * 0.85 + 380;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hp <= 0) {
        enemies.splice(i, 1);
        continue;
      }

      if (e.hurtTimer > 0) e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer === 0) e.slowFactor = 0;
      }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (!e.isBoss && dist > maxDistLimit) {
        const ang = Math.random() * Math.PI * 2;
        e.x = player.x + Math.cos(ang) * (viewW * 0.55 + 90);
        e.y = player.y + Math.sin(ang) * (viewH * 0.55 + 90);
        continue;
      }

      const nx = dx / dist;
      const ny = dy / dist;
      const slowMult = 1 - (e.slowFactor || 0);
      e.animPhase += dt * (e.type === 'bat' ? 16 : e.type === 'shadow_wolf' ? 11 : 6.5) * slowMult;

      let moveVx = nx * e.speed * slowMult;
      let moveVy = ny * e.speed * slowMult;

      if (e.type === 'shadow_wolf') {
        if (e.aiState === 'chase') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0 && dist < 310 && dist > 75) {
            e.aiState = 'windup';
            e.aiTimer = 0.45;
            e.dashDirX = nx;
            e.dashDirY = ny;
          }
        } else if (e.aiState === 'windup') {
          e.aiTimer -= dt;
          moveVx *= 0.15;
          moveVy *= 0.15;
          if (e.aiTimer <= 0) {
            e.aiState = 'dash';
            e.aiTimer = 0.34;
          }
        } else if (e.aiState === 'dash') {
          e.aiTimer -= dt;
          moveVx = e.dashDirX * e.speed * 3.1 * slowMult;
          moveVy = e.dashDirY * e.speed * 3.1 * slowMult;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = rand(3.0, 4.6);
          }
        }
      }

      if (e.isBoss) {
        if (e.aiState === 'chase') {
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.bossActionToggle = (e.bossActionToggle + 1) % 2;
            if (e.bossActionToggle === 1) {
              e.aiState = 'chargeWindup';
              e.aiTimer = 0.88;
              e.dashDirX = nx;
              e.dashDirY = ny;
            } else {
              e.aiState = 'abilityWindup';
              e.aiTimer = 0.85;
              // Place telegraph AoE warning circles near player
              for (let w = 0; w < 3; w++) {
                aoeWarnings.push({
                  x: player.x + rand(-110, 110),
                  y: player.y + rand(-110, 110),
                  radius: 68,
                  timer: 1.05,
                  maxTimer: 1.05,
                  dmg: e.damage * 0.9,
                  color: THEME.getElementStyle(e.element).color
                });
              }
            }
          }
        } else if (e.aiState === 'chargeWindup') {
          e.aiTimer -= dt;
          moveVx = 0;
          moveVy = 0;
          if (e.aiTimer <= 0) {
            e.aiState = 'charge';
            e.aiTimer = 0.56;
            triggerShake(4, 0.2);
          }
        } else if (e.aiState === 'charge') {
          e.aiTimer -= dt;
          moveVx = e.dashDirX * e.speed * 4.2;
          moveVy = e.dashDirY * e.speed * 4.2;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 3.6;
          }
        } else if (e.aiState === 'abilityWindup') {
          e.aiTimer -= dt;
          moveVx *= 0.2;
          moveVy *= 0.2;
          if (e.aiTimer <= 0) {
            // Radial bullet burst + minion summon
            const bulletColor = THEME.getElementStyle(e.element).color;
            const projCount = 8;
            for (let b = 0; b < projCount; b++) {
              if (enemyProjectiles.length >= MAX_ENEMY_PROJ) enemyProjectiles.shift();
              const ang = (b / projCount) * Math.PI * 2;
              enemyProjectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(ang) * 210,
                vy: Math.sin(ang) * 210,
                radius: 8,
                dmg: Math.round(e.damage * 0.65),
                color: bulletColor,
                life: 2.8
              });
            }
            const minionPool = ['slime', 'bat', 'ember_imp', 'psy_wisp'];
            for (let m = 0; m < 4 && enemies.length < MAX_ENEMIES; m++) {
              const ang = (m / 4) * Math.PI * 2;
              spawnEnemy(minionPool[m], e.x + Math.cos(ang) * 90, e.y + Math.sin(ang) * 90, { isMinion: true });
            }
            e.aiState = 'chase';
            e.aiTimer = 4.2;
          }
        }
      }

      // Soft separation
      let sepX = 0;
      let sepY = 0;
      const cx = Math.floor(e.x / CELL_SIZE);
      const cy = Math.floor(e.y / CELL_SIZE);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const bucket = spatialGrid.get(cellKey(cx + ox, cy + oy));
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const other = bucket[k];
            if (other === e || other.hp <= 0) continue;
            const sdx = e.x - other.x;
            const sdy = e.y - other.y;
            const minD = e.radius + other.radius + 4;
            const d2 = sdx * sdx + sdy * sdy;
            if (d2 > 0.01 && d2 < minD * minD) {
              const d = Math.sqrt(d2);
              const push = (minD - d) / minD;
              sepX += (sdx / d) * push * 130;
              sepY += (sdy / d) * push * 130;
            }
          }
        }
      }

      e.x += (moveVx + sepX + e.kbVx) * dt;
      e.y += (moveVy + sepY + e.kbVy) * dt;
      e.kbVx *= Math.pow(0.02, dt);
      e.kbVy *= Math.pow(0.02, dt);
      if (Math.abs(moveVx) > 2) e.facing = moveVx >= 0 ? 1 : -1;

      const hitDist = (player.radius + e.radius) * 0.82;
      if (distSq(player.x, player.y, e.x, e.y) <= hitDist * hitDist) {
        hurtPlayer(e.damage);
        if (state !== 'playing') return;
      }
    }

    // Update Gems, Coins & Field Drops
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.phase += dt * 4;
      const dx = player.x - g.x;
      const dy = player.y - g.y;
      const dSq = dx * dx + dy * dy;
      if (g.type !== 'chest' && dSq <= stats.pickupRadius * stats.pickupRadius) {
        g.magnetized = true;
      }
      if (g.magnetized) {
        const d = Math.sqrt(dSq) || 1;
        g.x += (dx / d) * 480 * dt;
        g.y += (dy / d) * 480 * dt;
      }
      if (dSq <= (player.radius + 16) * (player.radius + 16)) {
        gems.splice(i, 1);
        if (g.type === 'heal') {
          const healAmt = Math.min(player.maxHp - player.hp, Math.max(20, Math.round(player.maxHp * 0.35)));
          player.hp += healAmt;
          if (healAmt > 0) addDamageNum(player.x, player.y - 34, `+${healAmt}`, { isHeal: true });
          audio.play('pickup');
        } else if (g.type === 'coin') {
          const coinGain = Math.max(1, Math.round(g.xp * stats.goldMult));
          runCoins += coinGain;
          audio.play('coin');
        } else if (g.type === 'magnet') {
          for (let j = 0; j < gems.length; j++) {
            if (gems[j].type === 'xp' || gems[j].type === 'coin') gems[j].magnetized = true;
          }
          showBanner('🧲 磁鐵吸取全場寶石與金幣！', false);
          audio.play('pickup');
        } else if (g.type === 'bomb') {
          bombFlash = 0.7;
          triggerShake(10, 0.35);
          audio.play('bomb');
          const blast = queryEnemiesInRadius(player.x, player.y, Math.max(viewW, viewH) * 0.75);
          for (let j = 0; j < blast.length; j++) {
            if (!blast[j].isBoss) {
              damageEnemy(blast[j], 9999, getActiveHero().element, 0, 0, 0);
            } else {
              damageEnemy(blast[j], 260, getActiveHero().element, 0, 0, 0);
            }
          }
          showBanner('💣 清場炸彈引爆！', false);
        } else if (g.type === 'haste') {
          player.hasteBuffTimer = 6.0;
          player.invulnTimer = Math.max(player.invulnTimer, 4.0);
          showBanner('⭐ 疾風無敵強化（4秒無敵＋加速）！', false);
          audio.play('levelup');
        } else if (g.type === 'chest') {
          enqueueModal({ type: 'chest', bonusCoins: 40 });
          if (state !== 'playing') return;
        } else {
          gainXp(g.xp);
          audio.play('pickup');
          if (state !== 'playing') return;
        }
      }
    }

    // Visual effects decay
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = damageNums.length - 1; i >= 0; i--) {
      const dn = damageNums[i];
      dn.y += dn.vy * dt;
      dn.vy *= Math.pow(0.25, dt);
      dn.life -= dt;
      if (dn.life <= 0) damageNums.splice(i, 1);
    }
    for (let i = lightningBolts.length - 1; i >= 0; i--) {
      lightningBolts[i].life -= dt;
      if (lightningBolts[i].life <= 0) lightningBolts.splice(i, 1);
    }
    for (let i = novaRings.length - 1; i >= 0; i--) {
      novaRings[i].life -= dt;
      if (novaRings[i].life <= 0) novaRings.splice(i, 1);
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].life -= dt;
      if (beams[i].life <= 0) beams.splice(i, 1);
    }

    if (fireflies.length < 24) {
      fireflies.push({
        x: player.x + rand(-viewW * 0.65, viewW * 0.65),
        y: player.y + rand(-viewH * 0.65, viewH * 0.65),
        vx: rand(-14, 14),
        vy: rand(-14, 14),
        phase: Math.random() * Math.PI * 2,
        size: rand(1.6, 3.2)
      });
    }
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.phase += dt * 3;
      if (Math.abs(f.x - player.x) > viewW * 0.72 || Math.abs(f.y - player.y) > viewH * 0.72) {
        f.x = player.x + rand(-viewW * 0.6, viewW * 0.6);
        f.y = player.y + rand(-viewH * 0.6, viewH * 0.6);
      }
    }

    syncHUD();
  }

  // ==================== Rendering ====================
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let shakeX = 0;
    let shakeY = 0;
    if (shakeTimer > 0 && shakePower > 0) {
      shakeX = rand(-shakePower, shakePower);
      shakeY = rand(-shakePower, shakePower);
    }

    const camX = player.x - viewW * 0.5 + shakeX;
    const camY = player.y - viewH * 0.5 + shakeY;

    // 1. Ground
    SPRITES.drawProceduralGround(ctx, camX, camY, viewW, viewH, animClock);

    // 2. Ground Zones (Quake & Ult Fire)
    for (let i = 0; i < groundZones.length; i++) {
      const gz = groundZones[i];
      const sx = gz.x - camX;
      const sy = gz.y - camY;
      const pulse = 0.72 + Math.sin(animClock * 7 + i) * 0.25;
      const grad = ctx.createRadialGradient(sx, sy, gz.radius * 0.2, sx, sy, gz.radius);
      grad.addColorStop(0, gz.color + '44');
      grad.addColorStop(1, gz.color + '05');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, gz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = gz.color;
      ctx.globalAlpha = pulse * clamp(gz.life, 0, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, gz.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Boss AoE Telegraph Circles
    for (let i = 0; i < aoeWarnings.length; i++) {
      const w = aoeWarnings[i];
      const sx = w.x - camX;
      const sy = w.y - camY;
      const prog = 1 - w.timer / w.maxTimer;
      ctx.fillStyle = 'rgba(255, 68, 68, 0.20)';
      ctx.beginPath();
      ctx.arc(sx, sy, w.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 88, 60, 0.34)';
      ctx.beginPath();
      ctx.arc(sx, sy, w.radius * prog, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff6b52';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, w.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Frost Aura field
    const frostLv = skillLvl('frost_aura');
    if (frostLv > 0) {
      const cfg = getSkillData('frost_aura').levels[frostLv - 1];
      const ult = hasUlt('ult_absolute_zero');
      const sig = getSigBonus('frost_aura');
      const radius = (ult ? 275 : cfg.radius) + sig.radiusBonus;
      const px = player.x - camX;
      const py = player.y - camY;
      const fg = ctx.createRadialGradient(px, py, radius * 0.2, px, py, radius);
      fg.addColorStop(0, 'rgba(120, 232, 255, 0.04)');
      fg.addColorStop(0.82, ult ? 'rgba(100, 230, 255, 0.22)' : 'rgba(100, 215, 255, 0.14)');
      fg.addColorStop(1, 'rgba(130, 235, 255, 0.4)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(165, 240, 255, 0.5)';
      ctx.lineWidth = ult ? 2.4 : 1.6;
      ctx.stroke();
    }

    // 5. Shockwave rings
    for (let i = 0; i < novaRings.length; i++) {
      const nr = novaRings[i];
      const prog = 1 - nr.life / nr.maxLife;
      const r = nr.maxRadius * prog;
      const alpha = 1 - prog;
      const sx = nr.x - camX;
      const sy = nr.y - camY;
      ctx.strokeStyle = nr.color || '#ff8e3c';
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 6. Gems & Drops
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      const sx = g.x - camX;
      const sy = g.y - camY;
      if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) continue;
      SPRITES.drawFieldItem(ctx, g, sx, sy, animClock);
    }

    // 7. Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (sx < -140 || sx > viewW + 140 || sy < -140 || sy > viewH + 140) continue;
      SPRITES.drawEnemy(ctx, e, sx, sy, animClock);
    }

    // 8. Hero
    SPRITES.drawHero(ctx, player.heroId, player.evoStage, player.x - camX, player.y - camY, {
      facing: player.facing,
      walkPhase: player.walkPhase,
      hurtTimer: player.hurtTimer,
      invulnTimer: player.invulnTimer,
      clock: animClock,
      showMiniHp: true,
      hp: player.hp,
      maxHp: player.maxHp,
      spriteScale: SPRITES.SPRITE_SCALE
    });

    // 9. Orbiting Blades
    const bladeLv = skillLvl('orbit_blades');
    if (bladeLv > 0) {
      const cfg = getSkillData('orbit_blades').levels[bladeLv - 1];
      const ult = hasUlt('ult_emerald_storm');
      const sig = getSigBonus('orbit_blades');
      const count = ult ? 10 : cfg.count;
      const orbitR = cfg.radius + sig.radiusBonus + (ult ? 22 : 0);
      for (let b = 0; b < count; b++) {
        const ringR = ult && b % 2 === 1 ? orbitR * 0.66 : orbitR;
        const ang = player.bladeAngle + (b * Math.PI * 2) / count;
        const bx = player.x + Math.cos(ang) * ringR - camX;
        const by = player.y + Math.sin(ang) * ringR - camY;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang + Math.PI * 0.5);
        ctx.fillStyle = ult ? '#fff5a6' : '#d9fff2';
        ctx.strokeStyle = ult ? '#3ee296' : '#4be8b0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(4.6, 4);
        ctx.lineTo(0, 10);
        ctx.lineTo(-4.6, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 10. Solar Beams
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      const alpha = bm.life / bm.maxLife;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255, 160, 56, ${alpha * 0.7})`;
      ctx.lineWidth = bm.width;
      ctx.beginPath();
      ctx.moveTo(bm.x1 - camX, bm.y1 - camY);
      ctx.lineTo(bm.x2 - camX, bm.y2 - camY);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 250, 210, ${alpha})`;
      ctx.lineWidth = bm.width * 0.4;
      ctx.stroke();
      ctx.restore();
    }

    // 11. Projectiles
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const sx = p.x - camX;
      const sy = p.y - camY;
      const glow = ctx.createRadialGradient(sx, sy, 1, sx, sy, p.radius * 2.2);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.4, p.color || '#57d8ff');
      glow.addColorStop(1, 'rgba(87, 216, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, p.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < enemyProjectiles.length; i++) {
      const ep = enemyProjectiles[i];
      const sx = ep.x - camX;
      const sy = ep.y - camY;
      ctx.fillStyle = ep.color || '#ff5666';
      ctx.beginPath();
      ctx.arc(sx, sy, ep.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 12. Chain Lightning
    for (let i = 0; i < lightningBolts.length; i++) {
      const lb = lightningBolts[i];
      const alpha = lb.life / lb.maxLife;
      ctx.save();
      ctx.strokeStyle = lb.isUlt ? `rgba(255, 232, 92, ${alpha})` : `rgba(158, 224, 255, ${alpha})`;
      ctx.lineWidth = lb.isUlt ? 4.2 : 3.2;
      ctx.beginPath();
      for (let k = 0; k < lb.points.length; k++) {
        const pt = lb.points[k];
        const sx = pt.x - camX;
        const sy = pt.y - camY;
        if (k === 0) ctx.moveTo(sx, sy);
        else {
          const prev = lb.points[k - 1];
          ctx.lineTo((prev.x + pt.x) * 0.5 - camX + rand(-12, 12), (prev.y + pt.y) * 0.5 - camY + rand(-12, 12));
          ctx.lineTo(sx, sy);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 13. Particles & Fireflies
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x - camX, pt.y - camY, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      const a = 0.28 + (Math.sin(f.phase) * 0.5 + 0.5) * 0.52;
      ctx.fillStyle = `rgba(235, 255, 185, ${a})`;
      ctx.beginPath();
      ctx.arc(f.x - camX, f.y - camY, f.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 14. Damage Numbers
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < damageNums.length; i++) {
      const dn = damageNums[i];
      const sx = dn.x - camX;
      const sy = dn.y - camY;
      ctx.globalAlpha = clamp(dn.life / dn.maxLife, 0, 1);
      ctx.font = dn.isEffective || dn.isCrit
        ? '900 17px system-ui, sans-serif'
        : '800 13.5px system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText(dn.text, sx, sy);
      ctx.fillStyle = dn.isHeal
        ? '#6effa8'
        : dn.isPlayerHurt
        ? '#ff6b7d'
        : dn.isEffective
        ? '#ffd84d'
        : dn.isCrit
        ? '#ffe88a'
        : dn.isResisted
        ? '#9eb2bd'
        : '#ffffff';
      ctx.fillText(dn.text, sx, sy);
    }
    ctx.globalAlpha = 1;

    // 15. Screen Flashes
    if (damageFlash > 0) {
      ctx.fillStyle = `rgba(255, 40, 60, ${damageFlash * 0.35})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (bombFlash > 0) {
      ctx.fillStyle = `rgba(255, 240, 190, ${bombFlash * 0.45})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 16. Virtual Joystick
    if (joystick.active && state === 'playing') {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 34, 28, 0.42)';
      ctx.strokeStyle = 'rgba(244, 199, 98, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(244, 199, 98, 0.85)';
      ctx.beginPath();
      ctx.arc(joystick.currX, joystick.currY, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderSubCanvases() {
    if (state === 'start') {
      if (activeMenu === 'start') {
        previewCtx.clearRect(0, 0, 128, 128);
        const heroId = MetaStore.data.selectedHero;
        SPRITES.drawHero(previewCtx, heroId, 1, 64, 72, {
          facing: 1,
          walkPhase: animClock * 4,
          clock: animClock,
          spriteScale: 1.45
        });
      } else if (activeMenu === 'gacha') {
        gachaCtx.clearRect(0, 0, 160, 140);
        SPRITES.drawEgg(
          gachaCtx,
          80,
          72,
          gachaAnim.pulling ? animClock : 0,
          gachaAnim.pulling ? gachaAnim.crackLevel : 0,
          animClock
        );
      } else if (activeMenu === 'bestiary') {
        bestiaryCtx.clearRect(0, 0, 160, 160);
        const unlocked = MetaStore.data.unlockedHeroes.includes(bestiaryHeroId);
        SPRITES.drawHero(bestiaryCtx, bestiaryHeroId, bestiaryStage, 80, 92, {
          facing: 1,
          walkPhase: animClock * 3.2,
          clock: animClock,
          silhouette: !unlocked,
          spriteScale: 1.5
        });
      }
    } else if (state === 'evolving') {
      evoCtx.clearRect(0, 0, 170, 170);
      SPRITES.drawHero(evoCtx, player.heroId, player.evoStage, 85, 100, {
        facing: 1,
        walkPhase: animClock * 4.5,
        clock: animClock,
        spriteScale: 1.5
      });
    }
  }

  // ==================== HUD & Out-of-Run Meta UIs ====================
  function syncSkillChips() {
    el.skillBar.innerHTML = '';
    for (const ult of DATA.ULTIMATES) {
      if (!hasUlt(ult.id)) continue;
      const chip = document.createElement('div');
      chip.className = 'skill-chip is-ultimate';
      chip.innerHTML = `${SPRITES.getSkillIconSvg(ult.id)}<span>${ult.name}</span>`;
      el.skillBar.appendChild(chip);
    }
    for (const s of [...DATA.ACTIVE_SKILLS, ...DATA.PASSIVE_SKILLS]) {
      const lv = skillLvl(s.id);
      if (lv <= 0) continue;
      const chip = document.createElement('div');
      chip.className = s.kind === 'passive' ? 'skill-chip is-passive' : 'skill-chip';
      chip.innerHTML = `${SPRITES.getSkillIconSvg(s.id)}<span>Lv.${lv}</span>`;
      el.skillBar.appendChild(chip);
    }
  }

  function syncHUD() {
    const hero = getActiveHero();
    const elem = THEME.getElementStyle(hero.element);
    const stageInfo = getActiveStageInfo();
    el.hudHeroName.textContent = `${elem.symbol} ${stageInfo.name}`;
    el.hudHeroStage.textContent = `階段 ${player.evoStage}/3`;
    el.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    el.hpBarFill.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
    el.lvlText.textContent = String(player.level);
    el.xpText.textContent = `${Math.floor(player.xp)} / ${player.xpNeeded}`;
    el.xpBarFill.style.width = `${clamp((player.xp / player.xpNeeded) * 100, 0, 100)}%`;
    el.timerText.textContent = formatTime(gameTime);
    el.killText.textContent = String(kills);
    el.runCoinText.textContent = String(runCoins);

    const activeBoss = enemies.find((e) => e.isBoss && e.hp > 0);
    if (activeBoss) {
      const bElem = THEME.getElementStyle(activeBoss.element);
      el.bossHud.classList.remove('hidden');
      el.bossNameText.textContent = `${bElem.symbol} ${activeBoss.name}`;
      el.bossHpText.textContent = `${Math.max(0, Math.ceil(activeBoss.hp))} / ${activeBoss.maxHp}`;
      el.bossHpFill.style.width = `${clamp((activeBoss.hp / activeBoss.maxHp) * 100, 0, 100)}%`;
    } else {
      el.bossHud.classList.add('hidden');
    }
  }

  function syncMuteLabels() {
    const icon = audio.muted ? '🔇' : '🔊';
    el.btnHudMute.textContent = icon;
    el.btnStartMute.textContent = icon;
    el.btnPauseMute.textContent = audio.muted ? '音效：靜音' : '音效：開啟';
  }

  function toggleMuteAll() {
    audio.toggleMute();
    syncMuteLabels();
  }

  function syncCoinBadges() {
    const c = String(MetaStore.data.coins);
    el.metaCoinsHome.textContent = c;
    el.metaCoinsUpgrades.textContent = c;
    el.metaCoinsGacha.textContent = c;
  }

  function renderStartScreen() {
    const meta = MetaStore.data;
    syncCoinBadges();
    el.bestTimeVal.textContent = formatTime(meta.bestTime);
    el.bestKillsVal.textContent = String(meta.bestKills);
    el.bestLevelVal.textContent = `Lv. ${meta.bestLevel}`;

    const hero = DATA.HERO_MAP[meta.selectedHero] || DATA.HEROES[0];
    const elem = THEME.getElementStyle(hero.element);
    const sigName = DATA.SKILL_MAP[hero.signatureSkill]?.name || '';
    const strongNames = (DATA.TYPE_CHART[hero.element]?.strong || []).map((k) => THEME.getElementStyle(k).name).join('／');

    el.selectedHeroName.textContent = hero.stages[0].name;
    el.selectedHeroElem.textContent = `${elem.symbol} ${elem.name}`;
    el.selectedHeroElem.style.background = elem.bg;
    el.selectedHeroElem.style.borderColor = elem.border;
    el.selectedHeroElem.style.color = elem.light;
    el.selectedHeroEvo.textContent = `進化：${hero.stages[0].name} → ${hero.stages[1].name}(Lv.8) → ${hero.stages[2].name}(Lv.20)`;
    el.selectedHeroSig.textContent = `招牌：${sigName} ｜ 剋制：${strongNames}`;

    el.heroRoster.innerHTML = '';
    DATA.HEROES.forEach((h) => {
      const unlocked = meta.unlockedHeroes.includes(h.id);
      const hElem = THEME.getElementStyle(h.element);
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = `hero-slot ${h.id === meta.selectedHero ? 'selected' : ''} ${unlocked ? '' : 'locked'}`;
      slot.innerHTML = `
        <span class="hero-slot-icon">${unlocked ? hElem.symbol : '🔒'}</span>
        <span class="hero-slot-name">${unlocked ? h.stages[0].name : '未解鎖'}</span>
        ${unlocked ? '' : '<span class="hero-slot-lock">扭蛋獲得</span>'}
      `;
      slot.addEventListener('click', () => {
        if (!unlocked) {
          openSubMenu('gacha');
          return;
        }
        meta.selectedHero = h.id;
        MetaStore.save();
        renderStartScreen();
      });
      el.heroRoster.appendChild(slot);
    });
  }

  function renderUpgradesScreen() {
    const meta = MetaStore.data;
    syncCoinBadges();
    el.upgradeList.innerHTML = '';

    DATA.META_UPGRADES.forEach((u) => {
      const lv = meta.upgrades[u.id] || 0;
      const isMax = lv >= u.maxLevel;
      const cost = DATA.getUpgradeCost(u.id, lv);
      const canBuy = !isMax && meta.coins >= cost;

      const card = document.createElement('div');
      card.className = 'upgrade-item';

      let pips = '';
      for (let i = 0; i < u.maxLevel; i++) {
        pips += `<div class="upgrade-pip ${i < lv ? 'filled' : ''}"></div>`;
      }

      card.innerHTML = `
        <div>
          <div class="upgrade-head">
            <span class="upgrade-name">${u.name}</span>
            <span class="upgrade-lv">Lv.${lv} / ${u.maxLevel}</span>
          </div>
          <div class="upgrade-desc">${u.desc(lv)}</div>
        </div>
        <div class="upgrade-pips">${pips}</div>
      `;

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'btn upgrade-buy-btn';
      buyBtn.disabled = !canBuy;
      buyBtn.textContent = isMax ? '已達滿級' : `升級 (🪙 ${cost})`;
      buyBtn.addEventListener('click', () => {
        if (lv >= u.maxLevel || meta.coins < cost) return;
        meta.coins -= cost;
        meta.upgrades[u.id] = lv + 1;
        MetaStore.save();
        audio.play('coin');
        renderUpgradesScreen();
      });
      card.appendChild(buyBtn);
      el.upgradeList.appendChild(card);
    });
  }

  function performGachaRoll(count) {
    const meta = MetaStore.data;
    const cost = count === 10 ? DATA.GACHA_CONFIG.tenCost : DATA.GACHA_CONFIG.singleCost;
    if (gachaAnim.pulling || meta.coins < cost) return;

    meta.coins -= cost;
    const pulls = [];
    for (let i = 0; i < count; i++) {
      meta.gachaPity++;
      const locked = DATA.HEROES.filter((h) => !meta.unlockedHeroes.includes(h.id));
      let chosenHero = null;
      let isNew = false;

      if (locked.length > 0 && (meta.gachaPity >= DATA.GACHA_CONFIG.pityLimit || Math.random() < DATA.GACHA_CONFIG.newHeroChance)) {
        chosenHero = locked[randInt(0, locked.length - 1)];
        meta.unlockedHeroes.push(chosenHero.id);
        meta.seenStages[chosenHero.id] = Math.max(meta.seenStages[chosenHero.id] || 0, 1);
        meta.gachaPity = 0;
        isNew = true;
      } else {
        chosenHero = DATA.HEROES[randInt(0, DATA.HEROES.length - 1)];
        if (!meta.unlockedHeroes.includes(chosenHero.id)) {
          meta.unlockedHeroes.push(chosenHero.id);
          meta.seenStages[chosenHero.id] = Math.max(meta.seenStages[chosenHero.id] || 0, 1);
          meta.gachaPity = 0;
          isNew = true;
        } else {
          meta.coins += DATA.GACHA_CONFIG.duplicateRefund;
        }
      }
      pulls.push({ hero: chosenHero, isNew });
    }
    MetaStore.save();

    gachaAnim.pulling = true;
    gachaAnim.timer = 0;
    gachaAnim.crackLevel = 0;
    el.btnPullOne.disabled = true;
    el.btnPullTen.disabled = true;
    el.gachaStatusMsg.textContent = '✨ 怪獸蛋共鳴孵化中...';
    el.gachaResults.innerHTML = '';

    setTimeout(() => {
      gachaAnim.pulling = false;
      gachaAnim.crackLevel = 0;
      audio.play('gacha');
      renderGachaScreen(pulls);
    }, 600);
  }

  function renderGachaScreen(lastPulls = null) {
    const meta = MetaStore.data;
    syncCoinBadges();
    const lockedCount = DATA.HEROES.filter((h) => !meta.unlockedHeroes.includes(h.id)).length;
    el.pityText.textContent =
      lockedCount === 0
        ? '🎉 全部 6 隻原創怪獸已解鎖！重複將轉為 +50 金幣'
        : `距離保底必中未解鎖怪獸：${meta.gachaPity} / ${DATA.GACHA_CONFIG.pityLimit} 抽`;
    el.pityBarFill.style.width = `${clamp((meta.gachaPity / DATA.GACHA_CONFIG.pityLimit) * 100, 0, 100)}%`;

    el.btnPullOne.disabled = gachaAnim.pulling || meta.coins < DATA.GACHA_CONFIG.singleCost;
    el.btnPullTen.disabled = gachaAnim.pulling || meta.coins < DATA.GACHA_CONFIG.tenCost;

    if (lastPulls) {
      const newCount = lastPulls.filter((p) => p.isNew).length;
      el.gachaStatusMsg.textContent =
        newCount > 0 ? `🎊 恭喜孵化出 ${newCount} 隻新怪獸！` : '重複怪獸已自動轉換為金幣補償！';
      el.gachaResults.innerHTML = '';
      lastPulls.forEach((p) => {
        const elem = THEME.getElementStyle(p.hero.element);
        const card = document.createElement('div');
        card.className = `gacha-pull-card ${p.isNew ? 'is-new' : ''}`;
        card.innerHTML = `
          <div style="font-size: 18px;">${elem.symbol}</div>
          <div style="font-weight: 800; color: #fff4d2;">${p.hero.stages[0].name}</div>
          <span class="gacha-pull-tag" style="background: ${p.isNew ? '#ffd64433' : 'rgba(255,255,255,0.1)'}; color: ${p.isNew ? '#ffe98a' : '#c6d6cd'};">
            ${p.isNew ? 'NEW 解鎖' : `+${DATA.GACHA_CONFIG.duplicateRefund} 金幣`}
          </span>
        `;
        el.gachaResults.appendChild(card);
      });
    }
  }

  function renderBestiaryScreen() {
    const meta = MetaStore.data;
    el.bestiaryOwnedCount.textContent = `已解鎖 ${meta.unlockedHeroes.length}/${DATA.HEROES.length}`;

    el.bestiaryTabs.innerHTML = '';
    DATA.HEROES.forEach((h) => {
      const unlocked = meta.unlockedHeroes.includes(h.id);
      const elem = THEME.getElementStyle(h.element);
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `bestiary-tab ${h.id === bestiaryHeroId ? 'active' : ''}`;
      tab.textContent = unlocked ? `${elem.symbol} ${h.stages[0].name}` : `🔒 ${elem.name}`;
      tab.addEventListener('click', () => {
        bestiaryHeroId = h.id;
        bestiaryStage = 1;
        renderBestiaryScreen();
      });
      el.bestiaryTabs.appendChild(tab);
    });

    const hero = DATA.HERO_MAP[bestiaryHeroId] || DATA.HEROES[0];
    const unlocked = meta.unlockedHeroes.includes(hero.id);
    const elem = THEME.getElementStyle(hero.element);
    const stageInfo = hero.stages[bestiaryStage - 1];

    el.bestiaryStagePills.innerHTML = '';
    [1, 2, 3].forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stage-pill-btn ${bestiaryStage === st ? 'active' : ''}`;
      btn.textContent = st === 1 ? '階段 1' : st === 2 ? '階段 2 (Lv.8)' : '最終形態 (Lv.20)';
      btn.addEventListener('click', () => {
        bestiaryStage = st;
        renderBestiaryScreen();
      });
      el.bestiaryStagePills.appendChild(btn);
    });

    const strongNames = (DATA.TYPE_CHART[hero.element]?.strong || []).map((k) => THEME.getElementStyle(k).name).join('、');
    const weakNames = (DATA.TYPE_CHART[hero.element]?.weak || []).map((k) => THEME.getElementStyle(k).name).join('、');
    const sigName = DATA.SKILL_MAP[hero.signatureSkill]?.name || '';

    el.bestiaryDetails.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <strong style="font-size:18px; color:#fff5d6;">${unlocked ? stageInfo.name : '？？？ (未解鎖剪影)'}</strong>
        <span class="elem-pill" style="background:${elem.bg}; border-color:${elem.border}; color:${elem.light};">${elem.symbol} ${elem.name}屬性</span>
      </div>
      <div>${unlocked ? stageInfo.desc : '尚未獲得此怪獸，可透過扭蛋孵化解鎖全三段進化形態。'}</div>
      <div style="margin-top:6px;">
        <b>招牌主動：</b>${sigName} ｜ <b>基礎生命：</b>${hero.baseHp} ｜ <b>移速：</b>${hero.baseSpeed}
      </div>
      <div>
        <b>屬性剋制（1.5x）：</b>${strongNames} ｜ <b>被剋（0.75x）：</b>${weakNames}
      </div>
      <div style="margin-top:4px; color:#ffe29a;">
        <b>解鎖方式：</b>${hero.unlockDesc}
      </div>
    `;
  }

  function openSubMenu(menuName) {
    activeMenu = menuName;
    el.screenStart.classList.toggle('hidden', menuName !== 'start');
    el.screenUpgrades.classList.toggle('hidden', menuName !== 'upgrades');
    el.screenGacha.classList.toggle('hidden', menuName !== 'gacha');
    el.screenBestiary.classList.toggle('hidden', menuName !== 'bestiary');

    if (menuName === 'start') renderStartScreen();
    else if (menuName === 'upgrades') renderUpgradesScreen();
    else if (menuName === 'gacha') renderGachaScreen();
    else if (menuName === 'bestiary') renderBestiaryScreen();
  }

  // ==================== Game Lifecycle ====================
  function resetGame() {
    const meta = MetaStore.data || MetaStore.load();
    const hero = DATA.HERO_MAP[meta.selectedHero] || DATA.HEROES[0];
    const hpBonus = (meta.upgrades.hp || 0) * 15;

    gameTime = 0;
    lastWavePhaseIdx = -1;
    endlessNotified = false;
    triggeredBossIndices.clear();
    nextEndlessBossTime = 900;
    triggeredEncircleIndices.clear();
    fieldDropTimer = 26;
    fieldDropCycle = 0;

    kills = 0;
    bossesKilled = 0;
    runCoins = 0;
    spawnTimer = 0.55;
    bannerTimer = 0;
    shakeTimer = 0;
    shakePower = 0;
    damageFlash = 0;
    bombFlash = 0;
    pendingModals = [];
    forceUltimateNext = false;
    el.waveBanner.classList.remove('show');

    player.heroId = hero.id;
    player.evoStage = 1;
    player.x = 0;
    player.y = 0;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.radius = 17;
    player.maxHp = hero.baseHp + hpBonus;
    player.hp = player.maxHp;
    player.baseSpeed = hero.baseSpeed;
    player.level = 1;
    player.xp = 0;
    player.xpNeeded = 22;
    player.hurtTimer = 0;
    player.invulnTimer = 0;
    player.hasteBuffTimer = 0;
    player.walkPhase = 0;
    player.skills = {
      arcane_bolt: 1,
      [hero.signatureSkill]: 1
    };
    player.ultimates = {};
    player.fallbacks = { overload: 0, vitality: 0 };
    player.cds = {
      arcane_bolt: 0.25,
      chain_lightning: 0.5,
      flame_nova: 0.4,
      frost_tick: 0.5,
      homing_orbs: 0.6,
      quake_zone: 0.9,
      solar_beam: 1.0,
      ult_pulse: 1.5
    };
    player.bladeAngle = 0;
    player.regenAccum = 0;

    enemies = [];
    projectiles = [];
    enemyProjectiles = [];
    gems = [];
    particles = [];
    damageNums = [];
    lightningBolts = [];
    novaRings = [];
    groundZones = [];
    beams = [];
    aoeWarnings = [];
    fireflies = [];

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + rand(-0.2, 0.2);
      const dist = rand(230, 320);
      spawnEnemy('slime', Math.cos(ang) * dist, Math.sin(ang) * dist);
    }

    syncSkillChips();
    syncHUD();
  }

  function startGame() {
    audio.unlock();
    resetGame();
    state = 'playing';
    el.screenStart.classList.add('hidden');
    el.screenUpgrades.classList.add('hidden');
    el.screenGacha.classList.add('hidden');
    el.screenBestiary.classList.add('hidden');
    el.screenGameOver.classList.add('hidden');
    el.screenPause.classList.add('hidden');
    el.screenLevelUp.classList.add('hidden');
    el.screenChest.classList.add('hidden');
    el.screenEvo.classList.add('hidden');
    el.hud.classList.remove('hidden');
    showBanner(`🌿 ${getActiveStageInfo().name} 出戰！撐過 15 分鐘怪獸狂潮！`, false);
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    resetInputs();
    el.pauseStats.innerHTML = `
      <span>存活：<b>${formatTime(gameTime)}</b></span>
      <span>等級：<b>Lv.${player.level}</b></span>
      <span>擊殺：<b>${kills}</b></span>
      <span>金幣：<b>${runCoins}</b></span>
    `;
    el.screenPause.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    audio.unlock();
    el.screenPause.classList.add('hidden');
    state = 'playing';
  }

  function goHome() {
    resetInputs();
    state = 'start';
    el.hud.classList.add('hidden');
    el.screenPause.classList.add('hidden');
    el.screenGameOver.classList.add('hidden');
    el.screenLevelUp.classList.add('hidden');
    el.screenChest.classList.add('hidden');
    el.screenEvo.classList.add('hidden');
    openSubMenu('start');
  }

  function triggerGameOver() {
    state = 'gameover';
    resetInputs();
    audio.play('gameover');
    const stageInfo = getActiveStageInfo();
    const { isNewRecord, meta } = MetaStore.saveRun(gameTime, kills, player.level, runCoins);

    el.hud.classList.add('hidden');
    el.screenLevelUp.classList.add('hidden');
    el.screenChest.classList.add('hidden');
    el.screenEvo.classList.add('hidden');
    el.screenPause.classList.add('hidden');
    el.newRecordBadge.classList.toggle('hidden', !isNewRecord);

    el.overTime.textContent = formatTime(gameTime);
    el.overKills.textContent = String(kills);
    el.overLevel.textContent = `Lv.${player.level} (${stageInfo.name})`;
    el.overCoins.textContent = `+${runCoins}`;
    el.overBestTime.textContent = formatTime(meta.bestTime);
    el.overBestKills.textContent = String(meta.bestKills);
    el.overTotalCoins.textContent = String(meta.coins);

    el.screenGameOver.classList.remove('hidden');
  }

  // ==================== Button Bindings ====================
  el.btnStart.addEventListener('click', startGame);
  el.btnStartMute.addEventListener('click', toggleMuteAll);
  el.btnHudMute.addEventListener('click', toggleMuteAll);
  el.btnPauseMute.addEventListener('click', toggleMuteAll);
  el.btnHudPause.addEventListener('click', pauseGame);
  el.btnResume.addEventListener('click', resumeGame);
  el.btnPauseHome.addEventListener('click', goHome);
  el.btnReplay.addEventListener('click', startGame);
  el.btnOverHome.addEventListener('click', goHome);
  el.btnEvoContinue.addEventListener('click', closeEvolutionModal);

  el.btnOpenUpgrades.addEventListener('click', () => openSubMenu('upgrades'));
  el.btnBackFromUpgrades.addEventListener('click', () => openSubMenu('start'));
  el.btnOpenGacha.addEventListener('click', () => openSubMenu('gacha'));
  el.btnBackFromGacha.addEventListener('click', () => openSubMenu('start'));
  el.btnOpenBestiary.addEventListener('click', () => openSubMenu('bestiary'));
  el.btnBackFromBestiary.addEventListener('click', () => openSubMenu('start'));

  el.btnPullOne.addEventListener('click', () => performGachaRoll(1));
  el.btnPullTen.addEventListener('click', () => performGachaRoll(10));

  // ==================== Main Loop ====================
  let lastFrameTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    update(dt);
    render();
    renderSubCanvases();
    requestAnimationFrame(loop);
  }

  // ==================== Debug Hook (?debug=1 ONLY) ====================
  const isDebugMode = (() => {
    try {
      return new URLSearchParams(global.location.search).get('debug') === '1';
    } catch (_) {
      return false;
    }
  })();

  if (isDebugMode) {
    global.__MS_DEBUG__ = {
      getState: () => ({
        version: DATA.VERSION,
        state,
        activeMenu,
        time: gameTime,
        kills,
        bossesKilled,
        runCoins,
        heroId: player.heroId,
        evoStage: player.evoStage,
        level: player.level,
        hp: player.hp,
        maxHp: player.maxHp,
        skills: Object.assign({}, player.skills),
        ultimates: Object.assign({}, player.ultimates),
        enemies: enemies.filter((e) => e.hp > 0).length,
        hasBoss: enemies.some((e) => e.isBoss && e.hp > 0),
        meta: MetaStore.data
      }),
      gainXP: (n) => {
        const amt = Number(n);
        if (Number.isFinite(amt) && amt > 0) {
          gainXp(amt);
          syncHUD();
        }
      },
      setLevel: (lv) => {
        const target = Math.max(1, Math.floor(Number(lv) || 1));
        player.level = target;
        player.xp = 0;
        player.xpNeeded = Math.round(16 + player.level * 11 + Math.pow(player.level, 1.35) * 2.5);
        checkLevelEvolution();
        if (state === 'playing' && pendingModals.length > 0) processPendingModals();
        syncHUD();
      },
      triggerEvolution: (stage) => {
        const target = stage ? Math.floor(Number(stage)) : player.evoStage + 1;
        return triggerEvolutionInternal(target, false);
      },
      grantSkill: (id, lv = 1) => {
        if (!DATA.SKILL_MAP[id]) return false;
        player.skills[id] = clamp(Math.floor(lv), 1, 5);
        syncSkillChips();
        syncHUD();
        return true;
      },
      grantPassive: (id, lv = 1) => {
        if (!DATA.SKILL_MAP[id]) return false;
        player.skills[id] = clamp(Math.floor(lv), 1, 5);
        syncSkillChips();
        syncHUD();
        return true;
      },
      forceUltimateOffer: () => {
        forceUltimateNext = true;
        if (state === 'playing') {
          openLevelUpModal();
        } else {
          pendingModals.push({ type: 'levelup' });
        }
        return true;
      },
      spawnBoss: (key) => spawnBossEncounter(key),
      spawnChest: () => {
        spawnGem(player.x + 28, player.y, 0, 'chest');
        return true;
      },
      addCoins: (n) => {
        const amt = Math.floor(Number(n) || 0);
        if (state === 'playing') runCoins += amt;
        MetaStore.data.coins = Math.max(0, MetaStore.data.coins + amt);
        MetaStore.save();
        syncCoinBadges();
        if (activeMenu === 'upgrades') renderUpgradesScreen();
        if (activeMenu === 'gacha') renderGachaScreen();
        syncHUD();
        return MetaStore.data.coins;
      },
      setTime: (sec) => {
        gameTime = Math.max(0, Number(sec) || 0);
        syncHUD();
      },
      killPlayer: () => {
        if (state === 'playing') {
          player.invulnTimer = 0;
          hurtPlayer(Math.max(99999, player.maxHp * 10));
        } else {
          player.hp = 0;
          triggerGameOver();
        }
        syncHUD();
      }
    };
  }

  // ==================== Init ====================
  SPRITES.initGroundSprites();
  MetaStore.load();
  syncMuteLabels();
  openSubMenu('start');
  resetGame();
  requestAnimationFrame(loop);
})(window);
