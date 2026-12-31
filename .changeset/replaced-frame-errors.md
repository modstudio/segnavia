---
"@segnavia/frame": patch
---

A redrawn paper or book no longer reports an error for a frame it has already
replaced. When `serveFrame` was still pending as the element redrew, its late
refusal was raised as if the frame now shown had failed.
