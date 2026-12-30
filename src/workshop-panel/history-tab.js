// ── History & costs: same Home Assistant time window for every section ──
import { wsDuration, wsEsc, wsFormatter, wsIcon, wsMass, wsNum, wsVolume } from "./format.js";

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
    // Jobs recorded without a breakdown count as « other »; with nothing else to tell apart, no bar.
    const other = s.cost_other || 0;
    const detailed = (s.cost_material || 0) + (s.cost_energy || 0) + (s.cost_wear || 0);
    const hasBreakdown = detailed > 0;
    const costTotal = detailed + other || 1;
    const segPct = (n) => Math.max(0, Math.min(100, (n / costTotal) * 100)).toFixed(1);
    const breakdown = hasBreakdown
      ? `<div class="cost-break"><div class="cost-bar" aria-hidden="true"><span class="seg-mat" style="width:${segPct(s.cost_material)}%"></span><span class="seg-nrg" style="width:${segPct(s.cost_energy)}%"></span><span class="seg-wear" style="width:${segPct(s.cost_wear)}%"></span>${other ? `<span class="seg-other" style="width:${segPct(other)}%"></span>` : ""}</div><p class="lbl small cost-legend">${this._t("cost_breakdown", { material: this._money(s.cost_material), energy: this._money(s.cost_energy), wear: this._money(s.cost_wear) })}${other ? ` · ${this._t("cost_other", { other: this._money(other) })}` : ""}</p></div>`
      : "";
    const names = Object.fromEntries((v.machines || []).map((m) => [m.id, m.name]));
    const jobs = v.jobs.filter((job) => Date.parse(job.end) >= from && Date.parse(job.end) <= to);
    const filtered = this._filteredJobs(jobs);
    const machineOpts = [`<option value="all">${this._t("all")}</option>`, ...(v.machines || []).map((m) => `<option value="${wsEsc(m.id)}"${this._ui.jobMachine === m.id ? " selected" : ""}>${wsEsc(m.name)}</option>`)].join("");
    const resultOpts = ["all", "finished", "failed", "cancelled"].map((r) => `<option value="${r}"${this._ui.jobResult === r ? " selected" : ""}>${r === "all" ? this._t("all") : this._t(`result_${r}`)}</option>`).join("");
    const toolbar = `<div class="filters job-filters"><label class="grow2"><span class="lbl small">${this._t("search")}</span><input type="search" data-input="job_search" value="${wsEsc(this._ui.jobSearch || "")}" placeholder="${wsEsc(this._t("search_job"))}"></label><label><span class="lbl small">${this._t("col_machine")}</span><select data-change="job_machine">${machineOpts}</select></label><label><span class="lbl small">${this._t("col_result")}</span><select data-change="job_result">${resultOpts}</select></label><button type="button" class="btn small" data-action="export_csv"${filtered.length ? "" : " disabled"}>${this._t("export_csv")}</button></div>`;
    return [
      `<section class="card"><h2 aria-live="polite">${range}</h2><div class="tiles six">${stats}</div>${breakdown}</section>`,
      this._machineBreakdown(jobs, names),
      `<section class="card"><div class="row section-head"><h2 class="grow">${this._t("jobs_table")}</h2><button type="button" class="btn small" data-action="job_add_toggle">${this._ui.addJob ? this._t("cancel") : `+ ${this._t("add_job")}`}</button></div>${this._addJobForm()}${toolbar}${this._jobsTable(filtered, names, { editable: true })}</section>`,
      this._cachedFiles(from, to),
      this._curves(from, to, period),
    ];
  }

  _resultOptions(selected) {
    return ["finished", "failed", "cancelled"].map((r) => `<option value="${r}"${selected === r ? " selected" : ""}>${this._t(`result_${r}`)}</option>`).join("");
  }

  _machineBreakdown(jobs, names) {
    const groups = new Map();
    for (const j of jobs) {
      const g = groups.get(j.machine) || { id: j.machine, jobs: 0, ok: 0, fail: 0, s: 0, cost: 0 };
      g.jobs += 1;
      if (j.result === "finished") g.ok += 1;
      else if (j.result === "failed") g.fail += 1;
      g.s += j.duration_s || 0;
      g.cost += j.cost || 0;
      groups.set(j.machine, g);
    }
    if (groups.size < 2) return "";
    const list = [...groups.values()].sort((a, b) => b.cost - a.cost || b.s - a.s);
    const maxCost = Math.max(...list.map((g) => g.cost), 0);
    const maxS = Math.max(...list.map((g) => g.s), 1);
    const cards = list.map((g) => {
      const ended = g.ok + g.fail;
      const rate = ended ? `${wsNum(Math.round((100 * g.ok) / ended), this._locale)} %` : "—";
      const pct = maxCost > 0 ? (g.cost / maxCost) * 100 : (g.s / maxS) * 100;
      const meta = [wsNum(g.jobs, this._locale), rate, wsDuration(g.s / 60, this._locale)].join(" · ");
      return `<button type="button" class="tile mb-card${this._ui.jobMachine === g.id ? " on" : ""}" data-action="machine_filter" data-machine="${wsEsc(g.id)}"><span class="mb-top"><span>${wsEsc(names[g.id] || g.id)}</span><strong>${this._money(g.cost)}</strong></span><span class="bar"><span style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span></span><span class="lbl small">${meta}</span></button>`;
    }).join("");
    return `<section class="card"><h2>${this._t("by_machine")}</h2><div class="mb-grid">${cards}</div></section>`;
  }

  _do_machine_filter(el) {
    const { machine } = el.dataset;
    this._ui.jobMachine = this._ui.jobMachine === machine ? "all" : machine;
    this._updateHistory(true);
  }

  _addJobForm() {
    if (!this._ui.addJob) return "";
    const machines = this._view.machines || [];
    const opts = machines.map((m) => `<option value="${wsEsc(m.id)}"${this._ui.jobMachine === m.id ? " selected" : ""}>${wsEsc(m.name)}</option>`).join("");
    return `<form class="editor" data-form="job_add"><div class="grid3"><label><span class="lbl small">${this._t("col_machine")}</span><select name="machine">${opts}</select></label><label><span class="lbl small">${this._t("col_job")}</span><input name="name" required></label><label><span class="lbl small">${this._t("col_result")}</span><select name="result">${this._resultOptions("finished")}</select></label><label><span class="lbl small">${this._t("duration_min")}</span><input name="duration_min" type="number" min="0" step="any"></label><label><span class="lbl small">${this._t("col_material")}</span><input name="material_g" type="number" min="0" step="any"></label><label><span class="lbl small">${this._t("stat_energy")} (kWh)</span><input name="energy_kwh" type="number" min="0" step="any"></label><label><span class="lbl small">${this._t("col_cost")}</span><input name="cost" type="number" min="0" step="any"></label></div><label><span class="lbl small">${this._t("note")}</span><input name="note" maxlength="200"></label><div class="row end"><button type="button" class="btn small" data-action="job_add_toggle">${this._t("cancel")}</button><button type="button" class="btn small primary" data-action="job_add">${this._t("add")}</button></div></form>`;
  }

  _do_job_add_toggle() {
    this._ui.addJob = !this._ui.addJob;
    this._updateHistory();
  }

  async _do_job_add(el) {
    const fields = this._formFields(el);
    if (!fields) return;
    const { data } = fields;
    const optNum = (v) => (v !== undefined && String(v).trim() !== "" ? Number(v) : null);
    const msg = {
      type: "workshop/job",
      op: "add",
      machine: data.machine,
      name: data.name.trim(),
      result: data.result || "finished",
      duration_min: optNum(data.duration_min),
      material_g: optNum(data.material_g),
      energy_kwh: optNum(data.energy_kwh),
      cost: optNum(data.cost),
      note: String(data.note || "").trim(),
    };
    try {
      await this._ws(msg);
      this._ui.addJob = false;
      this._toast(this._t("saved"));
      this._updateHistory(true);
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _filteredJobs(jobs) {
    const ui = this._ui;
    const q = (ui.jobSearch || "").trim().toLowerCase();
    return jobs.filter((j) =>
      (!ui.jobMachine || ui.jobMachine === "all" || j.machine === ui.jobMachine) &&
      (!ui.jobResult || ui.jobResult === "all" || j.result === ui.jobResult) &&
      (!q || `${j.name || ""} ${j.note || ""}`.toLowerCase().includes(q)),
    );
  }

  _csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  }

  _buildCsv(jobs, names) {
    const header = ["end", "job", "machine", "duration_s", "material", "unit", "energy_kwh", "cost", "result", "note"];
    const resin = new Set((this._view?.machines || []).filter((m) => m.kind === "resin").map((m) => m.id));
    const lines = [header.map((h) => this._csvCell(h)).join(",")];
    for (const j of jobs) {
      const unit = j.material_unit === "ml" || resin.has(j.machine) ? "ml" : "g";
      lines.push([j.end || "", j.name || "", names?.[j.machine] || j.machine || "", j.duration_s ?? "", j.material_g ?? "", unit, j.energy_kwh ?? "", j.cost ?? "", j.result || "", j.note || ""].map((val) => this._csvCell(val)).join(","));
    }
    return `\uFEFF${lines.join("\n")}\n`;
  }

  _do_export_csv() {
    const v = this._view;
    const period = this._ui.period;
    const to = Date.parse(v.now);
    const from = Date.parse(v.period_starts?.[period]) || to - 86400000;
    const names = Object.fromEntries((v.machines || []).map((m) => [m.id, m.name]));
    const jobs = this._filteredJobs(v.jobs.filter((job) => Date.parse(job.end) >= from && Date.parse(job.end) <= to));
    const blob = new Blob([this._buildCsv(jobs, names)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `workshop-jobs-${period}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _change_job_machine(el) {
    this._ui.jobMachine = el.value;
    this._updateHistory(true);
  }

  _change_job_result(el) {
    this._ui.jobResult = el.value;
    this._updateHistory(true);
  }

  _input_job_search(el) {
    this._ui.jobSearch = el.value;
    clearTimeout(this._jobSearchTimer);
    this._jobSearchTimer = setTimeout(() => {
      if (this._tab === "history") this._updateHistory(true);
    }, 250);
  }

  _do_job_edit(el) {
    const id = el.dataset.job || null;
    this._ui.editJob = this._ui.editJob === id ? null : id;
    this._updateHistory();
    // The jobs scroll in their own box: bring the whole editor into it, its Save button included.
    if (this._ui.editJob) this.shadowRoot.querySelector(".edit-row")?.scrollIntoView({ block: "nearest" });
  }

  async _do_job_save(el) {
    const form = el.closest("form");
    const id = form.dataset.job;
    const data = new FormData(form);
    const msg = {
      type: "workshop/job",
      op: "update",
      job: id,
      name: String(data.get("name") || "").trim(),
      result: String(data.get("result") || "finished"),
      note: String(data.get("note") || "").trim(),
    };
    const costRaw = String(data.get("cost") || "").trim();
    if (costRaw !== "") msg.cost = Number(costRaw);
    try {
      await this._ws(msg);
      this._ui.editJob = null;
      this._toast(this._t("saved"));
      this._updateHistory();
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  async _do_job_delete(el) {
    const { job, confirmed } = el.dataset;
    if (!confirmed) {
      const found = this._view.jobs.find((j) => j.id === job);
      if (!found) return;
      this._confirm = { text: `${found.name || this._t("untitled")} · ${this._t("delete")} ?`, action: "job_delete", data: { job } };
      this._render();
      return;
    }
    this._closeDialog();
    try {
      await this._ws({ type: "workshop/job", op: "delete", job });
      this._updateHistory();
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  // The jobs as a table, drawn as one card per job on a phone (styles.js); without `names`, no machine column.
  _jobsTable(jobs, names = null, opts = null) {
    if (!jobs.length) return `<p class="lbl">${this._t("no_jobs")}</p>`;
    const editable = Boolean(opts?.editable);
    const columns = ["end", "job", ...(names ? ["machine"] : []), "duration", "material", "cost", "result", ...(editable ? ["actions"] : [])];
    const resin = new Set((this._view?.machines || []).filter((m) => m.kind === "resin").map((m) => m.id));
    const rows = jobs.map((j) => {
      const editBtn = editable
        ? `<button type="button" class="btn small ghost" data-action="job_edit" data-job="${wsEsc(j.id)}" aria-label="${wsEsc(this._t("edit_job"))}">${wsIcon("M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z", 14)}</button><button type="button" class="btn small ghost" data-action="job_delete" data-job="${wsEsc(j.id)}" aria-label="${wsEsc(this._t("delete"))}">✕</button>`
        : "";
      const cells = {
        end: this._historyDate(Date.parse(j.end)),
        job: `${wsEsc(j.name || this._t("untitled"))}${j.note ? `<div class="lbl small job-note">${wsEsc(j.note)}</div>` : ""}`,
        machine: wsEsc(names?.[j.machine] || "—"),
        duration: wsDuration((j.duration_s || 0) / 60, this._locale),
        material: j.material_unit === "ml" || resin.has(j.machine) ? wsVolume(j.material_g, this._locale) : wsMass(j.material_g, this._locale),
        cost: this._money(j.cost),
        result: `<span class="pill ${WS_RESULT_TONE[j.result] || "idle"}">${this._t(`result_${j.result}`)}</span>`,
        actions: editBtn,
      };
      const row = `<tr>${columns.map((c) => `<td class="j-${c}">${cells[c]}</td>`).join("")}</tr>`;
      if (!editable || this._ui.editJob !== j.id) return row;
      const editor = `<tr class="edit-row"><td colspan="${columns.length}"><form class="editor inline-edit" data-form="job_edit" data-job="${wsEsc(j.id)}"><div class="grid3"><label><span class="lbl small">${this._t("col_job")}</span><input name="name" value="${wsEsc(j.name || "")}"></label><label><span class="lbl small">${this._t("col_result")}</span><select name="result">${this._resultOptions(j.result)}</select></label><label><span class="lbl small">${this._t("col_cost")}</span><input name="cost" type="number" min="0" step="any" value="${wsEsc(j.cost ?? "")}"></label></div><label><span class="lbl small">${this._t("note")}</span><input name="note" maxlength="200" value="${wsEsc(j.note || "")}"></label><div class="row end"><button type="button" class="btn small" data-action="job_edit" data-job="">${this._t("cancel")}</button><button type="button" class="btn small primary" data-action="job_save">${this._t("save")}</button></div></form></td></tr>`;
      return row + editor;
    });
    return `<div class="scrollx"><table class="jobs${names ? "" : " one"}"><thead><tr>${columns.map((c) => `<th class="j-${c}">${c === "actions" ? "" : this._t(`col_${c}`)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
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

  _do_curve_machine(el) {
    this._ui.curveMachine = el.dataset.machine;
    this._updateHistory();
  }

  _curveEntities() {
    const out = new Map();
    const add = (id, machine, label, key) => {
      if (id) out.set(id, { id, machine: machine.id, machineName: machine.name, label: `${label} · ${this._t(key)}` });
    };
    for (const m of this._machines()) {
      if (this._dualTools(m)) {
        add(m.equipment.left_nozzle_temp, m, m.name, "nozzle_left");
        add(m.equipment.right_nozzle_temp, m, m.name, "nozzle_right");
      } else add(m.entities.nozzle, m, m.name, "nozzle");
      for (const role of ["bed", "chamber", "temperature", "humidity", "power"]) add(m.entities[role], m, m.name, role);
      for (const unit of m.units) {
        for (const key of ["temperature", "humidity"]) add(unit.sensors?.[key], m, `${m.name} · ${unit.name || "AMS"}`, key);
      }
    }
    return [...out.values()];
  }

  _curves(from, to, period, title = "") {
    const ents = this._curveEntities();
    if (!ents.length || to <= from) return "";
    const machines = [...new Map(ents.map((e) => [e.machine, e.machineName]))];
    const sel = !title && machines.some(([id]) => id === this._ui.curveMachine) ? this._ui.curveMachine : "all";
    const filters = !title && machines.length > 1
      ? `<div class="row wrap curve-filters"><button type="button" class="fpill${sel === "all" ? " on" : ""}" data-action="curve_machine" data-machine="all">${this._t("all")}</button>${machines.map(([id, name]) => `<button type="button" class="fpill${sel === id ? " on" : ""}" data-action="curve_machine" data-machine="${wsEsc(id)}">${wsEsc(name)}</button>`).join("")}</div>`
      : "";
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
      const shown = group.filter((e) => sel === "all" || e.machine === sel);
      const labels = JSON.stringify([sel, this._locale, this._hass.config?.time_zone, shown.map((e) => [e.label, this._hass.states[e.id]?.attributes?.unit_of_measurement])]);
      if (series.labels !== labels) {
        series.cards = shown.map((e) => this._curveCard(e, series)).join("");
        series.labels = labels;
      }
      cards += series.cards;
    }
    const status = failed ? "state_error" : loading ? "loading" : !cards ? "no_readings" : null;
    return `<section class="card" aria-busy="${loading}">${title ? `<h2>${title}</h2>` : ""}${filters}${status ? `<span class="lbl">${this._t(status)}</span>` : ""}${cards ? `<div class="curves">${cards}</div>` : ""}</section>`;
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
    const x = (t) => Number((((t - from) / (to - from)) * 300).toFixed(1));
    const yPos = (y) => Number((max === min ? 50 : 92 - ((y - min) / (max - min)) * 84).toFixed(1));
    const segments = [];
    let seg = [];
    points.forEach(([t, y], i) => {
      if (i > 0 && !raw && t - points[i - 1][0] > step && seg.length) {
        segments.push(seg);
        seg = [];
      }
      const px = x(t);
      const py = yPos(y);
      seg.push([px, py]);
      if (!raw && (!points[i + 1] || points[i + 1][0] - t > step)) seg.push([x(Math.min(to, t + step)), py]);
    });
    if (seg.length) segments.push(seg);
    if (raw && segments.length) {
      const lastSeg = segments.at(-1);
      lastSeg.push([300, lastSeg.at(-1)[1]]);
    }
    const line = segments.map((s) => s.map(([px, py], i) => `${i ? "L" : "M"}${px} ${py}`).join("")).join("");
    const area = points.length >= 2
      ? `M${x(points[0][0])} 100${points.map(([t, y]) => `L${x(t)} ${yPos(y)}`).join("")}L${x(points.at(-1)[0])} 100Z`
      : segments.map((s) => `M${s[0][0]} 100${s.map(([px, py]) => `L${px} ${py}`).join("")}L${s.at(-1)[0]} 100Z`).join("");
    const last = points.at(-1)[1];
    const unitSuffix = unit ? ` ${wsEsc(unit)}` : "";
    return `<div class="card curve"><div class="row curve-head"><strong class="grow">${wsEsc(label)}</strong><strong class="curve-now">${fmt(last)}${unitSuffix}</strong></div><div class="lbl small curve-range">${fmt(min)} – ${fmt(max)}${unitSuffix}</div><svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${wsEsc(label)}"><path d="M0 33H300M0 66H300" class="grid"/><path d="${area}" class="area"/><path d="${line}" class="line"/></svg><div class="row lbl small"><span class="grow">${this._historyDate(from, style)}</span><span class="grow center">${this._historyDate((from + to) / 2, style)}</span><span>${this._historyDate(to, style)}</span></div></div>`;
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
