// ── History & costs tab: totals of a period, the curves of the last 24 h, the jobs and their cost ──
import { wsDay, wsDuration, wsEsc, wsMass, wsNum, wsTime } from "./format.js";

const WS_RESULT_TONE = { finished: "info", failed: "bad", cancelled: "idle", running: "ok" };

export class WorkshopHistory {
  _historyTab() {
    const v = this._view;
    const period = this._ui.period;
    const s = v.stats[period] || v.stats.today;
    const periods = ["today", "week", "days30", "month"]
      .map((p) => `<button class="fpill${period === p ? " on" : ""}" data-action="period" data-period="${p}">${this._t(`period_${p}`)}</button>`)
      .join("");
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
      .slice(0, 40)
      .map((j) => {
        const end = j.end ? new Date(j.end) : null;
        const when = end ? (end.toDateString() === new Date().toDateString() ? wsTime(end, this._locale) : `${wsDay(end, this._locale)} ${wsTime(end, this._locale)}`) : "—";
        return `<tr><td>${when}</td><td class="strong">${wsEsc(j.name || this._t("untitled"))}</td><td>${wsEsc(names[j.machine] || "—")}</td><td>${wsDuration((j.duration_s || 0) / 60, this._locale)}</td><td>${j.material_g !== null && j.material_g !== undefined ? wsMass(j.material_g, this._locale) : "—"}</td><td>${this._money(j.cost)}</td><td><span class="pill ${WS_RESULT_TONE[j.result] || "idle"}">${this._t(`result_${j.result}`)}</span></td></tr>`;
      })
      .join("");
    const table = rows
      ? `<div class="scrollx"><table><thead><tr><th>${this._t("col_end")}</th><th>${this._t("col_job")}</th><th>${this._t("col_machine")}</th><th>${this._t("col_duration")}</th><th>${this._t("col_material")}</th><th>${this._t("col_cost")}</th><th>${this._t("col_result")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="lbl">${this._t("no_jobs")}</p>`;
    return `<div class="row wrap">${periods}</div><section class="card"><div class="tiles six">${stats}</div></section><section class="card"><h2>${this._t("curves")}</h2><div class="curves">${this._curves()}</div></section><section class="card"><h2>${this._t("jobs_table")}</h2>${table}</section>`;
  }

  _do_period(el) {
    this._ui.period = el.dataset.period;
    this._render();
  }

  // The temperature, humidity and power entities of the machines, drawn from the recorder (fetched once a minute).
  _curveEntities() {
    const out = [];
    for (const m of this._machines()) {
      for (const role of ["nozzle", "bed", "chamber", "temperature", "humidity", "power"]) {
        if (m.entities[role]) out.push({ id: m.entities[role], label: `${m.name} · ${this._t(role === "power" ? "power" : role)}` });
      }
    }
    return out.slice(0, 9);
  }

  _curves() {
    const ents = this._curveEntities();
    const now = Date.now();
    if (!this._hist || now - this._hist.at > 60000) this._loadHistory(ents);
    const data = this._hist?.data || {};
    return ents
      .map(({ id, label }) => {
        const pts = (data[id] || []).map((p) => [p.lu ? p.lu * 1000 : Date.parse(p.last_updated || p.last_changed), Number(p.s ?? p.state)]).filter(([t, y]) => !Number.isNaN(t) && !Number.isNaN(y));
        const ys = pts.map((p) => p[1]);
        const min = ys.length ? Math.min(...ys) : 0;
        const max = ys.length ? Math.max(...ys) : 1;
        const from = now - 86400000;
        const path = pts.map(([t, y], i) => `${i ? "L" : "M"}${(((t - from) / 86400000) * 300).toFixed(1)} ${(92 - ((y - min) / (max - min || 1)) * 84).toFixed(1)}`).join("");
        const unit = this._hass.states[id]?.attributes?.unit_of_measurement || "";
        return `<div class="card curve"><div class="row"><strong class="grow">${wsEsc(label)}</strong><span class="lbl">${ys.length ? `${wsNum(min, this._locale)} – ${wsNum(max, this._locale)} ${wsEsc(unit)}` : "—"}</span></div><svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${wsEsc(label)}"><path d="M0 33H300M0 66H300" class="grid"/><path d="${path}" class="line"/></svg><div class="row lbl small"><span class="grow">−24 h</span><span class="grow center">−12 h</span><span>${this._t("now")}</span></div></div>`;
      })
      .join("");
  }

  async _loadHistory(ents) {
    if (this._histLoading || !ents.length) return;
    this._histLoading = true;
    try {
      const start = new Date(Date.now() - 86400000).toISOString();
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start, entity_ids: ents.map((e) => e.id), minimal_response: true, no_attributes: true });
      this._hist = { at: Date.now(), data: res };
      if (this._tab === "history") this._render();
    } catch (_err) {
      this._hist = { at: Date.now(), data: {} };
    } finally {
      this._histLoading = false;
    }
  }
}
