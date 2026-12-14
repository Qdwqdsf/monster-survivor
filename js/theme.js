/* Monster Survivor v2.0 — UI Theme & Element Palette */
(function (global) {
  'use strict';

  const ELEMENTS = {
    fire: {
      id: 'fire',
      name: '火',
      color: '#ff6b3d',
      light: '#ffc49b',
      dark: '#9e2614',
      bg: 'rgba(255, 107, 61, 0.18)',
      border: 'rgba(255, 134, 92, 0.58)',
      glow: 'rgba(255, 107, 61, 0.45)',
      symbol: '🔥'
    },
    water: {
      id: 'water',
      name: '水',
      color: '#4dc4ff',
      light: '#b8ecff',
      dark: '#145b8f',
      bg: 'rgba(77, 196, 255, 0.18)',
      border: 'rgba(104, 208, 255, 0.58)',
      glow: 'rgba(77, 196, 255, 0.45)',
      symbol: '💧'
    },
    grass: {
      id: 'grass',
      name: '草',
      color: '#3ee296',
      light: '#b9ffe0',
      dark: '#147a4c',
      bg: 'rgba(62, 226, 150, 0.18)',
      border: 'rgba(84, 232, 165, 0.58)',
      glow: 'rgba(62, 226, 150, 0.42)',
      symbol: '🌿'
    },
    electric: {
      id: 'electric',
      name: '電',
      color: '#ffd644',
      light: '#fff4ad',
      dark: '#9e7508',
      bg: 'rgba(255, 214, 68, 0.18)',
      border: 'rgba(255, 222, 102, 0.6)',
      glow: 'rgba(255, 214, 68, 0.45)',
      symbol: '⚡'
    },
    psychic: {
      id: 'psychic',
      name: '超能',
      color: '#c77dff',
      light: '#eed1ff',
      dark: '#67229e',
      bg: 'rgba(199, 125, 255, 0.18)',
      border: 'rgba(210, 150, 255, 0.58)',
      glow: 'rgba(199, 125, 255, 0.45)',
      symbol: '✦'
    },
    rock: {
      id: 'rock',
      name: '岩石',
      color: '#d4a359',
      light: '#f5dfb8',
      dark: '#6e4e20',
      bg: 'rgba(212, 163, 89, 0.2)',
      border: 'rgba(222, 179, 112, 0.58)',
      glow: 'rgba(212, 163, 89, 0.42)',
      symbol: '◆'
    }
  };

  const CARD_THEMES = {
    active: {
      label: '主動技能',
      border: 'rgba(87, 216, 255, 0.46)',
      badgeBg: 'rgba(87, 216, 255, 0.18)',
      badgeColor: '#9eeeff'
    },
    passive: {
      label: '被動強化',
      border: 'rgba(62, 226, 150, 0.46)',
      badgeBg: 'rgba(62, 226, 150, 0.18)',
      badgeColor: '#8df7c4'
    },
    ultimate: {
      label: '★ 覺醒奧義 ★',
      border: 'rgba(255, 213, 79, 0.85)',
      badgeBg: 'rgba(255, 194, 51, 0.28)',
      badgeColor: '#ffe999'
    },
    chest: {
      label: '首領秘寶',
      border: 'rgba(255, 174, 72, 0.65)',
      badgeBg: 'rgba(255, 174, 72, 0.22)',
      badgeColor: '#ffd499'
    },
    evo: {
      label: '形態進化',
      border: 'rgba(255, 224, 110, 0.85)',
      badgeBg: 'rgba(255, 214, 68, 0.25)',
      badgeColor: '#fff0ad'
    }
  };

  const BASE = {
    bgDeep: '#0b1410',
    panelBg: 'rgba(14, 22, 20, 0.90)',
    panelBorder: 'rgba(236, 198, 112, 0.30)',
    gold: '#f4c762',
    goldSoft: '#ffe29a',
    emerald: '#3ee296',
    cyan: '#57d8ff',
    crimson: '#ff5666',
    violet: '#b67cff',
    textMain: '#f3f7f4',
    textDim: '#9db0a6'
  };

  function getElementStyle(elemId) {
    return ELEMENTS[elemId] || ELEMENTS.grass;
  }

  global.MS_THEME = {
    BASE,
    ELEMENTS,
    CARD_THEMES,
    getElementStyle
  };
})(window);
