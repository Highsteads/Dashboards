// Filename:    test_not_used_devices.mjs
// Description: A device whose name says NOT USED (the spare channel of a
//              double wall switch) is dropped from the shared device list
//              every page reads, on a full fetch and on a delta (3.84.0).
// Author:      CliveS & Claude Opus 5.5
// Date:        14-12-2026
// Version:     1.0
//
// Run: node tests/test_not_used_devices.mjs   (exit 0 = pass)

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkOk as check, done } from "./lib/check.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages");
const store = {};
const ctx = { window: {}, console, Date, Math, JSON, Promise, setTimeout, clearTimeout, URL, Map, Set,
              localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } };
ctx.window.window = ctx.window;
ctx.window.localStorage = ctx.localStorage;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PAGES, "dashboard.js"), "utf8") + "\nwindow.__API = IndigoAPI; window.__STORE = _INDIGO_STORE;", ctx);
const API = ctx.window.__API;

check(API.isNotUsed({ name: ".En Suite Floor Heating - Switch 2 - NOT USED" }), "NOT USED in a name");
check(API.isNotUsed({ name: "Conservatory Fan Switch 2 - not used" }), "in any case");
check(!API.isNotUsed({ name: "Unused Lamp" }) && !API.isNotUsed({ name: "Notused" }) && !API.isNotUsed({}), "only the two words");

const api = Object.create(API.prototype);
api._guest = false;
api._fetch = async () => [{ id: 1, name: "Bathroom Light" }, { id: 2, name: ".Bathroom Light - Switch 2 - NOT USED" }];
const list = await api._fullDeviceFetch(100);
check(list.length === 1 && list[0].id === 1, "a full fetch leaves it out: " + JSON.stringify(list.map(d => d.id)));
check(!ctx.window.__STORE.devices.has(2), "and it is not kept in the shared store");

// A device renamed to NOT USED leaves on the next delta.
ctx.window.__STORE.devices.set(3, { id: 3, name: "Spare" });
api._fetch = async () => ({ ok: true, now: 200, changed: [3], deleted: [] });
api.getDevice = async (id) => ({ id, name: "Spare - NOT USED" });
ctx.window.__STORE.lastFull = Date.now();
const after = await api._getDevicesInner();
check(!after.some(d => d.id === 3), "a device renamed NOT USED leaves on the next delta: " + JSON.stringify(after.map(d => d.id)));
done();
