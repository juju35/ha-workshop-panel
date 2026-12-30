// ── Materials tab: every spool, loaded in a machine or in stock, filtered by source, material and colour ──
import { wsEsc, wsMass, wsNum } from "./format.js";

export class WorkshopMaterials {
  _allSpools() {
    const rows = [];
    const stock = this._view.stock;
    const loaded = new Set();
    for (const m of this._machines())
      for (const u of m.units)
        u.slots.forEach((s, i) => {
          if (s.empty) return;
          const item = stock[s.stock_index];
          if (item) loaded.add(s.stock_index);
          const left = item?.remaining_g ?? null;
          rows.push({
            source: item?.source || "ams",
            name: item?.name || s.name || s.material,
            vendor: item?.vendor || "",
            material: item?.material || s.material,
            color: item?.color || s.color,
            remaining_g: left ?? s.grams,
            pct: item?.pct ?? (item?.source === "spooltracker" && left !== null ? null : s.remain_pct),
            place: `${u.name || m.name} · ${i + 1}`,
            loaded: true,
            inAms: !s.external,
          });
        });
    stock.forEach((r, i) => {
      if (!loaded.has(i)) rows.push({ ...r, place: r.location || this._t(`source_${r.source}`), loaded: Boolean(r.on_machine) });
    });
    return rows;
  }

  _materialsTab() {
    const all = this._allSpools();
    const ui = this._ui;
    const materials = [...new Set(all.map((r) => r.material).filter(Boolean))].sort();
    const colors = [...new Set(all.map((r) => r.color).filter(Boolean))].slice(0, 24);
    const q = ui.search.trim().toLowerCase();
    const candidates = all.filter(
      (r) =>
        (!ui.material || r.material === ui.material) &&
        (!ui.color || r.color === ui.color) &&
        (!q || `${r.name} ${r.vendor} ${r.material} ${r.place}`.toLowerCase().includes(q)),
    );
    const lowLimit = Number(this._view.options?.low_stock_grams ?? 100);
    const isLow = (r) => r.remaining_g !== null && r.remaining_g !== undefined && r.remaining_g > 0 && r.remaining_g < lowLimit;
    // Location and inventory source are independent: an RFID-linked spool belongs to both.
    const filters = new Map([["all", candidates]]);
    if (all.some((r) => r.loaded) || ["ams", "outside"].includes(ui.source)) {
      filters.set("ams", candidates.filter((r) => r.inAms));
      // A spool on a machine without a known slot is in neither: it may well be in the AMS.
      filters.set("outside", candidates.filter((r) => !r.inAms && !r.on_machine));
    }
    if (all.some(isLow) || ui.source === "low") {
      filters.set("low", candidates.filter(isLow));
    }
    if (all.some((r) => r.remaining_g === 0) || ui.source === "empty") {
      filters.set("empty", candidates.filter((r) => r.remaining_g === 0));
    }
    for (const source of new Set(all.map((r) => r.source))) {
      if (source !== "ams") filters.set(source, candidates.filter((r) => r.source === source));
    }
    const selected = filters.has(ui.source) ? ui.source : "all";
    const rows = filters.get(selected);
    const total = rows.reduce((n, r) => n + (r.remaining_g || 0), 0);
    const bambuOnly = this._machines().every((m) => !m.units.length || m.integration === "bambu_lab");
    const sources = [...filters]
      .map(([s, items]) => {
        const key = s === "all" || s === "empty" ? s : s === "low" ? "kpi_low" : `source_${s}`;
        const label = s === "ams" && bambuOnly ? "AMS" : this._t(key);
        return `<button class="fpill${selected === s ? " on" : ""}" data-action="source" data-source="${wsEsc(s)}" aria-pressed="${selected === s}">${wsEsc(label)} · ${wsNum(items.length, this._locale)}</button>`;
      })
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
      if (this._tab === "materials") this._render();
    }, 250);
  }
}
