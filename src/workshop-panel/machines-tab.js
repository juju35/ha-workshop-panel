// ── Machines tab: the list by kind at the left, the chosen machine in full at the right ──
// With a single machine, already in full on the Workshop tab: its curves, its latest jobs and its upkeep instead.
import { WS_KINDS, WS_TONE } from "./constants.js";
import { drawingSvg } from "./drawings.js";
import { wsEsc, wsIcon, wsNum } from "./format.js";

const WS_LATEST = 5;

export class WorkshopMachines {
  _machinesTab() {
    const machines = this._machines();
    if (!machines.length) return `<div class="empty-state">${this._t("no_machines")}</div>`;
    const m = this._selectedMachine();
    if (machines.length === 1) return this._singleMachine(m);
    const list = WS_KINDS.filter((k) => machines.some((x) => x.kind === k))
      .map(
        (k) =>
          `<div class="glabel pad">${this._t(`kind_${k}`)}</div>${machines
            .filter((x) => x.kind === k)
            .map((x) => {
              const tone = WS_TONE[x.state] || "idle";
              return `<button class="li${x.id === m.id ? " sel" : ""}" data-action="select" data-machine="${x.id}" aria-pressed="${x.id === m.id}">${drawingSvg(x, 'width="52" height="44"')}<span class="grow"><strong>${wsEsc(x.name)}</strong><span class="st ${tone}">${wsEsc(this._stateLabel(x))}</span></span></button>`;
            })
            .join("")}`,
      )
      .join("");
    return `<div class="split"><aside class="card side">${list}</aside><div class="detail"><section class="card flat">${this._fullCard(m)}</section><section class="card"><h2>${this._t("details")}</h2>${this._machineInfo(m)}</section></div></div>`;
  }

  _machineInfo(m) {
    const info = (label, value) => `<div class="tile"><div class="lbl">${label}</div><strong>${value}</strong></div>`;
    const meter = this._hass.states[m.equipment?.total_usage_hours];
    const reported = meter?.state && Number.isFinite(Number(meter.state)) && meter.attributes.unit_of_measurement === "h";
    return `<div class="tiles">${[
      info(this._t("integration"), wsEsc(this._integration(m))),
      info(this._t("kind"), this._t(`kind_${m.kind}`)),
      info(this._t("model"), wsEsc([m.brand, m.model].filter(Boolean).join(" ") || "—")),
      info(`${this._t("machine_hours")} · ${reported ? "Bambu Lab" : "Workshop"}`, `${wsNum(reported ? meter.state : m.hours, this._locale, 2)} h`),
      info(this._t("jobs_done"), wsNum(m.jobs_done, this._locale)),
    ].join("")}</div>`;
  }

  _singleMachine(m) {
    const v = this._view;
    const to = Date.parse(v.now);
    const head = (title, tab) => `<div class="row section-head"><h2 class="grow">${title}</h2><button class="btn small" data-tab="${tab}" aria-label="${wsEsc(`${this._t(`tab_${tab}`)} · ${this._t("all")}`)}">${this._t("all")} ${wsIcon("M9 6l6 6-6 6", 14)}</button></div>`;
    const jobs = v.jobs.filter((j) => j.machine === m.id).slice(0, WS_LATEST);
    const tasks = v.tasks.filter((t) => t.machine === m.id).slice(0, WS_LATEST); // the most urgent first
    return `<section class="card" data-key="about"><div class="row wrap about">${drawingSvg(m, 'width="52" height="44"')}<strong class="mname">${wsEsc(m.name)}</strong>${this._pill(m)}</div>${this._errorLine(m)}${this._machineInfo(m)}</section>
      ${this._curves(Date.parse(v.period_starts?.hours24) || to - 86400000, to, "hours24", this._t("curves"))}
      <section class="card" data-key="jobs">${head(this._t("recent_jobs"), "history")}${this._jobsTable(jobs)}</section>
      <section class="card" data-key="tasks">${head(this._t("tab_upkeep"), "upkeep")}${tasks.map((t) => this._taskRow(t)).join("") || `<p class="lbl">${this._t("no_tasks")}</p>`}</section>`;
  }
}
