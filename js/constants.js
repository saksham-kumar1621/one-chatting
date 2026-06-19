// ============================================================
// ONE CHATTING — Constants
// All immutable data: name pools, room chars, avatar palette,
// reaction emojis.  No imports needed — pure data.
// ============================================================

export const ADJ = [
  'Swift','Cosmic','Neon','Silent','Bold','Lunar','Glitch',
  'Pixel','Wandering','Frosty','Stealth','Aurora','Blazing','Crimson','Drifting',
];
export const NOUN = [
  'Panda','Comet','Shark','Phoenix','Ghost','Sparrow','Titan',
  'Echo','Fox','Storm','Cipher','Raven','Nova','Lynx','Haze',
];
export const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, no 1/I

// [foreground, background-dark] pairs for avatar circles
export const AVATAR_COLORS = [
  ['#a78bfa','#2e1065'],  // violet  (primary)
  ['#06b6d4','#0a3d4d'],  // cyan
  ['#3b82f6','#0a2040'],  // blue
  ['#f43f5e','#4c0519'],  // rose
  ['#f59e0b','#3d1f00'],  // amber
  ['#10b981','#052e16'],  // emerald
  ['#e879f9','#4a044e'],  // fuchsia
  ['#0ea5e9','#082f49'],  // sky
  ['#818cf8','#1e1b4b'],  // indigo-light
];

export const REACTION_EMOJIS = ['👍','❤️','😂','😮','😢','🔥'];
