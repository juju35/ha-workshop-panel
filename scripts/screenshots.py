"""Render the Workshop panel with mock data and save the README screenshots, light and dark.

Usage: python scripts/screenshots.py  (needs `pip install playwright pillow`, `playwright install chromium`, ffmpeg and
the assembled panel: node scripts/build-frontend.mjs). CHROMIUM_PATH=/path/to/chrome to use another browser.
The clock is frozen, the time zone is UTC and every CSS animation is paused at a fixed time (shadow roots and
::before/::after included), so the pictures are the same at each run. A screenshot is only written when its pixels
changed. The header's animation (the machines at work) is recorded as a GIF, stepped frame by frame.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PANEL_JS = (ROOT / "custom_components/workshop/frontend/workshop-panel.js").read_text()
OUT = ROOT / "screenshots"
NOW = "2026-12-19T12:24:00Z"
WIDTH = 1024

THEMES = {
    "light": {
        "--primary-background-color": "#f3f4f6",
        "--card-background-color": "#ffffff",
        "--primary-text-color": "#212121",
        "--secondary-text-color": "#6b6b6b",
        "--divider-color": "rgba(0,0,0,.12)",
    },
    "dark": {
        "--primary-background-color": "#111518",
        "--card-background-color": "#1b2126",
        "--primary-text-color": "#e6ebee",
        "--secondary-text-color": "#9aa6ae",
        "--divider-color": "rgba(225,225,225,.12)",
    },
}


def machine(**over):
    base = {
        "id": "m1",
        "name": "P1S workshop",
        "kind": "printer",
        "brand": "Bambu Lab",
        "model": "P1S",
        "integration": "bambu_lab",
        "manual": False,
        "hidden": False,
        "drawing": None,
        "device_id": "d1",
        "entities": {
            "status": "sensor.p1s_print_status",
            "progress": "sensor.p1s_print_progress",
            "nozzle": "sensor.p1s_nozzle_temperature",
            "bed": "sensor.p1s_bed_temperature",
            "light": "light.p1s_chamber_light",
            "pause": "button.p1s_pause",
            "stop": "button.p1s_stop",
        },
        "state": "running",
        "status_text": "printing",
        "progress": 60,
        "remaining_min": 116,
        "end_time": None,
        "job": "Sensor box with screw lid",
        "layer": 120,
        "total_layers": 236,
        "nozzle": 220,
        "nozzle_target": 220,
        "bed": 55,
        "bed_target": 55,
        "chamber": 27,
        "temperature": None,
        "humidity": None,
        "power_w": 118,
        "light_on": True,
        "switch_on": True,
        "camera": None,
        "cover": None,
        "error": None,
        "actions": ["pause", "stop"],
        "units": [],
        "job_started": "2026-12-19T11:18:00Z",
        "job_cost": 1.38,
        "hours": 1284.2,
        "jobs_done": 612,
    }
    base.update(over)
    slug = base["name"].lower().replace(" ", "_")
    roles = {
        "printer": ("status", "progress", "nozzle", "bed", "light", "pause", "stop"),
        "resin": ("status", "temperature"),
        "laser": ("power", "switch"),
        "cnc": ("power", "switch"),
        "dryer": ("temperature", "humidity", "switch"),
        "extractor": ("power", "switch"),
    }[base["kind"]]
    domains = {"light": "light", "pause": "button", "stop": "button", "switch": "switch"}
    base["entities"] = {r: f"{domains.get(r, 'sensor')}.{slug}_{r}" for r in roles}
    return base


def slot(name, material, color, pct, active=False):
    return {
        "name": name,
        "material": material,
        "color": color,
        "remain_pct": pct,
        "grams": None,
        "active": active,
        "empty": False,
    }


AMS = [
    {
        "name": "AMS 1",
        "temperature": 37,
        "humidity": 28,
        "slots": [
            slot("PLA Matte", "PLA", "#f3f4f6", 12),
            slot("Support for PLA/PETG", "PLA-S", "#111827", 57),
            slot("PLA Matte", "PLA", "#111827", 44),
            slot("PLA Basic", "PLA", "#16a34a", 40, True),
        ],
    },
    {
        "name": "AMS 2",
        "temperature": 34,
        "humidity": 3,
        "slots": [
            slot("PETG Matte", "PETG", "#111827", 80),
            slot("PETG Matte", "PETG", "#f3f4f6", 100),
            slot("PETG-CF", "PETG-CF", "#4b5563", 20),
            slot("PETG Matte", "PETG", "#e5e7eb", 4),
        ],
    },
]

MACHINES = [
    machine(units=AMS),
    machine(
        id="m2",
        name="P1S office",
        progress=32,
        remaining_min=161,
        job="Cable clips ×24",
        nozzle=250,
        nozzle_target=250,
        bed=70,
        bed_target=70,
        job_cost=0.64,
        units=[
            {
                "name": "AMS lite",
                "temperature": None,
                "humidity": None,
                "slots": [slot("PETG HF", "PETG", "#2563eb", 66, True)],
            }
        ],
    ),
    machine(
        id="m3",
        name="Prusa MK4",
        brand="Prusa",
        model="MK4",
        integration="prusalink",
        progress=18,
        remaining_min=256,
        job="Headphone stand",
        chamber=None,
        light_on=None,
        actions=[],
        job_cost=0.22,
    ),
    machine(
        id="m4",
        name="Saturn 4",
        kind="resin",
        brand="Elegoo",
        model="Saturn 4 Ultra",
        integration="elegoo_printer",
        state="error",
        status_text="error",
        progress=None,
        remaining_min=None,
        job=None,
        layer=None,
        total_layers=None,
        nozzle=None,
        nozzle_target=None,
        bed=None,
        bed_target=None,
        chamber=None,
        temperature=17,
        error="Resin too cold (17 °C)",
        actions=[],
        job_cost=None,
        light_on=None,
    ),
    machine(
        id="m5",
        name="xTool P2",
        kind="laser",
        brand="xTool",
        model="P2",
        integration="xtool",
        progress=72,
        remaining_min=11,
        job="Signage plates",
        layer=None,
        total_layers=None,
        nozzle=None,
        nozzle_target=None,
        bed=None,
        bed_target=None,
        chamber=None,
        power_w=1380,
        light_on=None,
        actions=[],
        job_cost=0.41,
    ),
    machine(
        id="m6",
        name="Shapeoko",
        kind="cnc",
        brand="Carbide 3D",
        model="Shapeoko 5 Pro",
        integration="",
        manual=True,
        state="idle",
        progress=None,
        remaining_min=None,
        job=None,
        layer=None,
        total_layers=None,
        nozzle=None,
        nozzle_target=None,
        bed=None,
        bed_target=None,
        chamber=None,
        power_w=3,
        light_on=None,
        actions=[],
        job_cost=None,
    ),
    machine(
        id="m7",
        name="Dryer",
        kind="dryer",
        brand="SUNLU",
        model="FilaDryer S2",
        integration="",
        manual=True,
        state="running",
        progress=None,
        remaining_min=80,
        job=None,
        layer=None,
        total_layers=None,
        nozzle=None,
        nozzle_target=None,
        bed=None,
        bed_target=None,
        chamber=None,
        temperature=55,
        humidity=9,
        power_w=40,
        light_on=None,
        actions=[],
        job_cost=None,
    ),
    machine(
        id="m8",
        name="Extractor",
        kind="extractor",
        brand="AC Infinity",
        model="CLOUDLINE T6",
        integration="",
        manual=True,
        state="running",
        progress=None,
        remaining_min=None,
        job=None,
        layer=None,
        total_layers=None,
        nozzle=None,
        nozzle_target=None,
        bed=None,
        bed_target=None,
        chamber=None,
        power_w=24,
        light_on=None,
        actions=[],
        job_cost=None,
    ),
]

STOCK = [
    {
        "source": "spoolman",
        "entity_id": "sensor.spoolman_spool_1",
        "name": "PolyLite PETG",
        "vendor": "Polymaker",
        "material": "PETG",
        "color": "#e5e7eb",
        "remaining_g": 820,
        "initial_g": 1000,
        "price": 24,
        "location": "Shelf A",
        "pct": 82,
    },
    {
        "source": "spoolman",
        "entity_id": "sensor.spoolman_spool_2",
        "name": "Galaxy Black",
        "vendor": "Prusament",
        "material": "PETG",
        "color": "#111827",
        "remaining_g": 40,
        "initial_g": 1000,
        "price": 30,
        "location": "Shelf A",
        "pct": 4,
    },
    {
        "source": "spoolman",
        "entity_id": "sensor.spoolman_spool_3",
        "name": "PLA Matte",
        "vendor": "Sunlu",
        "material": "PLA",
        "color": "#b91c1c",
        "remaining_g": 960,
        "initial_g": 1000,
        "price": 18,
        "location": "Shelf B",
        "pct": 96,
    },
    {
        "source": "filament_manager",
        "entity_id": "sensor.filament_manager_total_spools",
        "name": "TPU 95A",
        "vendor": "eSun",
        "material": "TPU",
        "color": "#facc15",
        "remaining_g": 310,
        "initial_g": 1000,
        "price": None,
        "location": "",
        "pct": 31,
    },
    {
        "source": "filament_manager",
        "entity_id": "sensor.filament_manager_total_spools",
        "name": "ABS",
        "vendor": "Bambu Lab",
        "material": "ABS",
        "color": "#1e3a5f",
        "remaining_g": 1000,
        "initial_g": 1000,
        "price": None,
        "location": "Dryer",
        "pct": 100,
    },
    {
        "source": "spooltracker",
        "entity_id": "sensor.spooltracker_available_spools",
        "name": "PLA - Green",
        "vendor": "",
        "material": "PLA",
        "color": "#16a34a",
        "remaining_g": 396,
        "initial_g": 1000,
        "price": None,
        "location": "P1S workshop",
        "on_machine": True,
        "pct": 40,
    },
    {
        "source": "spooltracker",
        "entity_id": "sensor.spooltracker_available_spools",
        "name": "PETG - Orange",
        "vendor": "",
        "material": "PETG",
        "color": "#f77f00",
        "remaining_g": 720,
        "initial_g": None,
        "price": None,
        "location": "",
        "on_machine": False,
        "pct": None,
    },
]
# SpoolTracker's loaded spool, matched to its slot of the AMS
AMS[0]["slots"][3].update(stock_index=5, grams=396)


def job(i, machine_id, name, start, end, result, grams, kwh, cost):
    return {
        "id": f"j{i}",
        "machine": machine_id,
        "name": name,
        "start": start,
        "end": end,
        "duration_s": 0,
        "result": result,
        "material_g": grams,
        "energy_kwh": kwh,
        "cost": cost,
    }


JOBS = [
    job(1, "m1", "Camera mount", "2026-12-19T08:30:00Z", "2026-12-19T11:00:00Z", "finished", 31, 0.3, 1.45),
    job(2, "m3", "Gears", "2026-12-19T09:00:00Z", "2026-12-19T11:05:00Z", "finished", 48, 0.17, 1.62),
    job(3, "m5", "Coasters", "2026-12-19T10:00:00Z", "2026-12-19T10:30:00Z", "finished", None, 0.7, 2.83),
    job(4, "m4", "Figurine", "2026-12-19T09:30:00Z", "2026-12-19T10:12:00Z", "failed", 18, 0.05, 0.76),
    job(5, "m1", "Phone stand", "2026-12-18T15:00:00Z", "2026-12-18T17:40:00Z", "finished", 44, 0.32, 1.86),
]
for j in JOBS:
    j["duration_s"] = int((datetime.fromisoformat(j["end"]) - datetime.fromisoformat(j["start"])).total_seconds())
TIMELINE = [j for j in JOBS if j["end"].startswith("2026-12-19")] + [
    {
        "id": "o1",
        "machine": "m1",
        "name": "Sensor box",
        "start": "2026-12-19T11:18:00Z",
        "end": None,
        "result": "running",
    },
    {
        "id": "o2",
        "machine": "m2",
        "name": "Cable clips",
        "start": "2026-12-19T11:20:00Z",
        "end": None,
        "result": "running",
    },
    {
        "id": "o3",
        "machine": "m3",
        "name": "Headphone stand",
        "start": "2026-12-19T11:55:00Z",
        "end": None,
        "result": "running",
    },
    {
        "id": "o4",
        "machine": "m5",
        "name": "Signage plates",
        "start": "2026-12-19T12:05:00Z",
        "end": None,
        "result": "running",
    },
]


def stats(jobs, finished, failed, hours, grams, kwh, cost, resin=0):
    energy, wear = round(kwh * 0.25, 2), round(hours * 0.3, 2)
    return {
        "material_ml": resin,
        "cost_material": round(cost - energy - wear, 2),
        "cost_energy": energy,
        "cost_wear": wear,
        "cost_other": 0,
        "jobs": jobs,
        "finished": finished,
        "failed": failed,
        "success_rate": round(100 * finished / jobs) if jobs else None,
        "hours": hours,
        "material_g": grams,
        "energy_kwh": kwh,
        "cost": cost,
    }


def task(i, machine_id, key, name, ratio, unit, left, state, log):
    return {
        "id": f"t{i}",
        "machine": machine_id,
        "key": key,
        "name": name,
        "every_hours": 200,
        "every_jobs": None,
        "every_days": None,
        "done_at": "2026-12-12T09:00:00Z",
        "hours_at": 0,
        "jobs_at": 0,
        "log": log,
        "ratio": ratio,
        "unit": unit,
        "left": left,
        "state": state,
        "machine_name": next(m["name"] for m in MACHINES if m["id"] == machine_id),
    }


TASKS = [
    task(1, "m5", "clean_lens", None, 1.3, "hours", -6, "overdue", []),
    task(2, "m4", "replace_fep", None, 1.05, "jobs", -2, "overdue", []),
    task(3, "m1", "lubricate_rails", None, 0.92, "hours", 6, "soon", ["2026-11-02T09:00:00Z"]),
    task(4, "m8", "replace_filter", None, 0.86, "days", 9, "soon", []),
    task(5, "m2", "clean_plate", None, 0.7, "jobs", 3, "ok", ["2026-12-12T09:00:00Z"]),
    task(6, "m6", "check_brushes", None, 0.4, "hours", 180, "ok", []),
]

# The job of the first printer needs more than its spool in use holds
SHORTAGE = {"needed_g": 450, "available_g": 396, "slot": "PLA Basic"}
MACHINES[0]["filament_shortage"] = SHORTAGE

VIEW = {
    "version": "1.0.0",
    "now": NOW,
    "currency": "EUR",
    "options": {
        "electricity_price": 0.25,
        "filament_price": 20,
        "resin_price": 30,
        "wear_price": 0.3,
        "notify": "notify.mobile_app_phone",
        "notify_end": True,
        "notify_error": True,
        "notify_low_stock": True,
        "low_stock_grams": 100,
        "notify_upkeep": True,
        "quiet_start": "22:00",
        "quiet_end": "07:00",
        "quiet_allow_errors": True,
        "auto_off": True,
        "auto_off_temp": 50,
        "auto_off_delay": 10,
        "extractor_follow": True,
        "extractor_delay": 5,
        "hide_header": "off",
        "badge": True,
        "sources": ["ams", "spoolman", "filament_manager", "spooltracker"],
    },
    "machine_settings": {},
    "machines": MACHINES,
    "stock": STOCK,
    "low_stock": [r for r in STOCK if r["remaining_g"] < 100],
    "jobs": JOBS,
    "timeline": TIMELINE,
    "period_starts": {
        "today": "2026-12-19T00:00:00+00:00",
        "hours24": "2026-12-18T12:24:00+00:00",
        "week": "2026-12-13T00:00:00+00:00",
        "days30": "2026-11-20T00:00:00+00:00",
        "month": "2026-12-01T00:00:00+00:00",
    },
    "stats": {
        "today": {
            **stats(4, 3, 1, 5.7, 79, 1.22, 6.66, resin=18),
            "failed_cost": 0.76,
            "prev_cost": 5.9,
            "prev_hours": 6.3,
            "prev_success_rate": 75,
        },
        "week": stats(19, 17, 2, 41, 640, 8.4, 31.2),
        "days30": stats(64, 60, 4, 126, 2400, 19.1, 52.7),
        "month": stats(38, 36, 2, 88, 1520, 12.6, 41.9),
    },
    "tasks": TASKS,
    "alerts": [
        {"kind": "machine", "machine": "m4", "name": "Saturn 4", "state": "error", "text": "Resin too cold (17 °C)"},
        {
            "kind": "shortage",
            "machine": "m1",
            "name": "P1S workshop",
            **SHORTAGE,
        },
        {"kind": "task", "machine": "m5", "name": "xTool P2", "task": "t1", "key": "clean_lens", "text": None},
    ],
    "auto_status": [
        {"kind": "dryer", "machine": "m7", "name": "Dryer", "minutes": 130, "humidity": 15},
    ],
    "running": 6,
}

# 24 h curves for the History tab (recorder answer: minimal response, one point every 20 minutes).
CURVES = {}
SHAPES = {
    "nozzle": (24, 220, "°C"),
    "bed": (22, 55, "°C"),
    "temperature": (19, 55, "°C"),
    "humidity": (41, 9, "%"),
    "power": (3, 1380, "W"),
}
UNITS = {}
for m in MACHINES:
    for role, entity in m["entities"].items():
        if role not in SHAPES:
            continue
        base, peak, unit = SHAPES[role]
        if m["kind"] == "resin":
            base, peak = 16, 21
        phase = int(m["id"][1:]) * 3
        CURVES[entity] = [
            {
                "s": str(peak if (i > 54 - phase or 6 + phase < i < 15 + phase) else base),
                "lu": int(datetime.fromisoformat(NOW).timestamp()) - 86400 + i * 1200,
            }
            for i in range(73)
        ]
        UNITS[entity] = unit

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0; font-family: Roboto, Arial, sans-serif; background: var(--primary-background-color); }
workshop-panel { display: block; height: auto !important; overflow: visible !important; width: %(width)spx; }
ha-menu-button { display: none; }
</style></head><body><workshop-panel></workshop-panel></body></html>"""

FREEZE = """
(() => {
  const fixed = new Date('%(now)s').getTime();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [fixed])); }
    static now() { return fixed; }
  }
  window.Date = FakeDate;
})();
"""


def pause_animations(page, t_ms=0):
    page.evaluate(
        """(t) => {
        const roots = [document];
        const walk = (n) => { for (const el of n.querySelectorAll('*')) if (el.shadowRoot) { roots.push(el.shadowRoot); walk(el.shadowRoot); } };
        walk(document);
        for (const r of roots) for (const a of r.getAnimations ? r.getAnimations() : []) { a.pause(); a.currentTime = t; }
      }""",
        t_ms,
    )


def same(path: Path, png: bytes) -> bool:
    if not path.exists():
        return False
    a = Image.open(path).convert("RGB")
    b = Image.open(io.BytesIO(png)).convert("RGB")
    return a.size == b.size and ImageChops.difference(a, b).getbbox() is None


def save(path: Path, png: bytes) -> None:
    if same(path, png):
        return
    path.write_bytes(png)
    print("wrote", path.relative_to(ROOT))


def open_panel(browser, theme: str, tab: str, width: int = WIDTH, view: dict | None = None):
    page = browser.new_page(
        viewport={"width": width, "height": 900}, device_scale_factor=1, timezone_id="UTC", locale="en-GB"
    )
    page.set_content(PAGE % {"width": width})
    page.evaluate(FREEZE % {"now": NOW})  # not an init script: set_content() does not navigate, so it would never run
    vars_ = ";".join(f"{k}:{v}" for k, v in THEMES[theme].items())
    page.evaluate(f"document.body.setAttribute('style', '{vars_}')")
    page.add_script_tag(content=PANEL_JS)
    hass = {
        "language": "en",
        "locale": {"language": "en-GB"},
        "themes": {"darkMode": theme == "dark"},
        "user": {"is_admin": True},
        "states": {e: {"entity_id": e, "state": "0", "attributes": {"unit_of_measurement": UNITS[e]}} for e in CURVES},
    }
    page.evaluate(
        """([hass, view, curves, tab]) => {
        hass.connection = { subscribeMessage: (cb) => { setTimeout(() => cb(view), 0); return Promise.resolve(() => {}); } };
        hass.callWS = (msg) => Promise.resolve(msg.type === 'history/history_during_period' ? curves : {});
        const el = document.querySelector('workshop-panel');
        el._tab = tab;
        el.narrow = window.innerWidth < 600;
        el.hass = hass;
      }""",
        [hass, view or VIEW, CURVES, tab],
    )
    page.wait_for_timeout(400)
    page.evaluate("document.fonts.ready")
    pause_animations(page, 600)
    return page


def shot(page) -> bytes:
    return page.locator("workshop-panel").screenshot(animations="disabled")


# The animated header of each tab: its file name
HEADER_GIFS = {
    "workshop": "header-animated",
    "machines": "header-machines",
    "materials": "header-materials",
    "history": "header-history",
    "upkeep": "header-upkeep",
    "settings": "header-settings",
}


def header_gif(browser, theme: str, tab: str) -> None:
    page = open_panel(browser, theme, tab)
    frames = []
    for i in range(24):
        pause_animations(page, i * 125)
        frames.append(page.locator("workshop-panel").screenshot())
    tmp = Path(tempfile.mkdtemp())
    try:
        for i, png in enumerate(frames):
            im = Image.open(io.BytesIO(png)).crop((0, 0, WIDTH, 90))
            im.save(tmp / f"f{i:02d}.png")
        suffix = "-dark" if theme == "dark" else ""
        out = OUT / f"{HEADER_GIFS[tab]}{suffix}.gif"
        gif = tmp / "out.gif"
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-framerate",
                "8",
                "-i",
                str(tmp / "f%02d.png"),
                "-vf",
                "split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=none",
                str(gif),
            ],
            check=True,
        )
        data = gif.read_bytes()
        if not out.exists() or out.read_bytes() != data:
            out.write_bytes(data)
            print("wrote", out.relative_to(ROOT))
    finally:
        shutil.rmtree(tmp)
    page.close()


def main() -> None:
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH") or None,
            args=["--disable-partial-raster", "--font-render-hinting=none"],
        )
        for theme in ("light", "dark"):
            suffix = "-dark" if theme == "dark" else ""
            for tab in ("workshop", "machines", "materials", "history", "upkeep", "settings"):
                page = open_panel(browser, theme, tab)
                save(OUT / f"{tab}{suffix}.png", shot(page))
                page.close()
            page = open_panel(browser, theme, "workshop", 390)
            save(OUT / f"phone{suffix}.png", shot(page))
            page.close()
            # With the tall header (Settings > Header on phones): the top of the page
            page = open_panel(
                browser, theme, "workshop", 390, {**VIEW, "options": {**VIEW["options"], "phone_header": "tall"}}
            )
            clip = {"x": 0, "y": 0, "width": 390, "height": 520}
            save(OUT / f"phone-tall{suffix}.png", page.screenshot(clip=clip, animations="disabled"))
            page.close()
            for tab in HEADER_GIFS:
                header_gif(browser, theme, tab)
        browser.close()
    json.dumps(VIEW)  # the mock must stay serialisable (it is sent to the page as JSON)


if __name__ == "__main__":
    main()
