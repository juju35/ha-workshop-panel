"""Every language has every key of English, in the integration and in the notifications."""

from __future__ import annotations

import json
from pathlib import Path

from custom_components.workshop.const import TITLES
from custom_components.workshop.panel import sidebar_title
from custom_components.workshop.texts import TEXTS, notify_text

ROOT = Path(__file__).resolve().parent.parent / "custom_components/workshop/translations"
LANGS = {
    "en",
    "fr",
    "de",
    "es",
    "it",
    "nl",
    "pt",
    "pl",
    "sr",
    "sr-Latn",
    "ro",
    "da",
    "sv",
    "bg",
    "ru",
    "uk",
    "hu",
    "sk",
    "cs",
    "sl",
    "lv",
    "el",
}


def _keys(data: dict, prefix: str = "") -> set[str]:
    out: set[str] = set()
    for key, value in data.items():
        out |= _keys(value, f"{prefix}{key}.") if isinstance(value, dict) else {f"{prefix}{key}"}
    return out


def test_integration_translations() -> None:
    files = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in ROOT.glob("*.json")}
    assert set(files) == LANGS
    english = _keys(files["en"])
    for lang, data in files.items():
        assert _keys(data) == english, lang


def test_notifications_and_titles() -> None:
    assert set(TEXTS) == LANGS
    assert set(TITLES) == LANGS
    for lang, table in TEXTS.items():
        assert set(table) == set(TEXTS["en"]), lang
    assert notify_text("fr-FR", "finished", machine="P1S", job="Boîte") == (
        "P1S : travail terminé",
        "Boîte est terminé.",
    )
    assert notify_text("xx", "low_stock", name="PLA", grams=40)[1] == "PLA: 40 g left."
    assert notify_text("en", "finished", machine="P1S")[1] == "P1S is done."
    assert sidebar_title("fr") == "Atelier"
    assert sidebar_title("sr-Latn") == "Radionica"
    assert sidebar_title(None) == "Workshop"
