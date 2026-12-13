---
'@segnavia/format': patch
'@segnavia/frame': patch
'@segnavia/render': patch
---

`pagesPdf` and `pagePdf` impose a printed `Document`'s composed pages from the Document's imposition or the render call's imposition. Printed and plain pages occupy one sequence.

The render refuses a Document and call imposition together, conflicting Document impositions, differing bleed or safe values, mismatched cells, unsupported fit or fold values, and missing print paper, naming how to clear each refusal.
