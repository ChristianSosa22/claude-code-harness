// Draws the state of the page at a time. Each frame is a separate picture, so nothing here may depend on a clock.
(() => {
  const lines = new Map(window.TIMING.map((line) => [line.id, line]));
  const seconds = (cue) => {
    if (cue === 'end') return window.TOTAL + 9;
    const match = cue.match(/^([a-z]\d+)([+-][\d.]+)?$/);
    if (!match || !lines.has(match[1])) throw new Error(`unknown cue "${cue}"`);
    return lines.get(match[1]).start + Number(match[2] ?? 0);
  };
  const ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
  const names = ['from', 'to', 'in', 'out', 'p', 'q'];
  const items = [...document.querySelectorAll(names.map((name) => `[data-${name}]`).join())].map((el) => ({
    el,
    at: Object.fromEntries(names.filter((n) => el.dataset[n]).map((n) => [n, seconds(el.dataset[n])])),
    still: el instanceof SVGElement,
  }));
  const caption = document.getElementById('caption');

  window.render = (t) => {
    for (const { el, at, still } of items) {
      if (at.from !== undefined) {
        const punch = el.classList.contains('punch');
        const on = t >= at.from && t < (at.to ?? Infinity);
        el.style.display = on ? (punch ? 'flex' : 'block') : 'none';
        if (punch) el.style.clipPath = `inset(0 ${100 - 100 * ease((t - at.from) / 0.35)}% 0 0)`;
        continue;
      }
      if (at.p !== undefined) el.style.setProperty('--p', ease((t - at.p) / 0.5));
      if (at.q !== undefined) el.style.setProperty('--q', ease((t - at.q) / 0.5));
      if (at.in === undefined && at.out === undefined) continue;
      const shown = at.in === undefined ? 1 : ease((t - at.in) / 0.4);
      const gone = at.out === undefined ? 0 : ease((t - at.out) / 0.25);
      el.style.opacity = shown * (1 - gone);
      if (!still) el.style.transform = `translateY(${(1 - shown) * 18}px)`;
    }
    const now = window.TIMING.findLast((line) => t >= line.start - 0.1);
    caption.textContent = now?.text ?? '';
  };
  window.render(0);
})();
