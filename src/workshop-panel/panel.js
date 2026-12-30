// ── The panel ──
// Lifecycle, the subscription to the integration, the top bar and the tabs; each tab draws its own content
// (overview-tab.js, machines-tab.js…), copied onto this class by register.js.
import { WS_ACTIVE, WS_INTEGRATIONS, WS_TABS, WS_TONE } from "./constants.js";
import { wsDuration, wsEdited, wsEsc, wsIcon, wsMoney, wsNum } from "./format.js";
import { wsHeaderScene, wsHeaderWall } from "./header.js";
import { WORKSHOP_PHONE_CSS } from "./phone.js";
import { wsLocale, wsStrings, wsText } from "./language.js";
import { WS_STYLES } from "./styles.js";

// Never turn a control under a finger into a different action when telemetry changes.
const wsNodeKey = (node) => {
  if (node.nodeType !== 1) return node.nodeName;
  const d = node.dataset;
  return [node.nodeName, d.key ?? node.classList[0], d.action, d.machine, d.op, d.task, d.job, d.tab, d.period,
    d.source, d.media, d.color, d.kind, d.form, d.camera, d.ref, node.getAttribute("name")].join("|");
};

function wsReconcile(parent, draft) {
  parent.wsHtml = null; // no longer what _updateContent last wrote in it
  let current = parent.firstChild;
  for (const next of [...draft.childNodes]) {
    const key = wsNodeKey(next);
    if (current && wsNodeKey(current) !== key) {
      let match = current.nextSibling;
      while (match && wsNodeKey(match) !== key) match = match.nextSibling;
      if (match) {
        while (current !== match) {
          const expired = current;
          current = current.nextSibling;
          expired.remove();
        }
      } else {
        parent.insertBefore(next, current);
        continue;
      }
    }
    if (!current) {
      parent.append(next);
      continue;
    }
    if (!current.isEqualNode(next)) {
      if (current.nodeType === 1) {
        for (const attr of [...current.attributes]) {
          if (current.tagName === "DETAILS" && attr.name === "open") continue;
          if (!next.hasAttribute(attr.name)) current.removeAttribute(attr.name);
        }
        for (const attr of next.attributes) {
          if (current.getAttribute(attr.name) !== attr.value) current.setAttribute(attr.name, attr.value);
        }
        wsReconcile(current, next);
      } else current.nodeValue = next.nodeValue;
    }
    current = current.nextSibling;
  }
  while (current) {
    const expired = current;
    current = current.nextSibling;
    expired.remove();
  }
}

export class WorkshopPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._view = null;
    this._error = null;
    this._tab = new URLSearchParams(location.search).get("tab") || "workshop";
    if (!WS_TABS.some((t) => t.id === this._tab)) this._tab = "workshop";
    this._ui = { kind: "all", selected: null, source: "all", material: "", color: "", search: "", period: "today", upkeepMachine: "all", jobMachine: "all", jobResult: "all", jobSearch: "", editJob: null, editTask: null, addJob: false, curveMachine: "all" };
    this._folded = false;
    this._confirm = null;
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
    this.shadowRoot.addEventListener("input", (e) => this._onInput(e));
    this.shadowRoot.addEventListener("submit", (e) => {
      if (e.target.dataset.form === "reminder") {
        e.preventDefault();
        this._addReminder(e.target);
      }
    });
    // The browser closes the dialog on Escape (« close » does not bubble, hence the capture).
    this.shadowRoot.addEventListener("close", () => this._closeDialog(), true);
    this.addEventListener("scroll", () => this._onScroll(), { passive: true });
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._stream) this._stream.hass = hass;
    this._strings = wsStrings(hass.language);
    this._locale = wsLocale(hass);
    if (first) this._subscribe();
    if (first || this._night !== !!hass.themes?.darkMode) {
      this._night = !!hass.themes?.darkMode;
      this.classList.toggle("night", this._night);
      this._render();
    }
  }

  /** Drawn in English until its language file is in (scripts/i18n-split.mjs), then again in that language. */
  languageLoaded() {
    if (this._hass) this._render();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    if (this._narrow === value) return;
    this._narrow = value;
    if (this._hass) this._render();
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this._visibility);
    this._releaseStream();
    this._resize?.disconnect();
    clearTimeout(this._retry);
    this._unsub?.then((unsub) => unsub?.()).catch(() => {});
    this._unsub = null;
  }

  connectedCallback() {
    this._visibility ??= () => this._syncStream();
    document.addEventListener("visibilitychange", this._visibility);
    this._syncStream();
    if (this._hass && !this._unsub) this._subscribe();
    // The scene is laid out for the panel's width: drawn again when the width changes by more than 80 px.
    this._resize ??= new ResizeObserver(() => {
      const w = Math.round((this.clientWidth || 0) / 80);
      if (w !== this._width && this._hass) {
        this._width = w;
        this._renderTop();
        this._showActiveTab();
        this._showNow();
      }
    });
    this._resize.observe(this);
  }

  _t(key, values) {
    return wsText(this._strings || {}, key, values, this._locale);
  }

  _subscribe() {
    clearTimeout(this._retry);
    const unsub = this._hass.connection
      .subscribeMessage(
        (view) => {
          this._view = { jobs: this._view?.jobs || [], ...view }; // the jobs come only when they changed
          this._error = null;
          this._retries = 0;
          this._render(true);
        },
        { type: "workshop/subscribe", ...(this._everything ? {} : { changes: true }) },
      )
      .catch((err) => {
        if (this._unsub !== unsub) return; // the panel was left meanwhile
        this._unsub = null;
        // Updated, Home Assistant not restarted yet: the integration at work does not know `changes`.
        if (err?.code === "invalid_format" && !this._everything) {
          this._everything = true;
          this._subscribe();
          return;
        }
        this._error = "not_loaded";
        this._render();
        // Home Assistant may still be starting: ask again after 3 s, then less and less often, up to a minute.
        this._retries = (this._retries || 0) + 1;
        if (this.isConnected) this._retry = setTimeout(() => this._subscribe(), Math.min(60000, 3000 * 2 ** (this._retries - 1)));
      });
    this._unsub = unsub;
  }

  _ws(msg) {
    return this._hass.callWS(msg);
  }

  // ── Rendering ──

  _machines() {
    return (this._view?.machines || []).filter((m) => !m.hidden);
  }

  _updateContent(parent, html) {
    if (!parent.ownerDocument) {
      parent.innerHTML = html;
      return;
    }
    if (parent.wsHtml === html) return;
    const draft = parent.ownerDocument.createElement("template");
    draft.innerHTML = html;
    wsReconcile(parent, draft.content);
    parent.wsHtml = html;
  }

  _render(fromData = false) {
    // The settings editor and inline editors can hold unsaved input. Leave them alone while editing.
    if (fromData && (this._tab === "settings" || this._ui.editJob || this._ui.editTask || this._ui.addJob) && this._typing()) {
      this._renderTop();
      return;
    }
    const root = this.shadowRoot;
    if (fromData && this._tab === "history" && root.querySelector(".history-results")) {
      this._renderTop();
      this._updateHistory();
      return;
    }
    const scroll = this.scrollTop;
    const main = root.querySelector(`main.tab-${this._tab}`);
    if (main && (fromData || this._tab !== "settings")) {
      this._renderTop();
      this._updateContent(main, this._body());
      this._syncDialog(main);
    } else {
      root.innerHTML = `<style>${WS_STYLES}${WORKSHOP_PHONE_CSS}</style>${this._top()}<main class="tab-${this._tab}">${this._body()}</main>${this._dialog()}`;
      root.querySelector("dialog")?.showModal();
      this._afterRender();
      this._showActiveTab();
    }
    this._showNow();
    this.scrollTop = scroll;
    this._syncStream();
  }

  _renderTop() {
    const top = this.shadowRoot.querySelector(".top");
    if (top) this._updateContent(top, this._topContent());
    this._afterRender();
  }

  _typing() {
    const el = this.shadowRoot.activeElement;
    if (el && ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return true;
    // A form changed and not saved yet keeps its values too, even once the focus has left it.
    return [...this.shadowRoot.querySelectorAll("form input, form select, form textarea")].some(wsEdited);
  }

  _body() {
    if (this._error) return `<div class="empty-state">${this._t("not_loaded")}</div>`;
    if (!this._view) return `<div class="empty-state">${this._t("loading")}</div>`;
    switch (this._tab) {
      case "machines":
        return this._machinesTab();
      case "materials":
        return this._materialsTab();
      case "history":
        return this._historyTab();
      case "upkeep":
        return this._upkeepTab();
      case "settings":
        return this._settingsTab();
      default:
        return this._overviewTab();
    }
  }

  _headerHidden() {
    const mode = this._view?.options?.hide_header || "off";
    return mode === "everyone";
  }

  _top() {
    return `<div class="top">${this._topContent()}</div>`;
  }

  // The header's scene, as wide as the header, clear of what is at the right edge of the screen.
  _scene(machines, textEnd) {
    this._phone?.();
    const side = Number.parseFloat(this.style?.getPropertyValue?.("--ph-r")) || 0;
    const data = {
      view: this._view || {},
      machines,
      all: this._view?.machines || [],
      spools: this._tab === "materials" && this._view ? this._allSpools() : [],
      tr: (key) => this._t(key),
      num: (value) => wsNum(value, this._locale),
      locale: this._locale,
      zone: this._hass?.config?.time_zone,
    };
    return wsHeaderScene(this._tab, data, this._night, this.parentElement?.clientWidth || this.clientWidth || 1280, { tall: this.hasAttribute?.("ph-tall"), side, textEnd });
  }

  _topContent() {
    const machines = this._machines();
    const running = machines.filter((m) => WS_ACTIVE.includes(m.state));
    const alerts = this._view?.alerts || [];
    const chips = [...machines.filter((m) => ["error", "failed"].includes(m.state)), ...running.filter((m) => !["error", "failed"].includes(m.state))];
    const shown = chips.slice(0, this._narrow ? 0 : 3);
    const chipHtml =
      shown
        .map((m) => {
          const tone = WS_TONE[m.state] || "idle";
          const info = ["error", "failed"].includes(m.state)
            ? this._t(`state_${m.state}`)
            : m.progress !== null
              ? `${wsNum(m.progress, this._locale)} %`
              : this._t(`state_${m.state}`);
          return `<span class="chip"><span class="dot ${tone}"></span><strong>${wsEsc(m.name)}</strong><span>${wsEsc(info)}</span></span>`;
        })
        .join("") + (chips.length > shown.length && shown.length ? `<span class="chip">${this._t("more", { n: chips.length - shown.length })}</span>` : "");
    const drying = machines.flatMap((m) => m.units.filter((u) => u.drying?.active)).length;
    const badge = drying ? this._dryBadge(drying) : "";
    const pill = (alerts.length
      ? `<span class="pill bad">${this._t("n_alerts", { n: alerts.length })}</span>`
      : running.length
        ? `<span class="pill warn">${this._t("n_running", { n: running.length })}</span>`
        : drying ? "" : `<span class="pill idle">${this._t("all_idle")}</span>`) + badge;
    const dotTone = alerts.length ? "bad" : running.length || drying ? "warn" : "ok";
    const tabs = WS_TABS.map(
      (t) =>
        `<a href="?tab=${t.id}" data-tab="${t.id}" class="${t.id === this._tab ? "active" : ""}" aria-label="${wsEsc(this._t(`tab_${t.id}`))}"${t.id === this._tab ? ' aria-current="page"' : ""}>${wsIcon(t.icon, 18)}<span>${this._t(`tab_${t.id}`)}</span></a>`,
    ).join("");
    const menu = this._narrow ? `<ha-menu-button class="menu" aria-label="${wsEsc(this._t("menu"))}"></ha-menu-button>` : "";
    const icon = `<div class="icon">${wsIcon(WS_TABS[4].icon, 22)}<span class="icon-dot ${dotTone}"></span></div>`;
    const alertBtn = `<button class="round" data-action="alerts" aria-label="${wsEsc(this._t("alerts_button"))}">${wsIcon("M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0", 18, "currentColor")}${alerts.length ? `<span class="count">${alerts.length}</span>` : ""}</button>`;
    const title = this._t(`tab_${this._tab}`);
    // Where the text ends, near enough: the scene starts after it. On a phone the pill goes under the title.
    const wide = (html, letter) => html.replace(/<[^>]*>/g, "").length * letter;
    const line = this._narrow ? 0 : wide(chipHtml, 7) + chips.slice(0, 4).length * 34;
    const textEnd = (this._narrow ? 108 : 78) + Math.max(title.length * 11.5 + (this._narrow ? 0 : wide(pill, 7) + 34), line);
    const second = `${this._narrow ? pill : ""}${chipHtml || `<span class="sub">${this._t("subtitle")}</span>`}`;
    const scene = this._headerHidden() ? "" : `<header class="hdr${this._night ? " night" : ""}" style="background:${wsHeaderWall(this._tab, this._night)}">${this._scene(machines, textEnd)}<div class="bar-content">${menu}${icon}<div class="titles"><div class="title-row"><h1>${title}</h1>${this._narrow ? "" : pill}</div><div class="chips">${second}</div></div><span class="grow"></span>${alertBtn}</div></header>`;
    return `${scene}<nav class="tabs">${tabs}</nav><div class="compact${this._folded || this._headerHidden() ? " shown" : ""}">${menu}${icon}<strong class="ctitle">${title}</strong>${this._narrow ? "" : pill}<span class="grow"></span><div class="pills">${WS_TABS.map((t) => `<a href="?tab=${t.id}" data-tab="${t.id}" class="pill-tab${t.id === this._tab ? " active" : ""}" aria-label="${wsEsc(this._t(`tab_${t.id}`))}">${wsIcon(t.icon, 17)}</a>`).join("")}</div></div>`;
  }

  _afterRender() {
    for (const el of this.shadowRoot.querySelectorAll("ha-menu-button")) {
      el.hass = this._hass;
      el.narrow = this._narrow;
    }
  }

  // On a phone the tabs are wider than the screen: the active one is brought to the middle.
  _showActiveTab() {
    const tabs = this.shadowRoot.querySelector(".tabs");
    const active = tabs?.querySelector(".active");
    if (!active) return;
    const [bar, tab] = [tabs.getBoundingClientRect(), active.getBoundingClientRect()];
    tabs.scrollLeft += tab.left + tab.width / 2 - (bar.left + bar.width / 2);
  }

  // The timeline, wider than a phone, opens on the present, the last hours before it; then it stays where it is put.
  _showNow() {
    const area = this.shadowRoot.querySelector(".today-area");
    if (!area || area.placed || area.scrollWidth <= area.clientWidth) return;
    area.placed = true;
    area.scrollLeft += area.querySelector(".nowline").getBoundingClientRect().left - area.getBoundingClientRect().left - area.clientWidth * 0.75;
  }

  _onScroll() {
    const folded = this.scrollTop > 60;
    if (folded === this._folded) return;
    this._folded = folded;
    this.shadowRoot.querySelector(".compact")?.classList.toggle("shown", folded || this._headerHidden());
  }

  _setTab(tab) {
    if (this._tab !== tab) {
      this.scrollTop = 0;
      this._folded = false;
    }
    this._tab = tab;
    const url = new URL(location.href);
    url.searchParams.set("tab", tab);
    history.replaceState(history.state, "", url);
    this._render();
  }

  // ── Events ──

  _onClick(e) {
    const tab = e.target.closest("[data-tab]");
    if (tab) {
      e.preventDefault();
      this._setTab(tab.dataset.tab);
      return;
    }
    const el = e.target.closest("[data-action]");
    if (!el) {
      if (e.target.localName === "dialog") this._closeDialog(); // beside its content: the backdrop
      return;
    }
    const { action } = el.dataset;
    const handler = this[`_do_${action}`];
    if (handler) handler.call(this, el, e);
  }

  _onChange(e) {
    const el = e.target.closest("[data-change]");
    if (el) this[`_change_${el.dataset.change}`]?.call(this, el, e);
  }

  _onInput(e) {
    const el = e.target.closest("[data-input]");
    if (el) this[`_input_${el.dataset.input}`]?.call(this, el, e);
  }

  _do_alerts() {
    this._tab = "workshop";
    this._render();
    this.shadowRoot.querySelector(".alerts")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  _do_select(el) {
    this._ui.selected = el.dataset.machine;
    this._render();
  }

  _do_kind(el) {
    this._ui.kind = el.dataset.kind;
    this._render();
  }

  _do_open(el) {
    this._ui.selected = el.dataset.machine;
    this._setTab("machines");
  }

  async _do_machine(el) {
    const { machine, op } = el.dataset;
    const m = this._machines().find((x) => x.id === machine);
    if ((op === "stop" || (op === "power_off" && WS_ACTIVE.includes(m?.state))) && !el.dataset.confirmed) {
      this._confirm = { text: this._t(op === "stop" ? "stop_confirm" : "power_off_confirm", { name: m?.name || "" }), action: "machine", data: { machine, op } };
      this._render();
      return;
    }
    this._closeDialog();
    try {
      await this._ws({ type: "workshop/action", machine, action: op });
    } catch (err) {
      this._toast(err.message || String(err));
    }
  }

  _do_confirm() {
    const c = this._confirm;
    if (!c) return;
    const fake = { dataset: { ...c.data, confirmed: "1" } };
    this[`_do_${c.action}`](fake);
  }

  _do_cancel() {
    this._closeDialog();
  }

  _closeDialog() {
    if (!this._confirm) return;
    this._confirm = null;
    this._render();
  }

  _dialog() {
    if (!this._confirm) return "";
    return `<dialog aria-labelledby="ws-question"><div class="dialog"><p id="ws-question">${wsEsc(this._confirm.text)}</p><div class="row end"><button class="btn" data-action="cancel" autofocus>${this._t("cancel")}</button><button class="btn danger" data-action="confirm">${this._t("confirm")}</button></div></div></dialog>`;
  }

  // A modal <dialog>: the browser keeps the keyboard inside, then gives the focus back to the button that opened it.
  _syncDialog(main) {
    const dialog = this.shadowRoot.querySelector("dialog");
    if (!this._confirm) {
      dialog?.close();
      dialog?.remove();
    } else if (!dialog) {
      main.insertAdjacentHTML("afterend", this._dialog());
      main.nextElementSibling.showModal();
    }
  }

  // The fields of the form holding `el`, or null (and the name field focused) when the name is empty.
  _formFields(el) {
    const form = el.closest("form");
    const data = Object.fromEntries(new FormData(form));
    if (!data.name?.trim()) {
      form.querySelector('[name="name"]').focus();
      return null;
    }
    return { form, data };
  }

  _toast(text) {
    const ev = new Event("hass-notification", { bubbles: true, composed: true });
    ev.detail = { message: text };
    this.dispatchEvent(ev);
  }

  // ── Building blocks shared by the tabs ──

  _stateLabel(m) {
    if (WS_ACTIVE.includes(m.state) && m.progress !== null && m.progress !== undefined) return `${this._t(`state_${m.state}`)} · ${wsNum(m.progress, this._locale)} %`;
    return this._t(`state_${m.state}`);
  }

  _integration(m) {
    return m.manual ? this._t("manual") : WS_INTEGRATIONS[m.integration] || m.integration;
  }

  _money(value) {
    return wsMoney(value, this._locale, this._view?.currency);
  }

  _temp(value, target) {
    if (value === null || value === undefined) return "—";
    return target ? `${wsNum(value, this._locale)} / ${wsNum(target, this._locale)} °C` : `${wsNum(value, this._locale)} °C`;
  }

  _remaining(m) {
    return m.remaining_min !== null && m.remaining_min !== undefined ? wsDuration(m.remaining_min, this._locale) : "—";
  }
}
