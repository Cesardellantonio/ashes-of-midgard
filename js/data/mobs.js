'use strict';
/* =========================================================
   Data: monsters and experience tables
   Loaded before js/core.js. Sprite sheet id per monster: mob_<key>
   (art/CONTRACT.md); without a sheet the procedural sprite `spr` is used.
   ========================================================= */
const MOBS = {
  blight_poring: { name: 'Blight Poring', lvl: 1, hp: 55, atk: [3, 4], expMul: 0.5, def: 0, mdef: 0, elem: 'water', race: 'plant', speed: 1.9, aspd: 1.7, range: 1.3, spr: 'blob', col: '#f29db2', size: 1, spots: true, drops: [['jellopy', .6], ['apple', .12], ['red_potion', .06]] },
  ash_grub: { name: 'Ash Grub', lvl: 2, hp: 72, atk: [3, 5], expMul: 0.5, def: 2, mdef: 0, elem: 'earth', race: 'insect', speed: 1.3, aspd: 1.8, range: 1.3, spr: 'grub', col: '#9cc24a', size: 1, drops: [['fluff', .55], ['red_potion', .06]] },
  hollow_hare: { name: 'Hollow Hare', lvl: 3, hp: 86, atk: [4, 5], expMul: 0.5, def: 0, mdef: 0, elem: 'neutral', race: 'brute', speed: 2.6, aspd: 1.5, range: 1.3, spr: 'hare', col: '#f2eee6', size: 1, drops: [['clover', .45], ['apple', .12], ['red_potion', .08]] },
  cinder_drop: { name: 'Cinder Drop', lvl: 5, hp: 134, atk: [5, 7], expMul: 0.49, def: 3, mdef: 5, elem: 'fire', race: 'plant', speed: 1.9, aspd: 1.6, range: 1.3, spr: 'blob', col: '#ff9440', size: .95, glow: '#ff9a4a', eye: '#fff0b0', drops: [['jellopy', .5], ['orange_potion', .04]] },
  scarecrow_husk: { name: 'Scarecrow Husk', lvl: 7, hp: 110, atk: [6, 8], expMul: 0.23, def: 5, mdef: 0, elem: 'earth', race: 'demihuman', aggro: true, sight: 6, speed: 2.3, aspd: 1.5, range: 1.5, spr: 'human', look: { body: '#7a5a33', trim: '#4a3a24', legs: '#4a3a24', skin: '#b89a6a', head: 'sack', weapon: 'fork', wcol: '#6b4a2a', eye: '#ff8a3a' }, drops: [['burlap', .5], ['red_potion', .12], ['fly_wing', .05]] },
  blight_mother: { name: 'Blight Mother', title: 'Shardbearer of the Fields', lvl: 12, hp: 3400, atk: [34, 48], def: 8, mdef: 10, elem: 'water', race: 'plant', boss: true, aggro: true, sight: 7, speed: 1.8, aspd: 1.7, range: 2.6, spr: 'blob', col: '#f07aa0', size: 3, crown: true, eye: '#ffd24a', expMul: 14, shard: 'shard_blood',
    abil: [{ id: 'summon', cd: 12, mob: 'blight_poring', n: 3, max: 6 }, { id: 'slam', cd: 6.5, r: 3.2, mul: 1.6, delay: 1.3 }],
    intro: 'The jelly-thing heaves. A hundred small mouths open in its skin, and every one of them is singing a lullaby.' },

  thorn_willow: { name: 'Thorn Willow', lvl: 9, hp: 340, atk: [8, 11], expMul: 0.5, def: 10, mdef: 5, elem: 'earth', race: 'plant', speed: 1.1, aspd: 1.8, range: 1.6, spr: 'tree', col: '#8a6a44', size: 1, drops: [['tree_root', .5], ['orange_potion', .06]] },
  mourning_spore: { name: 'Mourning Spore', lvl: 11, hp: 400, atk: [10, 13], expMul: 0.5, def: 6, mdef: 8, elem: 'earth', race: 'plant', speed: 1.6, aspd: 1.6, range: 1.3, spr: 'shroom', col: '#c0604e', size: 1, drops: [['spore', .5], ['blue_potion', .03]] },
  ash_wolf: { name: 'Ash Wolf', lvl: 13, hp: 421, atk: [10, 13], expMul: 0.39, def: 8, mdef: 0, elem: 'earth', race: 'brute', aggro: true, sight: 6, speed: 3.6, aspd: 1.3, range: 1.4, spr: 'wolf', col: '#8e8984', size: 1, eye: '#ffb84a', drops: [['wolf_claw', .45], ['wolf_pelt', .15], ['orange_potion', .08]] },
  kobold_archer: { name: 'Kobold Archer', lvl: 14, hp: 500, atk: [12, 16], expMul: 0.5, def: 6, mdef: 5, elem: 'earth', race: 'demihuman', aggro: true, sight: 6, speed: 2.4, aspd: 1.8, range: 6, ranged: true, spr: 'human', look: { body: '#4f4630', trim: '#7a5a2a', legs: '#3a3322', skin: '#7c7a4a', head: 'kobold', weapon: 'bow', wcol: '#6b4a2a', eye: '#e6d04a' }, drops: [['kobold_hair', .4], ['blue_potion', .03]] },
  rotwood_kobold: { name: 'Rotwood Kobold', lvl: 15, hp: 504, atk: [12, 15], expMul: 0.35, def: 12, mdef: 3, elem: 'wind', race: 'demihuman', aggro: true, sight: 6, speed: 2.6, aspd: 1.4, range: 1.5, spr: 'human', look: { body: '#5a4a33', trim: '#3a2a1a', legs: '#2e281e', skin: '#6f7c4a', head: 'kobold', weapon: 'mace', wcol: '#777', eye: '#e6d04a' }, drops: [['kobold_hair', .45], ['orange_potion', .1], ['fly_wing', .05]] },
  hati: { name: 'Hati', title: 'The Moon-Eater', lvl: 22, hp: 13500, atk: [78, 102], def: 18, mdef: 15, elem: 'shadow', race: 'brute', boss: true, aggro: true, sight: 8, speed: 4, aspd: 1.2, range: 2.4, spr: 'wolf', col: '#eef2fa', size: 2.5, eye: '#9fd4ff', glow: '#9fc8ff', expMul: 14, shard: 'shard_moon',
    abil: [{ id: 'leap', cd: 7.5, r: 2.2, mul: 1.7, delay: 1.1 }, { id: 'summon', cd: 16, mob: 'ash_wolf', n: 2, max: 4 }, { id: 'nova', cd: 13, r: 4.6, mul: 1.5, delay: 1.7 }],
    intro: 'For ten thousand years it chased the moon across the sky. When the sky burned, it finally caught it. There is moonlight in its throat.' },

  skeleton_soldier: { name: 'Skeleton Soldier', lvl: 20, hp: 1300, atk: [17, 22], expMul: 0.75, def: 20, mdef: 5, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 2.4, aspd: 1.4, range: 1.5, spr: 'human', look: { body: '#d9d0bb', trim: '#6a5a4a', legs: '#d9d0bb', skin: '#d9d0bb', head: 'skull', ribs: true, weapon: 'sword', wcol: '#8a8a8a', eye: '#ff4a3a' }, drops: [['bone_shard', .5], ['orange_potion', .1], ['yellow_potion', .04]] },
  grave_archer: { name: 'Grave Archer', lvl: 22, hp: 1000, atk: [10, 12], expMul: 0.75, def: 14, mdef: 8, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 2.2, aspd: 1.8, range: 7, ranged: true, spr: 'human', look: { body: '#cfc6b0', trim: '#3a2e26', legs: '#cfc6b0', skin: '#cfc6b0', head: 'skull', ribs: true, weapon: 'bow', wcol: '#5a4a3a', eye: '#7fe0ff' }, drops: [['bone_shard', .45], ['blue_potion', .05]] },
  wraith: { name: 'Wraith', lvl: 24, hp: 518, atk: [17, 23], expMul: 0.34, def: 0, mdef: 30, elem: 'ghost', race: 'undead', aggro: true, sight: 6, speed: 2.8, aspd: 1.5, range: 1.5, flee: 20, spr: 'ghost', col: '#d4e2f2', size: 1, glow: '#8fb4ff', drops: [['ectoplasm', .5], ['blue_potion', .06]] },
  rust_knight: { name: 'Rust Knight', lvl: 28, hp: 900, atk: [22, 28], expMul: 0.22, def: 26, mdef: 22, elem: 'shadow', race: 'demon', aggro: true, sight: 6, speed: 2.2, aspd: 1.5, range: 1.6, spr: 'human', look: { body: '#6a5d55', trim: '#8a4a2a', legs: '#4a4038', skin: '#6a5d55', head: 'helm', weapon: 'sword', wcol: '#9a8a7a', eye: '#6ab0ff', cape: '#3a1e1e', scale: 1.2 }, drops: [['rusted_chain', .5], ['yellow_potion', .1], ['white_potion', .02]] },
  sir_gaunt: { name: 'Sir Gaunt', title: 'The Oathless', lvl: 32, hp: 36000, atk: [140, 180], def: 35, mdef: 20, elem: 'undead', race: 'undead', boss: true, aggro: true, sight: 8, speed: 2.4, aspd: 1.3, range: 2.6, spr: 'human', look: { body: '#34343e', trim: '#8a8aa0', legs: '#26262e', skin: '#34343e', head: 'helm', weapon: 'greatsword', wcol: '#b0b8c8', eye: '#7fd0ff', cape: '#1a1a26', scale: 2 }, glow: '#7fd0ff', expMul: 14, shard: 'shard_oath',
    abil: [{ id: 'slam', cd: 6, r: 3, mul: 1.7, delay: 1.1 }, { id: 'rain', cd: 10, n: 5, r: 1.6, mul: 1.4, delay: 1.4 }, { id: 'summon', cd: 18, mob: 'skeleton_soldier', n: 2, max: 4 }],
    intro: '“I swore to Tyr I would hold Gloamheim until the end of the world.” The armor turns toward you. “The world ended. I am still holding it.”' },

  cinder_thrall: { name: 'Cinder Thrall', lvl: 30, hp: 3100, atk: [106, 134], def: 26, mdef: 20, elem: 'fire', race: 'demon', aggro: true, sight: 10, speed: 2.6, aspd: 1.5, range: 1.5, spr: 'human', look: { body: '#6a2a1a', trim: '#e07a2a', legs: '#3a1a12', skin: '#2a1a14', head: 'skull', weapon: 'mace', wcol: '#5a3a2a', eye: '#ffb04a' }, glow: '#ff7a2a', drops: [['cinder_ash', .5], ['yellow_potion', .1]] },
  ashen_king: { name: 'The Ashen King', title: 'Herald of Surtr', lvl: 40, hp: 72000, atk: [185, 240], def: 40, mdef: 30, elem: 'fire', race: 'demon', boss: true, aggro: true, sight: 11, speed: 2.4, aspd: 1.3, range: 2.8, spr: 'human', look: { body: '#2a1f1c', trim: '#d06a2a', legs: '#1e1614', skin: '#2a1f1c', head: 'horned', weapon: 'greatsword', wcol: '#ff8a3a', eye: '#ffcf5a', cape: '#5a160e', scale: 2.4 }, glow: '#ff6a2a', expMul: 16,
    abil: [{ id: 'slam', cd: 5.5, r: 2.8, mul: 1.6, delay: 1.0 }, { id: 'rain', cd: 7, n: 6, r: 1.8, mul: 1.5, delay: 1.4 }, { id: 'nova', cd: 13, r: 5, mul: 2, delay: 1.9 }, { id: 'summon', cd: 22, mob: 'cinder_thrall', n: 2, max: 3 }],
    phase2: 'The King tears the burning crown from his brow and drives it into the floor. The fire answers him directly now.',
    intro: '“Another one the Tree refused.” The voice is kind, which is worse. “Kneel, little ember, and I will let you burn quickly.”' },

  /* ---------- Content round 3 (design/world2.md). Sheets mob_<id> are in index_world2a/b.json. ----------
     New fields: shot (projectile kind for ranged: arrow, spear, fire, ice, soul, holy, bolt), magic (hits use MDEF),
     phase2Sub (banner under the name at 50 % HP), outro (log line when an MVP falls). New ability kinds:
     { id: 'breath', cd, len, arc, rays, mul, delay, col }  cone toward the player
     { id: 'wave', cd, n, spread, len, r, speed, mul, delay, col }  n lines rolling outward
     { id: 'curse', cd, r, n, mul, delay, dur, tick, slow, col }  hex circles that leave slowing, burning zones */
  // Rimeshore (Base Lv 28-38)
  rime_poring: { name: 'Rime Poring', lvl: 28, hp: 1610, atk: [19, 24], expMul: 0.52, def: 10, mdef: 32, elem: 'water', race: 'plant', speed: 1.9, aspd: 1.6, range: 1.3, spr: 'blob', col: '#bfe4ff', size: 1, eye: '#2a4a6a', drops: [['frost_jelly', .5], ['blue_potion', .05], ['yellow_potion', .06]] },
  snow_wolf: { name: 'Snow Wolf', lvl: 31, hp: 1570, atk: [24, 30], expMul: 0.39, def: 13, mdef: 18, elem: 'water', race: 'brute', aggro: true, sight: 6, speed: 3.8, aspd: 1.25, range: 1.4, spr: 'wolf', col: '#e8eef4', size: 1.1, eye: '#7ff0ff', drops: [['frost_mane', .45], ['wolf_pelt', .2], ['yellow_potion', .08]] },
  draugr_fisher: { name: 'Draugr Fisher', lvl: 33, hp: 1300, atk: [21, 26], expMul: 0.25, def: 21, mdef: 24, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 2.1, aspd: 1.9, range: 4.5, ranged: true, shot: 'spear', spr: 'human',
    look: { body: '#4e6a5e', trim: '#d8b84a', legs: '#34463e', skin: '#8aa89a', head: 'human', hair: '#3a4a40', weapon: 'fork', wcol: '#8a8a7a', eye: '#ffe07a' }, drops: [['draugr_net', .45], ['bone_shard', .3], ['yellow_potion', .08]] },
  ice_wraith: { name: 'Ice Wraith', lvl: 35, hp: 1750, atk: [20, 26], expMul: 0.38, def: 0, mdef: 50, elem: 'water', race: 'undead', aggro: true, sight: 6, speed: 3.0, aspd: 1.5, range: 1.5, flee: 25, magic: true, spr: 'ghost', col: '#d8f0ff', size: 1, glow: '#7fd0ff', drops: [['rime_essence', .45], ['blue_potion', .06], ['yellow_potion', .06]] },
  shell_knight: { name: 'Shell Knight', lvl: 37, hp: 1680, atk: [31, 38], expMul: 0.22, def: 37, mdef: 20, elem: 'water', race: 'insect', aggro: true, sight: 6, speed: 1.8, aspd: 1.7, range: 1.6, spr: 'grub', col: '#c8763a', size: 2.2, eye: '#1a1a1a', drops: [['hermit_shell', .45], ['yellow_potion', .1], ['white_potion', .02]] },
  drowned_jarl: { name: 'The Drowned Jarl', title: 'King Under the Ice', lvl: 38, hp: 52000, atk: [165, 210], def: 40, mdef: 25, elem: 'undead', race: 'undead', boss: true, aggro: true, sight: 8, speed: 2.3, aspd: 1.4, range: 2.8, spr: 'human',
    look: { body: '#3a5a52', trim: '#b8a04a', legs: '#26382f', skin: '#6a8a7a', head: 'helm', weapon: 'greatsword', wcol: '#5a6a6a', eye: '#ffe07a', cape: '#1e3a34', scale: 2.4 }, glow: '#7fc8ff', expMul: 14,
    abil: [{ id: 'slam', cd: 6, r: 3, mul: 1.7, delay: 1.1 }, { id: 'wave', cd: 9, n: 3, spread: 0.42, len: 9, r: 1.0, speed: 7, mul: 1.6, delay: 0.9, col: '#9fd8ff', shout: 'The tide!' }, { id: 'rain', cd: 12, n: 5, r: 1.5, mul: 1.3, delay: 1.4 }, { id: 'summon', cd: 18, mob: 'draugr_fisher', n: 2, max: 4, shout: 'Crew, to me!' }],
    phase2: 'The Jarl drives his anchor into the ice. Black water wells up through the cracks around your feet.', phase2Sub: 'The sea answers its king',
    drops: [['rime_essence', 1], ['draugr_net', 1]],
    intro: 'A longship frozen into the ice, and a king still at its prow. “I drowned with my crew for a god who never came. Row with us, or rot with us.”',
    outro: 'The Jarl sinks through the ice without a sound. The frozen longship creaks, as if it is finally allowed to go home.' },

  // Mirewell (Base Lv 34-44)
  bog_toad: { name: 'Bog Toad', lvl: 34, hp: 1980, atk: [34, 42], expMul: 0.4, def: 13, mdef: 22, elem: 'water', race: 'brute', speed: 2.0, aspd: 1.7, range: 2.4, spr: 'blob', col: '#6a9a3a', size: 1.5, eye: '#f0d04a', drops: [['toad_skin', .5], ['yellow_potion', .08]] },
  mire_leech: { name: 'Mire Leech', lvl: 36, hp: 3400, atk: [28, 35], expMul: 0.72, def: 8, mdef: 36, elem: 'water', race: 'insect', aggro: true, sight: 5, speed: 1.7, aspd: 1.3, range: 1.3, spr: 'grub', col: '#7a4a8a', size: 2, drops: [['leech_teeth', .45], ['blue_potion', .06]] },
  wisp: { name: 'Will-o’-Wisp', lvl: 38, hp: 1320, atk: [21, 26], expMul: 0.34, def: 3, mdef: 55, elem: 'ghost', race: 'demon', aggro: true, sight: 6, speed: 3.0, aspd: 1.9, range: 5, ranged: true, shot: 'soul', magic: true, flee: 30, spr: 'ghost', col: '#b8ff9a', size: 0.9, glow: '#8aff7a', drops: [['wisp_flame', .45], ['blue_potion', .08]] },
  marsh_hag: { name: 'Marsh Hag', lvl: 40, hp: 2530, atk: [22, 28], expMul: 0.23, def: 11, mdef: 71, elem: 'shadow', race: 'demihuman', aggro: true, sight: 6, speed: 2.1, aspd: 2.0, range: 5, ranged: true, shot: 'soul', magic: true, spr: 'human',
    look: { body: '#4a5a32', trim: '#7a8a4a', legs: '#2e3420', skin: '#8a9a6a', head: 'hood', robe: true, weapon: 'staffv', wcol: '#d8d0b8', eye: '#c8ff6a' }, drops: [['bone_charm', .45], ['white_potion', .03]] },
  mire_troll: { name: 'Mire Troll', lvl: 42, hp: 2340, atk: [36, 46], expMul: 0.13, def: 23, mdef: 45, elem: 'earth', race: 'brute', aggro: true, sight: 6, speed: 2.0, aspd: 1.8, range: 1.8, spr: 'human',
    look: { body: '#4a6a3a', trim: '#6a4a2a', legs: '#3a4a2a', skin: '#5a7a4a', head: 'kobold', weapon: 'mace', wcol: '#6a4a2a', eye: '#ffd04a', scale: 1.4, wide: true }, drops: [['troll_moss', .5], ['white_potion', .04]] },
  bog_crone: { name: 'The Bog Crone', title: 'Mother of the Mire', lvl: 44, hp: 84000, atk: [175, 225], def: 38, mdef: 42, elem: 'shadow', race: 'demihuman', boss: true, aggro: true, sight: 9, speed: 1.9, aspd: 1.6, range: 3, magic: true, spr: 'human',
    look: { body: '#4a2a5a', trim: '#8a6a3a', legs: '#2a1a30', skin: '#7a9a6a', head: 'hood', robe: true, weapon: 'staffv', wcol: '#6a4a2a', eye: '#b8ff5a', scale: 2.3 }, glow: '#9aff6a', expMul: 15,
    abil: [{ id: 'curse', cd: 8, r: 2.2, n: 2, mul: 1.1, delay: 1.3, dur: 6, tick: 0.3, slow: 35, col: '#a066e0' }, { id: 'rain', cd: 10, n: 6, r: 1.6, mul: 1.3, delay: 1.5 }, { id: 'nova', cd: 14, r: 4.8, mul: 1.7, delay: 1.8 }, { id: 'summon', cd: 20, mob: 'wisp', n: 2, max: 4, shout: 'Little lights, come!' }],
    phase2: 'The cauldron boils over. Every hex the Crone ever cast comes up in the steam at once.', phase2Sub: 'The cauldron boils over',
    drops: [['bone_charm', 1], ['wisp_flame', 1]],
    intro: 'The cauldron walks on chicken legs. The woman in it stirs with a ladle as long as a spear. “Another pretty corpse for the soup. Sit, dear. It won’t take long.”',
    outro: 'The cauldron tips, spills, and the bog drinks it. For the first time in a hundred years, frogs start to sing in Mirewell.' },

  // Nidavellir Deep (Base Lv 40-50)
  cave_bat: { name: 'Cave Bat', lvl: 40, hp: 3400, atk: [48, 60], expMul: 0.42, def: 7, mdef: 45, elem: 'shadow', race: 'brute', aggro: true, sight: 6, speed: 4.0, aspd: 1.2, range: 1.3, flee: 35, spr: 'blob', col: '#4a3a4a', size: 1.2, eye: '#ff4a3a', drops: [['bat_wing', .5], ['white_potion', .03]] },
  crystal_spider: { name: 'Crystal Spider', lvl: 43, hp: 5200, atk: [34, 42], expMul: 0.42, def: 20, mdef: 55, elem: 'earth', race: 'insect', aggro: true, sight: 6, speed: 3.1, aspd: 1.4, range: 1.5, spr: 'grub', col: '#6a4a8a', size: 2.2, eye: '#ff6ab0', drops: [['amethyst', .45], ['white_potion', .04]] },
  magma_slime: { name: 'Magma Slime', lvl: 45, hp: 4900, atk: [40, 50], expMul: 0.41, def: 12, mdef: 65, elem: 'fire', race: 'plant', speed: 1.8, aspd: 1.6, range: 1.3, spr: 'blob', col: '#ff7a2a', size: 1.1, glow: '#ff8a3a', eye: '#fff0b0', drops: [['magma_core', .45], ['white_potion', .05]] },
  stone_golem: { name: 'Stone Golem', lvl: 47, hp: 2940, atk: [53, 67], expMul: 0.13, def: 33, mdef: 50, elem: 'earth', race: 'brute', aggro: true, sight: 6, speed: 1.7, aspd: 2.0, range: 1.9, spr: 'human',
    look: { body: '#7a7670', trim: '#5a5650', legs: '#5a5650', skin: '#8a8680', head: 'helm', weapon: 'none', eye: '#6ad0ff', scale: 1.5, wide: true }, drops: [['rune_stone', .45], ['white_potion', .05], ['dvergr_ore', .15]] },
  dwarf_revenant: { name: 'Dwarf Revenant', lvl: 49, hp: 3460, atk: [48, 60], expMul: 0.3, def: 18, mdef: 65, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 2.5, aspd: 1.5, range: 1.6, spr: 'ghost', col: '#9ae0d0', size: 1.2, glow: '#7ff0e0', drops: [['dvergr_ore', .45], ['bone_shard', .2], ['white_potion', .05]] },
  fafnir: { name: 'Fafnir', title: 'The Hoard-Wyrm', lvl: 50, hp: 135000, atk: [215, 275], def: 50, mdef: 40, elem: 'fire', race: 'brute', boss: true, aggro: true, sight: 9, speed: 2.2, aspd: 1.5, range: 3.2, spr: 'wolf', col: '#4a8a5a', size: 2.5, eye: '#ffb04a', glow: '#ff8a3a', expMul: 15,
    abil: [{ id: 'breath', cd: 7, len: 7, arc: 0.5, rays: 3, mul: 2.0, delay: 1.2, col: '#ff7a2a', shout: 'MINE!' }, { id: 'slam', cd: 6, r: 3.2, mul: 1.7, delay: 1.0 }, { id: 'rain', cd: 11, n: 7, r: 1.7, mul: 1.5, delay: 1.5 }, { id: 'summon', cd: 22, mob: 'magma_slime', n: 2, max: 3, shout: 'Burn them!' }],
    phase2: 'Fafnir rises off the hoard. Gold coins rain from his belly scales, red-hot, and the whole hall is his throat now.', phase2Sub: 'The hoard burns',
    drops: [['magma_core', 1], ['dvergr_ore', 1]],
    intro: 'Coins slide like water as something enormous uncoils beneath them. “A thief. They are all thieves. Even the one who made me was a thief.”',
    outro: 'Fafnir’s last breath is only smoke. The gold goes dark, and it is just metal again. Somewhere above, Sindri’s forge flares.' },

  // Bifrost Ruins (Base Lv 48-60)
  prism_poring: { name: 'Prism Poring', lvl: 48, hp: 4000, atk: [38, 48], expMul: 0.42, def: 15, mdef: 75, elem: 'holy', race: 'plant', speed: 2.0, aspd: 1.5, range: 1.3, spr: 'blob', col: '#f0d0ff', size: 1, glow: '#ffc8f0', eye: '#4a3a6a', drops: [['prism_shard', .5], ['white_potion', .05], ['honey_mead', .03]] },
  sky_harpy: { name: 'Sky Harpy', lvl: 51, hp: 5040, atk: [43, 53], expMul: 0.46, def: 12, mdef: 55, elem: 'wind', race: 'demihuman', aggro: true, sight: 6, speed: 4.0, aspd: 1.25, range: 1.6, flee: 40, spr: 'human',
    look: { body: '#c8a0d8', trim: '#f0e0a0', legs: '#8a6a9a', skin: '#f2dcc8', head: 'human', hair: '#f0c8e0', wings: true, weapon: 'none', eye: '#6a3a8a' }, drops: [['harpy_feather', .45], ['white_potion', .05]] },
  rune_sentinel: { name: 'Rune Sentinel', lvl: 54, hp: 3680, atk: [37, 47], expMul: 0.18, def: 36, mdef: 75, elem: 'holy', race: 'demihuman', aggro: true, sight: 6, speed: 1.9, aspd: 1.8, range: 5, ranged: true, shot: 'holy', magic: true, spr: 'human',
    look: { body: '#c8a040', trim: '#fff0b0', legs: '#8a6a2a', skin: '#e8c060', head: 'helm', weapon: 'none', shield: true, eye: '#8ae0ff', scale: 1.2 }, drops: [['aesir_core', .45], ['white_potion', .06]] },
  valkyrie_shade: { name: 'Valkyrie Shade', lvl: 56, hp: 3700, atk: [52, 66], expMul: 0.23, def: 16, mdef: 75, elem: 'ghost', race: 'undead', aggro: true, sight: 6, speed: 3.2, aspd: 1.3, range: 2.2, flee: 20, spr: 'ghost', col: '#dce8ff', size: 1.25, glow: '#b8d0ff', drops: [['valkyrie_plume', .45], ['white_potion', .06], ['honey_mead', .04]] },
  fenrir_whelp: { name: 'Fenrir Whelp', lvl: 58, hp: 5670, atk: [63, 78], expMul: 0.3, def: 22, mdef: 59, elem: 'shadow', race: 'brute', aggro: true, sight: 6, speed: 4.2, aspd: 1.15, range: 1.4, spr: 'wolf', col: '#2a2430', size: 0.95, eye: '#ff5a2a', glow: '#b06aff', drops: [['gleipnir_link', .45], ['honey_mead', .05]] },
  fenrir: { name: 'Fenrir', title: 'The Wolf at the End of the World', lore: 'fenrir_slain', lvl: 60, hp: 260000, atk: [290, 370], def: 55, mdef: 45, elem: 'shadow', race: 'brute', boss: true, aggro: true, sight: 11, speed: 3.6, aspd: 1.2, range: 3.2, spr: 'wolf', col: '#1e1a24', size: 2.6, eye: '#ff6a2a', glow: '#b06aff', expMul: 16,
    abil: [{ id: 'leap', cd: 7, r: 2.4, mul: 1.9, delay: 1.0 }, { id: 'breath', cd: 9, len: 7.5, arc: 0.55, rays: 3, mul: 2.2, delay: 1.2, col: '#b06aff', shout: 'HROOO!' }, { id: 'wave', cd: 11, n: 5, spread: 0.5, len: 10, r: 0.95, speed: 8, mul: 1.8, delay: 1.0, col: '#c8b8ff', shout: '!' },
      { id: 'nova', cd: 15, r: 5.2, mul: 2.2, delay: 1.9 }, { id: 'summon', cd: 20, mob: 'fenrir_whelp', n: 2, max: 4, shout: 'Pups!' }],
    phase2: 'The last links of Gleipnir snap. Fenrir stands to his full height, and the sun behind the clouds goes dark.', phase2Sub: 'Gleipnir breaks',
    drops: [['gleipnir_link', 1], ['aesir_core', 1]],
    intro: '“Odin’s son sends a corpse to finish his work?” The wolf laughs, and the chains laugh with him. “Come, little ember. I have swallowed bigger fires than you.”',
    outro: 'Fenrir falls across the broken bridge, and for a moment the Bifrost glows every colour at once. Far away, an old man with one eye closes it.' },
};
/* =========================================================
   Content round 7 (content cycle 7, the cycle-9 endgame): Helheim, design/helheim.md. Sheets mob_<id> are in
   assets/sprites/index_helheim.json. Tuned for reborn heroes at Base Lv 70-99 (MAXLV_REBORN).
   New monster fields (all optional, read by js/core.js):
     hitFx: 'chill' | 'hex' | 'rot' | 'stagger'   what a landed blow does to you (slow, slow, poison, a stumble)
     chain: r        chained to its spawn point: it cannot move more than r cells from it (Garmr, until phase 1)
     respawn: secs   an MVP that comes back after this many seconds of play (P.flags.bossAt), for farming
     phases: [{ at, name, sub, log, unchain, speed, cdMul, summon: [mob, n], trail, gnaw: { secs, adds, heal } }]
                     one-time changes when HP drops below `at` (fraction); m.phase counts them, and an ability
                     with `phase: n` only fires from phase n on
   New ability fields (doAbility in core.js):
     { id: 'lunge', cd, len, w, mul, delay, parry, col }  a telegraphed charge along a line toward you; `parry` =
                     seconds the boss is staggered (and exposed: +30 % damage taken) when you parry the blow
     hit: { unblockable, magic }   options for the blast (unblockable: only a dodge roll or stepping out saves you)
     back: true      a breath cone that goes out behind the monster (a tail sweep)
     zone: { dur, tick, slow, r, n, col }   the breath leaves n lingering hostile patches (rot)
   Sizes: the MVP sheets are 272 px tall frames (frameH / 36 = 7.6 world units, the same frame class as Fenrir,
   Fafnir and the Jarl); `size` is the art scale of the rig (Garmr 2.6 like Fenrir, Níðhöggr 3.0), which sets the
   hit radius, shadow and fallback sprite exactly as for the other MVPs.
   ========================================================= */
Object.assign(MOBS, {
  hel_draugr: { name: 'Hel’s Draugr', lvl: 74, hp: 9570, atk: [364, 448], expMul: 0.7, def: 23, mdef: 72, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 2.3, aspd: 1.6, range: 1.8, hitFx: 'chill', spr: 'human',
    look: { body: '#6a7a8a', trim: '#b8d8e8', legs: '#3a4450', skin: '#8a9a98', head: 'helm', beard: true, weapon: 'greatsword', wcol: '#9aa8b0', eye: '#7affb4', cape: '#2a3440', scale: 1.35 },
    drops: [['gjoll_ice', .45], ['bone_shard', .25], ['gjoll_draught', .03]] },
  soul_wisp: { name: 'Lost Soul', lvl: 72, hp: 5280, atk: [155, 191], expMul: 0.53, def: 4, mdef: 75, elem: 'ghost', race: 'undead', sight: 7, speed: 3.0, aspd: 1.9, range: 5, ranged: true, shot: 'soul', magic: true, flee: 35,
    spr: 'ghost', col: '#c8ffe8', size: 0.95, glow: '#8affc0', drops: [['soul_ember', .45], ['soul_tonic', .02]] },
  hel_hound: { name: 'Hound of Hel', lvl: 76, hp: 10500, atk: [364, 442], expMul: 0.8, def: 17, mdef: 68, elem: 'undead', race: 'brute', aggro: true, sight: 6, speed: 4.4, aspd: 1.1, range: 1.4,
    spr: 'wolf', col: '#d8d0c0', size: 1.08, eye: '#7affb4', drops: [['hel_chain', .45], ['bone_shard', .2]] },
  corpse_bride: { name: 'Corpse Bride', lvl: 79, hp: 12500, atk: [146, 178], expMul: 0.8, def: 10, mdef: 75, elem: 'shadow', race: 'undead', aggro: true, sight: 6, speed: 2.2, aspd: 1.9, range: 4.5, ranged: true, shot: 'soul', magic: true, flee: 20, hitFx: 'hex',
    spr: 'ghost', col: '#ece4ec', size: 1.1, glow: '#c8a8ff', drops: [['grave_rose', .45], ['soul_tonic', .03]] },
  nidhogg_spawn: { name: 'Níðhöggr Spawn', lvl: 81, hp: 10880, atk: [403, 494], expMul: 0.46, def: 20, mdef: 75, elem: 'shadow', race: 'brute', aggro: true, sight: 6, speed: 3.4, aspd: 1.3, range: 1.6, hitFx: 'rot',
    spr: 'wolf', col: '#1e1c22', size: 1.2, eye: '#d8ff4a', drops: [['rot_scale', .45], ['gjoll_draught', .03]] },
  bone_colossus: { name: 'Bone Colossus', lvl: 85, hp: 8140, atk: [494, 598], expMul: 0.23, def: 29, mdef: 66, elem: 'undead', race: 'undead', aggro: true, sight: 6, speed: 1.6, aspd: 2.3, range: 2.3, hitFx: 'stagger', spr: 'human',
    look: { body: '#d8d0bc', trim: '#8a8270', legs: '#c8c0ac', skin: '#e0d8c4', head: 'skull', ribs: true, weapon: 'mace', wcol: '#d0c8b4', eye: '#7affb4', scale: 1.8, wide: true },
    drops: [['colossus_marrow', .45], ['bone_shard', .4]] },
  // MVP: Garmr, the hound chained before Hel's hall (Act II fought him at Helgrind as the variant garmr_gate).
  garmr: { name: 'Garmr', title: 'The Hound Before Eljudnir', lore: 'garmr', lvl: 88, hp: 1750000, atk: [820, 1020], def: 30, mdef: 38, elem: 'undead', race: 'brute', boss: true, aggro: true, sight: 10,
    speed: 3.8, aspd: 1.15, range: 3.0, spr: 'wolf', col: '#3a2222', size: 2.6, eye: '#ff3a2a', expMul: 16, chain: 7, respawn: 1800,
    abil: [{ id: 'lunge', cd: 7, len: 8, w: 1.3, mul: 2.2, delay: 1.05, parry: 2.6, col: '#ff4a2a', shout: '!' },
      { id: 'breath', cd: 10, len: 7, arc: 0.5, rays: 3, mul: 1.9, delay: 1.2, col: '#ff3a2a', shout: 'GRRRH!' },
      { id: 'nova', key: 'howl', cd: 14, r: 5.2, mul: 1.7, delay: 1.6, col: '#ff6a4a', hit: { unblockable: true }, shout: 'AROOOO!' },
      { id: 'summon', cd: 20, mob: 'hel_hound', n: 2, max: 4, shout: 'The pack!' }],
    phases: [
      { at: 0.7, name: 'The Chain Snaps', sub: 'Garmr is loose', unchain: true, speed: 1.2, log: 'The chain that held Garmr to Hel’s door parts with a sound like a bell breaking. Nothing holds him to the gate now.' },
      { at: 0.35, name: 'Four Eyes Open', sub: 'The hound of the dead sees you', cdMul: 0.75, summon: ['hel_hound', 3], trail: true, log: 'Garmr’s second pair of eyes opens. Blood-fire runs down his mane, and wherever he lunges, the ash burns.' }],
    drops: [['hel_chain', 1], ['gjoll_ice', 1]],
    intro: 'Hel sewed him back together and chained him again, this time before her own door. His chest is still open. “Living,” say the four eyes. “Again.”',
    outro: 'Garmr lies down across Eljudnir’s threshold, the way a dog lies down at the end of a long day. Behind him, Hel’s door swings open on its own.' },
  // Superboss: Níðhöggr, gnawing the root of the World Tree at Hvergelmir (map helheim_hvergelmir).
  nidhogg: { name: 'Níðhöggr', title: 'Malice-Striker, Gnawer of the Root', lore: 'nidhogg', lvl: 99, hp: 1150000, atk: [860, 1080], def: 40, mdef: 48, elem: 'shadow', race: 'brute', boss: true, aggro: true, sight: 12,
    speed: 2.6, aspd: 1.5, range: 3.6, spr: 'wolf', col: '#3a3446', size: 3.0, eye: '#9aff6a', expMul: 20, respawn: 3600,
    abil: [{ id: 'breath', cd: 9, len: 8, arc: 0.55, rays: 3, mul: 2.2, delay: 1.3, col: '#8aff3a', shout: 'HHHRRR…', zone: { dur: 7, tick: 0.3, slow: 30, r: 1.3, n: 3, col: '#7aff3a' } },
      { id: 'breath', key: 'tail', back: true, cd: 8, len: 5, arc: 0.9, rays: 3, mul: 1.8, delay: 0.9, col: '#c8b8a0', shout: '!' },
      { id: 'nova', key: 'wing', cd: 13, r: 5.5, mul: 1.6, delay: 1.5, col: '#b8b0c8', shout: '!!' },
      { id: 'rain', cd: 12, n: 7, r: 1.6, mul: 1.5, delay: 1.5 },
      { id: 'summon', cd: 22, mob: 'nidhogg_spawn', n: 2, max: 4, shout: 'Brood!' },
      { id: 'lunge', key: 'devour', phase: 2, cd: 11, len: 9, w: 1.6, mul: 3.4, delay: 1.25, col: '#aaff5a', hit: { unblockable: true }, shout: 'DEVOUR' }],
    phases: [
      { at: 0.66, name: 'The Gnawing', sub: 'Kill the sap-swollen brood', gnaw: { secs: 32, adds: 3, heal: 0.004 }, log: 'Níðhöggr coils back around the root and bites down. The bark closes over its hide: nothing you do can reach it while it feeds. Its sap-swollen brood crawl out of the wound.' },
      { at: 0.33, name: 'The Corpse-Dragon Rises', sub: 'Malice-Striker', cdMul: 0.7, speed: 1.25, log: 'Níðhöggr tears itself off the root and rears up, wings wide, every skull in its hide screaming. It is done eating the dead. It wants you.' }],
    drops: [['rot_scale', 1], ['black_sun_shard', 2], ['soul_ember', 1]],
    intro: 'Something the size of a longhouse is chewing on the root of the world. It stops. The skulls in its hide turn, one by one, to look at you. “Warm,” says Níðhöggr. “I have eaten nothing warm in ten thousand years.”',
    outro: 'Níðhöggr slides off the root and into the black water of Hvergelmir, and the spring goes still. For the first time since the Tree burned, nothing is gnawing on it.' },
});
for (const k in MOBS) { const d = MOBS[k]; d.id = k; const base = { blob: 30, grub: 18, hare: 32, wolf: 30, human: 58, ghost: 46, tree: 62, shroom: 32 }[d.spr]; d.h = base * (d.look && d.look.scale ? d.look.scale : (d.size || 1)); }
const mobExp = d => Math.round((4 * Math.pow(d.lvl, 2.1) + 6) * (d.expMul || 1));
// Round 6: a reborn hero (P.flags.reborn) levels on a faster curve: REBORN_EXP of the usual EXP per level (base and job).
const REBORN_EXP = 0.6;
const rebornExpMul = () => (typeof P !== 'undefined' && P && P.flags && P.flags.reborn) ? REBORN_EXP : 1;
// Round 7: past Base Lv 59 (only a reborn hero gets there: MAXLV_REBORN) each level costs a little more on top of the curve.
const expPast60 = l => l >= 60 ? 1 + (l - 59) * 0.12 : 1;
const expNeed = l => Math.floor((Math.floor(20 * Math.pow(l, 2.2)) + 10) * rebornExpMul() * expPast60(l));
const jexpNeed = l => Math.floor((Math.floor(12 * Math.pow(l, 2.1)) + 10) * rebornExpMul());
const MAXLV = 60;
// Round 7: a reborn hero (P.flags.reborn) climbs on past 60 to MAXLV_REBORN; the endgame (Helheim) is tuned for Base 70-99.
const MAXLV_REBORN = 99;
const maxLv = () => (typeof P !== 'undefined' && P && P.flags && P.flags.reborn) ? MAXLV_REBORN : MAXLV;

/* ---------- Content round 4: named variants ----------
   variant(key, base, overrides) copies a monster and marks it { base, variant: true }. A variant is spawned by a
   quest's `hunt` objective (js/quests.js), never by a map's spawns. In play the monster keeps m.type = base (so it
   uses the base's sprite sheet mob_<base> and card) and m.variant = key; m.d is the variant's data (name, stats,
   drops, abilities). `elite: true` shows the boss bar without the MVP rules; `boss: true` variants (the echoes,
   Garmr, Fenrir Risen) use the MVP rules but never set P.flags.bosses. `tint` / `scaleMul` are read by the
   renderer (named monsters are tinted and scaled; see docs/CONTENT.md, hooks). `inert: true` monsters never move, attack or take damage. */
function variant(key, base, o) {
  const b = MOBS[base], look = b.look ? Object.assign({}, b.look, o.look || {}) : undefined;
  const d = Object.assign({}, b, { shard: undefined, lore: undefined, phase2: undefined, phase2Sub: undefined, outro: undefined, intro: undefined }, o, { base, variant: true, id: key });
  if (look) d.look = look;
  const hb = { blob: 30, grub: 18, hare: 32, wolf: 30, human: 58, ghost: 46, tree: 62, shroom: 32 }[d.spr];
  d.h = hb * (d.look && d.look.scale ? d.look.scale : (d.size || 1));
  MOBS[key] = d; return d;
}
// Rare hunts (side quests): elites with a guaranteed unique drop
variant('poring_king', 'blight_poring', { name: 'The Poring King', title: 'Wearer of the Poring Hat', lvl: 11, hp: 2600, atk: [30, 42], def: 6, mdef: 8, elite: true, aggro: true, sight: 6, size: 1.9, crown: true, col: '#ffb0c8', tint: '#ffd0e0', scaleMul: 1.9, expMul: 6,
  drops: [['poring_hat', 1], ['jellopy', 1], ['orange_potion', .6]], intro: 'A Poring the size of a hay cart, wearing a smaller Poring as a hat. Both of them look at you.' });
variant('old_greyback', 'ash_wolf', { name: 'Old Greyback', title: 'The Wolf Who Came Back', lvl: 22, hp: 11000, atk: [66, 86], def: 16, elite: true, size: 1.6, col: '#b8b4ae', tint: '#c8c4be', scaleMul: 1.6, expMul: 6,
  abil: [{ id: 'leap', cd: 8, r: 2, mul: 1.5, delay: 1.1 }], drops: [['greyback_hood', 1], ['wolf_pelt', 1], ['wolf_claw', 1]],
  intro: 'He is older than Hati’s pack and scarred from ear to tail. He has been killed twice. He came back both times.' });
variant('shellback', 'shell_knight', { name: 'Old Shellback', title: 'Oldest on the Lagoon', lvl: 40, hp: 34000, atk: [150, 190], def: 55, elite: true, size: 3, col: '#a8663a', tint: '#d8a070', scaleMul: 1.4, expMul: 6,
  abil: [{ id: 'slam', cd: 7, r: 2.8, mul: 1.5, delay: 1.2 }], drops: [['shellback_helm', 1], ['hermit_shell', 1], ['rime_essence', 1]],
  intro: 'The helm on its back belonged to a jarl’s grandfather. It has worn three since.' });
variant('amethyst_matriarch', 'crystal_spider', { name: 'The Amethyst Matriarch', title: 'Mother of the Galleries', lvl: 48, hp: 52000, atk: [175, 220], def: 40, elite: true, size: 3, col: '#8a5aba', tint: '#c090ff', scaleMul: 1.4, expMul: 6,
  abil: [{ id: 'rain', cd: 9, n: 4, r: 1.4, mul: 1.2, delay: 1.3 }, { id: 'summon', cd: 16, mob: 'crystal_spider', n: 2, max: 3, shout: 'Children!' }], drops: [['amethyst_diadem', 1], ['amethyst', 1]],
  intro: 'The crystals on her back ring like a struck bell when she moves. She has been growing them for a thousand years.' });
variant('skoll', 'fenrir_whelp', { name: 'Sköll', title: 'The Sun-Chaser', lvl: 60, hp: 110000, atk: [250, 310], def: 40, elite: true, size: 1.9, col: '#3a2a20', eye: '#ffd04a', glow: '#ffb040', tint: '#ffcf80', scaleMul: 1.9, expMul: 8,
  abil: [{ id: 'leap', cd: 7, r: 2.2, mul: 1.7, delay: 1.0 }, { id: 'breath', cd: 10, len: 6, arc: 0.45, rays: 3, mul: 1.8, delay: 1.2, col: '#ffb040', shout: 'The sun!' }],
  drops: [['u_sunfang', 1], ['gleipnir_link', 1], ['honey_mead', 1]],
  intro: 'Hati’s brother. He chased the sun across the sky for ten thousand years, and when it burned he went on running in circles, looking for it.' });
// Act II story monsters
variant('cinder_pretender', 'cinder_thrall', { name: 'The Cinder Pretender', title: 'Who Would Be King', lvl: 50, hp: 60000, atk: [190, 240], def: 36, mdef: 30, boss: true, look: { scale: 1.6, head: 'horned' }, tint: '#ff9a50', expMul: 8,
  abil: [{ id: 'slam', cd: 6, r: 2.6, mul: 1.5, delay: 1.0 }, { id: 'rain', cd: 9, n: 5, r: 1.6, mul: 1.3, delay: 1.4 }, { id: 'summon', cd: 18, mob: 'cinder_thrall', n: 2, max: 3, shout: 'Kneel to ME!' }],
  drops: [['u_cinder_signet', 1], ['cinder_ash', 1], ['cinder_circlet', 1]],
  intro: '“The crown was meant for one of US.” The thrall has hammered a circlet out of the King’s broken throne. “Take it off, corpse, or I take it off with your head.”' });
// Garmr at Helgrind (Act II, act2_10): the same hound as the Helheim MVP (sheet mob_garmr), weaker, still chained to the
// gate. Round 7 made `garmr` the real MVP; this variant keeps Act II's fight (hunt objective, boss rules without the
// slain flag). Saves that fought him before only hold kill counts, so nothing else changes.
variant('garmr_gate', 'garmr', { name: 'Garmr', title: 'Hound of Helgrind', lvl: 58, hp: 120000, atk: [255, 320], def: 42, mdef: 30, chain: 0, respawn: 0, phases: undefined, expMul: 10, scaleMul: 1,
  abil: [{ id: 'leap', cd: 7, r: 2.2, mul: 1.8, delay: 1.0 }, { id: 'breath', cd: 9, len: 6.5, arc: 0.5, rays: 3, mul: 2.0, delay: 1.2, col: '#ff5a3a', shout: 'GRRRH!' }, { id: 'summon', cd: 18, mob: 'skeleton_soldier', n: 2, max: 4, shout: 'The dead!' }],
  drops: [['u_garm_collar', 1], ['bone_shard', 1]],
  intro: 'Chest bloody, chain broken, the hound that bays at the gate of the dead. It has been waiting for someone living to come close enough.' });
variant('fenrir_risen', 'fenrir', { name: 'Fenrir Risen', title: 'Hel’s Brother, Sent Back', lvl: 60, hp: 300000, atk: [300, 380], mdef: 50, boss: true, glow: '#7aff9a', tint: '#9affb0', expMul: 18,
  phase2: 'Fenrir’s borrowed body splits along its seams, and grave-light pours out. Hel is holding him together by hand now.', phase2Sub: 'Hel holds him together',
  drops: [['gleipnir_link', 1], ['aesir_core', 1]],
  intro: '“You killed me.” Fenrir’s new flesh is grey and cold, sewn from a thousand drowned men. “My sister sewed me back together. She says you may keep the needle.”' });
variant('fenrir_spent', 'fenrir', { name: 'Fenrir', title: 'Fallen', lvl: 60, hp: 1, abil: [], inert: true, boss: false, aggro: false, drops: [], expMul: 0 });
// Weekly MVP hunt: echoes of the fallen MVPs, raised again by Hel's open gate (Lv 58-60)
const ECHO = (key, base, name, o) => variant(key, base, Object.assign({ name, title: 'An Echo from Hel’s Gate', lvl: 60, boss: true, tint: '#9affd0', expMul: 12, drops: [['honey_mead', 1], ['ygg_ember', .5]] }, o));
ECHO('echo_hati', 'hati', 'Echo of Hati', { hp: 140000, atk: [250, 320], def: 40, mdef: 35, intro: 'The Moon-Eater, stitched back together with grave-light. The moon in his throat has gone green.' });
ECHO('echo_gaunt', 'sir_gaunt', 'Echo of Sir Gaunt', { hp: 170000, atk: [260, 330], def: 50, mdef: 35, intro: '“Tyr’s gate is open,” the empty armour says. “I failed. I will fail again, forever, unless you stop me.”' });
ECHO('echo_jarl', 'drowned_jarl', 'Echo of the Drowned Jarl', { hp: 190000, atk: [260, 330], def: 45, mdef: 35, intro: 'The Jarl rows up out of the ice again, and his crew rows with him. None of them are breathing.' });
ECHO('echo_crone', 'bog_crone', 'Echo of the Bog Crone', { hp: 200000, atk: [265, 335], def: 45, mdef: 45, intro: '“Soup’s gone cold, dear.” The cauldron walks out of the bog, dripping. “Let’s warm it up.”' });
ECHO('echo_fafnir', 'fafnir', 'Echo of Fafnir', { hp: 220000, atk: [270, 345], def: 55, mdef: 40, intro: 'The hoard stirs. Fafnir’s bones rise out of it, gold still stuck between the ribs.' });
// Round 7: the named draugr of the Helheim side quest ganglati_nameless (elite: boss bar, guaranteed unique drop;
// `useAbil` lets an elite use its abilities, which only bosses do otherwise).
variant('nameless_jarl', 'hel_draugr', { name: 'The Nameless Jarl', title: 'Who Forgot His Name on the Bridge', lvl: 86, hp: 90000, atk: [700, 860], def: 45, elite: true, useAbil: true, tint: '#a8ffd8', scaleMul: 1.4, expMul: 8,
  abil: [{ id: 'slam', cd: 7, r: 2.6, mul: 1.5, delay: 1.1 }, { id: 'lunge', cd: 9, len: 6, w: 1.1, mul: 1.8, delay: 1.0, parry: 2, col: '#8affd0' }],
  drops: [['u_nameless_helm', 1], ['gjoll_ice', 1], ['black_sun_shard', 1]],
  intro: 'A draugr king in a crown of river-ice, standing waist-deep in the ash. He told Móðguðr his name ten thousand years ago, and she forgot it, and so did he. He has been angry about it ever since.' });

// Cycle 9 (world expansion): the caves' mini-bosses. Elites placed by their cave (MAPDEFS[id].elites, spawnAll in
// js/core.js); each comes back 30-50 minutes of play after it falls (P.flags.elites) and always drops its trinket.
variant('den_mother', 'ash_wolf', { name: 'The Den-Mother', title: 'Mother of the Wolf Den', lvl: 15, hp: 4200, atk: [46, 60], def: 10, mdef: 6, elite: true, aggro: true, sight: 7, size: 1.8, col: '#8a8078', tint: '#b0a498', scaleMul: 1.8, expMul: 6,
  abil: [{ id: 'leap', cd: 8, r: 2, mul: 1.4, delay: 1.1 }, { id: 'summon', cd: 18, mob: 'ash_wolf', n: 2, max: 3, shout: 'Awooo!' }], useAbil: true,
  drops: [['u_den_fang', 1], ['wolf_pelt', 1], ['wolf_claw', 1], ['orange_potion', .5]],
  intro: 'The wolf that led the pack out of the Wood the first Ash-winter. She is grey to the eyes, and bigger than a cart.' });
variant('barrow_wight', 'skeleton_soldier', { name: 'Hrothgar Bear-Arm', title: 'The Barrow-Wight', lvl: 25, hp: 15000, atk: [88, 112], def: 24, mdef: 12, elite: true, aggro: true, sight: 7, tint: '#b8c8a0', scaleMul: 1.35, expMul: 6,
  look: { scale: 1.35 }, abil: [{ id: 'slam', cd: 7, r: 2.4, mul: 1.5, delay: 1.2, shout: 'HOLD!' }], useAbil: true,
  drops: [['u_barrow_ring', 1], ['bone_shard', 1], ['rusted_chain', 1]],
  intro: 'The hero of the barrow, still holding the Wood against frost-giants who died a thousand years ago. You look enough like one.' });
variant('frozen_helmsman', 'draugr_fisher', { name: 'The Frozen Helmsman', title: 'Of the Ormsvín', lvl: 40, hp: 36000, atk: [150, 188], def: 34, mdef: 22, elite: true, aggro: true, sight: 8, tint: '#a8d8ff', scaleMul: 1.35, expMul: 6,
  look: { scale: 1.35 }, abil: [{ id: 'wave', cd: 10, n: 3, spread: 0.4, len: 7, r: 1, speed: 6, mul: 1.3, delay: 1.0, col: '#9ad8ff' }], useAbil: true,
  drops: [['u_helmsman_torc', 1], ['draugr_net', 1], ['rime_essence', 1]],
  intro: 'Ormr’s father’s helmsman, still at the steering oar of a ship that is no longer there. He went down to listen to the Jarl sing, and came back singing.' });
variant('grotto_lurker', 'mire_troll', { name: 'The Grotto-Lurker', title: 'Taker of Offerings', lvl: 46, hp: 52000, atk: [170, 214], def: 42, mdef: 14, elite: true, aggro: true, sight: 7, tint: '#8aa870', scaleMul: 1.3, expMul: 6,
  look: { scale: 1.3 }, abil: [{ id: 'slam', cd: 7, r: 2.8, mul: 1.5, delay: 1.2 }, { id: 'curse', cd: 14, r: 1.4, n: 2, mul: 0.8, delay: 1.2, dur: 5, tick: 0.25, slow: 30, col: '#7aff6a' }], useAbil: true,
  drops: [['u_lurker_eye', 1], ['toad_skin', 1], ['bog_pearl', .25]],
  intro: 'A troll that crawled into the grotto to eat what the bog-folk drowned there. It has been eating for three hundred years. It wears the brooches.' });
variant('iron_foreman', 'dwarf_revenant', { name: 'The Iron Foreman', title: 'Who Never Rang the Last Bell', lvl: 51, hp: 64000, atk: [190, 236], def: 40, mdef: 34, elite: true, aggro: true, sight: 8, tint: '#ffc890', scaleMul: 1.35, expMul: 6,
  abil: [{ id: 'rain', cd: 9, n: 4, r: 1.4, mul: 1.2, delay: 1.3, shout: 'Down tools!' }, { id: 'summon', cd: 18, mob: 'dwarf_revenant', n: 2, max: 3 }], useAbil: true,
  drops: [['u_foreman_signet', 1], ['rune_stone', 1], ['deep_ember', .2]],
  intro: 'The foreman of the twelve, still counting the shift. He will not let anyone leave until the tally is right. The tally has not been right for three hundred years.' });
variant('root_gnawer', 'nidhogg_spawn', { name: 'The Root-Gnawer', title: 'Eldest of the Brood', lvl: 88, hp: 140000, atk: [760, 920], def: 44, mdef: 34, elite: true, aggro: true, sight: 8, tint: '#c8e890', scaleMul: 1.4, expMul: 8,
  abil: [{ id: 'breath', cd: 10, len: 6, arc: 0.5, rays: 5, mul: 1.4, delay: 1.1, col: '#9aff6a', zone: { dur: 5, tick: 0.25, slow: 20, r: 1.1, n: 3 } }, { id: 'lunge', cd: 9, len: 6, w: 1.1, mul: 1.8, delay: 1.0, parry: 2, col: '#b8ff8a' }], useAbil: true,
  drops: [['u_gnawer_tooth', 1], ['rot_scale', 1], ['black_sun_shard', .3]],
  intro: 'Níðhöggr’s eldest, patient as a root. It has been gnawing the same root since before the Ash. It is nearly through.' });
