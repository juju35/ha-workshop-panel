# Changelog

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
