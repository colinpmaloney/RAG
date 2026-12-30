/** How long the badges take to become dots, before the lines are drawn. */
export const MORPH_MS = 1900;

const FLIGHT_MS = 950;
const STAGGER_MS = 28;
const DOT_SIZE = 6;

/** Move a rank badge onto a dot, shrinking it to `size` on the way. */
function fly(badge: HTMLElement, dot: Element, size: number, delay: number): Animation {
  const from = badge.getBoundingClientRect();
  const to = dot.getBoundingClientRect();
  const x = to.x + to.width / 2 - from.x - from.width / 2;
  const y = to.y + to.height / 2 - from.y - from.height / 2;
  return badge.animate(
    [
      { translate: "0 0", scale: "1 1" },
      {
        translate: `${x}px ${y}px`,
        scale: `${size / from.width} ${size / from.height}`,
        color: "transparent",
      },
    ],
    { duration: FLIGHT_MS, delay, easing: "cubic-bezier(0.6, 0, 0.2, 1)", fill: "both" },
  );
}

/**
 * Fly the rank badges of the search tables to their dots in the chart. Both
 * must be in `plot`. `tableTop` is where the tables were before the chart took
 * their place, so they don't jump. Returns a function that undoes everything.
 */
export function morphToDots(plot: HTMLElement, tableTop: number): () => void {
  const tables = plot.querySelector<HTMLElement>(".searches")!;
  const chart = plot.querySelector("svg")!;
  tables.style.translate = `0 ${tableTop - tables.getBoundingClientRect().top}px`;

  const animations: Animation[] = [];
  const run = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) =>
    animations.push(el.animate(frames, options));
  const appear = (el: Element) =>
    run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 650, fill: "backwards" });

  const badges = new Map(
    [...tables.querySelectorAll<HTMLElement>("[data-dot]")].map((b) => [b.dataset.dot, b]),
  );
  for (const dot of chart.querySelectorAll<SVGElement>("[data-dot]")) {
    const badge = badges.get(dot.dataset.dot);
    if (!badge) {
      appear(dot); // ranked below the top 10, so it wasn't in the table
      continue;
    }
    const delay = 150 + Math.min(Number(badge.textContent), 11) * STAGGER_MS;
    animations.push(fly(badge, dot, DOT_SIZE, delay));
    // The badge stands in for the dot until it has landed.
    run(dot, [{ opacity: 0 }, { opacity: 0 }], { duration: MORPH_MS });
  }
  chart.querySelectorAll(".axis:not([data-off='true']), svg > .column").forEach(appear);

  return () => {
    animations.forEach((a) => a.cancel());
    tables.style.translate = "";
  };
}

/** How long the simple view's badges take to land on the dot field. */
export const FUSE_MS = 1500;

/**
 * The simple view's version: fly every badge in `field` to the dot for the same
 * passage. One found by both searches gets two badges, which land on one dot.
 * Returns a function that undoes everything.
 */
export function fuseIntoDots(field: HTMLElement): () => void {
  const animations: Animation[] = [];
  const badges = [...field.querySelectorAll<HTMLElement>("b[data-dot]")];
  const landing = new Set(badges.map((b) => b.dataset.dot));
  const dots = new Map(
    [...field.querySelectorAll<SVGElement>("circle[data-dot]")].map((d) => [d.dataset.dot, d]),
  );
  for (const badge of badges) {
    const dot = dots.get(badge.dataset.dot);
    if (!dot) continue; // didn't make the shortlist, so it fades with its row
    const size = dot.getBoundingClientRect().width;
    animations.push(fly(badge, dot, size, 150 + Number(badge.textContent) * 70));
  }
  for (const [chunk, dot] of dots) {
    // Dots with a badge wait for it to land. The others light up just after.
    animations.push(
      landing.has(chunk)
        ? dot.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FUSE_MS })
        : dot.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 400,
            delay: FUSE_MS - 300,
            fill: "backwards",
          }),
    );
  }
  return () => animations.forEach((a) => a.cancel());
}
