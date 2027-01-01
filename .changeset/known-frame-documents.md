---
"@segnavia/format": minor
"@segnavia/frame": minor
---

A page, book, paper, printed page, stage or player now takes messages only from
the document the library wrote into its frame. When author scripts are refused
and an outside page replaces that document, for example through a refresh in the
page's own HTML, everything it sends is ignored: heights, keys, readiness,
selections, reports and followed links. Hosts change nothing. Frames that run
author scripts work as before.

The `FrameOptions` type changes: `linkToken` is replaced by `documentToken`, the
token a document sends with every message, and `reportLinks`, which reports
followed links. A document a host builds by hand for `writeFrameDocument` now
names its `documentToken`, which is `undefined` when it has none.

Cached covers, pages and slide pictures are drawn again once.
