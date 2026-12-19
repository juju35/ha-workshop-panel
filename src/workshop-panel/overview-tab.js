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
    const kpi = (icon, label, value, tone) => `<div class="kpi"><span class="kicon ${tone}">${wsIcon(icon, 18)}</span><span class="lbl">${label}</span><strong>${value}</strong></div>`;
    return `<section class="card kpis">${[
      kpi("M4 3h16v18H4zM8 15h8M10 7h4", this._t("kpi_machines"), wsNum(machines.length, this._locale), "info"),
      kpi("M3 17l6-6 4 4 8-8", this._t("kpi_running"), wsNum(v.running, this._locale), "warn"),
      kpi("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", this._t("kpi_spools"), wsNum(this._allSpools().length, this._locale), "violet"),
      kpi("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", this._t("kpi_low"), wsNum(v.low_stock.length, this._locale), "bad"),
    ].join("")}</section>`;
  }

  _alerts() {
    const alerts = this._view.alerts;
    if (!alerts.length) return "";
    const rows = alerts
      .map((a) => {
        const text = a.kind === "task" ? this._taskName({ ...a, name: a.text }) : a.text || this._t(`state_${a.state}`);
        const tab = a.kind === "task" ? "upkeep" : "machines";
        return `<button class="alert-row" data-action="alert" data-machine="${a.machine}" data-target="${tab}">${wsIcon("M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", 18)}<strong>${wsEsc(a.name)}</strong><span class="grow">${wsEsc(text || "")}</span>${wsIcon("M9 6l6 6-6 6", 16)}</button>`;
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
    return `<section class="card"><div class="row wrap"><h2 class="grow">${this._t("bench")}</h2>${filters}</div><div class="bench">${groups}</div></section>`;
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
    if (machines.length === 1) return `<section class="card flat">${this._fullCard(first)}</section>`;
    return `<section class="card">${active.length ? head : ""}${first ? this._fullCard(first) : ""}${others.map((m) => this._compactRow(m)).join("")}</section>`;
  }

  _timeline() {
    const v = this._view;
    const jobs = v.timeline;
    const stats = v.stats.today;
    const names = Object.fromEntries(this._machines().map((m) => [m.id, m.name]));
    const lanes = [...new Set(jobs.map((j) => j.machine))].filter((id) => names[id]);
    if (!lanes.length) return "";
    const start = new Date(v.now);
    start.setHours(8, 0, 0, 0);
    const first = Math.min(start.getTime(), ...jobs.map((j) => Date.parse(j.start)));
    const from = new Date(first);
    from.setMinutes(0, 0, 0);
    const to = Math.max(from.getTime() + 14 * 3600000, Date.parse(v.now) + 2 * 3600000);
    const span = to - from.getTime();
    const pos = (t) => Math.max(0, Math.min(100, ((t - from.getTime()) / span) * 100));
    const hours = [];
    for (let t = from.getTime(); t <= to; t += 2 * 3600000) if (pos(t) < 96) hours.push(`<span style="left:${pos(t)}%">${wsTime(new Date(t), this._locale)}</span>`);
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
    const pills = `<span class="pill info">${this._t("n_done", { n: stats.finished })}</span>${stats.failed ? `<span class="pill bad">${this._t("n_failed", { n: stats.failed })}</span>` : ""}`;
    const body = `<div class="scrollx"><div class="timeline"><div class="hours">${hours.join("")}</div><div class="lanes">${rows}<div class="nowline" style="left:calc(140px + (100% - 140px) * ${pos(Date.parse(v.now)) / 100})"></div></div></div></div>`;
    return `<section class="card"><div class="row wrap"><h2 class="grow">${this._t("today")}</h2>${pills}</div>${body}</section>`;
  }

  _environment(u) {
    const values = [];
    if (u.temperature != null) values.push(`${wsNum(u.temperature, this._locale, 1)} °C`);
    if (u.humidity != null) values.push(`${wsNum(u.humidity, this._locale)} %`);
    const d = u.drying;
    if (d?.active) {
      const target = d.target > 0 ? ` ${wsNum(d.target, this._locale)} °C` : "";
      values.push(`${this._t("drying")}${target}`);
      if (d.minutes > 0) values.push(wsDuration(d.minutes, this._locale));
    } else if (d?.active === false) {
      values.push(`${this._t("drying")} : ${this._t("state_idle")}`);
    }
    return values.join(" · ");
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
        return `<section class="card unit"><div class="uhead"><strong>${wsEsc(u.name || current.name)}</strong><span class="grow"></span><span class="lbl env">${env}</span></div>${u.slots.map((s, j) => this._slotRow(s, j + 1)).join("")}</section>`;
      })
      .join("");
    const stock = this._view.low_stock
      .slice(0, 6)
      .map((r) => `<div class="slot">${this._spool(r.color, r.material)}<div class="grow"><strong>${wsEsc(r.name)}</strong><div class="lbl">${wsEsc(this._t(`source_${r.source}`))}${r.location ? ` · ${wsEsc(r.location)}` : ""}</div></div><span class="lbl num">${wsMass(r.remaining_g, this._locale)}</span></div>`)
      .join("");
    if (!units && !stock) return "";
    const free = stock ? `<section class="card unit"><div class="uhead"><strong>${this._t("kpi_low")}</strong></div>${stock}</section>` : "";
    const title = units ? `<div class="row wrap"><h2 class="grow">${this._t("loaded")}</h2>${withUnits.length > 1 ? pills : ""}</div>` : "";
    return `<section class="loaded">${title}<div class="units">${units}</div>${free}</section>`;
  }
}
