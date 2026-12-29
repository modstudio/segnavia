---
'@segnavia/format': patch
'@segnavia/frame': patch
---

A slot set on an SVG text path now fits against the length of its path: it
shrinks to fit, reports overflow, and a line that is still too long is drawn
whole along a continued copy of the path instead of losing letters. A composed book now measures an `svg` block as one
box, so text set inside a drawing no longer splits it into lines.
