/*
 * Incinerator Reader - reads the Afterburner PLC and serves the monitor app.
 * ---------------------------------------------------------------------------
 * - Connects to the Siemens S7-300 (CPU 314C-2 PN/DP) over Ethernet (ISO-on-TCP, port 102)
 * - READ ONLY: this program only ever calls readAllItems(). It contains no write calls.
 * - Serves the monitor app and live data on http://<this-pc>:<port>/
 *     /            the monitor app (same app as on GitHub Pages)
 *     /api/data    the latest values as JSON
 *     /api/status  connection status
 *
 * Settings come from config.json next to the program (created on first run).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const nodes7 = require("nodes7");
let TAGS;
try { TAGS = require("./tags.js"); }      // copy placed here by the build
catch (e) { TAGS = require("../tags.js"); } // running from the repo

// When packaged as an .exe, files live next to the exe, not inside it.
const BASE = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, "..");
const CONFIG_FILE = path.join(BASE, "config.json");
const WWW = process.pkg ? path.join(BASE, "www") : BASE;

const DEFAULTS = { plcIp: "192.168.0.1", rack: 0, slot: 2, httpPort: 8080, pollMs: 1000 };

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULTS, null, 2));
    console.log("Created " + CONFIG_FILE + ". Put the PLC IP address in it and restart.");
  }
  try { return Object.assign({}, DEFAULTS, JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"))); }
  catch (e) { console.log("config.json could not be read, using defaults: " + e.message); return DEFAULTS; }
}

const cfg = loadConfig();
const items = TAGS.plcItems();            // { id: "DB250,REAL0", ... }
const ids = Object.keys(items);

let latest = { ok: true, connected: false, ts: null, error: "Starting", values: {} };
let conn = null, connecting = false, reading = false, lastLog = "";

function log(msg) {
  if (msg === lastLog) return;
  lastLog = msg;
  console.log(new Date().toLocaleString() + "  " + msg);
}

function connect() {
  if (connecting) return;
  connecting = true;
  conn = new nodes7({ silent: true });
  log("Connecting to PLC " + cfg.plcIp + " (rack " + cfg.rack + ", slot " + cfg.slot + ")…");
  conn.initiateConnection({ port: 102, host: cfg.plcIp, rack: cfg.rack, slot: cfg.slot, timeout: 5000 }, function (err) {
    connecting = false;
    if (err) {
      latest = { ok: true, connected: false, ts: Date.now(), error: "Cannot connect to PLC " + cfg.plcIp, values: {} };
      log("Connection failed: " + (err.message || err) + ". Retrying in 5 s.");
      conn = null;
      setTimeout(connect, 5000);
      return;
    }
    conn.setTranslationCB(function (id) { return items[id]; });
    conn.addItems(ids);
    log("Connected to PLC " + cfg.plcIp + ". Reading " + ids.length + " values every " + cfg.pollMs + " ms.");
    poll();
  });
}

function poll() {
  if (!conn) return;
  if (reading) return setTimeout(poll, cfg.pollMs);
  reading = true;
  conn.readAllItems(function (anythingBad, values) {
    reading = false;
    const bad = Object.keys(values).filter(function (k) { return typeof values[k] === "string" && values[k].indexOf("BAD") === 0; });
    if (anythingBad && bad.length === ids.length) {
      latest = { ok: true, connected: false, ts: Date.now(), error: "PLC stopped answering", values: {} };
      log("Read failed for all values. Reconnecting.");
      try { conn.dropConnection(); } catch (e) { /* ignore */ }
      conn = null;
      setTimeout(connect, 3000);
      return;
    }
    const clean = {};
    Object.keys(values).forEach(function (k) {
      const v = values[k];
      clean[k] = (typeof v === "string" && v.indexOf("BAD") === 0) ? null : v;
    });
    latest = { ok: true, connected: true, ts: Date.now(), error: bad.length ? bad.length + " values could not be read: " + bad.slice(0, 5).join(", ") : null, values: clean };
    log(bad.length ? latest.error : "Reading OK");
    setTimeout(poll, cfg.pollMs);
  });
}

// ---------- web server ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

const server = http.createServer(function (req, res) {
  const url = decodeURIComponent((req.url || "/").split("?")[0]);
  if (req.method !== "GET") { res.writeHead(405); return res.end(); }
  if (url === "/api/data") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
    return res.end(JSON.stringify(Object.assign({ plcIp: cfg.plcIp }, latest)));
  }
  if (url === "/api/status") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ connected: latest.connected, error: latest.error, ts: latest.ts, plcIp: cfg.plcIp, values: ids.length }));
  }
  let file = path.normalize(path.join(WWW, url === "/" ? "index.html" : url));
  if (file.indexOf(path.normalize(WWW)) !== 0) { res.writeHead(403); return res.end(); }
  fs.readFile(file, function (err, data) {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(cfg.httpPort, function () {
  console.log("==============================================");
  console.log(" Incinerator Reader (read only)");
  console.log(" PLC:  " + cfg.plcIp + "  (edit config.json to change)");
  console.log(" Open: http://localhost:" + cfg.httpPort + "  on this PC");
  console.log("       http://<this PC's IP>:" + cfg.httpPort + "  on other PCs/phones on the network");
  console.log(" Close this window to stop.");
  console.log("==============================================");
  connect();
});
