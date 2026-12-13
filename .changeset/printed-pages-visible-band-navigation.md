---
'@segnavia/frame': patch
---

A Printed Pages viewer that grows to its content now navigates and fits by its visible band, as windowing already did. Setting `page`, `goToRecord` and keyboard navigation scroll the nearest scrolling ancestor, or the window, to put the paper at the top of the band. `fit: 'page'` fits one paper into the band's height, capped by the viewer's max block size. A self-scrolling viewer is unchanged.
