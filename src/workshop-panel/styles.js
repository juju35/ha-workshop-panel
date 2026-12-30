// ── Styles: the ha-* charter — calm tiles (10 px), state colours, outlined buttons, « Scène vivante » contrast ──
export const WS_STYLES = `
:host { display: block; height: 100%; overflow-y: auto; background: transparent; color: var(--primary-text-color);
  font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif);
  --ws-accent: #2f7d73; --ws-card: var(--ha-card-background, var(--card-background-color, #fff));
  --ws-tile: color-mix(in srgb, var(--primary-text-color) 5%, var(--ws-card)); --ws-line: color-mix(in srgb, var(--ws-accent) 14%, var(--divider-color, #e5e7eb));
  --ws-outline: color-mix(in srgb, var(--primary-text-color) 18%, transparent);
  --ok: var(--success-color, #16a34a); --warn: var(--warning-color, #d97706); --info: #2563eb; --bad: var(--error-color, #dc2626); --idle: #6b7280; --violet: #7c3aed; }
* { box-sizing: border-box; }
h1 { margin: 0; font-size: 22px; font-weight: 700; color: inherit; white-space: nowrap; }
h2 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
h3 { margin: 14px 0 6px; font-size: 14px; font-weight: 600; }
button { font: inherit; color: inherit; }
:is(button, a, input, select, summary):focus-visible { outline: 2px solid var(--ws-accent); outline-offset: 2px; }
.kpi strong, .kicon, .tile strong, .progress strong, .cend, .num, .chip, .curve-now, .curve-range, .jobs td, .erow time { font-variant-numeric: tabular-nums; }
.lbl { font-size: 13px; color: var(--secondary-text-color); }
.small { font-size: 12px; }
.grow { flex: 1 1 auto; min-width: 0; } .grow2 { flex: 2 1 220px; min-width: 0; }
.row { display: flex; align-items: center; gap: 8px; } .row.wrap { flex-wrap: wrap; } .row.end { justify-content: flex-end; margin-top: 10px; }
.center { text-align: center; }
/* Top bar: illustrated scene (90 px), text tabs, and the compact sticky bar shown once the page scrolls */
/* Keep the compact bar over the header, never over the first row of controls. */
.top { display: contents; }
/* Dark text on the light scenes of the day, light text on those of the night */
.hdr { --hd-ink: #1f2328; --hd-soft: #48545e; --hd-chip: rgba(255,255,255,.92); --hd-edge: #cfd8dd; --hd-icon: #2f7d73; position: relative; height: 90px; overflow: hidden; color: var(--hd-ink); }
.hdr.night { --hd-ink: #fff; --hd-soft: #d5e0e6; --hd-chip: rgba(8,16,22,.62); --hd-edge: rgba(255,255,255,.28); --hd-icon: #fbbf24; }
.scene { position: absolute; inset: 0; }
.bar-content { position: relative; height: 78px; display: flex; align-items: center; gap: 14px; padding: 0 24px; }
.menu { color: inherit; --mdc-icon-button-size: 40px; margin-left: -8px; }
.icon { position: relative; width: 40px; height: 40px; border-radius: 50%; background: var(--hd-chip); color: var(--hd-icon); display: flex; align-items: center; justify-content: center; flex: none; }
.compact .icon { width: 36px; height: 36px; background: color-mix(in srgb, var(--ws-accent) 14%, transparent); color: var(--ws-accent); }
.compact .icon-dot { border-color: var(--ws-card); }
.icon-dot { position: absolute; right: -1px; bottom: -1px; width: 11px; height: 11px; border-radius: 50%; border: 2px solid #fff; background: var(--c); }
.night .icon-dot { border-color: #10181e; }
.titles { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.title-row { display: flex; align-items: center; gap: 10px; }
.sub { color: var(--hd-soft); font-size: 13px; letter-spacing: .04em; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.chip { display: inline-flex; align-items: center; gap: 6px; background: var(--hd-chip); border-radius: 999px; padding: 4px 10px; font-size: 12px; color: var(--hd-ink); white-space: nowrap; }
.chip span:last-child { color: var(--hd-soft); }
.round { position: relative; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--hd-edge); background: var(--hd-chip); color: var(--hd-ink); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.round:hover { border-color: var(--ws-accent); }
.count { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; border-radius: 9px; background: var(--bad); color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; padding: 0 4px; }
.tabs { background: var(--ws-card); display: flex; gap: 28px; padding: 0 24px; border-bottom: 1px solid var(--divider-color, #e5e7eb); overflow-x: auto; }
.tabs a { padding: 12px 2px; display: inline-flex; gap: 8px; align-items: center; text-decoration: none; font-size: 15px; font-weight: 500; color: var(--secondary-text-color); border-bottom: 3px solid transparent; white-space: nowrap; transition: color .15s ease, border-color .15s ease; }
.tabs a:hover:not(.active) { color: var(--primary-text-color); border-bottom-color: var(--ws-line); }
.tabs a.active { color: var(--ws-accent); font-weight: 600; border-bottom-color: var(--ws-accent); }
.compact { position: sticky; top: 0; z-index: 4; height: 56px; display: flex; align-items: center; gap: 12px; padding: 0 24px; background: var(--ws-card); border-bottom: 1px solid var(--divider-color, #e5e7eb); box-shadow: 0 4px 14px rgba(15,23,42,.08); visibility: hidden; opacity: 0; transition: opacity .15s ease; }
.hdr ~ .compact { margin-top: -56px; }
.compact.shown { visibility: visible; opacity: 1; }
.compact .menu { color: var(--primary-text-color); }
.ctitle { font-size: 17px; }
.pills { display: flex; gap: 6px; }
.pill-tab { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); border: 1px solid var(--ws-outline); }
.pill-tab.active { background: color-mix(in srgb, var(--ws-accent) 16%, transparent); color: var(--ws-accent); border-color: transparent; }
/* Content */
main { max-width: 1240px; margin: 0 auto; padding: 20px; display: flex; flex-direction: column; gap: 16px; }
.card { background: var(--ws-card); border-radius: 10px; padding: 14px 16px; box-shadow: 0 2px 6px rgba(15,23,42,.06), 0 10px 28px rgba(15,23,42,.08); }
.card.flat { padding: 0; overflow: hidden; }
.empty-state { padding: 40px 20px; text-align: center; color: var(--secondary-text-color); }
.pill { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; white-space: nowrap; background: color-mix(in srgb, var(--c) 15%, transparent); color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); }
.bar-content .pill { background: color-mix(in srgb, var(--c) 16%, #fff); color: color-mix(in srgb, var(--c) 62%, #000); }
.night .bar-content .pill { background: color-mix(in srgb, var(--c) 42%, #10181e); color: #fff; }
.ok { --c: var(--ok); } .warn { --c: var(--warn); } .info { --c: var(--info); } .bad { --c: var(--bad); } .idle { --c: var(--idle); } .violet { --c: var(--violet); }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--c); flex: none; display: inline-block; }
.st { font-size: 13px; font-weight: 600; color: color-mix(in srgb, var(--c) 70%, var(--primary-text-color)); }
.btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--ws-outline); background: transparent; border-radius: 999px; padding: 8px 14px; font-size: 14px; font-weight: 600; cursor: pointer; }
.btn:hover { background: color-mix(in srgb, var(--ws-accent) 8%, transparent); border-color: color-mix(in srgb, var(--ws-accent) 40%, transparent); }
.btn.on, .btn.primary { border-color: color-mix(in srgb, var(--ws-accent) 60%, transparent); color: color-mix(in srgb, var(--ws-accent) 70%, var(--primary-text-color)); }
.btn.danger { color: var(--bad); }
.btn.small { padding: 6px 12px; font-size: 13px; }
.btn.ghost { border-color: transparent; }
.fpill { border: 1px solid var(--ws-outline); background: transparent; border-radius: 999px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
.fpill.on { background: color-mix(in srgb, var(--ws-accent) 16%, transparent); border-color: color-mix(in srgb, var(--ws-accent) 50%, transparent); color: color-mix(in srgb, var(--ws-accent) 70%, var(--primary-text-color)); font-weight: 600; }
.bar { height: 6px; background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); border-radius: 3px; overflow: hidden; }
.bar > div, .bar > span { display: block; height: 100%; background: var(--ws-accent); border-radius: 3px; }
.bar.big { height: 8px; flex: 1; }
.bar .low, .bar .bad { background: var(--bad); } .bar .warn { background: var(--warn); } .bar .ok { background: var(--ws-accent); }
/* One line from 600 px of strip, whatever the sidebar takes; two per line under that */
.kpis { display: flex; flex-wrap: wrap; padding: 4px; }
.kpi { flex: 1 1 clamp(20%, (600px - 100%) * 999, 40%); min-width: 0; display: flex; gap: 8px; align-items: center; justify-content: center; padding: 6px; border-radius: 8px; }
button.kpi { border: 0; background: transparent; cursor: pointer; transition: background-color .15s ease; }
button.kpi:hover { background: var(--ws-tile); }
.kpi strong { font-size: 18px; }
.kicon { flex: none; width: 28px; height: 28px; font-size: 14px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--c) 15%, transparent); color: var(--c); font-weight: 700; }
.alerts { display: flex; flex-direction: column; gap: 6px; padding: 0; background: transparent; border: 0; }
.alert-row { display: flex; gap: 10px; align-items: center; border: 1px solid color-mix(in srgb, var(--c) 32%, transparent); border-left: 3px solid var(--c); border-radius: 10px; background: color-mix(in srgb, var(--c) 9%, var(--ws-card)); text-align: left; padding: 10px 12px; cursor: pointer; font-size: 14px; color: color-mix(in srgb, var(--c) 45%, var(--primary-text-color)); transition: background-color .15s ease; }
.alert-row:hover { background: color-mix(in srgb, var(--c) 15%, var(--ws-card)); }
.bench-wrap { position: relative; }
.bench-wrap::after { content: ""; position: absolute; top: 0; right: 0; bottom: 4px; width: 18px; pointer-events: none; background: linear-gradient(to right, transparent, var(--ws-card)); }
.bench { overflow-x: auto; padding: 2px 16px 4px 2px; display: flex; gap: 20px; }
.group { display: flex; flex-direction: column; gap: 6px; }
.glabel { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--secondary-text-color); }
.glabel.pad { padding: 10px 12px 2px; }
.stations { display: flex; gap: 8px; }
.station { width: 168px; flex: none; border: 0; text-align: left; cursor: pointer; border-radius: 10px; background: var(--ws-tile); padding: 10px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; transition: background-color .15s ease, box-shadow .15s ease; }
.station:hover:not(.sel) { background: color-mix(in srgb, var(--ws-accent) 7%, var(--ws-tile)); }
.station.sel { outline: 2px solid var(--ws-accent); background: var(--ws-card); box-shadow: 0 2px 10px rgba(15,23,42,.08); }
.srow { display: flex; justify-content: space-between; align-items: flex-start; }
.full { display: flex; flex-wrap: wrap; border-radius: 10px; overflow: hidden; background: var(--ws-card); }
.media { flex: 1 1 clamp(280px, 38%, 430px); position: relative; min-height: 168px; background: #1f2937; display: flex; align-items: center; justify-content: center; overflow: hidden; }
/* A camera or the model's picture is drawn large, in 16:9: about 60 % of the card with the readings at its side, the whole
   width above them when they would be under 400 px. The height comes from ::before: WebKit gives an aspect-ratio the height
   of the width before it grows. */
.pictured .media { flex: 1 1 58%; }
.pictured .media::before { content: ""; padding-top: 56.25%; }
.pictured .full-body { flex-basis: 400px; flex-grow: 1; }
.media .cam.model { object-fit: contain; }
.media slot { position: absolute; inset: 0; display: grid; align-items: center; }
.media ::slotted(*) { width: 100%; --ha-card-border-width: 0; --ha-card-border-radius: 0; }
.media .seg { z-index: 1; }
.media .cam { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.media .art { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; background: #f1ece4; }
:host(.night) .media .art { background: #2a2a33; }
.seg { width: max-content; position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); display: flex; background: rgba(17,24,39,.55); border-radius: 999px; padding: 4px; gap: 4px; }
.seg button { border: 0; border-radius: 999px; padding: 7px 14px; font-size: 13px; font-weight: 600; background: transparent; color: #e5e7eb; cursor: pointer; white-space: nowrap; }
.seg button.on { background: rgba(255,255,255,.18); color: #fff; }
.full-body { flex: 999 1 390px; min-width: 0; padding: 12px; display: flex; flex-direction: column; gap: 8px; overflow-wrap: anywhere; }
.tools, .heads { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.rack { flex: 1 0 100%; min-width: 0; padding: 8px 12px; border-top: 1px solid var(--ws-line); }
.heads { margin-top: 8px; grid-template-columns: repeat(auto-fit, minmax(min(138px, 100%), 1fr)); }
.tool { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.tool.active { box-shadow: inset 3px 0 var(--ws-accent); background: color-mix(in srgb, var(--ws-accent) 10%, var(--ws-card)); }
.full .tiles { grid-template-columns: repeat(auto-fit, minmax(min(104px, 100%), 1fr)); gap: 6px; }
.full .tiles:empty, .units:empty { display: none; }
.full .tile { font-size: 14px; padding: 7px 10px; }
.full .lbl { font-size: 12px; }
.mname { font-size: 17px; }
.job { font-size: 15px; font-weight: 600; }
.err { display: flex; gap: 8px; align-items: center; color: var(--bad); font-size: 14px; }
.progress { display: flex; gap: 12px; align-items: center; }
.progress strong { color: var(--ws-accent); }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.tiles.six { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
.tile { background: var(--ws-tile); border-radius: 10px; padding: 10px 12px; }
.tile .big { font-size: 20px; }
.tile.wide { grid-column: span 2; } .tile .left { font-weight: 500; white-space: nowrap; }
.about, .section-head { margin-bottom: 10px; } .section-head h2 { margin: 0; } .err + .tiles { margin-top: 10px; }
.crow { width: 100%; border: 0; cursor: pointer; text-align: left; background: var(--ws-tile); border-radius: 10px; padding: 10px 14px; display: flex; align-items: center; gap: 14px; font-size: 14px; flex-wrap: wrap; margin-top: 8px; transition: background-color .15s ease; }
.crow:hover { background: color-mix(in srgb, var(--ws-accent) 8%, var(--ws-tile)); }
.cname { min-width: 160px; } .cjob { flex: 1 1 200px; } .cbar { flex: 1 1 160px; display: flex; align-items: center; gap: 8px; } .cbar .bar { flex: 1; } .cend { width: 56px; text-align: right; }
.scrollx { overflow-x: auto; }
.timeline { min-width: 720px; --ws-lane: 140px; }
.hours { position: relative; height: 22px; margin-left: var(--ws-lane); }
.hours span { position: absolute; transform: translateX(-50%); font-size: 12px; color: var(--secondary-text-color); }
.lanes { position: relative; }
.lane { display: flex; border-top: 1px solid var(--ws-line); }
/* The names stay at the left while the hours scroll */
.lname { position: sticky; left: 0; z-index: 1; background: var(--ws-card); width: var(--ws-lane); flex: none; padding: 10px 6px 10px 0; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ltrack { position: relative; flex: 1; height: 40px; }
.blk { position: absolute; top: 5px; bottom: 5px; border-radius: 7px; font-size: 12px; font-weight: 600; padding: 0 8px; display: flex; align-items: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: color-mix(in srgb, var(--c) 18%, transparent); color: color-mix(in srgb, var(--c) 60%, var(--primary-text-color)); }
.blk.ok { background: var(--ws-accent); color: #fff; }
.now-future { position: absolute; top: 0; bottom: 0; right: 0; background: color-mix(in srgb, var(--primary-text-color) 4%, transparent); pointer-events: none; }
.nowline { position: absolute; top: 0; bottom: 0; width: 2px; background: #c2410c; }
.nowline::before { content: ""; position: absolute; top: -4px; left: -3px; width: 8px; height: 8px; border-radius: 50%; background: #c2410c; }
.loaded { display: flex; flex-direction: column; gap: 10px; }
.units { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, max(340px, 45%)), 1fr)); gap: 10px; align-items: start; }
.unit { min-width: 0; padding: 0; overflow: hidden; }
.uhead { display: flex; align-items: center; gap: 6px; padding: 8px 10px; background: var(--ws-tile); font-size: 14px; }
.uhead strong { flex-shrink: 0; max-width: 45%; overflow-wrap: anywhere; }
.env { text-align: right; font-size: 12px; }
.slot { display: flex; gap: 7px; align-items: center; padding: 5px 10px; border-top: 1px solid var(--ws-line); font-size: 13px; overflow-wrap: anywhere; }
.slot .lbl { font-size: 12px; }
.slot .sbar { width: 14%; }
.slot .num { flex: none; width: 88px; }
.low-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 8px; padding: 10px; }
.low-item { display: flex; align-items: center; gap: 10px; background: var(--ws-tile); border-radius: 8px; padding: 8px 10px; min-width: 0; font-size: 13px; }
.low-item .grow { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.low-item .num { flex: none; width: auto; font-weight: 600; color: var(--bad); }
.loaded h2 { margin: 0; }
.slot.active { background: color-mix(in srgb, var(--ws-accent) 12%, transparent); box-shadow: inset 3px 0 0 var(--ws-accent); }
.idx { width: 14px; } .sbar { width: 90px; } .num { width: 96px; text-align: right; }
.inuse { font-size: 12px; color: var(--ws-accent); font-weight: 600; }
.split { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.side { flex: 1 1 260px; padding: 8px; }
.detail { flex: 999 1 620px; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.li { width: 100%; border: 0; text-align: left; cursor: pointer; background: transparent; display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-radius: 8px; transition: background-color .15s ease; }
.li:hover:not(.sel) { background: var(--ws-tile); }
.li strong { display: block; font-size: 14px; }
.li.sel { background: color-mix(in srgb, var(--ws-accent) 12%, transparent); box-shadow: inset 3px 0 0 var(--ws-accent); }
.erows { display: flex; flex-direction: column; }
.erow { display: flex; gap: 12px; align-items: center; padding: 6px 0; border-top: 1px solid var(--ws-line); }
.filters { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
label { display: flex; flex-direction: column; gap: 4px; flex: 1 1 160px; }
label.inline { flex: none; flex-direction: row; align-items: center; gap: 6px; }
input, select { font: inherit; font-size: 14px; padding: 8px 10px; border: 1px solid var(--ws-outline); border-radius: 8px; background: var(--ws-card); color: var(--primary-text-color); min-width: 0; }
input.switch { appearance: none; width: 40px; height: 22px; padding: 0; border-radius: 11px; background: color-mix(in srgb, var(--primary-text-color) 25%, transparent); border: 0; position: relative; cursor: pointer; flex: none; }
input.switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: left .15s ease; }
input.switch:checked { background: var(--ws-accent); } input.switch:checked::after { left: 20px; }
.trow { flex-direction: row; align-items: center; gap: 12px; padding: 9px 0; border-top: 1px solid var(--ws-line); }
.trow .lbl { display: block; }
.dots { display: flex; gap: 8px; flex-wrap: wrap; }
.cdot { width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--ws-outline); padding: 0; cursor: pointer; }
.cdot.on { outline: 2px solid var(--ws-accent); outline-offset: 2px; }
.spools { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.spool { display: flex; gap: 12px; align-items: center; }
.spool .grow { display: flex; flex-direction: column; gap: 4px; }
.tag { align-self: flex-start; font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; background: var(--ws-tile); color: var(--secondary-text-color); }
.tag.on { background: color-mix(in srgb, var(--ws-accent) 16%, transparent); color: color-mix(in srgb, var(--ws-accent) 70%, var(--primary-text-color)); }
.periods .fpill { min-height: 36px; touch-action: manipulation; }
.history-results, .history-results > div { display: contents; }
.periods .fpill.on { box-shadow: inset 0 0 0 1px var(--ws-accent); }
.tab-history .tiles.six { grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr)); gap: 7px; }
.tab-history .scrollx { max-height: 360px; overflow: auto; }
.tab-history th { position: sticky; top: 0; background: var(--ws-card); }
.file-list { max-height: 230px; overflow: auto; }
.file-list strong { overflow-wrap: anywhere; font-size: 13px; }
.file-list time { flex: none; }
.curve-filters { margin-bottom: 10px; }
.curves { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 10px; }
.curve { box-shadow: none; background: var(--ws-tile); }
.curve svg { width: 100%; height: 76px; }
.curve strong { font-size: 13px; overflow-wrap: anywhere; }
.curve-head { align-items: baseline; gap: 8px; }
.curve-now { font-size: 14px; color: var(--ws-accent); white-space: nowrap; }
.curve-range { margin: 2px 0 4px; }
.curve .lbl { font-size: 12px; }
.curve .grid { stroke: var(--ws-line); fill: none; }
.curve .area { fill: color-mix(in srgb, var(--ws-accent) 12%, transparent); stroke: none; }
.curve .line { stroke: var(--ws-accent); stroke-width: 2; fill: none; vector-effect: non-scaling-stroke; }
table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 720px; }
th { text-align: left; font-weight: 500; color: var(--secondary-text-color); padding: 6px 8px; }
td { padding: 10px 8px; border-top: 1px solid var(--ws-line); } .j-job { font-weight: 600; }
tbody tr:not(.edit-row):hover { background: color-mix(in srgb, var(--ws-accent) 4%, transparent); }
.jobs th.j-duration, .jobs td.j-duration, .jobs th.j-material, .jobs td.j-material, .jobs th.j-cost, .jobs td.j-cost, .jobs th.j-actions, .jobs td.j-actions { text-align: right; white-space: nowrap; }
.task { display: grid; grid-template-columns: minmax(180px, 1.4fr) minmax(170px, 1fr) 120px auto; gap: 8px 14px; align-items: center; padding: 10px 0; border-top: 1px solid var(--ws-line); }
.task-info { min-width: 0; }
.task > .pill { justify-self: end; max-width: 100%; box-sizing: border-box; overflow: hidden; text-overflow: ellipsis; }
.task-prog { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.task-actions { display: flex; align-items: center; gap: 4px; justify-content: flex-end; }
.task .inline-edit { grid-column: 1 / -1; margin-top: 4px; }
.rack-care .heads { margin: 8px 0 12px; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); align-items: start; }
.rack-care .tool { padding: 10px; gap: 6px; justify-items: start; }
.rack-care .tool strong { font-size: 14px; }
.rack-care .btn { min-height: 34px; padding: 6px 9px; white-space: normal; }
.rack-care .pill { white-space: normal; }
.reminder { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; margin-top: 6px; max-width: 100%; }
.reminder label, .reminder input, .reminder select, .tab-upkeep .form label { min-width: 0; max-width: 100%; }
.reminder input { width: 84px; }
.reminder .row, .rack-care .tool .row { gap: 2px; }
@media (max-width: 480px) {
  .rack-care .heads { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rack-care .tool { padding: 8px; }
  .rack-care .btn { font-size: 12px; padding: 6px; }
  .tab-upkeep .task { gap: 6px; }
}
.form { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
.task-add-form { display: grid; grid-template-columns: minmax(140px, 1.1fr) minmax(180px, 1.8fr) repeat(3, minmax(90px, .75fr)) auto; gap: 10px; align-items: end; }
.cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.stack { display: flex; flex-direction: column; gap: 12px; } .stack label { flex: none; }
.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.grid2 .span2 { grid-column: 1 / -1; }
.grid3 { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.mrow { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--ws-line); flex-wrap: wrap; }
.mrow strong { display: block; }
.editor { background: var(--ws-tile); border-radius: 10px; padding: 14px; margin: 4px 0 10px; display: flex; flex-direction: column; gap: 8px; }
.editor > label { flex: none; }
.inline-edit { width: 100%; box-sizing: border-box; }
.edit-row td { padding: 4px 0 10px; border-top: 0; }
.cost-break { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
.cost-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--ws-tile); gap: 2px; }
.cost-bar .seg-mat { background: var(--ws-accent); }
.cost-bar .seg-nrg { background: var(--warn); }
.cost-bar .seg-wear { background: var(--info); }
.cost-bar .seg-other { background: var(--idle); }
.cost-legend { margin: 0; }
.mb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 10px; }
.mb-card { border: 1px solid transparent; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 6px; transition: background-color .15s ease, border-color .15s ease; }
.mb-card:hover { background: color-mix(in srgb, var(--ws-accent) 7%, var(--ws-tile)); }
.mb-card.on { border-color: var(--ws-accent); background: color-mix(in srgb, var(--ws-accent) 10%, var(--ws-card)); }
.mb-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 14px; }
.mb-top strong { font-variant-numeric: tabular-nums; }
@media (max-width: 900px) {
  .task-add-form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .task-add-form button { grid-column: 1 / -1; justify-self: end; }
}
@media (max-width: 820px) {
  .cols { grid-template-columns: 1fr; }
}
.job-note { font-weight: 400; margin-top: 2px; }
.job-filters { margin-bottom: 10px; align-items: flex-end; }
.task-log { margin-top: 4px; }
.task-log summary { cursor: pointer; }
dialog { margin: 120px auto auto; padding: 0; border: 0; border-radius: 10px; width: min(420px, 92vw); background: var(--ws-card); color: inherit; box-shadow: 0 20px 50px rgba(0,0,0,.35); }
dialog::backdrop { background: rgba(0,0,0,.45); }
.dialog { padding: 18px 20px; }
.dryer summary { cursor: pointer; font-weight: 600; padding: 8px 0; }
.dryer { font-size: 13px; padding: 0 10px; }
.dryer input[type=number] { width: 70px; }
.dryer input[type=checkbox] { width: auto; }
.dryer summary svg { vertical-align: -3px; margin-right: 4px; color: var(--ws-heat); }
:host { --ws-heat: #ff912e; }
:host(.night) { --ws-heat: #ffab52; }
.unit.heating { outline: 2px solid var(--ws-heat); outline-offset: -2px; }
.heating .uhead { flex-wrap: wrap; }
.heating .env { white-space: nowrap; }
.dry-lock span, .dry-status, .top .pill.drying-badge { display: inline-flex; align-items: center; gap: 5px; }
.dry-lock svg, .dry-status svg { flex: none; }
.dry-status, .top .pill.drying-badge { background: var(--ws-heat); color: #381900; font-weight: 700; font-size: 12px; padding: 4px 9px; border-radius: 999px; }
.unit > :is(progress, .dry-lock, .dryer, [data-action="dry_stop"]) { grid-column: 1 / -1; }
.dry-lock { display: flex; align-items: center; gap: 8px; padding: 5px 10px; font-size: 12px; color: var(--secondary-text-color); }
.dry-lock .btn:disabled { color: inherit; cursor: not-allowed; background: var(--ws-tile); border-color: var(--ws-line); padding: 4px 9px; }
.unit.heating progress { display: block; width: 100%; height: 3px; border: 0; appearance: none; background: var(--ws-line); }
.unit.heating progress::-webkit-progress-bar { background: var(--ws-line); }
.unit.heating progress::-webkit-progress-value { background: var(--ws-heat); }
.unit.heating progress::-moz-progress-bar { background: var(--ws-heat); }
/* Animations of the drawings, only on a running machine */
.ws-draw .mtip { opacity: 0; } .ws-draw .mhead { transform-box: view-box; }
.ws-draw.is-running .mhead { animation: ws-travel 3s ease-in-out infinite; }
.ws-draw.is-running .mtip { animation: ws-blink .5s ease-in-out infinite; }
.ws-draw .mblades { transform-box: fill-box; transform-origin: center; }
.ws-draw.is-running .mblades.on { animation: ws-spin var(--mspin, 1s) linear infinite; }
.ws-draw .mlevel-top { fill: #fff; opacity: .45; }
.ws-draw.printer { --pc-frame: #e6e9ee; --pc-frame-edge: #c9ced6; --pc-glass: #2a3038; --pc-metal: #8b95a1; --pc-metal-light: #c7ccd3; overflow: visible; }
.ws-draw.printer .frame { fill: var(--pc-frame); stroke: var(--pc-frame-edge); stroke-width: 1; } .ws-draw.printer .glass { fill: var(--pc-glass); }
.ws-draw.printer .rail, .ws-draw.printer .bed, .ws-draw.printer .foot { fill: var(--pc-metal); } .ws-draw.printer .carriage { fill: #00ae42; }
.ws-draw.printer .nozzle { fill: var(--pc-metal-light); } .ws-draw.printer .tip { fill: #ff9f43; opacity: 0; }
.ws-draw.printer .spool circle { fill: none; stroke: #00ae42; stroke-width: 2.4; } .ws-draw.printer .spool .hub { fill: var(--pc-metal-light); stroke: none; }
.ws-draw.printer .spool path { stroke: var(--pc-metal-light); stroke-width: 1; fill: none; } .ws-draw.printer .lines path { stroke: rgba(255,255,255,.22); stroke-width: .8; fill: none; }
.ws-draw.printer .layer { fill: #fff; opacity: .75; } .ws-draw.printer .heat path, .ws-draw.printer .sparkles path { opacity: 0; fill: none; }
.ws-draw.printer .head { transform-box: view-box; transform-origin: 40px 22px; } .ws-draw.printer .spool { transform-box: fill-box; transform-origin: center; }
.ws-draw.printer.is-running .head { animation: ws-traverse 3s ease-in-out infinite; } .ws-draw.printer.is-running .spool { animation: ws-spin 4s linear infinite; }
.ws-draw .rs-spin { transform-box: fill-box; transform-origin: center; }
.ws-draw.is-running .rs-spin { animation: ws-spin 1s linear infinite; }
.ws-draw .rs-heat, .ws-draw .rs-beam, .ws-draw .rs-chips { opacity: 0; }
.ws-draw.is-running .rs-heat, .ws-draw.is-running .rs-beam, .ws-draw.is-running .rs-chips { opacity: 1; }
.ws-draw.is-running .rs-heat path { animation: ws-heat 1.8s ease-in-out infinite alternate; }
.ws-draw.is-running .rs-beam { animation: ws-pulse 1s ease-in-out infinite alternate; }
.ws-draw.is-running .rs-chips { animation: ws-chips .6s ease-in-out infinite alternate; }
.ws-draw .rs-uv { opacity: .08; } .ws-draw.is-running .rs-uv { animation: ws-uv 2.4s ease-in-out infinite alternate; }
@keyframes ws-travel { 0%, 100% { transform: translateX(-16px); } 50% { transform: translateX(16px); } }
@keyframes ws-traverse { 0%, 100% { transform: translateX(-12px); } 50% { transform: translateX(12px); } }
@keyframes ws-spin { to { transform: rotate(360deg); } }
@keyframes ws-blink { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
@keyframes ws-heat { from { opacity: .25; transform: translateY(2px); } to { opacity: 1; transform: translateY(-2px); } }
@keyframes ws-pulse { from { opacity: .3; } to { opacity: 1; } }
@keyframes ws-chips { from { transform: translateY(0); } to { transform: translateY(-3px); } }
@keyframes ws-uv { from { opacity: .15; } to { opacity: .55; } }
/* Animations of the headers */
.scene { font-family: inherit; }
.hs-blink { animation: hs-blink 2s ease-in-out infinite; }
.hs-bob { animation: hs-bob 3.6s ease-in-out infinite; }
.hs-flow { animation: hs-flow 1.4s linear infinite; }
.hs-spin { transform-box: fill-box; transform-origin: center; animation: ws-spin 8s linear infinite; }
.hs-crane { animation: hs-crane 18s ease-in-out infinite; }
.hs-heat { animation: ws-heat 1.6s ease-in-out infinite alternate; }
@keyframes hs-blink { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
@keyframes hs-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.6px); } }
@keyframes hs-flow { to { stroke-dashoffset: -16; } }
@keyframes hs-crane { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-190px); } }
@media (prefers-reduced-motion: reduce) { .ws-draw *, .scene * { animation: none !important; } }
@media (max-width: 600px) {
  main { gap: 10px; }
  .media { flex-basis: 100%; aspect-ratio: 16/9; min-height: 0; }
  .full-body { padding: 9px; }
  .slot .sbar { display: none; }
  .kpi { padding: 4px; gap: 6px; }
  .kpi strong { font-size: 17px; }
  .kpi .lbl { font-size: 12px; }
  .compact .ctitle { display: none; }
  .bar-content { padding: 0 12px; gap: 10px; } .tabs { gap: 18px; padding: 0 12px; } .compact { padding: 0 12px; gap: 8px; }
  .pills { gap: 4px; } .pill-tab { width: 34px; height: 34px; } main { padding: 12px; }
  .grid2 { grid-template-columns: 1fr; } .cols { grid-template-columns: 1fr; }
  .timeline { --ws-lane: 92px; }
  /* One card per job: its name and result, its machine and end, then its duration, material and cost */
  .jobs { min-width: 0; } .jobs, .jobs tbody { display: block; } .jobs thead { display: none; }
  .jobs tr { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px 8px; align-items: center; background: var(--ws-tile); border-radius: 10px; padding: 10px 12px; }
  .jobs tr + tr { margin-top: 8px; }
  .jobs td { grid-column: span 2; order: 4; padding: 0; border: 0; }
  .jobs .j-job { grid-column: span 4; order: 1; overflow-wrap: anywhere; } .jobs .j-result { order: 1; text-align: right; }
  .jobs .j-machine, .jobs .j-end { grid-column: span 3; order: 2; font-size: 13px; color: var(--secondary-text-color); }
  .task { grid-template-columns: 1fr auto; gap: 6px 10px; }
  .task-info, .task-actions { grid-column: 1 / -1; }
  .task-actions { justify-content: flex-start; }
  .task-add-form label:nth-of-type(-n+2) { grid-column: 1 / -1; }
  .task-add-form button { grid-column: 2; }
  .jobs .j-end { order: 3; } .jobs .j-end, .jobs .j-cost { text-align: right; } .jobs td.j-duration { text-align: left; } .jobs td.j-material { text-align: center; }
  .jobs .j-actions { grid-column: 1 / -1; order: 5; text-align: right; }
  .jobs.one .j-end { grid-column: 1 / -1; text-align: left; }
  .tab-history .scrollx { max-height: min(70vh, 560px); }
}
`;
