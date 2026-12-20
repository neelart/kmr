// Couple Ludo: 2 players at opposite corners, 2 tokens each, on a classic 15x15 board.
// Progress per token: -1 = base, 0..50 = main track, 51..55 = home column, 56 = finished.
export type RC = [number, number];

const seg = (from: RC, dr: number, dc: number, n: number): RC[] =>
  Array.from({ length: n }, (_, i) => [from[0] + dr * i, from[1] + dc * i] as RC);

export const TRACK: RC[] = [
  ...seg([6, 1], 0, 1, 5), ...seg([5, 6], -1, 0, 6), [0, 7], [0, 8],
  ...seg([1, 8], 1, 0, 5), ...seg([6, 9], 0, 1, 6), [7, 14], [8, 14],
  ...seg([8, 13], 0, -1, 5), ...seg([9, 8], 1, 0, 6), [14, 7], [14, 6],
  ...seg([13, 6], -1, 0, 5), ...seg([8, 5], 0, -1, 6), [7, 0], [6, 0],
];

export const HOME_COL: RC[][] = [seg([7, 1], 0, 1, 5), seg([7, 13], 0, -1, 5)];
export const OFFSET = [0, 26];
export const SAFE = new Set([0, 8, 26, 34]);
export const FINISH = 56;

export const globalIndex = (player: number, p: number) => (p >= 0 && p <= 50 ? (OFFSET[player] + p) % 52 : -1);

export const coordFor = (player: number, p: number): RC | null => {
  if (p < 0) return null;
  if (p <= 50) return TRACK[globalIndex(player, p)];
  if (p < FINISH) return HOME_COL[player][p - 51];
  return [7, player === 0 ? 6.6 : 7.4];
};

export const canMove = (p: number, roll: number) => (p === -1 ? roll === 6 : p !== FINISH && p + roll <= FINISH);
