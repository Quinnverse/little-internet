# verify-flow (real-time, ordinary browser)

Base: http://127.0.0.1:8787  
Marker: `PRIVATE-2bcf5ef96f`  
Result: **23 passed, 0 failed**

| Check | Result | Detail |
|---|---|---|
| front door: a new home opens with the Starry Cabinet style | PASS |  |
| Star Hill: input pill says the input was a mouse | PASS |  |
| the print is kept privately and hung in the room | PASS |  |
| reload: the home is still there (data restored from the device) | PASS |  |
| journal: the private entry stays private, the star entry is public | PASS |  |
| publish: the real server accepted the site and gave it an address | PASS | http://127.0.0.1:8787/@rowan/ |
| neighbours: saved friend badges and joined the webring (real server) | PASS | 3 homes were listed |
| public page: shows the star entry (excerpt) and its entry page carries the full diary text | PASS |  |
| public page: shows the owner's own About text, not placeholder copy | PASS |  |
| public page: friend badges and the webring are present | PASS | 2 friend links, 3 ring links |
| public page: the private entry marker is absent | PASS |  |
| public page at 390 px: no horizontal scroll | PASS |  |
| server files (index, site.json, feed, style) contain no private marker | PASS |  |
| server site.json lists exactly the public entries | PASS |  |
| export ZIP: private marker appears in no file | PASS |  |
| export ZIP: every image in assets/ is used by a public page (the private photo is not there) | PASS | 3 image(s) (the star print and the saved friend badge); unreferenced: none |
| export ZIP: has page, style, scripts, feed, data, 3D room runtime | PASS | assets/74uyt98pz5.png assets/9w2wdi8d52.png assets/rlieixynju.png feed.xml ghost.js index.html posts/a-star-for-the-way-home.html room.js site.js site.json style.css |
| offline copy from a folder (file://): the page and the diary excerpt are there | PASS |  |
| offline copy: a canvas exists or room.js is referenced (weak check, written as "3D runtime ran" in this run; it does not prove the 3D room rendered) | PASS |  |
| offline copy on a plain static host: page loads | PASS |  |
| offline copy: the entry page opens | PASS |  |
| offline copy never asked the platform server for anything | PASS |  |
| no uncaught page errors during the run | PASS |  |

Headless Chromium with a software GPU, a mouse for the drawing. Not a real phone, not a real camera, not Safari.
