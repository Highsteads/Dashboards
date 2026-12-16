// Filename:    sw.js
// Description: Minimal service worker for the Dashboards alert rules.
//              Exists so notifications can be raised via
//              registration.showNotification() (required on Android Chrome)
//              and so tapping a notification brings the dashboard forward.
//              No caching, no push subscription — a browser alert is raised
//              by an open page itself (dashboards-alerts.js, loaded by the
//              hub, the room pages, Energy and Alerts), for a rule the plugin
//              fired with "Browser" ticked. Pushover and email are sent by the
//              plugin, with no page open (3.47.0).
//              1.1 (3.96.0): a notification that carries a recording link
//              (data.url, a path under /public/dashboards/) opens it: an open
//              dashboard is brought forward and sent there, or a new window
//              opens on it.
// Author:      CliveS & Claude Fable 5; Claude Opus 5.5 (1.1)
// Date:        14-12-2026
// Version:     1.1

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", event => {
    event.notification.close();
    const data = event.notification.data || {};
    const url = typeof data.url === "string" && data.url.startsWith("/public/dashboards/") ? data.url : null;
    event.waitUntil((async () => {
        const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const c of all) {
            if (c.url.includes("/public/dashboards/") && "focus" in c) {
                // Focus first: the right to bring a window forward can lapse
                // while a page loads.
                let won = null;
                try { won = await c.focus(); } catch (e) { return self.clients.openWindow(url || "index.html"); }
                if (url && "navigate" in c) {
                    try { await (won || c).navigate(url); } catch (e) { return self.clients.openWindow(url); }
                }
                return won;
            }
        }
        return self.clients.openWindow(url || "index.html");
    })());
});
