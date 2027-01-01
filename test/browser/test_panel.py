"""The assembled panel in Chromium and WebKit (Safari), on a phone and on a computer, with the screenshots' mock data.

Usage: node scripts/build-frontend.mjs && pytest test/browser
(needs `pip install pytest playwright pillow` and `playwright install chromium webkit`).
"""

from __future__ import annotations

import copy
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from playwright.sync_api import Browser, Page, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import screenshots

TABS = ("workshop", "machines", "materials", "history", "upkeep", "settings")
WIDTHS = {"phone": 390, "computer": 1280}
OPEN = """([view, narrow]) => {
  window.sent = [];
  const hass = {
    language: 'en', locale: { language: 'en-GB' }, themes: { darkMode: false }, user: { is_admin: true }, states: {},
    connection: { subscribeMessage: (show) => { window.push = show; show(view); return Promise.resolve(() => {}); } },
    callWS: (msg) => { window.sent.push(msg); return Promise.resolve({}); },
  };
  window.view = view;
  window.panel = document.querySelector('workshop-panel');
  panel.narrow = narrow;
  panel.hass = hass;
}"""

# Home Assistant loads the scoped custom element registry polyfill, whose `form.elements` cannot be iterated.
POLYFILL = """HTMLFormControlsCollection.prototype[Symbol.iterator] = () => {
  throw new Error('Method not implemented.');
};"""


@pytest.fixture(scope="module", params=("chromium", "webkit"))
def browser(request: pytest.FixtureRequest) -> Iterator[Browser]:
    with sync_playwright() as playwright:
        opened = getattr(playwright, request.param).launch()
        yield opened
        opened.close()


@pytest.fixture(params=WIDTHS)
def page(browser: Browser, request: pytest.FixtureRequest) -> Iterator[Page]:
    width = WIDTHS[request.param]
    opened = browser.new_page(viewport={"width": width, "height": 812}, timezone_id="UTC", locale="en-GB")
    errors: list[str] = []
    opened.on("pageerror", lambda error: errors.append(str(error)))
    opened.add_init_script(screenshots.FREEZE % {"now": screenshots.NOW})
    opened.set_content(screenshots.PAGE % {"width": width})
    opened.add_script_tag(content=POLYFILL)
    opened.add_script_tag(content=screenshots.PANEL_JS)
    view: dict[str, Any] = copy.deepcopy(screenshots.VIEW)
    opened.evaluate(OPEN, [view, width < 600])
    yield opened
    opened.close()
    assert errors == []


def _open(page: Page, tab: str) -> None:
    page.evaluate("(tab) => panel._setTab(tab)", tab)


def _sent(page: Page, kind: str) -> list[dict[str, Any]]:
    return page.evaluate("(kind) => sent.filter((msg) => msg.type === kind)", f"workshop/{kind}")


def test_every_tab_fits_the_screen(page: Page) -> None:
    for tab in TABS:
        _open(page, tab)
        assert page.locator(f"main.tab-{tab}").inner_text().strip(), tab
        assert page.evaluate("panel.scrollWidth - panel.clientWidth") <= 0, tab


def test_the_figures_take_one_line_on_a_tablet(page: Page) -> None:
    lines = "new Set([...panel.shadowRoot.querySelectorAll('.kpi')].map((kpi) => kpi.offsetTop)).size"
    for width, expected in ((390, 2), (768, 1), (834, 1), (1280, 1)):
        page.set_viewport_size({"width": width, "height": 812})
        page.evaluate("(width) => { panel.style.width = `${width}px`; }", width)
        assert page.evaluate(lines) == expected, width


def test_history_keeps_its_jobs_and_redraws_only_what_changed(page: Page) -> None:
    _open(page, "history")
    page.evaluate("panel._do_period({ dataset: { period: 'days30' } })")
    rows = page.locator("tbody tr")
    count = rows.count()
    assert count > 1
    page.evaluate("panel.shadowRoot.querySelector('tbody tr').marked = true")
    page.evaluate("(() => { const { jobs, ...rest } = view; push({ ...rest, running: 0 }); })()")
    assert rows.count() == count
    page.evaluate("push({ ...view, jobs: [{ ...view.jobs[0], id: 'new', name: 'Just done' }, ...view.jobs] })")
    assert rows.count() == count + 1
    assert "Just done" in rows.first.inner_text()
    assert page.evaluate("panel.shadowRoot.querySelector('tbody tr').marked")


def test_stop_asks_first(page: Page) -> None:
    page.evaluate("panel._do_select({ dataset: { machine: view.machines[0].id } })")
    page.locator("[data-op=stop]").first.click()
    assert _sent(page, "action") == []
    page.locator("[data-action=cancel]").click()
    assert page.locator("[data-action=confirm]").count() == 0
    page.locator("[data-op=stop]").first.click()
    page.locator("[data-action=confirm]").click()
    assert [msg["action"] for msg in _sent(page, "action")] == ["stop"]


def test_renaming_a_machine_saves_its_name_only(page: Page) -> None:
    _open(page, "settings")
    page.locator("[data-action=edit_machine]:not([data-machine=__new__])").first.click()
    page.locator("form[data-form=machine] [name=name]").fill("Left printer")
    page.locator("[data-action=save_machine]").click()
    assert [msg["settings"] for msg in _sent(page, "machine")] == [{"name": "Left printer"}]


def test_changing_the_kind_of_a_machine_keeps_what_was_typed(page: Page) -> None:
    _open(page, "settings")
    page.locator("[data-action=edit_machine]:not([data-machine=__new__])").first.click()
    page.locator("form[data-form=machine] [name=name]").fill("Left printer")
    page.locator("form[data-form=machine] [name=kind]").select_option("cnc")
    assert page.locator("form[data-form=machine] [name=name]").input_value() == "Left printer"
    page.locator("[data-action=save_machine]").click()
    settings = [msg["settings"] for msg in _sent(page, "machine")]
    assert [(sent["name"], sent["kind"]) for sent in settings] == [("Left printer", "cnc")]


def test_an_emptied_price_is_not_saved(page: Page) -> None:
    _open(page, "settings")
    price = page.locator("[name=electricity_price]")
    save = page.locator("[data-action=save_settings][data-form=costs]")
    price.fill("")
    save.click()
    assert _sent(page, "settings") == []
    price.fill("0.31")
    save.click()
    assert [msg["settings"]["electricity_price"] for msg in _sent(page, "settings")] == [0.31]


def test_a_task_needs_an_interval(page: Page) -> None:
    _open(page, "upkeep")
    form = page.locator("form[data-form=task]")
    form.locator("[name=name]").fill("Oil the rods")
    form.locator("[data-action=task_add]").click()
    assert _sent(page, "task") == []
    form.locator("[name=every_days]").fill("30")
    form.locator("[data-action=task_add]").click()
    assert [(msg["op"], msg["every_days"]) for msg in _sent(page, "task")] == [("add", 30)]


def test_the_job_editor_shows_its_save_button(page: Page) -> None:
    _open(page, "history")
    page.locator("[data-action=job_edit]").first.click()
    inside = """() => {
      const save = panel.shadowRoot.querySelector('[data-action=job_save]').getBoundingClientRect();
      const box = panel.shadowRoot.querySelector('table.jobs').parentElement.getBoundingClientRect();
      return save.top >= box.top && save.bottom <= box.bottom;
    }"""
    assert page.evaluate(inside)


def test_the_upkeep_bars_line_up_in_every_language(page: Page) -> None:
    for language in ("en", "de", "el", "ru", "hu", "lv"):
        page.evaluate("(language) => { panel.hass = { ...panel.hass, language, locale: { language } }; }", language)
        _open(page, "upkeep")
        bars = "[...panel.shadowRoot.querySelectorAll('.task-prog')].map((bar) => Math.round(bar.offsetLeft))"
        assert len(set(page.evaluate(bars))) == 1, language
        pills = "[...panel.shadowRoot.querySelectorAll('.task > .pill')]"
        assert not page.evaluate(f"{pills}.some((pill) => pill.scrollWidth > pill.clientWidth)"), language


def test_importing_a_backup_leaves_the_settings_as_they_are(page: Page) -> None:
    """The question comes over the page: what is typed in another box, and the scroll, stay."""
    # As in Home Assistant: the panel scrolls, not the page.
    page.evaluate("panel.style.cssText += '; height: 812px !important; overflow-y: auto !important'")
    _open(page, "settings")
    page.locator('[name="wear_price"]').fill("0.75")
    page.locator('[data-action="backup_import"]').scroll_into_view_if_needed()
    scroll = page.evaluate("panel.scrollTop")
    assert scroll > 0
    page.evaluate("panel.kept = panel.shadowRoot.querySelector('main')")
    backup = {"name": "b.json", "mimeType": "application/json", "buffer": b'{"schema": 1, "jobs": [], "tasks": []}'}
    for answer in ("cancel", "confirm"):
        page.locator('[data-change="backup_file"]').set_input_files(backup)
        page.locator(f'dialog [data-action="{answer}"]').click()
        assert page.locator("dialog").count() == 0
        assert page.locator('[name="wear_price"]').input_value() == "0.75"
        assert page.evaluate("panel.kept === panel.shadowRoot.querySelector('main')")
        assert abs(page.evaluate("panel.scrollTop") - scroll) <= 1
    assert [msg["op"] for msg in _sent(page, "backup")] == ["import"]
