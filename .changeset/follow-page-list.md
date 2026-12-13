---
'@segnavia/format': patch
'@segnavia/frame': patch
'@segnavia/layout': patch
'@segnavia/render': patch
---

pagePdf and each pagesPdf input can now follow a saved PageList. Composition forces each saved page start, refuses lists that cannot be applied or whose final ranges differ, and leaves pagination unchanged when no list is supplied.
