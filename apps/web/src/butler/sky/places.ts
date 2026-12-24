/** Where the one star goes. A place is x and y from the canvas's middle, as parts of it, and a size. */
export type Place = [number, number, number];
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A seat this wide, on a screen this narrow, holds the star at full size. */
const FULL = 300 / 390;

export function placeOf(seat: Box, canvas: Box): Place {
  return [
    (seat.left + seat.width / 2 - canvas.left) / canvas.width - 0.5,
    (seat.top + seat.height / 2 - canvas.top) / canvas.height - 0.5,
    seat.width / (FULL * Math.min(canvas.width, canvas.height)),
  ];
}

/** The small star at the top right, for a page that has no seat of its own. */
export const cornerSeat = (canvas: Box, top: number): Box => ({ left: canvas.left + canvas.width - 120, top, width: 80, height: 80 });

/** Today, Tasks, Chat, More: used while a finger is between two pages and only one is drawn. */
const PLACES: Place[] = [
  [0, -0.091, 1],
  [0.3, -0.392, 0.27],
  [0.3, -0.392, 0.27],
  [0, -0.225, 0.58],
];

export function dragPlace(pos: number): Place {
  const p = Math.max(-0.25, Math.min(3.25, pos));
  const i = Math.max(0, Math.min(2, Math.floor(p)));
  const f = Math.max(0, Math.min(1, p - i));
  const e = f * f * (3 - 2 * f);
  const a = PLACES[i]!;
  const b = PLACES[i + 1]!;
  const at: Place = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  // Between Tasks and Chat, both small and at the right, the star dips out and back.
  if (i === 1) {
    at[0] -= Math.sin(f * Math.PI) * 0.1;
    at[2] += Math.sin(f * Math.PI) * 0.12;
  }
  return at;
}
