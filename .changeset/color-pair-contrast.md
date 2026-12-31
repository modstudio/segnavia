---
"@segnavia/format": minor
"@segnavia/html": minor
---

A brand can pair its text and background colors in `tokens.colorPairs`, and
`colorPairContrast(tokens)` returns each pair's WCAG 2.2 contrast ratio and
whether it passes for body and for large text. A low ratio is reported and
never refused. A pair naming an unknown color is refused when the brand and
document styles merge. `exportDesignTokens` and `importDesignTokens` carry the
pairs, and `brandSpecimen` shows each one with its ratio.
