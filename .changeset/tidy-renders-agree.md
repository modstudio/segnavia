---
'@segnavia/format': patch
'@segnavia/render': patch
---

PagePdfOptions and PagesPdfOptions now accept the output of RENDER_OPTION_SCHEMAS.pagePdf and .pagesPdf parse() under exactOptionalPropertyTypes, including preflight, and optional option fields accept an explicit undefined. Passing parsed preflight options to the renderer no longer refuses them, and an explicitly undefined optional callback, such as preflight.report, is treated as absent.

The image and cover drawing versions rose because drawing source changed, with no visual change.
