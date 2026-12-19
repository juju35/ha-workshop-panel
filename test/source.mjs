// Evaluates the assembled panel (custom_components/workshop/frontend/workshop-panel.js) with a minimal DOM, and
// returns the panel class and a mock view. Build it first: node scripts/build-frontend.mjs.
import { readFileSync } from "node:fs";
import vm from "node:vm";

export const load = () => {
  const defined = new Map();
  class FakeRoot {
    constructor() {
      this.innerHTML = "";
      this.activeElement = null;
    }
    addEventListener() {}
    querySelector() {
      return null;
    }
    querySelectorAll() {
      return [];
    }
  }
  class HTMLElement {
    constructor() {
      this.classList = { toggle() {} };
    }
    attachShadow() {
      this.shadowRoot = new FakeRoot();
      return this.shadowRoot;
    }
    addEventListener() {}
    dispatchEvent() {}
  }
  const ctx = {
    HTMLElement,
    customElements: { get: (n) => defined.get(n), define: (n, c) => defined.set(n, c) },
    location: { search: "", href: "http://ha.local/workshop" },
    history: { replaceState() {}, state: null },
    URL,
    URLSearchParams,
    Intl,
    Date,
    Math,
    JSON,
    Number,
    String,
    Object,
    Array,
    Set,
    Map,
    console: { info() {}, log: console.log, warn: console.warn, error: console.error },
    setTimeout,
    clearTimeout,
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("../custom_components/workshop/frontend/workshop-panel.js", import.meta.url), "utf8"), ctx);
  vm.runInContext("this.__STRINGS = STRINGS; this.__drawingKey = drawingKey;", ctx);
  return { Panel: defined.get("workshop-panel"), STRINGS: ctx.__STRINGS, drawingKey: ctx.__drawingKey, ctx };
};

const machine = (over) => ({
  id: "m1",
  name: "P1S",
  kind: "printer",
  brand: "Bambu Lab",
  model: "P1S",
  integration: "bambu_lab",
  manual: false,
  hidden: false,
  drawing: null,
  device_id: "d1",
  entities: { status: "sensor.p1s_print_status", progress: "sensor.p1s_print_progress", nozzle: "sensor.p1s_nozzle" },
  state: "running",
  status_text: "printing",
  progress: 60,
  remaining_min: 75,
  end_time: null,
  job: "Sensor box",
  layer: 120,
  total_layers: 236,
  nozzle: 220,
  nozzle_target: 220,
  bed: 55,
  bed_target: 55,
  chamber: 27,
  temperature: null,
  humidity: null,
  power_w: 120,
  light_on: true,
  switch_on: true,
  camera: null,
  cover: null,
  error: null,
  actions: ["pause", "stop"],
  units: [{ name: "AMS 1", temperature: 37, humidity: 28, slots: [{ name: "PLA Basic", material: "PLA", color: "#16a34a", remain_pct: 40, grams: null, active: true, empty: false }] }],
  job_started: "2026-12-19T09:00:00+00:00",
  job_cost: 1.2,
  hours: 1284,
  jobs_done: 612,
  ...over,
});

const stats = { jobs: 2, finished: 1, failed: 1, success_rate: 50, hours: 3.2, material_g: 80, energy_kwh: 0.4, cost: 2.5 };

export const mockView = () => ({
  version: "1.0.0",
  now: "2026-12-19T12:00:00+00:00",
  currency: "EUR",
  options: { electricity_price: 0.25, filament_price: 20, resin_price: 30, wear_price: 0.3, notify: "", notify_end: true, notify_error: true, notify_low_stock: true, low_stock_grams: 100, auto_off: false, auto_off_temp: 50, auto_off_delay: 10, extractor_follow: false, extractor_delay: 5, hide_header: "off", badge: true, sources: ["ams", "spoolman", "filament_manager"] },
  machine_settings: {},
  machines: [
    machine(),
    machine({ id: "m2", name: "xTool P2", kind: "laser", brand: "xTool", model: "P2", integration: "", manual: true, state: "idle", progress: null, job: null, units: [], actions: [], light_on: null }),
    machine({ id: "m3", name: "Saturn 4", kind: "resin", brand: "Elegoo", model: "Saturn 4 Ultra", state: "error", error: "Resin too cold", progress: null, units: [] }),
  ],
  stock: [{ source: "spoolman", entity_id: "sensor.spool_1", name: "PETG", vendor: "Polymaker", material: "PETG", color: "#e5e7eb", remaining_g: 40, initial_g: 1000, price: 25, location: "Shelf A", pct: 4 }],
  low_stock: [{ source: "spoolman", entity_id: "sensor.spool_1", name: "PETG", vendor: "Polymaker", material: "PETG", color: "#e5e7eb", remaining_g: 40, initial_g: 1000, price: 25, location: "Shelf A", pct: 4 }],
  jobs: [{ id: "j1", machine: "m1", name: "Gears", start: "2026-12-19T09:00:00+00:00", end: "2026-12-19T11:05:00+00:00", duration_s: 7500, result: "finished", energy_kwh: 0.2, material_g: 48, cost: 1.62 }],
  timeline: [{ id: "j1", machine: "m1", name: "Gears", start: "2026-12-19T09:00:00+00:00", end: "2026-12-19T11:05:00+00:00", result: "finished" }],
  stats: { today: stats, week: stats, month: stats, days30: stats },
  tasks: [{ id: "t1", machine: "m1", key: "lubricate_rails", name: null, every_hours: 200, every_jobs: null, every_days: null, done_at: "2026-12-01T00:00:00+00:00", hours_at: 1100, jobs_at: 600, log: ["2026-11-01T00:00:00+00:00"], ratio: 0.92, unit: "hours", left: 16, state: "soon", machine_name: "P1S" }],
  alerts: [{ kind: "machine", machine: "m3", name: "Saturn 4", state: "error", text: "Resin too cold" }],
  running: 1,
});

export const mockHass = (language = "en") => ({
  language,
  locale: { language },
  themes: { darkMode: false },
  user: { is_admin: true },
  states: {},
  connection: { subscribeMessage: () => Promise.resolve(() => {}) },
  callWS: () => Promise.resolve({}),
});
