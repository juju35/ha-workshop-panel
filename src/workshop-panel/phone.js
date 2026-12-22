// ── Phones: the header ──
// Home Assistant keeps a panel clear of the screen's edges (the status bar, a camera or a status capsule at the side) by
// padding around it. The panel, which scrolls itself, is drawn up to the edges all the same, its content staying clear: the padding is measured on the element around the panel and handed to the styles as `--ph-t`, `--ph-r`
// and `--ph-l` (0 where there is none). With `phone_header: tall`, a panel under 600 px gets a 118 px header, the scene
// under the title and the buttons (`ph-tall` on the panel).
export const workshopPhone = (host, choice) => {
  const around = host.parentElement;
  const style = around && typeof getComputedStyle === "function" ? getComputedStyle(around) : null;
  const px = (side) => Math.max(0, Math.round(Number.parseFloat(style?.[`padding${side}`]) || 0));
  // Not laid out yet (its first render): the page's width, until the next measure
  const width = host.clientWidth || globalThis.innerWidth || 0;
  for (const [name, side] of [["t", "Top"], ["r", "Right"], ["l", "Left"]]) host.style?.setProperty?.(`--ph-${name}`, `${px(side)}px`);
  host.toggleAttribute?.("ph-tall", choice === "tall" && width > 0 && width < 600);
};

/** Keeps the header measured: when the panel comes in, when the window changes, and on `_phone()` after a new setting. */
export const workshopPhoneWatch = (Panel, choice) => {
  const { connectedCallback, disconnectedCallback } = Panel.prototype;
  Panel.prototype._phone = function () {
    workshopPhone(this, choice(this));
  };
  Panel.prototype.connectedCallback = function (...args) {
    this._onPhone ??= () => this._phone();
    globalThis.addEventListener?.("resize", this._onPhone);
    this._phone();
    return connectedCallback?.apply(this, args);
  };
  Panel.prototype.disconnectedCallback = function (...args) {
    globalThis.removeEventListener?.("resize", this._onPhone);
    return disconnectedCallback?.apply(this, args);
  };
};

export const WORKSHOP_PHONE_CSS = `
:host { margin: calc(-1 * var(--ph-t,0px)) calc(-1 * var(--ph-r,0px)) 0 calc(-1 * var(--ph-l,0px)); height: calc(100% + var(--ph-t,0px)); }
.tabs { padding-inline: 0; border-inline: 0 solid transparent; border-left-width: calc(24px + var(--ph-l,0px)); border-right-width: calc(24px + var(--ph-r,0px)); }
main { padding-left: calc(20px + var(--ph-l,0px)); padding-right: calc(20px + var(--ph-r,0px)); }
.hdr { height: calc(90px + var(--ph-t,0px)); }
.hdr .scene { top: auto; bottom: 0; }
.hdr .bar-content { margin-top: var(--ph-t,0px); margin-inline: var(--ph-l,0px) var(--ph-r,0px); }
/* The compact bar, folded: under the status bar too, its height taken back over the header */
.compact { height: calc(56px + var(--ph-t,0px)); padding-top: var(--ph-t,0px); padding-left: calc(24px + var(--ph-l,0px)); padding-right: calc(24px + var(--ph-r,0px)); }
.hdr ~ .compact { margin-top: calc(-56px - var(--ph-t,0px)); }
@media (max-width: 600px) { .tabs { border-left-width: calc(12px + var(--ph-l,0px)); border-right-width: calc(12px + var(--ph-r,0px)); }
  main { padding-left: calc(12px + var(--ph-l,0px)); padding-right: calc(12px + var(--ph-r,0px)); }
  .compact { padding-left: calc(12px + var(--ph-l,0px)); padding-right: calc(12px + var(--ph-r,0px)); }
  .hdr .titles { flex: 1 1 0; } .hdr .bar-content > .grow { display: none; } .hdr .sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .hdr .title-row { min-width: 0; } .hdr h1 { font-size: 19px; min-width: 0; overflow: hidden; text-overflow: ellipsis; } .hdr .chips { flex-wrap: nowrap; } .hdr .pill ~ .sub { display: none; } }
:host([ph-tall]) .hdr { height: calc(118px + var(--ph-t,0px)); }
:host([ph-tall]) .hdr .bar-content { height: 66px; }
:host([ph-tall]) .hdr .scene { height: 63px; }
`;
