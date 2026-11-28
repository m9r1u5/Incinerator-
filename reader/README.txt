INCINERATOR READER  (read only)
================================

What it does
  Reads the Afterburner TO-H1 PLC (Siemens S7-300) once a second and shows the
  Incinerator Monitor app with live data. It never writes to the PLC.

Setup
  1. Unzip this folder anywhere on the PC that can reach the PLC, e.g. C:\IncineratorReader
  2. Open config.json in Notepad and set "plcIp" to the PLC's IP address. Save.
  3. Double-click IncineratorReader.exe. A black window opens showing the status.
     Leave it open. Closing the window stops the reader.
  4. On this PC open a browser at   http://localhost:8080
     On other PCs/phones on the same network use   http://<this PC's IP>:8080

If Windows asks about the firewall, allow access on private networks so other
PCs and phones can open the app.

The status window shows "Connected to PLC" when it is reading. If it shows
"Connection failed", check the PLC IP, the cable and that this PC is on the
same network range as the PLC.
