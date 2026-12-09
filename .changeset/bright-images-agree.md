---
'@segnavia/format': patch
'@segnavia/render': patch
---

RENDER_OPTION_SCHEMAS and renderOptionJsonSchemas now export the serializable options for pageImage, coverImage and slideImage. parseRenderCallOptions validates those calls with the same schemas used by the renderer, while PageImageOptions, CoverImageOptions and SlideImageOptions derive their data fields from the schema outputs and layer host-only fields on top.

The image schemas now refuse formats outside each call's enum (including JPEG for coverImage), qualities that are not integers from 0 through 100, non-positive scale and width values, and non-positive or fractional coverImage widths at options parse; those values previously reached the renderer. They also newly refuse non-string edition or css, non-array origins, non-number boundMs or moment, non-boolean waitForPageReady or preferCssPageSize, and malformed effects or asOf shapes. A malformed image preflight now names pageImage, coverImage or slideImage where it previously named pagePdf.

All schema calls now validate asOf.zone with AsOfZone; pageImage, coverImage, pagePdf and pagesPdf gain that refusal at options parse. For inputs with several faults, a newly validated image field can surface before a limits, progress, preflight or watermark refusal, and coverImage can report the transparent-JPEG rule before an invalid width. The transparent-JPEG sentence itself is unchanged.

The image and cover drawing versions rose because these renderer inputs now pass through the exported option schemas, with no visual change.
