---
'@segnavia/render': patch
'@segnavia/format': patch
---

RENDER_OPTION_SCHEMAS and parseRenderCallOptions now cover deckPdf and deckVideo, and DeckPdfOptions is exported alongside the schema-derived DeckVideoOptions.
deckPdf keeps its CSP nonce host-only: typed hosts can pass it, while the exported data schema and JSON Schema exclude it.
IMAGE_DRAWING_VERSION and COVER_DRAWING_VERSION rise together because the recorded render drawing inputs changed.

When deckVideo options contain both an invalid data field and invalid host-only slots, the data-field refusal is now reported first.
