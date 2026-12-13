---
'@segnavia/format': patch
'@segnavia/frame': patch
---

Browser print imposes a printed `Document`'s composed pages. `printPages` places each composed page in its own cell, aligning its trim to the cell's trim. Printed and plain inputs share one page sequence.

- The imposition argument is optional. A printed `Document` that declares its own `imposition` uses it.
- Giving both the Document's imposition and the call's is refused.
- A cell that differs from the printed paper, a `fit` other than `contain`, or a fold is refused, with the action that clears it.

`@segnavia/format` adds:

- `imposeComposedPages`, which maps per-input composed page counts onto an imposition;
- `printedPagePlacementLayout`, the trim-aligned placement of a printed page;
- `printedPagePrint` and `printedPageViewport`, which read a page's print paper or refuse without it.
