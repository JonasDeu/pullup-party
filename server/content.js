// Everything the game says and counts on: the party, colors, outfits, photo missions, the climb,
// awards and the run of show. Change the theme of a party here; the rules live in server/game/.
// The screens get all of this through the state snapshot, so they never need their own copy.

export const PARTY = {
  series: 'VDOP',
  name: 'Revival of the Klimmzug',
  tagline: 'Krampus night at the pull-up bar',
  date: '2026-12-05',
};

// Signature colors. A player's color is what the bar lamp glows while they pull.
export const PALETTE = [
  '#ff2d55', '#ff7a1a', '#ffd23a', '#a6ff3d', '#22e57f', '#22d8ff',
  '#3f7bff', '#8f5bff', '#ff4fd8', '#ff99c2', '#00ffd5', '#f2f2f2',
];

// The outfit of a guest's fighter on the screens. Nobody brings anything: they dress up their
// avatar when they check in (and can change it on their phone). No effect on the game.
// Hats go on the head (one at a time looks best, but nobody stops you).
export const GEAR = [
  { id: 'santa', name: 'Santa hat', icon: '🎅' },
  { id: 'elfhat', name: 'Elf hat', icon: '🧝' },
  { id: 'antlers', name: 'Antlers', icon: '🦌' },
  { id: 'horns', name: 'Devil horns', icon: '😈' },
  { id: 'headband', name: 'Headband', icon: '🎀' },
  { id: 'shades', name: 'Shades', icon: '🕶️' },
  { id: 'sweater', name: 'Ugly sweater', icon: '🧶' },
  { id: 'chain', name: 'Gold chain', icon: '📿' },
  { id: 'cape', name: 'Cape', icon: '🦸' },
  { id: 'sweatband', name: 'Sweatbands', icon: '🎽' },
];
export const GEAR_IDS = new Set(GEAR.map((g) => g.id));

// What a guest is tonight. Pullers are on the Naughty List and in every Everybody Up!. Elves
// do not have to pull at all: they cheer, take the photos and may still do a pull-up or a dead
// hang whenever they like (it counts for the climb and against Krampus).
export const ROLES = ['puller', 'elf'];

// The photo missions: one door of the advent calendar each. The first photo opens the door on
// the TV. Keep them doable in a flat at night, and make some of them about the weaker guests
// shining (boost, redemption).
export const MISSIONS = [
  { id: 'selfie', door: 1, name: 'Bar selfie', hint: 'A selfie with the pull-up bar.' },
  { id: 'hang', door: 2, name: 'Hanging on', hint: 'Someone in a dead hang, holding on for dear life.' },
  { id: 'boost', door: 3, name: 'Helping hand', hint: 'Someone giving a boost to a pull-up.' },
  { id: 'top', door: 4, name: 'Chin over bar', hint: 'Catch someone at the very top of a rep.' },
  { id: 'krampus', door: 5, name: 'Krampus face', hint: 'Your scariest Krampus face.' },
  { id: 'squad', door: 6, name: 'Squad goals', hint: 'Four or more people in one photo.' },
  { id: 'fallen', door: 7, name: 'Fallen angel', hint: 'Someone flat on the floor after a set.' },
  { id: 'tree', door: 8, name: 'Human tree', hint: 'Build a Christmas tree out of people.' },
  { id: 'sack', door: 9, name: 'Redemption', hint: 'Someone climbing out of Krampus\' sack (their pull-up off the Naughty List).' },
  { id: 'cheers', door: 10, name: 'Prost!', hint: 'Cheers! Mugs up, bar in the background.' },
  { id: 'boss', door: 11, name: 'Power Hour', hint: 'Action shot from the fight against Krampus.' },
  { id: 'card', door: 12, name: 'Christmas card', hint: 'Pose like the family on a cheesy Christmas card.' },
];
export const FREE_SHOT = { id: 'free', name: 'Free shot', hint: 'Anything else worth keeping.' };
export const CAM_SHOT = { id: 'cam', name: 'Bar cam', hint: 'Caught on camera at the bar.' };
export const missionById = Object.fromEntries([...MISSIONS, FREE_SHOT, CAM_SHOT].map((m) => [m.id, m]));

// Voted on the phones at the end. 'photo' is Photo of the night (the most liked photos).
export const VOTE_CATEGORIES = [
  { id: 'comeback', name: 'Comeback of the night', q: 'Who surprised you the most tonight?' },
  { id: 'hype', name: 'Hype person', q: 'Who cheered everyone on the loudest?' },
];
export const PHOTO_FINALISTS = 6;

// Counted from the night itself (see server/game/awards.js).
export const COUNTED_AWARDS = [
  { id: 'most', name: 'Most pull-ups', blurb: 'The engine of the night.' },
  { id: 'set', name: 'Biggest set', blurb: 'The most pull-ups in one go.' },
  { id: 'mvp', name: 'Power Hour MVP', blurb: 'Hit Krampus the hardest.' },
  { id: 'hang', name: 'Iron grip', blurb: 'The longest dead hang of the night.' },
  { id: 'photos', name: 'Photo hunter', blurb: 'Opened the most doors of the advent calendar.' },
  { id: 'sack', name: 'Krampus\' favourite', blurb: 'The longest time in the sack. He will miss you.' },
  { id: 'nice', name: 'Never naughty', blurb: 'Never once landed in the sack.' },
];
export const AWARDS_NAME = 'The Krampus Awards';

// The run of show. key: the setting that holds its time (HH:MM, empty = skip).
// Times before noon belong to the night after the party date.
export const PLAN = [
  { id: 'intro', key: 'planIntro', name: 'Intro: Krampus arrives, the rules' },
  { id: 'raid1', key: 'planRaid1', name: 'Everybody Up!', raid: true },
  { id: 'boss', key: 'planBoss', name: 'Power Hour: Krampus' },
  { id: 'hang', key: 'planHang', name: 'Dead hang challenge opens' },
  { id: 'raid2', key: 'planRaid2', name: 'Everybody Up!', raid: true },
  { id: 'voting', key: 'planVoting', name: 'Voting opens' },
  { id: 'raid3', key: 'planRaid3', name: 'Everybody Up! (last call)', raid: true },
  { id: 'awards', key: 'planAwards', name: 'The Krampus Awards, credits' },
  { id: 'end', key: 'planEnd', name: 'The end: the Naughty List stops' },
];

// The one-hour pull-up world records: the ghosts of the Power Hour's bonus stage.
export const WORLD_RECORDS = {
  women: { reps: 881, who: 'Elina Pashalanova', where: 'Sofia', when: 'Jan 2026' },
  men: { reps: 1280, who: 'Milos Blagojevic', where: 'Belgrade', when: 'Apr 2026' },
};

// The climb: every pull-up lifts the party 0.55 m (about one pull-up's height, everyone's
// together). Landmarks on the way are the goals of the night: the TV always shows the next one
// and passing one is a moment on all screens. Close together at the start, then one every
// 50 to 350 pull-ups; the Burj Khalifa (1,506 pull-ups) is the big one, the rest is for a strong
// night. small: only a toast, no show. The drawings are in public/shared/climbart.js.
export const METERS_PER_REP = 0.55;
export const LANDMARKS = [
  { id: 'fridge', name: 'The fridge', m: 1.8, small: true },
  { id: 'giraffe', name: 'A giraffe', m: 5.5, small: true },
  { id: 'gate', name: 'Brandenburg Gate', m: 26 },
  { id: 'xmastree', name: "Dortmund's giant Christmas tree", m: 45 },
  { id: 'pisa', name: 'Leaning Tower of Pisa', m: 56 },
  { id: 'liberty', name: 'Statue of Liberty', m: 93 },
  { id: 'pyramid', name: 'Great Pyramid of Giza', m: 139 },
  { id: 'dom', name: 'Kölner Dom', m: 157 },
  { id: 'maintower', name: 'Main Tower, Frankfurt', m: 200 },
  { id: 'messeturm', name: 'Messeturm, Frankfurt', m: 257 },
  { id: 'eiffel', name: 'Eiffel Tower', m: 330 },
  { id: 'tvtower', name: 'Berlin TV Tower', m: 368 },
  { id: 'empire', name: 'Empire State Building', m: 443 },
  { id: 'skytree', name: 'Tokyo Skytree', m: 634 },
  { id: 'burj', name: 'Burj Khalifa', m: 828 },
  { id: 'elcap', name: 'El Capitan', m: 914 },
  { id: 'angel', name: 'Angel Falls', m: 979 },
  { id: 'vesuvius', name: 'Mount Vesuvius', m: 1281 },
  { id: 'eiger', name: 'Eiger North Face', m: 1800 },
  { id: 'zugspitze', name: 'Zugspitze', m: 2962 },
].map((l) => ({ ...l, reps: Math.ceil(l.m / METERS_PER_REP - 1e-9) }));

// The whole flat celebrates every this many pull-ups.
export const MILESTONE_EVERY = 1000;

// Simple pixel-monster avatar for players without a photo (and for the dry run).
export function identiconSvg(seed, color) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const cells = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    if (rnd() > 0.52 || (y > 1 && y < 6 && x === 3)) { cells.push([x, y], [7 - x, y]); }
  }
  const px = cells.map(([x, y]) => `<rect x="${x + 2}" y="${y + 2}" width="1" height="1"/>`).join('');
  const eyeY = 4 + Math.floor(rnd() * 2);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" shape-rendering="crispEdges">'
    + '<circle cx="6" cy="6" r="5.6" fill="#fff"/><circle cx="6" cy="6" r="5.1" fill="#0c1a16"/>'
    + `<g fill="${color}">${px}</g>`
    + `<rect x="4" y="${eyeY}" width="1" height="1" fill="#fff"/><rect x="7" y="${eyeY}" width="1" height="1" fill="#fff"/>`
    + '</svg>';
}
