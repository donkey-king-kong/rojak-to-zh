/** Clear space between two neighbouring readings, in em of the reading's font. */
const GAP_EM = 0.16;

/**
 * Lets each reading overhang its character, and asks for extra space only where
 * two readings would otherwise touch. The characters keep the spacing they have
 * without pinyin everywhere else.
 *
 * Sets two unitless lengths on each unit, which globals.css turns into a margin:
 * `--need`, the distance the two readings want between their centres (em of the
 * reading), and `--have`, the distance the text already gives (em of the text).
 * Both scale with the font, so a breakpoint needs no new measurement; system
 * fonts vary their tracking a little by size, which the gap absorbs.
 */
export function spaceReadings(root: HTMLElement): void {
  const units = [...root.querySelectorAll<HTMLElement>(".ruby")];
  if (units.length === 0) return;
  const textPx = fontSize(units[0]);
  const readingPx = fontSize(units[0].lastElementChild!);
  if (!textPx || !readingPx) return;

  // Read everything before writing anything, so the page is laid out once.
  const sizes = units.map((unit) => ({
    text: unit.getBoundingClientRect().width / textPx,
    reading: unit.lastElementChild!.getBoundingClientRect().width / readingPx,
    between: widthBetween(unit) / textPx,
  }));

  units.forEach((unit, i) => {
    const next = sizes[i + 1];
    if (!next || !Number.isFinite(sizes[i].between)) return;
    const { text, reading, between } = sizes[i];
    unit.style.setProperty("--need", ((reading + next.reading) / 2 + GAP_EM).toFixed(3));
    unit.style.setProperty("--have", ((text + next.text) / 2 + between).toFixed(3));
  });
}

const fontSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

/** Width of the bare text after a unit; endless when it starts a new line. */
function widthBetween(unit: HTMLElement): number {
  const node = unit.nextSibling;
  if (node?.nodeType !== Node.TEXT_NODE) return 0;
  if (node.textContent!.includes("\n")) return Infinity;
  const range = document.createRange();
  range.selectNodeContents(node);
  return [...range.getClientRects()].reduce((sum, rect) => sum + rect.width, 0);
}
