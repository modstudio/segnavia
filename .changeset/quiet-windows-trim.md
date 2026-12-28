---
'@segnavia/frame': patch
'@segnavia/render': patch
'@segnavia/format': patch
---

Composing a book whose chapters are wrapped in containers no longer copies the whole chapter onto every page: each page holds only what it shows. Boxes outside the page remain as empty placeholders, so read an element's content from the page that shows it. Tables, flex, grid and column layouts, composed paragraphs and chapters that use counters stay whole. A box that is not drawn is no longer measured for overflow.
