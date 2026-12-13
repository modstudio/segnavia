---
'@segnavia/format': patch
'@segnavia/html': patch
---

A motif version whose `lang` is `zxx` (no linguistic content) now fits a page or placement of any language, and a page with no language. The choice order is exact language, then primary subtag, then `zxx`, with `when` specificity ranking within each step. `chooseMotifVersion` reports the reading language as `lang`.

The expanded element of a `zxx` version takes the surrounding language. It carries `lang` only when the placement's own language differs from the page's. Nested motifs see the surrounding language, while the data hook receives it or `zxx` when there is none. A motif with only one language keeps today's behavior.
