/*
 * Photo help - collect photos + a note on site and hand them to the Claude app
 * (or claude.ai on a PC) together with a plant reference, so Claude can help
 * with fault finding. No API key, no extra cost: it uses the person's own
 * Claude app. Nothing here talks to the PLC.
 */
(function () {
  "use strict";
  var T = window.TAGS;
  var photos = [];           // { name, label, dataUrl, b64 }
  var MAX_SIDE = 1600;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var Cap = window.Capacitor;
  var isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  function plugin(n) { return isNative && Cap.Plugins ? Cap.Plugins[n] : null; }

  var LABELS = ["Panel screen", "Panel messages", "PLC LEDs", "Relay rail", "Barrier rail (K / XA)", "Fuses / breakers", "Field device", "Meter reading", "Other"];
  var TOPICS = [
    "General look at the plant",
    "PICA 1016.15 steam transmitter / ST-CV1 shut (message 46)",
    "TO-CV2 fault (message 302)",
    "PISA 1008.20 reads zero / PDISA LL",
    "Line B group (TISA 1008.20, TO-CV3)",
    "Burner will not start",
    "Line 1 / Line 2 closed or no vacuum",
    "Pump TO-P1a / TO-P1b",
    "Other (describe in the note)"
  ];

  // ---------- plant reference text ----------
  function onOff(x) { return x === 1 || x === true ? "ON" : (x === 0 || x === false ? "off" : "?"); }
  function briefing(full) {
    var st = window.APPSTATE ? window.APPSTATE() : { mode: "demo", V: {}, alarms: [] };
    var L = [];
    L.push("PLANT REFERENCE – Afterburner / thermal oxidiser TO-H1 (Meinken/TNV, process-gas oxidation).");
    L.push("PLC Siemens S7-300 CPU 314C-2 PN/DP, panel TP277. Sources: STEP 7 program printout 07.12.2018, ASK drawing set 11/490/518.");
    if (full) {
      L.push("");
      L.push("KEY LOGIC");
      L.push("- Burner start chain: EnableVisu AND NOT TISA 1008.15 HH AND NOT TISA 1008.25 HH AND NOT LZA 1008.11.");
      L.push("- I1.4 = 1 means E-STOP ACTIVE (symbol name 'EmergStop OK' is misleading).");
      L.push("- Valve monitoring (FC54, 10 s): fault if commanded open and open switch not made in 10 s, commanded closed and closed switch not made in 10 s, or both switches on. On fault: output off, valve to Manual, open command dropped; ACK clears only if cause gone.");
      L.push("- TO-CV2/TO-CV3 = vents Line A/B to atmosphere (flame arresters TO-FA3a/b); auto-open when TO-CV4 and TO-CV5 both closed 10 s, or P 1008.10/20 switching point.");
      L.push("- TO-CV4 = Line 1 (flame arresters TO-FA1a/b, pushbutton HR 1008.10), TO-CV5 = Line 2 (TO-FA2a/b, HR 1008.20). High DP (PDISA HH 700 mbar) closes the valve to Manual CLOSE.");
      L.push("- PDISA 1008.12 = PISA 1008.20 − PISA 1008.16; PDISA 1008.22 = PISA 1008.20 − PISA 1008.26 (calculated in PLC, FC250 nw 15–16).");
      L.push("- ST-CV1 controls motive steam on PICA 1016.15; steam drives the ejector that pulls vacuum on the lines.");
      L.push("- Analog loops 4–20 mA: mA = 4 + 16 × value/range. >21 mA = transmitter fault signal (NE43) or short; <3.6 mA = open loop. 'Measured Value Error' = signal out of range.");
      L.push("- K2–K12 = Phoenix MACX MCR-EX-SL-RPSSI-I analog repeater barriers (PWR LED only). K13–K22 = MACX MCR-EX-SL-NAM-R switch amplifiers (LF = line fault, OUT = switch made). XA1–XA21 = surge protection terminals in front of K2–K22.");
      L.push("");
      L.push("ANALOG SIGNALS (tag – meaning – range – path)");
      T.ANALOGS.forEach(function (a) {
        L.push("- " + a.tag + " – " + (a.desc || "") + " – " + a.min + "…" + a.max + " " + a.unit + " – " + (a.wiring || "") + (a.input && a.input !== "calc" ? " (" + a.input + ")" : ""));
      });
      L.push("");
      L.push("DIGITAL INPUTS");
      T.INPUTS.forEach(function (p) { L.push("- " + p.addr + " " + p.signal + " – " + (p.device || "") + (p.term ? " – " + p.term : "") + (p.barrier ? " – " + p.barrier : "")); });
      L.push("");
      L.push("DIGITAL OUTPUTS");
      T.OUTPUTS.forEach(function (p) { L.push("- " + p.addr + " " + p.signal + " – " + (p.device || "") + (p.term ? " – " + p.term : "")); });
      L.push("");
      L.push("FAULTS FOUND FROM PHOTOS ON 11 DEC 2026");
      L.push("1. PICA 1016.15 reads 18 962 mbar on 0–16 000 (≈23 mA) → Measured Value Error, ST-CV1 at 0 %, TO-R1 at 1053 mbar (H). Path XLEX 42/43 → XA10 → K11.");
      L.push("2. TO-CV2 fault 302, Manual, K13 (open) lit / K14 (closed) dark.");
      L.push("3. PISA 1008.20 reads −20 mbar (≈3.9 mA) while PISA 1008.10 reads 1053 → PDISA wrong, blocked-flame-arrester protection blind. Path XLEX 34/35 → XA6 → K7.");
      L.push("4. TISA 1008.20 0.0 °C (K3) and TO-CV3 closed switch K16 dark – Line B group, maybe disconnected.");
      L.push("5. To confirm: Line 2 ≈ atmospheric, LISA 1008.01 0 %, spare Q1.5 on, CV4/CV5 in Manual.");
    }
    L.push("");
    if (st.mode === "live") {
      L.push("LIVE PLC VALUES (" + new Date().toLocaleString() + ")");
      T.ANALOGS.forEach(function (a) {
        var v = st.V[a.id], f = [];
        ["HH", "H", "L", "LL"].forEach(function (k) { if (st.V[a.id + "_" + k] === 1 || st.V[a.id + "_" + k] === true) f.push(k); });
        L.push("- " + a.tag + " = " + (typeof v === "number" ? v.toFixed(1) : "?") + " " + a.unit + (f.length ? " [" + f.join(",") + "]" : ""));
      });
      L.push("Inputs ON: " + (T.INPUTS.filter(function (p) { return st.V[p.id] === 1 || st.V[p.id] === true; }).map(function (p) { return p.addr; }).join(" ") || "none"));
      L.push("Outputs ON: " + (T.OUTPUTS.filter(function (p) { return st.V[p.id] === 1 || st.V[p.id] === true; }).map(function (p) { return p.addr; }).join(" ") || "none"));
      L.push("Active alarms: " + ((st.alarms || []).map(function (x) { return x.text; }).join("; ") || "none"));
    } else {
      L.push("No live PLC link at the moment – work from the photos.");
    }
    return L.join("\n");
  }

  function buildPrompt() {
    var full = $("phFull").checked;
    var topic = $("phTopic").value, note = $("phNote").value.trim();
    var L = [];
    L.push(full ? "I'm at the Afterburner TO-H1 doing fault finding and need your help." : "Next step on the Afterburner TO-H1 fault finding.");
    L.push("Working on: " + topic);
    if (note) L.push("What I see / did: " + note);
    if (photos.length) {
      L.push("Photos attached (" + photos.length + "):");
      photos.forEach(function (p, i) { L.push("  " + (i + 1) + ". " + p.label); });
    }
    L.push("");
    L.push("Please read the photos (LEDs, values, alarm flags, labels), tell me what they show and what that means for this plant, and give me the next check to do – one step at a time, with terminal, barrier and PLC addresses. Ask me for a specific photo or meter reading if you need it. Safety: Ex area, intrinsically safe loops, read-only monitoring.");
    L.push("");
    L.push(briefing(full));
    return L.join("\n");
  }

  // ---------- photos ----------
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var d = c.toDataURL("image/jpeg", 0.85);
        resolve(d);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read " + file.name)); };
      img.src = url;
    });
  }
  function addFiles(list) {
    var arr = Array.prototype.slice.call(list || []);
    var pending = arr.map(function (f) {
      return shrink(f).then(function (d) {
        photos.push({ name: "photo-" + (photos.length + 1) + ".jpg", label: guessLabel(), dataUrl: d, b64: d.split(",")[1] });
      });
    });
    Promise.all(pending).then(drawThumbs, function (e) { status(e.message, true); drawThumbs(); });
  }
  function guessLabel() { return "Panel screen"; }
  function drawThumbs() {
    var h = "";
    photos.forEach(function (p, i) {
      h += '<div class="ph-item"><img src="' + p.dataUrl + '" alt=""><button class="ph-x" data-i="' + i + '" title="Remove">✕</button>' +
        '<select data-i="' + i + '">' + LABELS.map(function (l) { return "<option" + (l === p.label ? " selected" : "") + ">" + esc(l) + "</option>"; }).join("") + "</select></div>";
    });
    $("phThumbs").innerHTML = h || '<div class="muted">No photos yet.</div>';
    $("phCount").textContent = photos.length ? photos.length + " photo" + (photos.length > 1 ? "s" : "") : "";
    $("phPreview").textContent = buildPrompt();
  }
  function status(msg, bad) { var s = $("phStatus"); s.textContent = msg; s.className = bad ? "err" : "muted"; }

  // ---------- copy / send ----------
  function copyText(t) {
    var cb = plugin("Clipboard");
    if (cb) return cb.write({ string: t });
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? res() : rej(new Error("copy failed")); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }
  function send() {
    var text = buildPrompt();
    var title = "Afterburner fault finding";
    copyText(text).catch(function () {});
    var Share = plugin("Share"), FS = plugin("Filesystem");
    if (Share && FS) {
      status("Preparing photos…");
      var stamp = Date.now();
      Promise.all(photos.map(function (p, i) {
        return FS.writeFile({ path: "ph-" + stamp + "-" + (i + 1) + ".jpg", data: p.b64, directory: "CACHE" }).then(function (r) { return r.uri; });
      })).then(function (uris) {
        var opt = { title: title, text: text, dialogTitle: "Send to Claude" };
        if (uris.length) opt.files = uris;
        return Share.share(opt);
      }).then(function () {
        status("Sent. Pick the Claude app in the share list. The text is also on the clipboard – paste it if it did not come through.");
      }).catch(function (e) {
        if (/cancel/i.test(String(e && e.message))) status("Cancelled.");
        else status("Could not share: " + (e && e.message ? e.message : e), true);
      });
      return;
    }
    // Browser / PC
    var files = photos.map(function (p) {
      var bin = atob(p.b64), u = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new File([u], p.name, { type: "image/jpeg" });
    });
    if (navigator.canShare && navigator.canShare({ files: files, text: text })) {
      navigator.share({ title: title, text: text, files: files }).then(function () { status("Sent."); }, function () { status("Cancelled."); });
      return;
    }
    // Fallback: copy the text, download the photos, open claude.ai
    files.forEach(function (f, i) {
      var a = document.createElement("a"); a.href = photos[i].dataUrl; a.download = "afterburner-" + photos[i].name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    });
    window.open("https://claude.ai/new", "_blank");
    status("Text copied and photos downloaded. In Claude: paste (Ctrl+V) the text and drag the photos in.");
  }

  // ---------- UI ----------
  function init() {
    var box = $("sub-photo");
    if (!box) return;
    box.innerHTML =
      '<div class="steps"><div class="steps-title">Photo help with Claude</div><div class="step info" style="display:block"><div class="where" style="color:var(--text);font-size:14px">' +
      'Take photos as you work (panel screens, PLC LEDs, barrier and relay rails, meter readings), add a short note, and press <b>Send to Claude</b>. ' +
      'The app adds the plant reference (I/O, barriers, ranges, logic and the faults found so far) and, when connected, the live PLC values. ' +
      'On the phone pick the <b>Claude</b> app in the share list; it uses your own Claude account, no extra cost.</div></div></div>' +
      '<div class="ph-form">' +
      '<label>Working on<select id="phTopic">' + TOPICS.map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("") + '</select></label>' +
      '<label>What you see or did<textarea id="phNote" rows="3" placeholder="e.g. Measured 22.9 mA at K11 output. Transmitter display shows Err 3."></textarea></label>' +
      '<div class="ph-btns">' +
      '<label class="btn-small ph-file">📷 Take photo<input type="file" id="phCam" accept="image/*" capture="environment" hidden></label>' +
      '<label class="btn-small ph-file">🖼 Choose photos<input type="file" id="phPick" accept="image/*" multiple hidden></label>' +
      '<button class="btn-small" id="phClear">Clear photos</button><span id="phCount" class="muted"></span></div>' +
      '<div id="phThumbs" class="ph-thumbs"></div>' +
      '<label class="ph-chk"><input type="checkbox" id="phFull" checked> New Claude chat – include the full plant reference (untick for a follow-up in the same chat)</label>' +
      '<div class="ph-btns"><button class="btn-primary" id="phSend">Send to Claude</button><button class="btn-small" id="phCopy">Copy text only</button></div>' +
      '<div id="phStatus" class="muted"></div>' +
      '<details class="ph-prev"><summary>Text that will be sent</summary><pre id="phPreview"></pre></details>' +
      '</div>';
    $("phCam").addEventListener("change", function (e) { addFiles(e.target.files); e.target.value = ""; });
    $("phPick").addEventListener("change", function (e) { addFiles(e.target.files); e.target.value = ""; });
    $("phClear").addEventListener("click", function () { photos = []; drawThumbs(); status(""); });
    $("phThumbs").addEventListener("click", function (e) {
      var i = e.target.getAttribute && e.target.getAttribute("data-i");
      if (e.target.classList.contains("ph-x") && i != null) { photos.splice(+i, 1); drawThumbs(); }
    });
    $("phThumbs").addEventListener("change", function (e) {
      var i = e.target.getAttribute("data-i");
      if (i != null) { photos[+i].label = e.target.value; $("phPreview").textContent = buildPrompt(); }
    });
    ["phTopic", "phNote", "phFull"].forEach(function (id) {
      $(id).addEventListener("input", function () { $("phPreview").textContent = buildPrompt(); });
      $(id).addEventListener("change", function () { $("phPreview").textContent = buildPrompt(); });
    });
    $("phSend").addEventListener("click", send);
    $("phCopy").addEventListener("click", function () {
      copyText(buildPrompt()).then(function () { status("Copied. Paste it into Claude."); }, function () { status("Could not copy – select the text below and copy it.", true); });
    });
    drawThumbs();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.PHOTOHELP = { buildPrompt: buildPrompt };
})();
