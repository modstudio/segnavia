---
'@segnavia/render': patch
---

Finishing a PDF no longer reads every page's drawing commands when the file holds no soft mask, which makes a long book faster to render with the same output.
