/**
 * The shaped sticker frames unlocked by invite rewards, as SVG paths for Skia to clip with. Pure math in a unit
 * square, scaled into the frame's area, so the same shape is drawn on screen and in the exported sticker.
 */

type Area = { x: number; y: number; width: number; height: number };

const round = (value: number) => Math.round(value * 100) / 100;

/** A heart filling the unit square: two lobes on top meeting in a point at the bottom. */
const HEART: [number, number][][] = [
  [[0.5, 0.94]],
  [[0.2, 0.74], [0, 0.54], [0, 0.31]],
  [[0, 0.13], [0.14, 0.02], [0.3, 0.02]],
  [[0.4, 0.02], [0.47, 0.08], [0.5, 0.16]],
  [[0.53, 0.08], [0.6, 0.02], [0.7, 0.02]],
  [[0.86, 0.02], [1, 0.13], [1, 0.31]],
  [[1, 0.54], [0.8, 0.74], [0.5, 0.94]],
];

/** Five points, a fat middle so a face still fits inside. */
function starPoints(): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.5 : 0.25;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push([0.5 + radius * Math.cos(angle), 0.54 + radius * Math.sin(angle)]);
  }
  return points;
}

export type ShapedFrame = "heart" | "star";

export function framePath(frame: ShapedFrame, area: Area) {
  const at = ([u, v]: [number, number]) => `${round(area.x + u * area.width)} ${round(area.y + v * area.height)}`;
  if (frame === "heart") {
    const [[start], ...curves] = HEART;
    return `M ${at(start)} ${curves.map((curve) => `C ${curve.map(at).join(", ")}`).join(" ")} Z`;
  }
  const [first, ...rest] = starPoints();
  return `M ${at(first)} ${rest.map((point) => `L ${at(point)}`).join(" ")} Z`;
}

export const isShapedFrame = (frame: string): frame is ShapedFrame => frame === "heart" || frame === "star";
