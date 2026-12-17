---
'@segnavia/format': patch
'@segnavia/render': patch
---

Book and printed-page composition now run until the render's own bound (`boundMs`) instead of failing after 30 seconds. Format raises the image and cover drawing versions because the render's drawing inputs changed, with no visual change.
