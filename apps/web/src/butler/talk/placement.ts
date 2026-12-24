/** Where the small star sits, and the frames that carry it there. */
export type Side = "left" | "right";
type Store = Pick<Storage, "getItem" | "setItem">;
export type Box = Pick<DOMRect, "left" | "top" | "width">;

export const GLIDE_MS = 350;
const KEY = "butler.star.side";

export function readSide(store: Store): Side {
  try {
    return store.getItem(KEY) === "left" ? "left" : "right";
  } catch {
    return "right";
  }
}

export function saveSide(store: Store, side: Side): void {
  try {
    store.setItem(KEY, side);
  } catch {
    // Private browsing: the side is just not remembered.
  }
}

export const sideAt = (x: number, width: number): Side => (x < width / 2 ? "left" : "right");

/** Starts the star, already in its new place, where it was before. The origin is its top left. */
export function glideFrom(from: Box, to: Box): Keyframe[] {
  const scale = to.width ? from.width / to.width : 1;
  return [
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})` },
    { transform: "translate(0px, 0px) scale(1)" },
  ];
}
