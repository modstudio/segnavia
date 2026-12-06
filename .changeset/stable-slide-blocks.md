---
'@segnavia/format': minor
'@segnavia/html': minor
---

Mint missing block ids within their owning node. In decks, pages, flows, parts, templates and books, minted block ids change form once from `<rootId>-<n>` to `<nodeId>-<n>`. In decks, adding, editing or reordering other slides no longer renumbers a slide's minted block ids. Host-supplied ids are unaffected.
