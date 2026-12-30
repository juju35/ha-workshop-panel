// ── Machine cards shared by the tabs: the full card, the compact row, the bench tile, a spool row ──
import { WS_ACTIVE, WS_MATERIAL_COLORS, WS_TONE } from "./constants.js";
import { drawingSvg } from "./drawings.js";
import { wsDuration, wsEnd, wsEsc, wsIcon, wsMass, wsNum, wsTime } from "./format.js";

export class WorkshopCards {
  // The live player belongs to the host, not the shadow tree replaced on each update.
  _media(m) {
    const cam = m.camera && this._hass.states[m.camera];
    const cover = m.cover && this._hass.states[m.cover];
    const which = cover && (!cam || this._ui.media?.[m.id] === "model") ? "model" : "camera";
    const src = which === "model" ? cover.attributes.entity_picture : cam?.attributes?.entity_picture;
    // A live stream costs bandwidth and server CPU: it starts only on request, snapshots otherwise.
    const streamable = which === "camera" && cam && m.camera.startsWith("camera.") && cam.state !== "unavailable";
    const live = streamable && this._ui.live === m.camera;
    const liveBtn = streamable
      ? `<button class="${live ? "on" : ""}" data-action="live" data-camera="${wsEsc(m.camera)}" aria-pressed="${!!live}">● ${this._t("live")}</button>`
      : "";
    const seg =
      cam && cover
        ? `<button class="${which === "camera" ? "on" : ""}" data-action="media" data-machine="${m.id}" data-media="camera">${this._t("camera")}</button><button class="${which === "model" ? "on" : ""}" data-action="media" data-machine="${m.id}" data-media="model">${this._t("model")}</button>`
        : "";
    const toggle = seg || liveBtn ? `<div class="seg">${seg}${liveBtn}</div>` : "";
    const fallback = src
      ? `<img class="cam ${which}" alt="${wsEsc(m.name)}" src="${wsEsc(`${src}${src.includes("?") ? "&" : "?"}t=${Math.floor(Date.now() / 10000)}`)}">`
      : `<div class="art">${drawingSvg(m, 'width="70%" height="80%"', WS_ACTIVE.includes(m.state))}</div>`;
    const inner = live ? `<slot name="stream" data-camera="${wsEsc(m.camera)}">${this._stream && this._streamId === m.camera ? "" : fallback}</slot>` : fallback;
    return `<div class="media">${inner}${toggle}</div>`;
  }

  _releaseStream() {
    this._stream?.remove();
    this._stream = null;
    this._streamId = null;
  }

  async _syncStream() {
    const id = this.shadowRoot.querySelector("slot[data-camera]")?.dataset.camera;
    if (!id || !this.isConnected || document.hidden) return this._releaseStream();
    if (this._streamId === id) return;
    this._releaseStream();
    if (!window.loadCardHelpers) return;
    this._streamId = id;
    try {
      const helpers = await window.loadCardHelpers();
      if (this._streamId !== id || this._stream || !this.isConnected) return;
      const player = helpers.createCardElement({
        type: "picture-entity", entity: id, camera_view: "live", show_name: false, show_state: false,
        tap_action: { action: "more-info" },
      });
      player.slot = "stream";
      player.hass = this._hass;
      this.append(player);
      this._stream = player;
    } catch {
      // The slot's snapshot remains visible when Lovelace helpers are unavailable.
      if (this._streamId === id && !this._stream) this._streamId = null;
    }
  }

  _do_live(el) {
    this._ui.live = this._ui.live === el.dataset.camera ? null : el.dataset.camera;
    this._render();
  }

  _do_media(el) {
    this._ui.media = { ...(this._ui.media || {}), [el.dataset.machine]: el.dataset.media };
    this._render();
  }

  _pill(m) {
    return `<span class="pill ${WS_TONE[m.state] || "idle"}">${wsEsc(this._stateLabel(m))}</span>`;
  }

  _actions(m) {
    const btn = (op, label, icon, cls = "") => `<button class="btn ${cls}" data-action="machine" data-machine="${m.id}" data-op="${op}">${icon ? wsIcon(icon, 16) : ""}${label}</button>`;
    const out = [];
    if (m.actions.includes("pause") && m.state === "running") out.push(btn("pause", this._t("pause"), "M8 5v14M16 5v14"));
    if (m.actions.includes("resume") && m.state === "paused") out.push(btn("resume", this._t("resume"), "M7 5l12 7-12 7z"));
    if (m.actions.includes("stop") && WS_ACTIVE.includes(m.state)) out.push(btn("stop", this._t("stop"), "M6 6h12v12H6z", "danger"));
    if (m.light_on !== null) out.push(btn("light", this._t("light"), "M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z", m.light_on ? "on" : ""));
    if (m.switch_on !== null) out.push(btn(m.switch_on ? "power_off" : "power_on", this._t(m.switch_on ? "power_off" : "power_on"), "M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0", m.switch_on ? "on" : ""));
    return out.join("");
  }

  _tiles(m) {
    const loc = this._locale;
    const tile = (label, value) => `<div class="tile"><div class="lbl">${label}</div><strong>${value}</strong></div>`;
    const out = [];
    if (WS_ACTIVE.includes(m.state)) out.push(this._endTile(m));
    if (m.layer !== null && m.total_layers && WS_ACTIVE.includes(m.state)) out.push(tile(this._t("layers"), `${wsNum(m.layer, loc)} / ${wsNum(m.total_layers, loc)}`));
    if (m.nozzle !== null && !this._dualTools(m)) out.push(tile(this._t("nozzle"), this._temp(m.nozzle, m.nozzle_target)));
    if (m.bed !== null) out.push(tile(this._t("bed"), this._temp(m.bed, m.bed_target)));
    if (m.chamber !== null) out.push(tile(this._t("chamber"), this._temp(m.chamber)));
    if (m.temperature !== null) out.push(tile(this._t("temperature"), this._temp(m.temperature)));
    if (m.humidity !== null) out.push(tile(this._t("humidity"), `${wsNum(m.humidity, loc)} %`));
    if (m.power_w !== null) out.push(tile(this._t("power"), `${wsNum(m.power_w, loc)} W`));
    if (m.speed) out.push(tile(this._t("speed"), wsEsc(m.speed)));
    if (m.air_quality !== null && m.air_quality !== undefined) out.push(tile(this._t("air_quality"), wsNum(m.air_quality, loc)));
    if (m.job_cost !== null && m.job_cost !== undefined) out.push(tile(this._t("cost_estimate"), this._money(m.job_cost)));
    if (m.job_cost_total !== null && m.job_cost_total !== undefined) out.push(tile(this._t("cost_expected"), this._money(m.job_cost_total)));
    return out.join("");
  }

  // "18:49 · 1 h 04 left"
  _endTile(m) {
    const end = wsEnd(m);
    const minutes = m.remaining_min ?? (end ? (end - Date.now()) / 60000 : 0);
    const left = end && minutes >= 1 ? ` <span class="left">· ${this._t("time_left", { t: wsDuration(minutes, this._locale) })}</span>` : "";
    return `<div class="tile${left ? " wide" : ""}"><div class="lbl">${this._t("end")}</div><strong>${end ? wsTime(end, this._locale, this._hass.config?.time_zone) : this._remaining(m)}${left}</strong></div>`;
  }

  _dualTools(m) {
    return m.equipment?.left_nozzle_temp || m.equipment?.right_nozzle_temp;
  }

  _tools(m) {
    if (!this._dualTools(m)) return "";
    const read = (key) => {
      const value = this._hass.states[m.equipment[key]]?.state;
      return !value || ["unknown", "unavailable"].includes(value) ? null : value;
    };
    const tools = ["left", "right"].filter((side) => m.equipment[`${side}_nozzle_temp`]).map((side) => {
      const active = read("active_nozzle") === side;
      const temp = read(`${side}_nozzle_temp`);
      const target = Number(read(`${side}_target_nozzle_temp`));
      const size = read(`${side}_nozzle_diameter`);
      const tray = read(`${side}_extruder_tray`);
      const present = read(`${side}_extruder_filament_state`);
      const filament = tray && tray !== "none" ? tray : present === "on" ? this._t("in_use") : present === "off" || tray === "none" ? this._t("empty") : "—";
      return `<div class="tile tool${active ? " active" : ""}"><span class="lbl">${this._t(`nozzle_${side}`)}${active ? ` · ${this._t("in_use")}` : ""}</span>
        <strong>${this._temp(temp, target > 0 ? target : null)}${size ? ` · ${wsNum(size, this._locale, 1)} mm` : ""}</strong>
        <span class="lbl">${wsEsc(filament)}</span></div>`;
    });
    return `<div class="tools">${tools.join("")}</div>`;
  }

  _rack(m) {
    const sensors = m.equipment || {};
    const heads = Object.keys(sensors).filter((key) => /^hotend_\d+$/.test(key)).map((key) => {
      const head = this._hass.states[sensors[key]];
      const usage = this._hass.states[sensors[`${key}_used_time`]];
      return { head, usage, slot: head?.attributes.slot };
    }).filter((item) => item.slot != null).sort((a, b) => a.slot - b.slot);
    if (!heads.length) return "";
    const mounted = heads.find(({ head }) => head.state === "mounted");
    const items = heads.map(({ head, usage, slot }) => {
      const state = this._hass.formatEntityState?.(head) || head.state;
      const diameter = head.attributes.nozzle_diameter;
      const hours = usage && Number.isFinite(Number(usage.state)) ? `${wsNum(usage.state, this._locale, 1)} h` : "";
      const detail = [diameter ? `${wsNum(diameter, this._locale, 1)} mm` : "", hours].filter(Boolean).join(" · ");
      return `<div class="tile tool${head.state === "mounted" ? " active" : ""}"><strong>#${wsEsc(slot)} · ${wsEsc(state)}</strong><span class="lbl">${detail}</span></div>`;
    });
    const expanded = this._ui.rack === m.id;
    return `<div class="rack"><button class="btn small" data-action="rack" data-machine="${wsEsc(m.id)}" aria-expanded="${expanded}">${expanded ? "▾" : "▸"} Hotend Rack · ${heads.length}${mounted ? ` · ${this._t("in_use")} #${wsEsc(mounted.slot)}` : ""}</button>${expanded ? `<div class="heads">${items.join("")}</div>` : ""}</div>`;
  }

  _do_rack(el) {
    const id = el.dataset.machine;
    this._ui.rack = this._ui.rack === id ? null : id;
    this._render();
  }

  _errorLine(m) {
    return m.error || m.has_error ? `<div class="err">${wsIcon("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 16)}${wsEsc(m.error || this._t("state_error"))}</div>` : "";
  }

  _shortageLine(m) {
    const s = m.filament_shortage;
    if (!s) return "";
    const text = this._t("shortage_alert", { needed: wsMass(s.needed_g, this._locale), available: wsMass(s.available_g, this._locale) });
    return `<div class="err">${wsIcon("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 16)}${wsEsc(text)}</div>`;
  }

  _fullCard(m) {
    const p = m.progress;
    const bar =
      p !== null && WS_ACTIVE.includes(m.state)
        ? `<div class="progress"><span class="lbl">${this._t("progress")}</span><div class="bar big"><div style="width:${p}%"></div></div><strong>${wsNum(p, this._locale)} %</strong></div>`
        : "";
    const sub = [m.brand, m.model].filter((part) => part && part !== m.name).join(" ");
    const pictured = this._hass.states[m.camera] || this._hass.states[m.cover]; // a real picture is drawn larger than a drawing
    return `<article class="full${pictured ? " pictured" : ""}">${this._media(m)}<div class="full-body"><div class="row wrap"><strong class="mname">${wsEsc(m.name)}</strong><span class="lbl">${wsEsc(sub)}</span>${this._pill(m)}<span class="grow"></span>${this._actions(m)}</div>${
      m.job && (WS_ACTIVE.includes(m.state) || m.has_error) ? `<div class="job">${wsEsc(m.job)}</div>` : ""
    }${this._errorLine(m)}${this._shortageLine(m)}${bar}${this._tools(m)}<div class="tiles">${this._tiles(m)}</div></div>${this._rack(m)}</article>`;
  }

  _compactRow(m) {
    const end = wsEnd(m);
    const tone = WS_TONE[m.state] || "idle";
    return `<button class="crow" data-action="select" data-machine="${m.id}"><span class="dot ${tone}"></span><span class="cname"><strong>${wsEsc(m.name)}</strong> <span class="lbl">${wsEsc(m.model || "")}</span></span><span class="cjob">${wsEsc(m.job || this._stateLabel(m))}</span><span class="cbar"><span class="bar"><span style="width:${m.progress || 0}%"></span></span><strong>${m.progress !== null ? `${wsNum(m.progress, this._locale)} %` : ""}</strong></span><strong class="cend">${end ? wsTime(end, this._locale, this._hass.config?.time_zone) : ""}</strong>${wsIcon("M9 6l6 6-6 6", 16)}</button>`;
  }

  _benchTile(m, selected) {
    const tone = WS_TONE[m.state] || "idle";
    const bar = WS_ACTIVE.includes(m.state) && m.progress !== null ? `<div class="bar"><div style="width:${m.progress}%"></div></div>` : "";
    return `<button class="station${selected ? " sel" : ""}" data-action="select" data-machine="${m.id}" aria-pressed="${selected}"><div class="srow">${drawingSvg(m, 'width="64" height="54"', WS_ACTIVE.includes(m.state))}<span class="dot ${tone}"></span></div><strong>${wsEsc(m.name)}</strong><span class="st ${tone}">${wsEsc(this._stateLabel(m))}</span>${bar}</button>`;
  }

  _spool(color, material, size = 30) {
    const c = color || WS_MATERIAL_COLORS[String(material || "").toUpperCase().split(/[-+ ]/)[0]] || "#9ca3af";
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${wsEsc(c)}" stroke="rgba(0,0,0,.25)"/><circle cx="20" cy="20" r="13" fill="none" stroke="rgba(255,255,255,.35)"/><circle cx="20" cy="20" r="8" fill="#e5e7eb" stroke="#374151" stroke-width="2"/><circle cx="20" cy="20" r="3" fill="#374151"/></svg>`;
  }

  _slotRow(s, index) {
    const pct = s.remain_pct;
    const grams = s.grams !== null && s.grams !== undefined ? wsMass(s.grams, this._locale) : "";
    return `<div class="slot${s.active ? " active" : ""}"><span class="lbl idx">${index}</span>${this._spool(s.empty ? "#e5e7eb" : s.color, s.material)}<div class="grow"><strong>${wsEsc(s.empty ? this._t("empty") : s.name || s.material)}</strong>${
      s.active ? ` <span class="inuse">${this._t("in_use")}</span>` : ""
    }</div><div class="sbar">${pct !== null ? `<div class="bar"><div class="${pct < 10 ? "low" : ""}" style="width:${pct}%"></div></div>` : ""}</div><span class="lbl num">${[grams, pct !== null ? `${wsNum(pct, this._locale)} %` : ""].filter(Boolean).join(" · ")}</span></div>`;
  }
}
