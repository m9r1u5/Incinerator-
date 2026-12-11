/*
 * Incinerator Monitor - app logic
 * Read-only monitoring of the Afterburner TO-H1. Data comes from the reader
 * program (GET api/data) or, when it is not reachable, from the demo simulator.
 */
(function () {
  "use strict";
  var T = window.TAGS;
  var POLL_MS = 1000;
  var DEFAULT_PIN = "1008";

  // ---------- small helpers ----------
  function $(id) { return document.getElementById(id); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function b(x) { return x === true || x === 1 || x === "1" ? 1 : (x === false || x === 0 || x === "0" ? 0 : null); }
  function fmt(n, d) { return (typeof n === "number" && isFinite(n)) ? n.toFixed(d) : "---"; }
  function bit(byteVal, n) { return (typeof byteVal === "number") ? ((byteVal >> n) & 1) : null; }
  function timeStr(t) { var d = new Date(t); return d.toLocaleDateString() + " " + d.toLocaleTimeString(); }
  var A = {}; T.ANALOGS.forEach(function (a) { A[a.id] = a; });

  // ---------- state ----------
  var V = {};                // current values
  var mode = "starting";     // live | demo | down
  var srcPref = store("srcPref") || "auto";
  var readerUrl = (store("readerUrl") || "").replace(/\/+$/, "");
  var liveFails = 0, liveEverOk = false;
  var admin = false;
  var alarmState = {};       // id -> since timestamp
  var history = [];
  try { history = JSON.parse(store("alarmHist") || "[]"); } catch (e) { history = []; }
  var pumpMismatchSince = {};
  var plcIp = "", lastTs = 0, lastErr = "";

  // ---------- data source ----------
  function poll() {
    if (srcPref === "demo") { useDemo(); return schedule(); }
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var to = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2500);
    fetch((readerUrl ? readerUrl + "/" : "") + "api/data", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (d) {
        clearTimeout(to);
        liveFails = 0; liveEverOk = true;
        plcIp = d.plcIp || plcIp; lastTs = d.ts || Date.now(); lastErr = d.error || "";
        if (d.connected) { mode = "live"; setValues(d.values || {}); }
        else { mode = "down"; setConn("down", "Reader OK, PLC not connected" + (d.error ? ": " + d.error : "")); render(); }
        schedule();
      })
      .catch(function () {
        clearTimeout(to);
        liveFails++;
        if (liveEverOk && liveFails < 5) { mode = "down"; setConn("down", "Lost connection to reader…"); render(); }
        else useDemo();
        schedule();
      });
  }
  window.APPSTATE = function () { return { V: V, mode: mode, alarms: mode === "down" ? [] : activeAlarms() }; };
  function schedule() { setTimeout(poll, POLL_MS); }
  function useDemo() { mode = "demo"; lastTs = Date.now(); setValues(window.DEMO.tick().values); }

  function setValues(vals) {
    V = {};
    Object.keys(vals).forEach(function (k) {
      var x = vals[k];
      V[k] = (typeof x === "boolean") ? (x ? 1 : 0) : x;
    });
    if (mode === "live") setConn("live", "LIVE · PLC connected");
    if (mode === "demo") setConn("demo", "DEMO · simulated data");
    $("demobar").hidden = mode !== "demo";
    render();
  }
  function setConn(cls, text) { var c = $("conn"); c.className = "conn " + cls; $("connText").textContent = text; }

  // ---------- logic: alarms ----------
  function activeAlarms() {
    var list = [];
    T.ANALOGS.forEach(function (a) {
      var n = a.msg || a.tag;
      if (b(V[a.id + "_HH"])) list.push({ id: a.id + "_HH", text: n + " HighHigh", sev: "bad" });
      else if (b(V[a.id + "_H"])) list.push({ id: a.id + "_H", text: n + " High", sev: "warn" });
      if (b(V[a.id + "_LL"])) list.push({ id: a.id + "_LL", text: n + " LowLow", sev: "bad" });
      else if (b(V[a.id + "_L"])) list.push({ id: a.id + "_L", text: n + " Low", sev: "warn" });
    });
    var D = [
      ["V_EStop", "Emergency stop active", "bad"],
      ["LZA1008_11", "LZA 1008.11 level alarm", "bad"],
      ["LSA1008_10", "LSA 1008.10 level alarm", "bad"],
      ["LZA9101_01", "Condensate tank overfull (LZA 9101.01)", "bad"],
      ["V_Fail230", "Suply Voltage Burner Failure (breaker F1)", "bad"],
      ["V_Fail24", "24 V supply failure (breakers F8–F12)", "bad"],
      ["V_FailMGuard", "mGuard failure", "warn"],
      ["V_FailKFM", "Safety thermostat failure (breaker F4)", "bad"],
      ["V_SafetyChainAlarm", "Burner safety chain open", "bad"],
      ["V_FailDP", "Communication fault to burner", "bad"],
      ["W_Failure", "Weishaupt burner failure", "bad"]
    ];
    D.forEach(function (d) { if (b(V[d[0]])) list.push({ id: d[0], text: d[1], sev: d[2] }); });
    T.VALVES.concat(T.MOTORS).forEach(function (u) { if (b(V[u.id + "_F"])) list.push({ id: u.id + "_F", text: u.name + " Failure", sev: "bad" }); });
    // pumps: commanded but not running for more than 5 s
    [["Q1_0", "I1_2", "Pump TO-P1a commanded but not running"], ["Q1_1", "I1_3", "Pump TO-P1b commanded but not running"]].forEach(function (p) {
      var bad = b(V[p[0]]) === 1 && b(V[p[1]]) === 0;
      if (bad) { pumpMismatchSince[p[0]] = pumpMismatchSince[p[0]] || Date.now(); }
      else delete pumpMismatchSince[p[0]];
      if (bad && Date.now() - pumpMismatchSince[p[0]] > 5000) list.push({ id: "PUMP_" + p[0], text: p[2], sev: "bad" });
    });
    return list;
  }

  function trackAlarms(list) {
    var now = Date.now(), seen = {};
    list.forEach(function (a) {
      seen[a.id] = 1;
      if (!alarmState[a.id]) { alarmState[a.id] = now; history.unshift({ t: now, text: a.text, ev: "come", sev: a.sev }); }
    });
    Object.keys(alarmState).forEach(function (id) {
      if (!seen[id]) {
        history.unshift({ t: now, text: (labelOf(id) || id) + " cleared", ev: "go" });
        delete alarmState[id];
      }
    });
    if (history.length > 300) history.length = 300;
    lastAlarmTexts = {}; list.forEach(function (a) { lastAlarmTexts[a.id] = a.text; });
    store("alarmHist", JSON.stringify(history));
  }
  var lastAlarmTexts = {}, prevTexts = {};
  function labelOf(id) { return prevTexts[id]; }

  // ---------- logic: burner start chain ----------
  function step(name, ok, addr, where, opts) {
    opts = opts || {};
    return { name: name, ok: ok, addr: addr, where: where, info: !!opts.info, warn: !!opts.warn, value: opts.value, fail: opts.fail };
  }
  function anaTxt(id) { var a = A[id]; return fmt(V[id], 1) + (a.unit ? " " + a.unit : ""); }

  function startChain() {
    var estop = b(V.I1_4) === 1 || b(V.V_EStop) === 1;
    var plc = [
      step("Emergency stop not active", (V.I1_4 == null && V.V_EStop == null) ? null : !estop, "I1.4 / DB700.DBX1.1",
        "Emergency stop buttons SN1 (cabinet), SN2 and SN3 → Pilz relay KN1. Release the button, then reset the Pilz relay. Drawing sheets 18–19.",
        { value: estop ? "E-STOP" : "clear", fail: "emergency stop is active" }),
      step("Burner On pressed on the panel", b(V.B_EnableVisu) == null ? null : b(V.B_EnableVisu) === 1, "DB256.DBX4.1",
        "Press 'Burner On' on the touch screen. It is cleared by every emergency stop, so it must be pressed again after an E-stop.", { fail: "Burner On has not been pressed on the panel" }),
      step("T 1008.15 not high-high", b(V.T1008_15_HH) == null ? null : b(V.T1008_15_HH) === 0, "DB250.DBX49.0",
        "TISA 1008.15 at " + anaTxt("T1008_15") + ". Transmitter wiring " + A.T1008_15.wiring + " (sheet 28).", { value: anaTxt("T1008_15"), fail: "T 1008.15 is in high-high alarm" }),
      step("T 1008.25 not high-high", b(V.T1008_25_HH) == null ? null : b(V.T1008_25_HH) === 0, "DB250.DBX71.0",
        "TISA 1008.25 at " + anaTxt("T1008_25") + ". Transmitter wiring " + A.T1008_25.wiring + " (sheet 28).", { value: anaTxt("T1008_25"), fail: "T 1008.25 is in high-high alarm" }),
      step("LZA 1008.11 level alarm clear", b(V.LZA1008_11) == null ? null : b(V.LZA1008_11) === 0, "DB254.DBX0.0",
        "Level switch LZA 1008.11 (NAMUR): XLEX 20/21 → barrier XA20 → amplifier K21 → input I1.0 (sheet 25). Overfill protection: also shuts the burner off and closes TO-CV4 and TO-CV5. The alarm latches: acknowledge on the panel once the level is OK. Raw input I1.0 = " + (V.I1_0 == null ? "?" : V.I1_0) + ".", { fail: "LZA 1008.11 level alarm is active" })
    ];
    var result = step("PLC enables the burner", b(V.B_EnablePLC) == null ? null : b(V.B_EnablePLC) === 1, "DB256.DBX4.0",
      "Result of the steps above. Drives output Q1.7 'Burner start' (16K1 → X100 7/12).");
    var burner = [
      step("Burner supply breaker F1 on", b(V.I1_5) == null ? null : b(V.I1_5) === 1, "I1.5", "Breaker F1 (burner feed, sheet 10). Aux contact 11/14 to input I1.5 (sheet 26).", { fail: "burner supply breaker F1 is off" }),
      step("24 V breakers F8–F12 on", b(V.I1_6) == null ? null : b(V.I1_6) === 1, "I1.6", "Aux contacts of F8, F9, F10, F11 and F12 in series (sheet 26). One of them has tripped.", { fail: "a 24 V breaker (F8–F12) is off" }),
      step("Safety temp limiter (KFM) breaker F4 on", b(V.I2_0) == null ? null : b(V.I2_0) === 1, "I2.0", "Breaker F4 (4 A) feeds the KFM unit A5 (sheet 14).", { fail: "KFM breaker F4 is off" }),
      step("Communication to burner OK", b(V.V_FailDP) == null ? null : b(V.V_FailDP) === 0, "DB700.DBX1.2", "Network link between the PLC and the Weishaupt burner manager.", { fail: "no communication with the burner" }),
      step("Weishaupt safety chain closed", b(V.W_SafetyChain) == null ? null : b(V.W_SafetyChain) === 1, "DB257.DBX70.0",
        "Hardwired release chain: KFM A5 relay K1 (15–16) → 7K1 'Release burner' (Q0.6) → Pilz KN1 53/54 → X100 1/2 (sheet 14). If everything else is OK, check the KFM unit A5 and its fault lamp XLF, then press 'ACK Safety Thermostat'.", { fail: "the burner safety chain is open" }),
      step("No Weishaupt burner failure", b(V.W_Failure) == null ? null : b(V.W_Failure) === 0, "DB257.DBX74.0",
        "Check the Weishaupt burner manager display for the fault code. The touch screen never shows this fault (blocked in the PLC program).", { fail: "the Weishaupt burner has a failure" })
    ];
    var outputs = [
      step("Release burner (7K1)", b(V.Q0_6) == null ? null : b(V.Q0_6) === 1, "Q0.6", "On whenever there is no emergency stop.", { info: true }),
      step("Burner voltage (8K1)", b(V.Q0_7) == null ? null : b(V.Q0_7) === 1, "Q0.7", "Contactor 8K1 via Pilz KN1 13/14.", { info: true }),
      step("Burner start (16K1)", b(V.Q1_7) == null ? null : b(V.Q1_7) === 1, "Q1.7", "X100 7/12 to the burner.", { info: true })
    ];
    var bypassed = [
      step("T 1008.10 high", null, "DB250.DBX5.1", "Bypassed in the PLC program: does not stop the burner.", { info: true, value: anaTxt("T1008_10") }),
      step("T 1008.20 high", null, "DB250.DBX27.1", "Bypassed in the PLC program: does not stop the burner.", { info: true, value: anaTxt("T1008_20") }),
      step("Burner Block (temp above setpoint + 20 °C)", null, "FB255", "Bypassed in the PLC program: does not stop the burner.", { info: true })
    ];
    return { plc: plc, result: result, burner: burner, outputs: outputs, bypassed: bypassed, estop: estop };
  }

  function verdict(c) {
    var running = b(V.B_StatusOn) === 1;
    if (mode === "down") return { cls: "warn", text: "No live data", sub: "Waiting for the PLC connection." };
    if (running) return { cls: "ok", text: "Burner running", sub: "Flame " + fmt(V.B_FlamePct, 0) + " %, TIC 1008.51 " + anaTxt("T1008_51") + "." };
    var first = c.plc.concat(c.burner).filter(function (s) { return s.ok === false; })[0];
    if (first) {
      var sub = "Go and check: " + first.where;
      if (first.name.indexOf("Weishaupt safety chain") === 0 && !c.estop && b(V.Q0_6) === 1)
        sub = "Likely cause: the safety temperature limiter (KFM A5) has tripped. Check its fault lamp XLF (sheet 14), then press 'ACK Safety Thermostat' on the panel.";
      return { cls: "bad", text: "Burner cannot start: " + (first.fail || first.name.toLowerCase()), sub: sub };
    }
    return { cls: "warn", text: "All PLC start conditions are made, but the burner is not running", sub: "Check the Weishaupt burner manager." };
  }

  function feedChain() {
    return [
      step("LZA 1008.11 level alarm clear", b(V.LZA1008_11) == null ? null : b(V.LZA1008_11) === 0, "DB254.DBX0.0", "XLEX 20/21 → XA20 → K21 → I1.0 (sheet 25)."),
      step("LSA 1008.10 level alarm clear", b(V.LSA1008_10) == null ? null : b(V.LSA1008_10) === 0, "DB254.DBX0.1", "XLEX 22/23 → XA21 → K22 → I1.1 (sheet 25). Also sends the GSM alarm."),
      step("T 1008.10 not high-high", b(V.T1008_10_HH) == null ? null : b(V.T1008_10_HH) === 0, "DB250.DBX5.0", "TISA 1008.10 at " + anaTxt("T1008_10") + ", wiring " + A.T1008_10.wiring + ". Also sends the GSM alarm."),
      step("T 1008.20 not high-high", b(V.T1008_20_HH) == null ? null : b(V.T1008_20_HH) === 0, "DB250.DBX27.0", "TISA 1008.20 at " + anaTxt("T1008_20") + ", wiring " + A.T1008_20.wiring + ".")
    ];
  }


  // ----- Lines 1 & 2 (TO-CV4 / TO-CV5) -----
  // Program synoptic bits (DB251) + operating manual (Meinken 2020): a line opens when TIA 1008.50 is
  // reached and PISA 1008.16/26 has the required vacuum; too much differential pressure closes the valve
  // and switches it to Manual CLOSE until the flame arrester is cleaned and HR 1008.10/20 is pressed.
  function lineSteps(n) {
    var cv = n === 1 ? "TO_CV4" : "TO_CV5", syn = n === 1 ? V.S_CV4 : V.S_CV5;
    var vac = n === 1 ? "PISA 1008.16" : "PISA 1008.26", dp = n === 1 ? "PDISA 1008.12" : "PDISA 1008.22";
    var fa = n === 1 ? "TO-FA1a / TO-FA1b" : "TO-FA2a / TO-FA2b", hr = n === 1 ? "HR 1008.10" : "HR 1008.20", rel = n === 1 ? "I2_2" : "I2_3";
    var pv = n === 1 ? "P1008_16" : "P1008_26", pd = n === 1 ? "P1008_12" : "P1008_22";
    var way = b(n === 1 ? V.V_WayCV4 : V.V_WayCV5);
    var openSw = b(V[n === 1 ? "I0_4" : "I0_6"]), closedSw = b(V[n === 1 ? "I0_5" : "I0_7"]);
    var sb = function (i) { return bit(syn, i); };
    var man = b(V[cv + "_M"]), affected = sb(7);
    return [
      step("Line " + n + " selected", way == null ? null : way === 1, "DB700.DBX0." + (n === 1 ? 4 : 5),
        "Line " + n + " must be selected on the TO-CV4/5 screen. Both lines may run together, or one alone while the other is in maintenance."),
      step("Burner on", sb(0) == null ? null : sb(0) === 1, "synoptic I0", "The line only opens with the burner commanded on and running."),
      step("Furnace temperature reached", sb(6) == null ? null : sb(6) === 1, "synoptic I6",
        "The manual says the line opens once TIA 1008.50 has reached temperature (TIA 1008.50 = " + anaTxt("T1008_50") + "; TIC 1008.51 = " + anaTxt("T1008_51") + ")."),
      step("Vacuum available at " + vac, sb(1) == null ? null : sb(1) === 1, "synoptic I1",
        vac + " = " + anaTxt(pv) + ". The vacuum comes from the steam ejector: check motive steam pressure PICA 1016.15 (" + anaTxt("P1016_15") + ") and steam valve ST-CV1."),
      step("Differential pressure OK (" + dp + ")", affected == null ? null : affected === 0, "synoptic I7 / I4",
        dp + " = " + anaTxt(pd) + ". If the differential pressure gets too high the valve closes and goes to Manual CLOSE. Clean flame arresters " + fa + ", then press local pushbutton " + hr + " at " + (n === 1 ? "TO-CV4" : "TO-CV5") + " (input " + rel.replace("_", ".") + ") to release the line again."),
      step("Not held in Manual CLOSE", man == null ? null : !(man === 1 && openSw !== 1), "DB251 manual bit",
        man === 1 && openSw !== 1 ? "The valve is in Manual and closed. After a differential-pressure trip it stays in Manual CLOSE until released with " + hr + " at " + fa + "." :
        (man === 1 ? "The valve is in Manual but open." : "Valve " + (n === 1 ? "TO-CV4" : "TO-CV5") + " is in Automatic.")),
      step("LZA 1008.11 overfill protection clear", b(V.LZA1008_11) == null ? null : b(V.LZA1008_11) === 0, "DB254.DBX0.0",
        "When LZA 1008.11 trips, the burner shuts off and TO-CV4 and TO-CV5 both close."),
      step("Valve position", (openSw == null || closedSw == null) ? null : openSw === 1 && closedSw === 0, n === 1 ? "I0.4 / I0.5" : "I0.6 / I0.7",
        openSw === 1 && closedSw === 0 ? "Open." : (closedSw === 1 && openSw === 0 ? "Closed." : "No clear position: check limit switches " + (n === 1 ? "G01008.10 / .11 (XLEX 12–15)" : "G01008.20 / .21 (XLEX 16–19)") + "."), { info: true })
    ];
  }


  // Operating manual summary (Meinken Engineering, "Leitsystem der Thermischen Nachverbrennung", 30.11.2020)
  var HOWTO = [
    ["Process flow (P&ID 7016a-11-A1)", "Process gases arrive on TO-Line I and II into vessel TO-R1, which collects condensate (level LISA 1008.01, overfill switches LSA 1008.10 at 80 % and LZA 1008.11 at 85 %, pressure PISA 1008.10/20, safety valve TO-ZSV1). From TO-R1 the gas goes to the furnace on TO-Line 1 (TO-CV4, flame arresters TO-FA1a at the valve and TO-FA1b at the furnace) and TO-Line 2 (TO-CV5, TO-FA2a and TO-FA2b), entering the furnace at nozzles N1 and N3. Emergency routes to atmosphere: Line A (TO-CV2, TO-FA3a, TISA 1008.10) and Line B (TO-CV3, TO-FA3b, TISA 1008.20). Condensate is pumped by TO-P1a/b through TO-P1a-CV1/TO-P1b-CV1; LZA on the condensate tank stops the pumps. Furnace TO-H1 has natural-gas burner TO-B1 and air dampers TO-O2-CV1–5; the stack has TICA 1008.52, the safety thermostat sensor TS 1008.53 (−10/600 °C) and oxygen QIA 1008.51. Motive steam: steam supply → PISA 1016.12 → ST-CV1 → PICA 1016.15 → steam ejector."],
    ["Vessel TO-R1", "Shows the level in TO-R1. TO-CV2 and TO-CV3 open the routes to atmosphere; their temperatures are TISA 1008.10 and TISA 1008.20. A high-high on TISA 1008.10 or 1008.20, or overfill protection LSA 1008.10, shuts down the upstream process. Overfill protection LZA 1008.11 also shuts the burner off and closes the process gas valves TO-CV4 and TO-CV5."],
    ["Process gas valves TO-CV4 and TO-CV5", "Ball valves, normally in Automatic. If the differential pressure in a route gets too high, its valve closes and goes to Manual CLOSE. After the flame arrester is cleaned, release the route with the local pushbutton HR 1008.10 (Line 1, at TO-CV4; flame arresters TO-FA1a/b) or HR 1008.20 (Line 2, at TO-CV5; flame arresters TO-FA2a/b). These pushbuttons are PLC inputs I2.2 and I2.3."],
    ["Lines 1 and 2", "When TIA 1008.50 has reached temperature and there is enough vacuum at PISA 1008.16 or PISA 1008.26, TO-CV4 or TO-CV5 opens. The lines can run separately (maintenance on one while the other runs) or together."],
    ["Air dampers and burner", "The four air dampers TO-O2-CV1 to CV4 around the furnace are controlled on TICA 1008.52. Damper TO-O2-CV5 under the furnace is controlled with the burner on TIC 1008.51. If the safety thermostat trips, the burner goes to fault and the indication flashes: acknowledge with ACK Safety Thermostat."],
    ["Motive steam (ST-CV1)", "The vacuum that draws the gases into the furnace comes from a steam ejector. Steam valve ST-CV1 controls the motive steam pressure on PICA 1016.15. No steam pressure means no vacuum, so the lines cannot open."],
    ["Alarm limits", "Every measurement has four alarm limits (LowLow, Low, High, HighHigh) plus switching values, set on the panel by touching the measured value. This app only shows them."],
    ["Messages and trends on the panel", "The panel keeps up to 1,500 messages and a trend per measurement (100,000 values at 15 s, about 17 days) on its SD card, oldest overwritten first. Only remove the SD card after Shutdown Runtime. After a power failure the archive may need Reset Archives (press it, then touch the logo while it flashes)."],
    ["Switching on and off", "Main switch Q1 starts the panel. To switch off: System → Shutdown Runtime, then main switch Q1."]
  ].map(function (h) { return '<div class="steps"><div class="steps-title">' + h[0] + '</div><div class="step info" style="display:block"><div class="where" style="color:var(--text);font-size:14px">' + h[1] + '</div></div></div>'; }).join("") +
    '<p class="muted">Source: Meinken Engineering operating manual, 30 Nov 2020 (German original and English copy). The manual describes a 19-inch panel PC; the site has the 6-inch TP277, but the process description is the same.</p>';

  // ---------- rendering ----------
  function stepHtml(s) {
    var cls = s.info ? "info" : (s.ok === true ? "ok" : (s.ok === false ? "bad" : "info"));
    if (s.info && s.ok === true) cls = "ok";
    var ico = cls === "ok" ? "✓" : (cls === "bad" ? "✕" : (s.ok === null && !s.info ? "?" : "–"));
    return '<div class="step ' + cls + '"><div class="ico">' + ico + '</div><div class="name">' + esc(s.name) +
      (s.value ? ' <span class="pill off">' + esc(s.value) + '</span>' : '') +
      '</div><div class="addr">' + esc(s.addr) + '</div><div class="where">' + esc(s.where) + '</div></div>';
  }
  function stepsBlock(title, arr) { return '<div class="steps"><div class="steps-title">' + esc(title) + '</div>' + arr.map(stepHtml).join("") + '</div>'; }

  function render() {
    var alarms = (mode === "down") ? [] : activeAlarms();
    trackAlarms(alarms);
    prevTexts = {}; Object.keys(lastAlarmTexts).forEach(function (k) { prevTexts[k] = lastAlarmTexts[k]; });
    window.PANEL.update(V, { V: V, mode: mode, alarms: alarms, history: history, plcIp: plcIp, readerUrl: readerUrl, ts: lastTs, error: lastErr });
    renderSynModal();
    renderOverview();
    renderAlarms(alarms);
    if (admin) renderFault();
  }

  function renderSynModal() {
    if ($("synModal").hidden) return;
    var html = '<div class="tbl-wrap" style="margin:12px"><table><tr><th>Bit</th><th>Condition</th><th>State</th></tr>';
    T.SYNOPTICS.burner.forEach(function (s) {
      var v = s.bit < 8 ? bit(V.B_SynHi, s.bit) : bit(V.B_SynLo, s.bit - 8);
      var badNow = s.bad != null ? v === s.bad : v === 0;
      if (s.bypassed) badNow = false;
      html += '<tr class="' + (badNow && v != null ? "abn" : "") + '"><td class="mono">I' + s.bit + '</td><td>' + esc(s.text) + '</td><td><span class="lamp ' + (v === 1 ? (s.bad ? "alert" : "on") : "") + '"></span> ' + (v == null ? "?" : v) + '</td></tr>';
    });
    $("synBody").innerHTML = html + '</table></div>';
  }

  // ----- Overview -----
  function meter(id) {
    var a = A[id], v = V[id];
    var pct = (typeof v === "number") ? Math.max(0, Math.min(100, (v - a.min) / (a.max - a.min) * 100)) : 0;
    var flag = "", cls = "";
    if (b(V[id + "_HH"])) { flag = '<span class="flag hh">HH</span>'; cls = "alarm"; }
    else if (b(V[id + "_H"])) { flag = '<span class="flag h">H</span>'; cls = "warn"; }
    else if (b(V[id + "_LL"])) { flag = '<span class="flag ll">LL</span>'; cls = "alarm"; }
    else if (b(V[id + "_L"])) { flag = '<span class="flag l">L</span>'; cls = "warn"; }
    return '<div class="meter ' + cls + '"><div class="meter-top"><span><span class="tag">' + esc(a.tag) + '</span>' + flag + '</span><span class="num">' +
      fmt(v, a.max > 1000 ? 0 : 1) + (a.unit ? " " + a.unit : "") + '</span></div><div class="meter-bar"><span style="width:' + pct.toFixed(1) + '%"></span></div></div>';
  }
  function pill(state, okText, badText, invert) {
    if (state == null) return '<span class="pill off">?</span>';
    var good = invert ? state === 0 : state === 1;
    return '<span class="pill ' + (good ? "ok" : "bad") + '">' + (good ? okText : badText) + '</span>';
  }
  function onOff(state) { return state == null ? '<span class="pill off">?</span>' : (state === 1 ? '<span class="pill ok">ON</span>' : '<span class="pill off">OFF</span>'); }
  function valvePos(o, c) {
    o = b(V[o]); c = b(V[c]);
    if (o == null || c == null) return '<span class="pill off">?</span>';
    if (o === 1 && c === 0) return '<span class="pill ok">OPEN</span>';
    if (o === 0 && c === 1) return '<span class="pill off">CLOSED</span>';
    if (o === 1 && c === 1) return '<span class="pill bad">BOTH SWITCHES</span>';
    return '<span class="pill warn">MID / NO SIGNAL</span>';
  }
  function kv(k, v) { return '<div class="kv"><span>' + k + '</span>' + v + '</div>'; }
  function renderOverview() {
    var h = "";
    h += '<div class="card"><h3>Burner TO-H1</h3>' +
      kv("Burner", onOff(b(V.B_StatusOn))) + kv("Flame", '<b>' + fmt(V.B_FlamePct, 0) + ' %</b>') + kv("Power", '<b>' + fmt(V.B_PowerPct, 0) + ' %</b>') +
      kv("Setpoint", '<b>' + (V.B_Setpoint == null ? "---" : V.B_Setpoint) + ' °C</b>') +
      meter("T1008_51") + meter("T1008_50") + meter("T1008_52") + '</div>';
    h += '<div class="card"><h3>Safety</h3>' +
      kv("Emergency stop", pill(b(V.V_EStop), "CLEAR", "ACTIVE", true)) +
      kv("Weishaupt safety chain", pill(b(V.W_SafetyChain), "CLOSED", "OPEN")) +
      kv("Safety thermostat", pill(b(V.V_FailKFM), "OK", "FAULT", true)) +
      kv("Burner supply (F1)", pill(b(V.I1_5), "ON", "TRIPPED")) +
      kv("24 V supplies (F8–F12)", pill(b(V.I1_6), "ON", "TRIPPED")) +
      kv("Burner comms", pill(b(V.V_FailDP), "OK", "FAULT", true)) +
      kv("Weishaupt failure", pill(b(V.W_Failure), "NONE", "FAILURE", true)) +
      kv("Feed release (Q1.4)", onOff(b(V.Q1_4))) + '</div>';
    h += '<div class="card"><h3>Temperatures</h3>' + ["T1008_10", "T1008_20", "T1008_15", "T1008_25"].map(meter).join("") + '</div>';
    h += '<div class="card"><h3>Pressures</h3>' + ["P1008_10", "P1008_20", "P1008_16", "P1008_26", "P1008_12", "P1008_22"].map(meter).join("") + '</div>';
    h += '<div class="card"><h3>Level, gas &amp; supply</h3>' + ["L1008_01", "Q1008_51", "P1016_15", "P1016_12"].map(meter).join("") +
      kv("LZA 1008.11", pill(b(V.LZA1008_11), "OK", "ALARM", true)) + kv("LSA 1008.10", pill(b(V.LSA1008_10), "OK", "ALARM", true)) +
      kv("Condensate tank", pill(b(V.LZA9101_01), "OK", "OVERFULL", true)) + '</div>';
    h += '<div class="card"><h3>Valves &amp; pumps</h3>' +
      kv("TO-CV2", valvePos("I0_0", "I0_1")) + kv("TO-CV3", valvePos("I0_2", "I0_3")) +
      kv("TO-CV4" + (b(V.V_WayCV4) ? " (way selected)" : ""), valvePos("I0_4", "I0_5")) +
      kv("TO-CV5" + (b(V.V_WayCV5) ? " (way selected)" : ""), valvePos("I0_6", "I0_7")) +
      kv("Pump TO-P1a", onOff(b(V.I1_2))) + kv("Pump TO-P1b", onOff(b(V.I1_3))) + '</div>';
    $("ovCards").innerHTML = h;
  }

  // ----- Alarms -----
  function renderAlarms(list) {
    var badge = $("alarmBadge");
    badge.hidden = list.length === 0; badge.textContent = list.length;
    $("activeAlarms").innerHTML = list.length ? list.map(function (a) {
      return '<div class="alarm come ' + a.sev + '"><span class="sev"></span><span class="time">' + esc(timeStr(alarmState[a.id])) + '</span><span class="txt">' + esc(a.text) + '</span></div>';
    }).join("") : '<div class="empty">No active alarms</div>';
    $("alarmHist").innerHTML = history.length ? history.slice(0, 100).map(function (h) {
      return '<div class="alarm ' + h.ev + ' ' + (h.sev || "") + '"><span class="sev" style="' + (h.ev === "go" ? "background:#5c6876" : "") + '"></span><span class="time">' + esc(timeStr(h.t)) + '</span><span class="txt">' + esc(h.text) + '</span></div>';
    }).join("") : '<div class="empty">No alarm history yet</div>';
  }

  // ----- Fault finding -----
  function renderFault() {
    var c = startChain(), vd = verdict(c);
    $("verdict").className = "verdict " + vd.cls;
    $("verdict").innerHTML = esc(vd.text) + '<small>' + esc(vd.sub) + '</small>';
    $("sub-start").innerHTML =
      stepsBlock("1. PLC start conditions (in order)", c.plc.concat([c.result])) +
      stepsBlock("2. Burner side", c.burner) +
      stepsBlock("3. Outputs to the burner", c.outputs) +
      stepsBlock("Bypassed in program (no effect on start)", c.bypassed);

    var estop = c.estop, chain = b(V.W_SafetyChain);
    var kfmGuess = (!estop && b(V.Q0_6) === 1 && chain === 0);
    $("sub-chain").innerHTML = '<p class="muted">This part is hardwired and the PLC cannot see each contact. The app works out the likely cause from what it can see.</p>' +
      stepsBlock("Hardwired burner release chain", [
        step("Emergency stop buttons SN1, SN2, SN3 → Pilz KN1", estop ? false : (V.I1_4 == null ? null : true), "I1.4", "XN 1–4, 5–8, 9–12. Sheets 18–19. Pilz supply breaker F15 (2 A); reset via S1 on XT1 3/4."),
        step("Safety temperature limiter KFM A5 not tripped", kfmGuess ? false : (chain === 1 ? true : null), "not readable",
          "PT100 0–600 °C 'Excess temperature tube furnace' on XLEX 1/2/3. Fault lamp XLF. Reset from the panel (Q1.3 → 12K1 → A5 terminals 7/8). Sheet 14." + (kfmGuess ? " LIKELY TRIPPED: release relay is on and there is no E-stop, but the safety chain is open." : "")),
        step("Release burner relay 7K1 on", b(V.Q0_6) == null ? null : b(V.Q0_6) === 1, "Q0.6", "Sheet 20 / 14."),
        step("Pilz KN1 contact 53/54 closed", estop ? false : (V.I1_4 == null ? null : true), "via KN1", "Opens on any emergency stop. Sheet 14."),
        step("Chain closed at the burner (X100 1/2)", chain == null ? null : chain === 1, "DB257.DBX70.0", "Read back from the Weishaupt burner manager.")
      ]) +
      stepsBlock("Burner power and start", [
        step("Burner supply breaker F1", b(V.I1_5) == null ? null : b(V.I1_5) === 1, "I1.5", "Sheet 10 / 26."),
        step("Burner voltage contactor 8K1", b(V.Q0_7) == null ? null : b(V.Q0_7) === 1, "Q0.7", "Via Pilz KN1 13/14; 8K1 13/14 → X100 3/8."),
        step("Burner start relay 16K1", b(V.Q1_7) == null ? null : b(V.Q1_7) === 1, "Q1.7", "X100 7/12."),
        step("E-stop signal to external (KN1 63/64)", estop ? false : (V.I1_4 == null ? null : true), "X100 4/9", "Sheet 22.")
      ]);

    $("sub-lines").innerHTML = '<p class="muted">Why is TO-CV4 or TO-CV5 closed? Built from the PLC program and the Meinken operating manual (2020). Raw synoptic bits: confirm their meaning once connected live.</p>' +
      stepsBlock("Line 1: TO-CV4", lineSteps(1)) + stepsBlock("Line 2: TO-CV5", lineSteps(2));


    $("sub-howto").innerHTML = HOWTO;
    var f = feedChain();
    $("sub-feed").innerHTML = stepsBlock("Feed release to the external installation", f.concat([
      step("Enable feed output (13K1)", b(V.Q1_4) == null ? null : b(V.Q1_4) === 1, "Q1.4", "Result of the conditions above.")
    ]));

    // valves & pumps
    var vrows = [
      ["TO-CV2", "Q0_0", "I0_0", "I0_1", "G01008.30 / .31 on XLEX 4–7, fuse 1F1"],
      ["TO-CV3", "Q0_1", "I0_2", "I0_3", "G01008.40 / .41 on XLEX 8–11, fuse 2F1 (open switch crossed out on drawing)"],
      ["TO-CV4", "Q0_4", "I0_4", "I0_5", "G01008.10 / .11 on XLEX 12–15, fuse 5F1"],
      ["TO-CV5", "Q0_5", "I0_6", "I0_7", "G01008.20 / .21 on XLEX 16–19, fuse 6F1"],
      ["TO-P1a-CV1", "Q0_2", null, null, "No limit switches, fuse 3F1"],
      ["TO-P1b-CV1", "Q0_3", null, null, "No limit switches, fuse 4F1"]
    ];
    var vh = '<div class="tbl-wrap"><table class="stack"><tr><th>Valve</th><th>Solenoid</th><th>Position</th><th>Where</th></tr>';
    vrows.forEach(function (r) {
      vh += '<tr><td><b>' + r[0] + '</b></td><td>' + onOff(b(V[r[1]])) + ' <span class="muted">' + r[1].replace("_", ".") + '</span></td><td>' +
        (r[2] ? valvePos(r[2], r[3]) : '<span class="pill off">no feedback</span>') + '</td><td class="muted">' + esc(r[4]) + '</td></tr>';
    });
    vh += '</table></div>';
    var prows = [["TO-P1a", "Q1_0", "I1_2", "9K1 via Pilz KN1 23/24 and motor breaker 9Q1"], ["TO-P1b", "Q1_1", "I1_3", "10K1 via Pilz KN1 33/34 and motor breaker 10Q1"]];
    vh += '<div class="tbl-wrap"><table class="stack"><tr><th>Pump</th><th>Command</th><th>Running</th><th>If commanded but not running, check</th></tr>';
    prows.forEach(function (r) {
      var cmd = b(V[r[1]]), run = b(V[r[2]]);
      vh += '<tr class="' + (cmd === 1 && run === 0 ? "abn" : "") + '"><td><b>' + r[0] + '</b></td><td>' + onOff(cmd) + '</td><td>' + onOff(run) + '</td><td class="muted">' + esc(r[3]) + '</td></tr>';
    });
    vh += '</table></div>';

    // Valve faults (FC54 "SUB_Valve_Pos": end-position monitoring, 10 s run time)
    var vf = [
      { n: "TO-CV2", id: "TO_CV2", out: "Q0_0", o: "I0_0", c: "I0_1", relay: "1K1", fuse: "1F1", sol: "XA2 11/1", sw: "G01008.30 (open) / G01008.31 (closed)", term: "XLEX 4/5 and 6/7", bar: "XA12 → K13 and XA13 → K14", role: "Line A, emergency route to atmosphere (flame arrester TO-FA3a). In automatic it opens only when TO-CV4 and TO-CV5 have both been closed for 10 s, or a line pressure switch (PISA 1008.10/20) picks up." },
      { n: "TO-CV3", id: "TO_CV3", out: "Q0_1", o: "I0_2", c: "I0_3", relay: "2K1", fuse: "2F1", sol: "XA2 12/2", sw: "G01008.40 (open, crossed out on the drawing) / G01008.41 (closed)", term: "XLEX 8/9 and 10/11", bar: "XA14 → K15 and XA15 → K16", role: "Line B, emergency route to atmosphere (flame arrester TO-FA3b). Opens in automatic together with TO-CV2. Its network is not legible in the program printout; assumed to work like TO-CV2." },
      { n: "TO-CV4", id: "TO_CV4", out: "Q0_4", o: "I0_4", c: "I0_5", relay: "5K1", fuse: "5F1", sol: "XA2 15/5", sw: "G01008.10 (open) / G01008.11 (closed)", term: "XLEX 12/13 and 14/15", bar: "XA16 → K17 and XA17 → K18", role: "Line 1 process gas valve to the furnace." },
      { n: "TO-CV5", id: "TO_CV5", out: "Q0_5", o: "I0_6", c: "I0_7", relay: "6K1", fuse: "6F1", sol: "XA2 16/6", sw: "G01008.20 (open) / G01008.21 (closed)", term: "XLEX 16/17 and 18/19", bar: "XA18 → K19 and XA19 → K20", role: "Line 2 process gas valve to the furnace." }
    ];
    vh += '<div class="steps"><div class="steps-title">Valve faults ("TO-CVx Fault" on the panel)</div><div class="step info" style="display:block"><div class="where" style="color:var(--text);font-size:14px">' +
      'The PLC drives each valve through one output and watches its open and closed limit switches. It raises the fault when: ' +
      '<b>(1)</b> told to open and the open switch is not made within <b>10 s</b>; <b>(2)</b> told to close and the closed switch is not made within <b>10 s</b>; or <b>(3)</b> both switches are on at the same time (immediately, nearly always a limit-switch or cam problem). ' +
      'On a fault the PLC switches the output off, puts the valve in <b>Manual</b> and drops the open command. <b>ACK</b> on the panel clears it only if the cause has gone, otherwise it comes straight back. ' +
      'Quick test at the cabinet: the PLC output LED, the relay LED and the two limit-switch input LEDs must agree, and exactly one limit-switch LED should be on.</div></div></div>';
    vf.forEach(function (x) {
      var f = b(V[x.id + "_F"]), m = b(V[x.id + "_M"]), cmd = b(V[x.out]), o = b(V[x.o]), c = b(V[x.c]);
      var both = o === 1 && c === 1, none = o === 0 && c === 0;
      var base = T.VALVES.filter(function (v) { return v.id === x.id; })[0].base;
      var arr = [
        step(x.n + " fault", f == null ? null : f === 0, "DB251.DBX" + base + ".1", f === 1 ? "Fault latched: valve forced off and switched to Manual." : "No fault.", { fail: "Fault latched: valve forced off and switched to Manual." }),
        step("Mode", m == null ? null : m === 0, "DB251.DBX" + (base + 2) + ".0", m === 1 ? "Manual: the valve does not follow the automatic logic until switched back on the panel." : "Automatic.", { info: true }),
        step("Command (PLC output → relay " + x.relay + ")", cmd == null ? null : true, x.out.replace("_", "."), cmd === 1 ? "Output on: relay " + x.relay + " LED should be lit and the solenoid gets 24 V at " + x.sol + "." : "Output off: relay " + x.relay + " LED should be dark.", { info: true }),
        step("Limit switches", (o == null || c == null) ? null : !(both || (none && f === 1)), x.o.replace("_", ".") + " / " + x.c.replace("_", "."),
          both ? "BOTH switches on: check the switch box and cam (" + x.sw + ")." :
          (o === 1 ? "Reports open." : (c === 1 ? "Reports closed." : "Neither switch on: valve between positions, or a switch/wiring fault.")) +
          (cmd === 1 && o === 0 ? " Commanded open but not open." : "") + (cmd === 0 && c === 0 ? " Commanded closed but not closed." : ""))
      ];
      vh += stepsBlock(x.n + " · " + x.role, arr);
      vh += '<div class="muted" style="margin:-6px 0 14px 4px">If it trips: watch the valve stroke while someone watches the LEDs. ' +
        '<b>Valve does not move or moves slowly</b> → instrument air to the actuator, solenoid coil (24 V at ' + esc(x.sol) + ' when the output is on), relay ' + x.relay + ', fuse ' + x.fuse + '. ' +
        '<b>Valve moves but the input LED does not follow</b> → limit switches ' + esc(x.sw) + ' (cam position, loose switch, water in the box), terminals ' + esc(x.term) + ', Ex barriers ' + esc(x.bar) + ' (their LEDs should follow the switches).</div>';
    });

    // Cabinet relay & fuse rail (photo 11 Dec 2026)
    var relays = [
      ["1K1", "Q0.0", "Valve TO-CV2 solenoid (fuse 1F1)"], ["2K1", "Q0.1", "Valve TO-CV3 solenoid (fuse 2F1)"],
      ["3K1", "Q0.2", "Valve TO-P1a-CV1 solenoid (fuse 3F1)"], ["4K1", "Q0.3", "Valve TO-P1b-CV1 solenoid (fuse 4F1)"],
      ["5K1", "Q0.4", "Valve TO-CV4 solenoid (fuse 5F1)"], ["6K1", "Q0.5", "Valve TO-CV5 solenoid (fuse 6F1)"],
      ["7K1", "Q0.6", "Release burner (hardwired release chain)"],
      ["8K1", "Q0.7", "Contactor: burner voltage (via Pilz KN1 13/14, X100 3/8)"],
      ["9K1", "Q1.0", "Contactor: pump TO-P1a (via KN1 23/24, motor breaker 9Q1); running feedback I1.2"],
      ["10K1", "Q1.1", "Contactor: pump TO-P1b (via KN1 33/34, motor breaker 10Q1); running feedback I1.3"],
      ["11K1", "Q1.2", "Horn H64"], ["12K1", "Q1.3", "Reset safety temperature limiter (KFM A5 7/8)"],
      ["13K1", "Q1.4", "Enable feed to the external installation"], ["14K1", "Q1.5", "Spare (X100 5/10)"],
      ["15K1", "Q1.6", "GSM alarm modem"], ["16K1", "Q1.7", "Burner start (X100 7/12)"]
    ];
    vh += '<div class="steps"><div class="steps-title">Cabinet: relay rail (left to right)</div><div class="step info" style="display:block"><div class="where" style="color:var(--text);font-size:14px">' +
      'Plug-in 24 V DC interface relays <b>1K1–7K1</b> (yellow LED = coil on), then ABB contactors <b>8K1, 9K1, 10K1</b> (AF09Z-30-10-21, 24–60 V coil), then relays <b>11K1–16K1</b>. ' +
      'Each one is driven by a PLC output: if the PLC output LED is on but the relay LED is off, check the wire between them and the relay; if the relay LED is on but the device does not work, check the relay contact, its fuse and the field wiring.</div></div></div>';
    vh += '<div class="tbl-wrap"><table class="stack"><tr><th>Relay</th><th>PLC output</th><th>State</th><th>Switches</th></tr>';
    relays.forEach(function (r) {
      vh += '<tr><td><b>' + r[0] + '</b></td><td class="mono">' + r[1] + '</td><td>' + onOff(b(V["Q" + r[1].slice(1).replace(".", "_")])) + '</td><td class="muted">' + esc(r[2]) + '</td></tr>';
    });
    vh += '</table></div>';
    vh += '<div class="steps"><div class="steps-title">Cabinet: rail below the relays</div><div class="step info" style="display:block"><div class="where" style="color:var(--text);font-size:14px">' +
      '<b>XT1</b> terminals 1–5 (E-stop reset pushbutton S1 is on XT1 3/4). Fuse terminals, left to right: <b>1F1–6F1</b> for the valve solenoids (1F1 TO-CV2, 2F1 TO-CV3, 3F1 TO-P1a-CV1, 4F1 TO-P1b-CV1, 5F1 TO-CV4, 6F1 TO-CV5), ' +
      '<b>F13</b> oxygen analyser QIA 1008.51, <b>F14.1</b> furnace temperature TIA 1008.50 loop, <b>F14.2</b> stack temperature TICA 1008.52 loop. ' +
      'A valve that will not move with its relay LED on: check its fuse first. On the right is a Finder 60.13 relay (24 V DC coil); its function is not on the drawings we have, so check its label.</div></div></div>';

    $("sub-valves").innerHTML = vh;

    // synoptic words
    var sh = "";
    var bur = '<div class="tbl-wrap"><table><tr><th colspan="3">Burner TO-H1 · DB256.DBW8</th></tr>';
    T.SYNOPTICS.burner.forEach(function (s) {
      var v = s.bit < 8 ? bit(V.B_SynHi, s.bit) : bit(V.B_SynLo, s.bit - 8);
      bur += '<tr><td class="mono">I' + s.bit + '</td><td>' + esc(s.text) + '</td><td><span class="lamp ' + (v === 1 ? (s.bad ? "alert" : "on") : "") + '"></span> ' + (v == null ? "?" : v) + '</td></tr>';
    });
    sh += bur + '</table></div>';
    [["S_CV4", "TO-CV4 · DB251.DBW488"], ["S_CV5", "TO-CV5 · DB251.DBW502"], ["S_CV2", "TO-CV2 · DB251.DBW460"], ["S_CV3", "TO-CV3 · DB251.DBW474"], ["S_P1a", "TO-P1a/b · DB251.DBW24"], ["S_STCV1", "ST-CV1 · DB251.DBW544"]].forEach(function (u) {
      var t = '<div class="tbl-wrap"><table><tr><th colspan="3">' + u[1] + '</th></tr>';
      T.SYNOPTICS[u[0]].forEach(function (txt, i) {
        var v = bit(V[u[0]], i);
        t += '<tr><td class="mono">I' + i + '</td><td>' + esc(txt) + '</td><td><span class="lamp ' + (v === 1 ? "on" : "") + '"></span> ' + (v == null ? "?" : v) + '</td></tr>';
      });
      sh += t + '</table></div>';
    });
    $("sub-synoptic").innerHTML = '<p class="muted">Raw signals, as the PLC packs them. 1 means the signal is on; for alarms (red) that is bad.</p>' + sh;

    // I/O
    function ioTable(title, list) {
      var t = '<div class="tbl-wrap"><table class="stack"><tr><th>Addr</th><th>State</th><th>Signal</th><th>Device</th><th>Terminals</th><th>Sheet</th></tr>';
      list.forEach(function (p) {
        var v = b(V[p.id]);
        var abn = p.normal != null && v != null && v !== p.normal;
        t += '<tr class="' + (abn ? "abn" : "") + '"><td class="mono">' + p.addr + '</td><td><span class="lamp ' + (v === 1 ? (abn ? "alert" : "on") : "") + '"></span> ' + (v == null ? "?" : v) +
          '</td><td>' + esc(p.signal) + (p.note ? '<br><span class="muted">' + esc(p.note) + '</span>' : '') + '</td><td class="muted">' + esc(p.device || "") +
          (p.barrier ? '<br>' + esc(p.barrier) : '') + '</td><td class="mono">' + esc(p.term || "") + '</td><td>' + esc(p.sheet || "") + '</td></tr>';
      });
      return '<h2>' + title + '</h2>' + t + '</table></div>';
    }
    $("sub-io").innerHTML = ioTable("Digital inputs", T.INPUTS) + ioTable("Digital outputs", T.OUTPUTS);

    // analog
    var ah = '<div class="tbl-wrap"><table class="stack"><tr><th>Tag</th><th>Value</th><th>Alarms</th><th>Address</th><th>Input</th><th>Wiring (sheet)</th></tr>';
    T.ANALOGS.forEach(function (a) {
      var fl = ["HH", "H", "L", "LL"].filter(function (k) { return b(V[a.id + "_" + k]) === 1; }).join(" ");
      ah += '<tr class="' + (fl ? "abn" : "") + '"><td><b>' + esc(a.tag) + '</b><br><span class="muted">' + esc(a.desc) + ' · ' + a.min + '–' + a.max + (a.unit ? " " + a.unit : "") + '</span></td><td class="mono">' +
        fmt(V[a.id], 2) + '</td><td>' + (fl || '<span class="muted">–</span>') + '</td><td class="mono">DB250.DBD' + a.off + '<br>DBX' + (a.off + 5) + '.0–.3</td><td class="mono">' + a.input +
        '</td><td class="muted">' + esc(a.wiring) + (a.sheet ? " (" + a.sheet + ")" : "") + '</td></tr>';
    });
    $("sub-analog").innerHTML = ah + '</table></div>';
    labelStacks();
  }

  // On phones, wide tables become stacked cards: each cell is labelled with its column name.
  function labelStacks() {
    document.querySelectorAll("table.stack").forEach(function (t) {
      var heads = Array.prototype.map.call(t.rows[0].cells, function (c) { return c.textContent; });
      for (var r = 1; r < t.rows.length; r++)
        for (var c = 0; c < t.rows[r].cells.length; c++) t.rows[r].cells[c].setAttribute("data-l", heads[c] || "");
    });
  }

  // ---------- UI wiring ----------
  function showView(name) {
    document.querySelectorAll(".view").forEach(function (v) { v.classList.toggle("active", v.id === "view-" + name); });
    document.querySelectorAll("#tabs button").forEach(function (bt) { bt.classList.toggle("active", bt.dataset.view === name); });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll("#tabs button").forEach(function (bt) { bt.addEventListener("click", function () { showView(bt.dataset.view); }); });
  window.PANEL.init($("panelPages"), {
    synoptic: function () { $("synModal").hidden = false; renderSynModal(); },
    tab: function (name) { showView(name); }
  });
  $("synClose").addEventListener("click", function () { $("synModal").hidden = true; });
  $("synModal").addEventListener("click", function (e) { if (e.target.id === "synModal") $("synModal").hidden = true; });

  document.querySelectorAll("#faultTabs button").forEach(function (bt) {
    bt.addEventListener("click", function () {
      document.querySelectorAll("#faultTabs button").forEach(function (x) { x.classList.toggle("active", x === bt); });
      document.querySelectorAll(".sub").forEach(function (s) { s.classList.toggle("active", s.id === "sub-" + bt.dataset.sub); });
    });
  });

  function currentPin() { return store("adminPin") || DEFAULT_PIN; }
  function unlock() {
    if ($("pinInput").value === currentPin()) {
      admin = true; $("pinErr").hidden = true; $("pinGate").hidden = true; $("faultContent").hidden = false; $("lockIcon").textContent = "🔓"; $("pinInput").value = ""; renderFault();
    } else { $("pinErr").hidden = false; }
  }
  $("pinBtn").addEventListener("click", unlock);
  $("pinInput").addEventListener("keydown", function (e) { if (e.key === "Enter") unlock(); });
  $("lockBtn").addEventListener("click", function () { admin = false; $("pinGate").hidden = false; $("faultContent").hidden = true; $("lockIcon").textContent = "🔒"; });
  $("savePin").addEventListener("click", function () {
    var p = $("newPin").value.trim();
    if (p.length < 4) { $("pinSaved").textContent = "Use at least 4 digits"; return; }
    store("adminPin", p); $("newPin").value = ""; $("pinSaved").textContent = "Saved on this device";
  });
  $("clearHist").addEventListener("click", function () { history = []; store("alarmHist", "[]"); render(); });

  document.querySelectorAll('input[name="src"]').forEach(function (r) {
    r.checked = r.value === srcPref;
    r.addEventListener("change", function () { srcPref = r.value; store("srcPref", srcPref); liveFails = 0; updateSrcInfo(); });
  });
  function updateSrcInfo() {
    $("srcInfo").textContent = srcPref === "demo" ? "Showing simulated data. Use the Simulate list to show how faults appear." :
      "Open this app from the reader PC's address (for example http://reader-pc:8080) to see live data. Anywhere else it falls back to demo data.";
  }
  updateSrcInfo();

  $("readerUrl").value = readerUrl;
  $("saveReader").addEventListener("click", function () {
    var u = $("readerUrl").value.trim().replace(/\/+$/, "");
    if (u && !/^https?:\/\//i.test(u)) u = "http://" + u;
    readerUrl = u; store("readerUrl", u); $("readerUrl").value = u; liveFails = 0; liveEverOk = false;
    $("readerSaved").textContent = u ? "Saved. Connecting…" : "Cleared";
  });

  var sel = $("scenarioSel");
  window.DEMO.SCENARIOS.forEach(function (s) { var o = document.createElement("option"); o.value = s.id; o.textContent = s.name; sel.appendChild(o); });
  sel.addEventListener("change", function () { window.DEMO.setScenario(sel.value); });

  // ---------- version & updates ----------
  var REPO = "m9r1u5/Incinerator-";
  var isApk = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  var build = String(window.APP_BUILD || "dev");
  $("appVer").textContent = (isApk ? "Android app" : "Web app") + " · build " + build;
  function latestBuild() {
    return fetch("https://api.github.com/repos/" + REPO + "/releases/latest", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("Server answered " + r.status); return r.json(); });
  }
  $("updBtn").addEventListener("click", function () {
    var msg = $("updMsg");
    if (!isApk) {
      msg.textContent = "Loading the latest version…";
      var done = function () { location.reload(); };
      try { if (window.caches) caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }).then(done, done); else done(); }
      catch (e) { done(); }
      return;
    }
    msg.textContent = "Checking for updates…";
    latestBuild()
      .then(function (rel) {
        var latest = parseInt(String(rel.tag_name || "").replace(/\D/g, ""), 10);
        var mine = parseInt(build, 10);
        var asset = (rel.assets || []).filter(function (a) { return /\.apk$/i.test(a.name); })[0];
        if (!asset || !latest) { msg.textContent = "No update found."; return; }
        if (mine && latest <= mine) { msg.textContent = "You have the latest version (build " + mine + ")."; return; }
        msg.textContent = "Downloading build " + latest + "… Open the downloaded file to install it over this version.";
        location.href = asset.browser_download_url;
      })
      .catch(function (e) { msg.textContent = "Could not check for updates (" + e.message + "). Check the phone has internet."; });
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  poll();
})();
