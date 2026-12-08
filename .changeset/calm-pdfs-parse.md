---
'@segnavia/format': patch
'@segnavia/render': patch
---

Export the host `Limits`, `OriginApproval`, and `PreflightProfileInput` schemas and the serializable `pagePdf` and `pagesPdf` option schemas, parser, and JSON Schema generator. Malformed metadata and imposition options now produce `RenderRefusedError` instead of exposing a raw Zod error. Wrong-typed serializable render fields now use authored option-path refusals; the existing authored refusals, including `moment`'s finite-epoch sentence, stay unchanged. When options carry several faults, the first one reported can differ from before; for example, an imposition with both an out-of-range paper and too many cells now names the paper first. Drawing versions rise because drawing-source option parsers changed, with no visual change.
