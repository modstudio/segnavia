# @segnavia/format

## 0.81.0

### Minor Changes

- 4d3a51c: A page, book, paper, printed page, stage or player now takes messages only from
  the document the library wrote into its frame. When author scripts are refused
  and an outside page replaces that document, for example through a refresh in the
  page's own HTML, everything it sends is ignored: heights, keys, readiness,
  selections, reports and followed links. Hosts change nothing. Frames that run
  author scripts work as before.

  The `FrameOptions` type changes: `linkToken` is replaced by `documentToken`, the
  token a document sends with every message, and `reportLinks`, which reports
  followed links. A document a host builds by hand for `writeFrameDocument` now
  names its `documentToken`, which is `undefined` when it has none.

  Cached covers, pages and slide pictures are drawn again once.

## 0.80.1

### Patch Changes

- 93000a7: Print a document that holds several identical `backdrop-filter` boxes.
  Chromium stores their equal pictures once, and the print refused as if the
  others were missing. `effects.report.raster` counts the stored pictures, so
  boxes with equal pixels count once. The cover and image drawing versions rise
  because the render code they cover changed; drawings look the same.

## 0.80.0

### Minor Changes

- b35b927: Print every chunk of `bookPdf(book, { chunks: 'parts' })` from one composed tab, and measure print overflow inside the page. Remove `replayPlanSlice` and `PlanSlice` from layout, the book build's `flowIds` from html, and the paginated book document's page range, `sliceName`, `pageTargets` and `flowPixelPhases` from frame. Raise the cover and image drawing versions.

### Patch Changes

- 3d780c1: A page, book, printed pages, paper, stage, player or board tells its host when
  a reader follows a link. Set `followLinks` to a `LinkPolicy`: a click in a frame
  that refuses author scripts then keeps the frame on its page, and the element
  raises `segnavia-link-follow` with `{ href }`, typed as `LinkFollowDetail`. The
  host opens the address, or not. Without the option nothing changes.
  `@segnavia/html` exports `linkResolver`, which judges one address against a
  `LinkPolicy`, and `openShadowRoots`, which opens closed declarative shadow roots
  in HTML. The React components take the same `followLinks` prop and an
  `onSegnaviaLinkFollow` handler, and the Vue opt-in types the event.
  The drawing versions rise because the frame code they cover changed; drawings
  look the same.

## 0.79.0

### Minor Changes

- 567bcf2: Align pieces across flowing lines in books and printed documents with `data-align`, `data-line`, and `data-piece`. Set the gap with the paragraph style's `pieceGap`. Wrapped rows stay together across page breaks.
- 44b8fb4: Number marked phrases in books and printed documents with named counters and link to their numbers. Export `resolveCounters` and support Latin letters in `formatNumber`.

## 0.78.0

### Minor Changes

- 8f01114: A brand can pair its text and background colors in `tokens.colorPairs`, and
  `colorPairContrast(tokens)` returns each pair's WCAG 2.2 contrast ratio and
  whether it passes for body and for large text. A low ratio is reported and
  never refused. A pair naming an unknown color is refused when the brand and
  document styles merge. `exportDesignTokens` and `importDesignTokens` carry the
  pairs, and `brandSpecimen` shows each one with its ratio.

## 0.77.0

### Minor Changes

- 1354785: Set `keepTogether: true` on a paragraph style to keep a verse or a wrapping block on one page or column when it fits.

## 0.76.0

### Minor Changes

- f517f90: Book and printed sections can select a named style set with document style fallback.
  Book parts pass their selection to descendants. Web readers can call
  `resolveSectionStyles(document, section, brand)` to resolve the effective styles.
  Image and cover drawing versions rise to 106.

## 0.75.0

### Minor Changes

- 3b1953e: Set `textAlignLast` on a paragraph style to align the last line of justified text in browser views and print. IDML import preserves the corresponding justification settings.
- 72f17b5: Keep matching brackets in the same language phrase when one bracket falls inside it. Raise the image and cover drawing versions to 100.
- 6bbd2f7: Paragraph styles can set `keepLastWords` from 2 to 5 to keep the final words together in views and print.
- 1641ec4: Apply character styles to leading words or text through a delimiter with paragraph `nestedStyles`, and to decimal digit runs with `digitStyle`. Screen and print use the same rules. Image and cover drawing versions rise to 101.
- a9ec19e: Paragraph styles can draw rules above and below the text and place a string or picture marker before the first line.
- b3f19bd: Set `textTransform: uppercase` or `fontVariantCaps: small-caps` on paragraph and character styles for browser views and print. IDML import preserves capitalization and its resets.

## 0.74.0

### Minor Changes

- 4834d61: A picture direction marker shorter than its line is centered on it, and takes an optional `baselineShift`: positive moves it up, negative down.

## 0.73.0

### Minor Changes

- 0eec448: Set `settings.openerStyles` on a book document to give section opener titles, kavanas and descriptions their own paragraph styles. Kavana and description text now follows the section's direction or language, falling back to each paragraph's first strong letter.

## 0.72.0

### Minor Changes

- 3e3e845: `importIdml` takes `origins`, the approvals `sanitize` takes, and keeps asset images under them. A kept address displays and prints only where the host also approves it in the frame or render `origins` and answers it from the render `assets` seam. Every image address the import drops is named, with why, in `report.strippedAssetContent` under the linked URI, and no entry is left out. `@segnavia/html` adds `sanitizeNamingImages`, and asset refusals gain the reason `removed-markup`.

## 0.71.0

### Minor Changes

- 563bfde: Direction types now accept picture markers with alternative text and an optional height. Set `ruleAbove` and `ruleBelow` in `directionLayout` to draw rules across side-by-side directions, including sets that continue across pages.
- e63cdc9: Import instruction styles as directions. A new optional `directions` question and `IdmlDirectionsAnswer` name the paragraph and character styles whose text is a direction; each becomes a declared direction type with that text style. `directionLayout.arrangement` is new: `columns`, the default, arranges adjacent directions as before, and `flow` leaves each where it is in the text, with no columns, table or centering. The import sets `flow`. `@segnavia/html` exports `hasContent`, the test for whether a direction shows anything.
- d9e6966: Import paragraph shading and borders as text-style `shading`, `border`, `padding` and `boxWidth`. Borders were not imported before. A text style's `padding` also takes a size per logical side, `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`; one size keeps working, and `@segnavia/format` exports `PADDING_SIDES`, `isPaddingSides` and `PaddingSides`. Shading colours are now hex with their tint mixed in. Adjacent imported boxes with the same settings join, and a border adds its own width to the box. What the settings cannot say stays CSS or is reported.
- e0a45c4: Text styles now support shading, borders with rounded corners and padding.
  Paragraph boxes can hug their text or span the column. Matching column boxes
  join across consecutive blocks. Conditions can apply a text style to marked
  inclusions and exceptions.

### Patch Changes

- 065431e: Title imported IDML chapters from the paragraph style the host names, through a new optional `chapterTitles` question and answer, and never from story ids. A question marked `optional` never refuses an import. `IdmlCandidate.preview` is now optional. A section or part whose label is blank no longer has a contents or outline entry.

## 0.70.0

### Minor Changes

- e953746: Character styles accept languages and surroundingMarks with the same inheritance and script checks as paragraph styles.
- 206a5b7: Add a host-side Google Fonts source for app fonts with variable weights and Unicode subsets.

### Patch Changes

- The cover and image drawing versions rise to 89, so hosts that cache drawings by
  version redraw them once.
- 5d60d75: `MAX_BASED_ON_LINKS` is exported, giving the longest `basedOn` chain a text
  style may have.
- e4e7a1c: A marked edition now keeps passages excluded by a marked condition and
  exposes their names in `data-segnavia-marked-except`. Hosts can print the
  condition's optional `exceptLabel` using `data-segnavia-label-except`.

## 0.69.12

### Patch Changes

- The cover and image drawing versions rise to 86, so hosts that cache drawings by
  version redraw them once.
- 40512dd: Declare `deliveries` with a name and a `labels` map by language. Mark a block
  or span with `data-segnavia-delivery` to print its label in its own direction
  on screen and in print. Document parsing refuses undeclared deliveries.
- a253ba1: Declare direction types and their layout on a Document. Adjacent directions
  can share columns by type, balance by height or stack under a wrapping
  `data-columns="1"`. Preflight flags empty directions in the selected edition.
- 80c496a: An edition can keep a conditional passage and mark it, with `marked`: the
  passage carries `data-segnavia-marked`, and a condition's optional `label` is
  stamped as `data-segnavia-label` for the host's style to show.
  `data-segnavia-condition-except` leaves a passage out when a condition is on.
  A composed justified paragraph also keeps italics and other inline formatting
  on every line.
- e21d52d: A paragraph text style can name a font and settings for each language with
  `languages`. Phrases in another script are wrapped with their own `lang` and
  `dir`, so each takes its font and a closing mark stays at the sentence's end.
  `surroundingMarks` decides whether quotes and brackets around a phrase go with
  it.
- d645b68: Flowing book sections can use `opener` to show artwork over a real heading.
  The section title feeds contents and running heads. A head template can
  use the section’s `kavana`. With print preflight enabled, missing artwork
  is an error by default. Set `opener-artwork` to `off` for text openers.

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

## 0.69.10

### Patch Changes

- 922add4: Text on a path marked `data-path-align="ink-center"` is centred on the letters
  printed, and the slot report gives each fitted path line its final size and drawn
  length in `lines`.

  A paginated page with a shrink, truncate or refuse slot no longer spends forty
  retries on the hidden copy of its source before printing.

  The cover and image drawing versions rise to 80, so hosts that cache drawings by
  version redraw them once.

## 0.69.9

### Patch Changes

- d79e477: Keep trimmed print lines aligned with the full page and avoid duplicate space beside hidden heading labels. Advance the cover and image drawing versions to 79.

## 0.69.8

### Patch Changes

- 6d1ad55: A slot set on an SVG text path now fits against the length of its path: it
  shrinks to fit, reports overflow, and a line that is still too long is drawn
  whole along a continued copy of the path instead of losing letters. An `svg` block is now measured as one
  box in composed books, preflight and layout providers, so text set inside a
  drawing no longer splits it into lines.

## 0.69.7

### Patch Changes

- 61ea8d3: Size page-window trim spacers from the margins retained by the clone so nested blocks keep their galley positions.

## 0.69.6

### Patch Changes

- 8365b4c: Preserve window destinations when a trimmed page falls back to a full copy, including recomposition after note settlement.

## 0.69.5

### Patch Changes

- d4f3a39: Composing a book whose chapters are wrapped in containers no longer copies the whole chapter onto every page: each page holds only what it shows. Boxes outside the page remain as empty placeholders, so read an element's content from the page that shows it. Tables, flex, grid and column layouts, composed paragraphs and chapters that use counters stay whole. A box that is not drawn is no longer measured for overflow.

## 0.69.4

## 0.69.3

### Patch Changes

- bcc2fc2: Count mixed-size inline boxes as one visual line and carry chains of fitting keeps across page boundaries. Page breaks can change; a saved plan keeps its old breaks, so compute a new plan to get these.

## 0.69.2

### Patch Changes

- a995765: Honor computed orphan and widow constraints on paragraphs nested inside block wrappers when paginating books and printed pages. Page breaks can change, so a saved plan for a wrapped document must be computed again.

## 0.69.1

### Patch Changes

- c36b9bf: Measure justified paragraphs without native line breaks or justification. Image and cover drawing versions rise because affected paragraphs draw differently.
  Collapsed spaces no longer make justified lines overflow.

## 0.69.0

### Patch Changes

- 161aa44: Draw an author CSS column container's column rule between adjacent non-empty columns on every composed page, using its computed width, style and color.
- d16b615: Keep a repeated table header's measured column widths and resolved descendant styles when it is placed outside the table's authored ancestors. Image and cover drawing versions rise, to 60 in this release, because affected repeated headers and column rules draw differently.

## 0.68.1

### Patch Changes

- f47e7e6: A paginated flow honors a forced page break on any in-flow block-level element nested inside a flow child, not only on the flow child itself. For example, `.report-page + .report-page { break-before: page }` now starts each report section on a new page when the sections share one wrapper. Inline elements, side notes and absolutely or fixed positioned boxes never break the flow.

  Pages can paginate differently, so `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise to 57. A saved book plan whose page-list start falls on its block's first line now records that start as the block's own break, so replaying such a plan refuses with "the plan's inputs changed" until a new plan is computed.

- 0e93ad6: The paginated fill names the space above a section's first line with the trade term and applies its rule in one place. Plans do not change. The cover and image drawing versions rise (to 57 in this release, with the nested-break change) because the embedded pagination script changed, so hosts that cache drawings by version redraw them once.

## 0.68.0

### Minor Changes

- e72e60e: Add measured column runs within a pagination block. Balance `data-columns` content by height and keep fitting keep-together runs within one column. Drawing versions rise so hosts redraw kept pictures with the new pagination.

### Patch Changes

- b476cba: Paginate author CSS column containers in reading order. A flow child or any element inside it with a computed `column-count` above one now breaks across pages column by column, with `column-span: all` children spanning the full width, instead of being balanced by the browser over the whole flow. Column structures that cannot be placed exactly in page windows refuse, naming the element and property and what clears it: nested containers (including CSS columns inside a `data-columns` block), containers whose block extents overlap, `column-fill: auto` with a definite block size, spanners that are not direct children, non-uniform ancestor transforms, column rules, inline borders, painted backgrounds and counts above 12.

## 0.67.4

### Patch Changes

- 513cb3d: Composed page windows, repeated table headers and page notes are now size-contained, so printing never splits them again at a sheet edge. Content whose box lays out taller than it paints, such as a scaled wrapper, no longer drops entries from the bottom of a printed page. Other printed pages can shift by under a pixel where printing used to split a view. Format raises the image and cover drawing versions because composed views changed, so stored cover digests change and kept page and cover pictures are redrawn once.

## 0.67.3

### Patch Changes

- edcebbf: Compose Books and printed pages with one measuring Range per measuring pass instead of one per measured element, table cell and text node, so long documents compose faster with identical output.

  Format raises the image and cover drawing versions because composer drawing inputs changed, with no visual change.

## 0.67.2

### Patch Changes

- 24e5fec: Keep author fragmentation rules from emptying clipped composed page views during print, and refuse FontSource fonts or faces that omit required fields.

  Format raises the image and cover drawing versions because composed page print CSS drawing inputs changed, with no visual change.

## 0.67.1

### Patch Changes

- e53ae78: Composing a Book no longer leaves a live measuring Range behind for each character, line and table cell. Those Ranges made long Books compose and print much more slowly: a 164-page Book now renders in about half the time. Format raises the image and cover drawing versions because the composer's drawing inputs changed, with no visual change.
- 21a2093: Book and printed-page composition now run until the render's own bound (`boundMs`) instead of failing after 30 seconds. Format raises the image and cover drawing versions because the render's drawing inputs changed, with no visual change.

## 0.67.0

### Minor Changes

- 13091cb: A section now keeps the space above its first line on the page where it opens, so an opener or cover centered on its page prints centered. Existing Books whose sections have space above their first line will shift down on their opening pages. Saved book plans are now version 10 and must be recomputed.

## 0.66.10

### Patch Changes

- 5e05523: A paginated Book whose continuing sections start between pages prints again, single or with `bookPdf(book, { chunks: 'parts' })`, instead of refusing with "has no printed destination". Each section's link destination and outline entry land on the page where its content begins, and every id in the printed book stays unique.

## 0.66.9

### Patch Changes

- 054a30d: `bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about 20% below a single render on macOS and 7 to 16% below on a Linux CI runner.

## 0.66.8

## 0.66.7

### Patch Changes

- 3468c26: pagePdf and each pagesPdf input can now follow a saved PageList. Composition forces each saved page start, refuses lists that cannot be applied or whose final ranges differ, and leaves pagination unchanged when no list is supplied.
- 0df66a8: Preflight facts `pages[].first` and `.last` now name, at each page edge, the nearest `data-segnavia-id` ancestor of the page's first and last content, inline marks included. Content is text and replaced elements in logical order, and side notes are skipped. Before, the facts named boundary blocks only.

  format adds the `PageList` value (`{ version: 1, pages: { first, last }[] }`) and `pageListFromFacts`, which turns preflight facts into a list and refuses a page with no marked range. Saved plans are unaffected, because the new per-line measurements are left out of the plan input fingerprint.

- ec57bfb: `pagesPdf` and `pagePdf` impose a printed `Document`'s composed pages from the Document's imposition or the render call's imposition. Printed and plain pages occupy one sequence.

  The render refuses a Document and call imposition together, conflicting Document impositions, differing bleed or safe values, mismatched cells, unsupported fit or fold values, and missing print paper, naming how to clear each refusal.

- fed1be8: Browser print imposes a printed `Document`'s composed pages. `printPages` places each composed page in its own cell, aligning its trim to the cell's trim. Printed and plain inputs share one page sequence.

  - The imposition argument is optional. A printed `Document` that declares its own `imposition` uses it.
  - Giving both the Document's imposition and the call's is refused.
  - A cell that differs from the printed paper, a `fit` other than `contain`, or a fold is refused, with the action that clears it.

  `@segnavia/format` adds:

  - `imposeComposedPages`, which maps per-input composed page counts onto an imposition;
  - `printedPagePlacementLayout`, the trim-aligned placement of a printed page;
  - `printedPagePrint` and `printedPageViewport`, which read a page's print paper or refuse without it.

- 3b25444: Show a printed Document's imposed sheets and cells in the printed-pages viewer.

## 0.66.6

### Patch Changes

- 4c3923e: A motif version whose `lang` is `zxx` (no linguistic content) now fits a page or placement of any language, and a page with no language. The choice order is exact language, then primary subtag, then `zxx`, with `when` specificity ranking within each step. `chooseMotifVersion` reports the reading language as `lang`.

  The expanded element of a `zxx` version takes the surrounding language. It carries `lang` only when the placement's own language differs from the page's. Nested motifs see the surrounding language, while the data hook receives it or `zxx` when there is none. A motif with only one language keeps today's behavior.

- A printed `Document` may carry its own `imposition`. `Document.parse` refuses it at `imposition` in each of these cases:

  - the document has no `print.paper`;
  - its pages or sections are on mixed paper;
  - it folds;
  - `fit` is anything but `contain`;
  - its cell is not the page's paper at 100%.

  Each refusal names what clears it. Other document kinds refuse the field. Rendering and the viewer do not read the field yet.

## 0.66.5

### Patch Changes

- 7d3c2e7: RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover proofImage, pdfPageImage, stampPdf and mergePdfs. Their public option types derive their data fields from the exported schemas, while proof profiles, stamp fonts and other live host values stay out of JSON Schema.

  parseRenderCallOptions is now the only render-options parser. It keeps the existing stampPdf watermark-or-protection, mergePdfs metadata, and pdfPageImage page, width and box refusal sentences. pagesPdf no longer parses already-parsed options a second time.

  Format raises the image and cover drawing versions because render option inputs changed.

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

## 0.66.3

### Patch Changes

- 98f17d6: PagePdfOptions and PagesPdfOptions now accept the output of RENDER_OPTION_SCHEMAS.pagePdf and .pagesPdf parse() under exactOptionalPropertyTypes, including preflight, and optional option fields accept an explicit undefined. Passing parsed preflight options to the renderer no longer refuses them, and an explicitly undefined optional callback, such as preflight.report, is treated as absent.

  The image and cover drawing versions rose because drawing source changed, with no visual change.

## 0.66.2

### Patch Changes

- b4ae229: Export the host `Limits`, `OriginApproval`, and `PreflightProfileInput` schemas and the serializable `pagePdf` and `pagesPdf` option schemas, parser, and JSON Schema generator. Malformed metadata and imposition options now produce `RenderRefusedError` instead of exposing a raw Zod error. Wrong-typed serializable render fields now use authored option-path refusals; the existing authored refusals, including `moment`'s finite-epoch sentence, stay unchanged. When options carry several faults, the first one reported can differ from before; for example, an imposition with both an out-of-range paper and too many cells now names the paper first. Drawing versions rise because drawing-source option parsers changed, with no visual change.
- 721b5b2: Raise the drawing versions after drawing source changed. Pictures render the same.

## 0.66.1

### Patch Changes

- 1538e86: Published type declarations now compile under exactOptionalPropertyTypes, for consumers that check library declarations.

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

## 0.65.0

### Minor Changes

- 8fdb207: Give each overlay caption line a dark, host-settable `--segnavia-caption-background` box and show its current word as a solid accent chip. Deck videos re-render with the new caption treatment.

## 0.64.0

### Minor Changes

- 040b063: Let deck videos carry the live player's custom properties to their captions.

### Patch Changes

- 678a1f7: Keep the overlay caption's spoken and current words legible on its scrim in a light color scheme.
  Change a deck video's basis because its captions now render differently.

## 0.63.0

### Patch Changes

- d69f1c9: A printed document whose flow has a heading no longer gains an empty extra paper from the hidden heading-destination links. The links now sit outside the composed flow as in books, so a one-page printed document fits its pages limit again while PDF named destinations and the outline are unchanged.

  Breaking: `printedSectionFlows` and `printedSectionOutlineHtml` now return `{ html, destinations }` and no longer embed the targets block. Place the destinations outside the measured flow with the newly exported `targetLinksForIdsHtml` builder.

  `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise from 6 to 7, so hosts redraw kept page and cover pictures once.

## 0.62.0

### Minor Changes

- 30046ed: Apply CSS, fonts, as-of values, placements, and slot fills to deck videos,
  refuse options that have no video meaning, and include every resolved picture
  input in a stable video basis. `assetBudget` is refused, because the video sets its own asset budget, and `fontLoad.report` now receives font failures from the
  video. Image slides and URL slides without the bridge no longer hang while
  waiting for an authoring frame that never reports ready.

### Patch Changes

- 346ffe1: Lay deck videos out at the selected device's CSS width and draw them at the
  requested output pixels, preserving the player's text, caption, and spacing
  proportions.

## 0.61.0

### Minor Changes

- 7b6b2d8: Mint missing block ids within their owning node. In decks, pages, flows, parts, templates and books, minted block ids change form once from `<rootId>-<n>` to `<nodeId>-<n>`. In decks, adding, editing or reordering other slides no longer renumbers a slide's minted block ids. Host-supplied ids are unaffected.
- 14a5a68: Render a deck's real player to a host-owned MP4 with deterministic frames,
  narration audio, captions, responsive frame sizes and a stable video basis.
  Narration stays offline through the host `assets` seam: the host lists `media`
  in `kinds` for each approved origin that serves narration audio.

## 0.60.3

## 0.60.2

## 0.60.1

### Patch Changes

- 6469c74: deckFromSlides carries a shot row's deviceShots into the slide content instead of refusing it.

## 0.60.0

### Minor Changes

- `deckFromSlides` takes an optional root `id`, so a host can build the same deck with a stable id instead of a random one.
- Model devices: `DEVICES` (`desktop`, `tablet`, `phone`), `DEVICE_SIZES` (tablet 820×1180, phone 390×844), `deviceStageSize` and `deviceForWidth`. A published shot may carry `deviceShots` for tablet and phone. `deviceShotFallbacks` lists slides that fall back to the desktop shot, and the opt-in device-shot preflight check reports them, as an error under `strict`.
- c0b2a1f: Allow hosts to approve CSP-expressible loopback HTTP origins for author assets. A loopback HTTP origin listed in `linkOrigins` now also admits Markdown HTTP links to that origin.

## 0.59.0

### Patch Changes

- 9072044: Add `cleanHtml(html, profile)`, which reduces any HTML to what an `HtmlProfile` admits and reports each removed element, attribute, link scheme and style as `DroppedContent`, at most 256 entries with their paths. Its output is stable when cleaned again. `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise to 4 because the sanitizer they fingerprint changed; drawn pictures are unchanged, so hosts redraw kept pictures once.

## 0.58.0

### Minor Changes

- 5dae2d6: Let a style sheet carry a primary logo and host-named versions, draw it in pages, slides and parent furniture with `segnavia:logo`, and exchange it through the Segnavia design-token extension.
- e7d824d: Publish `IMAGE_DRAWING_VERSION` so hosts can invalidate kept page and slide pictures only when their drawing inputs change.
- 10cdfd4: Draw imposition crop and fold marks in `segnavia-paper`, using the pieces' shared press so bleed and cell placement match PDF output. Report omitted marks with a `marksomitted` event, exposed to Vue and as React `onMarksomitted`. Export the shared mark thickness from format and keep render output on that value.
- 2db9010: Make page totals with `of: 'numbering'` follow the page's own numbering run, including section and record restarts and division boundaries. Saved book plans are now version 9 and must be recomputed.
- 53efe2d: Give slides optional titles that label their rail and segmented-track controls for assistive technology.
- 8d0c1e2: Refuse undefined document slot paths and malformed motif placements, apply image asset approval to SVG image references, and let prepared slots accept record-template keys scoped to one HTML string.
- 19bac8e: Let font sources return approved URL faces, route them through offline render assets, and let stages, players, controllers and slide thumbnails resolve a deck's fonts without copying URL-backed font bytes into every frame.
- 58aa2a5: Allow a host-served URL slide to declare an annotation count and receive its shown cue indexes through the host bridge.

### Patch Changes

- d61d20c: Apply a book document's resolved page limit when validating saved and composed plans.
- 6987b12: Break tall paginated flows through nested block wrappers at any depth.

## 0.57.0

### Minor Changes

- 7fd24f0: Add bounded received-PDF input limits and `renderer.stampPdf` for watermarking and protecting host-supplied PDFs, including the offline asset seam and documented watermark font precedence.
- f94cd2e: Report composed paragraphs whose worst line falls outside its word-spacing limits through the `hj-violations` preflight check.
- 19773f8: Place rich block and inline side notes in paginated margins with shared side resolution, downward stacking, direction isolation, and margin-overset preflight reporting.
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

- 7e96c6d: Set generated contents depth for a whole book or cap it per section with
  `contentsDepth`. The contents node's former `depth` field is refused with a
  remedy naming `contentsDepth`.
- 9cb0c13: Number note series and footnotes from authored heading levels, with labeled heading runs for collected notes.
- c938142: List book-placed note sections in contents and outlines, with note-series `contents` and `contentsLabel` controls.
- 4b4619a: Add sound as a placed asset kind for pages and decks, and refuse declared sounds on every print and PDF path.
- 9121f04: Change preflight coverage shortfalls into the new `coverage-incomplete` check,
  reported as a warning by default and refused under `strict`. Report `status` no
  longer includes `incomplete`; hosts may turn the new check `off` in a custom
  profile.

  `boundPreflightReport` now accepts coverage units and custom bounds in one
  trailing options object; pass custom bounds as `options.bounds`.

- 65df494: Cover one declared font face with the union of supplied weight bands and Unicode ranges in both resolution and frame loading. Font failure and `font-missing` subjects now name each uncovered weight and Unicode range, so hosts should display the more specific subject text unchanged.
- d171860: Compose justified paragraphs into explicit total-fit lines in paginated books and printed pages. `@segnavia/format` now exports the plain composition-style reader and word-spacing validation used by embedded layout scripts.
- 28b7acb: Clip flow blocks at their column instead of tiling printed pages, and report
  block box, descendant and scroll overflow through preflight as a warning by default and an error under
  the strict profile. Remove the unused layout exports for inline-tiled plan
  pages now that composed pages never tile.
- 3e76201: Add named document editions, conditional HTML and nodes, and edition-aware server rendering.
- d235969: Key note series to numbered text lines, with measured lemma anchors and converged line labels in paginated books.
- 0c02e6c: Report document node validation errors at their full paths and list the known node types when a node type is missing or unknown; the document kind then names the types it accepts.
- 4417f9e: Add independent heading listing facts, shared document outlines, and PDF outlines for printed documents.
- dac1f50: Let each record carry one flowing body, either by itself or inserted at a template's `data-record-body` element.
- 1018e31: Add repeat fill and per-region grow, truncate and refuse overflow policies,
  with bounded fill and truncation facts in preflight reports.
- df2f2cd: Number book parts and chapters in contents, outlines and running heads; give parts contents labels; and allow a part to continue on the current page with a generated heading.
- 74a8045: Printed documents hold designed pages, flowing sections and records in any order, and a section can name its own paper with `pageGeometry`.
- 6d22914: Count book division folios without printing them. Contents entries keep an empty number for unprinted pages, authored page references refuse those targets, and pages-total continues to report the counted total.

  Saved plans from earlier plan versions must be recomputed. `pageReferenceFolio` now takes folio print status, division, and reference role in a named options object.

- b64e791: Resolve placed sounds as bounded library buttons, relay their handles from page
  and slide frames, and let the player or a host play them through
  `<segnavia-sound>`. Boards now resolve and show sound items in both tiers.
  `soundFace` in `@segnavia/format` returns the sound face that `soundCover` and
  the placed-sound button share.
- fc68ebf: Accept text-only narration paced by a deck reading speed, with actionable narration-kind refusals. Shared pacing now gives pointed and unpointed Hebrew the same duration by excluding combining marks, and paced voice provider IDs name this timing-rule version so cached timings are not reused.

  Breaking: `slideDurationMs`, `phaseBounds`, `slideStateAt`, `momentAt`, `timedClock`, `speechClock` and the controller `clock` option now take the deck's pacing input (`NarrationPacing`, the deck's `readingSpeed`) as a required argument, so every host times text narration at the deck's reading speed. Pass the deck where you call them.

- 51666c8: Add validated font catalogs and ready-made URL, directory, custom-loader, and combined font sources with bounded per-instance caching.
- 5274414: Give sounds a directional cover, add natural and square thumbnail fits, and provide headless image and sound viewers that share the player controls. Shared controls expose their controller as either deck or playback controller, matching what the property accepts. `@segnavia/format` exports `formatDuration`, the clock text that frame's `formatTime` now uses, and `@segnavia/frame` exports `THUMBNAIL_RATIOS`, the table of thumbnail ratios.
- 55d6829: Breaking: document parsing now refuses keys the document model does not define instead of silently removing them. Each refusal names the full path and unknown key; remove the key, or move a parent page's `margin` to `geometry.margin`, to clear it.
- 260c232: Breaking: `Document.parse` now refuses book and printed-page errors during parsing instead of deferring them until render. A paginated book without a page now uses the Book refusal wording. Parsing also refuses `data-motif-*` fields without `data-motif`, and undeclared `data-variable` refusals now name the document node that contains them.
- d0cd093: Move the repeated table header height from `PaginateBlock.headerHeight` to `PaginateLine.headerHeight` in the `Measurements` schema. A page that starts at a line reserves the headers of every table crossing that line, so a break in a block's paragraphs reserves nothing. Set `headerHeight` on the measured line instead of the block; a block-level `headerHeight` is now dropped when measurements are parsed.
- efe9484: Add `pdfPageImage` to rasterize a selected PDF page and box into an offline, white-ground PNG for host-managed screen renditions. It reads the crop box a page inherits from its page tree, and treats a malformed or zero-area optional box as absent. `@segnavia/format` exports `PAGE_BOXES`, the PDF page box names.
- 053ab6a: Asset refusals identify whether their clearing advice is for the author or the host.
- 2b45442: Publish the document JSON Schema as per-kind branches derived from the document profiles.
- 0919a03: Carry a book's canonical outline into its composed view and make PDF heading tags match the outline's structural depths, including title-only parts and right-to-left books.
- 2a0a47f: Store a page body's markdown source beside its lowered HTML, and let `resolvePageHtml` lower markdown-only bodies with alert-label and origin options through `ResolvePageHtmlOptions`.
- 9fbf790: Place PDF media pages as bounded vector Form XObjects in `pagePdf`, `pagesPdf`, and `bookPdf`, while preserving the host's existing image rendition path for screen views and source-only print answers.
- 6058a2b: Measure source block size, fitted line count or child max-content inline width
  into an authored CSS custom property before pagination. Include the values in
  composition measurements and in the optional `describeDocument` measured
  section.
- a04d05b: Add the shared refusal base and document identity refusals to `@segnavia/format`.
  Expose machine-readable refusal details from `@segnavia/html`.
  Expose machine-readable refusal details from `@segnavia/frame`.
  Expose machine-readable refusal details from `@segnavia/voice`.
  Expose structured render and asset refusal details from `@segnavia/render`.
- cf01807: Allow section and part titles, contents labels and subtitles to carry directed language runs, and preserve authored subheading inline content in generated contents.
  Allow `plainText` to flatten optional run text without a separate presence check.
- b451aa0: Offer `deterministicNewId` for hosts that need repeatable document and block ids.
- a1419bb: Add configurable line numbers to paginated books and printed documents, including Hebrew numbering, section restarts, margin placement, and preflight collision reports.
- 31c2def: Add paragraph composer, word-spacing, and hyphenation style properties with CSS compilation, reading, and IDML import support.

### Patch Changes

- 054d18b: Refusal and preflight messages name the right fact and remedy for required fields, slotless templates, non-https URLs, library font properties and font faces.
- e603def: List each normalized origin approval once when host approvals repeat a default.
  Clarify that sanitizer origin approvals add to the defaults.
- e2e58c9: Document that `approvedOrigins` leaves out path-scoped approvals and that a Content-Security-Policy should be built from `approvedSources`.

## 0.56.0

### Minor Changes

- fc051c9: Keep painted block decoration inside flowing page windows.
- 2deede2: Allow an origin approval to carry a whole-segment path prefix. Frame CSP sources and reuse decisions now preserve approved paths, while sanitizing and offline rendering refuse requests outside them.
- 48d62f3: Carry a book's as-of policy into its view, resolve and fill book and paper days in browser frames, and forward as-of inputs through live board items.

  React Book and Paper bindings expose their `asof` events and React now includes the Board element binding.

- f30c51f: Approve Iconify, Unsplash, Unsplash+ and Pexels image origins by default.
- a4cf3d5: Select, focus, remove and reveal board labels and sections alongside items, and expose the shared `boardFocusOrder` policy.

  Breaking for hosts: `segnavia-board-selection` now reports tagged `entries` and `entry` instead of `nodes` and `node`. Read `entry.kind`, then `entry.item`, `entry.label` or `entry.section`; the kind-specific item and label fields remain and section fields are added. The `items` and `labels` arrays, and their `item` and `label` singletons, now follow selection order instead of board order.

- 3b4872d: Carry a host-supplied as-of moment through resolved days and expose it to page furniture as zoned ISO 8601 text, omitting the value when the host supplies no moment.
- 7f1bd6f: Report each refused asset reference once with its URL, optional origin, fetch kind, stable reason, message and clearing advice. Script sources are now reported when scripts are off, and relative CSS URLs and imports are reported with their authored values.

  Breaking for hosts:

  - `assetOriginRefusals` returns `AssetRefusal[]` instead of `string[]`. Read `refusal.message` for the human reason and `refusal.advice` for what clears it.
  - The refused branch from `originDecision` is `{ allowed: false, refusal }` instead of `{ allowed: false, reason }`. Read `refusal.message` and `refusal.advice` instead of parsing `reason`.
  - A render now refuses a relative or protocol-relative `url()` or `@import` in author CSS.

- 5cb5000: Approve Fontsource CDN stylesheets and font files under their documented jsDelivr paths by default.
- 592bda3: Declare font faces over inclusive weight ranges and let a font source identify faces already present in the document.
- 4214953: Report measured preflight coverage and run slot and font preflight checks for deck PDFs, slide images and cover images.

  Breaking for hosts: `PreflightReport.status` can now be `incomplete`, and every report includes `coverage`. Handle the new status when switching over every report status.

### Patch Changes

- 7f39300: Mint UUIDs on plain-HTTP pages and give cover digest failures a secure-context remedy.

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

- 4467aa3: Avoid redundant document move operations when removing a sibling.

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
- a98274d: Add deduplicated preflight checks for in-frame missing fonts, reasoned missing placements, overset slots, invalid custom properties across composed styles, and fetching CSS constructs to composed books and printed pages.
- 9fb55dd: Add bounded preflight profiles, issues and layout facts for composed books and printed pages. Browser book and page elements now emit live `preflight` reports, and strict profiles refuse overset regions or furniture.

  Breaking on 0.x: preflight replaces the `data-segnavia-region-overflow` and `data-segnavia-furniture-overflow` attributes. Render's `OverflowReport` no longer carries region or furniture entries; composed renders can report server-side preflight through their render options.

## 0.53.0

### Minor Changes

- 370e995: Let slot values and the Fields panel use per-design overrides ahead of shared fills.
- b44a38d: Expose structured measure, limit and actual values when a host limit refuses format, frame or render output.
- d90ef76: Accept the stored `CoverInput` in `coverDigest`, matching the renderer's
  `coverImage` input. This breaking 0.x change refuses a parsed `Cover` in
  `coverDigest`; holders of one can pass `coverDigestMaterial(cover, options)` to
  `digestCoverMaterial`.
- 30bd6b7: Let documents declare the calendar day their data is for and resolve its time zone in one place.
- b5cde83: Allow multi-word lexicon terms while preserving script captions, and let ElevenLabs dictionary publishing safely control case sensitivity and cancellation.
- 7f5ed55: Export font manifest reference helpers and accept references, an optional font manifest or no fonts when reading or packing local fonts.
- 41c3b46: Change the default note-symbol sequence to `* § ‖ ¶`. This is a breaking
  0.x change for books that use `marker: 'symbols'`; restore dagger marks with
  `marker: { symbols: ['*', '†', '‡', '§'] }`.

  A note series may now provide its own repeating `{ symbols: [...] }` sequence
  or use `{ mark: '⁂' }` to give every note the same fixed, unnumbered mark.
  Used series are refused when their repeated marks can overlap, including when
  a symbol-like mark uses only the characters of a used number system.

- 1bd389b: Expose board-node movement, label resizing, and node marquee geometry for browser and server callers.
- 252b705: Select each page's parent page by an ordered list of rules.

  `parentRules` is a list of `{ when?, parent }` on a document, section, template
  or part. A rule's `when` may name a position (`documentFirst`, `documentLast`,
  `sectionFirst` or `sectionLast`), a face (`recto` or `verso`) or `blank`. The
  first rule whose stated conditions all match wins, and the last rule is the
  unconditional default. A section's list replaces the template's, the
  template's replaces the book's, and the book's replaces the built-in lists for
  flowing, templated and designed pages. Printed documents take a list on the
  document and on each section. Selection runs while pages fill, then again over
  the finished pages, and a parent change that would alter the text area is
  refused.

  Breaking: `parentRules` replaces the per-role `parents` on book sections,
  parts and templates, and `rules` on printed pages. Each old field is refused
  with a remedy naming `parentRules`. Parsing refuses a host parent page named
  under the reserved `segnavia:` namespace (base a new name on the built-in
  instead), a `when` with no condition, a default rule that is not last, a rule
  naming an unknown parent, and `parentRules` on a template used by a record.
  `Measurements.parentNames` is removed. Saved plan version 4 includes each
  page's parent page in its fingerprint; recompute saved plans made with an
  earlier version.

- 6b4d309: Resolve a document's as-of day once for page and document previews, browser printing, and page rendering; pass it to host content seams; and expose it to bindings, reports, and element events.
- dfbbb55: Let `deckFromSlides` carry a style sheet into the deck document it builds.
- b157cf9: Give board labels an authored wrap width, width-aware measurement, and logical resize anchoring.

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- 358b110: Paginated books now honor keeps on nested blocks. A list item or other
  block inside a container that sets `break-inside: avoid` is no longer split
  across pages. A nested heading or speaker kept with the next element moves
  with the block that follows its container instead of ending a page alone.
- 25f56a9: Show every reported slot state in the item settings Fields panel.

## 0.52.0

### Minor Changes

- 719d636: Declare typed variables and resolve them for every planned page.

  A `text` variable takes its value from the content or from section titles and
  picks the value at the page's first line (`start`), the first set on the page
  (`first`) or the last (`last`), carrying a value across pages that set none.
  `folio` and `pages` variables give the page's folio and the page total of the
  division numbering, the whole document or the page's record. Content refers to
  a variable with `data-variable`, and each page's resolved values are in
  `PlanPage.variables`.

  Breaking: a variable is typed by `kind` (`text`, `folio` or `pages`) instead of
  `valueType`, and the unsupported `date` and `meta` value types are no longer
  accepted. Parsing refuses an undeclared `data-variable` reference, a repeated
  variable name and a name under the reserved `segnavia:` prefix. `Measurements`
  carries the declared `variables`. Saved plan version 3 hashes each page's
  resolved variables; recompute saved plans made with an earlier version.

## 0.51.0

### Minor Changes

- dc433bb: Allow author scripts, styles, fonts and images through one kind-aware origin policy in live frames and offline rendering. Google Fonts and pinned script CDNs are approved by default; hosts add `{ origin, kinds }` entries with `origins`.

  Breaking: replace `dependencyOrigins: [origin]` with `origins: [{ origin, kinds: ['script', 'style', 'font'] }]`, and replace the render `dependencies(url)` cache with `assets(url, { kind, signal })`. Rendered assets default to 50 MiB per document and 10 MiB each through host-only `limits.assets`.

  A remote image in converted Markdown is kept only when its image origin is approved by `origins`; converter protocol allowances no longer bypass the origin policy.

  Cover-image rendering forwards `origins` and `assets`. Page thumbnails, live composed-page views, and both composed-page print frames carry `origins` into their author-frame CSP.

  Refused-script frames inherit `manifest-src 'none'`, `prefetch-src 'none'` and `child-src 'none'` from `default-src 'none'`.

  `srcset` candidates follow the same origin policy as `img src`.

- 2564247: Use `DocumentOp` and `DocumentBatch` as the board operation model, with rebased
  per-writer undo and remote edits through `BoardEditing.applyRemote`.

  `editBoard` now takes a parsed board `Document` and returns the edited
  `document` with its `batch`. `BoardEditing.apply` and `applyRemote` refuse a
  conflicting batch whole and direct the host to rebuild it against the current
  board.

  This removes `BoardOp`, `applyBoardOps`, `invertBoardOps`, `diffBoards`,
  `SectionFields`, and `jsonSchemas().boardOp`.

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

- ba2b416: A book section may set `contentsLabel` and `subtitle`. The label replaces the section title in the contents entry and the PDF bookmark, and the subtitle sits beneath the contents entry. Each takes its own text's direction first through `entryDirection`. An empty label or subtitle is refused. A placed section now keeps every section field when it resolves.
- 1395b57: A book section may set `opens: 'continue'` to join the preceding flowing section's flow without a page break, keeping its own contents entry, outline node, heading destination and running-head title. `BookOpens` gains `continue`, while a part's `opens` stays `recto`, `verso` or `any`. `continue` is refused on the first section of a division or part, on or after a non-flowing section, and together with section `numbering` or `parents`. Recto planning skips a continuing section. A page mark whose element sets `data-mark-scope="flow"` is not carried into a later section's flow, and `PaginateMark` and `PaginatePageMarks` carry that optional `scope`. The `title` running-head source shows the first section title on the page.
- 9d16f46: Take a page Document as the designed-cover input and refuse the legacy Page shape. Put the cover print setting on the Document root; a print setting on the page node is not read. The cover page body must contain stored HTML, so pass a markdown Document through `@segnavia/html`'s `parseDocument` first. Parsed covers still expose the lowered Page value to render and frame consumers.
- 498edfc: Declare a document's fonts as a font manifest and report every face that is missing. `StyleSheet.fonts` is now a record keyed by font name: an app font with its `FontDeclaration` faces (`weight`, `style`, `unicodeRange`, `script: 'hebrew'`), or a local font with its fallback. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. A declared face the host does not supply is reported `unsupplied`, and one Chromium does not load is reported `unloaded`; composition continues at the fallback. Render reports through `fontLoad.report({ failures })`, and the page, paper, stage and book elements dispatch `fontfailure`. Add `matchFaces`, `rangeSample`, `fontManifestWithReferences` and `persistedFontManifestWithReferences`. Breaking: the retired `FontReference[]` form of `style.fonts` is refused, and a font the source does not know no longer refuses the render.
- 5a1a73f: Put press fields in a printable Document's `print` setting for decks, books and printed pages. Their PDFs now write trim and bleed boxes and crop marks on every page, and deck notes sheets take press fields from the deck's `print`.

  Imposition no longer accepts `bleed` or `safe`, and `notesPaper` no longer accepts press fields. Pieces on one imposition must have the same `print.bleed` and `print.safe`; composition refuses the first piece that differs. Invalid paper fields on deck and book `print` values, removed imposition fields, removed `PrintOptions.sheet`, and press fields on `notesPaper` are refused with their replacement settings.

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
- fefb30e: Allow each paginated book section to select a named paper geometry while keeping one page plan and one PDF. Page composition, screen presentation, saved plans, parent pages, placements, running furniture, folios, destinations and press boxes follow each page's selected trim.
- b44900a: Compose books and printed pages with one measure, plan, and dress runtime. Replace `BOOK_COMPOSER_SCRIPT` and `PRINTED_PAGE_COMPOSER_SCRIPT` with `COMPOSER_SCRIPT` and `composerScript`, and add optional `PaginateBlock.id`, `PaginateBlock.breakBefore` and `PaginateBlock.breakAfter` measurements. A forced page break before or after a block starts a new page in the plan.

## 0.50.0

### Minor Changes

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

## 0.49.0

### Migrating from 0.48

0.49.0 is a clean break. Stored documents and host calls are not upgraded at parse time, so update them before moving to 0.49.0:

- **Document input:** every viewing, printing and rendering entry point takes one `Document`, `{ type: 'document', kind, ... }`, with `kind` set to `deck`, `page`, `printed`, `book` or `board`. The `Deck`, `Page`, `Book`, `printedPages` and board input shapes, their type exports and their JSON Schemas are removed, and `jsonSchemas().document` is the host schema. "Document input and migration" in the repository's `docs/architecture.md` maps every legacy field to its place in a `Document`.
- **Resolvers, events and builders:** placement resolvers return a page or printed `Document` in a page answer. Board item resolvers return deck and page `Document` payloads, and paper item resolvers return page or printed `Document` payloads. `<segnavia-board>`'s `board` property, its change and share events and its editing callback carry the board `Document`. `deckFromSlides` returns a deck `Document` and takes `{ settings: { scripts, dir, lang }, data: { slots } }`. A board item's legacy `kind: 'image'` is no longer read as `media`; write `kind: 'media'`.
- **Ids:** `Document.parse` and `parseDocument` keep every supplied node and block id and mint missing ones through the `newId` option (by default `crypto.randomUUID()`). Pass a deterministic `newId` for reproducible output, and store the returned `Document` to keep its ids. Duplicate ids are refused.
- **Board inversion:** `invertOps` now inverts document operations; board operations are inverted by `invertBoardOps`.
- **Book and parent-page margins:** replace `{ top, bottom, inner, outer }` with `{ blockStart, blockEnd, inlineStart, inlineEnd }`. All four are required. `inlineStart` is the binding edge and `inlineEnd` the outer edge. Physical or inner/outer names are refused.
- **Print margins:** replace the physical `{ top, right, bottom, left }` (`Margin`) with the same binding-relative `LogicalMargin`. On a right-to-left single page, the inline edges now mirror.
- **Sizes:** `Size` is now `PixelSize` (an authored canvas in whole pixels) or `MeasuredSize` (a measured box, which may be fractional). Paper sizes state their unit (`mm`, `in` or `pt`), and vector media use `PointSize`.
- **IDML:** `IdmlMargin` is removed; use `PhysicalMargin`, in points.
- **Limits:** pass one `limits` value to every render and print call:
  - `maxSheets` becomes `limits.sheets` and `maxBytes` becomes `limits.bytes`.
  - On decks, `maxSlides`, `maxSlideBytes` and `maxNotesBytes` become `limits.slides`, `limits.slideBytes` and `limits.notesBytes`.
  - `localFonts.limits` becomes `limits.localFonts`.
  - A removed key is refused with its replacement named, and an unknown key is refused with an instruction to remove it.
  - `RenderLimits`, `DeckLimits`, `LocalFontLimits`, `LOCAL_FONT_LIMITS` and `PRINTED_PAGE_LIMIT` are no longer exported; use `Limits`, `DEFAULT_LIMITS` and `resolveLimits`.
- **Page limit:** a document with printed pages, or a paginated book, may declare `limits.pages`. It defaults to 500, and a host's `limits.pages` is a ceiling over it. Refusals for every limit now share one text.

### Minor Changes

- ea9421b: Pass `{ type: 'document', kind: 'deck', ... }` for decks and `{ type: 'document', kind: 'page', ... }` for screen pages. Deck and page entry points no longer accept the old `Deck` and `Page` input shapes, and `deckFromSlides` now returns a deck `Document`.
- ed3c7cd: Replace package-local paper, margin, size, and direction types with the shared format values.

  Book and parent-page content margins now require all four logical edges and refuse legacy physical or inner/outer names.

  Print margins are binding-relative, so right-to-left single-page printing mirrors the inline edges.

  Raster media intrinsic sizes now require whole pixels, while vector and document media sizes remain point-valued and may be fractional.

  The IDML package no longer exports `IdmlMargin`; IDML page margins use the shared `PhysicalMargin` type, in points.

- 53afd24: Add atomic agent-facing document commands, plain JSON document descriptions, and a configurable concise-description text bound. Description plan and report sections arrive with the saved `Plan` and the layout `Report`.
- 7c5952b: Add the shared `Numbering` value, `computeFolios`, and `sequenceFolios`, including restarts and uncounted pages.

  Compute book, printed-page, deck, and rendered PDF folios through the shared function without changing their rendered numbering.

- e126784: Mint required node and content-block ids through a host-supplied `newId` seam, preserve existing ids, and refuse duplicates across one document.
- ea9421b: Remove the legacy deck, page, book, and board input type exports and their generated JSON Schemas. Pass a `Document` instead; see “Document input and migration” in `docs/architecture.md` for every field mapping.
- ea9421b: Add the unified `Document` structure schema, kind profiles, generated exported-schema manifest, and pure lowerings to the existing per-kind parsed values.
- b3f94ac: Add atomic, fingerprinted `DocumentOp` batches with apply, inversion, and document diff helpers. `jsonSchemas()` publishes `documentOp` and `documentBatch`. Board inversion is now exported as `invertBoardOps` so `invertOps` names document inversion.
- f36066e: Add the document block view and block operations. `blockView` lists every block in document order with its id, kind, text, class, attributes, content address and enclosing block. `insertBlock`, `setBlock`, `moveBlock` and `removeBlock` compile an edit to `setContent` operations with priors, so `applyOps` checks staleness and `inverseBatch` undoes it. They take `BlockOpOptions` with the host's `newId`. A block may stand only where its kind and its parent allow, and every fragment an operation writes must re-parse to itself. Block operations do not sanitize; speaker notes are plain text and hold no blocks.

  `@segnavia/format` now exports `DOCUMENT_NODE_MODEL`, `documentEntries` and `requireParsedDocument`, so other packages read the document model rather than copying it.

- 860d9d3: Replace the separate page, deck, render, image and local-font ceilings with one format-owned `Limits` value.

  Resolve document page declarations against host ceilings and use one refusal text at every enforcement site.

  Render hosts rename `maxSheets` to `sheets` and `maxBytes` to `bytes`; deck hosts rename `maxSlides` to `slides`, `maxSlideBytes` to `slideBytes` and `maxNotesBytes` to `notesBytes`. Local-font count and byte ceilings move from `localFonts.limits` to `limits.localFonts`. Capture keeps its own `output.maxBytes` option and maps it to `limits.bytes`.

- ea9421b: Pass `{ type: 'document', kind: 'board', ... }` to `<segnavia-board>`. Its `board` property, change and share events, and editing callback now carry the board `Document`; `documentFromBoard` raises internal board edits without dropping the source document's root fields.

  Board item resolvers now return deck and page `Document` payloads, and paper item resolvers return page or printed `Document` payloads.

## 0.48.0

### Minor Changes

- ed0f315: Make printed-page composition independent of the host window and share the paper viewport calculation across browser and server printing.
- e25fc69: Add shared document metadata for printed-page previews and PDFs.

## 0.47.0

### Minor Changes

- 6ef773e: Keep small printed structures together by default and allow content CSS to control fragmentation explicitly.

## 0.46.0

## 0.45.0

## 0.44.0

### Minor Changes

- 39b04fb: Add a pure structural board description for agents, including filtering, paging, geometry, and shape-confidence details.
- 2bfaeb2: Add pure `BoardCommand` item editing, `BoardTarget`, and atomic `editBoard` batches with diffs, resolved geometry changes, adjustments, and refusals.
- ab876ef: Add granular, invertible board operations. `BoardOp` is a Zod schema published as `jsonSchemas().boardOp`; `applyBoardOps` refuses malformed or stale operations, `diffBoards` computes the operations between two boards, and `invertOps` reverses them. `Board.parse` now keeps the first occurrence of a section member listed more than once, instead of accepting the repeat.
- 1e4aada: Edit board sections, labels, titles, and text direction through board commands.
- 70ceccb: Add optional measured sizes to `BoardLabel` and export `boardShapes`, `BoardItemFact`, `labelShape`, `provisionalShape`, and `resolvedShape` from format.

  Boards whose items reuse one address for different asset kinds are now refused; hosts with such stored boards must give each kind its own address.

  The public `resolvedShape` export from frame now takes a `BoardItemFact` instead of a `ResolvedBoardItem`; callers must pass the format shape fact.

## 0.43.0

### Patch Changes

- 4f77670: Declare Bun 1.4.2 or later as a supported runtime.

## 0.42.0

## 0.41.0

## 0.40.1

### Patch Changes

- Publish every package at one version. The 0.40.0 publish stopped partway: `@segnavia/render` and `@segnavia/capture` 0.40.0 were never published. 0.40.1 has the same code as 0.40.0. Use 0.40.1 in place of 0.40.0.

## 0.40.0

### Minor Changes

- 636664c: Add full, standard, wide and numeric widths for flowing pages, with shared host overrides across browser and server surfaces.

  The `FLUID_WIDTH` format export is removed. Use `PAGE_WIDTHS` or `resolvePageWidth` instead.

  Legacy `fluid` page data now parses as `{ width: 'full', height: 'auto' }`. Existing cover digests therefore change once, so hosts should expect to redraw cached cover images once. Re-serializing a parsed legacy page writes the new shape, which older library versions cannot read.

- 12c57ab: Add HTML or markdown page bodies, sanitized markdown conversion, outlines, and the reader geometry for wide markdown content.

  A page re-serialized by this version cannot be read by an older library because its content is stored under `body`. Cover digests change, so hosts should redraw kept cover images.

## 0.39.0

### Minor Changes

- d36e171: Hosts can model media assets and contextual placements and detect placement cycles.

  The imposition type `Placement` is now `ImpositionPlacement`.

- 35024b0: Hosts can give decks designed covers, use stable cover picture digests, and render cover images offline at an exact thumbnail width. A cover takes any sheet its print setting describes, and 160 × 100 mm when it has none. Boards and thumbnails display designed covers. Page images with a print setting are drawn at the sheet size and no longer grow to their content height.
- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.
- 2341d56: Read a named face from a TrueType or OpenType collection. Collection faces are selected by PostScript name and extracted to standalone font bytes before browser or PDF loading.
- 0979253: Resolve placed media in page and book HTML through one host seam: an `img` with `data-segnavia-media` is resolved through the `placements: { resolve, report? }` option on page, paper, document, book, thumbnail and board elements, browser `printPages` and the page and book render options. `@segnavia/format` exports `FLUID_WIDTH`, the viewport width of a fluid page.

### Patch Changes

- dd46281: Stack several page-placed note series at the foot of a paginated book page. Each used series forms a declaration-ordered group with its own measured top gap, numbering and marker, and continued notes remain in their series group on later pages.

## 0.38.0

### Minor Changes

- b8569dc: Add recursive named parts and front, body and end divisions to books, including structural contents, outlines and part running heads. A parsed `Book` carries its body as `body`; `chapters` is still accepted as input, but a host that read `book.chapters` after parsing reads `book.body` or `bookSections(book)` instead. Parts nest at most six deep, and a part with neither an opening nor a section inside it is refused.
- afb281b: Fit a template region's text to its box. A `[data-region]` element may declare `data-fit-min` and `data-fit-step` as absolute CSS lengths. Its authored font size is the maximum, and the paginated composer steps the size down until the region's text fits, on screen and in the PDF alike. Text still overflowing at the minimum goes into the overflow report. A minimum above the authored size is reported as its own overflow entry. An invalid, non-positive or non-absolute value in template or region HTML is refused at build.
- Model a book's notes as named series. A book declares them with `notes: [{ name, placement: page|chapter|part|book, numbering: chapter|part|book, marker, title }]`; `footnotes` and `endnotes` configure the two default series. A repeated call `<a data-note-ref>` keeps the first number. Chapter-placed endnote sections gain a scope subheading, `p.segnavia-notes-scope`.
- fdd794a: A paginated page's text area now follows its parent page's margins.

  - **Per page:** text height follows each page's parent. The text box, columns, windows and furniture strips are sized from the parent page, on screen and in the PDF.
  - **Per flow:** a flowing section's opener, recto and verso parents must leave one text width. A mismatch is refused at print and at IDML import, naming the parents and both widths.
  - **Galley image cap:** the shortest of the flow's parent text heights.
  - **Opener refusal:** a section's first content that does not fit its opener is refused, naming the opener parent.
  - **Margins:** every resolved parent page must leave a positive text area.
  - **Window edges:** cloned window edges keep the galley's pixel phase, so pointed Hebrew marks are not clipped.

- c3c0505: Add book authors and subjects, and preserve PDF metadata and outline destinations across continuous and paginated book rendering.
- 4824f85: Store artifact-style HTML unchanged as a scripted page. Hosts can set `dependencyOrigins` for scripts, styles and fonts and supply the render-time `dependencies` cache seam. Static markup and render requests to known package CDNs require exact versions; the viewer CSP is origin-granular, so runtime imports at an approved origin are not version-pinned. Scripted frames add `allow-forms` under `form-action 'none'` so submit handlers run without allowing a real submission, and never add `allow-same-origin`. Scripted viewers now refuse remote images and connections through a tighter CSP.
- e44df2c: Share one 64-face, 32 MiB local-font transport bound between browser packing and server rendering.

## 0.37.0

### Minor Changes

- b8c262d: `@segnavia/format` lets a paginated book view carry its continuous HTML build.
  `@segnavia/html` adds named print, galley and flow document builds with responsive columns, scaled held pages, continuous notes and shared position keys.

## 0.36.0

## 0.35.0

## 0.34.0

## 0.33.0

## 0.32.0

## 0.31.0

## 0.30.0

### Patch Changes

- 677a43a: Accept a variable font's weight range on a host-supplied face. Refuse `bolder` and `lighter` as face weights.

## 0.29.0

## 0.28.0

### Minor Changes

- 48493cf: Carry a sanitized `Book.css` stylesheet after generated font CSS and before host render CSS in every book view and PDF.
- 492e956: Place designed pages and per-section parent pages in a paginated book.
- ab06b35: Print a paginated book from Chromium's line boxes, with footnotes, column runs, marks and running heads.
- ca43ac9: Place any named page mark in a paginated book's parent-page head or foot with `data-motif="segnavia:mark"`, `data-motif-name` and optional `data-motif-which`.
- f491698: Fill templated pages, report overfull regions and apply host slot values in a paginated book.

## 0.27.0

### Minor Changes

- add7c29: Print pages with parent-page furniture from the browser, using the same composed papers and identity-imposition policy as server PDF rendering.
- be667fe: Add motif definitions, version selection, host source types, expansion, save-time placement refusals, and consistent page viewing, image and PDF wiring.
- eadae7c: Move book folios and running heads onto default parent pages backed by reserved library motifs.
- f98d1bd: Package a page's named local font faces as JSON-safe transport and accept them for one server render alongside the FontSource that establishes each local reference's app-font fallback. Validate signatures and host-set limits, embed only requested families, report missing local faces, and retain no decoded face after the call.
- efb84cb: Let a page and a motif name app and local fonts. The host supplies app faces through FontSource; a browser helper reads local fonts. Preview, print and server PDF embed the same data: faces for app fonts. A server PDF shows the declared fallback for a local font until server local fonts exist.
- bc3b86c: Add inherited parent pages, printed-page roles and numbered head and foot motifs to server-rendered flowing pages.

## 0.26.0

### Minor Changes

- 31831c0: Add folded impositions with half, letter, Z, gate and custom presets, panel page maps, and dashed fold marks on imposed PDFs.
- 84522f0: Add a markColor option so crop marks can draw in registration color on single pages and imposed papers.

## 0.25.0

### Patch Changes

- 8aa5beb: Export schemas for slot keys, slot values, and fill value records.

## 0.24.0

### Minor Changes

- 7ae70b2: Add bleed-safe crop marks, optional gap corner marks, and omitted-mark reporting to imposed PDF papers.

### Patch Changes

- 7f23541: Anchor press layouts to an exact physical root on screen and in print, independent of Chromium's rounded viewport.

## 0.23.0

### Minor Changes

- b8d700b: Add measured per-slot overflow policies and refuse printing when configured text does not fit.
- 2826705: Add host data sources as a second slot fill layer with per-value hand overrides.
- 20456e8: Add QR slots, refuse print and server output with unfilled required slots, and collapse unfilled optional slot elements.

## 0.22.0

### Minor Changes

- 20cdad3: Declare reusable item slots and fill them consistently in viewers, thumbnails, browser print, and server renders.

## 0.21.0

### Minor Changes

- 2c84e8c: Add optional page identities and a document authoring rail with optimistic drag and keyboard reordering.
- 77ae491: Add translatable named-paper metadata, bounded custom paper validation, stored print-setting schemas, and a paper picker with a React wrapper.

## 0.20.0

## 0.19.0

## 0.18.0

### Minor Changes

- 3dfbd5a: Add common online-printer trim sizes as named papers.
- 02c3457: Let each slide choose the frozen animation moment used by browser and PDF deck printing, and let scripted slides hold readiness while drawing that moment.

## 0.17.0

### Minor Changes

- ed1d7f1: Rename `step` playback to `segmented`; `step` still parses. Show the deck's time in both playback modes, hide Play on a deck nothing can play, hide host actions while presenting, keep the stage shadow inside the player, fade the rail's scrolled edges, use the closed-caption icon, and label the notes field "Notes".

## 0.16.0

### Minor Changes

- 3c52b32: Lay out auto-managed board sections as explicit grids and edit their cell placements.

## 0.15.0

## 0.14.0

### Minor Changes

- aea4e97: Fit board sections to their members across membership changes, preserve membership within the starting box, show drop targets, and move overlapping items, sections and labels clear as one undoable edit.

## 0.13.0

### Minor Changes

- c70aceb: Add immutable board move, resize, removal and insertion edits.

## 0.12.0

## 0.11.0

### Minor Changes

- 88a3de9: Add board listing policy, host-provided item names and content search, reveal geometry, and the headless `<segnavia-board-list>` element.

## 0.10.0

### Minor Changes

- ca26399: Add the Board value and pure placement geometry for bounds, view transforms,
  visibility, hit-testing and automatic arrangement.

## 0.9.1

## 0.9.0

### Minor Changes

- 82b0071: Add opt-in responsive decks whose screen canvases reflow at the stage box size while rail thumbnails and print remain fixed.

## 0.8.0

### Minor Changes

- 20bd5e6: Add a deck-level framed-image option with per-slide overrides for images and shots.

  Give slide canvases in the styled player a white, host-customizable backdrop while keeping headless stages transparent.

- 591c819: `@segnavia/format` adds deck and slide fit options for image and shot content.

  `@segnavia/frame` applies shared fit geometry to the stage, rail and print output.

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

## 0.6.0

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
