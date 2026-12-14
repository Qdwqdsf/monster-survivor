/* Monster Survivor v2.0 — Core Data Tables (100% Original Monsters & Systems) */
(function (global) {
  'use strict';

  const VERSION = 'v2.0';
  const EVO_LEVELS = [1, 8, 20];

  // 1. Element Type Effectiveness Chart
  // 剋制: 1.5x | 被剋: 0.75x | 中立: 1.0x
  const TYPE_CHART = {
    fire: {
      strong: ['grass'],
      weak: ['water', 'rock']
    },
    grass: {
      strong: ['water', 'rock'],
      weak: ['fire', 'psychic']
    },
    water: {
      strong: ['fire', 'rock'],
      weak: ['grass', 'electric']
    },
    electric: {
      strong: ['water', 'psychic'],
      weak: ['rock']
    },
    rock: {
      strong: ['fire', 'electric'],
      weak: ['water', 'grass', 'psychic']
    },
    psychic: {
      strong: ['rock', 'grass'],
      weak: ['electric']
    }
  };

  function getTypeMultiplier(atkElem, defElem) {
    if (!atkElem || !defElem) return 1.0;
    const entry = TYPE_CHART[atkElem];
    if (!entry) return 1.0;
    if (entry.strong.indexOf(defElem) !== -1) return 1.5;
    if (entry.weak.indexOf(defElem) !== -1) return 0.75;
    return 1.0;
  }

  // 2. 6 Original Playable Heroes (3 Evolution Stages each, triggered at Lv.8 & Lv.20)
  const HEROES = [
    {
      id: 'ember_horn',
      element: 'fire',
      unlockedByDefault: true,
      unlockDesc: '初始免費解鎖',
      signatureSkill: 'flame_nova',
      baseHp: 115,
      baseSpeed: 192,
      baseAtk: 1.06,
      baseArmor: 0,
      stages: [
        { stage: 1, name: '火星幼角', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '頭頂閃爍火苗的勇敢小角獸。' },
        { stage: 2, name: '熾焰戰角', scale: 1.18, sigBonus: 1.25, radiusBonus: 18, desc: '雙角燃起烈焰鎧甲，熾焰新星威力與範圍提升。' },
        { stage: 3, name: '焚天炎龍王', scale: 1.38, sigBonus: 1.55, radiusBonus: 36, desc: '展開火翼與烈日冠冕，化身為焚盡妖潮的炎龍君王。' }
      ]
    },
    {
      id: 'leaf_slime',
      element: 'grass',
      unlockedByDefault: true,
      unlockDesc: '初始免費解鎖',
      signatureSkill: 'orbit_blades',
      baseHp: 120,
      baseSpeed: 196,
      baseAtk: 1.0,
      baseArmor: 1,
      stages: [
        { stage: 1, name: '嫩芽史萊姆', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '戴著小盔甲與嫩芽的草木騎士史萊姆。' },
        { stage: 2, name: '荊棘芽騎士', scale: 1.18, sigBonus: 1.25, radiusBonus: 14, desc: '披上翠綠荊棘戰甲，飛刃疾速撕裂敵群。' },
        { stage: 3, name: '森羅聖樹王', scale: 1.38, sigBonus: 1.55, radiusBonus: 28, desc: '浮現聖樹光環與雙葉神翼，萬刃共鳴守護領域。' }
      ]
    },
    {
      id: 'tide_penguin',
      element: 'water',
      unlockedByDefault: false,
      unlockDesc: '怪獸扭蛋抽蛋解鎖（或保底獲得）',
      signatureSkill: 'frost_aura',
      baseHp: 125,
      baseSpeed: 190,
      baseAtk: 1.02,
      baseArmor: 1,
      stages: [
        { stage: 1, name: '泡泡小企', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '圍著水泡圍巾、操控寒流的活潑企鵝。' },
        { stage: 2, name: '激流企戰士', scale: 1.18, sigBonus: 1.28, radiusBonus: 20, desc: '背生冰鰭與浪潮披風，寒霜領域冰封範圍擴大。' },
        { stage: 3, name: '滄溟海皇', scale: 1.38, sigBonus: 1.6, radiusBonus: 38, desc: '頭戴寒冰三叉冠與海流光環，支配全場霜潮。' }
      ]
    },
    {
      id: 'volt_fox',
      element: 'electric',
      unlockedByDefault: false,
      unlockDesc: '怪獸扭蛋抽蛋解鎖（或保底獲得）',
      signatureSkill: 'chain_lightning',
      baseHp: 102,
      baseSpeed: 215,
      baseAtk: 1.08,
      baseArmor: 0,
      stages: [
        { stage: 1, name: '電花小狐', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '身手敏捷、耳尖跳動電火花的靈敏小狐。' },
        { stage: 2, name: '疾雷靈狐', scale: 1.18, sigBonus: 1.25, radiusBonus: 25, desc: '長出雙雷尾與電紋頸飾，連鎖雷擊跳躍更遠。' },
        { stage: 3, name: '九霄雷神狐', scale: 1.38, sigBonus: 1.58, radiusBonus: 45, desc: '三條雷尾與背輪電鼓齊鳴，瞬間傾瀉天雷網。' }
      ]
    },
    {
      id: 'astral_cat',
      element: 'psychic',
      unlockedByDefault: false,
      unlockDesc: '怪獸扭蛋抽蛋解鎖（或保底獲得）',
      signatureSkill: 'homing_orbs',
      baseHp: 105,
      baseSpeed: 202,
      baseAtk: 1.12,
      baseArmor: 0,
      stages: [
        { stage: 1, name: '星塵幼貓', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '額頭鑲著星塵寶石的神秘超能幼貓。' },
        { stage: 2, name: '幻星術貓', scale: 1.18, sigBonus: 1.28, radiusBonus: 18, desc: '身後浮現星辰術環，雙尾釋放高敏追蹤星彈。' },
        { stage: 3, name: '宙宇星神貓', scale: 1.38, sigBonus: 1.6, radiusBonus: 32, desc: '雙翼與星系光環展開，念力星彈穿梭索敵。' }
      ]
    },
    {
      id: 'crag_armadillo',
      element: 'rock',
      unlockedByDefault: false,
      unlockDesc: '怪獸扭蛋抽蛋解鎖（或保底獲得）',
      signatureSkill: 'quake_zone',
      baseHp: 145,
      baseSpeed: 178,
      baseAtk: 1.04,
      baseArmor: 3,
      stages: [
        { stage: 1, name: '礫石小甲', scale: 1.0, sigBonus: 1.0, radiusBonus: 0, desc: '背負厚實岩甲的重裝小獸，抗壓能力出眾。' },
        { stage: 2, name: '玄岩重甲獸', scale: 1.18, sigBonus: 1.26, radiusBonus: 20, desc: '背脊伸出尖銳晶岩刺，震地岩陣威力暴增。' },
        { stage: 3, name: '泰坦山嶽王', scale: 1.38, sigBonus: 1.58, radiusBonus: 40, desc: '肩負黃金脈岩與山嶽光環，踏步即引發大地震。' }
      ]
    }
  ];

  const HERO_MAP = Object.fromEntries(HEROES.map((h) => [h.id, h]));

  // 3. 8 Active Skills (each Lv.1 -> Lv.5)
  const ACTIVE_SKILLS = [
    {
      id: 'arcane_bolt',
      name: '秘法光彈',
      kind: 'active',
      element: 'hero', // inherits active hero's element
      maxLevel: 5,
      color: '#57d8ff',
      levels: [
        { dmg: 18, count: 1, pierce: 0, cd: 0.68, speed: 440, desc: '發射 1 枚隨出戰怪獸屬性的光彈攻擊最近敵人。' },
        { dmg: 23, count: 2, pierce: 0, cd: 0.64, speed: 460, desc: '光彈增至 2 枚齊發，基礎傷害提升至 23。' },
        { dmg: 28, count: 2, pierce: 1, cd: 0.60, speed: 485, desc: '光彈可穿透 1 名敵人，傷害提升至 28。' },
        { dmg: 34, count: 3, pierce: 1, cd: 0.56, speed: 510, desc: '同時發射 3 枚穿透光彈，傷害提升至 34。' },
        { dmg: 42, count: 4, pierce: 2, cd: 0.50, speed: 540, desc: '滿級：4 枚高穿透光彈連射，傷害達 42。' }
      ]
    },
    {
      id: 'chain_lightning',
      name: '連鎖雷擊',
      kind: 'active',
      element: 'electric',
      maxLevel: 5,
      color: '#ffd644',
      levels: [
        { dmg: 26, chains: 3, cd: 2.5, range: 210, desc: '召喚電屬性閃電彈跳 3 名敵人，剋制水／超能。' },
        { dmg: 35, chains: 4, cd: 2.25, range: 225, desc: '閃電彈跳增至 4 次，傷害提升至 35。' },
        { dmg: 45, chains: 5, cd: 2.0, range: 240, desc: '彈跳增至 5 次，施放冷卻縮短至 2.0 秒。' },
        { dmg: 56, chains: 6, cd: 1.75, range: 255, desc: '彈跳增至 6 次，傷害提升至 56。' },
        { dmg: 70, chains: 8, cd: 1.48, range: 275, desc: '滿級：8 連鎖高壓電網！可配合迅捷詠唱覺醒。' }
      ]
    },
    {
      id: 'orbit_blades',
      name: '旋風飛刃',
      kind: 'active',
      element: 'grass',
      maxLevel: 5,
      color: '#3ee296',
      levels: [
        { dmg: 15, count: 2, radius: 76, rotSpeed: 3.0, desc: '召喚 2 把草屬性飛刃環繞護體，剋制水／岩石。' },
        { dmg: 20, count: 3, radius: 84, rotSpeed: 3.4, desc: '飛刃增至 3 把，傷害與旋轉半徑提升。' },
        { dmg: 26, count: 4, radius: 92, rotSpeed: 3.8, desc: '飛刃增至 4 把，切割速度大幅加快。' },
        { dmg: 33, count: 5, radius: 100, rotSpeed: 4.2, desc: '飛刃增至 5 把，形成堅固草刃風輪。' },
        { dmg: 42, count: 6, radius: 108, rotSpeed: 4.7, desc: '滿級：6 把疾風巨刃！可配合疾風之靴覺醒。' }
      ]
    },
    {
      id: 'flame_nova',
      name: '熾焰新星',
      kind: 'active',
      element: 'fire',
      maxLevel: 5,
      color: '#ff6b3d',
      levels: [
        { dmg: 32, radius: 132, cd: 4.0, desc: '定期爆發火屬性衝擊波擊退敵人，剋制草系。' },
        { dmg: 44, radius: 156, cd: 3.65, desc: '爆炸半徑擴至 156，傷害提升至 44。' },
        { dmg: 58, radius: 180, cd: 3.3, desc: '爆炸半徑擴至 180，冷卻縮短至 3.3 秒。' },
        { dmg: 74, radius: 206, cd: 2.95, desc: '炎浪傷害提升至 74，強勢清場。' },
        { dmg: 94, radius: 235, cd: 2.6, desc: '滿級：大範圍猛烈爆炎！可配合狂戰印記覺醒。' }
      ]
    },
    {
      id: 'frost_aura',
      name: '寒霜領域',
      kind: 'active',
      element: 'water',
      maxLevel: 5,
      color: '#4dc4ff',
      levels: [
        { dmg: 8, radius: 115, slow: 0.24, tickCd: 0.55, desc: '展開水屬性寒氣圈，緩速敵人 24% 並持續傷敵。' },
        { dmg: 12, radius: 134, slow: 0.30, tickCd: 0.52, desc: '領域擴大，緩速升至 30%，每跳傷害提升至 12。' },
        { dmg: 17, radius: 154, slow: 0.36, tickCd: 0.48, desc: '領域擴至 154，緩速升至 36%。' },
        { dmg: 23, radius: 176, slow: 0.43, tickCd: 0.44, desc: '寒流刺骨，緩速升至 43%，傷害提升至 23。' },
        { dmg: 31, radius: 200, slow: 0.50, tickCd: 0.40, desc: '滿級：半場緩速 50%！可配合磐石護甲覺醒。' }
      ]
    },
    {
      id: 'homing_orbs',
      name: '星靈追蹤彈',
      kind: 'active',
      element: 'psychic',
      maxLevel: 5,
      color: '#c77dff',
      levels: [
        { dmg: 22, count: 1, cd: 1.55, speed: 340, desc: '釋放超能屬性追蹤彈自動轉向索敵，剋制岩石／草。' },
        { dmg: 28, count: 2, cd: 1.42, speed: 365, desc: '追蹤星彈增至 2 枚，飛行速度加快。' },
        { dmg: 35, count: 3, cd: 1.30, speed: 390, desc: '追蹤星彈增至 3 枚，自動鎖定不同目標。' },
        { dmg: 44, count: 4, cd: 1.18, speed: 415, desc: '追蹤星彈增至 4 枚，傷害提升至 44。' },
        { dmg: 55, count: 5, cd: 1.05, speed: 445, desc: '滿級：5 枚極速念力星彈！可配合致命直覺覺醒。' }
      ]
    },
    {
      id: 'quake_zone',
      name: '裂地岩陣',
      kind: 'active',
      element: 'rock',
      maxLevel: 5,
      color: '#d4a359',
      levels: [
        { dmg: 12, radius: 74, duration: 3.2, cd: 3.6, count: 1, desc: '在敵群腳下製造持續岩屬性裂地陣，剋制火／電。' },
        { dmg: 16, radius: 86, duration: 3.6, cd: 3.3, count: 1, desc: '岩陣半徑與持續時間增加，每秒多段重擊。' },
        { dmg: 21, radius: 96, duration: 4.0, cd: 3.0, count: 2, desc: '同時在附近生成 2 座裂地岩陣。' },
        { dmg: 27, radius: 108, duration: 4.4, cd: 2.7, count: 2, desc: '岩陣傷害提升至 27，附帶微弱震退效果。' },
        { dmg: 35, radius: 122, duration: 4.8, cd: 2.4, count: 3, desc: '滿級：3 座巨型岩陣連環轟擊！可配合生命之源覺醒。' }
      ]
    },
    {
      id: 'solar_beam',
      name: '破曉光束',
      kind: 'active',
      element: 'fire',
      maxLevel: 5,
      color: '#ffaa52',
      levels: [
        { dmg: 38, width: 22, length: 420, cd: 2.9, desc: '朝面向或最近敵群轟出火屬性高能穿透光束。' },
        { dmg: 52, width: 28, length: 470, cd: 2.65, desc: '光束加寬至 28px、射程延至 470px。' },
        { dmg: 68, width: 34, length: 520, cd: 2.4, desc: '光束傷害升至 68，橫掃整條敵陣。' },
        { dmg: 88, width: 42, length: 580, cd: 2.15, desc: '光束寬度升至 42px，傷害高達 88。' },
        { dmg: 115, width: 52, length: 650, cd: 1.85, desc: '滿級：毀滅級炎陽巨砲，瞬間貫穿整條直線！' }
      ]
    }
  ];

  // 4. 8 Passive Skills (each Lv.1 -> Lv.5)
  const PASSIVE_SKILLS = [
    {
      id: 'atk_power',
      name: '狂戰印記',
      kind: 'passive',
      maxLevel: 5,
      color: '#ff7070',
      desc: (lvl) => `所有攻擊與技能傷害 +${lvl * 14}%（奧義合成需求：搭配熾焰新星）。`
    },
    {
      id: 'cooldown',
      name: '迅捷詠唱',
      kind: 'passive',
      maxLevel: 5,
      color: '#63e2ff',
      desc: (lvl) => `技能冷卻縮減 ${Math.round((1 - Math.pow(0.91, lvl)) * 100)}%（奧義合成需求：搭配連鎖雷擊）。`
    },
    {
      id: 'move_speed',
      name: '疾風之靴',
      kind: 'passive',
      maxLevel: 5,
      color: '#7cffb8',
      desc: (lvl) => `移動速度 +${lvl * 9}%（奧義合成需求：搭配旋風飛刃）。`
    },
    {
      id: 'max_hp',
      name: '生命之源',
      kind: 'passive',
      maxLevel: 5,
      color: '#ff96b4',
      desc: (lvl) => `最大生命 +${lvl * 25} 並即時恢復 25 HP（奧義合成需求：搭配裂地岩陣）。`
    },
    {
      id: 'magnet',
      name: '聚能磁場',
      kind: 'passive',
      maxLevel: 5,
      color: '#b68aff',
      desc: (lvl) => `寶石與金幣拾取範圍 +${lvl * 28}%。`
    },
    {
      id: 'xp_boost',
      name: '賢者古卷',
      kind: 'passive',
      maxLevel: 5,
      color: '#ffe078',
      desc: (lvl) => `經驗值獲得倍率 +${lvl * 15}%，加速衝向進化。`
    },
    {
      id: 'crit_rate',
      name: '致命直覺',
      kind: 'passive',
      maxLevel: 5,
      color: '#ffd159',
      desc: (lvl) => `暴擊率 +${lvl * 8}%、暴擊傷害 +${lvl * 15}%（奧義合成需求：搭配星靈追蹤彈）。`
    },
    {
      id: 'armor',
      name: '磐石護甲',
      kind: 'passive',
      maxLevel: 5,
      color: '#9db8c9',
      desc: (lvl) => `受傷減免 +${Math.min(45, lvl * 7)}%，每秒回復 ${(lvl * 0.5).toFixed(1)} HP（奧義合成需求：搭配寒霜領域）。`
    }
  ];

  // 5. 6 Awakened Ultimates (Active Lv.5 + Required Passive >= Lv.3)
  const ULTIMATES = [
    {
      id: 'ult_inferno_cataclysm',
      name: '焚天滅世炎',
      kind: 'ultimate',
      element: 'fire',
      color: '#ff8a3d',
      reqActive: 'flame_nova',
      reqPassive: 'atk_power',
      reqPassiveLv: 3,
      desc: '【奧義進化】熾焰新星覺醒！雙重超大範圍爆炎衝擊波並留下灼熱火環，毀滅周遭敵潮。'
    },
    {
      id: 'ult_thunder_tempest',
      name: '九霄天雷劫',
      kind: 'ultimate',
      element: 'electric',
      color: '#ffe35c',
      reqActive: 'chain_lightning',
      reqPassive: 'cooldown',
      reqPassiveLv: 3,
      desc: '【奧義進化】連鎖雷擊覺醒！12 連鎖高壓電網外加全螢幕落雷風暴，極速清場。'
    },
    {
      id: 'ult_emerald_storm',
      name: '萬刃森羅陣',
      kind: 'ultimate',
      element: 'grass',
      color: '#4fffac',
      reqActive: 'orbit_blades',
      reqPassive: 'move_speed',
      reqPassiveLv: 3,
      desc: '【奧義進化】旋風飛刃覺醒！雙層 10 把翠風神刃高速迴轉並持續向外飛射穿透風刃。'
    },
    {
      id: 'ult_absolute_zero',
      name: '永凍絕對零度',
      kind: 'ultimate',
      element: 'water',
      color: '#73e4ff',
      reqActive: 'frost_aura',
      reqPassive: 'armor',
      reqPassiveLv: 3,
      desc: '【奧義進化】寒霜領域覺醒！超大極寒場域緩速 65%，定期釋放全場碎冰震爆。'
    },
    {
      id: 'ult_astral_singularity',
      name: '星穹黑洞彈幕',
      kind: 'ultimate',
      element: 'psychic',
      color: '#d896ff',
      reqActive: 'homing_orbs',
      reqPassive: 'crit_rate',
      reqPassiveLv: 3,
      desc: '【奧義進化】星靈追蹤彈覺醒！齊發 8 枚穿透星魂彈，命中引發引力星爆並附帶高暴擊。'
    },
    {
      id: 'ult_tectonic_wrath',
      name: '泰坦裂界震',
      kind: 'ultimate',
      element: 'rock',
      color: '#f0b860',
      reqActive: 'quake_zone',
      reqPassive: 'max_hp',
      reqPassiveLv: 3,
      desc: '【奧義進化】裂地岩陣覺醒！生成 4 座巨型熔岩裂陣並週期性觸發全屏震波重擊。'
    }
  ];

  const FALLBACK_REWARDS = [
    {
      id: 'fallback_overload',
      name: '奧術超載',
      kind: 'fallback',
      color: '#ff90e8',
      desc: '常駐全面增幅：全傷害 +15%、全技能冷卻 -6%。'
    },
    {
      id: 'fallback_vitality',
      name: '生命湧泉',
      kind: 'fallback',
      color: '#6effad',
      desc: '立即回復 50% 生命，最大生命 +25 並掉落額外金幣 +30。'
    }
  ];

  const SKILL_MAP = Object.fromEntries(
    [...ACTIVE_SKILLS, ...PASSIVE_SKILLS, ...ULTIMATES, ...FALLBACK_REWARDS].map((s) => [s.id, s])
  );

  // 6. Enemy Templates (7 Regular Monsters covering all 6 elements + 4 Timed Elemental Bosses)
  const ENEMY_TYPES = {
    slime: {
      key: 'slime',
      name: '草靈啫喱',
      element: 'grass',
      hp: 26,
      speed: 60,
      damage: 8,
      radius: 17,
      xp: 3,
      coins: 1,
      kbResist: 0.1
    },
    bat: {
      key: 'bat',
      name: '雷翼疾蝠',
      element: 'electric',
      hp: 22,
      speed: 112,
      damage: 9,
      radius: 15,
      xp: 4,
      coins: 1,
      kbResist: 0.05
    },
    ember_imp: {
      key: 'ember_imp',
      name: '焦炭小鬼',
      element: 'fire',
      hp: 40,
      speed: 82,
      damage: 12,
      radius: 18,
      xp: 6,
      coins: 2,
      kbResist: 0.2
    },
    tide_crab: {
      key: 'tide_crab',
      name: '浪甲蟹怪',
      element: 'water',
      hp: 58,
      speed: 68,
      damage: 14,
      radius: 20,
      xp: 8,
      coins: 2,
      kbResist: 0.35
    },
    rock_turtle: {
      key: 'rock_turtle',
      name: '玄岩龜獸',
      element: 'rock',
      hp: 108,
      speed: 48,
      damage: 18,
      radius: 24,
      xp: 12,
      coins: 3,
      kbResist: 0.7
    },
    psy_wisp: {
      key: 'psy_wisp',
      name: '幻影幽瞳',
      element: 'psychic',
      hp: 62,
      speed: 86,
      damage: 16,
      radius: 18,
      xp: 11,
      coins: 3,
      kbResist: 0.25
    },
    shadow_wolf: {
      key: 'shadow_wolf',
      name: '暗雷影狼',
      element: 'electric',
      hp: 84,
      speed: 102,
      damage: 19,
      radius: 21,
      xp: 14,
      coins: 4,
      kbResist: 0.3
    }
  };

  const BOSS_TYPES = {
    boss_magma: {
      key: 'boss_magma',
      name: '熔岩巨獸・炎獄',
      element: 'fire',
      hp: 2200,
      speed: 74,
      damage: 28,
      radius: 44,
      xp: 160,
      coins: 65,
      kbResist: 0.94,
      abilityType: 'charge_summon'
    },
    boss_glacier: {
      key: 'boss_glacier',
      name: '深淵冰蛟・海煞',
      element: 'water',
      hp: 4200,
      speed: 80,
      damage: 34,
      radius: 46,
      xp: 260,
      coins: 95,
      kbResist: 0.95,
      abilityType: 'frost_burst'
    },
    boss_thunder: {
      key: 'boss_thunder',
      name: '雷霆巨鷹・天罰',
      element: 'electric',
      hp: 6800,
      speed: 96,
      damage: 40,
      radius: 45,
      xp: 380,
      coins: 130,
      kbResist: 0.95,
      abilityType: 'thunder_dash'
    },
    boss_titan: {
      key: 'boss_titan',
      name: '星岩泰坦・山崩',
      element: 'rock',
      hp: 10500,
      speed: 68,
      damage: 48,
      radius: 50,
      xp: 550,
      coins: 180,
      kbResist: 0.97,
      abilityType: 'quake_slam'
    }
  };

  // 7. 10-15 Minute Wave Schedule + Boss Timeline + Encirclement Events
  const WAVE_PHASES = [
    {
      minSec: 0,
      maxSec: 120,
      label: '第一階段：草原哨戰（0:00-2:00）',
      spawnIntervalStart: 0.98,
      spawnIntervalEnd: 0.62,
      batchChance: 0.25,
      eliteChance: 0,
      weights: [
        ['slime', 55],
        ['bat', 30],
        ['ember_imp', 15]
      ]
    },
    {
      minSec: 120,
      maxSec: 300,
      label: '第二階段：異種覺醒（2:00-5:00）',
      spawnIntervalStart: 0.62,
      spawnIntervalEnd: 0.42,
      batchChance: 0.5,
      eliteChance: 0.045,
      weights: [
        ['slime', 20],
        ['bat', 22],
        ['ember_imp', 20],
        ['tide_crab', 18],
        ['rock_turtle', 12],
        ['psy_wisp', 8]
      ]
    },
    {
      minSec: 300,
      maxSec: 540,
      label: '第三階段：包圍壓境（5:00-9:00）',
      spawnIntervalStart: 0.44,
      spawnIntervalEnd: 0.29,
      batchChance: 0.72,
      eliteChance: 0.08,
      weights: [
        ['ember_imp', 18],
        ['tide_crab', 20],
        ['rock_turtle', 18],
        ['psy_wisp', 22],
        ['shadow_wolf', 22]
      ]
    },
    {
      minSec: 540,
      maxSec: 900,
      label: '第四階段：高壓狂潮（9:00-15:00）',
      spawnIntervalStart: 0.30,
      spawnIntervalEnd: 0.20,
      batchChance: 0.9,
      eliteChance: 0.12,
      weights: [
        ['tide_crab', 16],
        ['rock_turtle', 20],
        ['psy_wisp', 24],
        ['shadow_wolf', 26],
        ['ember_imp', 14]
      ]
    }
  ];

  // Timed Bosses at 3:00, 6:00, 9:00, 12:00 (then endless every 3 min after 15:00)
  const BOSS_SCHEDULE = [
    { time: 180, bossKey: 'boss_magma' },
    { time: 360, bossKey: 'boss_glacier' },
    { time: 540, bossKey: 'boss_thunder' },
    { time: 720, bossKey: 'boss_titan' }
  ];

  // Encirclement Swarm Events (5-9 min and high-pressure waves)
  const ENCIRCLEMENT_EVENTS = [
    { time: 330, count: 22, typeKey: 'shadow_wolf', label: '⚠ 狼群包圍圈逼近！' },
    { time: 450, count: 26, typeKey: 'psy_wisp', label: '⚠ 幻影幽瞳合圍事件！' },
    { time: 630, count: 30, typeKey: 'rock_turtle', label: '⚠ 重裝岩獸包圍陣！' },
    { time: 810, count: 34, typeKey: 'shadow_wolf', label: '⚠ 終極獸潮全向合圍！' }
  ];

  // 8. Meta Permanent Upgrades (6 items, max Lv.10 each) & Gacha Config
  const META_UPGRADES = [
    {
      id: 'hp',
      name: '生命鍛體',
      maxLevel: 10,
      baseCost: 50,
      costStep: 45,
      perLevel: 15,
      desc: (lv) => `開局最大生命 +${lv * 15}（每級 +15 HP）`
    },
    {
      id: 'atk',
      name: '狂怒徽章',
      maxLevel: 10,
      baseCost: 60,
      costStep: 55,
      perLevel: 0.06,
      desc: (lv) => `全攻擊與技能傷害 +${lv * 6}%（每級 +6%）`
    },
    {
      id: 'speed',
      name: '風行印記',
      maxLevel: 10,
      baseCost: 45,
      costStep: 40,
      perLevel: 0.04,
      desc: (lv) => `基礎移動速度 +${lv * 4}%（每級 +4%）`
    },
    {
      id: 'magnet',
      name: '磁能核心',
      maxLevel: 10,
      baseCost: 40,
      costStep: 35,
      perLevel: 0.12,
      desc: (lv) => `寶石與道具吸取範圍 +${lv * 12}%（每級 +12%）`
    },
    {
      id: 'xp',
      name: '博學典籍',
      maxLevel: 10,
      baseCost: 55,
      costStep: 50,
      perLevel: 0.08,
      desc: (lv) => `局內經驗獲得 +${lv * 8}%（每級 +8%）`
    },
    {
      id: 'gold',
      name: '財富護符',
      maxLevel: 10,
      baseCost: 55,
      costStep: 50,
      perLevel: 0.12,
      desc: (lv) => `金幣掉落與結算獎勵 +${lv * 12}%（每級 +12%）`
    }
  ];

  function getUpgradeCost(id, currentLv) {
    const u = META_UPGRADES.find((item) => item.id === id);
    if (!u || currentLv >= u.maxLevel) return Infinity;
    return u.baseCost + currentLv * u.costStep + currentLv * currentLv * 12;
  }

  const GACHA_CONFIG = {
    singleCost: 120,
    tenCost: 1080,
    pityLimit: 10, // 10 pulls guarantee an unowned monster if any remain
    duplicateRefund: 50,
    newHeroChance: 0.25
  };

  global.MS_DATA = {
    VERSION,
    EVO_LEVELS,
    TYPE_CHART,
    getTypeMultiplier,
    HEROES,
    HERO_MAP,
    ACTIVE_SKILLS,
    PASSIVE_SKILLS,
    ULTIMATES,
    FALLBACK_REWARDS,
    SKILL_MAP,
    ENEMY_TYPES,
    BOSS_TYPES,
    WAVE_PHASES,
    BOSS_SCHEDULE,
    ENCIRCLEMENT_EVENTS,
    META_UPGRADES,
    getUpgradeCost,
    GACHA_CONFIG
  };
})(window);
