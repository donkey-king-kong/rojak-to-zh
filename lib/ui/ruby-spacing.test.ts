// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { spaceReadings } from "./ruby-spacing";

const TEXT_PX = 20;
const READING_PX = 10;

/** Builds units from [character, reading width in px], with bare text between. */
function build(...parts: ([string, number] | string)[]) {
  const root = document.createElement("span");
  root.style.fontSize = `${TEXT_PX}px`;
  for (const part of parts) {
    if (typeof part === "string") {
      root.append(part);
      continue;
    }
    const [text, readingWidth] = part;
    const unit = document.createElement("span");
    unit.className = "ruby";
    unit.style.fontSize = `${TEXT_PX}px`;
    const reading = document.createElement("span");
    reading.style.fontSize = `${READING_PX}px`;
    unit.append(text, reading);
    unit.getBoundingClientRect = () => ({ width: [...text].length * TEXT_PX }) as DOMRect;
    reading.getBoundingClientRect = () => ({ width: readingWidth }) as DOMRect;
    root.append(unit);
  }
  document.body.append(root);
  return root;
}

/** The margin globals.css makes from the two properties, in px. */
const margins = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(".ruby")].map((unit) => {
    const value = (name: string) => Number(unit.style.getPropertyValue(name) || 0);
    return Math.max(0, value("--need") * READING_PX - value("--have") * TEXT_PX);
  });

describe("spaceReadings", () => {
  const original = Range.prototype.getClientRects;
  afterEach(() => {
    document.body.replaceChildren();
    Range.prototype.getClientRects = original;
  });
  const bareWidth = (width: number) => {
    Range.prototype.getClientRects = vi.fn(() => [{ width }] as unknown as DOMRectList);
  };

  it("adds nothing when a wide reading fits over its narrow neighbour", () => {
    const root = build(["床", 26], ["地", 10]);
    spaceReadings(root);
    expect(margins(root)).toEqual([0, 0]);
  });

  it("adds only what two wide readings need, plus the gap", () => {
    const root = build(["双", 36], ["床", 34], ["一", 6]);
    spaceReadings(root);
    // Centres need (36 + 34) / 2 + 1.6 and have 20.
    expect(margins(root)[0]).toBeCloseTo(16.6, 1);
    expect(margins(root)[1]).toBeCloseTo(1.6, 1);
    expect(margins(root)[2]).toBe(0);
  });

  it("counts both characters of a merged 儿", () => {
    const root = build(["会儿", 30], ["见", 26]);
    spaceReadings(root);
    expect(margins(root)).toEqual([0, 0]);
  });

  it("uses the bare text between two readings as room", () => {
    bareWidth(5);
    const root = build(["双", 36], " ", ["床", 34]);
    spaceReadings(root);
    expect(margins(root)[0]).toBeCloseTo(11.6, 1);
  });

  it("adds nothing before a line break", () => {
    bareWidth(0);
    const root = build(["双", 36], "。\n", ["床", 34]);
    spaceReadings(root);
    expect(margins(root)).toEqual([0, 0]);
  });
});
