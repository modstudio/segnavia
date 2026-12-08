---
'@segnavia/format': patch
'@segnavia/render': patch
---

Export the host `Limits`, `OriginApproval`, and `PreflightProfileInput` schemas and the serializable `pagePdf` and `pagesPdf` option schemas, parser, and JSON Schema generator. Malformed metadata and imposition options now produce `RenderRefusedError` instead of exposing a raw Zod error. Wrong-typed serializable render fields now use authored option-path refusals; the existing authored refusals, including `moment`'s finite-epoch sentence, stay unchanged. Drawing versions rise because drawing-source option parsers changed, with no visual change.
