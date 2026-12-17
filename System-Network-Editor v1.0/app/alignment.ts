import type { Point } from "./network-model";

type Axis = keyof Point;
export type Guide = { axis: Axis; at: number; from: number; to: number };
type Box = { x: number; y: number; width: number; height: number };
function range(box: Box, axis: Axis) {
  const length = axis === "x" ? box.width : box.height;
  return [box[axis], box[axis] + length / 2, box[axis] + length];
}

// All the candidates live in the same unscaled drawing coordinate system.
// Read their bounds once on pointer down, never in the move loop.
export function beginAlignment(
  source: SVGGraphicsElement, zoom: number, show: (guides: Guide[]) => void,
  exclude: Element[] = [source], tip?: Point,
) {
  const viewport = source.closest(".sn-canvas-viewport");
  if (!viewport) return (delta: Point) => delta;
  const box = source.getBBox();
  const startY = tip ? (source as SVGTextElement).y.baseVal.getItem(0).value : 0;
  const candidates = Array.from(viewport.querySelectorAll<SVGGraphicsElement>(
    "text.sn-label,text.sn-system-name,text.sn-realization-label,.sn-example > rect:first-child,.sn-system > .sn-square-bracket,.sn-system > .sn-slanted-branch,.sn-group-hit"
  )).filter(element => !exclude.some(parent => parent.contains(element)))
    .map(element => element.getBBox()).filter(b => b.width && b.height);
  const threshold = 4 / zoom;
  const pad = 10 / zoom;
  return (delta: Point) => {
    const guides: Guide[] = [];
    const shift = { ...delta };
    for (const axis of ["x","y"] as const) {
      const anchors = range(box, axis);
      let distance = threshold;
      let match: { at: number; other: Box } | undefined;
      // A statement can always snap back to the centre of its own arrow tip.
      if (axis === "y" && tip && Math.abs(startY + delta.y - tip.y) <= threshold) {
        shift.y = tip.y - startY;
        match = { at: tip.y, other: { x: tip.x, y: tip.y, width: 0, height: 0 } };
      } else {
        for (const other of candidates) {
          const targets = range(other, axis);
          for (const index of [1,0,2]) {
            const diff = targets[index] - anchors[index] - delta[axis];
            if (Math.abs(diff) >= distance) continue;
            distance = Math.abs(diff);
            shift[axis] = targets[index] - anchors[index];
            match = { at: targets[index], other };
          }
        }
      }
      if (match) {
        const cross = axis === "x" ? "y" : "x";
        const moving = range(box, cross), fixed = range(match.other, cross);
        guides.push({axis, at: match.at, from: Math.min(moving[0] + delta[cross], fixed[0]) - pad,
          to: Math.max(moving[2] + delta[cross], fixed[2]) + pad});
      }
    }
    show(guides);
    return shift;
  };
}
