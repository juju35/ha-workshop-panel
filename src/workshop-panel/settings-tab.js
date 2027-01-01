// ── Settings tab: the machines (shown, changed, added from their entities), sources, costs, notifications, display ──
import { WS_KINDS, WS_ROLES_BY_KIND } from "./constants.js";
import { DRAWING_KEYS, drawingSvg } from "./drawings.js";
import { wsDownload, wsEdited, wsEsc } from "./format.js";

// Entities a role can take, by domain.
const WS_ROLE_DOMAINS = {
  switch: ["switch", "fan"],
  light: ["light"],
  camera: ["camera"],
  running: ["binary_sensor"],
  speed: ["sensor", "select"],
};

export class WorkshopSettings {
  _settingsTab() {
    const v = this._view;
    const o = v.options;
    const toggle = (key, label, help = "") =>
      `<label class="trow"><span class="grow"><strong>${label}</strong>${help ? `<span class="lbl">${help}</span>` : ""}</span><input type="checkbox" class="switch" name="${key}" ${o[key] ? "checked" : ""}></label>`;
    const field = (key, label, type = "number", step = "any") =>
      `<label><span class="lbl small">${label}</span><input name="${key}" type="${type}" step="${step}" ${type === "number" ? 'min="0" required' : ""} value="${wsEsc(o[key])}"></label>`;
    // The notify actions of Home Assistant; the saved one stays in the list while its phone is away. send_message asks for
    // an entity, which the workshop does not send.
    const notifiers = Object.keys(this._hass.services?.notify || {}).filter((s) => s !== "send_message").map((s) => `notify.${s}`).sort();
    const saved = o.notify && !o.notify.includes(".") ? `notify.${o.notify}` : o.notify || "";
    const notify = ["", ...new Set([...(saved ? [saved] : []), ...notifiers])]
      .map((s) => `<option value="${wsEsc(s)}" ${s === saved ? "selected" : ""}>${wsEsc(s || this._t("notify_none"))}</option>`)
      .join("");
    const sources = ["ams", "spoolman", "filament_manager", "spooltracker"]
      .map((s) => `<label class="trow"><span class="grow"><strong>${this._t(`source_${s}`)}</strong></span><input type="checkbox" class="switch" name="source_${s}" ${o.sources.includes(s) ? "checked" : ""}></label>`)
      .join("");
    const hide = ["off", "everyone"].map((h) => `<option value="${h}" ${o.hide_header === h ? "selected" : ""}>${this._t(`hide_header_${h}`)}</option>`).join("");
    const size = ["normal", "tall"].map((h) => `<option value="${h}" ${(o.phone_header || "normal") === h ? "selected" : ""}>${this._t(`phone_${h}`)}</option>`).join("");
    const priceSensors = `<datalist id="ws-dl-price">${Object.keys(this._hass.states).filter((id) => id.startsWith("sensor.")).sort().map((id) => `<option value="${wsEsc(id)}">`).join("")}</datalist>`;
    const save = (form) => `<div class="row end"><button class="btn primary" type="button" data-action="save_settings" data-form="${form}">${this._t("save")}</button></div>`;
    const backupMode = this._ui.backupMode || "merge";
    const backupModes = ["merge", "replace"]
      .map((mode) => `<option value="${mode}" ${backupMode === mode ? "selected" : ""}>${this._t(`backup_${mode}`)}</option>`)
      .join("");
    return `${this._machineSettings()}
      <div class="cols">
        <div class="col">
          <section class="card"><h2>${this._t("sources_section")}</h2><form data-form="sources">${sources}${save("sources")}</form></section>
          <section class="card"><h2>${this._t("automations_section")}</h2><form data-form="auto">${toggle("auto_off", this._t("auto_off"))}<div class="grid2">${field("auto_off_temp", this._t("auto_off_temp"), "number", "1")}${field("auto_off_delay", this._t("auto_off_delay"), "number", "1")}</div>${toggle("extractor_follow", this._t("extractor_follow"))}<div class="grid2">${field("extractor_delay", this._t("extractor_delay"), "number", "1")}<label><span class="lbl small">${this._t("air_quality_threshold")}</span><input name="air_quality_threshold" type="number" min="0" step="any" value="${wsEsc(o.air_quality_threshold ?? 0)}"></label></div>${toggle("dryer_auto_off", this._t("dryer_auto_off"))}<div class="grid2"><label><span class="lbl small">${this._t("dryer_humidity")}</span><input name="dryer_humidity" type="number" min="0" max="100" step="1" value="${wsEsc(o.dryer_humidity ?? 15)}"></label><label><span class="lbl small">${this._t("dryer_max_hours")}</span><input name="dryer_max_hours" type="number" min="0" max="48" step="any" value="${wsEsc(o.dryer_max_hours ?? 6)}"></label></div><h3 class="subhead">${this._t("safety_section")}</h3><div class="grid2"><label><span class="lbl small">${this._t("pause_alert_min")}</span><input name="pause_alert_min" type="number" min="0" max="1440" step="1" value="${wsEsc(o.pause_alert_min ?? 0)}"></label><label><span class="lbl small">${this._t("hot_idle_temp")}</span><input name="hot_idle_temp" type="number" min="0" max="350" step="1" value="${wsEsc(o.hot_idle_temp ?? 0)}"></label></div>${save("auto")}</form></section>
          <section class="card"><h2>${this._t("display_section")}</h2><form data-form="display" class="stack"><label><span class="lbl small">${this._t("hide_header")}</span><select name="hide_header">${hide}</select></label><label><span class="lbl small">${this._t("phone_header")}</span><select name="phone_header">${size}</select></label>${toggle("badge", this._t("badge"))}${save("display")}</form></section>
        </div>
        <div class="col">
          <section class="card"><h2>${this._t("costs_section")}</h2><form data-form="costs" class="grid2">${priceSensors}${field("electricity_price", this._t("electricity_price"))}${field("filament_price", this._t("filament_price"))}${field("resin_price", this._t("resin_price"))}${field("wear_price", this._t("wear_price"))}<label class="span2"><span class="lbl small">${this._t("monthly_budget")}</span><input name="monthly_budget" type="number" min="0" step="any" value="${wsEsc(o.monthly_budget ?? 0)}"></label><label class="span2"><span class="lbl small">${this._t("electricity_price_entity")}</span><input name="electricity_price_entity" list="ws-dl-price" value="${wsEsc(o.electricity_price_entity || "")}" placeholder="sensor.…"></label></form><p class="lbl">${this._t("costs_help")}</p>${save("costs")}</section>
          <section class="card"><h2>${this._t("notify_section")}</h2><form data-form="notify"><label><span class="lbl small">${this._t("notify_service")}</span><select name="notify">${notify}</select></label><span class="lbl small">${this._t("notify_service_help")}</span>${toggle("notify_end", this._t("notify_end"))}${toggle("notify_error", this._t("notify_error"))}${toggle("notify_low_stock", this._t("notify_low_stock"))}${toggle("notify_upkeep", this._t("notify_upkeep"))}${field("low_stock_grams", this._t("low_stock_grams"), "number", "1")}<div class="grid2"><label><span class="lbl small">${this._t("quiet_start")}</span><input type="time" name="quiet_start" value="${wsEsc(o.quiet_start || "")}"></label><label><span class="lbl small">${this._t("quiet_end")}</span><input type="time" name="quiet_end" value="${wsEsc(o.quiet_end || "")}"></label></div>${toggle("quiet_allow_errors", this._t("quiet_allow_errors"))}${save("notify")}</form></section>
          <section class="card"><h2>${this._t("backup_section")}</h2><p class="lbl">${this._t("backup_help")}</p><div class="stack"><select name="backup_mode" aria-label="${wsEsc(this._t("backup_import"))}" data-change="backup_mode">${backupModes}</select><div class="row wrap end"><button type="button" class="btn small" data-action="backup_export">${this._t("backup_export")}</button><button type="button" class="btn small" data-action="backup_import">${this._t("backup_import")}</button><input type="file" accept="application/json,.json" data-change="backup_file" hidden></div></div></section>
        </div>
      </div>`;
  }

  _machineSettings() {
    const machines = this._view.machines;
    const editing = this._ui.editMachine;
    const rows = machines
      .map((m) => {
        const sub = [this._integration(m), m.manual ? "" : m.model].filter(Boolean).join(" · ");
        const row = `<div class="mrow">${drawingSvg(m, 'width="52" height="44"')}<span class="grow"><strong>${wsEsc(m.name)}</strong><span class="lbl">${this._t(`kind_${m.kind}`)} · ${wsEsc(sub)}</span></span><span class="lbl small">${Object.keys(m.entities).length} ${this._t("entities").toLowerCase()}</span><label class="inline"><span class="lbl small">${this._t("shown")}</span><input type="checkbox" class="switch" data-change="shown" data-machine="${m.id}" ${m.hidden ? "" : "checked"}></label><button class="btn small" data-action="edit_machine" data-machine="${m.id}">${this._t("edit")}</button></div>`;
        return editing === m.id ? row + this._machineEditor(m) : row;
      })
      .join("");
    const adding = editing === "__new__" ? this._machineEditor(null) : "";
    return `<section class="card"><div class="row"><h2 class="grow">${this._t("machines_section")}</h2><button class="btn" data-action="edit_machine" data-machine="__new__">+ ${this._t("add_machine")}</button></div><p class="lbl">${this._t("machines_help")}</p>${rows}${adding}</section>`;
  }

  _machineEditor(m) {
    const conf = m ? this._view.machine_settings[m.id] || {} : {};
    const kind = this._ui.editKind || m?.kind || "laser";
    const roles = WS_ROLES_BY_KIND[kind];
    const ents = { ...(m?.entities || {}), ...(conf.entities || {}) };
    const ids = Object.keys(this._hass.states).sort();
    const lists = [...new Set(roles.map((r) => (WS_ROLE_DOMAINS[r] || ["sensor"]).join("_")))]
      .map((key) => `<datalist id="ws-dl-${key}">${ids.filter((id) => key.split("_").includes(id.split(".")[0])).map((id) => `<option value="${id}">`).join("")}</datalist>`)
      .join("");
    const roleFields = roles
      .map((r) => `<label><span class="lbl small">${this._t(`role_${r}`)}</span><input name="role_${r}" list="ws-dl-${(WS_ROLE_DOMAINS[r] || ["sensor"]).join("_")}" value="${wsEsc(ents[r] || "")}" placeholder="${(WS_ROLE_DOMAINS[r] || ["sensor"])[0]}.…"></label>`)
      .join("");
    const kinds = WS_KINDS.map((k) => `<option value="${k}" ${k === kind ? "selected" : ""}>${this._t(`kind_${k}`)}</option>`).join("");
    const drawings = [`<option value="" ${conf.drawing ? "" : "selected"}>${this._t("drawing_auto")}</option>`, ...DRAWING_KEYS.map((d) => `<option value="${d}" ${conf.drawing === d ? "selected" : ""}>${d}</option>`)].join("");
    const check = (key, label) => `<label class="trow"><span class="grow">${label}</span><input type="checkbox" class="switch" name="${key}" ${conf[key] ?? (key === "auto_off" && this._view.options.auto_off) ? "checked" : ""}></label>`;
    const del = m ? `<button class="btn ghost danger" type="button" data-action="delete_machine" data-machine="${m.id}">${this._t("delete")}</button>` : "";
    return `<form class="editor" data-form="machine" data-machine="${m?.id || ""}">${lists}<div class="grid3"><label><span class="lbl small">${this._t("name")}</span><input name="name" value="${wsEsc(conf.name || m?.name || "")}" required></label><label><span class="lbl small">${this._t("kind")}</span><select name="kind" data-change="edit_kind">${kinds}</select></label><label><span class="lbl small">${this._t("brand")}</span><input name="brand" value="${wsEsc(conf.brand || m?.brand || "")}"></label><label><span class="lbl small">${this._t("model")}</span><input name="model" value="${wsEsc(conf.model || m?.model || "")}"></label><label><span class="lbl small">${this._t("drawing")}</span><select name="drawing">${drawings}</select></label><label><span class="lbl small">${this._t("power_threshold")}</span><input name="power_threshold" type="number" min="0" step="1" value="${wsEsc(conf.power_threshold || "")}"></label><label><span class="lbl small">${this._t("wear_price")}</span><input name="wear_price" type="number" min="0" step="any" value="${wsEsc(conf.wear_price ?? "")}"></label></div>${check("auto_off", this._t("auto_off_machine"))}${check("needs_extraction", this._t("needs_extraction"))}<h3>${this._t("entities")}</h3><div class="grid3">${roleFields}</div><div class="row end">${del}<span class="grow"></span><button class="btn" type="button" data-action="edit_machine" data-machine="">${this._t("cancel")}</button><button class="btn primary" type="button" data-action="save_machine">${this._t("save")}</button></div></form>`;
  }

  _do_edit_machine(el) {
    this._ui.editMachine = el.dataset.machine || null;
    this._ui.editKind = null;
    this._render();
  }

  _change_edit_kind(el) {
    this._ui.editKind = el.value;
    const form = el.closest("form");
    // The scoped custom element registry polyfill throws when iterating form.elements.
    const fields = [...form.querySelectorAll("input, select")].filter((input) => input.name && input.name !== "kind");
    const values = fields.map((input) => [input.name, input.type === "checkbox" ? "checked" : "value", input.type === "checkbox" ? input.checked : input.value]);
    this._render();
    const again = this.shadowRoot.querySelector('form[data-form="machine"]');
    for (const [name, property, value] of values) {
      const input = again?.querySelector(`[name="${name}"]`);
      if (input) input[property] = value;
    }
  }

  async _change_shown(el) {
    await this._saveMachine(el.dataset.machine, { hidden: !el.checked });
  }

  async _saveMachine(id, settings) {
    try {
      await this._ws({ type: "workshop/machine", ...(id ? { machine: id } : {}), settings });
      return true;
    } catch (err) {
      this._toast(err.message || String(err));
      return false;
    }
  }

  async _do_save_machine(el) {
    const fields = this._formFields(el);
    if (!fields) return;
    const { form, data } = fields;
    // Only what was changed is saved: the rest keeps following the integration and the general settings.
    const id = form.dataset.machine || null;
    const machine = this._view.machines.find((m) => m.id === id);
    const settings = {};
    if (!id) settings.name = data.name.trim();
    if (data.kind !== machine?.kind) settings.kind = data.kind;
    const roles = {};
    for (const input of form.querySelectorAll("input, select")) {
      if (!input.name || input.name === "kind" || !wsEdited(input)) continue;
      const value = input.type === "checkbox" ? input.checked : input.type === "number" ? (input.value.trim() === "" ? null : Number(input.value)) : input.value.trim();
      if (input.name.startsWith("role_")) roles[input.name.slice(5)] = value || null;
      else settings[input.name] = value;
    }
    if (Object.keys(roles).length) settings.entities = { ...this._view.machine_settings[id]?.entities, ...roles };
    if (await this._saveMachine(id, settings)) {
      this._ui.editMachine = null;
      this._toast(this._t("saved"));
      this._render();
    }
  }

  async _do_delete_machine(el) {
    const { machine, confirmed } = el.dataset;
    if (!confirmed) {
      const found = this._view.machines.find((m) => m.id === machine);
      if (!found) return;
      this._confirm = { text: `${[found.name, this._t("delete")].filter(Boolean).join(" · ")} ?`, action: "delete_machine", data: { machine } };
      this._drawDialog();
      return;
    }
    this._closeDialog();
    try {
      await this._ws({ type: "workshop/machine/delete", machine });
      this._ui.editMachine = null;
      this._render();
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  async _do_save_settings(el) {
    const section = el.closest("section");
    const form = section.querySelector("form");
    // An emptied number is not zero: the browser asks for it.
    const empty = [...form.querySelectorAll('input[type="number"]')].find((input) => !input.value.trim());
    if (empty) {
      empty.reportValidity();
      return;
    }
    const out = {};
    for (const input of form.querySelectorAll("input, select")) {
      if (!input.name || input.name.startsWith("source_")) continue;
      out[input.name] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.type === "time" ? input.value.slice(0, 5) : input.value;
    }
    if (el.dataset.form === "sources") out.sources = [...form.querySelectorAll('input[name^="source_"]:checked')].map((i) => i.name.slice(7));
    try {
      await this._ws({ type: "workshop/settings", settings: out });
      this._toast(this._t("saved"));
      this._render(); // the saved form is drawn again with its new values, so it no longer counts as edited
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _change_backup_mode(el) {
    this._ui.backupMode = el.value === "replace" ? "replace" : "merge";
  }

  async _do_backup_export() {
    try {
      const data = await this._ws({ type: "workshop/backup", op: "export" });
      wsDownload(
        JSON.stringify(data, null, 2),
        `workshop-backup-${new Date().toISOString().slice(0, 10)}.json`,
        "application/json;charset=utf-8;",
      );
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _do_backup_import(el) {
    el.closest("section")?.querySelector('input[type="file"]')?.click();
  }

  async _change_backup_file(el) {
    const file = el.files?.[0];
    el.value = "";
    if (!file) return;
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      this._toast(this._t("state_error"));
      return;
    }
    if (!parsed || typeof parsed !== "object" || parsed.schema !== 1 || !Array.isArray(parsed.jobs) || !Array.isArray(parsed.tasks)) {
      this._toast(this._t("state_error"));
      return;
    }
    this._pendingBackup = parsed;
    this._confirm = {
      text: this._t("backup_confirm", { jobs: parsed.jobs.length, tasks: parsed.tasks.length }),
      action: "backup_apply",
      data: { mode: this._ui.backupMode || "merge" },
    };
    this._drawDialog();
  }

  async _do_backup_apply(el) {
    const { confirmed, mode } = el.dataset;
    const backup = this._pendingBackup;
    if (!confirmed || !backup) return;
    this._closeDialog();
    try {
      const res = await this._ws({ type: "workshop/backup", op: "import", mode: mode === "replace" ? "replace" : "merge", backup });
      this._toast(this._t("backup_imported", { jobs: res?.jobs ?? 0, tasks: res?.tasks ?? 0 }));
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }
}
