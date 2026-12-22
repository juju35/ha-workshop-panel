// ── Registration: each tab's methods copied onto the panel, then the element defined ──
import { WorkshopCards } from "./cards.js";
import { WorkshopHistory } from "./history-tab.js";
import { WorkshopMachines } from "./machines-tab.js";
import { WorkshopMaterials } from "./materials-tab.js";
import { WorkshopOverview } from "./overview-tab.js";
import { WorkshopPanel } from "./panel.js";
import { WorkshopSettings } from "./settings-tab.js";
import { workshopPhoneWatch } from "./phone.js";
import { WORKSHOP_PANEL_VERSION } from "./constants.js";
import { WorkshopUpkeep } from "./upkeep-tab.js";

for (const mixin of [WorkshopCards, WorkshopOverview, WorkshopMachines, WorkshopMaterials, WorkshopHistory, WorkshopUpkeep, WorkshopSettings]) {
  for (const name of Object.getOwnPropertyNames(mixin.prototype)) {
    if (name !== "constructor") Object.defineProperty(WorkshopPanel.prototype, name, Object.getOwnPropertyDescriptor(mixin.prototype, name));
  }
}

workshopPhoneWatch(WorkshopPanel, (panel) => panel._view?.options?.phone_header);
if (!customElements.get("workshop-panel")) {
  customElements.define("workshop-panel", WorkshopPanel);
  console.info(`%c WORKSHOP %c ${WORKSHOP_PANEL_VERSION} `, "background:#2f7d73;color:#fff;font-weight:700", "background:#17343b;color:#fff");
}
