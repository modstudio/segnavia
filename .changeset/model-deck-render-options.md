---
'@segnavia/render': patch
'@segnavia/format': patch
---

RENDER_OPTION_SCHEMAS and parseRenderCallOptions now cover deckPdf and deckVideo, and DeckPdfOptions is exported alongside the schema-derived DeckVideoOptions.
deckPdf keeps its CSP nonce host-only: typed hosts can pass it, while the exported data schema and JSON Schema exclude it.
deckPdf models every notesPaper print field at the option boundary. Invalid notesPaper fields move earlier while keeping print preparation's existing "The notesPaper setting is invalid" refusal sentence.
deckPdf layout values outside slides or notes, forms values other than refuse, and invalid imposition values are now refused at the option boundary.
deckPdf and deckVideo now refuse an `asOf.zone` that `Intl.DateTimeFormat` does not accept, following the same zone rule as the other render option schemas.
IMAGE_DRAWING_VERSION and COVER_DRAWING_VERSION rise together because the recorded render drawing inputs changed.

When deckVideo options contain both an invalid data field and invalid host-only slots, the data-field refusal is now reported first.
