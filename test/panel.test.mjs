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
