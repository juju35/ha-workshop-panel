import assert from "node:assert/strict";
import { test } from "node:test";
import { load, mockHass, mockView } from "./source.mjs";

const { Panel, STRINGS, drawingKey } = load();
const TABS = ["workshop", "machines", "materials", "history", "upkeep", "settings"];

const render = (tab, language = "en") => {
  const p = new Panel();
  p.hass = mockHass(language);
  p._view = mockView();
  p._tab = tab;
  p._render();
  return p.shadowRoot.innerHTML;
};

test("every tab renders without holes", () => {
  for (const tab of TABS) {
    const html = render(tab);
    for (const bad of ["undefined", "NaN", "[object Object]", "null"]) assert.ok(!html.includes(bad), `${tab}: ${bad}`);
    assert.ok(html.includes('class="hdr'), `${tab}: illustrated top bar`);
  }
});

test("the workshop tab shows the bench, what runs and the alerts", () => {
  const html = render("workshop");
  assert.ok(html.includes("Sensor box"));
  assert.ok(html.includes("Resin too cold"));
  assert.ok(html.includes("The bench"));
  assert.ok(html.includes("Loaded materials"));
});

test("period boundaries include local midnight and exclude late responses from the previous period", async () => {
  const p = new Panel();
  const pending = [];
  p.hass = {
    ...mockHass("fr"),
    config: { time_zone: "Europe/Paris" },
    callWS: (msg) => new Promise((resolve) => pending.push({ msg, resolve })),
    callApi: async () => ({
      files: [
        { printer_device_id: "d1", filename: "midnight.3mf", modified: "2026-12-19T00:00:00" },
        { printer_device_id: "d1", filename: "previous.3mf", modified: "2026-12-18T23:59:59" },
      ],
    }),
  };
  p._view = mockView();
  p._view.period_starts = { today: "2026-12-19T00:00:00+01:00", week: "2026-12-13T00:00:00+01:00" };
  p._view.jobs = [
    { ...p._view.jobs[0], name: "First job", end: "2026-12-18T23:00:00Z" },
    { ...p._view.jobs[0], name: "Older job", end: "2026-12-18T22:59:59Z" },
  ];
  p._tab = "history";
  const results = { querySelectorAll: () => [] };
  p.shadowRoot.querySelector = (selector) => selector === ".history-results" ? results : null;
  p._do_period({ dataset: { period: "week" } });
  assert.match(results.innerHTML, /Older job/);
  p._do_period({ dataset: { period: "today" } });
  assert.equal(pending[0].msg.type, "recorder/statistics_during_period");
  assert.equal(pending[1].msg.start_time, "2026-12-18T23:00:00.000Z");
  pending[1].resolve({ "sensor.p1s_nozzle": [{ s: "205", lu: Date.parse(p._view.now) / 1000 }] });
  await Promise.resolve();
  assert.match(results.innerHTML, /First job/);
  assert.match(results.innerHTML, /midnight\.3mf/);
  assert.doesNotMatch(results.innerHTML, /Older job|previous\.3mf/);
  assert.match(results.innerHTML, /205 – 205/);
  const latest = results.innerHTML;
  pending[0].resolve({});
  await Promise.resolve();
  assert.equal(results.innerHTML, latest);
});

test("rack reminders are opt-in, follow the head and cannot use an ambiguous meter", () => {
  const p = new Panel();
  p.hass = mockHass("fr");
  p._view = mockView();
  const m = p._view.machines[0];
  m.heads = [{ entity: "sensor.head", ref: "one", slot: 1, hours: 0 }, { entity: "sensor.other", ref: null, slot: 2, hours: 44 }];
  assert.equal(p._upkeepTab().match(/Activer le suivi/g).length, 1);
  assert.match(p._upkeepTab(), /0,00 h/);
  p._view.tasks.push({ head: "one", id: "check", machine: m.id, key: "check_nozzle", slot: 1, left: 3.2, unit: "hours", state: "soon" });
  assert.doesNotMatch(p._upkeepTab(), /Activer le suivi/);
  assert.match(p._upkeepTab(), /dans 3,2 h/);
  assert.equal(p._upkeepTab().match(/data-action="task_done" data-task="check"/g).length, 1);
});

test("the single-printer view separates tool readings, drying and rack usage", () => {
  const p = new Panel();
  p.hass = mockHass("fr");
  p._view = mockView();
  p._view.machines.length = 1;
  p._view.timeline = [];
  const m = p._view.machines[0];
  m.units[0].drying = { active: true, minutes: 90, target: 55 };
  m.equipment = {
    left_nozzle_temp: "sensor.left", right_nozzle_temp: "sensor.right", right_extruder_tray: "sensor.tray",
    hotend_19: "sensor.head", hotend_19_used_time: "sensor.hours",
  };
  Object.assign(p.hass.states, {
    "sensor.left": { state: "unavailable" }, "sensor.right": { state: "205" }, "sensor.tray": { state: "PLA blue" },
    "sensor.head": { state: "mounted", attributes: { slot: 4 } }, "sensor.hours": { state: "121.5" },
  });
  const html = p._overviewTab();
  assert.doesNotMatch(html, /class="bench"|class="timeline"|NaN|121,5 h/);
  for (const text of ["Buse gauche", "Buse droite", "205 °C", "PLA blue", "Séchage 55 °C · 1 h 30", "#4"]) {
    assert.ok(html.includes(text), text);
  }
  p._do_rack({ dataset: { machine: m.id } });
  assert.match(p.shadowRoot.innerHTML, /121,5 h/);
});

test("linked AMS spools count once and remain visible in both source filters", () => {
  const p = new Panel();
  p.hass = mockHass("en");
  p._view = mockView();
  p._view.stock = Array.from({ length: 57 }, (_, i) => ({
    source: "filament_manager", name: `PLA ${i}`, remaining_g: i < 6 ? 0 : 500, pct: i < 6 ? 0 : 50,
  }));
  const slots = Array.from({ length: 10 }, (_, i) => ({ stock_index: i, empty: false, grams: 999 }));
  p._view.machines[0].units = [{ name: "AMS", slots }];
  const rows = p._allSpools();
  assert.equal(rows.length, 57);
  assert.equal(rows.filter((r) => r.loaded).length, 10);
  assert.equal(rows.reduce((g, r) => g + r.remaining_g, 0), 25500);
  assert.match(p._kpis(), /Spools<\/span><strong>57<\/strong>/);
  for (const [source, count] of [["ams", 10], ["outside", 47], ["filament_manager", 57], ["empty", 6], ["all", 57]]) {
    p._ui.source = source;
    const html = p._materialsTab();
    assert.equal(html.split('class="card spool"').length - 1, count);
    assert.match(html, new RegExp(`data-source="${source}" aria-pressed="true">[^<]+ · ${count}</button>`));
  }
  slots[0].external = true;
  p._ui.source = "outside";
  assert.match(p._materialsTab(), />PLA 0</);
  assert.doesNotMatch(p._materialsTab(), />PLA 1</);
  p._ui.search = "PLA 1";
  assert.match(p._materialsTab(), /data-source="outside" aria-pressed="true">[^<]+ · 10</);
  slots.push({ empty: false, material: "PETG" }, { empty: true });
  assert.equal(p._allSpools().length, 58);
});

test("every language has every key, with the same placeholders", () => {
  const en = STRINGS.en;
  const holes = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
  for (const [lang, table] of Object.entries(STRINGS)) {
    for (const key of Object.keys(en)) {
      assert.ok(key in table, `${lang}: ${key}`);
      assert.equal(holes(table[key]), holes(en[key]), `${lang}: ${key}`);
    }
  }
  assert.equal(Object.keys(STRINGS).length, 22);
});

test("the panel follows the user's language", () => {
  assert.ok(render("workshop", "fr").includes("L'établi"));
  assert.ok(render("workshop", "de").includes("Die Werkbank"));
});

test("drawings by model", () => {
  assert.equal(drawingKey({ kind: "printer", integration: "bambu_lab", model: "H2D" }), "h2d");
  assert.equal(drawingKey({ kind: "printer", integration: "ha_creality_ws", model: "K1 Max" }), "k1max");
  assert.equal(drawingKey({ kind: "printer", integration: "prusalink", model: "MK4" }), "generic");
  assert.equal(drawingKey({ kind: "resin", model: "Saturn 4 Ultra" }), "saturn4");
  assert.equal(drawingKey({ kind: "laser", brand: "xTool", model: "S1" }), "xtool_s1");
  assert.equal(drawingKey({ kind: "cnc", model: "Shapeoko 5 Pro" }), "shapeoko");
  assert.equal(drawingKey({ kind: "dryer", model: "PolyDryer" }), "polydryer");
  assert.equal(drawingKey({ kind: "extractor", model: "CLOUDLINE T6" }), "cloudline");
  assert.equal(drawingKey({ kind: "cnc", model: "Shapeoko", drawing: "carvera" }), "carvera");
});

test("charter: no filled button", () => {
  const html = render("settings");
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  assert.match(css, /\.btn \{[^}]*background: transparent/);
  assert.match(css, /\.fpill \{[^}]*background: transparent/);
});

test("a form changed and not saved is not redrawn by an update", () => {
  const p = new Panel();
  p.hass = mockHass("en");
  p._view = mockView();
  p._tab = "settings";
  p._render();
  const field = { tagName: "INPUT", type: "number", value: "0.31", defaultValue: "0.25" };
  p.shadowRoot.querySelectorAll = () => [field];
  p.shadowRoot.innerHTML = "kept";
  p._render(true);
  assert.equal(p.shadowRoot.innerHTML, "kept");
  field.value = "0.25"; // nothing left to lose: the update is drawn
  p._render(true);
  assert.notEqual(p.shadowRoot.innerHTML, "kept");
});

test("a warning on a running machine shows without stopping it", () => {
  const p = new Panel();
  p.hass = mockHass("en");
  const view = mockView();
  Object.assign(view.machines[0], { state: "running", has_error: true, error: null });
  p._view = view;
  p._tab = "machines";
  p._render();
  assert.ok(p.shadowRoot.innerHTML.includes('class="err"'));
});

test("Elegoo, Anycubic and Dremel printers get their own drawings", () => {
  const key = (integration, model) => drawingKey({ kind: "printer", integration, model, brand: "", name: "" });
  assert.equal(key("elegoo_printer", "Centauri Carbon 2"), "centauri");
  assert.equal(key("elegoo_printer", "Neptune 4 Max"), "neptune4max");
  assert.equal(key("anycubic_cloud", "Kobra S1"), "kobras1");
  assert.equal(key("anycubic_cloud", "Kobra 3"), "kobra3");
  assert.equal(key("dremel_3d_printer", "3D45"), "dremel3d45");
  assert.equal(key("dremel_3d_printer", "3D20"), "dremel3d20");
});
