# Incinerator Monitor

Read-only monitoring and fault finding for the **Afterburner TO-H1** (Siemens S7-300 CPU 314C-2 PN/DP with a TP277 touch panel).

## What's in it

| Screen | What it shows |
|---|---|
| **Panel** | Read-only copies of every TP277 screen: Home, TO-R1, TO-CV4/5, TO-H1, TO-P1, ST-CV1, TO-O2, System (date/time, PLC IP, connection) and Messages, with HOME/back navigation and the alarm line |
| **Overview** | Every measurement, safety signal, valve and pump on one page |
| **Messages** | Active alarms and alarm history, with the same texts as the panel |
| **Fault finding** (admin PIN) | Why the burner won't start, step by step, with the PLC address, terminal numbers and drawing sheet for each check. Also the hardwired release chain, feed release, valves and pumps, synoptic words, every digital input/output and every analog input |
| **Settings** | Data source (live or demo) and admin PIN |

The default admin PIN is **1008**. Change it in Settings. It is stored on each device and is a convenience lock, not security.

## Demo mode

When the app can't reach the reader program (for example on GitHub Pages), it runs on simulated data. Use the **Simulate** list to show how faults appear: E-stop, LZA 1008.11, T 1008.15 high-high, a KFM trip, breaker F1, a Weishaupt failure, comms loss or a pump not running.

## Live mode: the reader program

`reader/` is a small Windows program that reads the PLC once a second and serves this app with live data on `http://<pc>:8080`. It **only reads**: there are no write calls in the code.

GitHub Actions builds it automatically (**Actions → Build Windows reader → artifact `IncineratorReader-windows`**). Unzip it, put the PLC IP in `config.json`, then run `IncineratorReader.exe`. See `reader/README.txt`.

## Where the addresses come from

`tags.js` holds every PLC address, along with terminal numbers and drawing sheets. Sources:
- STEP 7 program printout `TNV_FlexilubeSouthAfrica` (07.12.2018)
- ASK GmbH drawing set 11/490/518, cabinet +MSR (78 sheets)

Things to confirm on site once connected: the bit order of the synoptic words, and the pressure units.
