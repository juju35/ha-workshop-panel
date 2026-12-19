# Changelog

## 1.4.1 - 2026-12-19

- Use five-minute recorder statistics up to 24 h and hourly statistics beyond, preserving minima and maxima.
- Cache charts per period, share in-flight requests and retain previous readings during refresh.
- Limit the loading state to 12 seconds. Select the period again to retry a failed request.

## 1.4.0 - 2026-12-19

- Opt in to H2C nozzle checks based on each physical head's own hours and set custom consumable reminders.
- Preserve controls, form edits, camera and scroll position across live panel updates.

## 1.3.0 - 2026-12-19

### Features
- Synchronize job totals, rows, charts and Bambu Lab cached files with the selected period, including a rolling 24-hour view.
- Show separate nozzle and AMS readings and keep the period buttons responsive while loading history.

## 1.2.0 - 2026-12-19

### Features
- Compact single-machine overview and responsive materials layout, with live Home Assistant camera playback across telemetry updates.
- Show Bambu Lab dual extruders, nozzle temperatures, AMS drying and expandable Hotend Rack usage where available.

## 1.1.3 - 2026-12-19

### Fixes
- Keep the panel header from intercepting clicks on the first row of controls.
- Separate AMS and non-AMS spools, including external holders, and show counts for each materials filter.

## 1.1.2 - 2026-12-19

### Fixes
- Exclude Bambu Lab's Filament Manager and Hotend Rack from printer and spool discovery. Use the measured AMS temperature instead of the drying target.
- Match loaded Bambu spools to inventory by unique RFID, counting each once while keeping both source filters.
- Preserve zero weights, read Bambu capacities and percentages, and distinguish depleted spools from low stock in materials and notifications.

## 1.1.1 - 2026-12-19

### Fixes
- The job's status is read before the machine's (Elegoo print status, Anycubic job state, Dremel job phase, Moonraker print state), so pauses, ends and failures are seen and jobs are no longer counted as cancelled.
- Dremel printers are seen at work (job phase, running sensor), with their extruder, platform and completion time; Anycubic hotbed and ETA, Elegoo box temperature.
- Elegoo's time left in milliseconds; Dremel « building », Elegoo resin « lifting » / « dropping », « resuming », « checking », « downloading », « abort » and « available » understood; « printer_offline » and « not_printing » no longer read as printing.

## 1.1.0 - 2026-12-19

### Features
- Elegoo Centauri Carbon and Neptune 4, Anycubic Kobra 2 / 3 / 3 Max and Kobra S1, and Dremel 3D20 / 3D40 / 3D45 drawn as themselves, with the drawings of ha-3d-printer-card.

## 1.0.0 - 2026-12-19

### Features
- Workshop integration with its sidebar panel: 3D printers, resin printers, lasers, CNC, dryers and extractors on one page.
- Machines found by themselves from Bambu Lab, OctoPrint, Moonraker, PrusaLink, Creality, Snapmaker, Elegoo, Anycubic, Dremel and xTool; any other machine built from its entities.
- Illustrated top bar with the machines drawn by brand and model (3D printers from ha-3d-printer-card), animated while they work, folding into a compact bar on scroll.
- Workshop tab: key numbers, alerts, the bench, what is running sorted by the nearest end, today's timeline, the loaded materials.
- Machines, Materials (AMS, Spoolman, Filament Manager), History & costs (24 h curves, jobs and their cost), Upkeep (tasks by hours, jobs or days) and Settings tabs.
- Job tracking with energy, material and cost, kept through warnings and short losses of connection; notifications at the end of a job, on errors and on low stock; plug off after cooling down; extraction with the laser.
- Sensors: machines running, alerts, low-stock spools, cost this month; sidebar badge; 22 languages.
