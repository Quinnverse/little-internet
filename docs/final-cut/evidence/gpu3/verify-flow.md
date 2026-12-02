# verify-flow (real-time, ordinary browser)

Base: http://127.0.0.1:8789  
Marker: `PRIVATE-ef97da7d10`  
Result: **24 passed, 0 failed**

| Check | Result | Detail |
|---|---|---|
| front door: a new home opens with the Starry Cabinet style | PASS |  |
| GPU: Chrome is not using a software renderer | PASS | Google Inc. (Apple); ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version); frame time p50 33.3 ms, p95 50.1 ms |
| Star Hill: input pill says the input was a mouse | PASS |  |
| the print is kept privately and hung in the room | PASS |  |
| reload: the home is still there (data restored from the device) | PASS |  |
| journal: the private entry stays private, the star entry is public | PASS |  |
| publish: the real server accepted the site and gave it an address | PASS | http://127.0.0.1:8789/@rowan/ |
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
| export ZIP: has page, style, scripts, feed, data, 3D room runtime | PASS | assets/2lj26q6gss.png assets/bt9lm4u9nl.png assets/d8yzef0zao.png feed.xml ghost.js index.html posts/a-star-for-the-way-home.html room.js site.js site.json style.css |
| offline copy: the 3D room produced a non-empty WebGL frame | PASS | 1280x800, 575 sampled colours, 4096 opaque samples |
| offline copy from a folder (file://): the page and the diary excerpt are there | PASS |  |
| offline copy on a plain static host: page loads | PASS |  |
| offline copy: the entry page opens | PASS |  |
| offline copy never asked the platform server for anything | PASS |  |
| no uncaught page errors during the run | PASS |  |

Google Chrome with the Mac GPU, a mouse for the drawing. Not a real phone, not a real camera, not Safari.
