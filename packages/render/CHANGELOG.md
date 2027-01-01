# @segnavia/render

## 0.81.0

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/format@0.81.0
  - @segnavia/frame@0.81.0
  - @segnavia/html@0.81.0
  - @segnavia/layout@0.81.0

## 0.80.1

### Patch Changes

- 93000a7: Print a document that holds several identical `backdrop-filter` boxes.
  Chromium stores their equal pictures once, and the print refused as if the
  others were missing. `effects.report.raster` counts the stored pictures, so
  boxes with equal pixels count once. The cover and image drawing versions rise
  because the render code they cover changed; drawings look the same.
- e2c936f: Finishing a PDF no longer reads every page's drawing commands when the file holds no soft mask, which makes a long book faster to render with the same output.
- Updated dependencies [93000a7]
- Updated dependencies [8c7df85]
  - @segnavia/format@0.80.1
  - @segnavia/frame@0.80.1
  - @segnavia/html@0.80.1
  - @segnavia/layout@0.80.1

## 0.80.0

### Minor Changes

- b35b927: Print every chunk of `bookPdf(book, { chunks: 'parts' })` from one composed tab, and measure print overflow inside the page. Remove `replayPlanSlice` and `PlanSlice` from layout, the book build's `flowIds` from html, and the paginated book document's page range, `sliceName`, `pageTargets` and `flowPixelPhases` from frame. Raise the cover and image drawing versions.

### Patch Changes

- Updated dependencies [3d780c1]
- Updated dependencies [b35b927]
  - @segnavia/format@0.80.0
  - @segnavia/html@0.80.0
  - @segnavia/frame@0.80.0
  - @segnavia/layout@0.80.0

## 0.79.0

### Patch Changes

- Updated dependencies [567bcf2]
- Updated dependencies [44b8fb4]
  - @segnavia/format@0.79.0
  - @segnavia/frame@0.79.0
  - @segnavia/html@0.79.0
  - @segnavia/layout@0.79.0

## 0.78.0

### Patch Changes

- Updated dependencies [8f01114]
  - @segnavia/format@0.78.0
  - @segnavia/html@0.78.0
  - @segnavia/frame@0.78.0
  - @segnavia/layout@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [1354785]
- Updated dependencies [a8ae4e5]
  - @segnavia/format@0.77.0
  - @segnavia/html@0.77.0
  - @segnavia/frame@0.77.0
  - @segnavia/layout@0.77.0

## 0.76.0

### Minor Changes

- f517f90: Book and printed sections can select a named style set with document style fallback.
  Book parts pass their selection to descendants. Web readers can call
  `resolveSectionStyles(document, section, brand)` to resolve the effective styles.
  Image and cover drawing versions rise to 106.

### Patch Changes

- Updated dependencies [f517f90]
  - @segnavia/format@0.76.0
  - @segnavia/html@0.76.0
  - @segnavia/frame@0.76.0
  - @segnavia/layout@0.76.0

## 0.75.0

### Patch Changes

- Updated dependencies [3b1953e]
- Updated dependencies [72f17b5]
- Updated dependencies [6bbd2f7]
- Updated dependencies [1641ec4]
- Updated dependencies [a9ec19e]
- Updated dependencies [b3f19bd]
  - @segnavia/format@0.75.0
  - @segnavia/html@0.75.0
  - @segnavia/frame@0.75.0
  - @segnavia/layout@0.75.0

## 0.74.0

### Patch Changes

- Updated dependencies [4834d61]
  - @segnavia/format@0.74.0
  - @segnavia/html@0.74.0
  - @segnavia/frame@0.74.0
  - @segnavia/layout@0.74.0

## 0.73.0

### Patch Changes

- Updated dependencies [0eec448]
  - @segnavia/format@0.73.0
  - @segnavia/html@0.73.0
  - @segnavia/frame@0.73.0
  - @segnavia/layout@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [3e3e845]
- Updated dependencies [741046b]
  - @segnavia/html@0.72.0
  - @segnavia/format@0.72.0
  - @segnavia/frame@0.72.0
  - @segnavia/layout@0.72.0

## 0.71.0

### Patch Changes

- Updated dependencies [563bfde]
- Updated dependencies [065431e]
- Updated dependencies [e63cdc9]
- Updated dependencies [d9e6966]
- Updated dependencies [e0a45c4]
  - @segnavia/format@0.71.0
  - @segnavia/html@0.71.0
  - @segnavia/frame@0.71.0
  - @segnavia/layout@0.71.0

## 0.70.0

### Patch Changes

- Updated dependencies [e953746]
- Updated dependencies [e953746]
- Updated dependencies [5d60d75]
- Updated dependencies [5d60d75]
- Updated dependencies [206a5b7]
- Updated dependencies [e4e7a1c]
- Updated dependencies [45d544b]
  - @segnavia/format@0.70.0
  - @segnavia/html@0.70.0
  - @segnavia/frame@0.70.0
  - @segnavia/layout@0.70.0

## 0.69.12

### Patch Changes

- The cover and image drawing versions rise to 86, so hosts that cache drawings by
  version redraw them once.
- 40512dd: Declare `deliveries` with a name and a `labels` map by language. Mark a block
  or span with `data-segnavia-delivery` to print its label in its own direction
  on screen and in print. Document parsing refuses undeclared deliveries.
- e21d52d: A paragraph text style can name a font and settings for each language with
  `languages`. Phrases in another script are wrapped with their own `lang` and
  `dir`, so each takes its font and a closing mark stays at the sentence's end.
  `surroundingMarks` decides whether quotes and brackets around a phrase go with
  it.
- d645b68: Flowing book sections can use `opener` to show artwork over a real heading.
  The section title feeds contents and running heads. A head template can
  use the section’s `kavana`. With print preflight enabled, missing artwork
  is an error by default. Set `opener-artwork` to `off` for text openers.
- Updated dependencies [40512dd]
- Updated dependencies [a253ba1]
- Updated dependencies [80c496a]
- Updated dependencies [e21d52d]
- Updated dependencies [d645b68]
  - @segnavia/format@0.69.12
  - @segnavia/html@0.69.12
  - @segnavia/frame@0.69.12
  - @segnavia/layout@0.69.12

## 0.69.11

### Patch Changes

- 10a92d3: Previews and prints keep working when a host's build renames segnavia's
  functions or splits them over files. The built packages now carry the name and
  source of every function a page script is assembled from, so hosts need no
  `keepNames` or single-chunk settings. This adds about 350 KB to a minified host
  bundle before compression. A page script that fails with a script error now says
  which part failed, such as `page composer: x is not defined`.

  The cover and image drawing versions rise to 81, so hosts that cache drawings by
  version redraw them once.

- Updated dependencies [10a92d3]
  - @segnavia/format@0.69.11
  - @segnavia/html@0.69.11
  - @segnavia/layout@0.69.11
  - @segnavia/frame@0.69.11

## 0.69.10

### Patch Changes

- 922add4: Text on a path marked `data-path-align="ink-center"` is centred on the letters
  printed, and the slot report gives each fitted path line its final size and drawn
  length in `lines`.

  A paginated page with a shrink, truncate or refuse slot no longer spends forty
  retries on the hidden copy of its source before printing.

  The cover and image drawing versions rise to 80, so hosts that cache drawings by
  version redraw them once.

- Updated dependencies [922add4]
  - @segnavia/format@0.69.10
  - @segnavia/html@0.69.10
  - @segnavia/frame@0.69.10
  - @segnavia/layout@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [d79e477]
  - @segnavia/frame@0.69.9
  - @segnavia/format@0.69.9
  - @segnavia/html@0.69.9
  - @segnavia/layout@0.69.9

## 0.69.8

### Patch Changes

- Updated dependencies [6d1ad55]
  - @segnavia/format@0.69.8
  - @segnavia/frame@0.69.8
  - @segnavia/html@0.69.8
  - @segnavia/layout@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [61ea8d3]
  - @segnavia/frame@0.69.7
  - @segnavia/format@0.69.7
  - @segnavia/html@0.69.7
  - @segnavia/layout@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [8365b4c]
  - @segnavia/frame@0.69.6
  - @segnavia/format@0.69.6
  - @segnavia/html@0.69.6
  - @segnavia/layout@0.69.6

## 0.69.5

### Patch Changes

- d4f3a39: Composing a book whose chapters are wrapped in containers no longer copies the whole chapter onto every page: each page holds only what it shows. Boxes outside the page remain as empty placeholders, so read an element's content from the page that shows it. Tables, flex, grid and column layouts, composed paragraphs and chapters that use counters stay whole. A box that is not drawn is no longer measured for overflow.
- Updated dependencies [d4f3a39]
  - @segnavia/frame@0.69.5
  - @segnavia/format@0.69.5
  - @segnavia/html@0.69.5
  - @segnavia/layout@0.69.5

## 0.69.4

### Patch Changes

- Updated dependencies [cbb9ea6]
  - @segnavia/html@0.69.4
  - @segnavia/frame@0.69.4
  - @segnavia/format@0.69.4
  - @segnavia/layout@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [bcc2fc2]
  - @segnavia/frame@0.69.3
  - @segnavia/format@0.69.3
  - @segnavia/layout@0.69.3
  - @segnavia/html@0.69.3

## 0.69.2

### Patch Changes

- Updated dependencies [a995765]
  - @segnavia/format@0.69.2
  - @segnavia/frame@0.69.2
  - @segnavia/layout@0.69.2
  - @segnavia/html@0.69.2

## 0.69.1

### Patch Changes

- Updated dependencies [c36b9bf]
- Updated dependencies [c36b9bf]
  - @segnavia/frame@0.69.1
  - @segnavia/format@0.69.1
  - @segnavia/html@0.69.1
  - @segnavia/layout@0.69.1

## 0.69.0

### Patch Changes

- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/frame@0.69.0
  - @segnavia/format@0.69.0
  - @segnavia/html@0.69.0
  - @segnavia/layout@0.69.0

## 0.68.1

### Patch Changes

- Updated dependencies [f47e7e6]
- Updated dependencies [0e93ad6]
  - @segnavia/format@0.68.1
  - @segnavia/frame@0.68.1
  - @segnavia/layout@0.68.1
  - @segnavia/html@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [b476cba]
- Updated dependencies [e72e60e]
  - @segnavia/frame@0.68.0
  - @segnavia/format@0.68.0
  - @segnavia/layout@0.68.0
  - @segnavia/html@0.68.0

## 0.67.4

### Patch Changes

- Updated dependencies [513cb3d]
  - @segnavia/frame@0.67.4
  - @segnavia/format@0.67.4
  - @segnavia/html@0.67.4
  - @segnavia/layout@0.67.4

## 0.67.3

### Patch Changes

- Updated dependencies [edcebbf]
  - @segnavia/frame@0.67.3
  - @segnavia/format@0.67.3
  - @segnavia/html@0.67.3
  - @segnavia/layout@0.67.3

## 0.67.2

### Patch Changes

- Updated dependencies [24e5fec]
  - @segnavia/frame@0.67.2
  - @segnavia/format@0.67.2
  - @segnavia/html@0.67.2
  - @segnavia/layout@0.67.2

## 0.67.1

### Patch Changes

- 21a2093: Book and printed-page composition now run until the render's own bound (`boundMs`) instead of failing after 30 seconds. Format raises the image and cover drawing versions because the render's drawing inputs changed, with no visual change.
- Updated dependencies [e53ae78]
- Updated dependencies [21a2093]
  - @segnavia/format@0.67.1
  - @segnavia/frame@0.67.1
  - @segnavia/html@0.67.1
  - @segnavia/layout@0.67.1

## 0.67.0

### Patch Changes

- Updated dependencies [13091cb]
  - @segnavia/format@0.67.0
  - @segnavia/layout@0.67.0
  - @segnavia/frame@0.67.0
  - @segnavia/html@0.67.0

## 0.66.10

### Patch Changes

- Updated dependencies [5e05523]
  - @segnavia/frame@0.66.10
  - @segnavia/format@0.66.10
  - @segnavia/html@0.66.10
  - @segnavia/layout@0.66.10

## 0.66.9

### Patch Changes

- 054a30d: `bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about 20% below a single render on macOS and 7 to 16% below on a Linux CI runner.
- Updated dependencies [054a30d]
  - @segnavia/frame@0.66.9
  - @segnavia/layout@0.66.9
  - @segnavia/html@0.66.9
  - @segnavia/format@0.66.9

## 0.66.8

### Patch Changes

- Updated dependencies [da7ba7d]
- Updated dependencies [0ca01da]
  - @segnavia/frame@0.66.8
  - @segnavia/format@0.66.8
  - @segnavia/html@0.66.8
  - @segnavia/layout@0.66.8

## 0.66.7

### Patch Changes

- 3468c26: pagePdf and each pagesPdf input can now follow a saved PageList. Composition forces each saved page start, refuses lists that cannot be applied or whose final ranges differ, and leaves pagination unchanged when no list is supplied.
- ec57bfb: `pagesPdf` and `pagePdf` impose a printed `Document`'s composed pages from the Document's imposition or the render call's imposition. Printed and plain pages occupy one sequence.

  The render refuses a Document and call imposition together, conflicting Document impositions, differing bleed or safe values, mismatched cells, unsupported fit or fold values, and missing print paper, naming how to clear each refusal.

- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/format@0.66.7
  - @segnavia/frame@0.66.7
  - @segnavia/layout@0.66.7
  - @segnavia/html@0.66.7

## 0.66.6

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @segnavia/format@0.66.6
  - @segnavia/frame@0.66.6
  - @segnavia/html@0.66.6
  - @segnavia/layout@0.66.6

## 0.66.5

### Patch Changes

- 7d3c2e7: RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover proofImage, pdfPageImage, stampPdf and mergePdfs. Their public option types derive their data fields from the exported schemas, while proof profiles, stamp fonts and other live host values stay out of JSON Schema.

  parseRenderCallOptions is now the only render-options parser. It keeps the existing stampPdf watermark-or-protection, mergePdfs metadata, and pdfPageImage page, width and box refusal sentences. pagesPdf no longer parses already-parsed options a second time.

  Format raises the image and cover drawing versions because render option inputs changed.

- Updated dependencies [7d3c2e7]
  - @segnavia/format@0.66.5
  - @segnavia/frame@0.66.5
  - @segnavia/html@0.66.5
  - @segnavia/layout@0.66.5

## 0.66.4

### Patch Changes

- b905809: RENDER_OPTION_SCHEMAS and renderOptionJsonSchemas now export the serializable options for pageImage, coverImage and slideImage. parseRenderCallOptions validates those calls with the same schemas used by the renderer, while PageImageOptions, CoverImageOptions and SlideImageOptions derive their data fields from the schema outputs and layer host-only fields on top.

  The image schemas now refuse formats outside each call's enum (including JPEG for coverImage), qualities that are not integers from 0 through 100, non-positive scale and width values, and non-positive or fractional coverImage widths at options parse; those values previously reached the renderer. They also newly refuse non-string edition or css, non-array origins, non-number boundMs or moment, non-boolean waitForPageReady or preferCssPageSize, and malformed effects or asOf shapes. A malformed image preflight now names pageImage, coverImage or slideImage where it previously named pagePdf.

  All schema calls now validate asOf.zone with AsOfZone; pageImage, coverImage, pagePdf and pagesPdf gain that refusal at options parse. For inputs with several faults, a newly validated image field can surface before a limits, progress, preflight or watermark refusal, and coverImage can report the transparent-JPEG rule before an invalid width. The transparent-JPEG sentence itself is unchanged.

  The image and cover drawing versions rose because these renderer inputs now pass through the exported option schemas, with no visual change.

- 5c4c66e: RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover bookPdf and bookPlan, and BookPdfOptions and BookPlanOptions derive their serializable fields from those schemas.

  Malformed bookPdf and bookPlan breaks now refuse with `<call> options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.` instead of being accepted. When progress and a later data field are both malformed, the data-field refusal is reported first.

  HTML now exports the shared `AsOfZone` schema used by render option schemas and as-of input parsing.

  Format raises the image and cover drawing versions because render option inputs changed.

- 6d23b7c: RENDER_OPTION_SCHEMAS and parseRenderCallOptions now cover deckPdf and deckVideo, and DeckPdfOptions is exported alongside the schema-derived DeckVideoOptions.
  deckPdf keeps its CSP nonce host-only: typed hosts can pass it, while the exported data schema and JSON Schema exclude it.
  deckPdf models every notesPaper print field at the option boundary. Invalid notesPaper fields move earlier while keeping print preparation's existing "The notesPaper setting is invalid" refusal sentence.
  deckPdf layout values outside slides or notes, forms values other than refuse, and invalid imposition values are now refused at the option boundary.
  deckPdf and deckVideo now refuse an `asOf.zone` that `Intl.DateTimeFormat` does not accept, following the same zone rule as the other render option schemas.
  IMAGE_DRAWING_VERSION and COVER_DRAWING_VERSION rise together because the recorded render drawing inputs changed.

  When deckVideo options contain both an invalid data field and invalid host-only slots, the data-field refusal is now reported first.

- Updated dependencies [b905809]
- Updated dependencies [5c4c66e]
- Updated dependencies [6d23b7c]
  - @segnavia/format@0.66.4
  - @segnavia/html@0.66.4
  - @segnavia/frame@0.66.4
  - @segnavia/layout@0.66.4

## 0.66.3

### Patch Changes

- 98f17d6: PagePdfOptions and PagesPdfOptions now accept the output of RENDER_OPTION_SCHEMAS.pagePdf and .pagesPdf parse() under exactOptionalPropertyTypes, including preflight, and optional option fields accept an explicit undefined. Passing parsed preflight options to the renderer no longer refuses them, and an explicitly undefined optional callback, such as preflight.report, is treated as absent.

  The image and cover drawing versions rose because drawing source changed, with no visual change.

- Updated dependencies [98f17d6]
  - @segnavia/format@0.66.3
  - @segnavia/frame@0.66.3
  - @segnavia/html@0.66.3
  - @segnavia/layout@0.66.3

## 0.66.2

### Patch Changes

- b4ae229: Export the host `Limits`, `OriginApproval`, and `PreflightProfileInput` schemas and the serializable `pagePdf` and `pagesPdf` option schemas, parser, and JSON Schema generator. Malformed metadata and imposition options now produce `RenderRefusedError` instead of exposing a raw Zod error. Wrong-typed serializable render fields now use authored option-path refusals; the existing authored refusals, including `moment`'s finite-epoch sentence, stay unchanged. When options carry several faults, the first one reported can differ from before; for example, an imposition with both an out-of-range paper and too many cells now names the paper first. Drawing versions rise because drawing-source option parsers changed, with no visual change.
- Updated dependencies [b4ae229]
- Updated dependencies [721b5b2]
  - @segnavia/format@0.66.2
  - @segnavia/frame@0.66.2
  - @segnavia/html@0.66.2
  - @segnavia/layout@0.66.2

## 0.66.1

### Patch Changes

- Updated dependencies [1538e86]
  - @segnavia/format@0.66.1
  - @segnavia/frame@0.66.1
  - @segnavia/html@0.66.1
  - @segnavia/layout@0.66.1

## 0.66.0

### Minor Changes

- The styled components and the player now ship no appearance. The library owns behavior, structure and geometry. A host paints everything through documented parts, the geometry custom properties and state attributes. Keyboard focus and the drag insertion marker stay visible through `currentColor`.

  Breaking:

  - With no host CSS, the player and styled components draw no colors, fonts, borders, radii, shadows, scrims or transitions. Supply a stylesheet that paints the parts listed under "Styled element parts" in docs/architecture.md.
  - The `theme` attribute and the React `theme` prop are removed. Set `color-scheme` in host CSS instead.
  - `PLAYER_STYLE_PROPERTIES` and `deckVideo`'s `playerStyle` accept only geometry: `--segnavia-rail-size`, `--segnavia-stage-gutter`, `--segnavia-fit-reserve`, `--segnavia-bar-height`, `--segnavia-control-size`, `--segnavia-play-size` and `--segnavia-caption-size`. Other keys, including the removed appearance properties (`--segnavia-bg`, `--segnavia-surface`, `--segnavia-ink`, `--segnavia-muted`, `--segnavia-line`, `--segnavia-accent`, `--segnavia-accent-ink`, `--segnavia-radius`, `--segnavia-font`, `--segnavia-caption-align`, `--segnavia-caption-background`, `--segnavia-overlay-scrim`, `--segnavia-backdrop` and `--segnavia-shot-backdrop`), are refused, and the refusal points to `playerCss`. `--segnavia-shot-backdrop` still works as host CSS on the stage.
  - `deckVideo` takes the host's player stylesheet as `playerCss`. It refuses `captions` on without `playerCss`, and refuses `url(` and `@import` in it; pass fonts through `fonts`.
  - Slide canvases in the player are transparent unless the host sets `--segnavia-shot-backdrop`.

  New parts: `body`, `screen`, `sound-bar`, `caption-line`, `thumbnail-insert-before`, `thumbnail-insert-after`, `notes-panel`, `notes-label`, `notes-status`, `slide-settings-button`, `slide-menu-button`, `print-mark`, `slide-settings-list` and `slide-settings-panel` on the player and rail; `picker`, `size-option` and `orientation-option` on the paper picker; `time-separator`, `actions`, `segment-fill`, `thumbnail-preview`, `slide-settings-item`, `slide-settings-title`, `slide-settings-text`, `slide-settings-output`, `slide-settings-action`, `device-group`, `picker-label`, `picker-legend`, `orientation-group` and `notes-action` on the player and its parts, with `sound-segment-fill` on the sound track.

  A part with a state carries a second part name, formed from its base name and the state it mirrors: `segment-fill-done`, `segment-fill-current`, `segment-locked`, `segment-continuous` (and their `sound-` forms), `rail-more-before`, `rail-more-after`, `thumbnail-preview-current`, `slide-settings-action-done`, `device-option-checked`, `orientation-option-pressed` and `notes-button-pressed`, alongside the existing `thumbnail-current`, `word-current` and `word-spoken`. Every part is public API, listed in the parts table and checked.

  `DECK_VIDEO_RENDERER_VERSION` is 0.66.0, so deck videos re-render.

### Patch Changes

- Updated dependencies
  - @segnavia/frame@0.66.0
  - @segnavia/format@0.66.0
  - @segnavia/html@0.66.0
  - @segnavia/layout@0.66.0

## 0.65.0

### Minor Changes

- 8fdb207: Give each overlay caption line a dark, host-settable `--segnavia-caption-background` box and show its current word as a solid accent chip. Deck videos re-render with the new caption treatment.

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/frame@0.65.0
  - @segnavia/format@0.65.0
  - @segnavia/html@0.65.0
  - @segnavia/layout@0.65.0

## 0.64.0

### Minor Changes

- 040b063: Let deck videos carry the live player's custom properties to their captions.

### Patch Changes

- Updated dependencies [678a1f7]
- Updated dependencies [040b063]
  - @segnavia/frame@0.64.0
  - @segnavia/format@0.64.0
  - @segnavia/html@0.64.0
  - @segnavia/layout@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [50abc2a]
- Updated dependencies [d69f1c9]
  - @segnavia/frame@0.63.0
  - @segnavia/html@0.63.0
  - @segnavia/format@0.63.0
  - @segnavia/layout@0.63.0

## 0.62.0

### Minor Changes

- 346ffe1: Lay deck videos out at the selected device's CSS width and draw them at the
  requested output pixels, preserving the player's text, caption, and spacing
  proportions.
- 30046ed: Apply CSS, fonts, as-of values, placements, and slot fills to deck videos,
  refuse options that have no video meaning, and include every resolved picture
  input in a stable video basis. `assetBudget` is refused, because the video sets its own asset budget, and `fontLoad.report` now receives font failures from the
  video. Image slides and URL slides without the bridge no longer hang while
  waiting for an authoring frame that never reports ready.

### Patch Changes

- Updated dependencies [346ffe1]
- Updated dependencies [30046ed]
  - @segnavia/format@0.62.0
  - @segnavia/frame@0.62.0
  - @segnavia/html@0.62.0
  - @segnavia/layout@0.62.0

## 0.61.0

### Minor Changes

- 14a5a68: Render a deck's real player to a host-owned MP4 with deterministic frames,
  narration audio, captions, responsive frame sizes and a stable video basis.
  Narration stays offline through the host `assets` seam: the host lists `media`
  in `kinds` for each approved origin that serves narration audio.

### Patch Changes

- Updated dependencies [7b6b2d8]
- Updated dependencies [14a5a68]
  - @segnavia/format@0.61.0
  - @segnavia/html@0.61.0
  - @segnavia/frame@0.61.0
  - @segnavia/layout@0.61.0

## 0.60.3

### Patch Changes

- Updated dependencies [91840d7]
  - @segnavia/frame@0.60.3
  - @segnavia/format@0.60.3
  - @segnavia/html@0.60.3
  - @segnavia/layout@0.60.3

## 0.60.2

### Patch Changes

- Updated dependencies [85617c5]
  - @segnavia/frame@0.60.2
  - @segnavia/format@0.60.2
  - @segnavia/html@0.60.2
  - @segnavia/layout@0.60.2

## 0.60.1

### Patch Changes

- Updated dependencies [6469c74]
  - @segnavia/format@0.60.1
  - @segnavia/frame@0.60.1
  - @segnavia/html@0.60.1
  - @segnavia/layout@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies
- Updated dependencies [9caf89a]
- Updated dependencies
- Updated dependencies [c0b2a1f]
  - @segnavia/format@0.60.0
  - @segnavia/frame@0.60.0
  - @segnavia/html@0.60.0
  - @segnavia/layout@0.60.0

## 0.59.0

### Patch Changes

- Updated dependencies [9072044]
- Updated dependencies [df08514]
- Updated dependencies [2df9821]
- Updated dependencies [4551106]
  - @segnavia/html@0.59.0
  - @segnavia/format@0.59.0
  - @segnavia/frame@0.59.0
  - @segnavia/layout@0.59.0

## 0.58.0

### Minor Changes

- 5dae2d6: Let a style sheet carry a primary logo and host-named versions, draw it in pages, slides and parent furniture with `segnavia:logo`, and exchange it through the Segnavia design-token extension.
- 10cdfd4: Draw imposition crop and fold marks in `segnavia-paper`, using the pieces' shared press so bleed and cell placement match PDF output. Report omitted marks with a `marksomitted` event, exposed to Vue and as React `onMarksomitted`. Export the shared mark thickness from format and keep render output on that value.
- b7ec5d5: Name every refused `pagesPdf` input by index and document id, and allow explicit omission through `skipRefused` with a required report.
- 19bac8e: Let font sources return approved URL faces, route them through offline render assets, and let stages, players, controllers and slide thumbnails resolve a deck's fonts without copying URL-backed font bytes into every frame.
- acb205d: Report `compose`, `set`, `impose` and `finish` progress for PDF and image renders, including original input indexes for `pagesPdf`. This replaces compose progress `{ pages, total }` with render progress `{ stage, stages, done, total, input? }`; hosts must read `done` instead of `pages`.

### Patch Changes

- b1b1694: Resolve content text variables in continuous-book print furniture from their printed target destinations.
- d61d20c: Apply a book document's resolved page limit when validating saved and composed plans.
- Updated dependencies [5dae2d6]
- Updated dependencies [e7d824d]
- Updated dependencies [2f388da]
- Updated dependencies [b1b1694]
- Updated dependencies [10cdfd4]
- Updated dependencies [2db9010]
- Updated dependencies [53efe2d]
- Updated dependencies [a67bb3b]
- Updated dependencies [8d0c1e2]
- Updated dependencies [d61d20c]
- Updated dependencies [1fb1cbd]
- Updated dependencies [19bac8e]
- Updated dependencies [58aa2a5]
- Updated dependencies [6e0d9ff]
- Updated dependencies [6987b12]
- Updated dependencies [cff264d]
  - @segnavia/format@0.58.0
  - @segnavia/html@0.58.0
  - @segnavia/frame@0.58.0
  - @segnavia/layout@0.58.0

## 0.57.0

### Minor Changes

- 7fd24f0: Add bounded received-PDF input limits and `renderer.stampPdf` for watermarking and protecting host-supplied PDFs, including the offline asset seam and documented watermark font precedence.
- 6000aff: Report unmeasured slot fit explicitly, wait for hidden frames to become laid out,
  and include measured and total slot coverage in preflight reports.
- 73d203d: Add copyfit before pagination with ordered size, leading and tracking strategies,
  shared fit groups, measured fit facts and `fit-limit` preflight reporting.

  This is a clean break for book templates: the former region-only meaning of
  `data-fit-min` and `data-fit-step` is removed. Without `data-fit`, the new
  vocabulary defaults to the `size` strategy.

  The `fitRegionSize` export is removed from `@segnavia/html`. Preflight fit facts
  now have `{ subject, group?, values }` instead of `{ group, size }`; hosts that
  read those facts must use the per-strategy `values` map.

- 76957b8: Let `pageImage` select one page from a composed printed-page run, and let page, slide, and cover image renders preserve a transparent background in PNG and WebP output.
- 4b4619a: Add sound as a placed asset kind for pages and decks, and refuse declared sounds on every print and PDF path.
- 3714e95: Add AES-256 PDF protection with owner and open passwords and configurable permissions.
- 9121f04: Change preflight coverage shortfalls into the new `coverage-incomplete` check,
  reported as a warning by default and refused under `strict`. Report `status` no
  longer includes `incomplete`; hosts may turn the new check `off` in a custom
  profile.

  `boundPreflightReport` now accepts coverage units and custom bounds in one
  trailing options object; pass custom bounds as `options.bounds`.

- 3e76201: Add named document editions, conditional HTML and nodes, and edition-aware server rendering.
- 689c6aa: Draw Mermaid diagrams through the layout provider runtime.

  - Replace `withDiagramScript` with the public `layoutScripts` frame option.
  - Replace `loadDiagramScript` with `loadLayoutScripts`.
  - Replace `loadDiagramScriptResult` with the rejection result from `loadLayoutScripts`.
  - Replace `DIAGRAM_READY_EXPR` with layout phase settlement.
  - Replace `DIAGRAM_READY_NAME` with `segnaviaLayout.run('galley')` settlement.
  - Replace `DIAGRAMS_DRAWN_ATTRIBUTE` with layout phase settlement.
  - Replace the render option `diagramScript` with `layoutScripts`.
  - Replace the `@segnavia/diagrams/script` export `diagramScript` with `diagramProviderScript`.
  - Use `hasLayoutProvider` from `@segnavia/frame/layout` to query the shared provider registry.

- 4417f9e: Add independent heading listing facts, shared document outlines, and PDF outlines for printed documents.
- df2f2cd: Number book parts and chapters in contents, outlines and running heads; give parts contents labels; and allow a part to continue on the current page with a generated heading.
- 74a8045: Printed documents hold designed pages, flowing sections and records in any order, and a section can name its own paper with `pageGeometry`.
- 6d22914: Count book division folios without printing them. Contents entries keep an empty number for unprinted pages, authored page references refuse those targets, and pages-total continues to report the counted total.

  Saved plans from earlier plan versions must be recomputed. `pageReferenceFolio` now takes folio print status, division, and reference role in a named options object.

- 89ac4e4: Ship the `segnavia-render` command for offline PDF rendering from one JSON standard-input request, with typed JSON refusal and failure outcomes. `directoryFontSource` now refuses an unusable `src` or root with a `RenderRefusedError` whose code is `font-source` and whose subject names the path.
- 51666c8: Add validated font catalogs and ready-made URL, directory, custom-loader, and combined font sources with bounded per-instance caching.
- 2ba990b: Add text and image watermarks to `pagePdf` and `pagesPdf`, including logical placement, page selection, right-to-left diagonal layout, offline assets, and PDF artifact stamping before finishing and imposition.
- efe9484: Add `pdfPageImage` to rasterize a selected PDF page and box into an offline, white-ground PNG for host-managed screen renditions. It reads the crop box a page inherits from its page tree, and treats a malformed or zero-area optional box as absent. `@segnavia/format` exports `PAGE_BOXES`, the PDF page box names.
- 053ab6a: Asset refusals identify whether their clearing advice is for the author or the host.
- 9fbf790: Place PDF media pages as bounded vector Form XObjects in `pagePdf`, `pagesPdf`, and `bookPdf`, while preserving the host's existing image rendition path for screen views and source-only print answers.
- a04d05b: Add the shared refusal base and document identity refusals to `@segnavia/format`.
  Expose machine-readable refusal details from `@segnavia/html`.
  Expose machine-readable refusal details from `@segnavia/frame`.
  Expose machine-readable refusal details from `@segnavia/voice`.
  Expose structured render and asset refusal details from `@segnavia/render`.
- d968a17: Add text and image watermarks to `bookPdf` and `deckPdf`, with physical-page selection across front matter and notes sheets and reader-page stamping before deck imposition.
- 3356448: Add render-only text and image watermarks to page, slide, and cover images with page selection, inherited page fonts and direction, and offline asset policy enforcement.
- fe1cf51: Add `renderer.mergePdfs` to merge finished library PDFs into one, with one outline entry per part above that part's own outline. Links land in their own part, structure is kept when every part is tagged, and failed parts are collected as a `pdf-parts` refusal or skipped under `skipRefused`.
- 6584b51: Breaking for hosts: an option key a render entry point does not define is now refused with the call and option path. The new refusals for an unknown key inside protection, protection.permissions, watermark and watermark.position use that form; value refusals for protection, permissions and watermark are unchanged.

### Patch Changes

- 9015cde: Keep offline rendering available under Chrome 158.
- 9c31fae: Preserve tagged PDF structure when joining printed documents and book parts.
- 9f27650: Report failures after reading a sound PDF as renderer errors.
- Updated dependencies [7fd24f0]
- Updated dependencies [f94cd2e]
- Updated dependencies [19773f8]
- Updated dependencies [6000aff]
- Updated dependencies [73d203d]
- Updated dependencies [7e96c6d]
- Updated dependencies [b802e31]
- Updated dependencies [9cb0c13]
- Updated dependencies [76957b8]
- Updated dependencies [c938142]
- Updated dependencies [4b4619a]
- Updated dependencies [df8cb9f]
- Updated dependencies [054d18b]
- Updated dependencies [9121f04]
- Updated dependencies [65df494]
- Updated dependencies [d171860]
- Updated dependencies [28b7acb]
- Updated dependencies [3e76201]
- Updated dependencies [d235969]
- Updated dependencies [0c02e6c]
- Updated dependencies [54d8848]
- Updated dependencies [e603def]
- Updated dependencies [e2e58c9]
- Updated dependencies [a783a10]
- Updated dependencies [689c6aa]
- Updated dependencies [4417f9e]
- Updated dependencies [dac1f50]
- Updated dependencies [1018e31]
- Updated dependencies [8012f7a]
- Updated dependencies [34abdf5]
- Updated dependencies [d0cd093]
- Updated dependencies [df2f2cd]
- Updated dependencies [74a8045]
- Updated dependencies [993ff17]
- Updated dependencies [6d22914]
- Updated dependencies [3ace440]
- Updated dependencies [b64e791]
- Updated dependencies [fc68ebf]
- Updated dependencies [51666c8]
- Updated dependencies [943d69d]
- Updated dependencies [8b08d16]
- Updated dependencies [5274414]
- Updated dependencies [55d6829]
- Updated dependencies [260c232]
- Updated dependencies [d0cd093]
- Updated dependencies [dcb677e]
- Updated dependencies [efe9484]
- Updated dependencies [b6a4273]
- Updated dependencies [a898633]
- Updated dependencies [053ab6a]
- Updated dependencies [2b45442]
- Updated dependencies [0919a03]
- Updated dependencies [2a0a47f]
- Updated dependencies [9fbf790]
- Updated dependencies [6058a2b]
- Updated dependencies [a04d05b]
- Updated dependencies [cf01807]
- Updated dependencies [b451aa0]
- Updated dependencies [ae7134d]
- Updated dependencies [a1419bb]
- Updated dependencies [d7d637c]
- Updated dependencies [31c2def]
- Updated dependencies [6d3ecf6]
  - @segnavia/format@0.57.0
  - @segnavia/frame@0.57.0
  - @segnavia/html@0.57.0
  - @segnavia/layout@0.57.0

## 0.56.0

### Minor Changes

- 966dd29: Stamp output dates from the established as-of day. Page and cover images carry it as PNG Creation Time or JPEG and WebP XMP. PDFs no longer carry the render time, Producer, or Creator.
- c849fed: Expose structured render refusals for press-page overset and unusable press or proof color profiles.
- 979581b: Resolve a deck's or book's as-of day in server PDF and image renders, fill its reserved as-of bindings, and date deterministic output from that day.

  `@segnavia/html` exports `fillDeckAsOfBindings`, `fillBookAsOfBindings`, `mapBookHtml` and `bindBookRecordValues` for the shared deck and book binding walks.

  `expandFrameBookValue` from `@segnavia/frame/motifs` takes the as-of `day` before `profile`, as `expandFramePage` does. A caller that passes `profile` positionally moves it one place later. `resolveDeckMedia` and `resolveMediaContent` from `@segnavia/frame/print-document` take an optional trailing `day`.

- 7f1bd6f: Report each refused asset reference once with its URL, optional origin, fetch kind, stable reason, message and clearing advice. Script sources are now reported when scripts are off, and relative CSS URLs and imports are reported with their authored values.

  Breaking for hosts:

  - `assetOriginRefusals` returns `AssetRefusal[]` instead of `string[]`. Read `refusal.message` for the human reason and `refusal.advice` for what clears it.
  - The refused branch from `originDecision` is `{ allowed: false, refusal }` instead of `{ allowed: false, reason }`. Read `refusal.message` and `refusal.advice` instead of parsing `reason`.
  - A render now refuses a relative or protocol-relative `url()` or `@import` in author CSS.

- 592bda3: Declare font faces over inclusive weight ranges and let a font source identify faces already present in the document.
- 4214953: Report measured preflight coverage and run slot and font preflight checks for deck PDFs, slide images and cover images.

  Breaking for hosts: `PreflightReport.status` can now be `incomplete`, and every report includes `coverage`. Handle the new status when switching over every report status.

### Patch Changes

- Updated dependencies [fc051c9]
- Updated dependencies [2deede2]
- Updated dependencies [48d62f3]
- Updated dependencies [6c88cd3]
- Updated dependencies [ded2142]
- Updated dependencies [f30c51f]
- Updated dependencies [979581b]
- Updated dependencies [a4cf3d5]
- Updated dependencies [7f39300]
- Updated dependencies [343ce7b]
- Updated dependencies [458732b]
- Updated dependencies [3b4872d]
- Updated dependencies [7f1bd6f]
- Updated dependencies [2a61d34]
- Updated dependencies [0181bb3]
- Updated dependencies [02fd3bd]
- Updated dependencies [5cb5000]
- Updated dependencies [d449b60]
- Updated dependencies [401ef7c]
- Updated dependencies [592bda3]
- Updated dependencies [4214953]
- Updated dependencies [0aff593]
  - @segnavia/format@0.56.0
  - @segnavia/layout@0.56.0
  - @segnavia/frame@0.56.0
  - @segnavia/html@0.56.0

## 0.55.0

### Minor Changes

- 9d871c5: Declare trim and bleed boxes on every imposed PDF page. A composed sheet declares its imposed area: the union of its cells' trim and of their realized bleed. A printed page under an identity imposition declares its own press boxes, which are the sheet when it has no bleed. Format exports `impositionBoxes` for the pure per-side geometry.
- 49a3ef0: Place parent-page regions on any edge of the page. A parent page declares `regions: { [name]: { edge, html } }`, with `edge` one of `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`. A region fills the margin band on its edge: block-edge regions are as wide as the text area, and inline-edge regions are as tall as it. The binding and outer edges mirror between recto and verso, and they flip in a right-to-left book. `basedOn` merges regions by name. Layout exports the pure `regionBox`, which the composer and the PDF margin layer both use.

  A book's own parent pages now reach the PDF margin layer, and a continuous book's margin layer follows section and book `parentRules`. Region HTML can be edited through document commands: `setContent` on a parent page's `regions` takes the region name as its key and keeps the region's edge.

  Breaking for hosts:

  - `head` and `foot` are removed from parent pages and are refused with a remedy. Declare `regions: { head: { edge: 'blockStart', html } }` or `regions: { foot: { edge: 'blockEnd', html } }`. The built-in parents declare these two regions.
  - `regions` takes `{ edge, html }` values instead of HTML strings.
  - Composed pages mark each region with `data-segnavia-region` and `data-segnavia-edge`, replacing `data-segnavia-head` and `data-segnavia-foot`.
  - A `setContent` on parent-page `regions` without a key, or with a region name the parent does not declare, is refused.

- ade7a55: Report bounded, monotonic progress while paginated books and printed pages compose, including optional server-render callbacks.

### Patch Changes

- Updated dependencies [9d871c5]
- Updated dependencies [4467aa3]
- Updated dependencies [49a3ef0]
- Updated dependencies [ade7a55]
- Updated dependencies [73acc54]
  - @segnavia/format@0.55.0
  - @segnavia/layout@0.55.0
  - @segnavia/html@0.55.0
  - @segnavia/frame@0.55.0

## 0.54.0

### Minor Changes

- 24c5777: Fill running furniture from named head templates and variables, and remove marks, running-head sources, and printed-page furniture paths.

  A text variable can read a named enclosing part's title, replacing `runningHead: { part }`.

  Breaking for hosts:

  - A parsed value's `variables` and `headTemplates` hold only the author's declarations. Join the library entries with `withLibraryEntries` where you need the full set.
  - An author variable or head-template name starting with `segnavia:` is refused.
  - An unclosed head-template placement, and any reserved motif key other than `segnavia:head-template` in parent head or foot HTML, are refused.
  - `PLAN_VERSION` is 5, so a saved version-4 plan is refused; plan the book again.
  - Variables of `of: 'document'` count across front matter and body in the body numbering system.

- c2e0bbb: Add document metadata variables for page furniture, including locale-aware author lists and book-title heads.
- 9fb55dd: Add bounded preflight profiles, issues and layout facts for composed books and printed pages. Browser book and page elements now emit live `preflight` reports, and strict profiles refuse overset regions or furniture.

  Breaking on 0.x: preflight replaces the `data-segnavia-region-overflow` and `data-segnavia-furniture-overflow` attributes. Render's `OverflowReport` no longer carries region or furniture entries; composed renders can report server-side preflight through their render options.

- dd8cf59: Add server preflight reports to composed book, printed-page and page-image renders, and let document descriptions carry a preflight section. A render refuses a preflight profile that does not resolve before it starts the browser. Frame exports `PREFLIGHT_ATTRIBUTE` from its book-document and printed-page-document entries.

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
- Updated dependencies [dd8cf59]
  - @segnavia/format@0.54.0
  - @segnavia/html@0.54.0
  - @segnavia/frame@0.54.0

## 0.53.0

### Minor Changes

- b44a38d: Expose structured measure, limit and actual values when a host limit refuses format, frame or render output.
- 6b4d309: Resolve a document's as-of day once for page and document previews, browser printing, and page rendering; pass it to host content seams; and expose it to bindings, reports, and element events.

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- f145c93: Document how `beforeOutput` hooks run code under each page script policy.
- Updated dependencies [370e995]
- Updated dependencies [3d69490]
- Updated dependencies [b44a38d]
- Updated dependencies [d90ef76]
- Updated dependencies [30bd6b7]
- Updated dependencies [56bb43a]
- Updated dependencies [b5cde83]
- Updated dependencies [7f5ed55]
- Updated dependencies [7cade3b]
- Updated dependencies [41c3b46]
- Updated dependencies [1bd389b]
- Updated dependencies [358b110]
- Updated dependencies [8f3c1be]
- Updated dependencies [252b705]
- Updated dependencies [6b4d309]
- Updated dependencies [c202b83]
- Updated dependencies [25f56a9]
- Updated dependencies [1bd389b]
- Updated dependencies [dfbbb55]
- Updated dependencies [c775264]
- Updated dependencies [b157cf9]
  - @segnavia/format@0.53.0
  - @segnavia/html@0.53.0
  - @segnavia/frame@0.53.0

## 0.52.0

### Patch Changes

- Updated dependencies [719d636]
  - @segnavia/format@0.52.0
  - @segnavia/frame@0.52.0
  - @segnavia/html@0.52.0

## 0.51.0

### Minor Changes

- dc433bb: Allow author scripts, styles, fonts and images through one kind-aware origin policy in live frames and offline rendering. Google Fonts and pinned script CDNs are approved by default; hosts add `{ origin, kinds }` entries with `origins`.

  Breaking: replace `dependencyOrigins: [origin]` with `origins: [{ origin, kinds: ['script', 'style', 'font'] }]`, and replace the render `dependencies(url)` cache with `assets(url, { kind, signal })`. Rendered assets default to 50 MiB per document and 10 MiB each through host-only `limits.assets`.

  A remote image in converted Markdown is kept only when its image origin is approved by `origins`; converter protocol allowances no longer bypass the origin policy.

  Cover-image rendering forwards `origins` and `assets`. Page thumbnails, live composed-page views, and both composed-page print frames carry `origins` into their author-frame CSP.

  Refused-script frames inherit `manifest-src 'none'`, `prefetch-src 'none'` and `child-src 'none'` from `default-src 'none'`.

  `srcset` candidates follow the same origin policy as `img src`.

- 355e4fb: Name a brand from any document and resolve it through the host.

  A deck, book, printed page, page or board may set `brand` to a name. The host
  keeps the brand and supplies it through `BrandSource`: the `brands` property on
  `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-board>`, `<segnavia-stage>`
  and `DeckController`, and the `brandSource` option on the render entry points.
  The resolved brand is layered under the document's own style. A board's brand
  is the default for each item that names none, and an item's own brand replaces
  it whole. A brand the host does not supply, or one that is not a valid style
  sheet, is refused, naming the brand; nothing renders unbranded. A host that
  lowers a document by itself calls `resolveBrand` first.

  `exportDesignTokens` and `importDesignTokens` move a brand's color, dimension
  and font-family tokens to and from the W3C design-tokens format.
  `brandSpecimen` builds a book showing a brand in English or Hebrew.

  `StyleSheet` now refuses an unknown key at every level, naming its path. Remove
  any stray keys from stored style sheets before upgrading.

- 9d16f46: Take a page Document as the designed-cover input and refuse the legacy Page shape. Put the cover print setting on the Document root; a print setting on the page node is not read. The cover page body must contain stored HTML, so pass a markdown Document through `@segnavia/html`'s `parseDocument` first. Parsed covers still expose the lowered Page value to render and frame consumers.
- 498edfc: Declare a document's fonts as a font manifest and report every face that is missing. `StyleSheet.fonts` is now a record keyed by font name: an app font with its `FontDeclaration` faces (`weight`, `style`, `unicodeRange`, `script: 'hebrew'`), or a local font with its fallback. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. A declared face the host does not supply is reported `unsupplied`, and one Chromium does not load is reported `unloaded`; composition continues at the fallback. Render reports through `fontLoad.report({ failures })`, and the page, paper, stage and book elements dispatch `fontfailure`. Add `matchFaces`, `rangeSample`, `fontManifestWithReferences` and `persistedFontManifestWithReferences`. Breaking: the retired `FontReference[]` form of `style.fonts` is refused, and a font the source does not know no longer refuses the render.
- 5a1a73f: Put press fields in a printable Document's `print` setting for decks, books and printed pages. Their PDFs now write trim and bleed boxes and crop marks on every page, and deck notes sheets take press fields from the deck's `print`.

  Imposition no longer accepts `bleed` or `safe`, and `notesPaper` no longer accepts press fields. Pieces on one imposition must have the same `print.bleed` and `print.safe`; composition refuses the first piece that differs. Invalid paper fields on deck and book `print` values, removed imposition fields, removed `PrintOptions.sheet`, and press fields on `notesPaper` are refused with their replacement settings.

- b5b5cee: Load declared faces before composing books and printed pages, and report unloaded faces while rendering with the fallback. Printed pages now embed resolved app fonts, and printed Documents shown in `<segnavia-page>` dispatch their unsupplied and unloaded font failures.
- 8ae6b29: A printed Document may hold one or more flowing `section` children instead of a single `page`. Each section has exactly one `flow` child and may set `title`, `opens` and `numbering`. A printed section refuses `parents`, `contents`, `contentsLabel`, `subtitle`, `headTemplate` and `pageGeometry`, and a first section that opens with `continue` is refused. Folios come from the section plan, so an uncounted cover carries no number, while printed-page rules choose only each page's parent, face, side and role. `printedPage.total`, in books and printed documents, is now the folio of the last counted body page (falling back to the last counted page), so an uncounted cover no longer adds to "page i of m". `<segnavia-page>`, `pagePdf` and `pagesPdf` compose sectioned printed documents, and `@segnavia/html` exports `resolvePrintedPageHtml`, `isPrintedHtmlPage`, `printedPageAuthorHtml`, `printedPageDirection`, `printedSectionFlows` and the `PrintedHtmlPage` type for them. Imposition (`<segnavia-paper>` and the printable-pages document) refuses a sectioned printed document. A single-page printed document composes exactly as before.
- e5b86f8: Pour record nodes into paginated template sections with record-scoped and
  document-scoped furniture numbering.

  Breaking: replace a record's `name` with `template` and text `values`.
  Templates may declare `slots`; parsing now refuses unknown or unusable record
  templates, incomplete values, non-text slots, parent-page ownership, continuous
  books and keys also claimed by host slots. Add `record.index`, `record.count`,
  `printedPage.documentNumber` and `printedPage.documentTotal` slot paths.
  Paginated books accept titled records wherever they accept flowing sections;
  front- and end-matter records follow the existing optional-title rule.
  Saved plan version 2 carries record and whole-document numbering; recompute
  saved plans made with an earlier version.

- 22c3521: A paginated book section may set `numbering: { counted: false }` or `numbering: { restart: N }`. Plan folios are the single source of page numbers: `Plan.folios` entries are `string | null`, where null marks an uncounted or blank page, and must match `pages` in length. Contents numbers and running folios read them, and the printed PDF carries them as page labels. Section numbering is refused on a continuous book or with a restart beyond the division's number system.
- c72645f: Resolve every ordinary page frame's root direction, and its print margins, from
  one rule: a `dir` on the author's own `<html>` root, then the page's `dir`, then
  its `lang`, then the first strong letter of its visible text, with left to right
  as the fallback. A Hebrew page with no `dir` now lays out right to left. A `dir`
  or `lang` the author's root declares is kept and never duplicated.

### Patch Changes

- ba2b416: A book section may set `contentsLabel` and `subtitle`. The label replaces the section title in the contents entry and the PDF bookmark, and the subtitle sits beneath the contents entry. Each takes its own text's direction first through `entryDirection`. An empty label or subtitle is refused. A placed section now keeps every section field when it resolves.
- 1395b57: A book section may set `opens: 'continue'` to join the preceding flowing section's flow without a page break, keeping its own contents entry, outline node, heading destination and running-head title. `BookOpens` gains `continue`, while a part's `opens` stays `recto`, `verso` or `any`. `continue` is refused on the first section of a division or part, on or after a non-flowing section, and together with section `numbering` or `parents`. Recto planning skips a continuing section. A page mark whose element sets `data-mark-scope="flow"` is not carried into a later section's flow, and `PaginateMark` and `PaginatePageMarks` carry that optional `scope`. The `title` running-head source shows the first section title on the page.
- fefb30e: Allow each paginated book section to select a named paper geometry while keeping one page plan and one PDF. Page composition, screen presentation, saved plans, parent pages, placements, running furniture, folios, destinations and press boxes follow each page's selected trim.
- Updated dependencies [dc433bb]
- Updated dependencies [2564247]
- Updated dependencies [355e4fb]
- Updated dependencies [ba2b416]
- Updated dependencies [1395b57]
- Updated dependencies [9d16f46]
- Updated dependencies [498edfc]
- Updated dependencies [5a1a73f]
- Updated dependencies [92717bd]
- Updated dependencies [b5b5cee]
- Updated dependencies [28ecd63]
- Updated dependencies [8ae6b29]
- Updated dependencies [e5b86f8]
- Updated dependencies [22c3521]
- Updated dependencies [fefb30e]
- Updated dependencies [b44900a]
- Updated dependencies [c72645f]
  - @segnavia/format@0.51.0
  - @segnavia/frame@0.51.0
  - @segnavia/html@0.51.0

## 0.50.0

### Minor Changes

- 24b0cc8: Return `filledBook`, `filledPage`, `filledPages` and `filledDeck` results as `{ value, slots }`, and export `PreparedSlots` so prepared slot state can be passed explicitly after cloning a value.
  `PreparedSlots` now records marks once in `frames`; each rendered document derives its grouped `marked` counts from those frames while reading the shared live fit report.
- 6ac32e4: Compile document style sheets into isolated CSS cascade layers in every frame.

  This is a breaking document-format change. `style` is now a `StyleSheet`.
  Book `css` moves to `style.css`, and book and page font references move to
  `style.fonts`; decks use the same font location. Books and printed pages accept
  all style sections, pages omit `pageGeometries`, decks accept `tokens`,
  `textStyles`, `fonts` and `css`, and boards accept no style sections.

  The former `bookStylesheet` helper is removed; compile `style` with
  `compileStyleSheet` and pass its separate sheets to the frame instead.

  A style sheet that cannot merge (an unknown `basedOn` or token, a cycle, or a
  chain deeper than 8) is refused with `StyleSheetRefusedError` from
  `@segnavia/frame/bridge`, and with `RenderRefusedError` from render.
  `frameDocument` without `sheets` emits the compiled base layer.

- 2df0afb: Add saved book pagination through format's `Plan`, `Measurements` and
  `fingerprintValue`, and layout's `BookPlan`, `savePlan` and `replayPlan`.
  `bookPlan` computes the saved plan. `bookPdf` now accepts the `plan` and
  `breaks` options, and `describeDocument` accepts a saved `plan` and describes
  its pages.

  The paginate input types (`PaginateBookInput` and its parts) are now defined by
  format's `Measurements` schema and re-exported by layout as types.

### Patch Changes

- Updated dependencies [24b0cc8]
- Updated dependencies [8f84d79]
- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/html@0.50.0
  - @segnavia/frame@0.50.0
  - @segnavia/format@0.50.0

## 0.49.0

### Migrating from 0.48

See the `@segnavia/format` 0.49.0 changelog for what to change in stored documents and host calls.

### Minor Changes

- ea9421b: Pass `{ type: 'document', kind: 'deck', ... }` for decks and `{ type: 'document', kind: 'page', ... }` for screen pages. Deck and page entry points no longer accept the old `Deck` and `Page` input shapes, and `deckFromSlides` now returns a deck `Document`.
- ed3c7cd: Replace package-local paper, margin, size, and direction types with the shared format values.

  Book and parent-page content margins now require all four logical edges and refuse legacy physical or inner/outer names.

  Print margins are binding-relative, so right-to-left single-page printing mirrors the inline edges.

  Raster media intrinsic sizes now require whole pixels, while vector and document media sizes remain point-valued and may be fractional.

  The IDML package no longer exports `IdmlMargin`; IDML page margins use the shared `PhysicalMargin` type, in points.

- ea9421b: Pass `{ type: 'document', kind: 'book', ... }` for books and `{ type: 'document', kind: 'printed', ... }` for composed printed pages. The old `Book` and `printedPages` input shapes are no longer accepted at those entry points.
- e126784: Mint required node and content-block ids through a host-supplied `newId` seam, preserve existing ids, and refuse duplicates across one document.
- ea9421b: Placement resolvers now return a page or printed `Document` in a page answer. See “Document input and migration” in `docs/architecture.md` for the payload mapping.
- 860d9d3: Replace the separate page, deck, render, image and local-font ceilings with one format-owned `Limits` value.

  Resolve document page declarations against host ceilings and use one refusal text at every enforcement site.

  Render hosts rename `maxSheets` to `sheets` and `maxBytes` to `bytes`; deck hosts rename `maxSlides` to `slides`, `maxSlideBytes` to `slideBytes` and `maxNotesBytes` to `notesBytes`. Local-font count and byte ceilings move from `localFonts.limits` to `limits.localFonts`. Capture keeps its own `output.maxBytes` option and maps it to `limits.bytes`.

### Patch Changes

- 7c5952b: Add the shared `Numbering` value, `computeFolios`, and `sequenceFolios`, including restarts and uncounted pages.

  Compute book, printed-page, deck, and rendered PDF folios through the shared function without changing their rendered numbering.

- Updated dependencies [ea9421b]
- Updated dependencies [ed3c7cd]
- Updated dependencies [53afd24]
- Updated dependencies [7c5952b]
- Updated dependencies [ea9421b]
- Updated dependencies [e126784]
- Updated dependencies [ea9421b]
- Updated dependencies [ea9421b]
- Updated dependencies [b3f94ac]
- Updated dependencies [ea9421b]
- Updated dependencies [f36066e]
- Updated dependencies [860d9d3]
- Updated dependencies [ea9421b]
- Updated dependencies [ea9421b]
  - @segnavia/format@0.49.0
  - @segnavia/frame@0.49.0
  - @segnavia/html@0.49.0

## 0.48.0

### Minor Changes

- e25fc69: Add shared document metadata for printed-page previews and PDFs.

### Patch Changes

- ed0f315: Make printed-page composition independent of the host window and share the paper viewport calculation across browser and server printing.
- 8d1c362: Load the offline diagram script only for rendered content that contains a diagram, and keep Mermaid out of runtime installations.
- Updated dependencies [ed0f315]
- Updated dependencies [8d1c362]
- Updated dependencies [e25fc69]
  - @segnavia/format@0.48.0
  - @segnavia/frame@0.48.0
  - @segnavia/html@0.48.0

## 0.47.0

### Minor Changes

- 1b85f5e: Mark each composed page as recto or verso for direction-independent side-aware styling.

### Patch Changes

- Updated dependencies [6ef773e]
- Updated dependencies [b9754e3]
- Updated dependencies [100d32f]
- Updated dependencies [1b85f5e]
  - @segnavia/format@0.47.0
  - @segnavia/html@0.47.0
  - @segnavia/frame@0.47.0
  - @segnavia/diagrams@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [19d356b]
  - @segnavia/frame@0.46.0
  - @segnavia/diagrams@0.46.0
  - @segnavia/format@0.46.0
  - @segnavia/html@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [ae3c3e7]
- Updated dependencies [43e786b]
- Updated dependencies [5b151b7]
  - @segnavia/frame@0.45.0
  - @segnavia/diagrams@0.45.0
  - @segnavia/format@0.45.0
  - @segnavia/html@0.45.0

## 0.44.0

### Minor Changes

- 41511aa: A continuous book PDF now runs the frame's scripts when the book's markup or stylesheets declare `--segnavia-keep-with`, so the bridge applies the keeps before printing. Under `scripts: 'refuse'` the nonce CSP still admits only the library's own scripts.
- 5a64fcc: Add `--segnavia-keep-with: next | previous` for keeping inline elements with an adjacent word and block elements with an adjacent page or column block.

### Patch Changes

- Updated dependencies [39b04fb]
- Updated dependencies [2bfaeb2]
- Updated dependencies [ab876ef]
- Updated dependencies [4111b91]
- Updated dependencies [e222d0b]
- Updated dependencies [5a64fcc]
- Updated dependencies [1e4aada]
- Updated dependencies [70ceccb]
  - @segnavia/format@0.44.0
  - @segnavia/html@0.44.0
  - @segnavia/frame@0.44.0
  - @segnavia/diagrams@0.44.0

## 0.43.0

### Patch Changes

- 4f77670: Declare Bun 1.4.2 or later as a supported runtime.
- Updated dependencies [0a67036]
- Updated dependencies [817cfb2]
- Updated dependencies [a039f61]
- Updated dependencies [9501964]
- Updated dependencies [4f77670]
  - @segnavia/frame@0.43.0
  - @segnavia/html@0.43.0
  - @segnavia/format@0.43.0
  - @segnavia/diagrams@0.43.0

## 0.42.0

### Minor Changes

- 30ed75c: Move Mermaid drawing into the optional `@segnavia/diagrams` package behind a provider seam.

  Hosts that draw diagrams in their own bundle add `import '@segnavia/diagrams/auto'`, or call `registerDiagramProvider(diagrams)`.

### Patch Changes

- Updated dependencies [7551f97]
- Updated dependencies [30ed75c]
  - @segnavia/frame@0.42.0
  - @segnavia/diagrams@0.42.0
  - @segnavia/format@0.42.0
  - @segnavia/html@0.42.0

## 0.41.0

### Patch Changes

- Updated dependencies [c5e08f1]
- Updated dependencies [31161b0]
- Updated dependencies [ca7e3a2]
- Updated dependencies [c27abf8]
  - @segnavia/frame@0.41.0
  - @segnavia/format@0.41.0
  - @segnavia/html@0.41.0

## 0.40.1

### Patch Changes

- Publish every package at one version. The 0.40.0 publish stopped partway: `@segnavia/render` and `@segnavia/capture` 0.40.0 were never published. 0.40.1 has the same code as 0.40.0. Use 0.40.1 in place of 0.40.0.
- Updated dependencies
  - @segnavia/format@0.40.1
  - @segnavia/frame@0.40.1
  - @segnavia/html@0.40.1

## 0.40.0

### Minor Changes

- 636664c: Add full, standard, wide and numeric widths for flowing pages, with shared host overrides across browser and server surfaces.

  The `FLUID_WIDTH` format export is removed. Use `PAGE_WIDTHS` or `resolvePageWidth` instead.

  Legacy `fluid` page data now parses as `{ width: 'full', height: 'auto' }`. Existing cover digests therefore change once, so hosts should expect to redraw cached cover images once. Re-serializing a parsed legacy page writes the new shape, which older library versions cannot read.

- e008df9: Draw markdown Mermaid diagrams offline inside page frames before readiness and pagination, with per-diagram failure output and bidirectional labels.

  The diagrams entry exports the nonce-authorized drawing script. Server render inlines it and waits for the drawing before capture. Any page body carrying the `pre[data-segnavia-diagram="mermaid"]` placeholder is drawn, HTML included. Markdown outlines may now receive the markdown body object so HTML and outline conversion share one pass.

### Patch Changes

- Updated dependencies [636664c]
- Updated dependencies [e008df9]
- Updated dependencies [12c57ab]
- Updated dependencies [528b896]
- Updated dependencies [2a55d52]
  - @segnavia/format@0.40.0
  - @segnavia/frame@0.40.0
  - @segnavia/html@0.40.0

## 0.39.0

### Minor Changes

- 35024b0: Hosts can give decks designed covers, use stable cover picture digests, and render cover images offline at an exact thumbnail width. A cover takes any sheet its print setting describes, and 160 × 100 mm when it has none. Boards and thumbnails display designed covers. Page images with a print setting are drawn at the sheet size and no longer grow to their content height.
- f8ab208: Add page references to books. An empty `<a href="#id" data-ref="page"></a>` shows the folio of the page where its target lands, in that part's numbering, in a paginated book and in a continuous PDF. In a continuous book on screen it stays an empty link. A missing target, or a target id used in more than one section, is refused.

  Contents page numbers are now page references. The number is `a.segnavia-contents-page[data-ref="page"]`, replacing `span.segnavia-contents-page[data-target]`, and it no longer carries `data-target`. Host CSS or scripts that select the span or `data-target` need updating.

- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.
- 0979253: Resolve placed media in page and book HTML through one host seam: an `img` with `data-segnavia-media` is resolved through the `placements: { resolve, report? }` option on page, paper, document, book, thumbnail and board elements, browser `printPages` and the page and book render options. `@segnavia/format` exports `FLUID_WIDTH`, the viewport width of a fluid page.

### Patch Changes

- 2341d56: Read a named face from a TrueType or OpenType collection. Collection faces are selected by PostScript name and extracted to standalone font bytes before browser or PDF loading.
- Updated dependencies [d36e171]
- Updated dependencies [35024b0]
- Updated dependencies [f8ab208]
- Updated dependencies [9f1b83f]
- Updated dependencies [2341d56]
- Updated dependencies [50e14d4]
- Updated dependencies [0979253]
- Updated dependencies [dd46281]
  - @segnavia/format@0.39.0
  - @segnavia/frame@0.39.0
  - @segnavia/html@0.39.0

## 0.38.0

### Minor Changes

- b8569dc: Add recursive named parts and front, body and end divisions to books, including structural contents, outlines and part running heads. A parsed `Book` carries its body as `body`; `chapters` is still accepted as input, but a host that read `book.chapters` after parsing reads `book.body` or `bookSections(book)` instead. Parts nest at most six deep, and a part with neither an opening nor a section inside it is refused.
- afb281b: Fit a template region's text to its box. A `[data-region]` element may declare `data-fit-min` and `data-fit-step` as absolute CSS lengths. Its authored font size is the maximum, and the paginated composer steps the size down until the region's text fits, on screen and in the PDF alike. Text still overflowing at the minimum goes into the overflow report. A minimum above the authored size is reported as its own overflow entry. An invalid, non-positive or non-absolute value in template or region HTML is refused at build.
- 3d703f5: Expand host motifs placed in book sections on screen and in book PDFs.
- c3c0505: Add book authors and subjects, and preserve PDF metadata and outline destinations across continuous and paginated book rendering.
- 4824f85: Store artifact-style HTML unchanged as a scripted page. Hosts can set `dependencyOrigins` for scripts, styles and fonts and supply the render-time `dependencies` cache seam. Static markup and render requests to known package CDNs require exact versions; the viewer CSP is origin-granular, so runtime imports at an approved origin are not version-pinned. Scripted frames add `allow-forms` under `form-action 'none'` so submit handlers run without allowing a real submission, and never add `allow-same-origin`. Scripted viewers now refuse remote images and connections through a tighter CSP.

### Patch Changes

- e44df2c: Share one 64-face, 32 MiB local-font transport bound between browser packing and server rendering.
- Updated dependencies [b8569dc]
- Updated dependencies [afb281b]
- Updated dependencies [ac8c6e1]
- Updated dependencies
- Updated dependencies [fdd794a]
- Updated dependencies [3d703f5]
- Updated dependencies [c3c0505]
- Updated dependencies [4824f85]
- Updated dependencies [e44df2c]
  - @segnavia/format@0.38.0
  - @segnavia/html@0.38.0
  - @segnavia/frame@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [b8c262d]
- Updated dependencies [bf40e80]
- Updated dependencies
- Updated dependencies [cb5669b]
  - @segnavia/format@0.37.0
  - @segnavia/html@0.37.0
  - @segnavia/frame@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [042a9fb]
- Updated dependencies [229288f]
- Updated dependencies [6a625f8]
  - @segnavia/frame@0.36.0
  - @segnavia/format@0.36.0
  - @segnavia/html@0.36.0

## 0.35.0

### Patch Changes

- Updated dependencies [d4b912b]
- Updated dependencies [d7f664c]
- Updated dependencies [1009802]
  - @segnavia/frame@0.35.0
  - @segnavia/format@0.35.0
  - @segnavia/html@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [64125e7]
- Updated dependencies [99902dc]
- Updated dependencies [a99558e]
  - @segnavia/frame@0.34.0
  - @segnavia/format@0.34.0
  - @segnavia/html@0.34.0

## 0.33.0

### Patch Changes

- Updated dependencies [87881d0]
  - @segnavia/frame@0.33.0
  - @segnavia/format@0.33.0
  - @segnavia/html@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [95b63be]
  - @segnavia/frame@0.32.0
  - @segnavia/format@0.32.0
  - @segnavia/html@0.32.0

## 0.31.0

### Patch Changes

- Updated dependencies [d84b337]
- Updated dependencies [ed79d4a]
  - @segnavia/frame@0.31.0
  - @segnavia/format@0.31.0
  - @segnavia/html@0.31.0

## 0.30.0

### Patch Changes

- Updated dependencies [0246112]
- Updated dependencies [677a43a]
  - @segnavia/html@0.30.0
  - @segnavia/frame@0.30.0
  - @segnavia/format@0.30.0

## 0.29.0

### Patch Changes

- 6a8341f: Reject a render as soon as its browser exits and relaunch for the next render.
  - @segnavia/format@0.29.0
  - @segnavia/frame@0.29.0
  - @segnavia/html@0.29.0

## 0.28.0

### Minor Changes

- 48493cf: Carry a sanitized `Book.css` stylesheet after generated font CSS and before host render CSS in every book view and PDF.
- 0566139: Let a host name an app font for deck notes print. printDeck and deckPdf resolve it through FontSource and embed the face in the notes head; the default is sans-serif.
- ab06b35: Print a paginated book from Chromium's line boxes, with footnotes, column runs, marks and running heads.
- 6c93500: Cap every renderer's JavaScript heap at 2048 MB, including hosts that passed no jsHeapMb (`jsHeapMb` changes it), refuse a crashed page, relaunch a dead browser, and refuse work after close.
- f491698: Fill templated pages, report overfull regions and apply host slot values in a paginated book.

### Patch Changes

- Updated dependencies [48493cf]
- Updated dependencies [7a398eb]
- Updated dependencies [492e956]
- Updated dependencies [0566139]
- Updated dependencies [e6ebbd7]
- Updated dependencies [ab06b35]
- Updated dependencies [52ba024]
- Updated dependencies [ca43ac9]
- Updated dependencies [a9b9c57]
- Updated dependencies [f491698]
  - @segnavia/format@0.28.0
  - @segnavia/html@0.28.0
  - @segnavia/frame@0.28.0

## 0.27.0

### Minor Changes

- add7c29: Print pages with parent-page furniture from the browser, using the same composed papers and identity-imposition policy as server PDF rendering.
- be667fe: Add motif definitions, version selection, host source types, expansion, save-time placement refusals, and consistent page viewing, image and PDF wiring.
- eadae7c: Move book folios and running heads onto default parent pages backed by reserved library motifs.
- f98d1bd: Package a page's named local font faces as JSON-safe transport and accept them for one server render alongside the FontSource that establishes each local reference's app-font fallback. Validate signatures and host-set limits, embed only requested families, report missing local faces, and retain no decoded face after the call.
- efb84cb: Let a page and a motif name app and local fonts. The host supplies app faces through FontSource; a browser helper reads local fonts. Preview, print and server PDF embed the same data: faces for app fonts. A server PDF shows the declared fallback for a local font until server local fonts exist.
- bc3b86c: Add inherited parent pages, printed-page roles and numbered head and foot motifs to server-rendered flowing pages.
- 12d6d96: Require render hosts to install `playwright-core`, so each host chooses one compatible client for its Chromium binary.
- 1447830: Accept an optional unicodeRange on each render font so same-family, same-weight, same-style faces each draw their own script.

### Patch Changes

- 253b5e8: Keep standalone pages, sequential page PDFs and books within 0.01 point of their requested physical page size, and refuse browser output that differs from the requested paper by more than 2 points.
- 575b52a: Correct Chromium's snapped press-page and imposition-piece PDFs to the exact paper they were printed at before embedding them. A press page or imposition piece that Chromium printed more than 2 pt from its paper is now refused, not drawn at the wrong size.
- Updated dependencies [add7c29]
- Updated dependencies [be667fe]
- Updated dependencies [eadae7c]
- Updated dependencies [f98d1bd]
- Updated dependencies [efb84cb]
- Updated dependencies [bc3b86c]
  - @segnavia/format@0.27.0
  - @segnavia/frame@0.27.0
  - @segnavia/html@0.27.0

## 0.26.0

### Minor Changes

- 31831c0: Add folded impositions with half, letter, Z, gate and custom presets, panel page maps, and dashed fold marks on imposed PDFs.
- 84522f0: Add a markColor option so crop marks can draw in registration color on single pages and imposed papers.

### Patch Changes

- fba1865: Capture a backdrop-filter JPEG of only the filtered backdrop and install it beneath the element's own background layers, promoting a non-transparent background-color to a solid layer above that JPEG, then hoist the JPEG out of a transparency group that uses a non-Normal blend, so screen-blended text composites against the group's fill as it does on screen.
- Updated dependencies [31831c0]
- Updated dependencies [84522f0]
  - @segnavia/format@0.26.0
  - @segnavia/frame@0.26.0
  - @segnavia/html@0.26.0

## 0.25.0

### Minor Changes

- f2f9d2e: Print visible backdrop-filter regions from Chromium's screen pixels while preserving vector text, links, rounded clipping, press conversion, and configurable raster resolution and JPEG quality.

### Patch Changes

- Updated dependencies [8aa5beb]
- Updated dependencies [8aa5beb]
  - @segnavia/format@0.25.0
  - @segnavia/frame@0.25.0
  - @segnavia/html@0.25.0

## 0.24.0

### Minor Changes

- 04a0f71: Add opt-in conversion of raster images through a CMYK press profile.
- 92f0a53: Add opt-in JPEG encoding of converted four-channel CMYK press images.
- 7ae70b2: Add bleed-safe crop marks, optional gap corner marks, and omitted-mark reporting to imposed PDF papers.
- 3be09fa: Add press-profile proofs for page, slide, and supplied raster images.

### Patch Changes

- 7f23541: Anchor press layouts to an exact physical root on screen and in print, independent of Chromium's rounded viewport.
- Updated dependencies [7ae70b2]
- Updated dependencies [7f23541]
- Updated dependencies [5303c90]
- Updated dependencies [7fb9876]
- Updated dependencies [5303c90]
- Updated dependencies [dfbfc4e]
  - @segnavia/format@0.24.0
  - @segnavia/frame@0.24.0
  - @segnavia/html@0.24.0

## 0.23.0

### Minor Changes

- b8d700b: Add measured per-slot overflow policies and refuse printing when configured text does not fit.
- 2826705: Add host data sources as a second slot fill layer with per-value hand overrides.
- 8a6826c: Print every slot fill in one PDF, skipping refused copies only when asked.
- 20456e8: Add QR slots, refuse print and server output with unfilled required slots, and collapse unfilled optional slot elements.

### Patch Changes

- Updated dependencies [b8d700b]
- Updated dependencies [2826705]
- Updated dependencies [c47e666]
- Updated dependencies [8a6826c]
- Updated dependencies [20456e8]
- Updated dependencies [68757a0]
  - @segnavia/format@0.23.0
  - @segnavia/html@0.23.0
  - @segnavia/frame@0.23.0

## 0.22.0

### Minor Changes

- 20cdad3: Declare reusable item slots and fill them consistently in viewers, thumbnails, browser print, and server renders.

### Patch Changes

- Updated dependencies [20cdad3]
  - @segnavia/format@0.22.0
  - @segnavia/html@0.22.0
  - @segnavia/frame@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [2c84e8c]
- Updated dependencies [77ae491]
  - @segnavia/format@0.21.0
  - @segnavia/frame@0.21.0
  - @segnavia/html@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [1f9f4c6]
  - @segnavia/frame@0.20.0
  - @segnavia/format@0.20.0
  - @segnavia/html@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [0f1cf64]
  - @segnavia/frame@0.19.0
  - @segnavia/format@0.19.0
  - @segnavia/html@0.19.0

## 0.18.0

### Minor Changes

- 02c3457: Let each slide choose the frozen animation moment used by browser and PDF deck printing, and let scripted slides hold readiness while drawing that moment.

### Patch Changes

- Updated dependencies [3dfbd5a]
- Updated dependencies [02c3457]
  - @segnavia/format@0.18.0
  - @segnavia/frame@0.18.0
  - @segnavia/html@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [ed1d7f1]
  - @segnavia/format@0.17.0
  - @segnavia/frame@0.17.0
  - @segnavia/html@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [3c52b32]
  - @segnavia/format@0.16.0
  - @segnavia/frame@0.16.0
  - @segnavia/html@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [784441c]
  - @segnavia/frame@0.15.0
  - @segnavia/format@0.15.0
  - @segnavia/html@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [f67a5db]
- Updated dependencies [aea4e97]
  - @segnavia/frame@0.14.0
  - @segnavia/format@0.14.0
  - @segnavia/html@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [44ebc49]
- Updated dependencies [c70aceb]
- Updated dependencies [c70aceb]
  - @segnavia/frame@0.13.0
  - @segnavia/format@0.13.0
  - @segnavia/html@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [01fe469]
- Updated dependencies [3632f54]
  - @segnavia/frame@0.12.0
  - @segnavia/format@0.12.0
  - @segnavia/html@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [5332823]
- Updated dependencies [88a3de9]
- Updated dependencies [c6afc85]
  - @segnavia/frame@0.11.0
  - @segnavia/format@0.11.0
  - @segnavia/html@0.11.0

## 0.10.0

### Patch Changes

- 0b0149c: CMYK press PDFs with gradient patterns now conform to the PDF specification, so Ghostscript-based readers and RIPs no longer drop those gradients.
- Updated dependencies [c7cd26b]
- Updated dependencies [ca26399]
  - @segnavia/frame@0.10.0
  - @segnavia/format@0.10.0
  - @segnavia/html@0.10.0

## 0.9.1

### Patch Changes

- 12faefc: Print pages whose clipped content runs into the bleed at the same size as their screen layout.
  - @segnavia/format@0.9.1
  - @segnavia/frame@0.9.1
  - @segnavia/html@0.9.1

## 0.9.0

### Minor Changes

- 6e2b2dc: Flow long speaker notes onto owned continuation sheets, preserve print color intent inside slide frames, and bound browser print readiness and teardown.

### Patch Changes

- Updated dependencies [c495b99]
- Updated dependencies [6e2b2dc]
- Updated dependencies [82b0071]
  - @segnavia/frame@0.9.0
  - @segnavia/format@0.9.0
  - @segnavia/html@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [20bd5e6]
- Updated dependencies [26b6621]
- Updated dependencies [591c819]
  - @segnavia/format@0.8.0
  - @segnavia/frame@0.8.0
  - @segnavia/html@0.8.0

## 0.7.0

### Minor Changes

- ### `@segnavia/format`

  - Add the validated `BookView` interchange shape and JSON Schema.

  ### `@segnavia/html`

  - Keeps the HTML package aligned with the shared 0.7.0 package release; it has no package-specific API changes.

  ### `@segnavia/frame`

  - Add the continuous-book frame element for host-built book views.
  - Handles links to in-page targets inside a library frame without navigating the frame away. Links to missing targets leave the frame in place.

  ### `@segnavia/react`

  - First release published to npm: typed React components for the player and controls, with `useDeckController` and `useAuthoring`

  ### `@segnavia/render`

  - Keep overflowing multi-page, growing, fluid and book prints at true size and report their clipped content.

  ### `@segnavia/capture`

  - Keeps the capture package aligned with the shared 0.7.0 package release; it has no package-specific API changes.

  ### `@segnavia/voice`

  - Keeps the voice package aligned with the shared 0.7.0 package release; it has no package-specific API changes.

### Patch Changes

- Updated dependencies
  - @segnavia/frame@0.7.0
  - @segnavia/format@0.7.0
  - @segnavia/html@0.7.0

## 0.6.0

### Minor Changes

- ### `@segnavia/format`

  - Keeps the format package aligned with the shared 0.6.0 package release; it has no package-specific API changes.

  ### `@segnavia/html`

  - Keeps the HTML package aligned with the shared 0.6.0 package release; it has no package-specific API changes.

  ### `@segnavia/frame`

  - Defaults to `fit="contain"`, sizing players to contain their slide and controls in the visible viewport.
  - Adds `controls="overlay"` to overlay controls on the slide.
  - Adds the `--segnavia-fit-reserve` and `--segnavia-overlay-scrim` tokens.
  - Stops playback when a player or externally controlled stage disconnects.
  - Behavior change: hosts that need 0.5.0's width-only sizing can set `fit="width"`.

  ### `@segnavia/react`

  - Its `fit` and `controls` props now use the frame's `PlayerFit` and `PlayerControls` types.
  - The package is not yet published to npm.

  ### `@segnavia/render`

  - The press option accepts a greyscale ICC profile and writes a DeviceGray PDF through it.

  ### `@segnavia/capture`

  - Keeps the capture package aligned with the shared 0.6.0 package release; it has no package-specific API changes.

  ### `@segnavia/voice`

  - Keeps the voice package aligned with the shared 0.6.0 package release; it has no package-specific API changes.

### Patch Changes

- Updated dependencies
  - @segnavia/frame@0.6.0
  - @segnavia/format@0.6.0
  - @segnavia/html@0.6.0

## 0.5.0

### Minor Changes

- ### `@segnavia/format`

  - Adds `deckFromSlides(slides, options)`, which turns generic slide rows (HTML or shot, with optional notes, narration and timing) into a validated `Deck`. `omitNotes` drops notes for public use.
  - Adds contents placement, depth, endnotes titles, and recto-opening control to the book format.

  ### `@segnavia/html`

  - Transforms books into ordered HTML sections with generated contents and notes.

  ### `@segnavia/frame`

  - Adds `<segnavia-rail>`, a lazy thumbnail strip, and the player's `rail` attribute. The rail sits at the inline start of the slide (left in left-to-right decks, right in right-to-left ones) and moves below the bar on narrow screens.
  - Adds the opt-in authoring entry `@segnavia/frame/authoring`. `attachAuthoring(player, handlers, options?)` offers reorder (`moveSlide`) and notes (`saveNotes`) only for the handlers a host passes. The library holds the optimistic state, rollback, autosave, and dirty and error events; the host owns every write.
  - While notes have focus, slide scripts are paused so a slide cannot take the editor's keystrokes.
  - Exports the canonical element-name maps.
  - Behavior change: a player in normal page flow now sizes its slide from its width, like a video. A host that gives the player a definite height and wants the slide fitted to it sets `fit="height"`.

  ### `@segnavia/react`

  - New package: typed React components for the player, stage and every control, with `useDeckController` and `useAuthoring`. React and React DOM are peer dependencies of this package only.
  - The package is not yet published to npm.

  ### `@segnavia/render`

  - Prints near-neutral colors with black ink alone within a configurable press tolerance.

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.5.0
  - @segnavia/frame@0.5.0
  - @segnavia/html@0.5.0

## 0.4.0

### Minor Changes

- ### `@segnavia/format`

  - Adds language-aware long-document schemas and validation, including the `Book` value.
  - Adds Arabic, Roman, Hebrew and symbol numbering helpers.
  - Adds portable pronunciation lexicons.

  ### `@segnavia/html`

  - Keeps the HTML package aligned with the shared 0.4.0 package release; it has no package-specific API changes.

  ### `@segnavia/frame`

  - The finished player gains a configurable two-row control bar. The track is on top. Below it come the time, then previous, play and next centered, then the host's actions, mute, captions, notes and presentation.
  - Adds the styled controls `<segnavia-time>`, `<segnavia-mute>` and `<segnavia-captions>`.
  - In continuous playback the track is one seekable timeline. Each slide gets a share proportional to its length, with visible breaks between slides. It can be clicked, dragged or used as a slider from the keyboard.
  - Adds the player attributes `playback`, `captions` and `presentation` (`window`, `native` or `off`). They are observed whenever they are set.
  - Adds the `actions` and `below` slots for host content, and exported parts for every control and caption word state (`word-current`, `word-spoken`).
  - Presentation switches the player to its dark color scheme.
  - The controls use Lucide icons, copied in, with their ISC license in `THIRD-PARTY-NOTICES`; there is no new dependency.
    - The optional entry `@segnavia/frame/icons` exports them for headless hosts, and the headless entry does not include them.
    - Every icon can be replaced through a named slot (`icon-play`, `icon-mute`, ...).
  - `PlayerLabels` gains keys for the new controls. A partial labels object falls back to English for any missing key.
  - Behavior change: `<segnavia-fullscreen>` and the player now present in the window by default. Browser fullscreen is opt-in with `mode="native"` or `presentation="native"`.

  ### `@segnavia/voice`

  - Adds pronunciation dictionaries for the ElevenLabs provider and publishes a lexicon to ElevenLabs as a dictionary.
  - Providers without dictionary support fall back to respelling from the lexicon.

  ### `@segnavia/render`

  - A single-page PDF now clips sideways overflow at the page edge instead of shrinking the page.

  ### `@segnavia/capture`

  - Keeps the capture package aligned with the shared 0.4.0 package release; it has no package-specific API changes.

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.4.0
  - @segnavia/frame@0.4.0

## 0.3.0

### Minor Changes

- ### `@segnavia/format`

  - Adds an optional deck `transition` (fade or slide). Turns stay instant when it is absent.
  - Adds optional slide timing (`beforeMs`, `afterMs`, `holdMs`) and optional deck `playback` (`step` or `continuous`) and `captions` (`on`, `off` or `viewer`). None has a default.

  ### `@segnavia/html`

  - Keeps the HTML package aligned with the shared 0.3.0 package release; it has no package-specific API changes.

  ### `@segnavia/frame`

  - Plays a deck's transition on each turn. A host overrides it on the stage with the `transition` and `transition-duration` attributes or the `transition` property, where `'none'` turns transitions off.
  - The stage turns onto a neighbor slide only once that slide has loaded.
  - Adds pure deck timelines, continuous playback, seek, pause and resume, and persisted viewer mute and caption settings.
  - Adds the `m`, `c` and `f` keys for mute, captions and presentation. They are ignored while typing in an editable field.
  - Breaking: the `ControllerOptions.clock` callback now receives `(slide, audio)` instead of `(narration, audio)`.
  - Breaking: `momentAt(...).annotations` is now `number[] | null`, where `null` means every annotation shows (a slide without narration).
  - Behavior change for existing hosts: pause keeps the position, and Play resumes from it rather than restarting the slide. Play after the deck has ended restarts from the first slide.

  ### `@segnavia/voice`

  - Keeps the voice package aligned with the shared 0.3.0 package release; it has no package-specific API changes.

  ### `@segnavia/render`

  - Adds the `effects` render option, on by default. It rewrites how Chromium writes CSS shadows, blurs and fades into the PDF, so that Apple Preview and Adobe draw them like the screen, and leaves a mask exactly as written when it cannot redraw it exactly. `effects: false` turns it off, and `effects.report` receives counts of rewritten and kept masks.
  - The `press` option now converts conic and repeating gradients to CMYK by sampling their shading.

  ### `@segnavia/capture`

  - Keeps the capture package aligned with the shared 0.3.0 package release; it has no package-specific API changes.

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.3.0
  - @segnavia/frame@0.3.0

## 0.2.0

### Minor Changes

- ### `@segnavia/format`

  - Adds print geometry for trim, bleed, safe areas, crop marks, and custom paper sizes in points.
  - Adds impositions with paper grids, margins, gaps, fit and fill placement, skipped cells, reading direction, and one- or two-sided output with long- or short-edge flips.

  ### `@segnavia/html`

  - Keeps the HTML package aligned with the shared 0.2.0 package release; it has no package-specific API changes.

  ### `@segnavia/frame`

  - Adds on-screen imposed papers and browser printing for imposed pages and decks, including two-sided output.
  - Adds neighbor frames, stable frame identity, page keys, in-window presentation, viewport fitting, and clamped slide links to the deck player.
  - Swaps scripted slides after the incoming frame loads and rebuilds frames when the scripts policy or host CSS changes. Calling `load()` no longer writes `location.hash`.

  ### `@segnavia/voice`

  - Keeps the voice package aligned with the shared 0.2.0 package release; it has no package-specific API changes.

  ### `@segnavia/render`

  - Renders pages and decks through an imposition, including two-sided papers, and preserves HTML slide backgrounds in deck PDFs.
  - Adds a press color engine and a `press` render option that converts PDF output to CMYK through an ICC profile and reports authored raster images that stay RGB.
  - Prints a page with trim and bleed boxes, safe-area properties, and crop marks.

  ### `@segnavia/capture`

  - Keeps the capture package aligned with the shared 0.2.0 package release; it has no package-specific API changes.

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.2.0
  - @segnavia/frame@0.2.0
