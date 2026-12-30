// ── History & costs: same Home Assistant time window for every section ──
import { wsDuration, wsEsc, wsFormatter, wsMass, wsNum, wsVolume } from "./format.js";

const WS_RESULT_TONE = { finished: "info", failed: "bad", cancelled: "idle", running: "ok" };
const WS_HISTORY_TIMEOUT = 12000;

export class WorkshopHistory {
  _historyTab() {
    const period = this._ui.period;
    const periods = ["today", "hours24", "week", "days30", "month"]
      .map((p) => `<button type="button" class="fpill${period === p ? " on" : ""}" aria-pressed="${period === p}" data-action="period" data-period="${p}">${this._t(p === "hours24" ? "curves" : `period_${p}`)}</button>`)
      .join("");
    return `<div class="row wrap periods">${periods}</div><div class="history-results">${this._historyResults().map((part) => `<div>${part}</div>`).join("")}</div>`;
  }

  _historyDate(ms, style = "full") {
    const timeZone = this._hass.config?.time_zone;
    const dateStyle = style === "time" ? undefined : "short";
    const timeStyle = style === "date" ? undefined : "short";
    return wsFormatter("DateTimeFormat", this._locale, { timeZone, dateStyle, timeStyle }).format(ms);
  }

  // The sections, one by one: an update redraws only those that changed.
  _historyResults() {
    const v = this._view;
    const period = this._ui.period;
    const s = v.stats[period] || v.stats.today;
    const to = Date.parse(v.now);
    const from = Date.parse(v.period_starts?.[period]) || to - 86400000;
    const range = `${this._historyDate(from)} → ${this._historyDate(to)}`;
    const stat = (label, value) => `<div class="tile"><div class="lbl">${label}</div><strong class="big">${value}</strong></div>`;
    const materialParts = [];
    if (s.material_g || !s.material_ml) materialParts.push(wsMass(s.material_g, this._locale));
    if (s.material_ml) materialParts.push(wsVolume(s.material_ml, this._locale));
    const stats = [
      stat(this._t("stat_jobs"), wsNum(s.jobs, this._locale)),
      stat(this._t("stat_success"), s.success_rate === null ? "—" : `${wsNum(s.success_rate, this._locale)} %`),
      stat(this._t("stat_hours"), wsDuration(s.hours * 60, this._locale)),
      stat(this._t("stat_material"), materialParts.join(" · ")),
      stat(this._t("stat_energy"), `${wsNum(s.energy_kwh, this._locale, 1)} kWh`),
      stat(this._t("stat_cost"), this._money(s.cost)),
    ].join("");
    const names = Object.fromEntries((v.machines || []).map((m) => [m.id, m.name]));
    const jobs = v.jobs.filter((job) => Date.parse(job.end) >= from && Date.parse(job.end) <= to);
    return [
      `<section class="card"><h2 aria-live="polite">${range}</h2><div class="tiles six">${stats}</div></section>`,
      `<section class="card"><h2>${this._t("jobs_table")}</h2>${this._jobsTable(jobs, names)}</section>`,
      this._cachedFiles(from, to),
      this._curves(from, to, period),
    ];
  }

  // The jobs as a table, drawn as one card per job on a phone (styles.js); without `names`, no machine column.
  _jobsTable(jobs, names = null) {
    if (!jobs.length) return `<p class="lbl">${this._t("no_jobs")}</p>`;
    const columns = ["end", "job", ...(names ? ["machine"] : []), "duration", "material", "cost", "result"];
    const resin = new Set((this._view?.machines || []).filter((m) => m.kind === "resin").map((m) => m.id));
    const rows = jobs.map((j) => {
      const cells = {
        end: this._historyDate(Date.parse(j.end)),
        job: wsEsc(j.name || this._t("untitled")),
        machine: wsEsc(names?.[j.machine] || "—"),
        duration: wsDuration((j.duration_s || 0) / 60, this._locale),
        material: j.material_unit === "ml" || resin.has(j.machine) ? wsVolume(j.material_g, this._locale) : wsMass(j.material_g, this._locale),
        cost: this._money(j.cost),
        result: `<span class="pill ${WS_RESULT_TONE[j.result] || "idle"}">${this._t(`result_${j.result}`)}</span>`,
      };
      return `<tr>${columns.map((c) => `<td class="j-${c}">${cells[c]}</td>`).join("")}</tr>`;
    });
    return `<div class="scrollx"><table class="jobs${names ? "" : " one"}"><thead><tr>${columns.map((c) => `<th>${this._t(`col_${c}`)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }

  _do_period(el) {
    this._ui.period = el.dataset.period;
    // Tapping a failed period retries it without invalidating the other periods.
    for (const series of this._historyCache?.get(this._ui.period)?.values() || []) {
      if (series.error) series.next = 0;
    }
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
    const parts = this._historyResults();
    if (results.children?.length === parts.length) parts.forEach((part, i) => void this._updateContent(results.children[i], part));
    else this._updateContent(results, parts.map((part) => `<div>${part}</div>`).join(""));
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

  _curves(from, to, period, title = "") {
    const ents = this._curveEntities();
    if (!ents.length || to <= from) return "";
    const resolution = to - from <= 86400000 ? "5minute" : "hour";
    this._historyCache ??= new Map();
    if (!this._historyCache.has(period)) this._historyCache.set(period, new Map());
    const cache = this._historyCache.get(period);
    // Some third-party sensors have no recorder statistics: read their raw history, bucketed
    // like the statistics, in a separate request so it can never hold up the other charts.
    const groups = new Map();
    for (const e of ents) {
      const state = this._hass.states[e.id];
      const source = state && !state.attributes?.state_class ? "raw" : "stats";
      if (!groups.has(source)) groups.set(source, []);
      groups.get(source).push(e);
    }
    let loading = false;
    let failed = false;
    let cards = "";
    for (const [source, group] of groups) {
      const ids = group.map((e) => e.id);
      const key = [resolution, period === "hours24" ? "rolling" : from, ...ids].join("|");
      let series = cache.get(source);
      if (series?.key !== key) {
        series = { key, next: 0 };
        cache.set(source, series);
      }
      if (!series.pending && Date.now() >= series.next) {
        this._loadHistory(series, { period, source, resolution, ids, from, to });
      }
      loading ||= !!series.pending && !series.data;
      failed ||= !!series.error;
      if (!series.data) continue;
      const labels = JSON.stringify([this._locale, this._hass.config?.time_zone, group.map((e) => [e.label, this._hass.states[e.id]?.attributes?.unit_of_measurement])]);
      if (series.labels !== labels) {
        series.cards = group.map((e) => this._curveCard(e, series)).join("");
        series.labels = labels;
      }
      cards += series.cards;
    }
    const status = failed ? "state_error" : loading ? "loading" : !cards ? "no_readings" : null;
    return `<section class="card" aria-busy="${loading}">${title ? `<h2>${title}</h2>` : ""}${status ? `<span class="lbl">${this._t(status)}</span>` : ""}${cards ? `<div class="curves">${cards}</div>` : ""}</section>`;
  }

  _curveCard({ id, label }, { data, from, to, resolution, source }) {
    const points = [];
    let min = Infinity;
    let max = -Infinity;
    const raw = source === "raw";
    const step = resolution === "hour" ? 3600000 : 300000;
    for (const p of data[id] || []) {
      const t = raw ? (p.lu ?? p.lc) * 1000 : p.start;
      const value = raw ? p.s : p.mean;
      if (!Number.isFinite(t) || t > to || (!raw && t + step <= from) || value == null || !Number.isFinite(Number(value))) continue;
      min = Math.min(min, p.min ?? value);
      max = Math.max(max, p.max ?? value);
      const bucket = raw ? Math.max(from, Math.floor(t / step) * step) : Math.max(t, from);
      if (raw && points.at(-1)?.[0] === bucket) points.at(-1)[1] = Number(value);
      else points.push([bucket, Number(value)]);
    }
    if (!points.length) return "";
    const style = resolution === "hour" ? "date" : "time";
    const unit = this._hass.states[id]?.attributes?.unit_of_measurement || "";
    const fmt = (n) => wsNum(n, this._locale, Number.isInteger(n) ? 0 : 1);
    const x = (t) => (((t - from) / (to - from)) * 300).toFixed(1);
    const path = points.map(([t, y], i) => {
      const start = !i || (!raw && t - points[i - 1][0] > step);
      const end = !raw && (!points[i + 1] || points[i + 1][0] - t > step);
      const height = max === min ? 50 : 92 - ((y - min) / (max - min)) * 84;
      return `${start ? "M" : "L"}${x(t)} ${height.toFixed(1)}${end ? `H${x(Math.min(to, t + step))}` : ""}`;
    }).join("") + (raw ? "H300" : "");
    return `<div class="card curve"><div class="row"><strong class="grow">${wsEsc(label)}</strong><span class="lbl">${fmt(min)} – ${fmt(max)} ${wsEsc(unit)}</span></div><svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${wsEsc(label)}"><path d="M0 33H300M0 66H300" class="grid"/><path d="${path}" class="line"/></svg><div class="row lbl small"><span class="grow">${this._historyDate(from, style)}</span><span class="grow center">${this._historyDate((from + to) / 2, style)}</span><span>${this._historyDate(to, style)}</span></div></div>`;
  }

  async _loadHistory(series, { period, source, resolution, ids, from, to }) {
    const dates = { start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString() };
    const request = {};
    series.pending = request;
    series.error = false;
    const finish = (data) => {
      // HA cannot cancel an in-flight callWS. Ignore replies after timeout or replacement.
      if (series.pending !== request) return;
      clearTimeout(timer);
      series.pending = null;
      series.error = !data;
      if (data) {
        Object.assign(series, { data, from, to, resolution, source, labels: null });
        const step = resolution === "hour" ? 3600000 : 300000;
        series.next = (Math.floor(Date.now() / step) + 1) * step + 15000;
      } else {
        series.next = Date.now() + 60000;
      }
      if (this._tab === "machines") this._render(true);
      else if (this._ui.period === period && this._historyCache.get(period)?.get(source) === series) this._updateHistory();
    };
    const timer = setTimeout(() => finish(null), WS_HISTORY_TIMEOUT);
    let data;
    try {
      data = await this._hass.callWS(source === "stats"
        ? { type: "recorder/statistics_during_period", ...dates, statistic_ids: ids, period: resolution, types: ["mean", "min", "max"] }
        : { type: "history/history_during_period", ...dates, entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: true });
    } catch {
      data = null;
    }
    finish(data);
  }
}
