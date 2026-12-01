/*
 * Demo simulator - produces the same values the reader would read from the PLC,
 * so the app can be shown without a PLC connection. Pick a scenario to show
 * how the fault-finding screen reacts.
 */
(function (root) {
  "use strict";

  var SCENARIOS = [
    { id: "normal",   name: "Normal running" },
    { id: "notpressed", name: "Stopped: Burner On not pressed" },
    { id: "estop",    name: "Emergency stop pressed" },
    { id: "lza",      name: "LZA 1008.11 level alarm" },
    { id: "t15hh",    name: "T 1008.15 high-high" },
    { id: "kfm",      name: "Safety temp limiter (KFM) tripped" },
    { id: "f1",       name: "Burner supply breaker F1 tripped" },
    { id: "wfail",    name: "Weishaupt burner failure" },
    { id: "comms",    name: "Comms fault to burner" },
    { id: "pump",     name: "Pump TO-P1a not running" },
    { id: "valve",    name: "Valve TO-CV2 failure" },
    { id: "dp1",      name: "Line 1 closed: high differential pressure" }
  ];

  var T = root.TAGS;
  var state = { scenario: "normal", t: 0, temps: null };

  // Running targets for analogs
  var RUN = {
    T1008_10: 146, T1008_20: 141, T1008_15: 122, T1008_25: 119,
    P1008_10: 1450, P1008_20: 1420, L1008_01: 46, P1008_16: 905, P1008_26: 880,
    P1016_15: 6200, P1016_12: 5850, Q1008_51: 11.4,
    T1008_50: 868, T1008_52: 842, P1008_12: 1380, P1008_22: 1360, T1008_51: 951
  };
  var IDLE = {
    T1008_10: 38, T1008_20: 37, T1008_15: 35, T1008_25: 34,
    P1008_10: 20, P1008_20: 18, L1008_01: 44, P1008_16: 10, P1008_26: 10,
    P1016_15: 6100, P1016_12: 5800, Q1008_51: 20.6,
    T1008_50: 180, T1008_52: 165, P1008_12: 15, P1008_22: 14, T1008_51: 210
  };

  function noise(a) { return (Math.random() - 0.5) * 2 * a; }

  function setScenario(id) { state.scenario = id; }
  function getScenario() { return state.scenario; }

  function tick() {
    var s = state.scenario;
    state.t++;
    var running = (s === "normal" || s === "pump");
    if (!state.temps) {
      state.temps = {};
      Object.keys(RUN).forEach(function (k) { state.temps[k] = RUN[k]; });
    }
    var target = running ? RUN : IDLE;
    var v = {};
    Object.keys(RUN).forEach(function (k) {
      var cur = state.temps[k];
      var tgt = target[k];
      if (s === "t15hh" && k === "T1008_15") tgt = 238;
      if (s === "lza" && k === "L1008_01") tgt = 91;
      cur += (tgt - cur) * 0.08;
      state.temps[k] = cur;
      var span = (k.charAt(0) === "P" && k.indexOf("1016") > 0) ? 40 : (k.charAt(0) === "P" ? 12 : (k === "Q1008_51" ? 0.15 : 0.6));
      v[k] = Math.max(0, cur + noise(span));
    });

    // Alarm bits for analogs: all clear unless the scenario sets them
    T.ANALOGS.forEach(function (a) {
      v[a.id + "_HH"] = 0; v[a.id + "_H"] = 0; v[a.id + "_L"] = 0; v[a.id + "_LL"] = 0;
    });
    if (s === "t15hh") { v.T1008_15_HH = 1; v.T1008_15_H = 1; }

    var estop = s === "estop";
    var lza = s === "lza";
    var t15 = s === "t15hh";
    var enableVisu = !(estop || s === "notpressed");
    var enablePLC = enableVisu && !lza && !t15;
    var chain = !(estop || s === "kfm");
    var burnerOk = enablePLC && chain && s !== "f1" && s !== "wfail" && s !== "comms";

    v.B_Setpoint = 1120;
    v.B_SetpointAct = s === "comms" ? 0 : 1120;
    v.B_EnableVisu = enableVisu ? 1 : 0;
    v.B_EnablePLC = enablePLC ? 1 : 0;
    v.B_StatusOn = burnerOk ? 1 : 0;
    v.B_StatusFail = 0;
    v.B_Flame = burnerOk ? 1 : 0;
    v.B_FlamePct = burnerOk ? 95 + noise(1.5) : 0;
    v.B_PowerPct = burnerOk ? 100 : 0;

    v.LZA1008_11 = lza ? 1 : 0;
    v.LSA1008_10 = 0;
    v.LZA9101_01 = 0;
    v.W_SafetyChain = chain ? 1 : 0;
    v.W_Failure = s === "wfail" ? 1 : 0;
    v.V_WayCV4 = 1; v.V_WayCV5 = 0;
    v.V_EStop = estop ? 1 : 0;
    v.V_FailDP = s === "comms" ? 1 : 0;
    v.V_Fail230 = s === "f1" ? 1 : 0;
    v.V_Fail24 = 0; v.V_FailMGuard = 0; v.V_FailKFM = 0;
    v.V_SafetyChainAlarm = (!chain && !estop) ? 1 : 0;

    // Inputs
    v.I0_0 = 0; v.I0_1 = 1;            // CV2 closed
    v.I0_2 = 0; v.I0_3 = 1;            // CV3 closed
    v.I0_4 = burnerOk ? 1 : 0; v.I0_5 = burnerOk ? 0 : 1; // CV4
    v.I0_6 = 0; v.I0_7 = 1;            // CV5 closed
    v.I1_0 = lza ? 0 : 1;
    v.I1_1 = 1;
    v.I1_2 = (!estop && s !== "pump") ? 1 : 0;
    v.I1_3 = 0;
    v.I1_4 = estop ? 1 : 0;
    v.I1_5 = s === "f1" ? 0 : 1;
    v.I1_6 = 1; v.I1_7 = 1; v.I2_0 = 1;
    v.I2_1 = 0; v.I2_2 = 0; v.I2_3 = 0;

    // Outputs
    v.Q0_0 = 0; v.Q0_1 = 0;
    v.Q0_2 = estop ? 0 : 1; v.Q0_3 = 0;
    v.Q0_4 = burnerOk ? 1 : 0; v.Q0_5 = 0;
    v.Q0_6 = estop ? 0 : 1;
    v.Q0_7 = estop ? 0 : 1;
    v.Q1_0 = estop ? 0 : 1; v.Q1_1 = 0;
    v.Q1_2 = 0; v.Q1_3 = 0;
    v.Q1_4 = (!lza && !estop) ? 1 : 0;
    v.Q1_5 = 0; v.Q1_6 = 0;
    v.Q1_7 = enablePLC ? 1 : 0;

    // Synoptic bytes (I0..I7 in first byte, I8..I15 in second)
    v.B_SynHi = (v.B_EnableVisu) | (v.T1008_15_HH << 1) | (v.T1008_25_HH << 2) |
                (v.T1008_10_H << 3) | (v.T1008_20_H << 4) | (v.LZA1008_11 << 5);
    v.B_SynLo = (v.B_EnablePLC) | (v.W_SafetyChain << 1) | (v.V_EStop << 2);
    v.S_CV4 = (burnerOk ? 1 : 0) | (1 << 5);
    v.S_CV5 = (burnerOk ? 1 : 0);
    v.S_CV2 = 0; v.S_CV3 = 0; v.S_P1a = 0; v.S_STCV1 = 0;

    // Valves and pumps (as seen on the panel: most valves in Manual, pump b selected)
    T.VALVES.forEach(function (x) { v[x.id + "_F"] = 0; v[x.id + "_M"] = 0; });
    ["TO_CV2", "TO_CV4", "TO_CV5", "TO_P1a_CV1", "TO_P1b_CV1", "TO_O2_CV5"].forEach(function (k) { v[k + "_M"] = 1; });
    if (s === "valve") { v.TO_CV2_F = 1; v.I0_0 = 0; v.I0_1 = 0; }
    var lmn = burnerOk ? 42 + noise(3) : 0;
    v.C_O2_LMN = lmn;
    v.TO_O2_CV1_POS = lmn; v.TO_O2_CV2_POS = lmn; v.TO_O2_CV3_POS = burnerOk ? 18 + noise(2) : 0; v.TO_O2_CV4_POS = 0;
    v.TO_O2_CV5_POS = 100;
    v.ST_CV1_POS = burnerOk ? 35 + noise(2) : 0;
    T.MOTORS.forEach(function (m) { v[m.id + "_F"] = 0; v[m.id + "_REP"] = 0; v[m.id + "_M"] = 0; });
    if (s === "dp1") {
      v.I0_4 = 0; v.I0_5 = 1; v.Q0_4 = 0; v.TO_CV4_M = 1;
      v.P1008_12 = 3650; v.P1008_12_HH = 1; v.P1008_12_H = 1;
      v.S_CV4 = 1 | (1 << 1) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 7);
      v.V_WayCV5 = 1; v.I0_6 = 1; v.I0_7 = 0; v.Q0_5 = 1; v.S_CV5 = 1 | (1 << 1) | (1 << 5) | (1 << 6);
    } else {
      v.S_CV4 = burnerOk ? (1 | (1 << 1) | (1 << 5) | (1 << 6)) : 0;
    }
    v.P1_Sel = 0;
    v.V_AutoChange = 0;

    return { ok: true, connected: true, demo: true, ts: Date.now(), values: v };
  }

  root.DEMO = { SCENARIOS: SCENARIOS, tick: tick, setScenario: setScenario, getScenario: getScenario };
})(window);
