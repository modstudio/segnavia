---
'@segnavia/format': patch
'@segnavia/render': patch
---

Export the host `Limits` schema and the serializable `pagePdf` and `pagesPdf` option schemas, parser, and JSON Schema generator. Malformed metadata and imposition options now produce `RenderRefusedError` instead of exposing a raw Zod error. Drawing versions rise because drawing-source option parsers changed, with no visual change.
