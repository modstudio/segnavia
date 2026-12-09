---
'@segnavia/format': patch
'@segnavia/render': patch
---

RENDER_OPTION_SCHEMAS and renderOptionJsonSchemas now export the serializable options for pageImage, coverImage and slideImage. parseRenderCallOptions validates those calls with the same schemas used by the renderer, while PageImageOptions, CoverImageOptions and SlideImageOptions derive their data fields from the schema outputs and layer host-only fields on top.

The image and cover drawing versions rose because these renderer inputs now pass through the exported option schemas, with no visual change.
