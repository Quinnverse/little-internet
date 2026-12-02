# Live read-only check (final deploy)

- At: 2026-12-02 19:15 CST
- Base: https://preview-little.quinnverse.tech
- Result: **13 passed, 0 failed**
- Raw: `live-readonly.json`

| Check | Result | Detail |
|---|---|---|
| HTTPS with a valid certificate | PASS | |
| plain HTTP redirects to HTTPS | PASS | 301 https://preview-little.quinnverse.tech/ |
| healthz | PASS | {"status":"ok","sites":6} 22 ms |
| app shell loads | PASS | 23 ms, 1.0 KB |
| deployed bundle is the same build as local dist | PASS | identical file names |
| built 3D models and vision files are served | PASS | |
| app shell cache header present | PASS | no-cache |
| webring API answers | PASS | 3 homes |
| @the-book-nook: page loads, CSP sandbox | PASS | 27 ms, 13 KB |
| @somewhere-by-the-sea: page loads, CSP sandbox | PASS | 66 ms, 18 KB |
| @the-midnight-internet: page loads, CSP sandbox | PASS | 26 ms, 26 KB |
| path traversal refused | PASS | 404 |
| security headers on the app shell | PASS | x-content-type-options, HSTS, referrer-policy |
