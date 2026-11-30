/*
 * Panel screens - read-only copies of the screens on the Siemens TP277 touch panel:
 * Home, TO-R1, TO-CV4/5, TO-H1, TO-P1, ST-CV1, TO-O2, System and Messages.
 * Every SVG page is 480 x 290, like the panel. Buttons that would change the plant
 * (Burner On/Off, ACK, Manual) are shown as status only.
 */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var C = { open: "#2fa84f", closed: "#4b3537", fault: "#d42a2a", unknown: "#9aa3ad", yellow: "#f0c419", red: "#e0322f", grey: "#c7ccd2" };
  var PAGES = [
    { id: "home",     title: "Home Screen" },
    { id: "tor1",     title: "TO-R1" },
    { id: "tocv45",   title: "TO-CV4/5 · Lines 1 and 2" },
    { id: "toh1",     title: "Burner TO-H1" },
    { id: "top1",     title: "TO-P1" },
    { id: "stcv1",    title: "ST-CV1" },
    { id: "too2",     title: "TO-O2 · Burner TO-H1" },
    { id: "system",   title: "System" },
    { id: "messages", title: "Messages" }
  ];
  var current = "home", stack = [], msgPage = 0, ctxRef = null, onNav = null;

  // ---------- SVG building helpers (strings) ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function hdr(p, title) {
    return '<rect width="480" height="20" fill="url(#' + p + '_hdr)"/><text x="6" y="14" class="h-title">' + esc(title) + '</text>' +
      '<g class="h-btn" data-page="home"><rect x="352" y="2" width="58" height="16" fill="' + C.yellow + '" stroke="#7a6100"/><text x="381" y="14" text-anchor="middle">HOME</text></g>' +
      '<g class="h-btn" data-back="1"><rect x="414" y="2" width="60" height="16" fill="#e7ebf0" stroke="#55606c"/><text x="444" y="14" text-anchor="middle">back</text></g>';
  }
  function foot(p) {
    return '<rect x="0" y="266" width="480" height="24" fill="#f4f5f6" stroke="#9aa3ad"/><text id="' + p + '_al" x="8" y="282" class="alarm-line">---</text>';
  }
  function lbl(x, y, t, cls) { return '<text x="' + x + '" y="' + y + '" class="' + (cls || "lbl") + '">' + esc(t) + '</text>'; }
  function vbox(p, x, y, w, h, key, flag) {
    var s = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" class="vbox"/>' +
      '<text id="' + p + '_v_' + key + '" x="' + (x + w - 4) + '" y="' + (y + h / 2 + 5) + '" class="val" text-anchor="end">---</text>';
    if (flag) s += '<rect id="' + p + '_f_' + key + '" x="' + (x + w) + '" y="' + y + '" width="22" height="' + h + '" class="hbox" visibility="hidden"/>' +
      '<text id="' + p + '_ft_' + key + '" x="' + (x + w + 11) + '" y="' + (y + h / 2 + 5) + '" class="htxt" text-anchor="middle"></text>';
    return s;
  }
  function pipe(x1, y1, x2, y2) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#6c7178" stroke-width="9" stroke-linecap="square"/>' +
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#dfe3e7" stroke-width="3" stroke-linecap="square"/>';
  }
  function valve(p, cx, cy, key, vertical, s) {
    s = s || 14;
    var d = vertical
      ? "M" + (cx - s) + " " + (cy - s) + " L" + (cx + s) + " " + (cy - s) + " L" + cx + " " + cy + " Z M" + (cx - s) + " " + (cy + s) + " L" + (cx + s) + " " + (cy + s) + " L" + cx + " " + cy + " Z"
      : "M" + (cx - s) + " " + (cy - s) + " L" + (cx - s) + " " + (cy + s) + " L" + cx + " " + cy + " Z M" + (cx + s) + " " + (cy - s) + " L" + (cx + s) + " " + (cy + s) + " L" + cx + " " + cy + " Z";
    return '<path id="' + p + '_vl_' + key + '" d="' + d + '" fill="' + C.unknown + '" stroke="#222" stroke-width=".7"/>';
  }
  function manual(p, x, y, key) {
    return '<g id="' + p + '_m_' + key + '" visibility="hidden"><rect x="' + x + '" y="' + y + '" width="46" height="13" fill="' + C.yellow + '" stroke="#333" stroke-width=".6"/><text x="' + (x + 23) + '" y="' + (y + 10) + '" text-anchor="middle" class="tag-t">Manual</text></g>';
  }
  function pump(p, cx, cy, key) {
    return '<circle id="' + p + '_p_' + key + '" cx="' + cx + '" cy="' + cy + '" r="17" fill="#555b62" stroke="#222"/>' +
      '<path d="M' + (cx - 10) + ' ' + (cy - 9) + ' L' + (cx + 14) + ' ' + cy + ' L' + (cx - 10) + ' ' + (cy + 9) + '" fill="none" stroke="#111" stroke-width="1.5"/>';
  }
  function lamp(p, cx, cy, key) { return '<circle id="' + p + '_l_' + key + '" cx="' + cx + '" cy="' + cy + '" r="8" fill="#f4f4f4" stroke="#333"/>'; }
  function tube(p, x, y, w, h) {
    var cx = x + w / 2;
    return '<rect x="' + (cx - 6) + '" y="' + y + '" width="12" height="18" fill="url(#' + p + '_tube)" stroke="#444" stroke-width=".6"/>' +
      '<rect x="' + x + '" y="' + (y + 16) + '" width="' + w + '" height="' + (h - 16) + '" rx="5" fill="url(#' + p + '_tube)" stroke="#444" stroke-width=".8"/>' +
      '<g id="' + p + '_flame" visibility="hidden"><path d="M' + cx + ' ' + (y + h - 3) + ' c-12 -7 -11 -20 -5 -30 c0 9 4 11 5 5 c0 -9 5 -13 3 -22 c9 11 12 24 8 35 c-2 8 -6 11 -11 12z" fill="url(#' + p + '_flameG)"/><path d="M' + cx + ' ' + (y + h - 4) + ' c-6 -5 -5 -12 -1 -18 c2 6 4 6 5 3 c4 6 3 12 -4 15z" fill="#fff3b0"/></g>' +
      '<g id="' + p + '_pilot" visibility="hidden"><path d="M' + cx + ' ' + (y + h - 4) + ' c-9 -6 -8 -15 -3 -22 c0 6 3 8 4 3 c0 -6 3 -9 2 -15 c6 8 8 17 5 24 c-2 6 -4 9 -8 10z" fill="#3aa0ff"/><path d="M' + cx + ' ' + (y + h - 5) + ' c-4 -4 -3 -9 0 -13 c2 4 5 7 0 13z" fill="#bfe4ff"/></g>';
  }
  function vessel(p, x, y, w, h) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (h / 2) + '" fill="url(#' + p + '_tubeV)" stroke="#444" stroke-width=".8"/>';
  }
  function nav(x, y, w, h, text, page, cls) {
    return '<g class="h-btn" data-page="' + page + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" class="' + (cls || "navbtn") + '"/><text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 5) + '" text-anchor="middle" class="navbtn-t">' + esc(text) + '</text></g>';
  }
  function stem(x, y1, y2) { return '<line x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y2 + '" stroke="#222" stroke-width="1"/>'; }

  function DEFS(p) { return '<defs><linearGradient id="' + p + '_hdr" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3a8be0"/><stop offset="1" stop-color="#0a4ea8"/></linearGradient>' +
    '<linearGradient id="' + p + '_tube" x1="0" x2="1"><stop offset="0" stop-color="#6c7178"/><stop offset=".45" stop-color="#e9ecef"/><stop offset="1" stop-color="#5b6066"/></linearGradient>' +
    '<linearGradient id="' + p + '_tubeV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6c7178"/><stop offset=".45" stop-color="#e9ecef"/><stop offset="1" stop-color="#5b6066"/></linearGradient>' +
    '<linearGradient id="' + p + '_flameG" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#ffd23f"/><stop offset=".5" stop-color="#ff7a1a"/><stop offset="1" stop-color="#e3261b"/></linearGradient>' +
    '<pattern id="' + p + '_dots" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#cfd5dc"/><circle cx="1" cy="1" r=".6" fill="#bac2cb"/></pattern></defs>'; }

  // ---------- page layouts ----------
  var BUILD = {
    home: function (p) {
      var s = hdr(p, "Home Screen") + '<text x="240" y="44" text-anchor="middle" class="big-t">Oxidation of Process Gases</text>';
      s += nav(40, 58, 120, 40, "TO-R1", "tor1") + nav(180, 58, 120, 40, "TO-CV4/5", "tocv45") + nav(320, 58, 120, 40, "TO-H1", "toh1");
      s += nav(40, 108, 120, 40, "TO-P1", "top1") + nav(180, 108, 120, 40, "ST-CV1", "stcv1") + nav(320, 108, 120, 40, "TO-O2", "too2");
      s += '<line x1="30" y1="166" x2="450" y2="166" stroke="#56606b"/>';
      s += nav(30, 180, 130, 54, "System", "system", "navbtn sys") + nav(175, 180, 130, 54, "Messages", "messages", "navbtn msg");
      s += '<g opacity=".45"><rect x="320" y="180" width="130" height="54" fill="' + C.yellow + '" stroke="#333"/><text x="385" y="205" text-anchor="middle" class="navbtn-t" fill="#222" style="fill:#222">ACK</text><text x="385" y="222" text-anchor="middle" class="small-t">on the panel only</text></g>';
      return s + foot(p);
    },
    tor1: function (p) {
      var s = hdr(p, "TO-R1");
      s += lbl(95, 34, "TISA 1008.10") + vbox(p, 95, 37, 96, 22, "T1008_10", true);
      s += lbl(248, 34, "TISA 1008.20") + vbox(p, 248, 37, 96, 22, "T1008_20", true);
      s += pipe(143, 60, 143, 176) + pipe(296, 60, 296, 176);
      s += valve(p, 143, 112, "TO_CV2", true) + manual(p, 160, 106, "TO_CV2") + lbl(92, 116, "TO-CV2", "lbl rot");
      s += valve(p, 296, 112, "TO_CV3", true) + manual(p, 313, 106, "TO_CV3") + lbl(245, 116, "TO-CV3", "lbl rot");
      s += lbl(10, 84, "LZA 1008.11") + lamp(p, 22, 98, "LZA1008_11");
      s += lbl(10, 134, "LSA 1008.10") + lamp(p, 22, 148, "LSA1008_10");
      s += vessel(p, 70, 172, 270, 64) + '<rect x="176" y="176" width="64" height="56" fill="#f2f2f2" stroke="#666" stroke-width=".6"/>';
      s += vbox(p, 80, 192, 86, 22, "L1008_01", true) + lbl(80, 228, "LISA 1008.01");
      s += lbl(354, 176, "PISA 1008.10") + vbox(p, 340, 180, 104, 22, "P1008_10", true);
      s += vbox(p, 340, 206, 104, 22, "P1008_20", true) + lbl(354, 240, "PISA 1008.20");
      s += lbl(186, 248, "TO-R1", "lbl b") + nav(10, 242, 110, 21, "TO-P1", "top1", "navbtn dark");
      return s + foot(p);
    },
    tocv45: function (p) {
      var s = hdr(p, "TO-CV4/5 · Lines 1 and 2");
      // line 1
      s += lbl(12, 32, "TISA 1008.15") + vbox(p, 12, 35, 86, 20, "T1008_15", true);
      s += pipe(12, 84, 300, 84) + valve(p, 70, 84, "TO_CV4") + lbl(52, 66, "TO-CV4") + manual(p, 47, 101, "TO_CV4");
      s += lbl(150, 46, "PISA 1008.16") + vbox(p, 150, 49, 102, 22, "P1008_16", true) + stem(200, 71, 80);
      s += vbox(p, 150, 95, 102, 22, "P1008_12", true) + lbl(150, 128, "PDISA 1008.12") + stem(200, 88, 95);
      s += '<rect id="' + p + '_line1" x="292" y="74" width="70" height="20" fill="' + C.grey + '" stroke="#333"/><text x="327" y="88" text-anchor="middle" class="stt">Line 1</text>';
      s += '<rect id="' + p + '_auto" x="292" y="114" width="70" height="32" fill="' + C.grey + '" stroke="#333"/><text x="327" y="127" text-anchor="middle" class="tag-t">automatic</text><text x="327" y="139" text-anchor="middle" class="tag-t">changeover</text>';
      // line 2
      s += lbl(12, 146, "TISA 1008.25") + vbox(p, 12, 149, 86, 20, "T1008_25", true);
      s += pipe(12, 196, 300, 196) + valve(p, 70, 196, "TO_CV5") + lbl(52, 178, "TO-CV5") + manual(p, 47, 213, "TO_CV5");
      s += lbl(150, 158, "PISA 1008.26") + vbox(p, 150, 161, 102, 22, "P1008_26", true) + stem(200, 183, 192);
      s += vbox(p, 150, 207, 102, 22, "P1008_22", true) + lbl(150, 240, "PDISA 1008.22") + stem(200, 200, 207);
      s += '<rect id="' + p + '_line2" x="292" y="186" width="70" height="20" fill="' + C.grey + '" stroke="#333"/><text x="327" y="200" text-anchor="middle" class="stt">Line 2</text>';
      s += pipe(362, 84, 400, 84) + pipe(362, 196, 400, 196);
      s += tube(p, 400, 30, 40, 220);
      return s + foot(p);
    },
    toh1: function (p) {
      var s = hdr(p, "Burner TO-H1");
      s += lbl(12, 34, "TICA 1008.52") + vbox(p, 12, 37, 92, 22, "T1008_52", true);
      s += lbl(12, 80, "TIA 1008.50") + vbox(p, 12, 83, 92, 22, "T1008_50", true);
      s += lbl(12, 126, "TIC 1008.51") + vbox(p, 12, 129, 92, 22, "T1008_51", true);
      s += '<rect id="' + p + '_st_box" x="28" y="168" width="92" height="38" fill="#9aa3ad" stroke="#333"/><text x="74" y="184" text-anchor="middle" class="stt">BURNER</text><text id="' + p + '_st_txt" x="74" y="199" text-anchor="middle" class="stt">---</text>';
      s += tube(p, 150, 24, 36, 198);
      s += '<rect id="' + p + '_kfm" x="212" y="28" width="132" height="32" fill="' + C.yellow + '" stroke="#333"/><text x="278" y="41" text-anchor="middle" class="stt">Safety Thermostat</text><text id="' + p + '_kfm_t" x="278" y="54" text-anchor="middle" class="stt">---</text>';
      s += lbl(214, 80, "Flame", "lbl2") + '<rect x="264" y="69" width="68" height="15" class="vbox"/><text id="' + p + '_v_flame" x="328" y="80.5" class="val2" text-anchor="end">---</text>';
      s += lbl(214, 98, "Power", "lbl2") + '<rect x="264" y="87" width="68" height="15" class="vbox"/><text id="' + p + '_v_power" x="328" y="98.5" class="val2" text-anchor="end">---</text>';
      s += '<rect x="206" y="110" width="146" height="132" fill="none" stroke="#56606b" stroke-width=".8"/><text x="279" y="125" text-anchor="middle" class="lbl2">Burner Setpoint</text>';
      s += '<rect x="238" y="130" width="82" height="22" fill="' + C.yellow + '" stroke="#333"/><text id="' + p + '_v_sp" x="279" y="146" text-anchor="middle" class="val">---</text>';
      s += '<rect id="' + p + '_on" x="216" y="166" width="126" height="28" fill="#9aa3ad" stroke="#333"/><text x="279" y="184" text-anchor="middle" class="btn-t">Burner On</text>';
      s += '<rect id="' + p + '_off" x="216" y="204" width="126" height="28" fill="#9aa3ad" stroke="#333"/><text x="279" y="222" text-anchor="middle" class="btn-t">Burner Off</text>';
      s += '<rect x="362" y="28" width="110" height="140" fill="#e3e7ec" stroke="#56606b" stroke-width=".8"/><text x="417" y="41" text-anchor="middle" class="lbl2">Status</text><g id="' + p + '_lamps"></g>';
      s += '<g class="h-btn" data-syn="1"><rect x="6" y="240" width="70" height="18" fill="#2d6fd2" stroke="#123"/><text x="41" y="253" text-anchor="middle" class="small-btn">Synoptic</text></g>';
      return s + foot(p);
    },
    top1: function (p) {
      var s = hdr(p, "TO-P1");
      s += vessel(p, 100, 28, 240, 56) + '<rect x="200" y="32" width="56" height="48" fill="#f2f2f2" stroke="#666" stroke-width=".6"/>';
      s += vbox(p, 92, 44, 86, 22, "L1008_01", true) + lbl(70, 98, "LISA 1008.01");
      s += nav(356, 40, 104, 26, "TO-R1", "tor1", "navbtn dark");
      s += pipe(140, 84, 140, 205) + pipe(140, 120, 170, 120) + pipe(140, 205, 170, 205);
      s += pipe(185, 120, 420, 120) + pipe(185, 205, 440, 205) + pipe(420, 120, 420, 205);
      s += pump(p, 185, 120, "TO_P1a") + pump(p, 185, 205, "TO_P1b");
      s += valve(p, 300, 120, "TO_P1a_CV1") + lbl(270, 100, "TO-P1a-CV1") + manual(p, 277, 137, "TO_P1a_CV1");
      s += valve(p, 300, 205, "TO_P1b_CV1") + lbl(270, 185, "TO-P1b-CV1") + manual(p, 277, 222, "TO_P1b_CV1");
      s += lamp(p, 440, 205, "LZA9101_01") + lbl(380, 240, "LZA Condensate");
      s += '<rect id="' + p + '_sel_a" x="12" y="108" width="76" height="24" fill="' + C.grey + '" stroke="#333"/><text x="50" y="125" text-anchor="middle" class="stt">TO-P1a</text>';
      s += lbl(12, 160, "Pump Selection");
      s += '<rect id="' + p + '_sel_b" x="12" y="193" width="76" height="24" fill="' + C.grey + '" stroke="#333"/><text x="50" y="210" text-anchor="middle" class="stt">TO-P1b</text>';
      return s + foot(p);
    },
    stcv1: function (p) {
      var s = hdr(p, "ST-CV1");
      s += tube(p, 400, 30, 42, 190);
      s += lbl(40, 86, "PISA 1016.12") + vbox(p, 40, 90, 110, 26, "P1016_12", true) + stem(95, 116, 160);
      s += lbl(220, 86, "PICA 1016.15") + vbox(p, 220, 90, 110, 26, "P1016_15", true) + stem(275, 116, 160);
      s += pipe(50, 165, 400, 165) + valve(p, 200, 165, "ST_CV1", false, 16) + lbl(184, 142, "ST-CV1");
      s += '<rect x="168" y="200" width="66" height="20" class="vbox"/><text id="' + p + '_pos_ST_CV1" x="230" y="215" class="val2b" text-anchor="end">---</text>';
      return s + foot(p);
    },
    too2: function (p) {
      var s = hdr(p, "TO-O2 · Burner TO-H1");
      s += lbl(12, 32, "QIA 1008.51") + vbox(p, 12, 35, 98, 22, "Q1008_51", true);
      s += lbl(12, 78, "TIA 1008.50") + vbox(p, 12, 81, 98, 22, "T1008_50", true);
      s += lbl(12, 126, "TIC 1008.51") + vbox(p, 12, 129, 98, 22, "T1008_51", true);
      s += tube(p, 156, 30, 34, 180) + '<rect x="146" y="214" width="54" height="40" fill="#2a2f35" stroke="#111"/><text x="173" y="231" text-anchor="middle" class="inv-t">TO</text><text x="173" y="247" text-anchor="middle" class="inv-t">H1</text>';
      s += lbl(205, 32, "TICA 1008.52") + vbox(p, 205, 35, 98, 22, "T1008_52", true);
      s += '<rect x="352" y="30" width="96" height="34" fill="#2a2f35" stroke="#111"/><text x="400" y="44" text-anchor="middle" class="inv-s">Controller CV1-4</text><text id="' + p + '_lmn" x="400" y="58" text-anchor="middle" class="inv-s">---</text>';
      function ov(x, y, key, name) {
        return '<rect x="' + (x - 34) + '" y="' + y + '" width="68" height="17" class="vbox"/><text id="' + p + '_pos_' + key + '" x="' + (x + 30) + '" y="' + (y + 13) + '" class="val2b" text-anchor="end">---</text>' +
          valve(p, x, y + 40, key, true, 15) + lbl(x - 32, y + 70, name);
      }
      s += ov(250, 70, "TO_O2_CV1", "TO-O2-CV1") + ov(250, 160, "TO_O2_CV3", "TO-O2-CV3");
      s += ov(400, 82, "TO_O2_CV2", "TO-O2-CV2") + ov(400, 170, "TO_O2_CV4", "TO-O2-CV4");
      s += lbl(12, 186, "TO-O2-CV5") + '<rect x="12" y="190" width="64" height="18" class="vbox"/><text id="' + p + '_pos_TO_O2_CV5" x="72" y="204" class="val2b" text-anchor="end">---</text>';
      s += valve(p, 104, 216, "TO_O2_CV5", true, 15) + manual(p, 82, 238, "TO_O2_CV5");
      return s + foot(p);
    },
    system: function (p) {
      var s = hdr(p, "System");
      s += '<rect x="20" y="32" width="120" height="30" fill="#b9c0c8" stroke="#333"/><text x="80" y="52" text-anchor="middle" class="stt">Date/Time</text>';
      s += '<text id="' + p + '_dt" x="20" y="80" class="lbl2">---</text>';
      s += '<rect x="20" y="92" width="440" height="128" fill="#eef1f4" stroke="#8a949e"/>';
      var rows = [["Data source", "src"], ["PLC IP address", "ip"], ["PLC connection", "conn"], ["Reader address", "reader"], ["Last update", "ts"], ["App build", "build"]];
      rows.forEach(function (r, i) { var y = 112 + i * 19; s += lbl(30, y, r[0], "lbl2") + '<text id="' + p + '_' + r[1] + '" x="150" y="' + y + '" class="lbl2 b">---</text>'; });
      s += '<g class="h-btn" data-tab="fault"><rect x="20" y="228" width="140" height="30" fill="#e8ebef" stroke="#333"/><text x="90" y="247" text-anchor="middle" class="stt">Fault finding</text></g>';
      s += '<g class="h-btn" data-tab="settings"><rect x="320" y="228" width="140" height="30" fill="#2a2f35" stroke="#111"/><text x="390" y="247" text-anchor="middle" class="inv-s" style="font-size:10px">Settings</text></g>';
      return s + foot(p);
    },
    messages: function (p) {
      var s = '<rect width="480" height="20" fill="#d6dbe0"/>';
      s += '<g class="h-btn" data-msgpage="older"><rect x="4" y="2" width="70" height="16" fill="#e7ebf0" stroke="#55606c"/><text x="39" y="14" text-anchor="middle">Page +</text></g>';
      s += '<g class="h-btn" data-msgpage="newer"><rect x="78" y="2" width="70" height="16" fill="#e7ebf0" stroke="#55606c"/><text x="113" y="14" text-anchor="middle">Page -</text></g>';
      s += '<g class="h-btn" data-page="home"><rect x="352" y="2" width="58" height="16" fill="' + C.yellow + '" stroke="#7a6100"/><text x="381" y="14" text-anchor="middle">HOME</text></g>';
      s += '<g class="h-btn" data-back="1"><rect x="414" y="2" width="60" height="16" fill="#e7ebf0" stroke="#55606c"/><text x="444" y="14" text-anchor="middle">back</text></g>';
      s += '<rect x="4" y="24" width="472" height="240" fill="#f4f5ef" stroke="#8a949e"/>';
      s += '<rect x="4" y="24" width="70" height="16" fill="#5a86c8"/><rect x="75" y="24" width="70" height="16" fill="#5a86c8"/><rect x="146" y="24" width="330" height="16" fill="#5a86c8"/>';
      s += '<text x="8" y="36" class="th-t">Time</text><text x="79" y="36" class="th-t">Date</text><text x="150" y="36" class="th-t">Text</text>';
      s += '<g id="' + p + '_rows"></g>';
      return s;
    }
  };

  // ---------- update helpers ----------
  function $(id) { return document.getElementById(id); }
  function setT(id, t) { var e = $(id); if (e) e.textContent = t; }
  function setA(id, a, v) { var e = $(id); if (e) e.setAttribute(a, v); }
  function b(x) { return x === true || x === 1 ? 1 : (x === false || x === 0 ? 0 : null); }
  function fmt(n, d) { return (typeof n === "number" && isFinite(n)) ? n.toFixed(d) : "---"; }

  function setVal(p, key, V, A) {
    var a = A[key], v = V[key];
    if (!a || !$(p + "_v_" + key)) return;
    var d = a.unit === "mbar" || a.unit === "% O₂" ? 0 : 1;
    setT(p + "_v_" + key, fmt(v, d) + " " + (a.unit || ""));
    var f = $(p + "_f_" + key);
    if (!f) return;
    var hh = b(V[key + "_HH"]), h = b(V[key + "_H"]), ll = b(V[key + "_LL"]), l = b(V[key + "_L"]);
    var txt = hh ? "HH" : (ll ? "LL" : (h ? "H" : (l ? "L" : "")));
    f.setAttribute("visibility", txt ? "visible" : "hidden");
    f.setAttribute("fill", (hh || ll) ? C.red : C.yellow);
    setT(p + "_ft_" + key, txt);
  }
  function valveState(v, V) {
    if (b(V[v.id + "_F"]) === 1) return "fault";
    if (v.pos) { var x = V[v.id + "_POS"]; return typeof x !== "number" ? "unknown" : (x > 0.5 ? "open" : "closed"); }
    if (v.open) {
      var o = b(V[v.open]), c = b(V[v.closed]);
      if (o === 1 && c !== 1) return "open";
      if (c === 1 && o !== 1) return "closed";
      if (o === 1 && c === 1) return "fault";
      return "unknown";
    }
    var q = b(V[v.out]); return q == null ? "unknown" : (q ? "open" : "closed");
  }

  function update(V, ctx) {
    ctxRef = ctx;
    var T = root.TAGS, A = {};
    T.ANALOGS.forEach(function (a) { A[a.id] = a; });
    var p = current, on = b(V.B_StatusOn) === 1;
    // values on whichever page is showing
    Object.keys(A).forEach(function (k) { setVal(p, k, V, A); });
    T.VALVES.forEach(function (v) {
      setA(p + "_vl_" + v.id, "fill", C[valveState(v, V)]);
      setA(p + "_m_" + v.id, "visibility", b(V[v.id + "_M"]) === 1 ? "visible" : "hidden");
      if (v.pos) setT(p + "_pos_" + v.id, fmt(V[v.id + "_POS"], 0) + " %");
    });
    T.MOTORS.forEach(function (m) {
      var col = b(V[m.id + "_F"]) === 1 ? C.fault : (b(V[m.run]) === 1 ? C.open : "#555b62");
      setA(p + "_p_" + m.id, "fill", col);
    });
    ["LZA1008_11", "LSA1008_10", "LZA9101_01"].forEach(function (k) { setA(p + "_l_" + k, "fill", b(V[k]) === 1 ? C.red : "#f4f4f4"); });
    var burning = on && b(V.B_Flame) === 1;
    setA(p + "_flame", "visibility", burning ? "visible" : "hidden");
    setA(p + "_pilot", "visibility", (!burning && V.B_StatusOn != null) ? "visible" : "hidden");
    setA(p + "_line1", "fill", b(V.V_WayCV4) === 1 ? C.yellow : C.grey);
    setA(p + "_line2", "fill", b(V.V_WayCV5) === 1 ? C.yellow : C.grey);
    setA(p + "_auto", "fill", b(V.V_AutoChange) === 1 ? C.yellow : C.grey);
    var sel = b(V.P1_Sel);
    setA(p + "_sel_a", "fill", sel === 0 ? C.yellow : C.grey);
    setA(p + "_sel_b", "fill", sel === 1 ? C.yellow : C.grey);
    setT(p + "_lmn", fmt(V.C_O2_LMN, 0) + " %");

    if (p === "toh1") {
      setA("toh1_st_box", "fill", on ? C.yellow : "#9aa3ad");
      setT("toh1_st_txt", V.B_StatusOn == null ? "---" : (on ? "ON" : "OFF"));
      var kf = b(V.V_FailKFM) === 1;
      setA("toh1_kfm", "fill", kf ? C.red : C.yellow);
      setT("toh1_kfm_t", V.V_FailKFM == null ? "---" : (kf ? "FAULT: press ACK" : "OK"));
      setT("toh1_v_flame", fmt(V.B_FlamePct, 0) + " %");
      setT("toh1_v_power", fmt(V.B_PowerPct, 0) + " %");
      setT("toh1_v_sp", (typeof V.B_Setpoint === "number" ? V.B_Setpoint : "---") + " °C");
      setA("toh1_on", "fill", on ? "#1f7a3a" : "#9aa3ad");
      setA("toh1_off", "fill", (V.B_StatusOn != null && !on) ? "#d9dde2" : "#9aa3ad");
      var lamps = [
        ["E-stop clear", b(V.V_EStop) === 0 && b(V.I1_4) !== 1], ["Safety chain", b(V.W_SafetyChain) === 1],
        ["PLC enable", b(V.B_EnablePLC) === 1], ["Feed release", b(V.Q1_4) === 1],
        ["Burner comms", b(V.V_FailDP) === 0], ["Supplies OK", b(V.I1_5) === 1 && b(V.I1_6) === 1 && b(V.I2_0) === 1]
      ], g = "";
      lamps.forEach(function (l, i) {
        var y = 58 + i * 18;
        g += '<circle cx="374" cy="' + (y - 3) + '" r="5" fill="' + (l[1] ? "#2fb35a" : "#e5484d") + '" stroke="#222" stroke-width=".6"/><text x="384" y="' + y + '" class="lamp-t">' + l[0] + '</text>';
      });
      $("toh1_lamps").innerHTML = g;
    }
    if (p === "system") {
      var now = new Date();
      setT("system_dt", now.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }) + " " + now.toLocaleTimeString());
      setT("system_src", ctx.mode === "live" ? "Live from the PLC" : (ctx.mode === "demo" ? "Demo (simulated data)" : "No live data"));
      setT("system_ip", ctx.plcIp || (ctx.mode === "demo" ? "not connected (demo)" : "unknown"));
      setT("system_conn", ctx.mode === "live" ? "Connected" : (ctx.mode === "down" ? (ctx.error || "Not connected") : "-"));
      setT("system_reader", ctx.readerUrl || (ctx.mode === "live" ? location.host : "not set"));
      setT("system_ts", ctx.ts ? new Date(ctx.ts).toLocaleTimeString() : "-");
      setT("system_build", String(root.APP_BUILD || "dev"));
    }
    if (p === "messages") renderMessages(ctx.history || []);
    // alarm line
    var al = $(p + "_al");
    if (al) {
      if (ctx.mode === "down") { al.textContent = "No live data"; al.setAttribute("class", "alarm-line"); }
      else if (ctx.alarms.length) { al.textContent = ctx.alarms.length + "      " + ctx.alarms[0].text; al.setAttribute("class", "alarm-line"); }
      else { al.textContent = "No active alarms"; al.setAttribute("class", "alarm-line none"); }
    }
  }

  function renderMessages(hist) {
    var list = hist.filter(function (h) { return h.ev === "come"; }).slice().reverse(); // oldest first, like the panel
    var per = 12, pages = Math.max(1, Math.ceil(list.length / per));
    if (msgPage > pages - 1) msgPage = pages - 1;
    var end = list.length - msgPage * per, start = Math.max(0, end - per), rows = list.slice(start, end), g = "";
    if (!rows.length) g = '<text x="150" y="60" class="msg-t">No messages yet</text>';
    rows.forEach(function (h, i) {
      var d = new Date(h.t), y = 56 + i * 18.5;
      var date = (d.getMonth() + 1) + "/" + d.getDate() + "/" + String(d.getFullYear()).slice(2);
      var time = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2);
      g += '<text x="8" y="' + y + '" class="msg-t">' + time + '</text><text x="79" y="' + y + '" class="msg-t">' + date + '</text><text x="150" y="' + y + '" class="msg-t">' + esc(h.text) + '</text>';
    });
    $("messages_rows").innerHTML = g;
  }

  // ---------- navigation ----------
  function show(id, noPush) {
    if (id === current) return;
    if (!noPush) stack.push(current);
    if (stack.length > 30) stack.shift();
    current = id;
    if (id === "messages") msgPage = 0;
    document.querySelectorAll(".hmi-page").forEach(function (sv) { sv.style.display = sv.getAttribute("data-p") === id ? "block" : "none"; });
    if (ctxRef) update(ctxRef.V, ctxRef);
  }

  function init(container, opts) {
    onNav = opts || {};
    var html = "";
    PAGES.forEach(function (pg) {
      html += '<svg class="hmi hmi-page" data-p="' + pg.id + '" viewBox="0 0 480 290" role="img" aria-label="' + esc(pg.title) + '" style="display:' + (pg.id === current ? "block" : "none") + '">' +
        DEFS(pg.id) + '<rect width="480" height="290" fill="url(#' + pg.id + '_dots)"/>' + BUILD[pg.id](pg.id) + '</svg>';
    });
    container.innerHTML = html;
    container.addEventListener("click", function (e) {
      var g = e.target.closest ? e.target.closest(".h-btn") : null;
      if (!g) return;
      if (g.getAttribute("data-page")) show(g.getAttribute("data-page"));
      else if (g.getAttribute("data-back")) { if (stack.length) show(stack.pop(), true); }
      else if (g.getAttribute("data-syn") && onNav.synoptic) onNav.synoptic();
      else if (g.getAttribute("data-tab") && onNav.tab) onNav.tab(g.getAttribute("data-tab"));
      else if (g.getAttribute("data-msgpage")) {
        msgPage += g.getAttribute("data-msgpage") === "older" ? 1 : -1;
        if (msgPage < 0) msgPage = 0;
        if (ctxRef) renderMessages(ctxRef.history || []);
      }
    });
  }

  root.PANEL = { init: init, update: update, show: show, pages: PAGES };
})(window);
