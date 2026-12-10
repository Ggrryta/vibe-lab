// ============================================================================
// Stardew-Grade Cohesive Pixel Art Palette & 4-Season Color Ramps
// Warm dark-brown outlines (#3a2012), sunlit highlights, rich hue-shifted ramps
// ============================================================================

export const OUTLINE = {
  warm: '#3a2012',       // Primary warm dark-brown outline (never harsh #000)
  deep: '#28150b',       // Deep crevice shadow
  soft: '#56341e',       // Soft interior linework
  foliage: '#253f1b',    // Organic leaf outline
  water: '#1d4c66',      // Water edge & reflection line
  stone: '#3f3836',      // Warm charcoal stone outline
  metal: '#2f2c33',      // Forged tool outline
  skin: '#6e3d28',       // Gentle warm portrait skin line
};

export const SEASON_PALETTES = {
  spring: {
    id: 'spring',
    grass: ['#7ec850', '#6db843', '#5da538', '#4f9130', '#96d962'],
    grassShadow: '#47822c',
    grassFlowers: ['#fff5cc', '#ffb6c8', '#ffe066', '#ffffff', '#c5e8ff'],
    dirt: ['#d9a66b', '#c48d52', '#ab743d', '#8e5c2d', '#e8be85'],
    soilDry: ['#b87642', '#9e6032', '#824b24', '#c98852', '#6b3b1b'],
    soilWet: ['#6b3e24', '#57301a', '#452412', '#7d4b2d', '#361a0c'],
    cobble: ['#c9bfa8', '#b0a58e', '#948872', '#ded6c3', '#7a6f5d'],
    water: ['#4ba8c9', '#3b92b5', '#2d7a9c', '#69c4de', '#9ee2f2'],
    waterFoam: '#dff7fc',
    waterDeep: '#246685',
    oak: ['#4f9e38', '#3c852b', '#2c6b21', '#70ba4c', '#98d465'],
    oakBlossom: ['#f59bb5', '#e37799', '#c9597d', '#ffc2d4', '#ffe3ec'],
    pine: ['#2f6e49', '#24593b', '#1b452e', '#43875c', '#5ca372'],
    bush: ['#58a63c', '#458c2e', '#347022', '#7ac454', '#ffb8ca'],
    trunk: ['#8a5734', '#704324', '#573218', '#a36d46'],
    petalColors: ['#ffb8cf', '#ffd6e4', '#fff0f5', '#f79cb8'],
    groundTint: 'rgba(130, 210, 90, 0.04)',
    lilyPad: ['#479938', '#64b84d', '#ff9ec2'],
  },
  summer: {
    id: 'summer',
    grass: ['#70bd42', '#5ea836', '#4d942b', '#417d24', '#8cd156'],
    grassShadow: '#396e1f',
    grassFlowers: ['#ffe14d', '#ff8c42', '#fff7cc', '#ff6b6b', '#a8f070'],
    dirt: ['#deb068', '#c7954c', '#ad7a36', '#8f6025', '#edd08c'],
    soilDry: ['#bd7b40', '#a3642e', '#854e20', '#cf8f53', '#6b3d17'],
    soilWet: ['#6e3f22', '#593118', '#452410', '#804d2c', '#361a0a'],
    cobble: ['#d1c4a9', '#b8aa8f', '#9c8e74', '#e6dcc5', '#80735b'],
    water: ['#38a3cc', '#298db8', '#1f749c', '#5bc2e3', '#96e4f7'],
    waterFoam: '#e6fbff',
    waterDeep: '#185e82',
    oak: ['#3d8f30', '#2d7524', '#215c1b', '#5cad44', '#86cc5c'],
    oakBlossom: ['#5cad44', '#3d8f30', '#2d7524', '#86cc5c', '#aee077'],
    pine: ['#256341', '#1c4f33', '#143d27', '#387d54', '#52996c'],
    bush: ['#459633', '#357d26', '#27611c', '#69b54c', '#ff6e59'],
    trunk: ['#82502e', '#693d20', '#4f2c15', '#9c6640'],
    petalColors: ['#ffe680', '#fff5b8', '#c8ff8c', '#ffd166'],
    groundTint: 'rgba(255, 220, 100, 0.05)',
    lilyPad: ['#388a2e', '#56ab43', '#ffe36e'],
  },
  autumn: {
    id: 'autumn',
    grass: ['#c98e3e', '#b57a31', '#9e6625', '#87541c', '#dba653'],
    grassShadow: '#734517',
    grassFlowers: ['#e05a36', '#f2b84b', '#b8422a', '#ffd573', '#8c4b23'],
    dirt: ['#c98c55', '#b37540', '#965d2e', '#7a4821', '#dba36e'],
    soilDry: ['#a86839', '#8f542a', '#73401e', '#bd7c4a', '#5c3114'],
    soilWet: ['#61361f', '#4f2a16', '#3d1f0f', '#734329', '#2e1509'],
    cobble: ['#bfa990', '#a69077', '#8c765e', '#d6c4ad', '#705d49'],
    water: ['#478fa8', '#387b94', '#2a657d', '#68adc4', '#9ed1e0'],
    waterFoam: '#dceff5',
    waterDeep: '#205166',
    oak: ['#d95e2b', '#bd461e', '#993315', '#f08735', '#f7b945'],
    oakBlossom: ['#e6a82e', '#cf881f', '#ad6a15', '#f7cb52', '#ffe382'],
    pine: ['#3f6b40', '#315732', '#244225', '#558252', '#709c69'],
    bush: ['#c9552c', '#a83f1e', '#852e15', '#e87d3a', '#f2b646'],
    trunk: ['#784829', '#61371d', '#4a2813', '#8f5b38'],
    petalColors: ['#e85d2a', '#f29f33', '#c93b24', '#f7c948'],
    groundTint: 'rgba(215, 120, 45, 0.06)',
    lilyPad: ['#877832', '#a89643', '#e88b3a'],
  },
  winter: {
    id: 'winter',
    grass: ['#dcebf2', '#c8dce8', '#b2cadb', '#9cb7cc', '#eef7fc'],
    grassShadow: '#8aa7bf',
    grassFlowers: ['#ffffff', '#bfe6ff', '#d9f0ff', '#a8d1eb', '#e8f7ff'],
    dirt: ['#b8a596', '#9e8c7e', '#857467', '#6e5e53', '#cfc0b4'],
    soilDry: ['#9e8372', '#876d5d', '#6e5749', '#b59c8c', '#574337'],
    soilWet: ['#5e4c45', '#4c3c36', '#3b2e29', '#705c54', '#2c211e'],
    cobble: ['#c2ced6', '#a8b7c2', '#8e9fab', '#dae4eb', '#758794'],
    water: ['#5b9ec4', '#4688b0', '#357299', '#82bee0', '#bce3f7'],
    waterFoam: '#f0faff',
    waterDeep: '#285a7d',
    oak: ['#dcebf2', '#bfd4e3', '#9eb8cc', '#f2f9fc', '#ffffff'],
    oakBlossom: ['#c8e3f2', '#a8cce0', '#87b1c9', '#e3f4fc', '#ffffff'],
    pine: ['#396963', '#2b544f', '#20403d', '#558780', '#e3f2f7'],
    bush: ['#b8d3e0', '#96b7c9', '#7599ad', '#dceef7', '#e04f5f'],
    trunk: ['#6e5140', '#573e30', '#422d22', '#856654'],
    petalColors: ['#ffffff', '#e6f5ff', '#cce8ff', '#f5fbff'],
    groundTint: 'rgba(170, 215, 250, 0.06)',
    lilyPad: ['#8cc2d9', '#bce3f5', '#ffffff'],
  },
};

export const MATERIALS = {
  wood: {
    light: '#d99e5b',
    mid: '#bd7f42',
    dark: '#965d2b',
    deep: '#70411c',
    highlight: '#edc082',
  },
  woodDark: {
    light: '#9e683b',
    mid: '#7d4e29',
    dark: '#5e381c',
    deep: '#422510',
    highlight: '#b88251',
  },
  woodPlank: {
    light: '#cfa06b',
    mid: '#b58450',
    dark: '#946537',
    deep: '#734b25',
    highlight: '#e3bb8a',
  },
  roofRed: {
    light: '#d95843',
    mid: '#bd3f2f',
    dark: '#962c22',
    deep: '#6e1d18',
    highlight: '#ed7d68',
  },
  roofWarm: {
    light: '#cf7438',
    mid: '#b35924',
    dark: '#8f4118',
    deep: '#692d0e',
    highlight: '#e89658',
  },
  roofBlue: {
    light: '#5a87b0',
    mid: '#436d94',
    dark: '#315475',
    deep: '#213c57',
    highlight: '#7ca7cc',
  },
  roofGreen: {
    light: '#5ea355',
    mid: '#468540',
    dark: '#336630',
    deep: '#234a22',
    highlight: '#7fc274',
  },
  roofStraw: {
    light: '#e8c468',
    mid: '#cfa446',
    dark: '#ab812c',
    deep: '#825e1c',
    highlight: '#f7de8d',
  },
  plaster: {
    light: '#f7ecd5',
    mid: '#e8d6b7',
    dark: '#cfb995',
    deep: '#b09874',
    highlight: '#fff9eb',
  },
  brick: {
    light: '#c9684b',
    mid: '#ad4f36',
    dark: '#8a3926',
    deep: '#662618',
    mortar: '#e3d5c1',
  },
  stone: {
    light: '#c7c2ba',
    mid: '#a6a098',
    dark: '#827c75',
    deep: '#5e5954',
    highlight: '#e3dfd8',
  },
  metal: {
    iron: ['#d9e0e6', '#a8b3bd', '#78848f', '#4e5861'],
    copper: ['#f2a572', '#d47944', '#a65429', '#753618'],
    gold: ['#fff08a', '#f2c238', '#c99118', '#8f600b'],
    silver: ['#f5faff', '#cad6e3', '#96a7b8', '#68798a'],
    brass: ['#f5d77f', '#cfa444', '#9e7424', '#6e4d14'],
  },
  window: {
    day: ['#78b7d4', '#5594b5', '#a8dcf0'],
    night: ['#ffe885', '#ffbe42', '#fff7cc'],
    glow: 'rgba(255, 205, 95, 0.72)',
  },
  skin: {
    fair: ['#ffdfc4', '#f2c19b', '#d99e75'],
    warm: ['#f5cca6', '#dea77a', '#bd8257'],
    tan: ['#e0aa7e', '#c4895c', '#9e6740'],
    cheek: '#f28b82',
  },
  leaf: {
    bright: '#7dd455',
    mid: '#56ab38',
    dark: '#377d24',
    deep: '#245717',
    sprout: '#a4e864',
  },
  quality: {
    silver: ['#ffffff', '#dce6f2', '#9fb3c9', '#5a6e85'],
    gold: ['#fff9c2', '#ffd84d', '#e09b19', '#995c08'],
  },
  ui: {
    parchment: '#f7e6c4',
    parchmentDark: '#e3c898',
    oakFrame: '#8f5529',
    oakDark: '#5c3114',
    oakLight: '#bd7c46',
    heartFull: '#e84359',
    heartHighlight: '#ff94a2',
    heartEmpty: '#8a6d5c',
    goldCoin: ['#fff59e', '#f7c531', '#cc8e14'],
  },
  rarity: {
    N:   { border: '#a69d8c', bg: '#f2ece0', hi: '#faf6ee', glow: 'rgba(140,148,158,0.28)', badge: '#7c858e' },
    R:   { border: '#4ea867', bg: '#e3f4e6', hi: '#f2fbf4', glow: 'rgba(78,168,103,0.35)',  badge: '#388e52' },
    SR:  { border: '#4c86e8', bg: '#e0ecfc', hi: '#f0f6ff', glow: 'rgba(76,134,232,0.42)',  badge: '#356ec9' },
    SSR: { border: '#a85ce0', bg: '#f2e3fc', hi: '#faf2ff', glow: 'rgba(168,92,224,0.55)',  badge: '#8e3ec9' },
    UR:  { border: '#f5b82e', bg: '#fdf0cf', hi: '#fff9e6', glow: 'rgba(245,184,46,0.72)',  badge: '#c97b0c', accent: '#fff2a6' },
  },
  wax: {
    red:    ['#e04848', '#b82828', '#851616', '#ff8282'],
    blue:   ['#4d8fd6', '#2e69ad', '#1d4678', '#8fc2f5'],
    purple: ['#9c5cd4', '#7638ad', '#50217a', '#ca99f2'],
    gold:   ['#f7ca44', '#d49d1c', '#996a0b', '#fff099'],
  },
};

export const CROP_COLORS = {
  parsnip:      { main: '#f5e6bd', hi: '#fff7de', shade: '#d4ba85', leaf: '#5db33b' },
  tulip:        { main: '#f06595', hi: '#ffa6c6', shade: '#bd3a6b', leaf: '#52ab44' },
  cauliflower:  { main: '#f7f2e4', hi: '#ffffff', shade: '#d6ccb4', leaf: '#4c9942' },
  potato:       { main: '#cfa065', hi: '#e6be85', shade: '#9e6e3b', leaf: '#539e38' },
  strawberry:   { main: '#eb3b4d', hi: '#ff7885', shade: '#b31e30', leaf: '#459632', seed: '#ffe680' },
  melon:        { main: '#f7868c', hi: '#ffb3b8', shade: '#d15a64', leaf: '#3f8f34' },
  blueberry:    { main: '#4668c9', hi: '#7a9cf0', shade: '#2a4291', leaf: '#3a8738' },
  tomato:       { main: '#e6392e', hi: '#ff7066', shade: '#ad1f18', leaf: '#479430' },
  corn:         { main: '#f7cf3e', hi: '#ffea80', shade: '#cc9c18', leaf: '#62ab38' },
  starfruit:    { main: '#ffe14d', hi: '#fff8a6', shade: '#d99e16', leaf: '#4ca647' },
  pumpkin:      { main: '#ed7d26', hi: '#ffa852', shade: '#bd5211', leaf: '#46872d' },
  cranberry:    { main: '#c92647', hi: '#f25c78', shade: '#8f132e', leaf: '#758c2e' },
  grape:        { main: '#8a4bc9', hi: '#b47bf0', shade: '#5e2996', leaf: '#4f9134' },
  sweet_yam:    { main: '#c95e3e', hi: '#e88766', shade: '#943c24', leaf: '#619935' },
  yam:          { main: '#c46f43', hi: '#e09165', shade: '#914925', leaf: '#619935' },
  wheat:        { main: '#edc964', hi: '#ffe594', shade: '#bd9333', leaf: '#9cb548' },
  winter_root:  { main: '#c99c6e', hi: '#e3bd94', shade: '#946a42', leaf: '#68a691' },
  crystal_fruit:{ main: '#69d4f5', hi: '#c2f3ff', shade: '#3399cc', leaf: '#54a8b8' },
  snow_yam:     { main: '#e6eff5', hi: '#ffffff', shade: '#adc4d4', leaf: '#6da8b5' },
  radish:       { main: '#e0415c', hi: '#ff7a90', shade: '#a8233b', leaf: '#4da33b' },
  turnip:       { main: '#f2e4f0', hi: '#ffffff', shade: '#c48dc2', leaf: '#54ab3c' },
  eggplant:     { main: '#6f369e', hi: '#9b5ec9', shade: '#471d6e', leaf: '#488c32' },
  sunflower:    { main: '#ffd53d', hi: '#fff08a', shade: '#d49a15', leaf: '#4e9c36', center: '#6b3e1e' },
};

export function getSeasonPalette(season) {
  return SEASON_PALETTES[season] || SEASON_PALETTES.spring;
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function mixColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}
