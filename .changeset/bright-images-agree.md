---
'@segnavia/format': patch
'@segnavia/render': patch
---

RENDER_OPTION_SCHEMAS and renderOptionJsonSchemas now export the serializable options for pageImage, coverImage and slideImage. parseRenderCallOptions validates those calls with the same schemas used by the renderer, while PageImageOptions, CoverImageOptions and SlideImageOptions derive their data fields from the schema outputs and layer host-only fields on top.

The image schemas now refuse formats outside each call's enum (including JPEG for coverImage), qualities that are not integers from 0 through 100, non-positive scale and width values, and non-positive or fractional coverImage widths at options parse; those values previously reached the renderer. A malformed image preflight now names pageImage, coverImage or slideImage where it previously named pagePdf.

For inputs with several faults, schema field order can change the first refusal. A new format, quality, scale or width refusal can surface before a watermark refusal; pageImage reports omitBackground before page, slideImage reports limits before omitBackground, and coverImage reports the transparent-JPEG rule before width. The transparent-JPEG sentence itself is unchanged.

The image and cover drawing versions rose because these renderer inputs now pass through the exported option schemas, with no visual change.
