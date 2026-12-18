---
'@segnavia/frame': minor
'@segnavia/format': patch
---

Paginate author CSS column containers in reading order. A flow child or any element inside it with a computed `column-count` above one now breaks across pages column by column, with `column-span: all` children spanning the full width, instead of being balanced by the browser over the whole flow. Column structures that cannot be placed exactly in page windows refuse, naming the element and property and what clears it: nested containers (including CSS columns inside a `data-columns` block), containers whose block extents overlap, `column-fill: auto` with a definite block size, spanners that are not direct children, non-uniform ancestor transforms, column rules, inline borders, painted backgrounds and counts above 12.
