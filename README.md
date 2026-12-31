# ha-workshop-panel

<!-- ha-marketplace:exclude-start -->
[![Marketplace](https://img.shields.io/badge/Marketplace-Custom-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![HACS Validation](https://github.com/juju35/ha-workshop-panel/actions/workflows/hacs.yml/badge.svg)](https://github.com/juju35/ha-workshop-panel/actions/workflows/hacs.yml)
[![Validate](https://github.com/juju35/ha-workshop-panel/actions/workflows/validate.yml/badge.svg)](https://github.com/juju35/ha-workshop-panel/actions/workflows/validate.yml)
[![Lint](https://github.com/juju35/ha-workshop-panel/actions/workflows/lint.yml/badge.svg)](https://github.com/juju35/ha-workshop-panel/actions/workflows/lint.yml)
[![Release](https://img.shields.io/github/v/release/juju35/ha-workshop-panel)](https://github.com/juju35/ha-workshop-panel/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/juju35/ha-workshop-panel/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/julienstep9)
<!-- ha-marketplace:exclude-end -->

<p align="center"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/custom_components/workshop/brand/icon.png" alt="Workshop" width="120"></p>

<p align="center">💛 <b>Free and open source.</b> Support my work with a coffee or a <a href="https://github.com/juju35/ha-workshop-panel">star on GitHub ⭐</a><br>
<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="36"></a></p>

<p align="center">
  <a href="https://bambulab.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/bambu_lab.png" alt="Bambu Lab" height="48"></a>&nbsp;&nbsp;
  <a href="https://octoprint.org"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/octoprint.png" alt="OctoPrint" height="48"></a>&nbsp;&nbsp;
  <a href="https://github.com/Arksine/moonraker"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/moonraker.png" alt="Moonraker" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.prusa3d.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/prusalink.png" alt="PrusaLink" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.creality.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/creality.png" alt="Creality" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.snapmaker.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/snapmaker.png" alt="Snapmaker" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.elegoo.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/elegoo.png" alt="Elegoo" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.anycubic.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/anycubic.png" alt="Anycubic" height="48"></a>&nbsp;&nbsp;
  <a href="https://www.dremel.com"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/dremel.png" alt="Dremel" height="48"></a>&nbsp;&nbsp;
  <a href="https://github.com/Donkie/Spoolman"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/spoolman.png" alt="Spoolman" height="48"></a>&nbsp;&nbsp;
  <a href="https://github.com/cgradl/filament-manager"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/filament_manager.png" alt="Filament Manager" height="48"></a>&nbsp;&nbsp;
  <a href="https://github.com/Alex-HA-Add-ons/HA-Filament-SpoolTracker"><img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/spooltracker.png" alt="SpoolTracker" height="48"></a>
</p>

A Home Assistant integration with a **sidebar panel for the maker's workshop**: 3D printers, resin printers, lasers, CNC routers, filament dryers and extractors on one page — what runs and when it ends, the spools loaded in each machine and the stock, today's jobs, what each job cost, the upkeep each machine needs, and notifications and automations around them (plug off once cooled down, extraction with the laser).

Machines of the integrations you already use are **found by themselves** (Bambu Lab, OctoPrint, Klipper through Moonraker, PrusaLink, Creality, Snapmaker, Elegoo, Anycubic, FlashForge, UltiMaker, Prusa Connect, Dremel, xTool, AC Infinity); any other machine — a diode laser on a smart plug, a CNC, a dryer — is **built from its entities** in the Settings tab. Each machine is drawn as itself: the 3D printers with the drawings of [ha-3d-printer-card](https://github.com/juju35/ha-3d-printer-card), the resin printers, lasers, CNC, dryers and extractors by brand and model, animated while they work.

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-workshop-panel&category=integration)

| Workshop | Machines |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/workshop.png" alt="Workshop tab" width="420"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/machines.png" alt="Machines tab" width="420"> |

## Features

### Illustrated top bar
One scene per tab, light or dark with the theme, drawn from the workshop's own data:

- **Workshop**: the machines on the bench, animated while they work (the toolhead travels, the laser beam pulses, the spindle turns), a status light each, the loaded spools on the shelf.
- **Machines**: the machine hall, one plinth per machine with its progress, temperature or error, and a green, amber or red stack light.
- **Materials**: the filament store, each spool with its colour and what is left, a red tag on a low one; the AMS and the dryer, with heat while they dry.
- **History & costs**: the finished and failed jobs of the last 7 days and their cost on the board, the latest jobs with their price (the parts are decorative; a failed job is a tangle), the cost of the week on the till.
- **Upkeep**: the three most urgent tasks, the hours counted since the last upkeep, the machine to look after on the table (empty when nothing is due).
- **Settings**: a breaker per machine (up when it is shown), the prices, the notifications, the plug and its temperature, the fan of the extraction.

The title is the tab's name, with a status pill (machines running, or alerts) and up to three chips of the machines at work, errors first. What does not fit the width is left out. Scrolling folds the bar into a compact sticky bar whose tabs become round icon pills.

### Workshop tab
- Key numbers: machines, running, spools, low stock — each opens its list.
- Alerts: a machine in error or failed, a spool without enough filament for what is left to print, an upkeep task overdue — one click opens it.
- **The bench**: every machine as a tile grouped by kind (3D printing, resin, laser, CNC, dryer, extraction), filtered by kind; pick one to show it in full.
- **Running**: the machines at work sorted by the nearest end — the first in full (camera or drawing, job, progress, end and time left, layers, temperatures, power, cost so far and expected cost, pause / resume / stop, light, plug), the others as compact rows. The camera takes about 60 % of the card on a computer, its whole width on a phone, and shows a snapshot refreshed every 10 seconds; **Live** starts the stream on demand. A Bambu Lab H2C/H2D shows both nozzles (temperature, diameter, filament) and its Hotend Rack heads.
- **Today**: a timeline per machine of the jobs done, failed and running, with the « now » line; a phone opens it at the current time.
- **Loaded materials**: the units of a machine (AMS, AMS lite, CFS, ACE…) with their temperature, humidity, drying status and spools (colour, material, what is left, the one in use), and the spools running low.

### Machines tab
The machines by kind on the left; on the right the chosen one in full, its commands, its integration, model, machine hours and jobs. With a single machine, already in full in the Workshop tab: its curves of the last 24 hours, its latest jobs and its upkeep.

### Materials tab
Every spool, loaded in a machine or in stock (Spoolman, Filament Manager, SpoolTracker), filtered by place (in the AMS or outside), source, low or empty spools, material, colour or a search, with what is left and where it is. A loaded Bambu spool is matched to its inventory row by its RFID tag (only when the match is unique), so it is counted once. A spool that SpoolTracker says is loaded is matched to a slot of that printer by its material and the nearest colour (between identical spools, the one in use); in doubt it keeps its own card, with the printer's name.

### History & costs tab
Totals of today, the last 24 hours, 7 days, 30 days or this month (jobs, success rate without the cancelled ones, machine time, material, energy, cost and its split into material, energy and wear; the jobs without a split, recorded before 1.9.0 or with a cost typed by hand, count as « Other »), the same figures per machine, the machines' and AMS units' temperatures, humidity and power over the same period from the recorder statistics (min / max kept), the jobs with their duration, material, cost and result (one card per job on a phone), filtered by machine, result or a search and exported as CSV; a job can be added by hand, corrected (name, result, cost, note) or deleted, and the files cached by the Bambu Lab integration (shown apart: they are not billed jobs). A job goes on through a warning (an HMS about the AMS humidity) or a short loss of connection, and the time Home Assistant was stopped is not counted.

### Upkeep tab
Upkeep tasks per machine, due after hours of use, a number of jobs or days: how far each is, overdue / soon / up to date, marked done in one click, changed in place, with the dates it was done. A new machine gets the usual tasks of its kind (lubricate the rails, clean the plate, replace the FEP film, clean the laser lens, check the spindle brushes, replace the carbon filter…); add your own. On a Bambu Lab H2C, a nozzle check can follow each Hotend Rack head's own hours, even when it moves between slots, and filter, cutter and AMS desiccant reminders are one click away.

### Settings tab
The machines found (shown or hidden, renamed, another kind, brand, model or drawing, the entity of a role), machines added from their entities, the material sources, the prices, the notifications, the automations and the display options (**Header on phones**: Normal, or Tall, 118 px with the machines under the title).

The **Backup** box exports the jobs, the upkeep tasks and the counters as a JSON file, and imports it: merged with what is there, or in its place.

### Sidebar badge
The sidebar item shows the number of alerts (red), else of machines running.

## Supported integrations

| Integration | What the panel reads |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/bambu_lab.png" alt="" width="16"> [Bambu Lab](https://github.com/greghesp/ha-bambulab) | Printer, AMS units and their trays, camera, light, pause / resume / stop |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/octoprint.png" alt="" width="16"> [OctoPrint](https://www.home-assistant.io/integrations/octoprint/) | Printer state, job, progress, temperatures, camera |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/moonraker.png" alt="" width="16"> [Moonraker](https://github.com/marcolivierarsenault/moonraker-home-assistant) (Klipper) | Printer state, job, progress, temperatures, buttons |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/prusalink.png" alt="" width="16"> [PrusaLink](https://www.home-assistant.io/integrations/prusalink/) | Printer state, job, progress, temperatures |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/creality.png" alt="" width="16"> [Creality](https://github.com/3dg1luk43/ha_creality_ws) | Printer, CFS slots, temperatures, light |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/snapmaker.png" alt="" width="16"> Snapmaker ([U1](https://github.com/kbaker827/ha-snapmaker-u1), [2.0 / J1 / Artisan](https://github.com/conallob/homeassistant-snapmaker)) | Printer state, job, progress, temperatures |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/elegoo.png" alt="" width="16"> [Elegoo](https://github.com/danielcherubini/elegoo-homeassistant) | FDM and resin printers (a Saturn, Mars or Jupiter is a resin printer) |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/anycubic.png" alt="" width="16"> [Anycubic](https://github.com/WaresWichall/hass-anycubic_cloud) | Printers and ACE slots |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/dremel.png" alt="" width="16"> [Dremel 3D Printer](https://www.home-assistant.io/integrations/dremel_3d_printer/) | Printer state, job, progress, temperatures |
| [FlashForge](https://github.com/joseffallman/hass_flashforge) (also [Adventurer 5M](https://github.com/ghosttypes/ff-5mp-hass)) | Printer state, job, progress, temperatures |
| [UltiMaker](https://github.com/jellespijker/home-assistant-ultimaker) | Printer state, job, progress, temperatures |
| [Prusa Connect](https://github.com/prusa3d/prusa-connect-homeassistant) (on-premise) | Printer state, job, progress, temperatures |
| [xTool](https://github.com/jmassardo/xtool-hcas) | Laser state |
| [AC Infinity](https://github.com/dalinicus/homeassistant-acinfinity) | Extractor: temperature and humidity; choose what turns it on in Settings |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/spoolman.png" alt="" width="16"> [Spoolman](https://github.com/Disane87/spoolman-homeassistant) | Spools in stock: name, vendor, material, colour, what is left, price, location |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/filament_manager.png" alt="" width="16"> [Filament Manager](https://github.com/cgradl/filament-manager) | Spools of its `spools` lists |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/images/spooltracker.png" alt="" width="16"> [HA Filament SpoolTracker](https://github.com/Alex-HA-Add-ons/HA-Filament-SpoolTracker) | Spools of the app: name, material, colour, what is left, the printer they are loaded on (the percentage for the active spool only; no vendor nor price) |
| Any other entity | A machine added in Settings: status, progress, time left, temperatures, power, energy, plug, light, camera, running binary sensor |

## Prerequisites

- Home Assistant 2024.12 or newer
- The integrations of your machines (above); smart plugs with a power sensor for the machines that have none, to know when they work and what they use
- A notify action for the notifications: the [Companion app](https://companion.home-assistant.io/) (`notify.mobile_app_…`) or a notify group

<!-- ha-marketplace:exclude-start -->
## Installation

### Via the Marketplace (recommended)

Click the button below to add the repository directly:

[![Add to the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=juju35&repository=ha-workshop-panel&category=integration)

Then click **Install** and restart Home Assistant.

Or manually:

1. Open **Settings → Marketplace → Add from link** (top right; this needs a GitHub account connected)
2. Add `https://github.com/juju35/ha-workshop-panel` — Type: **Integration**
3. Open **Workshop** and click **Install**
4. Restart Home Assistant

Then **Settings → Devices & services → Add integration → Workshop**: the **Workshop** panel appears in the sidebar of the administrators.

### Manual

Copy `custom_components/workshop/` from the [latest release](https://github.com/juju35/ha-workshop-panel/releases/latest) to `/config/custom_components/workshop/`, then restart Home Assistant and add the integration.
<!-- ha-marketplace:exclude-end -->

## Configuration
Everything is set in the panel's **Settings** tab (stored in the integration's options).

| Setting | Default | What it does |
|---|---|---|
| Material sources | AMS, Spoolman, Filament Manager, SpoolTracker | Where spools are read from |
| Electricity (per kWh) | 0.25 | Energy part of a job's cost |
| Dynamic electricity price sensor | none | A sensor giving the price per kWh, used instead of the fixed one while it has a value |
| Filament by default (per kg) | 20 | Material part, when the spool has no price |
| Resin by default (per litre) | 30 | Material part of a resin job (its material in ml) |
| Machine wear (per hour) | 0.30 | Wear part, per hour of a machine (not dryers and extractors) |
| Notification service | No notification | Chosen among the notify actions of Home Assistant, e.g. `notify.mobile_app_phone` |
| End of a job / Pauses, errors and failed jobs / Spool running low | on | What is notified (with a camera picture, except the spools). A pause asked from the panel is not notified |
| Overdue upkeep tasks | off | Notified once a week while a task is overdue |
| Quiet hours start / end | none | No notification in between; low spools and upkeep are told once they end |
| Still notify on errors and pauses | on | Lets errors, pauses, failed jobs and a lack of filament through the quiet hours |
| Low stock under (g) | 100 | Threshold of a low spool |
| Turn the plug off after cooling down | off | Once a job ended, after the delay and with every nozzle and the bed under the temperature; never while one of them gives no reading |
| Nozzles and bed under (°C) / After the end (min) | 50 / 10 | When the plug is turned off |
| Extractors with the laser and enclosed prints | off | Runs the extractors while a laser (or a machine marked « run the extractors ») works |
| Stop after (min) | 5 | Extraction after the end |
| Turn dryers off automatically | off | Turns a dryer's plug off once its humidity sensor reads the target, or after the safety time |
| Target humidity (%) / Safety timeout (h) | 15 / 6 | When a dryer is turned off; 0 turns either one off |
| Paused too long alert (min) | 0 (off) | Alerts once a job has been paused for that long |
| Hot while idle alert (°C) | 0 (off) | Alerts when a nozzle is still this hot after 5 minutes at rest |
| Monthly budget | 0 (off) | Shows a bar in History & costs (this month) and notifies once a month when it is reached |
| Start extractors above air quality | 0 (off) | Also runs the extractors, when they follow the machines, while an air quality sensor of a machine reads this value or more |
| Illustrated top bar | shown | Shown, hidden |
| Badge in the sidebar | on | Count on the sidebar item |

Per machine (Edit): name, kind, brand, model, drawing (automatic from brand and model, or chosen), « running above » power threshold, wear price, turn the plug off after cooling down, run the extractors while it works, and the entity of each role.

### Entities
| Entity | State | Attributes |
|---|---|---|
| `sensor.workshop_machines_running` | Machines running | `machines` (names), `badge` |
| `sensor.workshop_alerts` | Alerts | `alerts` |
| `sensor.workshop_low_stock_spools` | Spools under the low-stock threshold | |
| `sensor.workshop_cost_this_month` | Cost of this month's jobs (currency of Home Assistant) | |
| `sensor.workshop_energy_this_month` | Energy of this month's jobs (kWh) | |
| `sensor.workshop_overdue_upkeep_tasks` | Overdue upkeep tasks | `tasks` |
| `sensor.workshop_next_job_end` | When the next job ends | `machine`, `job` |

### Actions
For administrators, automations and scripts.

| Action | Fields |
|---|---|
| `workshop.mark_task_done` | `task`: the id of the upkeep task (`task_id` of the event below) |
| `workshop.machine_action` | `machine`: the id of the machine (`machine_id` of the events below); `action`: `pause`, `resume`, `stop`, `light`, `power_on` or `power_off` |
| `workshop.log_job` | `machine` and `name`; optional: `result` (`finished`, `failed` or `cancelled`), `duration_min`, `material_g`, `energy_kwh`, `cost`, `note` |

### Events
| Event | When | Data |
|---|---|---|
| `workshop_job_finished`, `workshop_job_failed` | A job ends | `machine_id`, `machine_name`, `job_id`, `job_name`, `duration_s`, `material_g`, `material_unit`, `energy_kwh`, `cost`, `result` |
| `workshop_safety_alert` | A job paused too long, or a nozzle hot at rest | `machine_id`, `machine_name`, `reason` (`long_pause` or `hot_idle`), `minutes` or `temp` |
| `workshop_budget_exceeded` | The month's cost reaches the budget | `month`, `cost`, `budget`, `currency` |
| `workshop_upkeep_due` | An upkeep task becomes overdue | `task_id`, `machine_id`, `machine_name`, `task_name` |

### Diagnostics
The diagnostics list the machines found (kind, integration, model, the roles found), the counts of jobs and tasks, and the options without the notification service.

## Screenshots

| Light | Dark |
|---|---|
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/workshop.png" alt="Workshop" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/workshop-dark.png" alt="Workshop, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/machines.png" alt="Machines" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/machines-dark.png" alt="Machines, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/materials.png" alt="Materials" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/materials-dark.png" alt="Materials, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/history.png" alt="History and costs" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/history-dark.png" alt="History and costs, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/upkeep.png" alt="Upkeep" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/upkeep-dark.png" alt="Upkeep, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/settings.png" alt="Settings" width="400"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/settings-dark.png" alt="Settings, dark" width="400"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/phone.png" alt="Phone" width="240"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/phone-dark.png" alt="Phone, dark" width="240"> |
| <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/phone-tall.png" alt="On a phone, tall header" width="240"> | <img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/phone-tall-dark.png" alt="On a phone, tall header, dark" width="240"> |

### Animations
The top bar of each tab while the machines work: the printers' toolheads travel, the laser beam pulses, the crane crosses the hall, heat rises from the dryer, the extraction fan turns.

<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-animated.gif" alt="Workshop header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-animated-dark.gif" alt="Workshop header, animated, dark" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-machines.gif" alt="Machines header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-machines-dark.gif" alt="Machines header, animated, dark" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-materials.gif" alt="Materials header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-materials-dark.gif" alt="Materials header, animated, dark" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-history.gif" alt="History and costs header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-history-dark.gif" alt="History and costs header, animated, dark" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-upkeep.gif" alt="Upkeep header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-upkeep-dark.gif" alt="Upkeep header, animated, dark" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-settings.gif" alt="Settings header, animated" width="640">
<img src="https://raw.githubusercontent.com/juju35/ha-workshop-panel/main/screenshots/header-settings-dark.gif" alt="Settings header, animated, dark" width="640">

## How it works
- **Finding machines**: every device of a known integration is a machine (its sub-devices, such as AMS units, are joined to it); the role of each of its entities (status, progress, time left, temperatures, light, camera, buttons…) is recognised from its entity id, translation key or name. A machine added by hand names its entities.
- **State**: the status entity of the machine (printing, paused, finished, failed…) — an error sensor while it still works is an alert, not the end of the job — else its running binary sensor, else its power (« running above » threshold), else its progress.
- **Jobs**: a job opens when a machine starts and closes when it stops (finished, failed or cancelled; under a minute it is ignored). Its energy comes from the machine's energy sensor, else from its power over time; its material from the machine's weight sensor. Its cost is material + energy + wear, with the prices of Settings (or the price of the Spoolman spools of the same material and colour as those it prints with, else of the same material, else the average of the stock). Jobs, machine hours and upkeep tasks are kept in Home Assistant's storage (`.storage/workshop.data`), the last 500 jobs.
- **Upkeep**: each task counts hours of use, jobs or days since it was last done; at 80 % it is « soon », at 100 % « overdue » (an alert).
- Everything is evaluated every 30 seconds and at each change of the machines' entities; the panel follows it live (WebSocket).

To debug:

```yaml
logger:
  logs:
    custom_components.workshop: debug
```

## Development

```bash
npm ci && node scripts/build-frontend.mjs   # assembles the panel from src/workshop-panel/ (not committed)
node --test test/*.test.mjs                 # panel tests
pip install -r requirements_test.txt && pytest
```

The panel is made of ES modules in `src/workshop-panel/`, assembled into `custom_components/workshop/frontend/workshop-panel.js` by `scripts/build-frontend.mjs`. Finding the machines (`machines.py`), the materials (`materials.py`) and the jobs, costs and upkeep (`history.py`) are plain Python, tested with Home Assistant's test harness.

The screenshots are rendered by `python scripts/screenshots.py` (Playwright, mock data, light and dark); the **Screenshots** workflow commits them to pull requests.

### Releasing

1. Bump the version in `custom_components/workshop/manifest.json`, `custom_components/workshop/const.py` (`VERSION`) and `src/workshop-panel/constants.js` (`WORKSHOP_PANEL_VERSION`), and add a `## <version>` section at the top of [CHANGELOG.md](https://github.com/juju35/ha-workshop-panel/blob/main/CHANGELOG.md)
2. Merge to `main`, then run the **Release** workflow by hand (`gh workflow run release.yml`): it creates the tag and the release with the changelog as notes (other bumps: `gh workflow run release.yml`)

## Translations

The integration, its notifications and the panel follow the language of Home Assistant (the panel and the notifications use the European Portuguese texts for pt-BR):

| Language | Code |
|---|---|
| Français | `fr` |
| English | `en` |
| Deutsch | `de` |
| Español | `es` |
| Italiano | `it` |
| Nederlands | `nl` |
| Português (Portugal) | `pt` |
| Polski | `pl` |
| Српски | `sr` |
| Srpski (latinica) | `sr-Latn` |
| Română | `ro` |
| Dansk | `da` |
| Svenska | `sv` |
| Български | `bg` |
| Русский | `ru` |
| Українська | `uk` |
| Magyar | `hu` |
| Slovenčina | `sk` |
| Čeština | `cs` |
| Slovenščina | `sl` |
| Latviešu | `lv` |
| Ελληνικά | `el` |

Contributions for additional languages are welcome!

## License

[MIT](https://github.com/juju35/ha-workshop-panel/blob/main/LICENSE)

## Support

If you find this project useful, you can support its development:

<a href="https://buymeacoffee.com/julienstep9"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
