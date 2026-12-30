---
'@segnavia/idml': minor
'@segnavia/format': minor
'@segnavia/html': minor
---

Import instruction styles as directions. A new optional `directions` question and `IdmlDirectionsAnswer` name the paragraph and character styles whose text is a direction; each becomes a declared direction type with that text style. `directionLayout.arrangement` is new: `columns`, the default, arranges adjacent directions as before, and `flow` leaves each where it is in the text, with no columns, table or centering. The import sets `flow`. `@segnavia/html` exports `hasContent`, the test for whether a direction shows anything.
