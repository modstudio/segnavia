---
'@segnavia/html': minor
'@segnavia/frame': patch
'@segnavia/format': patch
---

A printed document whose flow has a heading no longer gains an empty extra paper from the hidden heading-destination links. The links now sit outside the composed flow as in books, so a one-page printed document fits its pages limit again while PDF named destinations and the outline are unchanged.

Breaking: `printedSectionFlows` and `printedSectionOutlineHtml` now return `{ html, destinations }` and no longer embed the targets block. Place the destinations outside the measured flow with the newly exported `targetLinksForIdsHtml` builder.

`IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise from 6 to 7, so hosts redraw kept page and cover pictures once.
