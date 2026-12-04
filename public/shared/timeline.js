// The intro's scenes and their lengths. The TV plays them (stage.js) and the server's lights
// follow the same list (server/lights.js), so picture, voice and lights stay in step.
// Pure: no DOM, imported by the browser and by Node.

export const INTRO_RULES = 4;
export const RULE_MS = 6500;

export function introTimeline(players) {
  const step = Math.max(250, Math.min(700, 9000 / Math.max(1, players)));
  const scenes = [
    ['dark', 4000],
    ['title', 7000],
    ['revival', 8000],
    ['krampus', 8500],
    ['rules', INTRO_RULES * RULE_MS, { rules: INTRO_RULES }],
    ['fighters', 800 + players * step + 1800, { step }],
    ['powerhour', 8500],
    ['finale', 6000],
  ];
  let at = 0;
  return scenes.map(([id, ms, extra]) => {
    const x = { id, at, ms, ...extra };
    at += ms;
    return x;
  });
}

export function introLength(players) {
  const tl = introTimeline(players);
  return tl.at(-1).at + tl.at(-1).ms;
}
