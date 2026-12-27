---
'@segnavia/frame': patch
'@segnavia/render': patch
'@segnavia/format': patch
---

Composing a book whose chapters are wrapped in containers no longer copies the whole chapter onto every page: each page holds only what it shows, unless a table, flex, grid, column layout or counter requires the whole copy. A box that is not drawn is no longer measured for overflow.
