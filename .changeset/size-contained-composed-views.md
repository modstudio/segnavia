---
'@segnavia/frame': patch
'@segnavia/format': patch
---

Composed page windows, repeated table headers and page notes are now size-contained, so printing never splits them again at a sheet edge. Content whose box lays out taller than it paints, such as a scaled wrapper, no longer drops entries from the bottom of a printed page. Other printed pages can shift by under a pixel where printing used to split a view. Format raises the image and cover drawing versions because composed views changed, so stored cover digests change and kept page and cover pictures are redrawn once.
