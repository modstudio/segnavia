---
'@segnavia/render': patch
'@segnavia/format': patch
---

RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover proofImage, pdfPageImage, stampPdf and mergePdfs. Their public option types derive their data fields from the exported schemas, while proof profiles, stamp fonts and other live host values stay out of JSON Schema.

parseRenderCallOptions is now the only render-options parser. It keeps the existing stampPdf watermark-or-protection, mergePdfs metadata, and pdfPageImage page, width and box refusal sentences. pagesPdf no longer parses already-parsed options a second time.

Format raises the image and cover drawing versions because render option inputs changed.
