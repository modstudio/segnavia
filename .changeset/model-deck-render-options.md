---
'@segnavia/render': patch
---

RENDER_OPTION_SCHEMAS and parseRenderCallOptions now cover deckPdf and deckVideo, and DeckPdfOptions is exported alongside the schema-derived DeckVideoOptions.

When deckVideo options contain both an invalid data field and invalid host-only slots, the data-field refusal is now reported first.
