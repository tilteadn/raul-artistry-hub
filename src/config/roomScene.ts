/**
 * Photo used by the store's "En una pared" view: a real room with an empty
 * wall, on which the painting is laid at its true size.
 *
 * To calibrate a new photo, open it in any editor that shows pixel
 * coordinates and note:
 * - pxPerCm: the sofa's width in pixels divided by its real width in cm
 *   (e.g. 760 px for a 220 cm sofa gives 3.45). Measure at the front of the
 *   sofa, the plane closest to the wall, not at a corner seen in perspective.
 * - paintingCenterX / paintingBottomY: where the bottom edge of a painting
 *   would be centred, usually 20–25 cm above the sofa's back.
 * - wall: the free wall area. A painting that would cross these edges does
 *   not fit, and the drawn room (RoomPreview's SVG scene) is used instead.
 *
 * Leave ROOM_SCENE as null to always use the drawn room.
 */
export interface RoomScene {
  /** Path under public/, e.g. "/room/salon.webp". */
  src: string;
  /** Size of that file, in pixels. */
  width: number;
  height: number;
  pxPerCm: number;
  paintingCenterX: number;
  paintingBottomY: number;
  wall: { left: number; top: number; right: number };
  /** What gives the scale, for the caption: "un sofá de 2,2 m". */
  reference: string;
}

// public/room/salon.webp, measured on the photo: sofa from x 114 to 1023
// (909 px), back cushions at y 881, seat at y 997, floor at y 1133. A 2.8 m
// sofa gives a 42 cm seat and a 78 cm back, which is what a sofa like this
// really measures; at 2.2 m the seat would be a toy-like 33 cm.
// The lamp's shade reaches x 185, so the wall used starts just after it.
export const ROOM_SCENE: RoomScene | null = {
  src: "/room/salon.webp",
  width: 1086,
  height: 1448,
  pxPerCm: 909 / 280,
  paintingCenterX: 568,
  // 22 cm above the back cushions.
  paintingBottomY: 881 - 22 * (909 / 280),
  wall: { left: 195, top: 30, right: 1070 },
  reference: "un sofá de 2,8 m",
};
