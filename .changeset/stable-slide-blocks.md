---
'@segnavia/format': minor
'@segnavia/html': minor
---

Mint missing block ids within their owning node. In decks, minted block ids change form once from `<rootId>-<n>` to `<slideId>-<n>`, so adding or reordering other slides no longer renumbers them. Host-supplied ids are unaffected.
