// ── Workshop tab: key numbers, alerts, the bench, what is running, today's timeline, the loaded materials ──
import { WS_ACTIVE, WS_KINDS } from "./constants.js";
import { wsDuration, wsEsc, wsIcon, wsMass, wsNum, wsTime } from "./format.js";

export class WorkshopOverview {
  _overviewTab() {
    const machines = this._machines();
    if (!machines.length) return `<div class="empty-state">${this._t("no_machines")}</div>`;
    return [this._kpis(), this._alerts(), machines.length > 1 ? this._bench(machines) : "", this._running(machines), this._loaded(machines), this._timeline()].join("");
  }

  _kpis() {
    const v = this._view;
    const machines = this._machines();
    const kpi = (target, icon, label, value, tone) => `<button type="button" class="kpi" data-action="kpi" data-key="${target}" data-target="${target}"><span class="kicon ${tone}">${wsIcon(icon, 18)}</span><span class="lbl">${label}</span><strong>${value}</strong></button>`;
    return `<section class="card kpis">${[
      kpi("machines", "M4 3h16v18H4zM8 15h8M10 7h4", this._t("kpi_machines"), wsNum(machines.length, this._locale), "info"),
      kpi("running", "M3 17l6-6 4 4 8-8", this._t("kpi_running"), wsNum(v.running, this._locale), "warn"),
      kpi("materials", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", this._t("kpi_spools"), wsNum(this._allSpools().length, this._locale), "violet"),
      kpi("low_stock", "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", this._t("kpi_low"), wsNum(v.low_stock.length, this._locale), "bad"),
    ].join("")}</section>`;
  }

  _do_kpi(el) {
    const { target } = el.dataset;
    if (target === "machines") this._setTab("machines");
    else if (target === "materials") {
      this._ui.source = "all";
      this._setTab("materials");
    } else if (target === "running") {
      this.shadowRoot.querySelector(".running-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (target === "low_stock") {
      const low = this.shadowRoot.querySelector(".low-stock");
      if (low) low.scrollIntoView({ behavior: "smooth", block: "center" });
      else this._setTab("materials");
    }
  }

  _alerts() {
    const alerts = this._view.alerts;
    if (!alerts.length) return "";
    const rows = alerts
      .map((a) => {
        const text = a.kind === "task"
          ? this._taskName({ ...a, name: a.text })
          : a.kind === "shortage"
            ? this._t("shortage_alert", { needed: wsMass(a.needed_g, this._locale), available: wsMass(a.available_g, this._locale) })
            : a.text || this._t(`state_${a.state}`);
        const tab = a.kind === "task" ? "upkeep" : "machines";
        const tone = a.kind === "task" ? "warn" : "bad";
        return `<button class="alert-row ${tone}" data-action="alert" data-machine="${a.machine}" data-target="${tab}">${wsIcon("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 18)}<strong>${wsEsc(a.name)}</strong><span class="grow">${wsEsc(text || "")}</span>${wsIcon("M9 6l6 6-6 6", 16)}</button>`;
      })
      .join("");
    return `<div class="alerts" role="alert">${rows}</div>`;
  }

  _do_alert(el) {
    this._ui.selected = el.dataset.machine;
    this._ui.upkeepMachine = el.dataset.target === "upkeep" ? el.dataset.machine : this._ui.upkeepMachine;
    this._setTab(el.dataset.target);
  }

  _bench(machines) {
    const counts = Object.fromEntries(WS_KINDS.map((k) => [k, machines.filter((m) => m.kind === k).length]));
    const filters = [["all", machines.length], ...WS_KINDS.filter((k) => counts[k]).map((k) => [k, counts[k]])]
      .map(([k, n]) => `<button class="fpill${this._ui.kind === k ? " on" : ""}" data-action="kind" data-kind="${k}">${k === "all" ? this._t("all") : this._t(`kind_${k}`)} ${n}</button>`)
      .join("");
    const selected = this._selectedMachine();
    const groups = WS_KINDS.filter((k) => counts[k] && (this._ui.kind === "all" || this._ui.kind === k))
      .map((k) => `<div class="group"><span class="glabel">${this._t(`kind_${k}`)}</span><div class="stations">${machines.filter((m) => m.kind === k).map((m) => this._benchTile(m, m.id === selected?.id)).join("")}</div></div>`)
      .join("");
    return `<section class="card"><div class="row wrap"><h2 class="grow">${this._t("bench")}</h2>${filters}</div><div class="bench-wrap"><div class="bench">${groups}</div></div></section>`;
  }

  // The machine shown in full: the one picked on the bench, else the running one ending first, else the first.
  _selectedMachine() {
    const machines = this._machines();
    return machines.find((m) => m.id === this._ui.selected) || this._byEnd(machines.filter((m) => WS_ACTIVE.includes(m.state)))[0] || machines[0];
  }

  _byEnd(machines) {
    const end = (m) => (m.remaining_min ?? Number.POSITIVE_INFINITY);
    return [...machines].sort((a, b) => end(a) - end(b));
  }

  _running(machines) {
    const active = this._byEnd(machines.filter((m) => WS_ACTIVE.includes(m.state) && m.kind !== "extractor"));
    const sel = this._selectedMachine();
    const first = active.find((m) => m.id === sel?.id) || active[0] || sel;
    const others = active.filter((m) => m.id !== first?.id);
    const head = `<div class="row"><h2 class="grow">${this._t("running_now", { n: active.length })}</h2>${active.length > 1 ? `<span class="lbl">${this._t("by_end")}</span>` : ""}</div>`;
    if (machines.length === 1) return `<section class="card flat running-card">${this._fullCard(first)}</section>`;
    return `<section class="card running-card">${active.length ? head : ""}${first ? this._fullCard(first) : ""}${others.map((m) => this._compactRow(m)).join("")}</section>`;
  }

  _timeline() {
    const v = this._view;
    const jobs = v.timeline;
    const stats = v.stats.today;
    const names = Object.fromEntries(this._machines().map((m) => [m.id, m.name]));
    const lanes = [...new Set(jobs.map((j) => j.machine))].filter((id) => names[id]);
    if (!lanes.length) return "";
    const todayStart = Date.parse(v.period_starts?.today);
    const start = Number.isFinite(todayStart) ? todayStart + 8 * 3600000 : new Date(v.now).setHours(8, 0, 0, 0);
    const first = Math.min(start, ...jobs.map((j) => Date.parse(j.start)));
    const from = new Date(first);
    from.setMinutes(0, 0, 0);
    const to = Math.max(from.getTime() + 14 * 3600000, Date.parse(v.now) + 2 * 3600000);
    const span = to - from.getTime();
    const pos = (t) => Math.max(0, Math.min(100, ((t - from.getTime()) / span) * 100));
    const zone = this._hass.config?.time_zone;
    const hours = [];
    for (let t = from.getTime(); t <= to; t += 2 * 3600000) if (pos(t) < 96) hours.push(`<span style="left:${pos(t)}%">${wsTime(new Date(t), this._locale, zone)}</span>`);
    const tone = { finished: "info", failed: "bad", cancelled: "idle", running: "ok" };
    const rows = lanes
      .map((id) => {
        const blocks = jobs
          .filter((j) => j.machine === id)
          .map((j) => {
            const a = Date.parse(j.start);
            const b = j.end ? Date.parse(j.end) : Date.parse(v.now);
            const label = j.name || this._t(`result_${j.result}`);
            return `<div class="blk ${tone[j.result] || "idle"}" style="left:${pos(a)}%;width:${Math.max(0.8, pos(b) - pos(a))}%" title="${wsEsc(label)}">${wsEsc(label)}</div>`;
          })
          .join("");
        return `<div class="lane"><span class="lname">${wsEsc(names[id])}</span><div class="ltrack">${blocks}</div></div>`;
      })
      .join("");
    const nowPct = pos(Date.parse(v.now));
    const pills = `<span class="pill info">${this._t("n_done", { n: stats.finished })}</span>${stats.failed ? `<span class="pill bad">${this._t("n_failed", { n: stats.failed })}</span>` : ""}`;
    const body = `<div class="scrollx today-area"><div class="timeline"><div class="hours">${hours.join("")}</div><div class="lanes">${rows}<div class="now-future" style="left:calc(var(--ws-lane) + (100% - var(--ws-lane)) * ${nowPct / 100})"></div><div class="nowline" style="left:calc(var(--ws-lane) + (100% - var(--ws-lane)) * ${nowPct / 100})"></div></div></div></div>`;
    return `<section class="card"><div class="row wrap"><h2 class="grow">${this._t("today")}</h2>${pills}</div>${body}</section>`;
  }

  _environment(u) {
    const values = [];
    if (u.temperature != null) values.push(`${wsNum(u.temperature, this._locale, 1)} °C`);
    if (u.humidity != null) values.push(`${wsNum(u.humidity, this._locale)} %`);
    return values.join(" · ");
  }

  _heatIcon(size) {
    return wsIcon("M5 18C10 12 0 11 5 5M12 18C17 12 7 11 12 3M19 18C24 12 14 11 19 5M3 21H21", size);
  }

  _dryBadge(d) {
    const heat = this._heatIcon(16);
    if (typeof d === "number") return `<span class="pill drying-badge">${heat}${this._t("drying")} · ${d}</span>`;
    if (!d?.active) return "";
    const target = d.target > 0 ? ` ${wsNum(d.target, this._locale)} °C` : "";
    const left = d.minutes > 0 ? ` · ${wsDuration(d.minutes, this._locale)}` : "";
    return `<span class="dry-status">${heat}${this._t("drying")}${target}${left}</span>`;
  }

  _dryLock(m) {
    const equipment = m.equipment || {};
    const state = (key) => this._hass.states[equipment[key]]?.state;
    const encrypted = state("mqtt_encryption");
    const developer = state("developer_lan_mode");
    if (encrypted === "on" && developer === "off") return this._t("developer_required");
    if (equipment.hybrid_mode_blocks_control && state("hybrid_mode_blocks_control") !== "off") return this._t("dry_locked");
    if ((equipment.mqtt_encryption || equipment.developer_lan_mode) && encrypted !== "off" && developer !== "on") return this._t("dry_locked");
    return "";
  }

  _dryer(m, u) {
    const d = u.drying;
    if (!d) return "";
    const progress = d.active && d.duration > 0 && d.minutes != null
      ? `<progress max="${d.duration}" value="${Math.max(0, d.duration - d.minutes)}"></progress>` : "";
    const service = d.active ? "stop_filament_drying" : "start_filament_drying";
    if (!d.device || !this._hass.services?.bambu_lab?.[service] || m.state === "offline" || m.switch_on === false) return progress;
    const lock = this._dryLock(m);
    if (lock) {
      const label = d.active ? this._t("stop") : this._t("dry_start");
      const padlock = wsIcon("M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 15v2", 15);
      return `${progress}<div class="dry-lock"><button type="button" class="btn small" disabled>${label}</button><span>${padlock}${wsEsc(lock)}</span></div>`;
    }
    const id = wsEsc(d.device);
    if (d.active) return `${progress}<button class="btn small" data-action="dry_stop" data-ref="${id}">${this._t("stop")} · ${this._t("drying")}</button>`;
    const rotate = d.model === "AMS 2 Pro" ? `<label><input type="checkbox" name="rotate_tray"> ${this._t("rotate_tray")}</label>` : "";
    return `<details class="dryer" data-key="${id}"><summary >${this._heatIcon(15)}${this._t("drying")}</summary>
      <form class="row wrap" data-form="dryer" data-ref="${id}">
        <label>°C<input name="temp" type="number" min="45" max="${d.model === "AMS HT" ? 85 : 65}" value="45" required></label>
        <label>h<input name="duration" type="number" min="1" max="24" value="2" required></label>${rotate}
        <button type="button" class="btn small" data-action="dry_start" data-ref="${id}">${this._t("dry_start")} · ${this._t("drying")}</button>
      </form></details>`;
  }

  _dryTarget(id) {
    for (const m of this._machines()) {
      if (m.state === "offline" || m.switch_on === false) continue;
      const unit = m.units.find((u) => id && u.drying?.device === id);
      if (unit && !this._dryLock(m)) return { unit, name: `${m.name} · ${unit.name}` };
    }
    return null;
  }

  _do_dry_start(el) {
    const target = this._dryTarget(el.dataset.ref);
    if (!target || target.unit.drying.active || !el.form.reportValidity()) return;
    const fields = el.form.elements;
    const data = { device_id: el.dataset.ref, temp: fields.temp.valueAsNumber, duration: fields.duration.valueAsNumber, rotate_tray: !!fields.rotate_tray?.checked };
    const rotation = data.rotate_tray ? ` · ${this._t("rotate_tray")}` : "";
    this._confirm = { text: `${target.name} · ${this._t("drying")} · ${data.temp} °C · ${data.duration} h${rotation} ?`, action: "dry_send", data };
    this._render();
  }

  _do_dry_stop(el) {
    const target = this._dryTarget(el.dataset.ref);
    if (!target?.unit.drying.active) return;
    this._confirm = { text: `${target.name} · ${this._t("stop")} · ${this._t("drying")} ?`, action: "dry_send", data: { device_id: el.dataset.ref } };
    this._render();
  }

  async _do_dry_send(el) {
    const { confirmed, ...data } = el.dataset;
    if (!confirmed) return;
    this._closeDialog();
    const d = this._dryTarget(data.device_id)?.unit.drying;
    const start = data.temp != null;
    const service = start ? "start_filament_drying" : "stop_filament_drying";
    if (!d || d.active === start || !this._hass.services?.bambu_lab?.[service]) return;
    if (start && (data.temp > (d.model === "AMS HT" ? 85 : 65) || data.temp < 45 || data.duration < 1 || data.duration > 24)) return;
    try {
      await this._hass.callService("bambu_lab", service, data);
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _loaded(machines) {
    const withUnits = machines.filter((m) => m.units.length);
    const sel = this._selectedMachine();
    const current = withUnits.find((m) => m.id === sel?.id) || withUnits[0];
    const pills = withUnits
      .map((m) => `<button class="fpill${m.id === current?.id ? " on" : ""}" data-action="select" data-machine="${m.id}">${wsEsc(m.name)} · ${m.units.length}</button>`)
      .join("");
    const units = (current?.units || [])
      .map((u) => {
        const env = this._environment(u);
        return `<section class="card unit${u.drying?.active ? " heating" : ""}" data-key="${wsEsc(u.drying?.device || u.name)}"><div class="uhead"><strong>${wsEsc(u.name || current.name)}</strong>${this._dryBadge(u.drying)}<span class="lbl env grow">${env}</span></div>${this._dryer(current, u)}${u.slots.map((s, j) => this._slotRow(s, j + 1)).join("")}</section>`;
      })
      .join("");
    const stock = this._view.low_stock
      .slice(0, 6)
      .map((r) => {
        const sub = [this._t(`source_${r.source}`), r.location].filter(Boolean).join(" · ");
        const bar = r.pct != null ? `<div class="bar"><div class="${r.pct < 10 ? "low" : "warn"}" style="width:${Math.max(0, Math.min(100, r.pct))}%"></div></div>` : "";
        return `<div class="low-item">${this._spool(r.color, r.material)}<div class="grow"><strong>${wsEsc(r.name)}</strong><div class="lbl small">${wsEsc(sub)}</div>${bar}</div><span class="lbl num">${wsMass(r.remaining_g, this._locale)}</span></div>`;
      })
      .join("");
    if (!units && !stock) return "";
    const free = stock ? `<section class="card unit low-stock"><div class="uhead"><strong>${this._t("kpi_low")}</strong></div><div class="low-grid">${stock}</div></section>` : "";
    const title = units ? `<div class="row wrap"><h2 class="grow">${this._t("loaded")}</h2>${withUnits.length > 1 ? pills : ""}</div>` : "";
    return `<section class="loaded">${title}<div class="units">${units}</div>${free}</section>`;
  }
}
