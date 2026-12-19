// ── Upkeep tab: the tasks of each machine, how far they are, marked done in one click; a task added by hand ──
import { wsDay, wsEsc, wsNum } from "./format.js";

const WS_TASK_TONE = { overdue: "bad", soon: "warn", ok: "ok" };

export class WorkshopUpkeep {
  _taskName(t) {
    return t.key ? this._t(`task_${t.key}`) : t.name || "—";
  }

  _taskWhen(t) {
    const n = wsNum(Math.abs(t.left), this._locale, t.unit === "hours" ? 0 : 0);
    return this._t(`${t.left < 0 ? "late" : "left"}_${t.unit}`, { n });
  }

  _upkeepTab() {
    const tasks = this._view.tasks;
    const machines = this._machines();
    const ids = new Set(machines.map((m) => m.id));
    const sel = this._ui.upkeepMachine;
    const shown = tasks.filter((t) => ids.has(t.machine) && (sel === "all" || t.machine === sel));
    const count = (state) => tasks.filter((t) => ids.has(t.machine) && t.state === state).length;
    const kpi = (label, n, tone) => `<div class="kpi"><span class="kicon ${tone}">${wsNum(n, this._locale)}</span><span class="lbl">${label}</span></div>`;
    const filter = ["all", ...machines.filter((m) => tasks.some((t) => t.machine === m.id)).map((m) => m.id)]
      .map((id) => `<button class="fpill${sel === id ? " on" : ""}" data-action="upkeep_machine" data-machine="${id}">${id === "all" ? this._t("all") : wsEsc(machines.find((m) => m.id === id)?.name)}</button>`)
      .join("");
    const rows = shown
      .map(
        (t) =>
          `<div class="task"><div class="grow2"><strong>${wsEsc(this._taskName(t))}</strong><div class="lbl">${wsEsc(t.machine_name)}</div></div><div class="grow"><div class="bar"><div class="${WS_TASK_TONE[t.state]}" style="width:${Math.min(100, t.ratio * 100)}%"></div></div><span class="lbl small">${wsEsc(this._taskWhen(t))}</span></div><span class="pill ${WS_TASK_TONE[t.state]}">${this._t(`upkeep_${t.state}`)}</span><button class="btn small" data-action="task_done" data-task="${t.id}">${this._t("mark_done")}</button><button class="btn small ghost" data-action="task_delete" data-task="${t.id}" aria-label="${wsEsc(this._t("delete"))}">✕</button></div>`,
      )
      .join("");
    const recent = shown
      .filter((t) => t.log?.length)
      .map((t) => ({ t, at: t.done_at }))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6)
      .map(({ t, at }) => `<div class="erow"><strong class="grow">${wsEsc(this._taskName(t))}</strong><span class="lbl">${wsEsc(t.machine_name)}</span><span class="lbl">${wsDay(at, this._locale)}</span></div>`)
      .join("");
    const options = machines.map((m) => `<option value="${m.id}" ${sel === m.id ? "selected" : ""}>${wsEsc(m.name)}</option>`).join("");
    const form = `<section class="card"><h2>${this._t("add_task")}</h2><form class="form" data-form="task"><label><span class="lbl small">${this._t("col_machine")}</span><select name="machine">${options}</select></label><label class="grow2"><span class="lbl small">${this._t("task_name")}</span><input name="name" required></label><label><span class="lbl small">${this._t("every_hours")}</span><input name="every_hours" type="number" min="0" step="any"></label><label><span class="lbl small">${this._t("every_jobs")}</span><input name="every_jobs" type="number" min="0" step="1"></label><label><span class="lbl small">${this._t("every_days")}</span><input name="every_days" type="number" min="0" step="1"></label><button class="btn primary" data-action="task_add" type="button">${this._t("add")}</button></form></section>`;
    return `<section class="card kpis">${kpi(this._t("upkeep_overdue"), count("overdue"), "bad")}${kpi(this._t("upkeep_soon"), count("soon"), "warn")}${kpi(this._t("upkeep_ok"), count("ok"), "ok")}</section><div class="row wrap">${filter}</div><section class="card"><h2>${this._t("todo")}</h2>${rows || `<p class="lbl">${this._t("no_tasks")}</p>`}</section>${recent ? `<section class="card"><h2>${this._t("recently_done")}</h2>${recent}</section>` : ""}${form}`;
  }

  _do_upkeep_machine(el) {
    this._ui.upkeepMachine = el.dataset.machine;
    this._render();
  }

  async _task(msg) {
    try {
      await this._ws({ type: "workshop/task", ...msg });
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _do_task_done(el) {
    this._task({ op: "done", task: el.dataset.task });
  }

  _do_task_delete(el) {
    this._task({ op: "delete", task: el.dataset.task });
  }

  _do_task_add(el) {
    const fields = this._formFields(el);
    if (!fields) return;
    const { form, data } = fields;
    const num = (v) => (v === "" || v === undefined ? null : Number(v));
    this._task({ op: "add", machine: data.machine, name: data.name.trim(), every_hours: num(data.every_hours), every_jobs: num(data.every_jobs), every_days: num(data.every_days) });
    form.reset();
  }
}
