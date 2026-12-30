// ── Upkeep tab: the tasks of each machine, how far they are, marked done in one click; a task added by hand ──
import { wsDay, wsEsc, wsIcon, wsNum } from "./format.js";

const WS_TASK_TONE = { overdue: "bad", soon: "warn", ok: "ok", offline: "idle" };

export class WorkshopUpkeep {
  _taskName(t) {
    const name = t.key ? this._t(`task_${t.key}`) : t.name || "—";
    return t.slot != null ? `${name} #${t.slot}` : t.head ? `${name} · ${t.name}` : name;
  }

  _taskWhen(t) {
    if (t.left == null) return this._t("state_offline");
    const count = Math.abs(t.left);
    const digits = t.unit === "hours" && !Number.isInteger(t.left) ? 1 : 0;
    const n = wsNum(count, this._locale, digits);
    return this._t(`${t.left < 0 ? "late" : "left"}_${t.unit}`, { n, count: digits ? count : Math.round(count) });
  }

  _taskButtons(t, available = true) {
    const done = available ? `<button class="btn small" data-action="task_done" data-task="${t.id}">${this._t("mark_done")}</button>` : "";
    const edit = !t.head ? `<button type="button" class="btn small ghost" data-action="task_edit" data-task="${t.id}" aria-label="${wsEsc(this._t("edit_task"))}">${wsIcon("M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z", 14)}</button>` : "";
    return `${done}${edit}<button class="btn small ghost" data-action="task_delete" data-task="${t.id}" aria-label="${wsEsc(this._t("delete"))}">✕</button>`;
  }

  _taskRow(t, machine = "") {
    const tone = WS_TASK_TONE[t.state];
    const zone = this._hass.config?.time_zone;
    const log = t.log?.length
      ? `<details class="task-log"><summary class="lbl small">${wsEsc(this._t("history_log"))} · ${t.log.length}</summary><div class="lbl small">${t.log.map((d) => wsDay(d, this._locale, zone)).join(" · ")}</div></details>`
      : "";
    const editor = !t.head && this._ui.editTask === t.id
      ? `<form class="editor inline-edit" data-form="task_edit" data-task="${wsEsc(t.id)}"><div class="grid3"><label><span class="lbl small">${this._t("task_name")}</span><input name="name" value="${wsEsc(t.name || "")}"></label><label><span class="lbl small">${this._t("every_hours")}</span><input name="every_hours" type="number" min="0" step="any" value="${wsEsc(t.every_hours ?? "")}"></label><label><span class="lbl small">${this._t("every_jobs")}</span><input name="every_jobs" type="number" min="0" step="1" value="${wsEsc(t.every_jobs ?? "")}"></label><label><span class="lbl small">${this._t("every_days")}</span><input name="every_days" type="number" min="0" step="1" value="${wsEsc(t.every_days ?? "")}"></label></div><div class="row end"><button type="button" class="btn small" data-action="task_edit" data-task="">${this._t("cancel")}</button><button type="button" class="btn small primary" data-action="task_save">${this._t("save")}</button></div></form>`
      : "";
    return `<div class="task" data-key="${t.id}"><div class="task-info"><strong>${wsEsc(this._taskName(t))}</strong>${machine ? `<div class="lbl">${wsEsc(machine)}</div>` : ""}${log}</div><div class="task-prog"><div class="bar"><div class="${tone}" style="width:${Math.min(100, t.ratio * 100)}%"></div></div><span class="lbl small">${wsEsc(this._taskWhen(t))}</span></div><span class="pill ${tone}">${this._t(t.state === "offline" ? "state_offline" : `upkeep_${t.state}`)}</span><div class="task-actions">${this._taskButtons(t, !t.head || t.left != null)}</div>${editor}</div>`;
  }

  _do_task_edit(el) {
    const id = el.dataset.task || null;
    this._ui.editTask = this._ui.editTask === id ? null : id;
    this._render();
  }

  async _do_task_save(el) {
    const form = el.closest("form");
    const data = Object.fromEntries(new FormData(form));
    const num = (v) => (v === "" || v === undefined ? null : Number(v));
    const every = { every_hours: num(data.every_hours), every_jobs: num(data.every_jobs), every_days: num(data.every_days) };
    if (!Object.values(every).some((n) => n > 0)) return;
    const payload = { op: "update", task: form.dataset.task, ...every };
    if (data.name !== undefined && data.name.trim()) payload.name = data.name.trim();
    if (await this._task(payload)) {
      this._ui.editTask = null;
      this._toast(this._t("saved"));
      this._render();
    }
  }

  _reminderForm(m, ref, label, head = false) {
    const units = head ? ["hours"] : ["days", "jobs", "hours"];
    const choices = units.map((u) => `<option value="every_${u}">${this._t(`every_${u}`)}</option>`).join("");
    const unit = head ? `<span class="lbl small">${this._t("every_hours")}</span>` : `<select name="unit">${choices}</select>`;
    return `<form class="reminder" data-form="reminder" data-machine="${wsEsc(m.id)}" data-ref="${wsEsc(ref)}" data-label="${wsEsc(label)}" data-head="${head}">
      <label>${unit}<input aria-label="${wsEsc(label)}" name="interval" type="number" required min="1" step="1" inputmode="numeric"></label>
      <div class="row wrap"><button type="submit" class="btn small primary">${this._t("add")}</button><button type="button" class="btn small ghost" data-action="remind">${this._t("cancel")}</button></div></form>`;
  }

  _rackUpkeep(m, tasks) {
    if (!m.heads?.length) return "";
    const open = this._ui.reminder?.machine === m.id ? this._ui.reminder.ref : null;
    const button = (ref, label) => `<button class="btn small" data-action="remind" data-machine="${wsEsc(m.id)}" data-ref="${wsEsc(ref)}" aria-expanded="${open === ref}">${wsEsc(label)}</button>`;
    const heads = m.heads.map(({ entity, ref, slot, hours }) => {
      const state = this._hass.states[entity];
      const status = state ? this._hass.formatEntityState?.(state) || state.state : this._t("state_offline");
      const diameter = state?.attributes.nozzle_diameter;
      const detail = [diameter ? `${wsNum(diameter, this._locale, 1)} mm` : "", `${wsNum(hours, this._locale, 2)} h`].filter(Boolean).join(" · ");
      const task = ref && tasks.find((t) => t.machine === m.id && t.head === ref);
      let action = "";
      if (task) {
        action = `<span class="pill ${WS_TASK_TONE[task.state]}">${wsEsc(this._taskWhen(task))}</span><div class="row wrap">${this._taskButtons(task, hours != null)}</div>`;
      } else if (ref && hours != null) {
        action = open === ref ? this._reminderForm(m, ref, `#${slot}`, true) : button(ref, this._t("track_head"));
      }
      return `<div class="tile tool${state?.state === "mounted" ? " active" : ""}" data-key="${wsEsc(ref || entity)}"><strong>#${wsEsc(slot)} · ${wsEsc(status)}</strong><span class="lbl">${detail}</span>${action}</div>`;
    }).join("");
    const labels = { filter: this._t("task_replace_filter"), cutter: this._t("task_replace_cutter"), ams: `${this._t("task_replace_desiccant")} · AMS` };
    const shortcuts = Object.entries(labels).map(([ref, label]) => button(ref, `+ ${label}`)).join("");
    const total = this._hass.states[m.equipment?.total_usage_hours];
    const usage = total && Number.isFinite(Number(total.state)) ? ` · Bambu Lab · ${wsNum(total.state, this._locale, 2)} ${wsEsc(total.attributes.unit_of_measurement || "h")}` : "";
    return `<section class="card rack-care" data-key="rack-${wsEsc(m.id)}"><h2>${wsEsc(m.name)} · Hotend Rack${usage}</h2><div class="heads">${heads}</div>
      <div class="row wrap">${shortcuts}</div>${Object.hasOwn(labels, open) ? this._reminderForm(m, open, labels[open]) : ""}</section>`;
  }

  _do_remind(el) {
    const { machine, ref } = el.dataset;
    const old = this._ui.reminder;
    this._ui.reminder = !ref || (old?.ref === ref && old.machine === machine) ? null : { machine, ref };
    this._render();
    this.shadowRoot.querySelector(".reminder input")?.focus();
  }

  async _addReminder(form) {
    const { machine, ref, label, head } = form.dataset;
    const data = new FormData(form);
    const interval = Number(data.get("interval"));
    if (!Number.isInteger(interval) || interval < 1 || this._savingReminder) return;
    const args = head === "true" ? { head: ref, every_hours: interval } : { [data.get("unit")]: interval };
    this._savingReminder = true;
    const selected = this._ui.reminder;
    try {
      if (await this._task({ op: "add", machine, name: label, ...args }) && selected === this._ui.reminder) {
        this._ui.reminder = null;
        if (this._tab === "upkeep") this._render();
      }
    } finally {
      this._savingReminder = false;
    }
  }

  _upkeepTab() {
    const tasks = this._view.tasks;
    const machines = this._machines();
    const ids = new Set(machines.map((m) => m.id));
    const sel = this._ui.upkeepMachine;
    const shown = tasks.filter((t) => ids.has(t.machine) && (sel === "all" || t.machine === sel));
    const count = (state) => shown.filter((t) => t.state === state).length;
    const kpi = (label, n, tone) => `<div class="kpi"><span class="kicon ${tone}">${wsNum(n, this._locale)}</span><span class="lbl">${label}</span></div>`;
    const filter = ["all", ...machines.map((m) => m.id)]
      .map((id) => `<button class="fpill${sel === id ? " on" : ""}" data-action="upkeep_machine" data-machine="${id}">${id === "all" ? this._t("all") : wsEsc(machines.find((m) => m.id === id)?.name)}</button>`)
      .join("");
    const racks = machines.filter((m) => sel === "all" || sel === m.id).map((m) => this._rackUpkeep(m, shown)).join("");
    const rows = shown
      .filter((t) => !t.head || t.slot == null)
      .map((t) => this._taskRow(t, t.machine_name))
      .join("");
    const recent = shown
      .filter((t) => t.log?.length)
      .map((t) => ({ t, at: t.done_at }))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6)
      .map(({ t, at }) => `<div class="erow"><strong class="grow">${wsEsc(this._taskName(t))}</strong><span class="lbl">${wsEsc(t.machine_name)}</span><span class="lbl">${wsDay(at, this._locale, this._hass.config?.time_zone)}</span></div>`)
      .join("");
    const options = machines.map((m) => `<option value="${m.id}" ${sel === m.id ? "selected" : ""}>${wsEsc(m.name)}</option>`).join("");
    const form = `<section class="card"><h2>${this._t("add_task")}</h2><form class="form task-add-form" data-form="task"><label><span class="lbl small">${this._t("col_machine")}</span><select name="machine">${options}</select></label><label class="grow2"><span class="lbl small">${this._t("task_name")}</span><input name="name" required></label><label><span class="lbl small">${this._t("every_hours")}</span><input name="every_hours" type="number" min="0" step="any"></label><label><span class="lbl small">${this._t("every_jobs")}</span><input name="every_jobs" type="number" min="0" step="1"></label><label><span class="lbl small">${this._t("every_days")}</span><input name="every_days" type="number" min="0" step="1"></label><button class="btn primary" data-action="task_add" type="button">${this._t("add")}</button></form></section>`;
    return `<section class="card kpis">${kpi(this._t("upkeep_overdue"), count("overdue"), "bad")}${kpi(this._t("upkeep_soon"), count("soon"), "warn")}${kpi(this._t("upkeep_ok"), count("ok"), "ok")}</section>${machines.length > 1 ? `<div class="row wrap">${filter}</div>` : ""}${racks}<section class="card" data-key="todo"><h2>${this._t("todo")}</h2>${rows || `<p class="lbl">${this._t("no_tasks")}</p>`}</section>${recent ? `<section class="card" data-key="recent"><h2>${this._t("recently_done")}</h2>${recent}</section>` : ""}${form}`;
  }

  _do_upkeep_machine(el) {
    this._ui.upkeepMachine = el.dataset.machine;
    this._render();
  }

  async _task(msg) {
    try {
      await this._ws({ type: "workshop/task", ...msg });
      return true;
    } catch (err) {
      this._toast(err.message || String(err));
      return false;
    }
  }

  _do_task_done(el) {
    this._task({ op: "done", task: el.dataset.task });
  }

  _do_task_delete(el) {
    const { task, confirmed } = el.dataset;
    if (!confirmed) {
      const found = this._view.tasks.find((t) => t.id === task);
      if (!found) return;
      const what = [found.machine_name, this._taskName(found), this._t("delete")].filter(Boolean).join(" · ");
      this._confirm = { text: `${what} ?`, action: "task_delete", data: { task } };
      this._render();
      return;
    }
    this._closeDialog();
    this._task({ op: "delete", task });
  }

  async _do_task_add(el) {
    const fields = this._formFields(el);
    if (!fields) return;
    const { form, data } = fields;
    const num = (v) => (v === "" || v === undefined ? null : Number(v));
    const every = { every_hours: num(data.every_hours), every_jobs: num(data.every_jobs), every_days: num(data.every_days) };
    if (!Object.values(every).some((n) => n > 0)) {
      // The browser's own message, in the user's language, on the first interval.
      const first = form.elements.every_hours;
      first.value = "";
      first.required = true;
      first.reportValidity();
      first.required = false;
      return;
    }
    if (await this._task({ op: "add", machine: data.machine, name: data.name.trim(), ...every })) form.reset();
  }
}
