# @segnavia/html

## 0.81.0

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/format@0.81.0
  - @segnavia/layout@0.81.0

## 0.80.1

### Patch Changes

- Updated dependencies [93000a7]
  - @segnavia/format@0.80.1
  - @segnavia/layout@0.80.1

## 0.80.0

### Minor Changes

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
- b35b927: Print every chunk of `bookPdf(book, { chunks: 'parts' })` from one composed tab, and measure print overflow inside the page. Remove `replayPlanSlice` and `PlanSlice` from layout, the book build's `flowIds` from html, and the paginated book document's page range, `sliceName`, `pageTargets` and `flowPixelPhases` from frame. Raise the cover and image drawing versions.

### Patch Changes

- Updated dependencies [3d780c1]
- Updated dependencies [b35b927]
  - @segnavia/format@0.80.0
  - @segnavia/layout@0.80.0

## 0.79.0

### Minor Changes

- 44b8fb4: Number marked phrases in books and printed documents with named counters and link to their numbers. Export `resolveCounters` and support Latin letters in `formatNumber`.

### Patch Changes

- Updated dependencies [567bcf2]
- Updated dependencies [44b8fb4]
  - @segnavia/format@0.79.0
  - @segnavia/layout@0.79.0

## 0.78.0

### Minor Changes

- 8f01114: A brand can pair its text and background colors in `tokens.colorPairs`, and
  `colorPairContrast(tokens)` returns each pair's WCAG 2.2 contrast ratio and
  whether it passes for body and for large text. A low ratio is reported and
  never refused. A pair naming an unknown color is refused when the brand and
  document styles merge. `exportDesignTokens` and `importDesignTokens` carry the
  pairs, and `brandSpecimen` shows each one with its ratio.

### Patch Changes

- Updated dependencies [8f01114]
  - @segnavia/format@0.78.0
  - @segnavia/layout@0.78.0

## 0.77.0

### Minor Changes

- 1354785: Set `keepTogether: true` on a paragraph style to keep a verse or a wrapping block on one page or column when it fits.

### Patch Changes

- Updated dependencies [1354785]
  - @segnavia/format@0.77.0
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
  - @segnavia/layout@0.76.0

## 0.75.0

### Minor Changes

- 72f17b5: Keep matching brackets in the same language phrase when one bracket falls inside it. Raise the image and cover drawing versions to 100.
- 6bbd2f7: Paragraph styles can set `keepLastWords` from 2 to 5 to keep the final words together in views and print.

### Patch Changes

- Updated dependencies [3b1953e]
- Updated dependencies [72f17b5]
- Updated dependencies [6bbd2f7]
- Updated dependencies [1641ec4]
- Updated dependencies [a9ec19e]
- Updated dependencies [b3f19bd]
  - @segnavia/format@0.75.0
  - @segnavia/layout@0.75.0

## 0.74.0

### Minor Changes

- 4834d61: A picture direction marker shorter than its line is centered on it, and takes an optional `baselineShift`: positive moves it up, negative down.

### Patch Changes

- Updated dependencies [4834d61]
  - @segnavia/format@0.74.0
  - @segnavia/layout@0.74.0

## 0.73.0

### Minor Changes

- 0eec448: Set `settings.openerStyles` on a book document to give section opener titles, kavanas and descriptions their own paragraph styles. Kavana and description text now follows the section's direction or language, falling back to each paragraph's first strong letter.

### Patch Changes

- Updated dependencies [0eec448]
  - @segnavia/format@0.73.0
  - @segnavia/layout@0.73.0

## 0.72.0

### Minor Changes

- 3e3e845: `importIdml` takes `origins`, the approvals `sanitize` takes, and keeps asset images under them. A kept address displays and prints only where the host also approves it in the frame or render `origins` and answers it from the render `assets` seam. Every image address the import drops is named, with why, in `report.strippedAssetContent` under the linked URI, and no entry is left out. `@segnavia/html` adds `sanitizeNamingImages`, and asset refusals gain the reason `removed-markup`.

### Patch Changes

- 741046b: Joined text boxes apply their padding at the box's outer edges only, so lines across a join are spaced like lines within a paragraph.
- Updated dependencies [3e3e845]
  - @segnavia/format@0.72.0
  - @segnavia/layout@0.72.0

## 0.71.0

### Minor Changes

- 563bfde: Direction types now accept picture markers with alternative text and an optional height. Set `ruleAbove` and `ruleBelow` in `directionLayout` to draw rules across side-by-side directions, including sets that continue across pages.
- 065431e: Title imported IDML chapters from the paragraph style the host names, through a new optional `chapterTitles` question and answer, and never from story ids. A question marked `optional` never refuses an import. `IdmlCandidate.preview` is now optional. A section or part whose label is blank no longer has a contents or outline entry.
- e63cdc9: Import instruction styles as directions. A new optional `directions` question and `IdmlDirectionsAnswer` name the paragraph and character styles whose text is a direction; each becomes a declared direction type with that text style. `directionLayout.arrangement` is new: `columns`, the default, arranges adjacent directions as before, and `flow` leaves each where it is in the text, with no columns, table or centering. The import sets `flow`. `@segnavia/html` exports `hasContent`, the test for whether a direction shows anything.
- d9e6966: Import paragraph shading and borders as text-style `shading`, `border`, `padding` and `boxWidth`. Borders were not imported before. A text style's `padding` also takes a size per logical side, `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`; one size keeps working, and `@segnavia/format` exports `PADDING_SIDES`, `isPaddingSides` and `PaddingSides`. Shading colours are now hex with their tint mixed in. Adjacent imported boxes with the same settings join, and a border adds its own width to the box. What the settings cannot say stays CSS or is reported.
- e0a45c4: Text styles now support shading, borders with rounded corners and padding.
  Paragraph boxes can hug their text or span the column. Matching column boxes
  join across consecutive blocks. Conditions can apply a text style to marked
  inclusions and exceptions.

### Patch Changes

- Updated dependencies [563bfde]
- Updated dependencies [065431e]
- Updated dependencies [e63cdc9]
- Updated dependencies [d9e6966]
- Updated dependencies [e0a45c4]
  - @segnavia/format@0.71.0
  - @segnavia/layout@0.71.0

## 0.70.0

### Minor Changes

- e953746: Multilingual character styles isolate matching phrases on screen and in print. Nested styles control their own phrases.

### Patch Changes

- 5d60d75: `textStyleClass` is exported, giving the class name a text style compiles to.
- e4e7a1c: A marked edition now keeps passages excluded by a marked condition and
  exposes their names in `data-segnavia-marked-except`. Hosts can print the
  condition's optional `exceptLabel` using `data-segnavia-label-except`.
- Updated dependencies [e953746]
- Updated dependencies [5d60d75]
- Updated dependencies [206a5b7]
- Updated dependencies [e4e7a1c]
  - @segnavia/format@0.70.0
  - @segnavia/layout@0.70.0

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
- Updated dependencies [40512dd]
- Updated dependencies [a253ba1]
- Updated dependencies [80c496a]
- Updated dependencies [e21d52d]
- Updated dependencies [d645b68]
  - @segnavia/format@0.69.12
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
  - @segnavia/layout@0.69.11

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
  - @segnavia/layout@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [d79e477]
  - @segnavia/format@0.69.9
  - @segnavia/layout@0.69.9

## 0.69.8

### Patch Changes

- Updated dependencies [6d1ad55]
  - @segnavia/format@0.69.8
  - @segnavia/layout@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [61ea8d3]
  - @segnavia/format@0.69.7
  - @segnavia/layout@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [8365b4c]
  - @segnavia/format@0.69.6
  - @segnavia/layout@0.69.6

## 0.69.5

### Patch Changes

- Updated dependencies [d4f3a39]
  - @segnavia/format@0.69.5
  - @segnavia/layout@0.69.5

## 0.69.4

### Patch Changes

- cbb9ea6: Allow document rules that were previously ignored to override book contents and notes defaults, which may change their appearance.
  - @segnavia/format@0.69.4
  - @segnavia/layout@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [bcc2fc2]
  - @segnavia/format@0.69.3
  - @segnavia/layout@0.69.3

## 0.69.2

### Patch Changes

- Updated dependencies [a995765]
  - @segnavia/format@0.69.2
  - @segnavia/layout@0.69.2

## 0.69.1

### Patch Changes

- Updated dependencies [c36b9bf]
  - @segnavia/format@0.69.1
  - @segnavia/layout@0.69.1

## 0.69.0

### Patch Changes

- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/format@0.69.0
  - @segnavia/layout@0.69.0

## 0.68.1

### Patch Changes

- Updated dependencies [f47e7e6]
- Updated dependencies [0e93ad6]
  - @segnavia/format@0.68.1
  - @segnavia/layout@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [b476cba]
- Updated dependencies [e72e60e]
  - @segnavia/format@0.68.0
  - @segnavia/layout@0.68.0

## 0.67.4

### Patch Changes

- Updated dependencies [513cb3d]
  - @segnavia/format@0.67.4
  - @segnavia/layout@0.67.4

## 0.67.3

### Patch Changes

- Updated dependencies [edcebbf]
  - @segnavia/format@0.67.3
  - @segnavia/layout@0.67.3

## 0.67.2

### Patch Changes

- 24e5fec: Keep author fragmentation rules from emptying clipped composed page views during print, and refuse FontSource fonts or faces that omit required fields.

  Format raises the image and cover drawing versions because composed page print CSS drawing inputs changed, with no visual change.

- Updated dependencies [24e5fec]
  - @segnavia/format@0.67.2
  - @segnavia/layout@0.67.2

## 0.67.1

### Patch Changes

- Updated dependencies [e53ae78]
- Updated dependencies [21a2093]
  - @segnavia/format@0.67.1
  - @segnavia/layout@0.67.1

## 0.67.0

### Patch Changes

- Updated dependencies [13091cb]
  - @segnavia/format@0.67.0
  - @segnavia/layout@0.67.0

## 0.66.10

### Patch Changes

- Updated dependencies [5e05523]
  - @segnavia/format@0.66.10
  - @segnavia/layout@0.66.10

## 0.66.9

### Patch Changes

- 054a30d: `bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about 20% below a single render on macOS and 7 to 16% below on a Linux CI runner.
- Updated dependencies [054a30d]
  - @segnavia/layout@0.66.9
  - @segnavia/format@0.66.9

## 0.66.8

### Patch Changes

- @segnavia/format@0.66.8
- @segnavia/layout@0.66.8

## 0.66.7

### Patch Changes

- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/format@0.66.7
  - @segnavia/layout@0.66.7

## 0.66.6

### Patch Changes

- 4c3923e: A motif version whose `lang` is `zxx` (no linguistic content) now fits a page or placement of any language, and a page with no language. The choice order is exact language, then primary subtag, then `zxx`, with `when` specificity ranking within each step. `chooseMotifVersion` reports the reading language as `lang`.

  The expanded element of a `zxx` version takes the surrounding language. It carries `lang` only when the placement's own language differs from the page's. Nested motifs see the surrounding language, while the data hook receives it or `zxx` when there is none. A motif with only one language keeps today's behavior.

- Updated dependencies
  - @segnavia/format@0.66.6
  - @segnavia/layout@0.66.6

## 0.66.5

### Patch Changes

- Updated dependencies [7d3c2e7]
  - @segnavia/format@0.66.5
  - @segnavia/layout@0.66.5

## 0.66.4

### Patch Changes

- 5c4c66e: RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover bookPdf and bookPlan, and BookPdfOptions and BookPlanOptions derive their serializable fields from those schemas.

  Malformed bookPdf and bookPlan breaks now refuse with `<call> options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.` instead of being accepted. When progress and a later data field are both malformed, the data-field refusal is reported first.

  HTML now exports the shared `AsOfZone` schema used by render option schemas and as-of input parsing.

  Format raises the image and cover drawing versions because render option inputs changed.

- Updated dependencies [b905809]
- Updated dependencies [5c4c66e]
- Updated dependencies [6d23b7c]
  - @segnavia/format@0.66.4
  - @segnavia/layout@0.66.4

## 0.66.3

### Patch Changes

- Updated dependencies [98f17d6]
  - @segnavia/format@0.66.3
  - @segnavia/layout@0.66.3

## 0.66.2

### Patch Changes

- Updated dependencies [b4ae229]
- Updated dependencies [721b5b2]
  - @segnavia/format@0.66.2
  - @segnavia/layout@0.66.2

## 0.66.1

### Patch Changes

- Updated dependencies [1538e86]
  - @segnavia/format@0.66.1
  - @segnavia/layout@0.66.1

## 0.66.0

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.66.0
  - @segnavia/layout@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/format@0.65.0
  - @segnavia/layout@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [678a1f7]
- Updated dependencies [040b063]
  - @segnavia/format@0.64.0
  - @segnavia/layout@0.64.0

## 0.63.0

### Minor Changes

- d69f1c9: A printed document whose flow has a heading no longer gains an empty extra paper from the hidden heading-destination links. The links now sit outside the composed flow as in books, so a one-page printed document fits its pages limit again while PDF named destinations and the outline are unchanged.

  Breaking: `printedSectionFlows` and `printedSectionOutlineHtml` now return `{ html, destinations }` and no longer embed the targets block. Place the destinations outside the measured flow with the newly exported `targetLinksForIdsHtml` builder.

  `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise from 6 to 7, so hosts redraw kept page and cover pictures once.

### Patch Changes

- Updated dependencies [d69f1c9]
  - @segnavia/format@0.63.0
  - @segnavia/layout@0.63.0

## 0.62.0

### Patch Changes

- Updated dependencies [346ffe1]
- Updated dependencies [30046ed]
  - @segnavia/format@0.62.0
  - @segnavia/layout@0.62.0

## 0.61.0

### Minor Changes

- 7b6b2d8: Mint missing block ids within their owning node. In decks, pages, flows, parts, templates and books, minted block ids change form once from `<rootId>-<n>` to `<nodeId>-<n>`. In decks, adding, editing or reordering other slides no longer renumbers a slide's minted block ids. Host-supplied ids are unaffected.

### Patch Changes

- Updated dependencies [7b6b2d8]
- Updated dependencies [14a5a68]
  - @segnavia/format@0.61.0
  - @segnavia/layout@0.61.0

## 0.60.3

### Patch Changes

- @segnavia/format@0.60.3
- @segnavia/layout@0.60.3

## 0.60.2

### Patch Changes

- @segnavia/format@0.60.2
- @segnavia/layout@0.60.2

## 0.60.1

### Patch Changes

- Updated dependencies [6469c74]
  - @segnavia/format@0.60.1
  - @segnavia/layout@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies [c0b2a1f]
  - @segnavia/format@0.60.0
  - @segnavia/layout@0.60.0

## 0.59.0

### Minor Changes

- 9072044: Add `cleanHtml(html, profile)`, which reduces any HTML to what an `HtmlProfile` admits and reports each removed element, attribute, link scheme and style as `DroppedContent`, at most 256 entries with their paths. Its output is stable when cleaned again. `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise to 4 because the sanitizer they fingerprint changed; drawn pictures are unchanged, so hosts redraw kept pictures once.
- 4551106: Add `HtmlProfile`, one validated value naming what a stored HTML fragment may contain: blocks, marks, link schemes, alignment, direction and merge-token atoms, with the fixed semantic-to-tag mapping in `HTML_PROFILE_MAPPING`.

### Patch Changes

- df08514: Document how a host uses one HTML profile for server cleaning and the visual editor, including the drop report.
- 2df9821: Add the profile-bound HTML editor element with merge-field atoms, normalize editor list markup and merge-field tokens in `cleanHtml`, export the merge-field token grammar, and expose the shared style installer through a browser entry point.
- Updated dependencies [9072044]
  - @segnavia/format@0.59.0
  - @segnavia/layout@0.59.0

## 0.58.0

### Minor Changes

- 5dae2d6: Let a style sheet carry a primary logo and host-named versions, draw it in pages, slides and parent furniture with `segnavia:logo`, and exchange it through the Segnavia design-token extension.
- 8d0c1e2: Refuse undefined document slot paths and malformed motif placements, apply image asset approval to SVG image references, and let prepared slots accept record-template keys scoped to one HTML string.
- 19bac8e: Let font sources return approved URL faces, route them through offline render assets, and let stages, players, controllers and slide thumbnails resolve a deck's fonts without copying URL-backed font bytes into every frame.

### Patch Changes

- b1b1694: Resolve content text variables in continuous-book print furniture from their printed target destinations.
- Updated dependencies [5dae2d6]
- Updated dependencies [e7d824d]
- Updated dependencies [b1b1694]
- Updated dependencies [10cdfd4]
- Updated dependencies [2db9010]
- Updated dependencies [53efe2d]
- Updated dependencies [8d0c1e2]
- Updated dependencies [d61d20c]
- Updated dependencies [19bac8e]
- Updated dependencies [58aa2a5]
- Updated dependencies [6987b12]
  - @segnavia/format@0.58.0
  - @segnavia/layout@0.58.0

## 0.57.0

### Minor Changes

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

- 3e76201: Add named document editions, conditional HTML and nodes, and edition-aware server rendering.
- d235969: Key note series to numbered text lines, with measured lemma anchors and converged line labels in paginated books.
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
- 943d69d: Add print-safe checkbox, answer-line, and answer-box fields to authored content. Markdown task lists now emit checkbox field spans instead of native disabled inputs, and converter policies no longer exempt inert controls from sanitizing.
- a898633: Add structured active-content findings that pair removed HTML and CSS constructs with their asset refusals.
- 053ab6a: Asset refusals identify whether their clearing advice is for the author or the host.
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
- a1419bb: Add configurable line numbers to paginated books and printed documents, including Hebrew numbering, section restarts, margin placement, and preflight collision reports.
- 31c2def: Add paragraph composer, word-spacing, and hyphenation style properties with CSS compilation, reading, and IDML import support.

### Patch Changes

- e603def: List each normalized origin approval once when host approvals repeat a default.
  Clarify that sanitizer origin approvals add to the defaults.
- 3ace440: Keep a `contents: false` section's title and headings out of generated contents and PDF outlines, including headings on designed and templated pages.
- b6a4273: Set multi-block note bodies without nesting their authored blocks in a paragraph.
- Updated dependencies [7fd24f0]
- Updated dependencies [f94cd2e]
- Updated dependencies [19773f8]
- Updated dependencies [6000aff]
- Updated dependencies [73d203d]
- Updated dependencies [7e96c6d]
- Updated dependencies [9cb0c13]
- Updated dependencies [c938142]
- Updated dependencies [4b4619a]
- Updated dependencies [054d18b]
- Updated dependencies [9121f04]
- Updated dependencies [65df494]
- Updated dependencies [d171860]
- Updated dependencies [28b7acb]
- Updated dependencies [3e76201]
- Updated dependencies [d235969]
- Updated dependencies [0c02e6c]
- Updated dependencies [e603def]
- Updated dependencies [e2e58c9]
- Updated dependencies [4417f9e]
- Updated dependencies [dac1f50]
- Updated dependencies [1018e31]
- Updated dependencies [8012f7a]
- Updated dependencies [df2f2cd]
- Updated dependencies [74a8045]
- Updated dependencies [6d22914]
- Updated dependencies [b64e791]
- Updated dependencies [fc68ebf]
- Updated dependencies [51666c8]
- Updated dependencies [5274414]
- Updated dependencies [55d6829]
- Updated dependencies [260c232]
- Updated dependencies [d0cd093]
- Updated dependencies [efe9484]
- Updated dependencies [053ab6a]
- Updated dependencies [2b45442]
- Updated dependencies [0919a03]
- Updated dependencies [2a0a47f]
- Updated dependencies [9fbf790]
- Updated dependencies [6058a2b]
- Updated dependencies [a04d05b]
- Updated dependencies [cf01807]
- Updated dependencies [b451aa0]
- Updated dependencies [a1419bb]
- Updated dependencies [31c2def]
- Updated dependencies [6d3ecf6]
  - @segnavia/format@0.57.0
  - @segnavia/layout@0.57.0

## 0.56.0

### Minor Changes

- 48d62f3: Carry a book's as-of policy into its view, resolve and fill book and paper days in browser frames, and forward as-of inputs through live board items.

  React Book and Paper bindings expose their `asof` events and React now includes the Board element binding.

- ded2142: Let stages, players, thumbnails and browser deck printing take as-of inputs, bind the resolved deck or page day and report it.
- 979581b: Resolve a deck's or book's as-of day in server PDF and image renders, fill its reserved as-of bindings, and date deterministic output from that day.

  `@segnavia/html` exports `fillDeckAsOfBindings`, `fillBookAsOfBindings`, `mapBookHtml` and `bindBookRecordValues` for the shared deck and book binding walks.

  `expandFrameBookValue` from `@segnavia/frame/motifs` takes the as-of `day` before `profile`, as `expandFramePage` does. A caller that passes `profile` positionally moves it one place later. `resolveDeckMedia` and `resolveMediaContent` from `@segnavia/frame/print-document` take an optional trailing `day`.

- 3b4872d: Carry a host-supplied as-of moment through resolved days and expose it to page furniture as zoned ISO 8601 text, omitting the value when the host supplies no moment.
- 7f1bd6f: Report each refused asset reference once with its URL, optional origin, fetch kind, stable reason, message and clearing advice. Script sources are now reported when scripts are off, and relative CSS URLs and imports are reported with their authored values.

  Breaking for hosts:

  - `assetOriginRefusals` returns `AssetRefusal[]` instead of `string[]`. Read `refusal.message` for the human reason and `refusal.advice` for what clears it.
  - The refused branch from `originDecision` is `{ allowed: false, refusal }` instead of `{ allowed: false, reason }`. Read `refusal.message` and `refusal.advice` instead of parsing `reason`.
  - A render now refuses a relative or protocol-relative `url()` or `@import` in author CSS.

### Patch Changes

- Updated dependencies [fc051c9]
- Updated dependencies [2deede2]
- Updated dependencies [48d62f3]
- Updated dependencies [f30c51f]
- Updated dependencies [a4cf3d5]
- Updated dependencies [7f39300]
- Updated dependencies [3b4872d]
- Updated dependencies [7f1bd6f]
- Updated dependencies [5cb5000]
- Updated dependencies [592bda3]
- Updated dependencies [4214953]
  - @segnavia/format@0.56.0
  - @segnavia/layout@0.56.0

## 0.55.0

### Minor Changes

- 49a3ef0: Place parent-page regions on any edge of the page. A parent page declares `regions: { [name]: { edge, html } }`, with `edge` one of `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`. A region fills the margin band on its edge: block-edge regions are as wide as the text area, and inline-edge regions are as tall as it. The binding and outer edges mirror between recto and verso, and they flip in a right-to-left book. `basedOn` merges regions by name. Layout exports the pure `regionBox`, which the composer and the PDF margin layer both use.

  A book's own parent pages now reach the PDF margin layer, and a continuous book's margin layer follows section and book `parentRules`. Region HTML can be edited through document commands: `setContent` on a parent page's `regions` takes the region name as its key and keeps the region's edge.

  Breaking for hosts:

  - `head` and `foot` are removed from parent pages and are refused with a remedy. Declare `regions: { head: { edge: 'blockStart', html } }` or `regions: { foot: { edge: 'blockEnd', html } }`. The built-in parents declare these two regions.
  - `regions` takes `{ edge, html }` values instead of HTML strings.
  - Composed pages mark each region with `data-segnavia-region` and `data-segnavia-edge`, replacing `data-segnavia-head` and `data-segnavia-foot`.
  - A `setContent` on parent-page `regions` without a key, or with a region name the parent does not declare, is refused.

### Patch Changes

- Updated dependencies [9d871c5]
- Updated dependencies [4467aa3]
- Updated dependencies [49a3ef0]
- Updated dependencies [ade7a55]
  - @segnavia/format@0.55.0
  - @segnavia/layout@0.55.0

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

- a98274d: Add deduplicated preflight checks for in-frame missing fonts, reasoned missing placements, overset slots, invalid custom properties across composed styles, and fetching CSS constructs to composed books and printed pages.
- dd8cf59: Add server preflight reports to composed book, printed-page and page-image renders, and let document descriptions carry a preflight section. A render refuses a preflight profile that does not resolve before it starts the browser. Frame exports `PREFLIGHT_ATTRIBUTE` from its book-document and printed-page-document entries.

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
  - @segnavia/format@0.54.0
  - @segnavia/layout@0.54.0

## 0.53.0

### Minor Changes

- 370e995: Let slot values and the Fields panel use per-design overrides ahead of shared fills.
- 41c3b46: Change the default note-symbol sequence to `* § ‖ ¶`. This is a breaking
  0.x change for books that use `marker: 'symbols'`; restore dagger marks with
  `marker: { symbols: ['*', '†', '‡', '§'] }`.

  A note series may now provide its own repeating `{ symbols: [...] }` sequence
  or use `{ mark: '⁂' }` to give every note the same fixed, unnumbered mark.
  Used series are refused when their repeated marks can overlap, including when
  a symbol-like mark uses only the characters of a used number system.

- 8f3c1be: Head collected endnote groups by their numbering scope instead of their placement. Notes collected at the back of the book or a part that restart per chapter or part now print one heading per run. A series numbered through the book prints none, including when it is placed per chapter or per part. A heading uses the scope's short title (`runningHead`) before its full title.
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

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- Updated dependencies [370e995]
- Updated dependencies [b44a38d]
- Updated dependencies [d90ef76]
- Updated dependencies [30bd6b7]
- Updated dependencies [56bb43a]
- Updated dependencies [b5cde83]
- Updated dependencies [7f5ed55]
- Updated dependencies [41c3b46]
- Updated dependencies [1bd389b]
- Updated dependencies [358b110]
- Updated dependencies [252b705]
- Updated dependencies [6b4d309]
- Updated dependencies [25f56a9]
- Updated dependencies [dfbbb55]
- Updated dependencies [b157cf9]
  - @segnavia/format@0.53.0
  - @segnavia/layout@0.53.0

## 0.52.0

### Patch Changes

- Updated dependencies [719d636]
  - @segnavia/format@0.52.0
  - @segnavia/layout@0.52.0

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

- ba2b416: A book section may set `contentsLabel` and `subtitle`. The label replaces the section title in the contents entry and the PDF bookmark, and the subtitle sits beneath the contents entry. Each takes its own text's direction first through `entryDirection`. An empty label or subtitle is refused. A placed section now keeps every section field when it resolves.
- 498edfc: Declare a document's fonts as a font manifest and report every face that is missing. `StyleSheet.fonts` is now a record keyed by font name: an app font with its `FontDeclaration` faces (`weight`, `style`, `unicodeRange`, `script: 'hebrew'`), or a local font with its fallback. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. A declared face the host does not supply is reported `unsupplied`, and one Chromium does not load is reported `unloaded`; composition continues at the fallback. Render reports through `fontLoad.report({ failures })`, and the page, paper, stage and book elements dispatch `fontfailure`. Add `matchFaces`, `rangeSample`, `fontManifestWithReferences` and `persistedFontManifestWithReferences`. Breaking: the retired `FontReference[]` form of `style.fonts` is refused, and a font the source does not know no longer refuses the render.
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

### Patch Changes

- 1395b57: A book section may set `opens: 'continue'` to join the preceding flowing section's flow without a page break, keeping its own contents entry, outline node, heading destination and running-head title. `BookOpens` gains `continue`, while a part's `opens` stays `recto`, `verso` or `any`. `continue` is refused on the first section of a division or part, on or after a non-flowing section, and together with section `numbering` or `parents`. Recto planning skips a continuing section. A page mark whose element sets `data-mark-scope="flow"` is not carried into a later section's flow, and `PaginateMark` and `PaginatePageMarks` carry that optional `scope`. The `title` running-head source shows the first section title on the page.
- 22c3521: A paginated book section may set `numbering: { counted: false }` or `numbering: { restart: N }`. Plan folios are the single source of page numbers: `Plan.folios` entries are `string | null`, where null marks an uncounted or blank page, and must match `pages` in length. Contents numbers and running folios read them, and the printed PDF carries them as page labels. Section numbering is refused on a continuous book or with a restart beyond the division's number system.
- fefb30e: Allow each paginated book section to select a named paper geometry while keeping one page plan and one PDF. Page composition, screen presentation, saved plans, parent pages, placements, running furniture, folios, destinations and press boxes follow each page's selected trim.
- Updated dependencies [dc433bb]
- Updated dependencies [2564247]
- Updated dependencies [355e4fb]
- Updated dependencies [ba2b416]
- Updated dependencies [1395b57]
- Updated dependencies [9d16f46]
- Updated dependencies [498edfc]
- Updated dependencies [5a1a73f]
- Updated dependencies [8ae6b29]
- Updated dependencies [e5b86f8]
- Updated dependencies [22c3521]
- Updated dependencies [fefb30e]
- Updated dependencies [b44900a]
  - @segnavia/format@0.51.0
  - @segnavia/layout@0.51.0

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

- 8f84d79: Add universal book and printed-page planning, including capped convergence, and route frame composition through the shared plans.
- Updated dependencies [8f84d79]
- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/layout@0.50.0
  - @segnavia/format@0.50.0

## 0.49.0

### Migrating from 0.48

See the `@segnavia/format` 0.49.0 changelog for what to change in stored documents and host calls.

### Minor Changes

- ed3c7cd: Replace package-local paper, margin, size, and direction types with the shared format values.

  Book and parent-page content margins now require all four logical edges and refuse legacy physical or inner/outer names.

  Print margins are binding-relative, so right-to-left single-page printing mirrors the inline edges.

  Raster media intrinsic sizes now require whole pixels, while vector and document media sizes remain point-valued and may be fractional.

  The IDML package no longer exports `IdmlMargin`; IDML page margins use the shared `PhysicalMargin` type, in points.

- 53afd24: Add atomic agent-facing document commands, plain JSON document descriptions, and a configurable concise-description text bound. Description plan and report sections arrive with the saved `Plan` and the layout `Report`.
- 7c5952b: Add the shared `Numbering` value, `computeFolios`, and `sequenceFolios`, including restarts and uncounted pages.

  Compute book, printed-page, deck, and rendered PDF folios through the shared function without changing their rendered numbering.

- e126784: Mint required node and content-block ids through a host-supplied `newId` seam, preserve existing ids, and refuse duplicates across one document.
- ea9421b: Placement resolvers now return a page or printed `Document` in a page answer. See “Document input and migration” in `docs/architecture.md` for the payload mapping.
- f36066e: Add the document block view and block operations. `blockView` lists every block in document order with its id, kind, text, class, attributes, content address and enclosing block. `insertBlock`, `setBlock`, `moveBlock` and `removeBlock` compile an edit to `setContent` operations with priors, so `applyOps` checks staleness and `inverseBatch` undoes it. They take `BlockOpOptions` with the host's `newId`. A block may stand only where its kind and its parent allow, and every fragment an operation writes must re-parse to itself. Block operations do not sanitize; speaker notes are plain text and hold no blocks.

  `@segnavia/format` now exports `DOCUMENT_NODE_MODEL`, `documentEntries` and `requireParsedDocument`, so other packages read the document model rather than copying it.

- 860d9d3: Replace the separate page, deck, render, image and local-font ceilings with one format-owned `Limits` value.

  Resolve document page declarations against host ceilings and use one refusal text at every enforcement site.

  Render hosts rename `maxSheets` to `sheets` and `maxBytes` to `bytes`; deck hosts rename `maxSlides` to `slides`, `maxSlideBytes` to `slideBytes` and `maxNotesBytes` to `notesBytes`. Local-font count and byte ceilings move from `localFonts.limits` to `limits.localFonts`. Capture keeps its own `output.maxBytes` option and maps it to `limits.bytes`.

### Patch Changes

- Updated dependencies [ea9421b]
- Updated dependencies [ed3c7cd]
- Updated dependencies [53afd24]
- Updated dependencies [7c5952b]
- Updated dependencies [e126784]
- Updated dependencies [ea9421b]
- Updated dependencies [ea9421b]
- Updated dependencies [b3f94ac]
- Updated dependencies [f36066e]
- Updated dependencies [860d9d3]
- Updated dependencies [ea9421b]
  - @segnavia/format@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies [ed0f315]
- Updated dependencies [e25fc69]
  - @segnavia/format@0.48.0

## 0.47.0

### Minor Changes

- 6ef773e: Keep small printed structures together by default and allow content CSS to control fragmentation explicitly.
- 1b85f5e: Mark each composed page as recto or verso for direction-independent side-aware styling.

### Patch Changes

- b9754e3: Keep a line break or block boundary inside a book heading as a space in its outline and contents text.
- Updated dependencies [6ef773e]
  - @segnavia/format@0.47.0

## 0.46.0

### Patch Changes

- @segnavia/format@0.46.0

## 0.45.0

### Patch Changes

- @segnavia/format@0.45.0

## 0.44.0

### Minor Changes

- 5a64fcc: Add `--segnavia-keep-with: next | previous` for keeping inline elements with an adjacent word and block elements with an adjacent page or column block.

### Patch Changes

- 4111b91: A `links` policy now governs only link elements (`a` and `area`). An href on any other element, such as SVG `image`, `use` or `feImage`, is judged as a fetch: only a same-document fragment or a safe data image is kept, in `sanitize` and in `fill`. Every URL check, including `src`, `srcset` and `safeImageSource`, now reads a value the way the URL parser does, so a value carrying U+007F is no longer mistaken for a fragment or a data image.
- Updated dependencies [39b04fb]
- Updated dependencies [2bfaeb2]
- Updated dependencies [ab876ef]
- Updated dependencies [1e4aada]
- Updated dependencies [70ceccb]
  - @segnavia/format@0.44.0

## 0.43.0

### Minor Changes

- 817cfb2: Add a shared host link policy for authored and bound links in `sanitize` and `fill`.
  An authored link that the URL parser cannot parse, such as one with a space in its host, is now refused instead of being kept broken.

### Patch Changes

- 4f77670: Declare Bun 1.4.2 or later as a supported runtime.
- Updated dependencies [4f77670]
  - @segnavia/format@0.43.0

## 0.42.0

### Patch Changes

- @segnavia/format@0.42.0

## 0.41.0

### Patch Changes

- @segnavia/format@0.41.0

## 0.40.1

### Patch Changes

- Publish every package at one version. The 0.40.0 publish stopped partway: `@segnavia/render` and `@segnavia/capture` 0.40.0 were never published. 0.40.1 has the same code as 0.40.0. Use 0.40.1 in place of 0.40.0.
- Updated dependencies
  - @segnavia/format@0.40.1

## 0.40.0

### Minor Changes

- e008df9: Draw markdown Mermaid diagrams offline inside page frames before readiness and pagination, with per-diagram failure output and bidirectional labels.

  The diagrams entry exports the nonce-authorized drawing script. Server render inlines it and waits for the drawing before capture. Any page body carrying the `pre[data-segnavia-diagram="mermaid"]` placeholder is drawn, HTML included. Markdown outlines may now receive the markdown body object so HTML and outline conversion share one pass.

- 12c57ab: Add HTML or markdown page bodies, sanitized markdown conversion, outlines, and the reader geometry for wide markdown content.

  A page re-serialized by this version cannot be read by an older library because its content is stored under `body`. Cover digests change, so hosts should redraw kept cover images.

- 528b896: Add rich Markdown editing with byte-preserving locked blocks, sanitized schema input, commands, editor state and page-matched CSS and fonts.

  Markdown editor user changes now update only the live property; the `markdown` attribute remains the initial or latest host-declared value.

### Patch Changes

- Updated dependencies [636664c]
- Updated dependencies [12c57ab]
  - @segnavia/format@0.40.0

## 0.39.0

### Minor Changes

- f8ab208: Add page references to books. An empty `<a href="#id" data-ref="page"></a>` shows the folio of the page where its target lands, in that part's numbering, in a paginated book and in a continuous PDF. In a continuous book on screen it stays an empty link. A missing target, or a target id used in more than one section, is refused.

  Contents page numbers are now page references. The number is `a.segnavia-contents-page[data-ref="page"]`, replacing `span.segnavia-contents-page[data-target]`, and it no longer carries `data-target`. Host CSS or scripts that select the span or `data-target` need updating.

- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.
- 0979253: Resolve placed media in page and book HTML through one host seam: an `img` with `data-segnavia-media` is resolved through the `placements: { resolve, report? }` option on page, paper, document, book, thumbnail and board elements, browser `printPages` and the page and book render options. `@segnavia/format` exports `FLUID_WIDTH`, the viewport width of a fluid page.
- dd46281: Stack several page-placed note series at the foot of a paginated book page. Each used series forms a declaration-ordered group with its own measured top gap, numbering and marker, and continued notes remain in their series group on later pages.

### Patch Changes

- 2341d56: Read a named face from a TrueType or OpenType collection. Collection faces are selected by PostScript name and extracted to standalone font bytes before browser or PDF loading.
- Updated dependencies [d36e171]
- Updated dependencies [35024b0]
- Updated dependencies [9f1b83f]
- Updated dependencies [2341d56]
- Updated dependencies [0979253]
- Updated dependencies [dd46281]
  - @segnavia/format@0.39.0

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

- 3d703f5: Expand host motifs placed in book sections on screen and in book PDFs.
- 4824f85: Store artifact-style HTML unchanged as a scripted page. Hosts can set `dependencyOrigins` for scripts, styles and fonts and supply the render-time `dependencies` cache seam. Static markup and render requests to known package CDNs require exact versions; the viewer CSP is origin-granular, so runtime imports at an approved origin are not version-pinned. Scripted frames add `allow-forms` under `form-action 'none'` so submit handlers run without allowing a real submission, and never add `allow-same-origin`. Scripted viewers now refuse remote images and connections through a tighter CSP.

### Patch Changes

- c3c0505: Add book authors and subjects, and preserve PDF metadata and outline destinations across continuous and paginated book rendering.
- Updated dependencies [b8569dc]
- Updated dependencies [afb281b]
- Updated dependencies
- Updated dependencies [fdd794a]
- Updated dependencies [c3c0505]
- Updated dependencies [4824f85]
- Updated dependencies [e44df2c]
  - @segnavia/format@0.38.0

## 0.37.0

### Minor Changes

- b8c262d: `@segnavia/format` lets a paginated book view carry its continuous HTML build.
  `@segnavia/html` adds named print, galley and flow document builds with responsive columns, scaled held pages, continuous notes and shared position keys.

### Patch Changes

- bf40e80: A heading or keep-with-next block that ends its chapter now stays on the page it fits instead of moving to a page of its own.
- Updated dependencies [b8c262d]
  - @segnavia/format@0.37.0

## 0.36.0

### Patch Changes

- @segnavia/format@0.36.0

## 0.35.0

### Patch Changes

- @segnavia/format@0.35.0

## 0.34.0

### Patch Changes

- @segnavia/format@0.34.0

## 0.33.0

### Patch Changes

- @segnavia/format@0.33.0

## 0.32.0

### Patch Changes

- @segnavia/format@0.32.0

## 0.31.0

### Patch Changes

- @segnavia/format@0.31.0

## 0.30.0

### Patch Changes

- 0246112: Use a page's own language to choose motif versions when no language option is supplied. Export `documentLanguage`, which reads a document's own non-empty `<html lang>`.
- 677a43a: Accept a variable font's weight range on a host-supplied face. Refuse `bolder` and `lighter` as face weights.
- Updated dependencies [677a43a]
  - @segnavia/format@0.30.0

## 0.29.0

### Minor Changes

- 0e118dc: Export `BOOK_COLUMN_MIN` and `BOOK_COLUMN_MAX`, the bounds on a block's `data-columns` count, so importers can check a column count before writing it.

### Patch Changes

- @segnavia/format@0.29.0

## 0.28.0

### Minor Changes

- 48493cf: Carry a sanitized `Book.css` stylesheet after generated font CSS and before host render CSS in every book view and PDF.
- 7a398eb: Place chapter endnotes and split or refuse oversized blocks in a paginated book.
- 492e956: Place designed pages and per-section parent pages in a paginated book.
- e6ebbd7: The package now exports a pure page planner for paginated books.
- ab06b35: Print a paginated book from Chromium's line boxes, with footnotes, column runs, marks and running heads.
- 52ba024: Show paginated book views as scaled single pages or direction-aware two-page spreads in `<segnavia-book>`. `@segnavia/html` exports `bookViewFromHtml`, which builds a `BookView` from a book and its built HTML, and `embedFunction`, which embeds a function in a composer script under a name that survives minification.
- ca43ac9: Place any named page mark in a paginated book's parent-page head or foot with `data-motif="segnavia:mark"`, `data-motif-name` and optional `data-motif-which`.
- a9b9c57: Sanitize fetching CSS constructs at rule and declaration granularity. `SanitizeOptions.dataFonts`, also accepted by `fill` and motif expansion, keeps author-embedded data fonts when true and defaults to false.

  `findActiveContent` may now report `<style> @import`, `<style> url()`, `<style> image-set()`, or `<style> data font`, and the same strings with `tag[style]` in place of `<style>`, where `tag` is the element name. These replace the previous bare `<style>` and `tag[style]` reports.

- f491698: Fill templated pages, report overfull regions and apply host slot values in a paginated book.

### Patch Changes

- Updated dependencies [48493cf]
- Updated dependencies [492e956]
- Updated dependencies [ab06b35]
- Updated dependencies [ca43ac9]
- Updated dependencies [f491698]
  - @segnavia/format@0.28.0

## 0.27.0

### Minor Changes

- be667fe: Add motif definitions, version selection, host source types, expansion, save-time placement refusals, and consistent page viewing, image and PDF wiring.
- eadae7c: Move book folios and running heads onto default parent pages backed by reserved library motifs.
- f98d1bd: Package a page's named local font faces as JSON-safe transport and accept them for one server render alongside the FontSource that establishes each local reference's app-font fallback. Validate signatures and host-set limits, embed only requested families, report missing local faces, and retain no decoded face after the call.
- efb84cb: Let a page and a motif name app and local fonts. The host supplies app faces through FontSource; a browser helper reads local fonts. Preview, print and server PDF embed the same data: faces for app fonts. A server PDF shows the declared fallback for a local font until server local fonts exist.
- bc3b86c: Add inherited parent pages, printed-page roles and numbered head and foot motifs to server-rendered flowing pages.

### Patch Changes

- Updated dependencies [add7c29]
- Updated dependencies [be667fe]
- Updated dependencies [eadae7c]
- Updated dependencies [f98d1bd]
- Updated dependencies [efb84cb]
- Updated dependencies [bc3b86c]
  - @segnavia/format@0.27.0

## 0.26.0

### Patch Changes

- Updated dependencies [31831c0]
- Updated dependencies [84522f0]
  - @segnavia/format@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [8aa5beb]
  - @segnavia/format@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [7ae70b2]
- Updated dependencies [7f23541]
  - @segnavia/format@0.24.0

## 0.23.0

### Minor Changes

- b8d700b: Add measured per-slot overflow policies and refuse printing when configured text does not fit.
- 2826705: Add host data sources as a second slot fill layer with per-value hand overrides.
- 8a6826c: Print every slot fill in one PDF, skipping refused copies only when asked.
- 20456e8: Add QR slots, refuse print and server output with unfilled required slots, and collapse unfilled optional slot elements.

### Patch Changes

- Updated dependencies [b8d700b]
- Updated dependencies [2826705]
- Updated dependencies [20456e8]
  - @segnavia/format@0.23.0

## 0.22.0

### Minor Changes

- 20cdad3: Declare reusable item slots and fill them consistently in viewers, thumbnails, browser print, and server renders.

### Patch Changes

- Updated dependencies [20cdad3]
  - @segnavia/format@0.22.0

## 0.21.0

### Patch Changes

- Updated dependencies [2c84e8c]
- Updated dependencies [77ae491]
  - @segnavia/format@0.21.0

## 0.20.0

### Patch Changes

- @segnavia/format@0.20.0

## 0.19.0

### Patch Changes

- @segnavia/format@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [3dfbd5a]
- Updated dependencies [02c3457]
  - @segnavia/format@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [ed1d7f1]
  - @segnavia/format@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [3c52b32]
  - @segnavia/format@0.16.0

## 0.15.0

### Patch Changes

- @segnavia/format@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [aea4e97]
  - @segnavia/format@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [c70aceb]
  - @segnavia/format@0.13.0

## 0.12.0

### Patch Changes

- @segnavia/format@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [88a3de9]
  - @segnavia/format@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [ca26399]
  - @segnavia/format@0.10.0

## 0.9.1

### Patch Changes

- @segnavia/format@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [82b0071]
  - @segnavia/format@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [20bd5e6]
- Updated dependencies [591c819]
  - @segnavia/format@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.7.0

## 0.6.0

### Patch Changes

- @segnavia/format@0.6.0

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
