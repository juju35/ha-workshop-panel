// Workshop's sidebar badge, loaded on every page: on the panel's sidebar item, the number of alerts (red) or else of
// machines running (accent), like Home Assistant's notifications count. Read from the integration's sensors (found
// by their attributes: `alerts` on the alerts sensor, `machines` and `badge` on the running one).
var WS_BADGE_KEY = 'workshop-badge';
var WS_BADGE_EVERY_MS = 15000;
var WS_BADGE_COLORS = { bad: 'var(--error-color, #db4437)', run: '#2f7d73' };

function wsBadgeSaved() {
  try {
    var saved = JSON.parse(localStorage.getItem(WS_BADGE_KEY) || '{}');
    return { count: Number(saved.count) > 0 ? Number(saved.count) : 0, tone: saved.tone === 'bad' ? 'bad' : 'run' };
  } catch (_err) {
    return { count: 0, tone: 'run' };
  }
}
window.__workshopBadge ??= wsBadgeSaved();

// The panel's sidebar item: `sidebar-panel-workshop` on the recent sidebar, an <a href> on the older ones.
function wsSidebarItem() {
  var ha = document.querySelector('home-assistant')?.shadowRoot;
  var sidebar = ha?.querySelector('home-assistant-main')?.shadowRoot?.querySelector('ha-sidebar')?.shadowRoot;
  if (!sidebar) return null;
  return sidebar.querySelector('#sidebar-panel-workshop') || sidebar.querySelector('[href="/workshop"]') || sidebar.querySelector('[data-panel="workshop"]');
}

// One badge span in Home Assistant's style: the start one over the icon (collapsed sidebar), the end one at the right.
function wsBadgeSpan(text, tone, slot, key) {
  var el = document.createElement('span');
  el.className = 'badge workshop-badge';
  el.slot = slot;
  el.dataset.key = key;
  el.textContent = text;
  var place = slot === 'start' ? 'position:absolute; top:var(--ha-space-1, 4px); left:26px; z-index:1; pointer-events:none; ' : '';
  el.style.cssText = `${place}display:inline-flex; justify-content:center; min-width:18px; height:18px; box-sizing:border-box; padding:0 5px; align-items:center; border-radius:9px; font-size:11px; font-weight:500; line-height:1; color:#fff; background:${WS_BADGE_COLORS[tone]};`;
  return el;
}

function wsBadgeRedraw() {
  var item = wsSidebarItem();
  if (!item) return false;
  var { count, tone } = window.__workshopBadge;
  var spans = item.querySelectorAll(':scope > .workshop-badge');
  if (!count) {
    for (var b of spans) b.remove();
    return true;
  }
  var text = count > 99 ? '99+' : String(count);
  var key = `${tone}:${text}`;
  if (item.localName === 'a') {
    var badge = spans[0];
    if (badge && badge.dataset.key === key) return true;
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'workshop-badge';
      item.style.position = 'relative';
      item.appendChild(badge);
    }
    badge.dataset.key = key;
    badge.textContent = text;
    badge.style.cssText = `position:absolute; right:12px; top:50%; transform:translateY(-50%); min-width:18px; height:18px; box-sizing:border-box; padding:0 5px; display:inline-flex; align-items:center; justify-content:center; border-radius:9px; font-size:11px; font-weight:500; line-height:1; pointer-events:none; z-index:1; color:#fff; background:${WS_BADGE_COLORS[tone]};`;
    return true;
  }
  if (spans.length === 2 && spans[0].dataset.key === key) return true;
  for (var old of spans) old.remove();
  var icon = item.querySelector(':scope > ha-svg-icon[slot="start"]') || item.querySelector(':scope > ha-icon[slot="start"]');
  var start = wsBadgeSpan(text, tone, 'start', key);
  if (icon) item.insertBefore(start, icon.nextSibling);
  else item.appendChild(start);
  item.appendChild(wsBadgeSpan(text, tone, 'end', key));
  return true;
}

function wsBadgeRedrawSoon(tries = 20) {
  if (wsBadgeRedraw() || tries <= 1) return;
  setTimeout(() => wsBadgeRedrawSoon(tries - 1), 250);
}

function wsBadgeObserve() {
  var item = wsSidebarItem();
  var sidebar = item?.getRootNode();
  if (!sidebar) {
    setTimeout(wsBadgeObserve, 500);
    return;
  }
  if (sidebar.__workshopBadgeObserved) return;
  sidebar.__workshopBadgeObserved = true;
  new MutationObserver(() => {
    if (window.__workshopBadgeRaf) return;
    window.__workshopBadgeRaf = requestAnimationFrame(() => {
      window.__workshopBadgeRaf = 0;
      wsBadgeRedraw();
    });
  }).observe(sidebar, { childList: true, subtree: true });
}

function wsSetBadge(count, tone) {
  if (window.__workshopBadge.count === count && window.__workshopBadge.tone === tone) return;
  window.__workshopBadge = { count: count, tone: tone };
  try {
    localStorage.setItem(WS_BADGE_KEY, JSON.stringify(window.__workshopBadge));
  } catch (_err) {
    // drawn anyway, not kept
  }
  wsBadgeRedraw();
}

// The two sensors of the integration, recognised by their attributes and their platform.
function wsBadgeFollow() {
  var hass = document.querySelector('home-assistant')?.hass;
  if (!hass?.user?.is_admin || document.hidden || !hass.states) return;
  var running = null;
  var alerts = null;
  for (var id in hass.states) {
    if (!id.startsWith('sensor.')) continue;
    if (hass.entities ? hass.entities[id]?.platform !== 'workshop' : !id.startsWith('sensor.workshop_')) continue;
    var attrs = hass.states[id].attributes || {};
    if (Array.isArray(attrs.alerts)) alerts = hass.states[id];
    else if (Array.isArray(attrs.machines) && 'badge' in attrs) running = hass.states[id];
  }
  if (!running || running.attributes.badge === false) {
    wsSetBadge(0, 'run');
    return;
  }
  var nAlerts = alerts ? parseInt(alerts.state, 10) || 0 : 0;
  var nRunning = parseInt(running.state, 10) || 0;
  wsSetBadge(nAlerts || nRunning, nAlerts ? 'bad' : 'run');
}

if (!window.__workshopBadge_init) {
  window.__workshopBadge_init = true;
  wsBadgeRedrawSoon();
  wsBadgeObserve();
  setTimeout(wsBadgeFollow, 3000);
  setInterval(wsBadgeFollow, WS_BADGE_EVERY_MS);
}
