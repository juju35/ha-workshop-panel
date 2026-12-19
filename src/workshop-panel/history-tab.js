// ── History & costs: same Home Assistant time window for every section ──
import { wsDuration, wsEsc, wsMass, wsNum } from "./format.js";

const WS_RESULT_TONE = { finished: "info", failed: "bad", cancelled: "idle", running: "ok" };

export class WorkshopHistory {
  _historyTab() {
    const period = this._ui.period;
    const periods = ["today", "hours24", "week", "days30", "month"]
      .map((p) => `<button type="button" class="fpill${period === p ? " on" : ""}" aria-pressed="${period === p}" data-action="period" data-period="${p}">${this._t(p === "hours24" ? "curves" : `period_${p}`)}</button>`)
      .join("");
    return `<div class="row wrap periods">${periods}</div><div class="history-results">${this._historyResults()}</div>`;
  }

  _historyDate(ms, style = "full") {
    const timeZone = this._hass.config?.time_zone;
    const dateStyle = style === "time" ? undefined : "short";
    const timeStyle = style === "date" ? undefined : "short";
    return new Intl.DateTimeFormat(this._locale, { timeZone, dateStyle, timeStyle }).format(ms);
  }

  _historyResults() {
    const v = this._view;
    const period = this._ui.period;
    const s = v.stats[period] || v.stats.today;
    const to = Date.parse(v.now);
    const from = Date.parse(v.period_starts?.[period]) || to - 86400000;
    const range = `${this._historyDate(from)} → ${this._historyDate(to)}`;
    const stat = (label, value) => `<div class="tile"><div class="lbl">${label}</div><strong class="big">${value}</strong></div>`;
    const stats = [
      stat(this._t("stat_jobs"), wsNum(s.jobs, this._locale)),
      stat(this._t("stat_success"), s.success_rate === null ? "—" : `${wsNum(s.success_rate, this._locale)} %`),
      stat(this._t("stat_hours"), wsDuration(s.hours * 60, this._locale)),
      stat(this._t("stat_material"), wsMass(s.material_g, this._locale)),
      stat(this._t("stat_energy"), `${wsNum(s.energy_kwh, this._locale, 1)} kWh`),
      stat(this._t("stat_cost"), this._money(s.cost)),
    ].join("");
    const names = Object.fromEntries((v.machines || []).map((m) => [m.id, m.name]));
    const rows = v.jobs
      .filter((job) => Date.parse(job.end) >= from && Date.parse(job.end) <= to)
      .map((j) => {
        const when = this._historyDate(Date.parse(j.end));
        return `<tr><td>${when}</td><td class="strong">${wsEsc(j.name || this._t("untitled"))}</td><td>${wsEsc(names[j.machine] || "—")}</td><td>${wsDuration((j.duration_s || 0) / 60, this._locale)}</td><td>${j.material_g !== null && j.material_g !== undefined ? wsMass(j.material_g, this._locale) : "—"}</td><td>${this._money(j.cost)}</td><td><span class="pill ${WS_RESULT_TONE[j.result] || "idle"}">${this._t(`result_${j.result}`)}</span></td></tr>`;
      })
      .join("");
    const table = rows
      ? `<div class="scrollx"><table><thead><tr><th>${this._t("col_end")}</th><th>${this._t("col_job")}</th><th>${this._t("col_machine")}</th><th>${this._t("col_duration")}</th><th>${this._t("col_material")}</th><th>${this._t("col_cost")}</th><th>${this._t("col_result")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="lbl">${this._t("no_jobs")}</p>`;
    return `<section class="card"><h2 aria-live="polite">${range}</h2><div class="tiles six">${stats}</div></section>
      <section class="card"><h2>${this._t("jobs_table")}</h2>${table}</section>
      ${this._cachedFiles(from, to)}${this._curves(from, to)}`;
  }

  _do_period(el) {
    this._ui.period = el.dataset.period;
    this._updateHistory(true);
  }

  // Keep the actual buttons mounted when a request completes during a tap.
  _updateHistory(reset = false) {
    if (this._tab !== "history") return;
    const results = this.shadowRoot.querySelector(".history-results");
    if (!results) return;
    for (const button of this.shadowRoot.querySelectorAll("[data-period]")) {
      const active = this._ui.period === button.dataset.period;
      button.classList.toggle("on", active);
      button.setAttribute("aria-pressed", String(active));
    }
    this._updateContent(results, this._historyResults());
    if (reset) for (const area of results.querySelectorAll(".scrollx, .file-list")) area.scrollTo(0, 0);
  }

  _cachedFiles(from, to) {
    const printers = new Map(this._machines().filter((m) => m.integration === "bambu_lab" && m.device_id).map((m) => [m.device_id, m.name]));
    if (!printers.size || !this._hass.callApi) return "";
    if (!this._filesPending && (!this._files || Date.now() - this._files.at > 60000)) this._loadFiles();
    if (!this._files) return "";
    const items = this._files.items.filter((f) => printers.has(f.device) && f.time >= from && f.time <= to);
    if (!items.length && !this._files.error) return "";
    const rows = items.map((f) => `<div class="erow"><strong class="grow">${wsEsc(f.name)}</strong><span class="lbl">${wsEsc(printers.get(f.device))}</span><time class="lbl">${this._historyDate(f.time)}</time></div>`).join("");
    return `<section class="card"><h2>Bambu Lab · ${this._t("cached_files")} · ${this._files.error ? this._t("state_error") : items.length}</h2><div class="file-list">${rows}</div></section>`;
  }

  async _loadFiles() {
    this._filesPending = true;
    try {
      const res = await this._hass.callApi("GET", "bambu_lab/print_history");
      // These are file modification times, not completed jobs or billable material.
      // Older versions return naive server-local timestamps, even for remote browsers.
      const zone = this._hass.config?.time_zone;
      const clock = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "longOffset" });
      const timestamp = (value) => {
        if (!zone || !value || /Z$|[+-]\d\d:\d\d$/.test(value)) return Date.parse(value);
        const utc = Date.parse(`${value}Z`);
        if (!Number.isFinite(utc)) return NaN;
        const offset = (ms) => clock.formatToParts(ms).find((p) => p.type === "timeZoneName").value.slice(3) || "Z";
        const guess = Date.parse(value + offset(utc));
        return Date.parse(value + offset(guess));
      };
      const items = res.files.map((f) => ({ name: f.filename, device: f.printer_device_id, time: timestamp(f.modified) }));
      this._files = { at: Date.now(), items };
    } catch {
      this._files = { at: Date.now(), items: [], error: true };
    } finally {
      this._filesPending = false;
      this._updateHistory();
    }
  }

  _curveEntities() {
    const out = new Map();
    const add = (id, name, key) => {
      if (id) out.set(id, { id, label: `${name} · ${this._t(key)}` });
    };
    for (const m of this._machines()) {
      if (this._dualTools(m)) {
        add(m.equipment.left_nozzle_temp, m.name, "nozzle_left");
        add(m.equipment.right_nozzle_temp, m.name, "nozzle_right");
      } else add(m.entities.nozzle, m.name, "nozzle");
      for (const role of ["bed", "chamber", "temperature", "humidity", "power"]) add(m.entities[role], m.name, role);
      for (const unit of m.units) {
        for (const key of ["temperature", "humidity"]) add(unit.sensors?.[key], `${m.name} · ${unit.name || "AMS"}`, key);
      }
    }
    return [...out.values()];
  }

  _curves(from, to) {
    const ents = this._curveEntities();
    if (!ents.length || to <= from) return "";
    const ids = ents.map((e) => e.id);
    const key = [this._ui.period, this._ui.period === "hours24" ? "rolling" : from, ...ids].join("|");
    if (this._hist?.key !== key || Date.now() - this._hist.at > 60000) {
      const request = { key, at: Date.now(), from, to };
      this._hist = request;
      this._loadHistory(request, ids);
    }
    const hist = this._hist;
    if (!hist.data) return `<section class="card lbl">${this._t(hist.error ? "state_error" : "loading")}</section>`;
    const cards = ents.map((e) => this._curveCard(e, hist)).join("");
    return `<section class="card"><div class="curves">${cards || this._t("no_readings")}</div></section>`;
  }

  _curveCard({ id, label }, { data, from, to, hourly }) {
    const points = [];
    let min = Infinity;
    let max = -Infinity;
    for (const p of data[id] || []) {
      const t = hourly ? p.start : (p.lu ?? p.lc) * 1000;
      const value = hourly ? p.mean : p.s;
      if (!Number.isFinite(t) || t > to || value == null || !Number.isFinite(Number(value))) continue;
      min = Math.min(min, p.min ?? value);
      max = Math.max(max, p.max ?? value);
      points.push([Math.max(t, from), Number(value)]);
    }
    if (!points.length) return "";
    const style = hourly ? "date" : "time";
    const unit = this._hass.states[id]?.attributes?.unit_of_measurement || "";
    const fmt = (n) => wsNum(n, this._locale, Number.isInteger(n) ? 0 : 1);
    const path = points.map(([t, y], i) => `${i ? "L" : "M"}${(((t - from) / (to - from)) * 300).toFixed(1)} ${(max === min ? 50 : 92 - ((y - min) / (max - min)) * 84).toFixed(1)}`).join("") + (hourly && points.length > 1 ? "" : "H300");
    return `<div class="card curve"><div class="row"><strong class="grow">${wsEsc(label)}</strong><span class="lbl">${fmt(min)} – ${fmt(max)} ${wsEsc(unit)}</span></div><svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${wsEsc(label)}"><path d="M0 33H300M0 66H300" class="grid"/><path d="${path}" class="line"/></svg><div class="row lbl small"><span class="grow">${this._historyDate(from, style)}</span><span class="grow center">${this._historyDate((from + to) / 2, style)}</span><span>${this._historyDate(to, style)}</span></div></div>`;
  }

  async _loadHistory(request, ids) {
    const dates = { start_time: new Date(request.from).toISOString(), end_time: new Date(request.to).toISOString() };
    request.hourly = request.to - request.from > 86400000;
    try {
      request.data = await this._hass.callWS(request.hourly
        ? { type: "recorder/statistics_during_period", ...dates, statistic_ids: ids, period: "hour", types: ["mean", "min", "max"] }
        : { type: "history/history_during_period", ...dates, entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false });
    } catch {
      request.error = true;
    }
    if (this._hist === request) this._updateHistory();
  }
}
