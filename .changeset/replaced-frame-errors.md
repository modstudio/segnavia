---
"@segnavia/frame": patch
---

A page, paper or book no longer reports an error for a frame it has already
replaced or removed. When `serveFrame` was still pending as the element redrew
or was cleared, its late refusal was raised as if it belonged to what the
element now shows.
