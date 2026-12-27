---
'@segnavia/format': patch
'@segnavia/frame': patch
'@segnavia/layout': patch
---

Honor computed orphan and widow constraints on paragraphs nested inside block wrappers when paginating books and printed pages. Page breaks can change, so a saved plan for a wrapped document must be computed again.
