import { framePath, isShapedFrame } from "@/lib/frame-shapes";

const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("framePath", () => {
  const area = { x: 10, y: 20, width: 200, height: 200 };

  it("draws a closed heart of curves inside the area", () => {
    const path = framePath("heart", area);
    expect(path.startsWith("M 110 208")).toBe(true); // the point at the bottom middle
    expect(path.match(/C /g)).toHaveLength(6);
    expect(path.endsWith("Z")).toBe(true);
    for (const [index, value] of numbers(path).entries()) {
      if (index % 2 === 0) expect(value).toBeGreaterThanOrEqual(10);
      if (index % 2 === 0) expect(value).toBeLessThanOrEqual(210);
    }
  });

  it("draws a five-pointed star starting at the top", () => {
    const path = framePath("star", area);
    expect(path.match(/L /g)).toHaveLength(9);
    expect(path.startsWith("M 110 28")).toBe(true);
    const ys = numbers(path).filter((_, index) => index % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...ys)).toBeLessThanOrEqual(220);
  });

  it("knows which frames are shapes", () => {
    expect(isShapedFrame("heart")).toBe(true);
    expect(isShapedFrame("star")).toBe(true);
    expect(isShapedFrame("circle")).toBe(false);
  });
});
