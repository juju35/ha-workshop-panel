// ── Settings tab: the machines (shown, changed, added from their entities), sources, costs, notifications, display ──
import { WS_KINDS, WS_ROLES_BY_KIND } from "./constants.js";
import { DRAWING_KEYS, drawingSvg } from "./drawings.js";
import { wsEsc } from "./format.js";

// Entities a role can take, by domain.
const WS_ROLE_DOMAINS = {
  switch: ["switch"],
  light: ["light"],
  camera: ["camera"],
  running: ["binary_sensor"],
};

export class WorkshopSettings {
  _settingsTab() {
    const v = this._view;
    const o = v.options;
    const toggle = (key, label, help = "") =>
      `<label class="trow"><span class="grow"><strong>${label}</strong>${help ? `<span class="lbl">${help}</span>` : ""}</span><input type="checkbox" class="switch" name="${key}" ${o[key] ? "checked" : ""}></label>`;
    const field = (key, label, type = "number", step = "any") =>
      `<label><span class="lbl small">${label}</span><input name="${key}" type="${type}" step="${step}" value="${wsEsc(o[key])}"></label>`;
    const sources = ["ams", "spoolman", "filament_manager"]
      .map((s) => `<label class="trow"><span class="grow"><strong>${this._t(`source_${s}`)}</strong></span><input type="checkbox" class="switch" name="source_${s}" ${o.sources.includes(s) ? "checked" : ""}></label>`)
      .join("");
    const hide = ["off", "everyone"].map((h) => `<option value="${h}" ${o.hide_header === h ? "selected" : ""}>${this._t(`hide_header_${h}`)}</option>`).join("");
    const size = ["normal", "tall"].map((h) => `<option value="${h}" ${(o.phone_header || "normal") === h ? "selected" : ""}>${this._t(`phone_${h}`)}</option>`).join("");
    const save = (form) => `<div class="row end"><button class="btn primary" type="button" data-action="save_settings" data-form="${form}">${this._t("save")}</button></div>`;
    return `${this._machineSettings()}
      <div class="cols">
        <section class="card"><h2>${this._t("sources_section")}</h2><form data-form="sources">${sources}${save("sources")}</form></section>
        <section class="card"><h2>${this._t("costs_section")}</h2><form data-form="costs" class="grid2">${field("electricity_price", this._t("electricity_price"))}${field("filament_price", this._t("filament_price"))}${field("resin_price", this._t("resin_price"))}${field("wear_price", this._t("wear_price"))}</form><p class="lbl">${this._t("costs_help")}</p>${save("costs")}</section>
        <section class="card"><h2>${this._t("notify_section")}</h2><form data-form="notify"><label><span class="lbl small">${this._t("notify_service")}</span><input name="notify" value="${wsEsc(o.notify)}" placeholder="notify.mobile_app_phone"></label><span class="lbl small">${this._t("notify_service_help")}</span>${toggle("notify_end", this._t("notify_end"))}${toggle("notify_error", this._t("notify_error"))}${toggle("notify_low_stock", this._t("notify_low_stock"))}${field("low_stock_grams", this._t("low_stock_grams"), "number", "1")}${save("notify")}</form></section>
        <section class="card"><h2>${this._t("automations_section")}</h2><form data-form="auto">${toggle("auto_off", this._t("auto_off"))}<div class="grid2">${field("auto_off_temp", this._t("auto_off_temp"), "number", "1")}${field("auto_off_delay", this._t("auto_off_delay"), "number", "1")}</div>${toggle("extractor_follow", this._t("extractor_follow"))}${field("extractor_delay", this._t("extractor_delay"), "number", "1")}<label><span class="lbl small">${this._t("hide_header")}</span><select name="hide_header">${hide}</select></label><label><span class="lbl small">${this._t("phone_header")}</span><select name="phone_header">${size}</select></label>${toggle("badge", this._t("badge"))}${save("auto")}</form></section>
      </div>`;
  }

  _machineSettings() {
    const machines = this._view.machines;
    const editing = this._ui.editMachine;
    const rows = machines
      .map((m) => {
        const sub = m.manual ? this._t("manual") : `${m.integration}${m.model ? ` · ${m.model}` : ""}`;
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
    const drawings = [`<option value="">${this._t("drawing_auto")}</option>`, ...DRAWING_KEYS.map((d) => `<option value="${d}" ${conf.drawing === d ? "selected" : ""}>${d}</option>`)].join("");
    const check = (key, label) => `<label class="trow"><span class="grow">${label}</span><input type="checkbox" class="switch" name="${key}" ${conf[key] ? "checked" : ""}></label>`;
    const del = m ? `<button class="btn ghost danger" type="button" data-action="delete_machine" data-machine="${m.id}">${this._t("delete")}</button>` : "";
    return `<form class="editor" data-form="machine" data-machine="${m?.id || ""}">${lists}<div class="grid3"><label><span class="lbl small">${this._t("name")}</span><input name="name" value="${wsEsc(conf.name || m?.name || "")}" required></label><label><span class="lbl small">${this._t("kind")}</span><select name="kind" data-change="edit_kind">${kinds}</select></label><label><span class="lbl small">${this._t("brand")}</span><input name="brand" value="${wsEsc(conf.brand || m?.brand || "")}"></label><label><span class="lbl small">${this._t("model")}</span><input name="model" value="${wsEsc(conf.model || m?.model || "")}"></label><label><span class="lbl small">${this._t("drawing")}</span><select name="drawing">${drawings}</select></label><label><span class="lbl small">${this._t("power_threshold")}</span><input name="power_threshold" type="number" min="0" step="1" value="${wsEsc(conf.power_threshold ?? "")}"></label></div>${check("auto_off", this._t("auto_off_machine"))}${check("needs_extraction", this._t("needs_extraction"))}<h3>${this._t("entities")}</h3><div class="grid3">${roleFields}</div><div class="row end">${del}<span class="grow"></span><button class="btn" type="button" data-action="edit_machine" data-machine="">${this._t("cancel")}</button><button class="btn primary" type="button" data-action="save_machine">${this._t("save")}</button></div></form>`;
  }

  _do_edit_machine(el) {
    this._ui.editMachine = el.dataset.machine || null;
    this._ui.editKind = null;
    this._render();
  }

  _change_edit_kind(el) {
    this._ui.editKind = el.value;
    const form = el.closest("form");
    const values = Object.fromEntries(new FormData(form));
    this._render();
    const again = this.shadowRoot.querySelector('form[data-form="machine"]');
    for (const [k, v] of Object.entries(values)) {
      const input = again?.querySelector(`[name="${k}"]`);
      if (input && input.type !== "checkbox" && k !== "kind") input.value = v;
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
    const entities = {};
    for (const [k, v] of Object.entries(data)) if (k.startsWith("role_")) entities[k.slice(5)] = v.trim() || null;
    const settings = {
      name: data.name.trim(),
      kind: data.kind,
      brand: data.brand || "",
      model: data.model || "",
      drawing: data.drawing || "",
      auto_off: !!data.auto_off,
      needs_extraction: !!data.needs_extraction,
      entities,
    };
    if (data.power_threshold !== "") settings.power_threshold = Number(data.power_threshold);
    if (await this._saveMachine(form.dataset.machine || null, settings)) {
      this._ui.editMachine = null;
      this._toast(this._t("saved"));
      this._render();
    }
  }

  async _do_delete_machine(el) {
    try {
      await this._ws({ type: "workshop/machine/delete", machine: el.dataset.machine });
      this._ui.editMachine = null;
      this._render();
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  async _do_save_settings(el) {
    const section = el.closest("section");
    const form = section.querySelector("form");
    const out = {};
    for (const input of form.querySelectorAll("input, select")) {
      if (!input.name || input.name.startsWith("source_")) continue;
      out[input.name] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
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
}
