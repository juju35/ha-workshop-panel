import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as flushPanel } from "node:timers/promises";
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
  assert.equal(pending[0].msg.period, "hour");
  assert.equal(pending[1].msg.period, "5minute");
  assert.equal(pending[1].msg.start_time, "2026-12-18T23:00:00.000Z");
  pending[1].resolve({ "sensor.p1s_nozzle": [{ mean: 205, min: 20, max: 228, start: Date.parse(p._view.now) - 300000 }] });
  await flushPanel();
  assert.match(results.innerHTML, /First job/);
  assert.match(results.innerHTML, /midnight\.3mf/);
  assert.doesNotMatch(results.innerHTML, /Older job|previous\.3mf/);
  assert.match(results.innerHTML, /20 – 228/);
  const latest = results.innerHTML;
  pending[0].resolve({});
  await flushPanel();
  assert.equal(results.innerHTML, latest);
});

test("chart cache shares pending reads, keeps zero readings on refresh and ignores timed-out replies", async () => {
  const { Panel, ctx } = load();
  const timers = new Map();
  ctx.setTimeout = (fn, delay) => {
    timers.set(fn, delay);
    return fn;
  };
  ctx.clearTimeout = (fn) => timers.delete(fn);
  let now = Date.parse("2026-12-19T12:06:00Z");
  ctx.Date = class extends Date {
    static now() { return now; }
  };
  const p = new Panel();
  const reads = [];
  p.hass = {
    ...mockHass("fr"),
    states: { "sensor.p1s_nozzle": { attributes: { state_class: "measurement" } } },
    callWS: (msg) => new Promise((resolve) => reads.push({ msg, resolve })),
  };
  p._view = mockView();
  p._view.period_starts = { today: "2026-12-19T00:00:00+01:00", week: "2026-12-13T00:00:00+01:00" };
  p._tab = "history";
  const results = { querySelectorAll: () => [] };
  p.shadowRoot.querySelector = (selector) => selector === ".history-results" ? results : null;
  const select = (period) => p._do_period({ dataset: { period } });
  const response = (mean) => ({ "sensor.p1s_nozzle": [{ start: Date.parse(p._view.now) - 300000, mean }] });
  for (const period of ["today", "week", "today", "today"]) select(period);
  assert.equal(reads.length, 2);
  reads[0].resolve(response(0));
  reads[1].resolve(response(52));
  await flushPanel();
  select("week");
  assert.match(results.innerHTML, /52 – 52/);
  select("today");
  assert.match(results.innerHTML, /0 – 0/);
  now += 90000;
  p._updateHistory();
  assert.equal(reads.length, 2);
  now += 300000;
  p._updateHistory();
  assert.equal(reads.length, 3);
  assert.match(results.innerHTML, /0 – 0/);
  assert.doesNotMatch(results.innerHTML, /Chargement/);
  assert.equal(timers.size, 1);
  const [[timeout, delay]] = timers;
  assert.equal(delay, 12000);
  timeout();
  assert.match(results.innerHTML, /Erreur/);
  p._updateHistory();
  assert.equal(reads.length, 3);
  select("today");
  reads[3].resolve(response(28));
  await flushPanel();
  reads[2].resolve(response(99));
  await flushPanel();
  assert.match(results.innerHTML, /28 – 28/);
  assert.doesNotMatch(results.innerHTML, /99 – 99|Erreur/);
  assert.equal(timers.size, 0);
});

test("a non-statistical sensor never blocks measurement charts", async () => {
  const p = new Panel();
  const pending = [];
  p.hass = {
    ...mockHass("en"),
    states: { "sensor.power": { state: "12", attributes: {} } },
    callWS: (msg) => new Promise((resolve) => pending.push({ msg, resolve })),
  };
  p._view = mockView();
  p._view.machines[0].entities.power = "sensor.power";
  p._tab = "history";
  const results = { querySelectorAll: () => [] };
  p.shadowRoot.querySelector = (selector) => selector === ".history-results" ? results : null;
  p._updateHistory();
  assert.equal(pending.length, 2);
  assert.equal(pending[1].msg.entity_ids.join(), "sensor.power");
  const start = Date.parse(p._view.now) - 300000;
  pending[0].resolve({ "sensor.p1s_nozzle": [{ start, mean: 26 }] });
  await flushPanel();
  assert.match(results.innerHTML, /26 – 26/);
  pending[1].resolve({ "sensor.power": [{ lu: start / 1000, s: "12" }] });
  await flushPanel();
  assert.match(results.innerHTML, /12 – 12/);
  assert.doesNotMatch(results.innerHTML, /Loading/);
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

test("a SpoolTracker spool without a clear slot keeps its card, on its printer", () => {
  const p = new Panel();
  p.hass = mockHass("en");
  p._view = mockView();
  p._view.machines.forEach((m) => { m.units = []; });
  const spool = { source: "spooltracker", material: "PLA", color: "#2d6a4f", remaining_g: 396, pct: null };
  p._view.stock = [
    { ...spool, name: "PLA - Green", location: "P1S workshop", on_machine: true },
    { ...spool, name: "PLA - Lime", location: "", on_machine: false },
  ];
  const html = p._materialsTab();
  assert.match(html, /class="tag on">P1S workshop</);
  assert.match(html, /class="tag">SpoolTracker</);
  assert.match(html, /data-source="spooltracker" aria-pressed="false">SpoolTracker · 2</);
  // On a machine, in an unknown slot: neither in the AMS nor outside it
  assert.match(html, /data-source="ams" aria-pressed="false">[^<]+ · 0</);
  assert.match(html, /data-source="outside" aria-pressed="false">[^<]+ · 1</);
  // Once linked, the app's grams never come with the printer's percentage
  p._view.machines[0].units = [{ name: "AMS", slots: [{ stock_index: 0, empty: false, grams: 396, remain_pct: 12 }] }];
  const [linked] = p._allSpools();
  assert.deepEqual([linked.remaining_g, linked.pct], [396, null]);
});

test("drying keeps telemetry visible and rechecks the printer lock at confirmation", async () => {
  const p = new Panel();
  const calls = [];
  const states = { dev: { state: "off" }, enc: { state: "on" }, hybrid: { state: "off" } };
  p.hass = {
    ...mockHass("fr"),
    states,
    services: { bambu_lab: { start_filament_drying: {}, stop_filament_drying: {} } },
    callService: async (...args) => calls.push(args),
  };
  p._view = mockView();
  const m = p._view.machines[0];
  m.switch_on = true;
  m.equipment = { developer_lan_mode: "dev", mqtt_encryption: "enc", hybrid_mode_blocks_control: "hybrid" };
  const u = m.units[0];
  u.drying = { device: "ams", model: "AMS HT", active: true, duration: 720, minutes: 660 };
  assert.match(p._dryer(m, u), /progress max="720" value="60"/);
  assert.match(p._dryer(m, u), /disabled.*Mode développeur requis/);
  states.dev.state = "on";
  p._do_dry_stop({ dataset: { ref: "ams" } });
  assert.ok(p._confirm);
  states.dev.state = "off";
  p._do_confirm();
  assert.equal(calls.length, 0);
  states.enc.state = "off";
  assert.match(p._dryer(m, u), /data-action="dry_stop"/);
  states.hybrid.state = "on";
  assert.match(p._dryer(m, u), /disabled/);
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

test("the live camera stream starts only on request", () => {
  const p = new Panel();
  p.hass = mockHass("en");
  p._view = mockView();
  const m = p._view.machines[0];
  m.camera = "camera.p1s";
  p.hass.states["camera.p1s"] = { state: "idle", attributes: { entity_picture: "/api/camera_proxy/camera.p1s?token=x" } };
  assert.doesNotMatch(p._media(m), /<slot/);
  assert.match(p._media(m), /data-action="live"[^>]*aria-pressed="false"/);
  p._do_live({ dataset: { camera: "camera.p1s" } });
  assert.match(p._media(m), /<slot name="stream" data-camera="camera\.p1s">/);
  p._do_live({ dataset: { camera: "camera.p1s" } });
  assert.doesNotMatch(p._media(m), /<slot/);
});

test("deleting an upkeep task asks first", () => {
  const { Panel } = load();
  const el = new Panel();
  el._view = mockView();
  el.hass = mockHass("fr");
  const sent = [];
  el._ws = (msg) => {
    sent.push(msg);
    return Promise.resolve({});
  };
  el._do_task_delete({ dataset: { task: "t1" } });
  assert.equal(sent.length, 0);
  assert.match(el._confirm.text, /P1S · Graisser les tiges · Supprimer/);
  el._do_confirm();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].op, "delete");
  assert.equal(el._confirm, null);
});

test("a refused subscription is asked again", async () => {
  const { Panel, ctx } = load();
  const waits = [];
  ctx.setTimeout = (run, ms) => waits.push({ run, ms });
  const el = new Panel();
  el.isConnected = true;
  let asked = 0;
  const hass = mockHass();
  hass.connection.subscribeMessage = (show) => {
    asked += 1;
    if (asked < 3) return Promise.reject(new Error("not_loaded"));
    show(mockView());
    return Promise.resolve(() => {});
  };
  el.hass = hass;
  await new Promise(setImmediate);
  assert.equal(el._error, "not_loaded");
  waits.at(-1).run();
  await new Promise(setImmediate);
  assert.deepEqual(waits.map((w) => w.ms), [3000, 6000]);
  waits.at(-1).run();
  await new Promise(setImmediate);
  assert.equal(el._error, null);
  assert.equal(asked, 3);
});

test("the cost so far and the expected cost are shown apart", () => {
  const { Panel } = load();
  const el = new Panel();
  el._view = mockView();
  el._view.machines[0].job_cost_total = 3.4;
  el.hass = mockHass("fr");
  const html = el._tiles(el._view.machines[0]);
  assert.match(html, /Coût à ce stade/);
  assert.match(html, /Coût prévu<\/div><strong>3,40/);
});

test("a spool's color is escaped in the header", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  el._view.machines[0].units[0].slots[0].color = "a&b";
  assert.match(el._topContent(), /fill="a&amp;b"/);
});

test("an integration older than the panel is asked for everything", async () => {
  const { Panel } = load();
  const el = new Panel();
  el.isConnected = true;
  const asked = [];
  const hass = mockHass();
  hass.connection.subscribeMessage = (show, msg) => {
    asked.push(msg);
    if (msg.changes) return Promise.reject({ code: "invalid_format" });
    show(mockView());
    return Promise.resolve(() => {});
  };
  el.hass = hass;
  await new Promise(setImmediate);
  assert.deepEqual(asked.map((msg) => !!msg.changes), [true, false]);
  assert.equal(el._error, null);
  assert.equal(el._view.jobs.length, 1);
});

test("an update without the jobs keeps those already received", () => {
  const el = new Panel();
  let push;
  const hass = mockHass();
  hass.connection.subscribeMessage = (show) => {
    push = show;
    return Promise.resolve(() => {});
  };
  el.hass = hass;
  push(mockView());
  const { jobs, ...rest } = mockView();
  push({ ...rest, running: 0 });
  assert.equal(el._view.running, 0);
  assert.equal(el._view.jobs[0].id, jobs[0].id);
});

test("a single machine: its curves, latest jobs and upkeep instead of the Workshop tab's card", () => {
  const el = new Panel();
  el._view = mockView();
  const [job] = el._view.jobs;
  el._view.jobs = [...Array.from({ length: 7 }, (_, i) => ({ ...job, name: `Part ${i}` })), { ...job, machine: "m2", name: "Other" }];
  el.hass = mockHass("fr");
  assert.match(el._machinesTab(), /<article class="full">/);
  el._view.machines.length = 1;
  const html = el._machinesTab();
  assert.doesNotMatch(html, /<article class="full">|Other|col_machine/);
  for (const text of ["Dernières 24 h", "Derniers travaux", "Part 4", "Graisser les tiges", ">Bambu Lab<"]) assert.ok(html.includes(text), text);
  assert.ok(!html.includes("Part 5"), "the five latest only");
});

test("the time left follows the end of the job", () => {
  const el = new Panel();
  el._view = mockView();
  el.hass = mockHass("fr");
  const m = el._view.machines[0];
  assert.match(el._endTile(m), /\d\d:\d\d <span class="left">· encore 1 h 15</);
  m.remaining_min = 0;
  assert.doesNotMatch(el._endTile(m), /encore/);
  m.remaining_min = null;
  assert.match(el._endTile(m), /<strong>—</);
});

test("a count takes the singular of its language", () => {
  const el = new Panel();
  const text = (language, key, values) => {
    el.hass = mockHass(language);
    return el._t(key, values);
  };
  assert.equal(text("fr", "n_failed", { n: 1 }), "1 échec");
  assert.equal(text("fr", "n_failed", { n: 2 }), "2 échecs");
  assert.equal(text("en", "n_alerts", { n: 0 }), "0 alerts");
  assert.equal(text("ru", "left_days", { n: 21 }), "через 21 день");
  assert.equal(text("en", "left_jobs", { n: "1,001", count: 1001 }), "in 1,001 jobs");
});

test("the notification service is chosen from a list that keeps the saved one", () => {
  const el = new Panel();
  el._view = mockView();
  el.hass = { ...mockHass("en"), services: { notify: { mobile_app_phone: {}, send_message: {} } } };
  assert.match(el._settingsTab(), /<option value="" selected>No notification/);
  assert.match(el._settingsTab(), /<option value="notify.mobile_app_phone" >/);
  assert.doesNotMatch(el._settingsTab(), /send_message/);
  el._view.options.notify = "mobile_app_away"; // saved without its domain, its phone away
  assert.match(el._settingsTab(), /<option value="notify.mobile_app_away" selected>/);
});

test("a machine with a camera or a model picture gets the large picture, a drawing does not", () => {
  const el = new Panel();
  el._view = mockView();
  el.hass = mockHass("en");
  const m = el._view.machines[0];
  m.camera = "camera.p1s"; // known to the machine, absent from Home Assistant
  assert.match(el._fullCard(m), /<article class="full">/);
  el.hass.states["camera.p1s"] = { state: "idle", attributes: { entity_picture: "/api/camera_proxy/camera.p1s" } };
  assert.match(el._fullCard(m), /<article class="full pictured">.*<img class="cam camera"/);
});

const header = (el, tab) => {
  el._tab = tab;
  return el._topContent();
};

test("each tab has its own header, titled with its name", () => {
  const el = new Panel();
  el.hass = mockHass("fr");
  el._view = mockView();
  const tabs = ["workshop", "machines", "materials", "history", "upkeep", "settings"];
  const scenes = new Set();
  for (const tab of tabs) {
    const html = header(el, tab);
    assert.ok(html.includes(`<h1>${STRINGS.fr[`tab_${tab}`]}</h1>`), tab);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/, tab);
    assert.equal(header(el, tab), html, `${tab}: the same view draws the same scene`);
    scenes.add(html.match(/<svg class="scene"[\s\S]*/)[0]);
  }
  assert.equal(scenes.size, tabs.length);
});

test("the headers are drawn without machines, spools, jobs nor tasks, at any width", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  for (const width of [320, 390, 700, 1024, 1900]) {
    el.clientWidth = width;
    for (const view of [null, { ...mockView(), machines: [], stock: [], low_stock: [], jobs: [], tasks: [], alerts: [], stats: {} }, mockView()]) {
      el._view = view;
      for (const tab of ["workshop", "machines", "materials", "history", "upkeep", "settings"]) assert.doesNotMatch(header(el, tab), /NaN|undefined|Infinity/, `${tab} ${width}`);
    }
  }
});

test("the headers show the workshop's own data", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  el._view.jobs[0].end = "2026-12-19T11:05:00+00:00";
  assert.match(header(el, "machines"), />Error<\/text>/);
  assert.match(header(el, "materials"), />40 g<\/text>/);
  assert.match(header(el, "history"), />€1.62<\/text>/);
  assert.match(header(el, "upkeep"), />184 h<\/text>/);
  assert.match(header(el, "settings"), />€0.25<\/text>/);
  assert.doesNotMatch(header(el, "settings"), /hs-bob|50°/); // no notification service, no automatic power off
  Object.assign(el._view.options, { notify: "notify.phone", auto_off: true });
  assert.match(header(el, "settings"), /hs-bob[\s\S]*>50°</);
});

test("nothing an integration gives becomes markup in the headers", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  const bad = '"><img src=x>';
  for (const m of el._view.machines) {
    Object.assign(m, { name: bad, temperature: bad, progress: m.progress === null ? null : bad });
    for (const u of m.units) for (const s of u.slots) s.color = bad;
  }
  for (const r of el._view.stock) r.color = bad;
  for (const tab of ["workshop", "machines", "materials", "history", "upkeep", "settings"]) assert.ok(!header(el, tab).includes("<img"), tab);
});

test("deleting a machine asks first", () => {
  const { Panel } = load();
  const el = new Panel();
  el._view = mockView();
  el.hass = mockHass("fr");
  const sent = [];
  el._ws = (msg) => {
    sent.push(msg);
    return Promise.resolve({});
  };
  el._do_delete_machine({ dataset: { machine: "m2" } });
  assert.equal(sent.length, 0);
  assert.match(el._confirm.text, /xTool P2 · Supprimer/);
  el._do_confirm();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "workshop/machine/delete");
  assert.equal(sent[0].machine, "m2");
  assert.equal(el._confirm, null);
});

test("history shows resin in mL/L and filament in g/kg", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  el._ui.period = "today";
  el._view.stats.today = { ...el._view.stats.today, material_g: 80, material_ml: 1200 };
  const [base] = el._view.jobs;
  el._view.jobs = [
    { ...base, id: "j1", machine: "m1", material_g: 48 },
    { ...base, id: "j2", machine: "m3", material_g: 120, material_unit: "ml" },
  ];
  const html = el._historyResults().join("");
  assert.match(html, /80 g · 1\.2 L/);
  assert.match(html, />48 g</);
  assert.match(html, />120 mL</);
});

test("printer glow gradient ids are unique per machine and deterministic", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  const m1 = el._view.machines[0];
  const m2 = { ...m1, id: "m4", name: "P1S 2" };
  const a = el._benchTile(m1, false);
  const b = el._benchTile(m2, false);
  assert.equal(a, el._benchTile(m1, false));
  const idA = a.match(/id="(ws-glow-[^"]+)"/)?.[1];
  const idB = b.match(/id="(ws-glow-[^"]+)"/)?.[1];
  assert.ok(idA && idB && idA !== idB);
  assert.ok(a.includes(`url(#${idA})`) && b.includes(`url(#${idB})`));
});

test("history filters, cost breakdown, job deletion confirmation and csv escaping work", () => {
  const { Panel } = load();
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  el._ui.period = "today";
  el._view.stats.today = { ...el._view.stats.today, cost: 2.5, cost_material: 1.5, cost_energy: 0.4, cost_wear: 0.6 };
  const [base] = el._view.jobs;
  el._view.jobs = [
    { ...base, id: "j1", machine: "m1", name: "=SUM(A1)", result: "finished", note: "First layer ok" },
    { ...base, id: "j2", machine: "m3", name: "Bracket", result: "failed", material_unit: "ml", material_g: 50 },
  ];
  const full = el._historyResults().join("");
  assert.match(full, /Material €1\.50 · Energy €0\.40 · Wear €0\.60/);
  assert.doesNotMatch(full, /Other/);
  assert.match(full, /First layer ok/);
  // Jobs older than the breakdown: apart when there are others, no empty bar when there is nothing else.
  el._view.stats.today = { ...el._view.stats.today, cost: 4, cost_other: 1.5 };
  assert.match(el._historyResults().join(""), /Wear €0\.60 · Other €1\.50/);
  el._view.stats.today = { ...el._view.stats.today, cost_material: 0, cost_energy: 0, cost_wear: 0, cost_other: 4 };
  assert.doesNotMatch(el._historyResults().join(""), /cost-bar/);
  el._ui.jobResult = "failed";
  const filtered = el._filteredJobs(el._view.jobs);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "j2");
  const csv = el._buildCsv(el._view.jobs, { m1: "P1S", m3: "Saturn 4" });
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes(`"'=SUM(A1)"`));
  assert.ok(csv.includes(`"ml"`));
  const sent = [];
  el._ws = (msg) => {
    sent.push(msg);
    return Promise.resolve({});
  };
  el._do_job_delete({ dataset: { job: "j2" } });
  assert.equal(sent.length, 0);
  assert.match(el._confirm.text, /Bracket · Delete/);
  el._do_confirm();
  assert.equal(sent.length, 1);
  assert.deepEqual({ ...sent[0] }, { type: "workshop/job", op: "delete", job: "j2" });
});

test("upkeep shows history log and inline edit editor for non-head tasks", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  const initial = el._upkeepTab();
  assert.match(initial, /class="task-log"/);
  assert.match(initial, /History · 1/);
  assert.match(initial, /data-action="task_edit" data-task="t1"/);
  el._ui.editTask = "t1";
  assert.match(el._upkeepTab(), /data-form="task_edit" data-task="t1"/);
});

test("filament shortage shows on machine card and alert banner", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  const m = el._view.machines[0];
  m.filament_shortage = { needed_g: 200, available_g: 80, slot: "PLA Basic" };
  el._view.alerts.push({ kind: "shortage", machine: m.id, name: m.name, needed_g: 200, available_g: 80, slot: "PLA Basic" });
  assert.match(el._fullCard(m), /Not enough filament: 200 g needed, 80 g left/);
  assert.match(el._alerts(), /Not enough filament: 200 g needed, 80 g left/);
});

test("kpis navigate and alerts differentiate severity tones", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  el._view.alerts.push({ kind: "task", machine: "m1", name: "P1S", key: "lubricate_rails" });
  const alerts = el._alerts();
  assert.match(alerts, /class="alert-row bad"/);
  assert.match(alerts, /class="alert-row warn"/);
  const kpis = el._kpis();
  assert.match(kpis, /<button type="button" class="kpi" data-action="kpi" data-key="machines" data-target="machines">/);
  el._tab = "workshop";
  el._do_kpi({ dataset: { target: "machines" } });
  assert.equal(el._tab, "machines");
  el._ui.source = "empty";
  el._do_kpi({ dataset: { target: "materials" } });
  assert.equal(el._tab, "materials");
  assert.equal(el._ui.source, "all");
});

test("stacked cost bar, curve machine filter, upkeep grid and balanced settings render cleanly", async () => {
  const el = new Panel();
  el.hass = {
    ...mockHass("en"),
    states: {
      "sensor.p1s_nozzle": { attributes: { state_class: "measurement", unit_of_measurement: "°C" } },
      "sensor.saturn_temp": { attributes: { state_class: "measurement", unit_of_measurement: "°C" } },
    },
    callWS: async () => ({
      "sensor.p1s_nozzle": [{ start: Date.parse("2026-12-19T11:55:00+00:00"), mean: 215, min: 200, max: 220 }],
      "sensor.saturn_temp": [{ start: Date.parse("2026-12-19T11:55:00+00:00"), mean: 25, min: 22, max: 26 }],
    }),
  };
  el._view = mockView();
  el._view.machines[1].entities = {};
  el._view.machines[2].entities = { temperature: "sensor.saturn_temp" };
  el._view.stats.today = { ...el._view.stats.today, cost: 2.5, cost_material: 1.5, cost_energy: 0.4, cost_wear: 0.6 };
  el._tab = "history";
  const results = { querySelectorAll: () => [] };
  el.shadowRoot.querySelector = (s) => (s === ".history-results" ? results : null);
  const first = el._historyResults().join("");
  assert.match(first, /class="cost-bar"/);
  assert.match(first, /class="seg-mat"/);
  assert.match(first, /class="seg-nrg"/);
  assert.match(first, /class="seg-wear"/);
  assert.match(first, /data-action="curve_machine" data-machine="m1"/);
  await flushPanel();
  assert.match(results.innerHTML, /class="area"/);
  assert.match(results.innerHTML, /class="curve-now">215 °C/);
  assert.match(results.innerHTML, /Saturn 4 · Temperature/);
  el._do_curve_machine({ dataset: { machine: "m1" } });
  assert.match(results.innerHTML, /P1S · Nozzle/);
  assert.doesNotMatch(results.innerHTML, /Saturn 4 · Temperature/);
  const upkeep = el._upkeepTab();
  assert.match(upkeep, /class="task-info"/);
  assert.match(upkeep, /class="task-prog"/);
  assert.match(upkeep, /class="task-actions"/);
  assert.match(upkeep, /class="form task-add-form"/);
  const settings = el._settingsTab();
  assert.equal((settings.match(/class="col"/g) || []).length, 2);
  assert.match(settings, /class="span2"><span class="lbl small">Dynamic electricity price sensor/);
});

test("machine breakdown, add job form, low stock filter and quiet hours settings", () => {
  const el = new Panel();
  el.hass = mockHass("en");
  el._view = mockView();
  const [base] = el._view.jobs;
  el._view.jobs = [
    { ...base, id: "j1", machine: "m1", cost: 3.2, result: "finished", duration_s: 3600 },
    { ...base, id: "j2", machine: "m3", cost: 1.8, result: "failed", duration_s: 1800 },
  ];
  el._tab = "history";
  const results = { querySelectorAll: () => [] };
  el.shadowRoot.querySelector = (s) => (s === ".history-results" ? results : null);
  const hist = el._historyResults().join("");
  assert.match(hist, /class="mb-grid"/);
  assert.equal((hist.match(/class="tile mb-card/g) || []).length, 2);
  el._do_machine_filter({ dataset: { machine: "m3" } });
  assert.equal(el._ui.jobMachine, "m3");
  el._do_machine_filter({ dataset: { machine: "m3" } });
  assert.equal(el._ui.jobMachine, "all");
  el._do_job_add_toggle();
  assert.match(results.innerHTML, /data-form="job_add"/);
  el._do_job_add_toggle();
  assert.doesNotMatch(results.innerHTML, /data-form="job_add"/);
  const mat = el._materialsTab();
  assert.match(mat, /data-source="low"/);
  el._tab = "workshop";
  el._do_kpi({ dataset: { target: "low_stock" } });
  assert.equal(el._tab, "materials");
  assert.equal(el._ui.source, "low");
  const settings = el._settingsTab();
  for (const name of ["quiet_start", "quiet_end", "quiet_allow_errors"]) {
    assert.ok(settings.includes(`name="${name}"`), name);
  }
});
