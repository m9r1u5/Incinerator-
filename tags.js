/*
 * Incinerator / Afterburner TO-H1 - PLC tag map
 * ------------------------------------------------
 * Siemens S7-300 CPU 314C-2 PN/DP (rack 0, slot 2)
 * Sources: TNV_Flex STEP 7 program printout (07.12.2018) and
 *          ASK GmbH drawing set 11/490/518 (+MSR, 78 sheets).
 *
 * Shared by the web app (browser: window.TAGS) and the reader (Node: require).
 * Addresses use nodes7 syntax: DB250,REAL0  DB256,X4.1  DB256,BYTE8  I1.4  Q0.6
 *
 * READ ONLY. Nothing in this project ever writes to the PLC.
 */
(function (root) {
  "use strict";

  // ---- Analog values (DB250, UDT ANA_Value: REAL at +0, alarm bits at +5.0..+5.3) ----
  // alarm bits: +5.0 high-high, +5.1 high, +5.2 low, +5.3 low-low
  var ANALOGS = [
    { id: "T1008_10", tag: "TISA 1008.10", desc: "Atmosphere line A after TO-CV2 / TO-FA3a", off: 0,   min: 0, max: 250,   unit: "°C", input: "PEW512", wiring: "XLEX 24/25 → XA1 → K2", sheet: "28" },
    { id: "T1008_20", tag: "TISA 1008.20", desc: "Atmosphere line B after TO-CV3 / TO-FA3b", off: 22,  min: 0, max: 250,   unit: "°C", input: "PEW514", wiring: "XLEX 26/27 → XA2 → K3", sheet: "28" },
    { id: "T1008_15", tag: "TISA 1008.15", desc: "Line 1 at TO-CV4 / flame arrester TO-FA1a", off: 44,  min: 0, max: 250,   unit: "°C", input: "PEW516", wiring: "XLEX 28/29 → XA3 → K4", sheet: "28" },
    { id: "T1008_25", tag: "TISA 1008.25", desc: "Line 2 at TO-CV5 / flame arrester TO-FA2a", off: 66,  min: 0, max: 250,   unit: "°C", input: "PEW518", wiring: "XLEX 30/31 → XA4 → K5", sheet: "28" },
    { id: "P1008_10", tag: "PISA 1008.10", msg: "PIA 1008.10",  desc: "Vessel TO-R1 pressure (0–4 bar abs)",    off: 88,  min: 0, max: 4000,  unit: "mbar", input: "PEW522", wiring: "XLEX 32/33 → XA5 → K6", sheet: "29" },
    { id: "P1008_20", tag: "PISA 1008.20", msg: "PIA 1008.20",  desc: "Vessel TO-R1 pressure (0–4 bar abs)",    off: 110, min: 0, max: 4000,  unit: "mbar", input: "PEW524", wiring: "XLEX 34/35 → XA6 → K7", sheet: "29" },
    { id: "L1008_01", tag: "LISA 1008.01", desc: "Vessel TO-R1 level (limits 10/20/80/90 %)",       off: 132, min: 0, max: 100,   unit: "%",  input: "PEW526", wiring: "XLEX 36/37 → XA7 → K8", sheet: "29" },
    { id: "P1008_16", tag: "PISA 1008.16",  desc: "Line 1 at the furnace (0–4 bar abs)",    off: 154, min: 0, max: 4000,  unit: "mbar", input: "PEW528", wiring: "XLEX 38/39 → XA8 → K9", sheet: "29" },
    { id: "P1008_26", tag: "PISA 1008.26", desc: "Line 2 at the furnace (0–4 bar abs)",    off: 176, min: 0, max: 4000,  unit: "mbar", input: "PEW530", wiring: "XLEX 40/41 → XA9 → K10", sheet: "30" },
    { id: "P1016_15", tag: "PICA 1016.15", desc: "Motive steam after ST-CV1 (0–16 bar abs)",    off: 198, min: 0, max: 16000, unit: "mbar", input: "PEW532", wiring: "XLEX 42/43 → XA10 → K11", sheet: "30" },
    { id: "P1016_12", tag: "PISA 1016.12", desc: "Steam supply before ST-CV1 (0–16 bar abs)",    off: 220, min: 0, max: 16000, unit: "mbar", input: "PEW534", wiring: "XLEX 44/45 → XA11 → K12", sheet: "30" },
    { id: "Q1008_51", tag: "QIA 1008.51", desc: "Oxygen in the stack", off: 242, min: 0, max: 21,   unit: "% O₂",  input: "PEW536", wiring: "XE1 1/2, fuse F13", sheet: "30" },
    { id: "T1008_50", tag: "TIA 1008.50",  desc: "Furnace TO-H1 (TISA 1008.50 on the P&ID)", off: 264, min: 0, max: 1200,  unit: "°C", input: "PEW538", wiring: "XE 3/4, 4–20 mA, fuse F14.1", sheet: "31" },
    { id: "T1008_52", tag: "TICA 1008.52", desc: "Stack, controls dampers TO-O2-CV1–4", off: 286, min: 0, max: 1200,  unit: "°C", input: "PEW540", wiring: "XE 5/6, 4–20 mA, fuse F14.2", sheet: "31" },
    { id: "P1008_12", tag: "PDISA 1008.12", desc: "Line 1 differential pressure (flame arresters)", off: 308, min: -1000, max: 4000, unit: "mbar", input: "calc", wiring: "Calculated in PLC", sheet: "" },
    { id: "P1008_22", tag: "PDISA 1008.22", desc: "Line 2 differential pressure (flame arresters)", off: 330, min: -1000, max: 4000, unit: "mbar", input: "calc", wiring: "Calculated in PLC", sheet: "" },
    { id: "T1008_51", tag: "TIC 1008.51",  desc: "Furnace, controls burner and TO-O2-CV5", off: 352, min: 0, max: 1200, unit: "°C", input: "burner", wiring: "From Weishaupt burner", sheet: "" }
  ];

  // ---- Single PLC values ----
  var POINTS = [
    // Burner TO-H1 (DB256)
    { id: "B_Setpoint",    addr: "DB256,INT0",   label: "Burner setpoint", unit: "°C" },
    { id: "B_EnablePLC",   addr: "DB256,X4.0",   label: "Enable from PLC to burner" },
    { id: "B_EnableVisu",  addr: "DB256,X4.1",   label: "Burner On pressed on screen" },
    { id: "B_StatusOn",    addr: "DB256,X6.0",   label: "Burner on" },
    { id: "B_StatusFail",  addr: "DB256,X6.1",   label: "Burner status failure (always 0 in program)" },
    { id: "B_Flame",       addr: "DB256,X6.2",   label: "Flame present (≥ 30%)" },
    { id: "B_SynHi",       addr: "DB256,BYTE8",  label: "Burner synoptic I0–I7" },
    { id: "B_SynLo",       addr: "DB256,BYTE9",  label: "Burner synoptic I8–I15" },
    { id: "B_FlamePct",    addr: "DB256,REAL10", label: "Flame", unit: "%" },
    { id: "B_PowerPct",    addr: "DB256,REAL14", label: "Power", unit: "%" },
    { id: "B_SetpointAct", addr: "DB256,INT18",  label: "Setpoint read back from burner", unit: "°C" },
    // Latched binary alarms (DB254)
    { id: "LZA1008_11",    addr: "DB254,X0.0",   label: "LZA 1008.11 level alarm (latched)" },
    { id: "LSA1008_10",    addr: "DB254,X0.1",   label: "LSA 1008.10 level alarm (latched)" },
    { id: "LZA9101_01",    addr: "DB254,X0.2",   label: "Condensate tank overfull (latched)" },
    // Weishaupt burner manager (DB257)
    { id: "W_SafetyChain", addr: "DB257,X70.0",  label: "Weishaupt safety chain closed" },
    { id: "W_Failure",     addr: "DB257,X74.0",  label: "Weishaupt burner failure" },
    // Visu / status (DB700)
    { id: "V_WayCV4",      addr: "DB700,X0.4",   label: "Way TO-CV4 selected" },
    { id: "V_WayCV5",      addr: "DB700,X0.5",   label: "Way TO-CV5 selected" },
    { id: "V_AutoChange",  addr: "DB700,X0.6",   label: "Line 1/2 automatic changeover" },
    { id: "P1_Sel",        addr: "DB251,X2.7",   label: "Pump selection (0 = TO-P1a, 1 = TO-P1b)" },
    { id: "C_O2_LMN",      addr: "DB253,REAL30", label: "Controller CV1-4 output", unit: "%" },
    { id: "V_EStop",       addr: "DB700,X1.1",   label: "Emergency stop active" },
    { id: "V_FailDP",      addr: "DB700,X1.2",   label: "Communication fault to burner" },
    { id: "V_Fail230",     addr: "DB700,X2.0",   label: "Burner supply failure" },
    { id: "V_Fail24",      addr: "DB700,X2.1",   label: "24 V supply failure" },
    { id: "V_FailMGuard",  addr: "DB700,X2.2",   label: "mGuard failure" },
    { id: "V_FailKFM",     addr: "DB700,X2.3",   label: "Safety thermostat failure" },
    { id: "V_SafetyChainAlarm", addr: "DB700,X2.6", label: "Burner safety chain open" },
    // Synoptic words of the other units (DB251) - first byte = I0..I7
    { id: "S_P1a",  addr: "DB251,BYTE24",  label: "TO-P1a/b synoptic" },
    { id: "S_CV2",  addr: "DB251,BYTE460", label: "TO-CV2 synoptic" },
    { id: "S_CV3",  addr: "DB251,BYTE474", label: "TO-CV3 synoptic" },
    { id: "S_CV4",  addr: "DB251,BYTE488", label: "TO-CV4 synoptic" },
    { id: "S_CV5",  addr: "DB251,BYTE502", label: "TO-CV5 synoptic" },
    { id: "S_STCV1", addr: "DB251,BYTE544", label: "ST-CV1 synoptic" }
  ];

  // ---- Digital inputs (from drawings sheets 23–27) ----
  var INPUTS = [
    { id: "I0_0", addr: "I0.0", signal: "Valve TO-CV2 open",   device: "Limit switch G01008.30 (NAMUR)", term: "XLEX 4/5",   barrier: "XA12 → K13", sheet: "23" },
    { id: "I0_1", addr: "I0.1", signal: "Valve TO-CV2 closed", device: "Limit switch G01008.31 (NAMUR)", term: "XLEX 6/7",   barrier: "XA13 → K14", sheet: "23" },
    { id: "I0_2", addr: "I0.2", signal: "Valve TO-CV3 open",   device: "Limit switch G01008.40 (NAMUR)", term: "XLEX 8/9",   barrier: "XA14 → K15", sheet: "23", note: "Crossed out by hand on the drawing" },
    { id: "I0_3", addr: "I0.3", signal: "Valve TO-CV3 closed", device: "Limit switch G01008.41 (NAMUR)", term: "XLEX 10/11", barrier: "XA15 → K16", sheet: "23" },
    { id: "I0_4", addr: "I0.4", signal: "Valve TO-CV4 open",   device: "Limit switch G01008.10 (NAMUR)", term: "XLEX 12/13", barrier: "XA16 → K17", sheet: "24" },
    { id: "I0_5", addr: "I0.5", signal: "Valve TO-CV4 closed", device: "Limit switch G01008.11 (NAMUR)", term: "XLEX 14/15", barrier: "XA17 → K18", sheet: "24" },
    { id: "I0_6", addr: "I0.6", signal: "Valve TO-CV5 open",   device: "Limit switch G01008.20 (NAMUR)", term: "XLEX 16/17", barrier: "XA18 → K19", sheet: "24" },
    { id: "I0_7", addr: "I0.7", signal: "Valve TO-CV5 closed", device: "Limit switch G01008.21 (NAMUR)", term: "XLEX 18/19", barrier: "XA19 → K20", sheet: "24" },
    { id: "I1_0", addr: "I1.0", signal: "LZA 1008.11 level switch", device: "LZA1008.11 (NAMUR)", term: "XLEX 20/21", barrier: "XA20 → K21", sheet: "25" },
    { id: "I1_1", addr: "I1.1", signal: "LSA 1008.10 level switch", device: "LSA1008.10 (NAMUR)", term: "XLEX 22/23", barrier: "XA21 → K22", sheet: "25" },
    { id: "I1_2", addr: "I1.2", signal: "Pump TO-P1a running", device: "Contactor 9K1 aux 13/14", term: "XF8:5", sheet: "25" },
    { id: "I1_3", addr: "I1.3", signal: "Pump TO-P1b running", device: "Contactor 10K1 aux 13/14", term: "XF8:5", sheet: "25" },
    { id: "I1_4", addr: "I1.4", signal: "EMERGENCY STOP ACTIVE", device: "Pilz KN1 aux 91/92 (NC) + F15 aux", sheet: "26", normal: 0, note: "1 = E-stop pressed" },
    { id: "I1_5", addr: "I1.5", signal: "Burner supply breaker F1 on", device: "F1 aux 11/14", sheet: "26 / 10", normal: 1 },
    { id: "I1_6", addr: "I1.6", signal: "24 V breakers F8–F12 on", device: "F8, F9, F10, F11, F12 aux in series", sheet: "26 / 15", normal: 1 },
    { id: "I1_7", addr: "I1.7", signal: "mGuard ready", device: "mGuard A4 RDY", sheet: "26", normal: 1 },
    { id: "I2_0", addr: "I2.0", signal: "KFM breaker F4 on", device: "F4 aux 11/14 (feeds KFM A5)", term: "XF8:4", sheet: "27 / 14", normal: 1 },
    { id: "I2_1", addr: "I2.1", signal: "Condensate tank overfull", device: "External contact, cable 9101.01", term: "X100 13/16", sheet: "27" },
    { id: "I2_2", addr: "I2.2", signal: "Release Line 1 (TO-CV4)", device: "Local pushbutton HR 1008.10 at TO-CV4 (Line 1, flame arresters TO-FA1a/b)", term: "X100 14/17", sheet: "27" },
    { id: "I2_3", addr: "I2.3", signal: "Release Line 2 (TO-CV5)", device: "Local pushbutton HR 1008.20 at TO-CV5 (Line 2, flame arresters TO-FA2a/b)", term: "X100 15/18", sheet: "27" }
  ];

  // ---- Digital outputs (sheets 20–22, 17, 14) ----
  var OUTPUTS = [
    { id: "Q0_0", addr: "Q0.0", signal: "Valve TO-CV2 solenoid",     device: "1K1 → fuse 1F1", term: "XA2 11/1", sheet: "20 / 17" },
    { id: "Q0_1", addr: "Q0.1", signal: "Valve TO-CV3 solenoid",     device: "2K1 → fuse 2F1", term: "XA2 12/2", sheet: "20 / 17" },
    { id: "Q0_2", addr: "Q0.2", signal: "Valve TO-P1a-CV1 solenoid", device: "3K1 → fuse 3F1", term: "XA2 13/3", sheet: "20 / 17" },
    { id: "Q0_3", addr: "Q0.3", signal: "Valve TO-P1b-CV1 solenoid", device: "4K1 → fuse 4F1", term: "XA2 14/4", sheet: "20 / 17" },
    { id: "Q0_4", addr: "Q0.4", signal: "Valve TO-CV4 solenoid",     device: "5K1 → fuse 5F1", term: "XA2 15/5", sheet: "20 / 17" },
    { id: "Q0_5", addr: "Q0.5", signal: "Valve TO-CV5 solenoid",     device: "6K1 → fuse 6F1", term: "XA2 16/6", sheet: "20 / 17" },
    { id: "Q0_6", addr: "Q0.6", signal: "Release burner",            device: "7K1 (hardwired release chain)", sheet: "20 / 14" },
    { id: "Q0_7", addr: "Q0.7", signal: "Burner voltage",            device: "Contactor 8K1 via KN1 13/14", term: "X100 3/8", sheet: "20 / 10" },
    { id: "Q1_0", addr: "Q1.0", signal: "Pump TO-P1a",               device: "9K1 via KN1 23/24 + 9Q1", sheet: "21 / 16" },
    { id: "Q1_1", addr: "Q1.1", signal: "Pump TO-P1b",               device: "10K1 via KN1 33/34 + 10Q1", sheet: "21 / 16" },
    { id: "Q1_2", addr: "Q1.2", signal: "Horn",                      device: "11K1 → horn H64", sheet: "21 / 19" },
    { id: "Q1_3", addr: "Q1.3", signal: "Reset safety temp limiter", device: "12K1 → KFM A5 7/8", sheet: "21 / 14" },
    { id: "Q1_4", addr: "Q1.4", signal: "Enable feed (external)",    device: "13K1 13/14", sheet: "21 / 22" },
    { id: "Q1_5", addr: "Q1.5", signal: "Spare output",              device: "14K1", term: "X100 5/10", sheet: "21 / 22" },
    { id: "Q1_6", addr: "Q1.6", signal: "GSM modem alarm",           device: "15K1", term: "X100 6/11", sheet: "21 / 22" },
    { id: "Q1_7", addr: "Q1.7", signal: "Burner start",              device: "16K1", term: "X100 7/12", sheet: "21 / 22" }
  ];


  // ---- Valves (DB251 UDT_Valve: +0.1 collective fault, +2.0 manual, +4 synoptic word) ----
  var VALVES = [
    { id: "TO_CV2", name: "TO-CV2", base: 456, open: "I0_0", closed: "I0_1", out: "Q0_0" },
    { id: "TO_CV3", name: "TO-CV3", base: 470, open: "I0_2", closed: "I0_3", out: "Q0_1" },
    { id: "TO_CV4", name: "TO-CV4", base: 484, open: "I0_4", closed: "I0_5", out: "Q0_4" },
    { id: "TO_CV5", name: "TO-CV5", base: 498, open: "I0_6", closed: "I0_7", out: "Q0_5" },
    { id: "TO_P1a_CV1", name: "TO-P1a-CV1", base: 512, out: "Q0_2" },
    { id: "TO_P1b_CV1", name: "TO-P1b-CV1", base: 526, out: "Q0_3" },
    { id: "ST_CV1",    name: "ST-CV1",    base: 540, pos: "DB253,REAL118", posTxt: "DB253.DBD118 (controller output)" },
    { id: "TO_O2_CV1", name: "TO-O2-CV1", base: 554, pos: "DB251,REAL780", posTxt: "DB251.DBD780" },
    { id: "TO_O2_CV2", name: "TO-O2-CV2", base: 568, pos: "DB251,REAL784", posTxt: "DB251.DBD784" },
    { id: "TO_O2_CV3", name: "TO-O2-CV3", base: 582, pos: "DB251,REAL788", posTxt: "DB251.DBD788" },
    { id: "TO_O2_CV4", name: "TO-O2-CV4", base: 596, pos: "DB251,REAL792", posTxt: "DB251.DBD792" },
    { id: "TO_O2_CV5", name: "TO-O2-CV5", base: 610, pos: "DB253,REAL74", posTxt: "DB253.DBD74 (controller output)" }
  ];
  // ---- Motors (DB251 UDT_Motor: +0.1 collective fault, +0.6 repair switch, +2.0 manual) ----
  var MOTORS = [
    { id: "TO_P1a", name: "TO-P1a", base: 0,  run: "I1_2", cmd: "Q1_0" },
    { id: "TO_P1b", name: "TO-P1b", base: 38, run: "I1_3", cmd: "Q1_1" }
  ];

  // ---- Synoptic bit meanings ----
  var SYNOPTICS = {
    burner: [
      { bit: 0,  text: "Burner On from screen" },
      { bit: 1,  text: "T 1008.15 high-high", bad: 1 },
      { bit: 2,  text: "T 1008.25 high-high", bad: 1 },
      { bit: 3,  text: "T 1008.10 high (bypassed)", bypassed: true },
      { bit: 4,  text: "T 1008.20 high (bypassed)", bypassed: true },
      { bit: 5,  text: "LZA 1008.11", bad: 1 },
      { bit: 6,  text: "Burner Block (bypassed)", bypassed: true },
      { bit: 8,  text: "Enable from PLC" },
      { bit: 9,  text: "Weishaupt safety chain closed" },
      { bit: 10, text: "Emergency stop active", bad: 1 }
    ],
    S_CV4: ["Burner command on + status on", "TO-CV4 switching point (P 1008.16)", "P 1008.10 switching point", "P 1008.20 switching point", "P 1008.12 high-high", "Way TO-CV4 selected", "Burner temp switching point (T 1008.51)", "Way TO-CV4 affected"],
    S_CV5: ["Burner command on + status on", "TO-CV5 switching point (P 1008.26)", "P 1008.10 switching point", "P 1008.20 switching point", "P 1008.22 high-high", "Way TO-CV5 selected", "Burner temp switching point (T 1008.51)", "Way TO-CV5 affected"],
    S_CV2: ["TO-CV4 closed", "TO-CV5 closed", "P 1008.10 switching point", "P 1008.20 switching point"],
    S_CV3: ["TO-CV4 closed", "TO-CV5 closed", "P 1008.10 switching point", "P 1008.20 switching point"],
    S_P1a: ["L 1008.01 low-low", "L 1008.01 switching point"],
    S_STCV1: ["P 1016.15 high"]
  };

  // Build the flat list of PLC items the reader must poll: { id: address }
  function plcItems() {
    var items = {};
    ANALOGS.forEach(function (a) {
      items[a.id] = "DB250,REAL" + a.off;
      var b = a.off + 5;
      items[a.id + "_HH"] = "DB250,X" + b + ".0";
      items[a.id + "_H"]  = "DB250,X" + b + ".1";
      items[a.id + "_L"]  = "DB250,X" + b + ".2";
      items[a.id + "_LL"] = "DB250,X" + b + ".3";
    });
    POINTS.forEach(function (p) { items[p.id] = p.addr; });
    INPUTS.forEach(function (p) { items[p.id] = p.addr; });
    OUTPUTS.forEach(function (p) { items[p.id] = p.addr; });
    VALVES.forEach(function (v) {
      items[v.id + "_F"] = "DB251,X" + v.base + ".1";
      items[v.id + "_M"] = "DB251,X" + (v.base + 2) + ".0";
      if (v.pos) items[v.id + "_POS"] = v.pos;
    });
    MOTORS.forEach(function (m) {
      items[m.id + "_F"] = "DB251,X" + m.base + ".1";
      items[m.id + "_REP"] = "DB251,X" + m.base + ".6";
      items[m.id + "_M"] = "DB251,X" + (m.base + 2) + ".0";
    });
    return items;
  }

  var TAGS = {
    plc: { rack: 0, slot: 2, model: "S7-300 CPU 314C-2 PN/DP" },
    ANALOGS: ANALOGS, POINTS: POINTS, INPUTS: INPUTS, OUTPUTS: OUTPUTS, VALVES: VALVES, MOTORS: MOTORS,
    SYNOPTICS: SYNOPTICS, plcItems: plcItems
  };

  if (typeof module !== "undefined" && module.exports) module.exports = TAGS;
  else root.TAGS = TAGS;
})(typeof window !== "undefined" ? window : this);
