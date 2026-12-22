// ── Illustrated top bar: the scene of the open tab (header-scenes.js), framed for the panel's width ──
import { hsGradient, hsId, hsRect, hsReset } from "./header-parts.js";
import { HS_SCENES } from "./header-scenes.js";

/** The wall's colour behind the bar's text and above the scene. */
export const wsHeaderWall = (tab, night) => (HS_SCENES[tab] || HS_SCENES.workshop).wall[night ? 1 : 0][0];

/**
 * `data`: the view, the machines shown (`machines`) and all of them (`all`), the texts (`tr`), numbers (`num`), `locale` and time `zone`.
 * `textEnd`: where the title and the machines' chips end; `tall`: the scene of the phones' tall header, under the title, at 70 %;
 * `side`: the room kept at its right.
 */
export const wsHeaderScene = (tab, data, night, width = 1280, { tall = false, side = 0, textEnd = 460 } = {}) => {
  hsReset();
  const scene = HS_SCENES[tab] || HS_SCENES.workshop;
  const n = night ? 1 : 0;
  const W = Math.max(320, Math.round(tall ? width / 0.7 : width));
  const phone = W < 600 && !tall;
  // The scene's own space ends at 1100, the bar's right edge: only its left edge depends on the width. Without the round
  // button in front of it, a tall header is framed closer.
  const right = tall ? 1052 + side / 0.7 : phone ? scene.phone + 360 + side : 1100 + side;
  const x = Math.round(right - W);
  const min = phone ? right - 190 : tall ? x + 8 : x + Math.round(textEnd) + 16;
  const wall = hsGradient(...scene.wall[n], (f) => hsRect(x, 0, W, 80, f));
  const floor = hsRect(x, 80, W, 10, scene.floor[n]) + hsRect(x, 80, W, 1.2, night ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.7)");
  let veil = "";
  if (phone) {
    // The title is over the scene: it fades in after it
    const end = Math.min(W - 176, Math.max(170, textEnd));
    const fade = (y, h, color) => {
      const id = hsId();
      return `<defs><linearGradient id="${id}"><stop offset="${(end / (end + 76)).toFixed(3)}" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${hsRect(x, y, end + 76, h, `url(#${id})`)}`;
    };
    veil = fade(0, 80, scene.wall[n][0]) + fade(80, 10, scene.floor[n]);
  }
  return `<svg class="scene" aria-hidden="true" width="100%" height="${tall ? 63 : 90}" viewBox="${x} 0 ${W} 90" preserveAspectRatio="xMaxYMax slice">${wall}${floor}${scene.draw({ ...data, night, min: Math.min(min, 1000) })}${veil}</svg>`;
};
