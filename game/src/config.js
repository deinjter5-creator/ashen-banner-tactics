// Ashen Banner — data: terrain, unit classes and the three campaign maps.
// Everything the rules need is declared here so balance lives in one place.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move = movement points to enter (Infinity = impassable),
// cover = hit-chance penalty for attackers shooting into the tile,
// def = flat damage soaked, range = bonus attack range while standing there.
export const TERRAIN = {
  '.': { name: 'Ember plain', move: 1, cover: 0, def: 0, range: 0, color: '#3d4a3a', fleck: '#4a5a44' },
  f: { name: 'Ashwood', move: 2, cover: 25, def: 1, range: 0, color: '#2c4632', fleck: '#1e3324' },
  h: { name: 'Cinder hill', move: 2, cover: 10, def: 1, range: 1, color: '#6b5a43', fleck: '#7d6a4f' },
  r: { name: 'Broken ruins', move: 1, cover: 30, def: 2, range: 0, color: '#55525e', fleck: '#6a6775' },
  '~': { name: 'Blackwater', move: Infinity, cover: 0, def: 0, range: 0, color: '#1d3a4d', fleck: '#2a526b' },
  '=': { name: 'Old bridge', move: 1, cover: 0, def: 0, range: 0, color: '#7a6238', fleck: '#8d7343' },
  '*': { name: 'Ember vent', move: 1, cover: 0, def: 0, range: 0, color: '#5e3226', fleck: '#c85a2a', hazard: 3 },
};

// Classes: hp, move points, speed (initiative), attack range band [min,max],
// damage, hit chance, armour, and one signature ability each.
export const CLASSES = {
  knight: {
    name: 'Knight', glyph: '♞', hp: 30, move: 4, speed: 5, range: [1, 1], dmg: 9, hit: 90, armour: 3,
    ability: { id: 'bash', name: 'Shield Bash', desc: 'Melee hit that stuns: target skips its next activation.', cooldown: 3 },
    blurb: 'Armoured anchor. Bashes foes senseless.',
  },
  archer: {
    name: 'Archer', glyph: '➶', hp: 20, move: 4, speed: 7, range: [2, 3], dmg: 8, hit: 85, armour: 1,
    ability: { id: 'volley', name: 'Sky Volley', desc: 'Rain arrows on a 3×3 patch at range 2–4. 6 damage to every foe there.', cooldown: 3 },
    blurb: 'Longbow. Deadly from a hill, helpless up close.',
  },
  mage: {
    name: 'Pyromancer', glyph: '✦', hp: 18, move: 3, speed: 6, range: [1, 2], dmg: 10, hit: 80, armour: 0,
    ability: { id: 'fireball', name: 'Emberburst', desc: 'Explode a tile at range 1–3: 8 damage in a plus, and burning.', cooldown: 2 },
    blurb: 'Fragile artillery. Sets the field alight.',
  },
  cleric: {
    name: 'Lantern Cleric', glyph: '✚', hp: 22, move: 4, speed: 6, range: [1, 2], dmg: 5, hit: 85, armour: 1,
    ability: { id: 'mend', name: 'Mend', desc: 'Heal an ally in range 3 for 12 HP and cleanse poison/burn.', cooldown: 2 },
    blurb: 'Keeps the banner standing.',
  },
  rogue: {
    name: 'Ash Rogue', glyph: '†', hp: 22, move: 6, speed: 9, range: [1, 1], dmg: 7, hit: 92, armour: 1,
    ability: { id: 'venom', name: 'Venom Edge', desc: 'Melee hit that poisons: 4 damage at each activation for 3 rounds.', cooldown: 3 },
    blurb: 'Fastest blade. Backstabs for +5 damage.',
  },
  brute: {
    name: 'Cinder Brute', glyph: '♜', hp: 34, move: 3, speed: 4, range: [1, 1], dmg: 11, hit: 82, armour: 2,
    ability: { id: 'slam', name: 'Ground Slam', desc: 'Heavy melee that also shakes adjacent heroes for 4.', cooldown: 3 },
    blurb: 'A wall of muscle and ash.',
  },
  skirmisher: {
    name: 'Gloom Skirmisher', glyph: '♝', hp: 20, move: 5, speed: 8, range: [1, 1], dmg: 7, hit: 90, armour: 1,
    ability: { id: 'venom', name: 'Venom Edge', desc: 'Melee hit that poisons for 3 rounds.', cooldown: 3 },
    blurb: 'Quick, cruel, everywhere at once.',
  },
  hexer: {
    name: 'Hexer', glyph: '☾', hp: 18, move: 3, speed: 6, range: [2, 3], dmg: 8, hit: 82, armour: 0,
    ability: { id: 'hexfire', name: 'Hexfire', desc: 'Burst of witch-fire: 7 damage in a plus, and burning.', cooldown: 3 },
    blurb: 'Curses from the back rank.',
  },
  warlord: {
    name: 'The Ash Warlord', glyph: '♛', hp: 52, move: 4, speed: 7, range: [1, 2], dmg: 13, hit: 88, armour: 3,
    ability: { id: 'slam', name: 'Bannerfall Slam', desc: 'Devastating melee; shakes adjacent heroes for 5.', cooldown: 2 },
    blurb: 'He burned the valley. End him.',
  },
};

export const HEROES = [
  { cls: 'knight', name: 'Ser Branka' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage', name: 'Odo Ember' },
  { cls: 'cleric', name: 'Sister Lume' },
  { cls: 'rogue', name: 'Pell' },
];

// Maps are 12×9 terrain strings. Heroes deploy at `heroes`, foes at `foes`
// as [class, x, y]. Objective text is shown in the HUD.
export const SCENARIOS = [
  {
    name: 'I. The Ford of Ash',
    objective: 'Defeat every foe holding the ford.',
    map: [
      '....f....f..',
      '..f....hh...',
      '.....~~..f..',
      '.r...~~.....',
      '.....==..r..',
      '..f..~~.....',
      '.....~~..f..',
      '...h....hh..',
      '..f....f....',
    ],
    heroes: [[1, 4], [1, 2], [0, 6], [0, 4], [2, 7]],
    foes: [
      ['brute', 8, 4], ['skirmisher', 9, 2], ['skirmisher', 9, 6],
      ['hexer', 10, 4], ['brute', 10, 7],
    ],
  },
  {
    name: 'II. Ruins of the Ninth Bell',
    objective: 'Clear the ruins. Mind the ember vents — they burn.',
    map: [
      '.f..r....r.f',
      '...r..**....',
      '..h...rr..h.',
      '.r....**....',
      '....f....f..',
      '..**....r...',
      '.h...rr.....',
      '....r...**..',
      'f....f....f.',
    ],
    heroes: [[1, 8], [0, 6], [1, 5], [0, 7], [2, 8]],
    foes: [
      ['skirmisher', 6, 2], ['brute', 8, 4], ['hexer', 10, 1],
      ['skirmisher', 9, 6], ['brute', 7, 7], ['hexer', 11, 5], ['skirmisher', 5, 5],
    ],
  },
  {
    name: 'III. Bannerfall',
    objective: 'Slay the Ash Warlord and break his guard.',
    map: [
      'f...h....h.f',
      '..r......r..',
      '....f..f....',
      '.h...**...h.',
      '....r..r....',
      '.f...**...f.',
      '....h..h....',
      '..r......r..',
      'f....ff....f',
    ],
    heroes: [[1, 4], [1, 1], [0, 6], [0, 3], [2, 7]],
    foes: [
      ['warlord', 9, 4], ['brute', 8, 3], ['brute', 8, 5],
      ['hexer', 10, 1], ['hexer', 10, 7], ['skirmisher', 7, 1],
      ['skirmisher', 7, 7], ['skirmisher', 6, 4],
    ],
  },
];
