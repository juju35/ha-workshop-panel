"""Jobs, costs, machine hours and upkeep tasks."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.util import dt as dt_util

from custom_components.workshop import const as k
from custom_components.workshop.history import (
    Tracker,
    correct_cost,
    job_cost,
    job_cost_parts,
    mark_done,
    period_stats,
    suggest_tasks,
    task_status,
)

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


def _every_30s(tracker: Tracker, view: dict, start, minutes: float, energy=None, weight=None) -> None:
    """Evaluate a machine every 30 s, as the manager does."""
    for step in range(int(minutes * 2) + 1):
        tracker.update(view, energy, weight, start + timedelta(seconds=30 * step))


def test_job_opened_and_closed_with_energy_and_weight() -> None:
    data: dict = {}
    tracker = Tracker(data)
    assert tracker.update(_view("running"), 10.0, None, NOW) is None
    assert "p1s" in data["open"]
    _every_30s(tracker, _view("running"), NOW, 60, 10.2, 30.0)
    job = tracker.update(_view("finished", progress=100), 10.36, 62.0, NOW + timedelta(hours=3))
    assert job is not None and job["result"] == "finished"
    assert job["duration_s"] == 3 * 3600
    assert round(job["energy_kwh"], 2) == 0.36
    assert job["material_g"] == 30.0  # the weight seen while running (the sensor resets at the end on some printers)
    assert data["job_counts"]["p1s"] == 1
    assert round(data["hours"]["p1s"] / 3600) == 1  # the hour evaluated; the 2 h gap that follows is not counted


def test_power_is_integrated_without_energy_sensor() -> None:
    data: dict = {}
    tracker = Tracker(data)
    _every_30s(tracker, _view("running", power_w=120.0), NOW, 60)
    job = tracker.update(_view("idle"), None, None, NOW + timedelta(hours=1, minutes=1))
    assert job["result"] == "cancelled"
    assert round(job["energy_kwh"], 2) == 0.12


def test_restart_gap_is_not_counted() -> None:
    """Home Assistant stopped for 2 h in the middle of a job: neither hours nor energy grow by those 2 h."""
    data: dict = {}
    tracker = Tracker(data)
    tracker.update(_view("running", power_w=1000.0), None, None, NOW)
    tracker.update(_view("running", power_w=1000.0), None, None, NOW + timedelta(hours=2))
    assert data["hours"]["p1s"] == k.MAX_GAP_S
    assert data["open"]["p1s"]["energy_kwh"] == 1000.0 * k.MAX_GAP_S / 3_600_000


def test_offline_for_a_while_keeps_the_job() -> None:
    """A Wi-Fi drop in the middle of a print: one job, not a cancelled one and a new one."""
    data: dict = {}
    tracker = Tracker(data)
    _every_30s(tracker, _view("running"), NOW, 10)
    assert tracker.update(_view("offline"), None, None, NOW + timedelta(minutes=11)) is None
    assert tracker.update(_view("offline"), None, None, NOW + timedelta(minutes=20)) is None
    _every_30s(tracker, _view("running"), NOW + timedelta(minutes=21), 10)
    job = tracker.update(_view("finished"), None, None, NOW + timedelta(minutes=40))
    assert job is not None and job["result"] == "finished" and job["duration_s"] == 40 * 60
    assert "offline_since" not in job and len(data["jobs"]) == 1


def test_offline_too_long_ends_the_job_when_it_went_away() -> None:
    data: dict = {}
    tracker = Tracker(data)
    _every_30s(tracker, _view("running"), NOW, 10)
    tracker.update(_view("offline"), None, None, NOW + timedelta(minutes=11))
    assert tracker.update(_view("offline"), None, None, NOW + timedelta(minutes=30)) is None
    job = tracker.update(_view("offline"), None, None, NOW + timedelta(minutes=41))
    assert job is not None and job["result"] == "cancelled" and job["duration_s"] == 11 * 60
    assert data["open"] == {}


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


def test_head_interval_uses_its_own_meter_and_rejects_missing_or_reset_readings() -> None:
    data = {"hours": {"h2c": 900 * 3600}, "job_counts": {}}
    task = {
        "machine": "h2c",
        "head": "head-a",
        "hours_at": 33.5,
        "every_hours": 10,
        "done_at": NOW.isoformat(),
    }
    for head in (None, {"ref": "head-b", "hours": 55}, {"ref": "head-a", "hours": 0}):
        assert task_status(task, data, NOW, head)["state"] == "offline"
    head = {"ref": "head-a", "hours": 42}
    assert task_status(task, data, NOW, head)["left"] == 1.5
    head["hours"] = 43.5
    assert task_status(task, data, NOW, head)["state"] == "overdue"
    mark_done(task, data, NOW, head["hours"])
    assert task_status(task, data, NOW, head)["left"] == 10
    assert task["hours_at"] == 43.5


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


def test_a_cancelled_job_is_neither_a_success_nor_a_failure() -> None:
    jobs = [{"end": NOW.isoformat(), "result": result} for result in ("finished", "finished", "failed", "cancelled")]
    stats = period_stats(jobs, NOW - timedelta(days=1))
    assert (stats["jobs"], stats["finished"], stats["failed"], stats["success_rate"]) == (4, 2, 1, 67)
    assert period_stats(jobs[-1:], NOW - timedelta(days=1))["success_rate"] is None


def test_a_job_stopped_by_the_user_is_cancelled_even_with_a_failed_status() -> None:
    """Bambu Lab tells the cancellation for a few seconds, before or with a status that says failed."""
    for told_while_running in (True, False):
        data: dict = {}
        tracker = Tracker(data)
        _every_30s(tracker, _view("running", cancelled=False), NOW, 10)
        if told_while_running:
            tracker.update(_view("running", cancelled=True), None, None, NOW + timedelta(minutes=11))
        view = _view("failed", cancelled=not told_while_running)
        job = tracker.update(view, None, None, NOW + timedelta(minutes=12))
        assert job is not None and job["result"] == "cancelled" and "cancelled" not in job
        _every_30s(tracker, _view("running", cancelled=False), NOW + timedelta(hours=1), 10)
        job = tracker.update(_view("failed", cancelled=False), None, None, NOW + timedelta(hours=2))
        assert job is not None and job["result"] == "failed"


def test_a_code_left_by_the_job_before_does_not_cancel_the_next_one() -> None:
    """The printer can still tell the last cancellation when the next job starts."""
    data: dict = {}
    tracker = Tracker(data)
    _every_30s(tracker, _view("running", cancelled=True), NOW, 3)
    _every_30s(tracker, _view("running", cancelled=False), NOW + timedelta(minutes=2), 10)
    job = tracker.update(_view("finished", cancelled=False), None, None, NOW + timedelta(minutes=12))
    assert job is not None and job["result"] == "finished"
    _every_30s(tracker, _view("running", cancelled=True), NOW + timedelta(hours=1), 3)
    _every_30s(tracker, _view("running", cancelled=False), NOW + timedelta(hours=1, minutes=2), 10)
    job = tracker.update(_view("failed", cancelled=False), None, None, NOW + timedelta(hours=1, minutes=12))
    assert job is not None and job["result"] == "failed"


def test_paused_time_is_excluded_from_wear_cost() -> None:
    data: dict = {}
    tracker = Tracker(data)
    _every_30s(tracker, _view("running"), NOW, 30)
    _every_30s(tracker, _view("paused"), NOW + timedelta(minutes=30), 60)
    job = tracker.update(_view("finished"), None, None, NOW + timedelta(minutes=90))
    assert job is not None and job["duration_s"] == 90 * 60 and job["paused_s"] == 60 * 60
    assert round(job_cost(job, OPTIONS, k.KIND_PRINTER), 2) == round(0.5 * OPTIONS[k.CONF_WEAR_PRICE], 2)


def test_resin_and_filament_materials_are_kept_apart() -> None:
    data: dict = {}
    tracker = Tracker(data)
    resin = _view("running", id="s4", kind=k.KIND_RESIN)
    tracker.update(resin, None, 120.0, NOW)
    job = tracker.update({**resin, "state": "finished"}, None, 120.0, NOW + timedelta(minutes=10))
    assert job is not None and job["material_unit"] == "ml"
    jobs = [
        job,
        {"machine": "p1s", "end": NOW.isoformat(), "result": "finished", "material_g": 45.5},
        {"machine": "legacy_resin", "end": NOW.isoformat(), "result": "finished", "material_g": 80.0},
    ]
    stats = period_stats(jobs, NOW - timedelta(minutes=1), resin_machines={"legacy_resin"})
    assert stats["material_g"] == 45.5 and stats["material_ml"] == 200.0


def test_job_cost_parts_and_overrides() -> None:
    job = {"duration_s": 7200, "material_g": 100, "energy_kwh": 0.5}
    parts = job_cost_parts(job, OPTIONS, k.KIND_PRINTER, kg_price=25, wear_price=0.5, electricity_price=0.4)
    assert parts == {"material": 2.5, "energy": 0.2, "wear": 1.0, "total": 3.7}
    assert job_cost(job, OPTIONS, k.KIND_PRINTER, kg_price=25, wear_price=0.5, electricity_price=0.4) == 3.7
    jobs = [
        {
            "end": NOW.isoformat(),
            "result": "finished",
            "cost": 3.7,
            "cost_material": 2.5,
            "cost_energy": 0.2,
            "cost_wear": 1.0,
        },
        {
            "end": NOW.isoformat(),
            "result": "finished",
            "cost": 1.0,
            "cost_material": 0.6,
            "cost_energy": 0.1,
            "cost_wear": 0.3,
        },
    ]
    stats = period_stats(jobs, NOW - timedelta(minutes=1))
    assert (stats["cost_material"], stats["cost_energy"], stats["cost_wear"]) == (3.1, 0.3, 1.3)


def test_the_cost_of_jobs_without_a_breakdown_is_told_apart() -> None:
    now = dt_util.utcnow()
    end = now.isoformat()
    old = {"end": end, "result": "finished", "cost": 3.0}
    new = {"end": end, "result": "finished", "cost": 2.0, "cost_material": 1.2, "cost_energy": 0.3, "cost_wear": 0.5}
    stats = period_stats([old, new], now - timedelta(days=1))
    assert (stats["cost"], stats["cost_material"], stats["cost_other"]) == (5.0, 1.2, 3.0)
    correct_cost(old, 4)
    assert old["cost"] == 4 and "cost_material" not in old
