---
"@segnavia/format": patch
"@segnavia/render": patch
---

Print a document that holds several identical `backdrop-filter` boxes.
Chromium stores their equal pictures once, and the print refused as if the
others were missing. `effects.report.raster` counts the stored pictures, so
boxes with equal pixels count once. The cover and image drawing versions rise
because the render code they cover changed; drawings look the same.
