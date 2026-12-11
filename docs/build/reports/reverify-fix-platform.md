# reverify-fix-platform
Re-ran the original repros on :3140. Confirmed fixed: qa-glitches-03, 02 (stress), glitches-07, stress-01, stress-05, glitches-09, glitches-08, glitches-10, glitches-04 (API side), glitches-01 (server side), usability-02 (holdUntil exposed; UI not checked), usability-03 (server undo works), glitches-06 (server copy).
Not fixed: stress-03 (only bounded; future days still unbounded), stress-06 (malformed %00%ff path still returns HTML 400).
