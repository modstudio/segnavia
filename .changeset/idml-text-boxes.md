---
'@segnavia/idml': minor
'@segnavia/format': minor
'@segnavia/html': minor
---

Import paragraph shading and borders as text-style `shading`, `border`, `padding` and `boxWidth`. Borders were not imported before. A text style's `padding` also takes a size per logical side, `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`; one size keeps working, and `@segnavia/format` exports `PADDING_SIDES`, `isPaddingSides` and `PaddingSides`. Shading colours are now hex with their tint mixed in. Adjacent imported boxes with the same settings join, and a border adds its own width to the box. What the settings cannot say stays CSS or is reported.
