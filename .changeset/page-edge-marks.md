---
'@segnavia/format': patch
'@segnavia/frame': patch
'@segnavia/layout': patch
---

Preflight facts `pages[].first` and `.last` now name, at each page edge, the nearest `data-segnavia-id` ancestor of the page's first and last content, inline marks included. Content is text and replaced elements in logical order, and side notes are skipped. Before, the facts named boundary blocks only.

format adds the `PageList` value (`{ version: 1, pages: { first, last }[] }`) and `pageListFromFacts`, which turns preflight facts into a list and refuses a page with no marked range. Saved plans are unaffected, because the new per-line measurements are left out of the plan input fingerprint.
