# Workshop integration — notes for agents

- One config entry (`single_config_entry`), no YAML: every option is written by the panel (`workshop/settings`,
  `workshop/machine`) into the entry's options; `DEFAULTS` in const.py fills the rest.
- `WorkshopManager.async_refresh` is the single place that evaluates: machines (`all_machines` → `machine_state` →
  `snapshot`), units and stock, the job tracker, automations, notifications, then `self.view` (what the panel and the
  sensors read) and `SIGNAL_UPDATE`.
- Stored data (`.storage/workshop.data`): `jobs` (last 500), `open` (running job per machine), `hours` (seconds of
  running per machine), `job_counts`, `tasks`, `seeded` (machines whose suggested tasks were added), `low_sent`.
- Never name another integration's internals beyond its entity ids, translation keys and attributes; a role is found
  from words (`ROLE_WORDS`), add words rather than special cases.
