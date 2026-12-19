// ── Materials tab: every spool, loaded in a machine or in stock, filtered by source, material and colour ──
import { wsEsc, wsMass, wsNum } from "./format.js";

export class WorkshopMaterials {
  _allSpools() {
    const rows = [];
    for (const m of this._machines())
      for (const u of m.units)
        u.slots.forEach((s, i) => {
          if (s.empty) return;
          rows.push({ source: "ams", name: s.name || s.material, vendor: "", material: s.material, color: s.color, remaining_g: s.grams, pct: s.remain_pct, place: `${u.name || m.name} · ${i + 1}`, loaded: true });
        });
    for (const r of this._view.stock) rows.push({ ...r, place: r.location || this._t(`source_${r.source}`), loaded: false });
    return rows;
  }

  _materialsTab() {
    const all = this._allSpools();
    const ui = this._ui;
    const materials = [...new Set(all.map((r) => r.material).filter(Boolean))].sort();
    const colors = [...new Set(all.map((r) => r.color).filter(Boolean))].slice(0, 24);
    const q = ui.search.trim().toLowerCase();
    const rows = all.filter(
      (r) =>
        (ui.source === "all" || r.source === ui.source) &&
        (!ui.material || r.material === ui.material) &&
        (!ui.color || r.color === ui.color) &&
        (!q || `${r.name} ${r.vendor} ${r.material} ${r.place}`.toLowerCase().includes(q)),
    );
    const total = rows.reduce((n, r) => n + (r.remaining_g || 0), 0);
    const sources = ["all", ...new Set(all.map((r) => r.source))]
      .map((s) => `<button class="fpill${ui.source === s ? " on" : ""}" data-action="source" data-source="${s}">${s === "all" ? this._t("all") : this._t(`source_${s}`)}</button>`)
      .join("");
    const dots = colors
      .map((c) => `<button class="cdot${ui.color === c ? " on" : ""}" style="background:${wsEsc(c)}" data-action="color" data-color="${wsEsc(c)}" aria-label="${wsEsc(c)}" aria-pressed="${ui.color === c}"></button>`)
      .join("");
    const cards = rows
      .map((r) => {
        const pct = r.pct;
        return `<div class="card spool">${this._spool(r.color, r.material, 52)}<div class="grow"><span class="lbl small">${wsEsc([r.vendor, r.material].filter(Boolean).join(" · "))}</span><strong>${wsEsc(r.name)}</strong><span class="lbl">${[r.remaining_g !== null && r.remaining_g !== undefined ? wsMass(r.remaining_g, this._locale) : "", pct !== null && pct !== undefined ? `${wsNum(pct, this._locale)} %` : ""].filter(Boolean).join(" · ")}</span>${pct !== null && pct !== undefined ? `<div class="bar"><div class="${pct < 10 ? "low" : ""}" style="width:${pct}%"></div></div>` : ""}<span class="tag${r.loaded ? " on" : ""}">${wsEsc(r.place)}</span></div></div>`;
      })
      .join("");
    return `<div class="row wrap">${sources}</div><div class="filters"><label class="grow2"><span class="lbl small">${this._t("search")}</span><input type="search" data-input="search" value="${wsEsc(ui.search)}" placeholder="${wsEsc(this._t("search_spool"))}"></label><label><span class="lbl small">${this._t("material")}</span><select data-change="material"><option value="">${this._t("all")}</option>${materials.map((m) => `<option ${ui.material === m ? "selected" : ""}>${wsEsc(m)}</option>`).join("")}</select></label></div><div class="dots">${dots}</div><div class="row"><h2 class="grow">${this._t("spools_n", { n: `${rows.length} / ${all.length}` })}</h2><strong>${wsMass(total, this._locale)}</strong></div>${
      rows.length ? `<div class="spools">${cards}</div>` : `<p class="lbl">${this._t("no_spool")}</p>`
    }`;
  }

  _do_source(el) {
    this._ui.source = el.dataset.source;
    this._render();
  }

  _do_color(el) {
    this._ui.color = this._ui.color === el.dataset.color ? "" : el.dataset.color;
    this._render();
  }

  _change_material(el) {
    this._ui.material = el.value;
    this._render();
  }

  _input_search(el) {
    this._ui.search = el.value;
    clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => {
      this._render();
      const input = this.shadowRoot.querySelector('[data-input="search"]');
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }, 250);
  }
}
