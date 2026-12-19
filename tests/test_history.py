"""Jobs, costs, machine hours and upkeep tasks."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.util import dt as dt_util

from custom_components.workshop import const as k
from custom_components.workshop.history import Tracker, job_cost, mark_done, period_stats, suggest_tasks, task_status

NOW = dt_util.parse_datetime("2026-12-19T10:00:00+00:00")
OPTIONS = dict(k.DEFAULTS)


def _view(state: str, **extra) -> dict:
    return {
        "id": "p1s",
        "kind": k.KIND_PRINTER,
        "state": state,
        "job": "Box",
        "progress": None,
        "power_w": None,
        **extra,
    }


def test_job_opened_and_closed_with_energy_and_weight() -> None:
    data: dict = {}
    tracker = Tracker(data)
    assert tracker.update(_view("running"), 10.0, None, NOW) is None
    assert "p1s" in data["open"]
    tracker.update(_view("running"), 10.2, 30.0, NOW + timedelta(hours=1))
    job = tracker.update(_view("finished", progress=100), 10.36, 62.0, NOW + timedelta(hours=3))
    assert job is not None and job["result"] == "finished"
    assert job["duration_s"] == 3 * 3600
    assert round(job["energy_kwh"], 2) == 0.36
    assert job["material_g"] == 30.0  # the weight seen while running (the sensor resets at the end on some printers)
    assert data["job_counts"]["p1s"] == 1
    assert round(data["hours"]["p1s"] / 3600) == 1  # only the running time between two evaluations is counted


def test_power_is_integrated_without_energy_sensor() -> None:
    data: dict = {}
    tracker = Tracker(data)
    tracker.update(_view("running", power_w=120.0), None, None, NOW)
    tracker.update(_view("running", power_w=120.0), None, None, NOW + timedelta(hours=1))
    job = tracker.update(_view("idle"), None, None, NOW + timedelta(hours=1, minutes=1))
    assert job["result"] == "cancelled"
    assert round(job["energy_kwh"], 2) == 0.12


def test_short_blip_is_not_a_job() -> None:
    data: dict = {}
    tracker = Tracker(data)
    tracker.update(_view("running"), None, None, NOW)
    assert tracker.update(_view("idle"), None, None, NOW + timedelta(seconds=20)) is None
    assert data["jobs"] == []


def test_cost() -> None:
    job = {"duration_s": 3 * 3600, "material_g": 62, "energy_kwh": 0.36}
    assert round(job_cost(job, OPTIONS, k.KIND_PRINTER), 2) == 2.23
    resin = {"duration_s": 42 * 60, "material_g": 18, "energy_kwh": 0.05}
    assert round(job_cost(resin, OPTIONS, k.KIND_RESIN), 2) == 0.76
    assert job_cost({"duration_s": 3600, "energy_kwh": 1}, OPTIONS, k.KIND_DRYER) == 0.25


def test_tasks() -> None:
    data: dict = {}
    Tracker(data)
    assert suggest_tasks(data, {"id": "p1s", "kind": k.KIND_PRINTER}, NOW)
    assert not suggest_tasks(data, {"id": "p1s", "kind": k.KIND_PRINTER}, NOW)
    plate = next(t for t in data["tasks"] if t["key"] == "clean_plate")
    data["job_counts"]["p1s"] = 9
    assert task_status(plate, data, NOW)["state"] == "soon"
    data["job_counts"]["p1s"] = 11
    status = task_status(plate, data, NOW)
    assert status["state"] == "overdue" and status["unit"] == "jobs"
    mark_done(plate, data, NOW)
    assert task_status(plate, data, NOW)["state"] == "ok"


def test_period_stats() -> None:
    jobs = [
        {
            "end": NOW.isoformat(),
            "result": "finished",
            "duration_s": 3600,
            "material_g": 10,
            "energy_kwh": 0.1,
            "cost": 1,
        },
        {"end": NOW.isoformat(), "result": "failed", "duration_s": 600, "cost": 0.5},
        {"end": (NOW - timedelta(days=40)).isoformat(), "result": "finished", "duration_s": 3600},
    ]
    stats = period_stats(jobs, NOW - timedelta(days=1))
    assert stats["jobs"] == 2 and stats["success_rate"] == 50 and stats["cost"] == 1.5
