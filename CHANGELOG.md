# Changelog

## 1.10.2 - 2027-01-02

### Fixes
- A power threshold of 0 W is kept instead of being read as 20 W: the machine runs as soon as it draws any power

## 1.10.1 - 2027-01-01

Contributed by @damien51 (#46).

### Fixes
- Settings: saving a machine, or changing its type, works again with Home Assistant 2027.1. The Save button did nothing.

## 1.10.0 - 2026-12-30

Contributed by @damien51 (#38).

### Features
- Dryers turned off by themselves at a target humidity or after a safety time; the plug of a dryer or an extractor can be a `fan` entity.
- Alerts for a job paused too long and for a nozzle still hot at rest (`workshop_safety_alert`).
- Workshop tab: what is about to turn off, and when; beyond three alerts, the others are one click away.
- History & costs: the change since the same part of the previous period, the cost of the failed jobs, and an optional monthly budget with its notification (`workshop_budget_exceeded`).
- Settings: export the jobs, the upkeep tasks and the counters as JSON, and import them. A box changed and not saved yet is marked.
- `workshop.log_job` records a job from an automation.
- FlashForge, UltiMaker, Prusa Connect and AC Infinity devices are found by themselves.
- Upkeep: the key numbers filter the tasks. Materials: a button clears the filters, low and empty spools stand out.

### Fixes
- Settings: deleting a machine no longer clears what was typed in the other boxes.

## 1.9.1 - 2026-12-30

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster.
- **Lighter panel**: it loads only the language shown, instead of carrying the 22 of them: about half less to download. On a slow connection, its first opening may show English for an instant.

## 1.9.0 - 2026-12-30

Contributed by @damien51 (#35).

### Features
- History & costs: the cost split into material, energy and wear, the cost, jobs, success rate and time of each machine, filters and a search on the jobs, their export as CSV, the curves of one machine at a time with their latest value.
- Add a job by hand, correct its name, result, cost or note, or delete it.
- Upkeep: change a task, see when it was done, be notified when it is overdue.
- Alert when a loaded spool does not hold enough filament for what is left to print.
- Quiet hours for the notifications, errors and pauses let through if you want; what they hold back about low spools and upkeep is told once they end. The end of a job tells its duration and cost.
- Electricity price read from a sensor, and a wear price per machine.
- Speed and air quality of a machine; start the extractors above an air quality threshold.
- Three sensors (energy of the month, overdue upkeep tasks, end of the next job), three events (`workshop_job_finished`, `workshop_job_failed`, `workshop_upkeep_due`) and two actions for administrators (`workshop.mark_task_done`, `workshop.machine_action`).
- Workshop tab: the key numbers open their list, errors stand out from upkeep. Materials tab: a filter for the low spools.

### Fixes
- Count resin in millilitres, apart from the grams of filament, in the totals.
- Stop counting the time a job is paused as machine wear.
- Show a machine whose plug is off as offline, even when its last status was an error.
- Ignore disabled entities, and the upkeep of hidden machines in the alerts.
- Show the times in the time zone of Home Assistant.
- Ask before deleting a machine, and forget its upkeep tasks and hours with it.

## 1.8.1 - 2026-12-29

### Performance
- The panel opens faster the first time after an update, away from home above all: Home Assistant now sends the files of the integration compressed, 110 KB instead of 470 KB

## 1.8.0 - 2026-12-27

### Features
- Read the spools of the HA Filament SpoolTracker app, a new source of the Materials tab and of Settings: name, material, colour, what is left and the printer they are loaded on. A loaded spool is matched to its AMS slot by printer, material and colour, so it is counted once (#32).

### Fixes
- Stop showing the spools of SpoolTracker as Filament Manager's, without their material.

## 1.7.2 - 2026-12-24

### Fixes
- Count a job at the price of the spools it prints with, each for its share of the weight, instead of the average price of the whole Spoolman stock. A loaded spool takes the price of the stock's spools of the same material and colour, else of the same material.
- Name each unit of a Bambu Lab printer after its real model (« AMS 2 Pro 1 », « AMS HT 1 », « AMS Lite 1 »…) instead of « AMS » and an internal number (« AMS 1 », « AMS 128 »). A name given in Home Assistant is kept.

## 1.7.1 - 2026-12-22

### Fixes
- Make the strip of figures at the top of the Workshop and Upkeep tabs more compact, on one line on a tablet.

## 1.7.0 - 2026-12-22

### Features
- Give each tab its own illustrated header, light or dark with the theme: the bench, the machine hall, the filament store, the shop window, the service bay and the switchboard.
- Show the workshop as it is in them: the state and progress of each machine, the colour and what is left of each spool, the jobs and costs of the last 7 days, the most urgent upkeep tasks, the prices and automations of Settings.
- Use the name of the open tab as the header's title.

## 1.6.0 - 2026-12-22

### Features
- Show a single machine's curves, latest jobs and upkeep in the Machines tab, instead of the card already shown in the Workshop tab.
- Draw the camera, or the model's picture, much larger in a machine's card: about 60 % of its width on a computer.
- Show the time left next to the end of a job.
- Choose the notification service from the list of those of Home Assistant.
- Split « Automations and display » in Settings into two sections.
- Show each job as a card on phones, in place of a table wider than the screen.

### Fixes
- Bring the active tab into view on phones.
- Open the day's timeline at the current time on phones, the machines' names staying visible.
- Close a confirmation with Escape, keep the keyboard inside it, and give the focus back afterwards.
- Use the singular for a count of one, and the integrations' names (Bambu Lab) instead of their identifiers.

## 1.5.4 - 2026-12-22

### Fixes
- Leave the cancelled jobs out of the success rate, and count a Bambu Lab job stopped by the user as cancelled, not failed.
- Ignore a sensor reading or a setting that is not a finite number: it could stop the updates of the panel.

### Performance
- Send the jobs of the last 30 days to the panel only when they change, not at every update.
- Redraw only the sections of the History tab that changed.

## 1.5.3 - 2026-12-22

### Fixes
- Security: validate the spool colors given by the machines' integrations. Updating is recommended.

## 1.5.2 - 2026-12-22

### Fixes
- Turn the plug off only once every nozzle (both on an H2C) and the bed have cooled down, and never while one of them gives no reading.
- Save the machine hours and the energy every 5 minutes during a job and when Home Assistant stops: a restart no longer loses them.
- Keep one job when Home Assistant or the machine's integration restarts in the middle of it: it was closed and counted a second time.
- Count the material of a Bambu Lab job as it goes instead of the whole plate from the start, also for a cancelled or failed job, and show the expected cost next to the cost so far.
- Read the units of the energy, power and material sensors (Wh, kW, metres of filament from Klipper…).
- Notify a pause or an error in the middle of a job, except a pause asked from the panel.
- Save only what was changed in a machine's editor: renaming a machine no longer disables its automatic power off, nor freezes its entities.
- Ask for an emptied price or number instead of saving zero.
- Connect again by itself when the panel is opened before Home Assistant has started.
- Ask before deleting an upkeep task, and require an interval for a new one.
- Keep « Live » on one line in the camera's selector.

## 1.5.1 - 2026-12-22

### Fixes
- Remove the entity list from the machine details: it showed identifiers without their values. The main entities of a machine stay editable in Settings.

## 1.5.0 - 2026-12-22

### Features
- Add **Header on phones** to Settings: Tall gives phones a 118 px header, with the scene under the title and the buttons.
- Draw the header, the tabs and the folded bar up to the edges of the screen on phones with a status bar, a camera or a status capsule, their content staying clear of it.

## 1.4.0 - 2026-12-22

### Features
- Add detail to the workshop tools in the illustrated header.

## 1.3.0 - 2026-12-20

### Features
- Start or stop drying on supported Bambu Lab AMS units with confirmation, temperature, duration and optional spool rotation. Show progress and explain detected control restrictions.

### Fixes
- Highlight active AMS drying cycles with an orange badge and outline. Use vector icons for heat and locked controls.
- Prefer usage hours reported by the Bambu Lab integration in machine details, label the source and fall back to Workshop hours without changing maintenance counters.
- Collapse the entity list by default and hide it when the machine is offline or powered off.

## 1.2.0 - 2026-12-19

### Features
- Bambu Lab H2C: both nozzles (temperature, diameter, filament), the Hotend Rack heads and their hours, AMS temperature, humidity and drying status.
- Opt-in nozzle checks that follow each Hotend Rack head's own hours, even when it moves between slots, and one-click filter, cutter and AMS desiccant reminders.
- History: today, rolling 24 hours, 7 days, 30 days and this month apply to the totals, the jobs, the charts and the Bambu Lab cached files (kept apart from billed jobs).
- Live camera playback on request (« Live » button), snapshots otherwise; compact layout for a single machine.

### Fixes
- Exclude Bambu Lab's Filament Manager, Filament Inventory and Hotend Rack devices from machines and spools; use the measured AMS temperature, not the drying target.
- Match loaded Bambu spools to inventory only on a unique RFID tag, count each spool once (also when two sources list it) and separate AMS, external holders and empty spools in the materials filters.
- Preserve zero weights, read Bambu capacities and percentages; an empty spool leaves the low-stock list but is still notified.
- Keep the header from intercepting clicks; keep controls, form edits, scroll position and the camera across live updates.

### Performance
- Charts from five-minute (up to 24 h) or hourly recorder statistics, cached per period, with shared requests, late replies ignored and a 12-second limit; sensors without statistics are read from their raw history in a separate request.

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
