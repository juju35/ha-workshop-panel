// ── Machines tab: the list by kind at the left, the chosen machine in full at the right ──
import { WS_KINDS, WS_TONE } from "./constants.js";
import { drawingSvg } from "./drawings.js";
import { wsEsc, wsNum } from "./format.js";

export class WorkshopMachines {
  _machinesTab() {
    const machines = this._machines();
    if (!machines.length) return `<div class="empty-state">${this._t("no_machines")}</div>`;
    const m = this._selectedMachine();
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
    const info = (label, value) => `<div class="tile"><div class="lbl">${label}</div><strong>${value}</strong></div>`;
    const meter = this._hass.states[m.equipment?.total_usage_hours];
    const reported = meter?.state && Number.isFinite(Number(meter.state)) && meter.attributes.unit_of_measurement === "h";
    const roles = (m.state === "offline" || m.switch_on === false ? [] : Object.entries(m.entities))
      .map(([role, id]) => `<div class="erow"><span class="lbl">${this._roleLabel(role)}</span><code>${wsEsc(id)}</code></div>`)
      .join("");
    return `<div class="split">${machines.length > 1 ? `<aside class="card side">${list}</aside>` : ""}<div class="detail"><section class="card flat">${this._fullCard(m)}</section><section class="card"><h2>${this._t("details")}</h2><div class="tiles">${[
      info(this._t("integration"), m.manual ? this._t("manual") : wsEsc(m.integration)),
      info(this._t("kind"), this._t(`kind_${m.kind}`)),
      info(this._t("model"), wsEsc([m.brand, m.model].filter(Boolean).join(" ") || "—")),
      info(`${this._t("machine_hours")} · ${reported ? "Bambu Lab" : "Workshop"}`, `${wsNum(reported ? meter.state : m.hours, this._locale, 2)} h`),
      info(this._t("jobs_done"), wsNum(m.jobs_done, this._locale)),
    ].join("")}</div>${roles ? `<details class="entity-list" data-key="${wsEsc(m.id)}"><summary>${this._t("entities")}</summary><div class="erows">${roles}</div></details>` : ""}</section></div></div>`;
  }
}
