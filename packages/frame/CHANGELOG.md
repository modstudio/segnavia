# @segnavia/frame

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

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/format@0.81.0
  - @segnavia/html@0.81.0
  - @segnavia/layout@0.81.0

## 0.80.1

### Patch Changes

- 8c7df85: A page, paper or book no longer reports an error for a frame it has already
  replaced or removed. When `serveFrame` was still pending as the element redrew
  or was cleared, its late refusal was raised as if it belonged to what the
  element now shows.
- Updated dependencies [93000a7]
  - @segnavia/format@0.80.1
  - @segnavia/html@0.80.1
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
  - @segnavia/html@0.80.0
  - @segnavia/layout@0.80.0

## 0.79.0

### Minor Changes

- 567bcf2: Align pieces across flowing lines in books and printed documents with `data-align`, `data-line`, and `data-piece`. Set the gap with the paragraph style's `pieceGap`. Wrapped rows stay together across page breaks.

### Patch Changes

- Updated dependencies [567bcf2]
- Updated dependencies [44b8fb4]
  - @segnavia/format@0.79.0
  - @segnavia/html@0.79.0
  - @segnavia/layout@0.79.0

## 0.78.0

### Patch Changes

- Updated dependencies [8f01114]
  - @segnavia/format@0.78.0
  - @segnavia/html@0.78.0
  - @segnavia/layout@0.78.0

## 0.77.0

### Minor Changes

- a8ae4e5: `webPageDocument`, from the new server-safe entry `@segnavia/frame/web-page`,
  builds a prepared page as a complete web page a host serves at its own public
  address, with a head for browsers and link previews, no frame and no scripts.
  The host sends the returned `policy` as the Content-Security-Policy header.

### Patch Changes

- Updated dependencies [1354785]
  - @segnavia/format@0.77.0
  - @segnavia/html@0.77.0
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
  - @segnavia/layout@0.76.0

## 0.75.0

### Minor Changes

- 6bbd2f7: Paragraph styles can set `keepLastWords` from 2 to 5 to keep the final words together in views and print.

### Patch Changes

- Updated dependencies [3b1953e]
- Updated dependencies [72f17b5]
- Updated dependencies [6bbd2f7]
- Updated dependencies [1641ec4]
- Updated dependencies [a9ec19e]
- Updated dependencies [b3f19bd]
  - @segnavia/format@0.75.0
  - @segnavia/html@0.75.0
  - @segnavia/layout@0.75.0

## 0.74.0

### Patch Changes

- Updated dependencies [4834d61]
  - @segnavia/format@0.74.0
  - @segnavia/html@0.74.0
  - @segnavia/layout@0.74.0

## 0.73.0

### Patch Changes

- Updated dependencies [0eec448]
  - @segnavia/format@0.73.0
  - @segnavia/html@0.73.0
  - @segnavia/layout@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [3e3e845]
- Updated dependencies [741046b]
  - @segnavia/html@0.72.0
  - @segnavia/format@0.72.0
  - @segnavia/layout@0.72.0

## 0.71.0

### Minor Changes

- 563bfde: Direction types now accept picture markers with alternative text and an optional height. Set `ruleAbove` and `ruleBelow` in `directionLayout` to draw rules across side-by-side directions, including sets that continue across pages.

### Patch Changes

- Updated dependencies [563bfde]
- Updated dependencies [065431e]
- Updated dependencies [e63cdc9]
- Updated dependencies [d9e6966]
- Updated dependencies [e0a45c4]
  - @segnavia/format@0.71.0
  - @segnavia/html@0.71.0
  - @segnavia/layout@0.71.0

## 0.70.0

### Patch Changes

- e4e7a1c: A marked edition now keeps passages excluded by a marked condition and
  exposes their names in `data-segnavia-marked-except`. Hosts can print the
  condition's optional `exceptLabel` using `data-segnavia-label-except`.
- 45d544b: The printed-pages viewer no longer scrolls sideways onto a blank paper when
  pages are shown one at a time.
- Updated dependencies [e953746]
- Updated dependencies [e953746]
- Updated dependencies [5d60d75]
- Updated dependencies [5d60d75]
- Updated dependencies [206a5b7]
- Updated dependencies [e4e7a1c]
  - @segnavia/format@0.70.0
  - @segnavia/html@0.70.0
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
  - @segnavia/html@0.69.12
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
  - @segnavia/layout@0.69.10

## 0.69.9

### Patch Changes

- d79e477: Keep trimmed print lines aligned with the full page and avoid duplicate space beside hidden heading labels. Advance the cover and image drawing versions to 79.
- Updated dependencies [d79e477]
  - @segnavia/format@0.69.9
  - @segnavia/html@0.69.9
  - @segnavia/layout@0.69.9

## 0.69.8

### Patch Changes

- 6d1ad55: A slot set on an SVG text path now fits against the length of its path: it
  shrinks to fit, reports overflow, and a line that is still too long is drawn
  whole along a continued copy of the path instead of losing letters. An `svg` block is now measured as one
  box in composed books, preflight and layout providers, so text set inside a
  drawing no longer splits it into lines.
- Updated dependencies [6d1ad55]
  - @segnavia/format@0.69.8
  - @segnavia/html@0.69.8
  - @segnavia/layout@0.69.8

## 0.69.7

### Patch Changes

- 61ea8d3: Size page-window trim spacers from the margins retained by the clone so nested blocks keep their galley positions.
- Updated dependencies [61ea8d3]
  - @segnavia/format@0.69.7
  - @segnavia/html@0.69.7
  - @segnavia/layout@0.69.7

## 0.69.6

### Patch Changes

- 8365b4c: Preserve window destinations when a trimmed page falls back to a full copy, including recomposition after note settlement.
- Updated dependencies [8365b4c]
  - @segnavia/format@0.69.6
  - @segnavia/html@0.69.6
  - @segnavia/layout@0.69.6

## 0.69.5

### Patch Changes

- d4f3a39: Composing a book whose chapters are wrapped in containers no longer copies the whole chapter onto every page: each page holds only what it shows. Boxes outside the page remain as empty placeholders, so read an element's content from the page that shows it. Tables, flex, grid and column layouts, composed paragraphs and chapters that use counters stay whole. A box that is not drawn is no longer measured for overflow.
- Updated dependencies [d4f3a39]
  - @segnavia/format@0.69.5
  - @segnavia/html@0.69.5
  - @segnavia/layout@0.69.5

## 0.69.4

### Patch Changes

- Updated dependencies [cbb9ea6]
  - @segnavia/html@0.69.4
  - @segnavia/format@0.69.4
  - @segnavia/layout@0.69.4

## 0.69.3

### Patch Changes

- bcc2fc2: Count mixed-size inline boxes as one visual line and carry chains of fitting keeps across page boundaries. Page breaks can change; a saved plan keeps its old breaks, so compute a new plan to get these.
- Updated dependencies [bcc2fc2]
  - @segnavia/format@0.69.3
  - @segnavia/layout@0.69.3
  - @segnavia/html@0.69.3

## 0.69.2

### Patch Changes

- a995765: Honor computed orphan and widow constraints on paragraphs nested inside block wrappers when paginating books and printed pages. Page breaks can change, so a saved plan for a wrapped document must be computed again.
- Updated dependencies [a995765]
  - @segnavia/format@0.69.2
  - @segnavia/layout@0.69.2
  - @segnavia/html@0.69.2

## 0.69.1

### Patch Changes

- c36b9bf: Measure justified paragraphs without native line breaks or justification. Image and cover drawing versions rise because affected paragraphs draw differently.
  Collapsed spaces no longer make justified lines overflow.
- c36b9bf: Keep justification and hyphenation violation reports working in published composer builds.
- Updated dependencies [c36b9bf]
  - @segnavia/format@0.69.1
  - @segnavia/html@0.69.1
  - @segnavia/layout@0.69.1

## 0.69.0

### Minor Changes

- 161aa44: Draw an author CSS column container's column rule between adjacent non-empty columns on every composed page, using its computed width, style and color.

### Patch Changes

- d16b615: Keep a repeated table header's measured column widths and resolved descendant styles when it is placed outside the table's authored ancestors. Image and cover drawing versions rise, to 60 in this release, because affected repeated headers and column rules draw differently.
- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/format@0.69.0
  - @segnavia/html@0.69.0
  - @segnavia/layout@0.69.0

## 0.68.1

### Patch Changes

- f47e7e6: A paginated flow honors a forced page break on any in-flow block-level element nested inside a flow child, not only on the flow child itself. For example, `.report-page + .report-page { break-before: page }` now starts each report section on a new page when the sections share one wrapper. Inline elements, side notes and absolutely or fixed positioned boxes never break the flow.

  Pages can paginate differently, so `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise to 57. A saved book plan whose page-list start falls on its block's first line now records that start as the block's own break, so replaying such a plan refuses with "the plan's inputs changed" until a new plan is computed.

- Updated dependencies [f47e7e6]
- Updated dependencies [0e93ad6]
  - @segnavia/format@0.68.1
  - @segnavia/layout@0.68.1
  - @segnavia/html@0.68.1

## 0.68.0

### Minor Changes

- b476cba: Paginate author CSS column containers in reading order. A flow child or any element inside it with a computed `column-count` above one now breaks across pages column by column, with `column-span: all` children spanning the full width, instead of being balanced by the browser over the whole flow. Column structures that cannot be placed exactly in page windows refuse, naming the element and property and what clears it: nested containers (including CSS columns inside a `data-columns` block), containers whose block extents overlap, `column-fill: auto` with a definite block size, spanners that are not direct children, non-uniform ancestor transforms, column rules, inline borders, painted backgrounds and counts above 12.

### Patch Changes

- Updated dependencies [b476cba]
- Updated dependencies [e72e60e]
  - @segnavia/format@0.68.0
  - @segnavia/layout@0.68.0
  - @segnavia/html@0.68.0

## 0.67.4

### Patch Changes

- 513cb3d: Composed page windows, repeated table headers and page notes are now size-contained, so printing never splits them again at a sheet edge. Content whose box lays out taller than it paints, such as a scaled wrapper, no longer drops entries from the bottom of a printed page. Other printed pages can shift by under a pixel where printing used to split a view. Format raises the image and cover drawing versions because composed views changed, so stored cover digests change and kept page and cover pictures are redrawn once.
- Updated dependencies [513cb3d]
  - @segnavia/format@0.67.4
  - @segnavia/html@0.67.4
  - @segnavia/layout@0.67.4

## 0.67.3

### Patch Changes

- edcebbf: Compose Books and printed pages with one measuring Range per measuring pass instead of one per measured element, table cell and text node, so long documents compose faster with identical output.

  Format raises the image and cover drawing versions because composer drawing inputs changed, with no visual change.

- Updated dependencies [edcebbf]
  - @segnavia/format@0.67.3
  - @segnavia/html@0.67.3
  - @segnavia/layout@0.67.3

## 0.67.2

### Patch Changes

- 24e5fec: Keep author fragmentation rules from emptying clipped composed page views during print, and refuse FontSource fonts or faces that omit required fields.

  Format raises the image and cover drawing versions because composed page print CSS drawing inputs changed, with no visual change.

- Updated dependencies [24e5fec]
  - @segnavia/format@0.67.2
  - @segnavia/html@0.67.2
  - @segnavia/layout@0.67.2

## 0.67.1

### Patch Changes

- e53ae78: Composing a Book no longer leaves a live measuring Range behind for each character, line and table cell. Those Ranges made long Books compose and print much more slowly: a 164-page Book now renders in about half the time. Format raises the image and cover drawing versions because the composer's drawing inputs changed, with no visual change.
- Updated dependencies [e53ae78]
- Updated dependencies [21a2093]
  - @segnavia/format@0.67.1
  - @segnavia/html@0.67.1
  - @segnavia/layout@0.67.1

## 0.67.0

### Patch Changes

- Updated dependencies [13091cb]
  - @segnavia/format@0.67.0
  - @segnavia/layout@0.67.0
  - @segnavia/html@0.67.0

## 0.66.10

### Patch Changes

- 5e05523: A paginated Book whose continuing sections start between pages prints again, single or with `bookPdf(book, { chunks: 'parts' })`, instead of refusing with "has no printed destination". Each section's link destination and outline entry land on the page where its content begins, and every id in the printed book stays unique.
- Updated dependencies [5e05523]
  - @segnavia/format@0.66.10
  - @segnavia/html@0.66.10
  - @segnavia/layout@0.66.10

## 0.66.9

### Patch Changes

- 054a30d: `bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about 20% below a single render on macOS and 7 to 16% below on a Linux CI runner.
- Updated dependencies [054a30d]
  - @segnavia/layout@0.66.9
  - @segnavia/html@0.66.9
  - @segnavia/format@0.66.9

## 0.66.8

### Patch Changes

- da7ba7d: Printed Pages and its React wrapper can now follow a saved PageList through the `pageList` property. A list that cannot be applied reports the composer's refusal through the viewer's error event.
- 0ca01da: A Printed Pages viewer that grows to its content now navigates and fits by its visible band, as windowing already did. Setting `page`, `goToRecord` and keyboard navigation scroll the nearest scrolling ancestor, or the window, to put the paper at the top of the band. `fit: 'page'` fits one paper into the band's height, capped by the viewer's max block size. A self-scrolling viewer is unchanged.
  - @segnavia/format@0.66.8
  - @segnavia/html@0.66.8
  - @segnavia/layout@0.66.8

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
- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/format@0.66.7
  - @segnavia/layout@0.66.7
  - @segnavia/html@0.66.7

## 0.66.6

### Patch Changes

- `<segnavia-printed-pages>` now windows against the part of the viewer that is visible. A viewer that grows to its content and scrolls with the page (no block size) uses the visible box of its nearest scrolling ancestor or the window, instead of composing every paper. Visible papers compose first, one per task, so the page stays responsive while the rest fill in. A discarded load cancels its queued composition.
- Updated dependencies
  - @segnavia/format@0.66.6
  - @segnavia/html@0.66.6
  - @segnavia/layout@0.66.6

## 0.66.5

### Patch Changes

- Updated dependencies [7d3c2e7]
  - @segnavia/format@0.66.5
  - @segnavia/html@0.66.5
  - @segnavia/layout@0.66.5

## 0.66.4

### Patch Changes

- Updated dependencies [b905809]
- Updated dependencies [5c4c66e]
- Updated dependencies [6d23b7c]
  - @segnavia/format@0.66.4
  - @segnavia/html@0.66.4
  - @segnavia/layout@0.66.4

## 0.66.3

### Patch Changes

- Updated dependencies [98f17d6]
  - @segnavia/format@0.66.3
  - @segnavia/html@0.66.3
  - @segnavia/layout@0.66.3

## 0.66.2

### Patch Changes

- Updated dependencies [b4ae229]
- Updated dependencies [721b5b2]
  - @segnavia/format@0.66.2
  - @segnavia/html@0.66.2
  - @segnavia/layout@0.66.2

## 0.66.1

### Patch Changes

- 1538e86: Published type declarations now compile under exactOptionalPropertyTypes, for consumers that check library declarations.
- Updated dependencies [1538e86]
  - @segnavia/format@0.66.1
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
  - @segnavia/format@0.66.0
  - @segnavia/html@0.66.0
  - @segnavia/layout@0.66.0

## 0.65.0

### Minor Changes

- 8fdb207: Give each overlay caption line a dark, host-settable `--segnavia-caption-background` box and show its current word as a solid accent chip. Deck videos re-render with the new caption treatment.

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/format@0.65.0
  - @segnavia/html@0.65.0
  - @segnavia/layout@0.65.0

## 0.64.0

### Patch Changes

- 678a1f7: Keep the overlay caption's spoken and current words legible on its scrim in a light color scheme.
  Change a deck video's basis because its captions now render differently.
- Updated dependencies [678a1f7]
- Updated dependencies [040b063]
  - @segnavia/format@0.64.0
  - @segnavia/html@0.64.0
  - @segnavia/layout@0.64.0

## 0.63.0

### Patch Changes

- 50abc2a: At compact widths, the player's device switch sits on its own row below the transport, so it no longer covers Previous and Play. Wider layouts are unchanged.
- d69f1c9: A printed document whose flow has a heading no longer gains an empty extra paper from the hidden heading-destination links. The links now sit outside the composed flow as in books, so a one-page printed document fits its pages limit again while PDF named destinations and the outline are unchanged.

  Breaking: `printedSectionFlows` and `printedSectionOutlineHtml` now return `{ html, destinations }` and no longer embed the targets block. Place the destinations outside the measured flow with the newly exported `targetLinksForIdsHtml` builder.

  `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise from 6 to 7, so hosts redraw kept page and cover pictures once.

- Updated dependencies [d69f1c9]
  - @segnavia/html@0.63.0
  - @segnavia/format@0.63.0
  - @segnavia/layout@0.63.0

## 0.62.0

### Minor Changes

- 30046ed: Apply CSS, fonts, as-of values, placements, and slot fills to deck videos,
  refuse options that have no video meaning, and include every resolved picture
  input in a stable video basis. `assetBudget` is refused, because the video sets its own asset budget, and `fontLoad.report` now receives font failures from the
  video. Image slides and URL slides without the bridge no longer hang while
  waiting for an authoring frame that never reports ready.

### Patch Changes

- Updated dependencies [346ffe1]
- Updated dependencies [30046ed]
  - @segnavia/format@0.62.0
  - @segnavia/html@0.62.0
  - @segnavia/layout@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [7b6b2d8]
- Updated dependencies [14a5a68]
  - @segnavia/format@0.61.0
  - @segnavia/html@0.61.0
  - @segnavia/layout@0.61.0

## 0.60.3

### Patch Changes

- 91840d7: Reassigning an equal value to a stage or element property no longer rebuilds or repaints frames.
  - @segnavia/format@0.60.3
  - @segnavia/html@0.60.3
  - @segnavia/layout@0.60.3

## 0.60.2

### Patch Changes

- 85617c5: A stage keeps an unchanged slide's frame when its controller loads a deck with equal fonts again.
  - @segnavia/format@0.60.2
  - @segnavia/html@0.60.2
  - @segnavia/layout@0.60.2

## 0.60.1

### Patch Changes

- Updated dependencies [6469c74]
  - @segnavia/format@0.60.1
  - @segnavia/html@0.60.1
  - @segnavia/layout@0.60.1

## 0.60.0

### Minor Changes

- Show a deck at a device. The stage and controller take a `device`, size the stage for it, and show the device's shot, falling back to the desktop shot when a slide has none.
- Let the viewer choose a device in the player. The player's `devices` attribute offers Desktop, Tablet and Phone through the `SegnaviaDevice` toggle; `device` selects one, the initial device follows the viewport width, and a `devicechange` event reports each change.
- 9caf89a: Add `printDeckValue` for printing an already-lowered deck, including an author's unsaved notes and print moments.

### Patch Changes

- The player mints stable block ids when it loads a deck that carries a root id, so a host that supplies one no longer needs to add block ids before playing.
- Updated dependencies
- Updated dependencies
- Updated dependencies [c0b2a1f]
  - @segnavia/format@0.60.0
  - @segnavia/html@0.60.0
  - @segnavia/layout@0.60.0

## 0.59.0

### Patch Changes

- 2df9821: Add the profile-bound HTML editor element with merge-field atoms, normalize editor list markup and merge-field tokens in `cleanHtml`, export the merge-field token grammar, and expose the shared style installer through a browser entry point.
- Updated dependencies [9072044]
- Updated dependencies [df08514]
- Updated dependencies [2df9821]
- Updated dependencies [4551106]
  - @segnavia/html@0.59.0
  - @segnavia/format@0.59.0
  - @segnavia/layout@0.59.0

## 0.58.0

### Minor Changes

- 5dae2d6: Let a style sheet carry a primary logo and host-named versions, draw it in pages, slides and parent furniture with `segnavia:logo`, and exchange it through the Segnavia design-token extension.
- 2f388da: Expose the segmented slide track as one slider instead of buttons in a list, with direction-aware keyboard navigation and the current slide title in its announced value.
- 10cdfd4: Draw imposition crop and fold marks in `segnavia-paper`, using the pieces' shared press so bleed and cell placement match PDF output. Report omitted marks with a `marksomitted` event, exposed to Vue and as React `onMarksomitted`. Export the shared mark thickness from format and keep render output on that value.
- 53efe2d: Give slides optional titles that label their rail and segmented-track controls for assistive technology.
- a67bb3b: Let hosts set `forms: 'refuse'` on frame surfaces, controllers and print options to omit `allow-forms` from sandboxed author frames.
- 1fb1cbd: Let hosts opt into serving library-built page, book, slide, printed-page and bridged-thumbnail documents from single-use HTTP(S) URLs so their bridges work under a strict parent Content Security Policy.
- 19bac8e: Let font sources return approved URL faces, route them through offline render assets, and let stages, players, controllers and slide thumbnails resolve a deck's fonts without copying URL-backed font bytes into every frame.
- 58aa2a5: Allow a host-served URL slide to declare an annotation count and receive its shown cue indexes through the host bridge.
- 6e0d9ff: Let `--segnavia-radius` scale every styled control corner, including track segments, fills, and lines. Rail and document-rail thumbnails now use five sixths of the host value; their unset default remains 10px.
- cff264d: Seed a deck load from saved per-slide watched facts and pass a one-shot seed through the player.

### Patch Changes

- 6987b12: Break tall paginated flows through nested block wrappers at any depth.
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
  - @segnavia/html@0.58.0
  - @segnavia/layout@0.58.0

## 0.57.0

### Minor Changes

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

- b802e31: A server-safe `@segnavia/frame/deck-model` entry exposes the deck's types and pure helpers without registering elements.
- 76957b8: Let `pageImage` select one page from a composed printed-page run, and let page, slide, and cover image renders preserve a transparent background in PNG and WebP output.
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
- d235969: Key note series to numbered text lines, with measured lemma anchors and converged line labels in paginated books.
- 54d8848: Add a slim page-only browser entry point.
  Allow page elements to use a host-supplied ID mint when parsing documents, and accept it as the React page's `newId` prop.
- a783a10: Add the headless `<segnavia-printed-pages>` windowed viewer with single and facing layouts, fitting, navigation, record mapping, reload preservation, failure reporting, and a React wrapper.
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

- 1018e31: Add repeat fill and per-region grow, truncate and refuse overflow policies,
  with bounded fill and truncation facts in preflight reports.
- 34abdf5: Choose a document edition in browser players, frames, thumbnails, and print options.
- df2f2cd: Number book parts and chapters in contents, outlines and running heads; give parts contents labels; and allow a part to continue on the current page with a generated heading.
- 74a8045: Printed documents hold designed pages, flowing sections and records in any order, and a section can name its own paper with `pageGeometry`.
- 993ff17: Draw withheld or gone board items without exposing their names, and let hosts invalidate cached item resolutions.
- 6d22914: Count book division folios without printing them. Contents entries keep an empty number for unprinted pages, authored page references refuse those targets, and pages-total continues to report the counted total.

  Saved plans from earlier plan versions must be recomputed. `pageReferenceFolio` now takes folio print status, division, and reference role in a named options object.

- b64e791: Resolve placed sounds as bounded library buttons, relay their handles from page
  and slide frames, and let the player or a host play them through
  `<segnavia-sound>`. Boards now resolve and show sound items in both tiers.
  `soundFace` in `@segnavia/format` returns the sound face that `soundCover` and
  the placed-sound button share.
- fc68ebf: Accept text-only narration paced by a deck reading speed, with actionable narration-kind refusals. Shared pacing now gives pointed and unpointed Hebrew the same duration by excluding combining marks, and paced voice provider IDs name this timing-rule version so cached timings are not reused.

  Breaking: `slideDurationMs`, `phaseBounds`, `slideStateAt`, `momentAt`, `timedClock`, `speechClock` and the controller `clock` option now take the deck's pacing input (`NarrationPacing`, the deck's `readingSpeed`) as a required argument, so every host times text narration at the deck's reading speed. Pass the deck where you call them.

- 943d69d: Add print-safe checkbox, answer-line, and answer-box fields to authored content. Markdown task lists now emit checkbox field spans instead of native disabled inputs, and converter policies no longer exempt inert controls from sanitizing.
- 8b08d16: Change the controller `error` event to an `ErrorEvent` carrying a `DeckRefusedError` or `SlideRefusedError`, replacing the custom-event detail `{ index, message }`; a slide refusal's index is now `event.error.index`. `SlideFrameError` is now a `Refusal` with code `slide-frame`, a message that wraps its cause, and constructor `(slideId, index, cause)`. Add the required `refused` field to `PlayerLabels`. Add the stage's headless `data-refused`, `refusal`, and `refusalchange` state, including frame failures retained by pooled slide frames, and show that refusal in the styled player.
- 5274414: Give sounds a directional cover, add natural and square thumbnail fits, and provide headless image and sound viewers that share the player controls. Shared controls expose their controller as either deck or playback controller, matching what the property accepts. `@segnavia/format` exports `formatDuration`, the clock text that frame's `formatTime` now uses, and `@segnavia/frame` exports `THUMBNAIL_RATIOS`, the table of thumbnail ratios.
- 0919a03: Carry a book's canonical outline into its composed view and make PDF heading tags match the outline's structural depths, including title-only parts and right-to-left books.
- 6058a2b: Measure source block size, fitted line count or child max-content inline width
  into an authored CSS custom property before pagination. Include the values in
  composition measurements and in the optional `describeDocument` measured
  section.
- a04d05b: Add the shared refusal base and document identity refusals to `@segnavia/format`.
  Expose machine-readable refusal details from `@segnavia/html`.
  Expose machine-readable refusal details from `@segnavia/frame`.
  Expose machine-readable refusal details from `@segnavia/voice`.
  Expose structured render and asset refusal details from `@segnavia/render`.
- ae7134d: Allow hosts to cap how far board reveals zoom in with `revealMaxZoom` or a per-call `reveal(id, { maxZoom })` override.
- a1419bb: Add configurable line numbers to paginated books and printed documents, including Hebrew numbering, section restarts, margin placement, and preflight collision reports.

### Patch Changes

- df8cb9f: Size template fit and fill staging clones from the holder's resolved parent rules.
- d0cd093: Break nested tables between their own rows and repeat every crossed table header.
- dcb677e: A table header now repeats when the table sits inside any chain of single-content wrappers.
- d7d637c: Keep every block after a wrapper element in a paginated book flow. A window that holds a wrapper whose first child has a block-start margin, such as `<div><p>…</p></div>`, now places its content at the galley offset, so later blocks are no longer clipped out of the printed book.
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
- Updated dependencies [689c6aa]
- Updated dependencies [4417f9e]
- Updated dependencies [dac1f50]
- Updated dependencies [1018e31]
- Updated dependencies [8012f7a]
- Updated dependencies [df2f2cd]
- Updated dependencies [74a8045]
- Updated dependencies [6d22914]
- Updated dependencies [3ace440]
- Updated dependencies [b64e791]
- Updated dependencies [fc68ebf]
- Updated dependencies [51666c8]
- Updated dependencies [943d69d]
- Updated dependencies [5274414]
- Updated dependencies [55d6829]
- Updated dependencies [260c232]
- Updated dependencies [d0cd093]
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
- Updated dependencies [a1419bb]
- Updated dependencies [31c2def]
- Updated dependencies [6d3ecf6]
  - @segnavia/format@0.57.0
  - @segnavia/html@0.57.0
  - @segnavia/layout@0.57.0

## 0.56.0

### Minor Changes

- 2deede2: Allow an origin approval to carry a whole-segment path prefix. Frame CSP sources and reuse decisions now preserve approved paths, while sanitizing and offline rendering refuse requests outside them.
- 48d62f3: Carry a book's as-of policy into its view, resolve and fill book and paper days in browser frames, and forward as-of inputs through live board items.

  React Book and Paper bindings expose their `asof` events and React now includes the Board element binding.

- 6c88cd3: Let hosts learn when a page document is drawn, and when a printed page is fully composed, through the page's `ready` event.
- ded2142: Let stages, players, thumbnails and browser deck printing take as-of inputs, bind the resolved deck or page day and report it.
- 979581b: Resolve a deck's or book's as-of day in server PDF and image renders, fill its reserved as-of bindings, and date deterministic output from that day.

  `@segnavia/html` exports `fillDeckAsOfBindings`, `fillBookAsOfBindings`, `mapBookHtml` and `bindBookRecordValues` for the shared deck and book binding walks.

  `expandFrameBookValue` from `@segnavia/frame/motifs` takes the as-of `day` before `profile`, as `expandFramePage` does. A caller that passes `profile` positionally moves it one place later. `resolveDeckMedia` and `resolveMediaContent` from `@segnavia/frame/print-document` take an optional trailing `day`.

- a4cf3d5: Select, focus, remove and reveal board labels and sections alongside items, and expose the shared `boardFocusOrder` policy.

  Breaking for hosts: `segnavia-board-selection` now reports tagged `entries` and `entry` instead of `nodes` and `node`. Read `entry.kind`, then `entry.item`, `entry.label` or `entry.section`; the kind-specific item and label fields remain and section fields are added. The `items` and `labels` arrays, and their `item` and `label` singletons, now follow selection order instead of board order.

- 343ce7b: Let boards approve asset origins for every frame they draw, and apply thumbnail origins to deck slide frames.
- 458732b: Let hosts set a preflight profile on `segnavia-document` and `segnavia-stage`, then receive coverage-aware reports as pages and slides are measured. A plain, non-printed `segnavia-page` now also emits `preflight` with its slot-overset and font-missing checks.
- 3b4872d: Carry a host-supplied as-of moment through resolved days and expose it to page furniture as zoned ISO 8601 text, omitting the value when the host supplies no moment.
- 2a61d34: Let a `segnavia-page` showing composed papers grow to the shown column's height. Hosts that relied on its previous inner scrolling should add `bounded`.
- 0181bb3: Edit board label text and section titles in place, open a label editor through `editLabel`, independently switch label text, label resize and section title editors off, localize title editors with `labels.sectionTitleEdit`, and limit label editor text by Unicode code points.
- 02fd3bd: Declare every event dispatched by the page, paper, document, book, and stage elements, including paper `change` and the document slots, page, and change events, with typed Vue listeners. Breaking: a book `error` is now an `ErrorEvent`; read `event.message` or `event.error` instead of `event.detail.message`. Every element `error` now carries an `Error` in `event.error`.

  Add typed React props for report events. The five elements' `onError` callbacks now receive the native `ErrorEvent` rather than React's synthetic error event.

- 401ef7c: Run board command batches against the canvas's measured shapes with `BoardEditing.command`, and expose those shapes through `BoardEditing.shapes`. Breaking for hosts: `SegnaviaBoard.measuredLabelSizes()` is removed; read measured shapes from `BoardEditing.shapes()`.
- 592bda3: Declare font faces over inclusive weight ranges and let a font source identify faces already present in the document.
- 0aff593: Resolve a deck's declared fonts for host-served URL slides through the server-safe bridge entry.

### Patch Changes

- fc051c9: Keep painted block decoration inside flowing page windows.
- 7f39300: Mint UUIDs on plain-HTTP pages and give cover digest failures a secure-context remedy.
- d449b60: A wrapped table or a table with a top margin now splits by rows and repeats its header.
- Updated dependencies [fc051c9]
- Updated dependencies [2deede2]
- Updated dependencies [48d62f3]
- Updated dependencies [ded2142]
- Updated dependencies [f30c51f]
- Updated dependencies [979581b]
- Updated dependencies [a4cf3d5]
- Updated dependencies [7f39300]
- Updated dependencies [3b4872d]
- Updated dependencies [7f1bd6f]
- Updated dependencies [5cb5000]
- Updated dependencies [592bda3]
- Updated dependencies [4214953]
  - @segnavia/format@0.56.0
  - @segnavia/layout@0.56.0
  - @segnavia/html@0.56.0

## 0.55.0

### Minor Changes

- 49a3ef0: Place parent-page regions on any edge of the page. A parent page declares `regions: { [name]: { edge, html } }`, with `edge` one of `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`. A region fills the margin band on its edge: block-edge regions are as wide as the text area, and inline-edge regions are as tall as it. The binding and outer edges mirror between recto and verso, and they flip in a right-to-left book. `basedOn` merges regions by name. Layout exports the pure `regionBox`, which the composer and the PDF margin layer both use.

  A book's own parent pages now reach the PDF margin layer, and a continuous book's margin layer follows section and book `parentRules`. Region HTML can be edited through document commands: `setContent` on a parent page's `regions` takes the region name as its key and keeps the region's edge.

  Breaking for hosts:

  - `head` and `foot` are removed from parent pages and are refused with a remedy. Declare `regions: { head: { edge: 'blockStart', html } }` or `regions: { foot: { edge: 'blockEnd', html } }`. The built-in parents declare these two regions.
  - `regions` takes `{ edge, html }` values instead of HTML strings.
  - Composed pages mark each region with `data-segnavia-region` and `data-segnavia-edge`, replacing `data-segnavia-head` and `data-segnavia-foot`.
  - A `setContent` on parent-page `regions` without a key, or with a region name the parent does not declare, is refused.

- ade7a55: Report bounded, monotonic progress while paginated books and printed pages compose, including optional server-render callbacks.

### Patch Changes

- 73acc54: Measure unwrapped board labels at their natural inline size.
- Updated dependencies [9d871c5]
- Updated dependencies [4467aa3]
- Updated dependencies [49a3ef0]
- Updated dependencies [ade7a55]
  - @segnavia/format@0.55.0
  - @segnavia/layout@0.55.0
  - @segnavia/html@0.55.0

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

- dd8cf59: Add server preflight reports to composed book, printed-page and page-image renders, and let document descriptions carry a preflight section. A render refuses a preflight profile that does not resolve before it starts the browser. Frame exports `PREFLIGHT_ATTRIBUTE` from its book-document and printed-page-document entries.

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
- Updated dependencies [dd8cf59]
  - @segnavia/format@0.54.0
  - @segnavia/layout@0.54.0
  - @segnavia/html@0.54.0

## 0.53.0

### Minor Changes

- 370e995: Let slot values and the Fields panel use per-design overrides ahead of shared fills.
- 3d69490: Edit board label text in place with one undoable change.
- b44a38d: Expose structured measure, limit and actual values when a host limit refuses format, frame or render output.
- 7f5ed55: Export font manifest reference helpers and accept references, an optional font manifest or no fonts when reading or packing local fonts.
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
- 25f56a9: Show every reported slot state in the item settings Fields panel.
- 1bd389b: Select, move, nudge, wrap, and resize board labels alongside board items.
- c775264: Let hosts render every Fields panel control through keyed control renderers.

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- 7cade3b: Emit each item settings fill edit before its debounced save.
- 358b110: Paginated books now honor keeps on nested blocks. A list item or other
  block inside a container that sets `break-inside: avoid` is no longer split
  across pages. A nested heading or speaker kept with the next element moves
  with the block that follows its container instead of ending a page alone.
- c202b83: Let hosts style the item-settings panel's type, spacing, controls, and focus ring with custom properties.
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
- Updated dependencies [8f3c1be]
- Updated dependencies [252b705]
- Updated dependencies [6b4d309]
- Updated dependencies [25f56a9]
- Updated dependencies [dfbbb55]
- Updated dependencies [b157cf9]
  - @segnavia/format@0.53.0
  - @segnavia/html@0.53.0
  - @segnavia/layout@0.53.0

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

### Patch Changes

- Updated dependencies [719d636]
  - @segnavia/format@0.52.0
  - @segnavia/layout@0.52.0
  - @segnavia/html@0.52.0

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

- 9d16f46: Take a page Document as the designed-cover input and refuse the legacy Page shape. Put the cover print setting on the Document root; a print setting on the page node is not read. The cover page body must contain stored HTML, so pass a markdown Document through `@segnavia/html`'s `parseDocument` first. Parsed covers still expose the lowered Page value to render and frame consumers.
- 498edfc: Declare a document's fonts as a font manifest and report every face that is missing. `StyleSheet.fonts` is now a record keyed by font name: an app font with its `FontDeclaration` faces (`weight`, `style`, `unicodeRange`, `script: 'hebrew'`), or a local font with its fallback. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. A declared face the host does not supply is reported `unsupplied`, and one Chromium does not load is reported `unloaded`; composition continues at the fallback. Render reports through `fontLoad.report({ failures })`, and the page, paper, stage and book elements dispatch `fontfailure`. Add `matchFaces`, `rangeSample`, `fontManifestWithReferences` and `persistedFontManifestWithReferences`. Breaking: the retired `FontReference[]` form of `style.fonts` is refused, and a font the source does not know no longer refuses the render.
- 5a1a73f: Put press fields in a printable Document's `print` setting for decks, books and printed pages. Their PDFs now write trim and bleed boxes and crop marks on every page, and deck notes sheets take press fields from the deck's `print`.

  Imposition no longer accepts `bleed` or `safe`, and `notesPaper` no longer accepts press fields. Pieces on one imposition must have the same `print.bleed` and `print.safe`; composition refuses the first piece that differs. Invalid paper fields on deck and book `print` values, removed imposition fields, removed `PrintOptions.sheet`, and press fields on `notesPaper` are refused with their replacement settings.

- 92717bd: Show printed Documents in `segnavia-page` as a scrolling column of composed papers.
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

- b44900a: Compose books and printed pages with one measure, plan, and dress runtime. Replace `BOOK_COMPOSER_SCRIPT` and `PRINTED_PAGE_COMPOSER_SCRIPT` with `COMPOSER_SCRIPT` and `composerScript`, and add optional `PaginateBlock.id`, `PaginateBlock.breakBefore` and `PaginateBlock.breakAfter` measurements. A forced page break before or after a block starts a new page in the plan.
- c72645f: Resolve every ordinary page frame's root direction, and its print margins, from
  one rule: a `dir` on the author's own `<html>` root, then the page's `dir`, then
  its `lang`, then the first strong letter of its visible text, with left to right
  as the fallback. A Hebrew page with no `dir` now lays out right to left. A `dir`
  or `lang` the author's root declares is kept and never duplicated.

### Patch Changes

- ba2b416: A book section may set `contentsLabel` and `subtitle`. The label replaces the section title in the contents entry and the PDF bookmark, and the subtitle sits beneath the contents entry. Each takes its own text's direction first through `entryDirection`. An empty label or subtitle is refused. A placed section now keeps every section field when it resolves.
- 1395b57: A book section may set `opens: 'continue'` to join the preceding flowing section's flow without a page break, keeping its own contents entry, outline node, heading destination and running-head title. `BookOpens` gains `continue`, while a part's `opens` stays `recto`, `verso` or `any`. `continue` is refused on the first section of a division or part, on or after a non-flowing section, and together with section `numbering` or `parents`. Recto planning skips a continuing section. A page mark whose element sets `data-mark-scope="flow"` is not carried into a later section's flow, and `PaginateMark` and `PaginatePageMarks` carry that optional `scope`. The `title` running-head source shows the first section title on the page.
- 28ecd63: Printed pages take their direction from an authored root dir before page dir, language and text.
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
  - @segnavia/html@0.51.0
  - @segnavia/layout@0.51.0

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

### Patch Changes

- 8f84d79: Add universal book and printed-page planning, including capped convergence, and route frame composition through the shared plans.
- Updated dependencies [24b0cc8]
- Updated dependencies [8f84d79]
- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/html@0.50.0
  - @segnavia/layout@0.50.0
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

- 7c5952b: Add the shared `Numbering` value, `computeFolios`, and `sequenceFolios`, including restarts and uncounted pages.

  Compute book, printed-page, deck, and rendered PDF folios through the shared function without changing their rendered numbering.

- ea9421b: Pass `{ type: 'document', kind: 'book', ... }` for books and `{ type: 'document', kind: 'printed', ... }` for composed printed pages. The old `Book` and `printedPages` input shapes are no longer accepted at those entry points.
- e126784: Mint required node and content-block ids through a host-supplied `newId` seam, preserve existing ids, and refuse duplicates across one document.
- ea9421b: Placement resolvers now return a page or printed `Document` in a page answer. See “Document input and migration” in `docs/architecture.md` for the payload mapping.
- 860d9d3: Replace the separate page, deck, render, image and local-font ceilings with one format-owned `Limits` value.

  Resolve document page declarations against host ceilings and use one refusal text at every enforcement site.

  Render hosts rename `maxSheets` to `sheets` and `maxBytes` to `bytes`; deck hosts rename `maxSlides` to `slides`, `maxSlideBytes` to `slideBytes` and `maxNotesBytes` to `notesBytes`. Local-font count and byte ceilings move from `localFonts.limits` to `limits.localFonts`. Capture keeps its own `output.maxBytes` option and maps it to `limits.bytes`.

- ea9421b: Pass `{ type: 'document', kind: 'board', ... }` to `<segnavia-board>`. Its `board` property, change and share events, and editing callback now carry the board `Document`; `documentFromBoard` raises internal board edits without dropping the source document's root fields.

  Board item resolvers now return deck and page `Document` payloads, and paper item resolvers return page or printed `Document` payloads.

### Patch Changes

- ea9421b: Type Vue and React element properties by the values their setters accept.
- Updated dependencies [ea9421b]
- Updated dependencies [ed3c7cd]
- Updated dependencies [53afd24]
- Updated dependencies [7c5952b]
- Updated dependencies [e126784]
- Updated dependencies [ea9421b]
- Updated dependencies [ea9421b]
- Updated dependencies [b3f94ac]
- Updated dependencies [ea9421b]
- Updated dependencies [f36066e]
- Updated dependencies [860d9d3]
- Updated dependencies [ea9421b]
  - @segnavia/format@0.49.0
  - @segnavia/html@0.49.0

## 0.48.0

### Minor Changes

- ed0f315: Make printed-page composition independent of the host window and share the paper viewport calculation across browser and server printing.
- e25fc69: Add shared document metadata for printed-page previews and PDFs.

### Patch Changes

- 8d1c362: Load the offline diagram script only for rendered content that contains a diagram, and keep Mermaid out of runtime installations.
- Updated dependencies [ed0f315]
- Updated dependencies [e25fc69]
  - @segnavia/format@0.48.0
  - @segnavia/html@0.48.0

## 0.47.0

### Minor Changes

- 6ef773e: Keep small printed structures together by default and allow content CSS to control fragmentation explicitly.
- 1b85f5e: Mark each composed page as recto or verso for direction-independent side-aware styling.

### Patch Changes

- 100d32f: Report printed-page composition refusals to the previewing host.
- Updated dependencies [6ef773e]
- Updated dependencies [b9754e3]
- Updated dependencies [1b85f5e]
  - @segnavia/format@0.47.0
  - @segnavia/html@0.47.0

## 0.46.0

### Patch Changes

- 19d356b: Count printed papers through the last column painted by each content fragment.
  - @segnavia/format@0.46.0
  - @segnavia/html@0.46.0

## 0.45.0

### Minor Changes

- ae3c3e7: Let hosts scroll a page element to a markdown heading.

### Patch Changes

- 43e786b: Keep paginated page notes inside their planned space when fonts or images finish loading after composition: the composer re-derives each note view's extent from its laid-out lines and re-stacks the views, and refuses a note whose lines changed after pagination or whose settled stack would move into the body.
- 5b151b7: Draw an incoming deck frame beneath the active slide while it loads so a turn never reveals an empty stage.
  - @segnavia/format@0.45.0
  - @segnavia/html@0.45.0

## 0.44.0

### Minor Changes

- 5a64fcc: Add `--segnavia-keep-with: next | previous` for keeping inline elements with an adjacent word and block elements with an adjacent page or column block.
- 70ceccb: Add optional measured sizes to `BoardLabel` and export `boardShapes`, `BoardItemFact`, `labelShape`, `provisionalShape`, and `resolvedShape` from format.

  Boards whose items reuse one address for different asset kinds are now refused; hosts with such stored boards must give each kind its own address.

  The public `resolvedShape` export from frame now takes a `BoardItemFact` instead of a `ResolvedBoardItem`; callers must pass the format shape fact.

### Patch Changes

- e222d0b: Pausing from a `change` listener now stops playback updates, and a rail render no longer reloads its mounted thumbnail frames.
- Updated dependencies [39b04fb]
- Updated dependencies [2bfaeb2]
- Updated dependencies [ab876ef]
- Updated dependencies [4111b91]
- Updated dependencies [5a64fcc]
- Updated dependencies [1e4aada]
- Updated dependencies [70ceccb]
  - @segnavia/format@0.44.0
  - @segnavia/html@0.44.0

## 0.43.0

### Minor Changes

- 0a67036: Add watched progress to deck state with reach, share, and complete values, a `complete` event, the `seek: 'furthest'` player option, and `addNavigationGuard` for host navigation gates.
- a039f61: Properties set on an element before its definition loads now take effect. Frame also adds the `@segnavia/frame/element-properties` entry.
- 9501964: Add opt-in Vue 3.5 template types for every public custom element prop and event.

### Patch Changes

- Updated dependencies [817cfb2]
- Updated dependencies [4f77670]
  - @segnavia/html@0.43.0
  - @segnavia/format@0.43.0

## 0.42.0

### Minor Changes

- 7551f97: Move the Markdown editor into the optional `@segnavia/markdown-editor` package.

  Hosts that used `@segnavia/frame/markdown-editor` install `@segnavia/markdown-editor` and its peers and import from it. `@segnavia/react/markdown-editor` keeps its path but now needs `@segnavia/markdown-editor` installed.

- 30ed75c: Move Mermaid drawing into the optional `@segnavia/diagrams` package behind a provider seam.

  Hosts that draw diagrams in their own bundle add `import '@segnavia/diagrams/auto'`, or call `registerDiagramProvider(diagrams)`.

### Patch Changes

- @segnavia/format@0.42.0
- @segnavia/html@0.42.0

## 0.41.0

### Minor Changes

- c5e08f1: A `<segnavia-thumbnail>` frame no longer carries a script unless a `shrink`, `truncate` or `refuse` slot needs fitting: without one its sandbox is empty and its policy refuses every script. Rail thumbnails keep the bridge.
- 31161b0: `DeckController.goToSlide(id)` navigates by slide id. It resolves `true` when the deck is on that slide afterward, and `false` for an unknown id or a navigation that did not land there. A navigation that waited on a navigation guard while a new deck loaded is dropped rather than applied to the new deck.
- ca7e3a2: Add a slim `@segnavia/frame/deck` entry for headless deck viewing, export `formatTime` from the main entry, and precisely declare registration side effects.
- c27abf8: A `DeckController` you construct no longer reads or writes `location.hash`; pass `hash: 'slide-'` to keep the old behavior. `<segnavia-player>` and `<segnavia-stage src>` are unchanged.

### Patch Changes

- @segnavia/format@0.41.0
- @segnavia/html@0.41.0

## 0.40.1

### Patch Changes

- Publish every package at one version. The 0.40.0 publish stopped partway: `@segnavia/render` and `@segnavia/capture` 0.40.0 were never published. 0.40.1 has the same code as 0.40.0. Use 0.40.1 in place of 0.40.0.
- Updated dependencies
  - @segnavia/format@0.40.1
  - @segnavia/html@0.40.1

## 0.40.0

### Minor Changes

- 636664c: Add full, standard, wide and numeric widths for flowing pages, with shared host overrides across browser and server surfaces.

  The `FLUID_WIDTH` format export is removed. Use `PAGE_WIDTHS` or `resolvePageWidth` instead.

  Legacy `fluid` page data now parses as `{ width: 'full', height: 'auto' }`. Existing cover digests therefore change once, so hosts should expect to redraw cached cover images once. Re-serializing a parsed legacy page writes the new shape, which older library versions cannot read.

- e008df9: Draw markdown Mermaid diagrams offline inside page frames before readiness and pagination, with per-diagram failure output and bidirectional labels.

  The diagrams entry exports the nonce-authorized drawing script. Server render inlines it and waits for the drawing before capture. Any page body carrying the `pre[data-segnavia-diagram="mermaid"]` placeholder is drawn, HTML included. Markdown outlines may now receive the markdown body object so HTML and outline conversion share one pass.

- 528b896: Add rich Markdown editing with byte-preserving locked blocks, sanitized schema input, commands, editor state and page-matched CSS and fonts.

  Rich mode is the default.

  Markdown editor user changes now update only the live property; the `markdown` attribute remains the initial or latest host-declared value.

- 2a55d52: Add the headless markdown editor element with source editing, title sources, browser events, commands, keyboard shortcuts, and a React component.

### Patch Changes

- Updated dependencies [636664c]
- Updated dependencies [e008df9]
- Updated dependencies [12c57ab]
- Updated dependencies [528b896]
  - @segnavia/format@0.40.0
  - @segnavia/html@0.40.0

## 0.39.0

### Minor Changes

- 35024b0: Hosts can give decks designed covers, use stable cover picture digests, and render cover images offline at an exact thumbnail width. A cover takes any sheet its print setting describes, and 160 × 100 mm when it has none. Boards and thumbnails display designed covers. Page images with a print setting are drawn at the sheet size and no longer grow to their content height.
- f8ab208: Add page references to books. An empty `<a href="#id" data-ref="page"></a>` shows the folio of the page where its target lands, in that part's numbering, in a paginated book and in a continuous PDF. In a continuous book on screen it stays an empty link. A missing target, or a target id used in more than one section, is refused.

  Contents page numbers are now page references. The number is `a.segnavia-contents-page[data-ref="page"]`, replacing `span.segnavia-contents-page[data-target]`, and it no longer carries `data-target`. Host CSS or scripts that select the span or `data-target` need updating.

- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.
- 50e14d4: Report a paginated book composer's refusal through the book element's `error` event without replacing its working layout.
- 0979253: Resolve placed media in page and book HTML through one host seam: an `img` with `data-segnavia-media` is resolved through the `placements: { resolve, report? }` option on page, paper, document, book, thumbnail and board elements, browser `printPages` and the page and book render options. `@segnavia/format` exports `FLUID_WIDTH`, the viewport width of a fluid page.
- dd46281: Stack several page-placed note series at the foot of a paginated book page. Each used series forms a declaration-ordered group with its own measured top gap, numbering and marker, and continued notes remain in their series group on later pages.

### Patch Changes

- 2341d56: Read a named face from a TrueType or OpenType collection. Collection faces are selected by PostScript name and extracted to standalone font bytes before browser or PDF loading.
- Updated dependencies [d36e171]
- Updated dependencies [35024b0]
- Updated dependencies [f8ab208]
- Updated dependencies [9f1b83f]
- Updated dependencies [2341d56]
- Updated dependencies [0979253]
- Updated dependencies [dd46281]
  - @segnavia/format@0.39.0
  - @segnavia/html@0.39.0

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
- e44df2c: Share one 64-face, 32 MiB local-font transport bound between browser packing and server rendering.

### Patch Changes

- ac8c6e1: Keep paginated books waiting for a measurable frame when they mount inside a hidden container or behind the flow layout. A book whose source still measures no line boxes, or plans no page, after one second of visible time is refused rather than shown empty.
- c3c0505: Add book authors and subjects, and preserve PDF metadata and outline destinations across continuous and paginated book rendering.
- Updated dependencies [b8569dc]
- Updated dependencies [afb281b]
- Updated dependencies
- Updated dependencies [fdd794a]
- Updated dependencies [3d703f5]
- Updated dependencies [c3c0505]
- Updated dependencies [4824f85]
- Updated dependencies [e44df2c]
  - @segnavia/format@0.38.0
  - @segnavia/html@0.38.0

## 0.37.0

### Minor Changes

- cb5669b: Let paginated book elements switch between pages and flow while keeping the reader's place.

### Patch Changes

- A stage frame whose bridge-ready wait timed out is replaced on the slide's next resolution, even with the same reuseKey, and a late ready recovers it.
- Updated dependencies [b8c262d]
- Updated dependencies [bf40e80]
  - @segnavia/format@0.37.0
  - @segnavia/html@0.37.0

## 0.36.0

### Minor Changes

- 042a9fb: Dispatch stage events when a slide frame mounts and releases.
- 6a625f8: Expose a slide's id and current deck index on bridge-readiness stage errors.

### Patch Changes

- 229288f: Keep page selection reads with the current frame document when slot filling replaces its contents.
  - @segnavia/format@0.36.0
  - @segnavia/html@0.36.0

## 0.35.0

### Minor Changes

- d7f664c: Read the refused-script current slide selection from a stage.

### Patch Changes

- d4b912b: Resolve a neighbor slide afresh when its frame is rebuilt after eviction.
- 1009802: Resolve the shown slide afresh when its stage frames are rebuilt.
  - @segnavia/format@0.35.0
  - @segnavia/html@0.35.0

## 0.34.0

### Minor Changes

- a99558e: Reuse resolved URL frames by a stable key and report bridge-declared documents that do not become ready.

### Patch Changes

- 64125e7: Fit padded and bordered column blocks within their paginated windows.
- 99902dc: Let a block's own `dir` override the frame's first-letter direction default.
  - @segnavia/format@0.34.0
  - @segnavia/html@0.34.0

## 0.33.0

### Minor Changes

- 87881d0: Let a host give each page frame its own accessible name with `label`.

### Patch Changes

- @segnavia/format@0.33.0
- @segnavia/html@0.33.0

## 0.32.0

### Minor Changes

- 95b63be: Let a fluid page take a host-sized box and scroll inside its own frame with `bounded`.

### Patch Changes

- @segnavia/format@0.32.0
- @segnavia/html@0.32.0

## 0.31.0

### Minor Changes

- ed79d4a: Let hosts read the current selection and page text from script-refusing `segnavia-page` documents. `SegnaviaPage` gains `readSelection()`, and `@segnavia/frame` exports `PageSelection` and `SELECTION_REPLY_MS`; `@segnavia/frame/bridge` exports `selectionMessage`, `SelectionMessage` and `SELECTION_TEXT_LIMIT`.

### Patch Changes

- d84b337: Wait for parent-page frame geometry to settle by elapsed time before composing printed pages.
  - @segnavia/format@0.31.0
  - @segnavia/html@0.31.0

## 0.30.0

### Patch Changes

- 0246112: Use a page's own language to choose motif versions when no language option is supplied.
- Updated dependencies [0246112]
- Updated dependencies [677a43a]
  - @segnavia/html@0.30.0
  - @segnavia/format@0.30.0

## 0.29.0

### Patch Changes

- @segnavia/format@0.29.0
- @segnavia/html@0.29.0

## 0.28.0

### Minor Changes

- 48493cf: Carry a sanitized `Book.css` stylesheet after generated font CSS and before host render CSS in every book view and PDF.
- 7a398eb: Place chapter endnotes and split or refuse oversized blocks in a paginated book.
- 492e956: Place designed pages and per-section parent pages in a paginated book.
- 0566139: Let a host name an app font for deck notes print. printDeck and deckPdf resolve it through FontSource and embed the face in the notes head; the default is sans-serif.
- ab06b35: Print a paginated book from Chromium's line boxes, with footnotes, column runs, marks and running heads.
- 52ba024: Show paginated book views as scaled single pages or direction-aware two-page spreads in `<segnavia-book>`. `@segnavia/html` exports `bookViewFromHtml`, which builds a `BookView` from a book and its built HTML, and `embedFunction`, which embeds a function in a composer script under a name that survives minification.
- ca43ac9: Place any named page mark in a paginated book's parent-page head or foot with `data-motif="segnavia:mark"`, `data-motif-name` and optional `data-motif-which`.
- f491698: Fill templated pages, report overfull regions and apply host slot values in a paginated book.

### Patch Changes

- Updated dependencies [48493cf]
- Updated dependencies [7a398eb]
- Updated dependencies [492e956]
- Updated dependencies [e6ebbd7]
- Updated dependencies [ab06b35]
- Updated dependencies [52ba024]
- Updated dependencies [ca43ac9]
- Updated dependencies [a9b9c57]
- Updated dependencies [f491698]
  - @segnavia/format@0.28.0
  - @segnavia/html@0.28.0

## 0.27.0

### Minor Changes

- add7c29: Print pages with parent-page furniture from the browser, using the same composed papers and identity-imposition policy as server PDF rendering.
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
  - @segnavia/html@0.27.0

## 0.26.0

### Patch Changes

- Updated dependencies [31831c0]
- Updated dependencies [84522f0]
  - @segnavia/format@0.26.0
  - @segnavia/html@0.26.0

## 0.25.0

### Patch Changes

- 8aa5beb: Keep unsaved item settings values visible when the host refreshes fills during a pending save.
- Updated dependencies [8aa5beb]
  - @segnavia/format@0.25.0
  - @segnavia/html@0.25.0

## 0.24.0

### Minor Changes

- 7fb9876: Open host-placed item settings from authoring rails and expose current slide settings as an item-settings section.

### Patch Changes

- 5303c90: Item settings controls use the --segnavia-radius token for their corners.
- 5303c90: Document rail thumbnails show the same slot fill as the pages they preview.
- dfbfc4e: printPages waits for every filled slot's fit report before deciding, so a slow frame can no longer print an overflowed refuse slot.
- Updated dependencies [7ae70b2]
- Updated dependencies [7f23541]
  - @segnavia/format@0.24.0
  - @segnavia/html@0.24.0

## 0.23.0

### Minor Changes

- b8d700b: Add measured per-slot overflow policies and refuse printing when configured text does not fit.
- 2826705: Add host data sources as a second slot fill layer with per-value hand overrides.
- c47e666: Add a standalone item settings element with a Fields section, fill switcher, and host-owned fill authoring.
- 8a6826c: Print every slot fill in one PDF, skipping refused copies only when asked.
- 20456e8: Add QR slots, refuse print and server output with unfilled required slots, and collapse unfilled optional slot elements.

### Patch Changes

- 68757a0: Revealing a board item no longer pulls focus back to it once its real size loads, so typing elsewhere after picking an item from the list cannot delete it.
- Updated dependencies [b8d700b]
- Updated dependencies [2826705]
- Updated dependencies [8a6826c]
- Updated dependencies [20456e8]
  - @segnavia/format@0.23.0
  - @segnavia/html@0.23.0

## 0.22.0

### Minor Changes

- 20cdad3: Declare reusable item slots and fill them consistently in viewers, thumbnails, browser print, and server renders.

### Patch Changes

- Updated dependencies [20cdad3]
  - @segnavia/format@0.22.0
  - @segnavia/html@0.22.0

## 0.21.0

### Minor Changes

- 2c84e8c: Add optional page identities and a document authoring rail with optimistic drag and keyboard reordering.
- 77ae491: Add translatable named-paper metadata, bounded custom paper validation, stored print-setting schemas, and a paper picker with a React wrapper.

### Patch Changes

- Updated dependencies [2c84e8c]
- Updated dependencies [77ae491]
  - @segnavia/format@0.21.0

## 0.20.0

### Minor Changes

- 1f9f4c6: Show ordered page documents on responsive, lazily mounted paper sheets; draw a
  page thumbnail at its paper aspect ratio; measure page backgrounds through the
  browser print pipeline; and expose React wrappers for pages, papers, and documents.

### Patch Changes

- @segnavia/format@0.20.0

## 0.19.0

### Minor Changes

- 0f1cf64: Let authors choose or reset an animated HTML slide's print moment from a Slide settings list with a live frame scrubber.

### Patch Changes

- @segnavia/format@0.19.0

## 0.18.0

### Minor Changes

- 02c3457: Let each slide choose the frozen animation moment used by browser and PDF deck printing, and let scripted slides hold readiness while drawing that moment.

### Patch Changes

- Updated dependencies [3dfbd5a]
- Updated dependencies [02c3457]
  - @segnavia/format@0.18.0

## 0.17.0

### Minor Changes

- ed1d7f1: Rename `step` playback to `segmented`; `step` still parses. Show the deck's time in both playback modes, hide Play on a deck nothing can play, hide host actions while presenting, keep the stage shadow inside the player, fade the rail's scrolled edges, use the closed-caption icon, and label the notes field "Notes".

### Patch Changes

- Updated dependencies [ed1d7f1]
  - @segnavia/format@0.17.0

## 0.16.0

### Minor Changes

- 3c52b32: Lay out auto-managed board sections as explicit grids and edit their cell placements.

### Patch Changes

- Updated dependencies [3c52b32]
  - @segnavia/format@0.16.0

## 0.15.0

### Minor Changes

- 784441c: Serialize notes saves per slide, adopt host notes without a reload, treat a pending move as dirty, expose `draftDeck()` for export, keep an internal load moving while a notes save is in flight, and unmount far rail thumbnails.

### Patch Changes

- @segnavia/format@0.15.0

## 0.14.0

### Minor Changes

- aea4e97: Fit board sections to their members across membership changes, preserve membership within the starting box, show drop targets, and move overlapping items, sections and labels clear as one undoable edit.

### Patch Changes

- f67a5db: Contain-fit accounts for the player's own caption, bar, below slot and stacked rail, so a host reserve is only page chrome. The desk rail is a scroll box bounded by the body row and mounts only nearby thumbnails.
- Updated dependencies [aea4e97]
  - @segnavia/format@0.14.0

## 0.13.0

### Minor Changes

- c70aceb: Add opt-in multi-selection board editing with queued writes and undo history. The existing `selected` board property remains as the single-item view of `selection`, and selection events carry both `items` and `item`.

### Patch Changes

- 44ebc49: At compact widths with controls below, show host actions side by side on one row below the rail, with a lighter stage edge; a bare text button stretches to its share. Keyboard order stays Next, host actions, end controls, then the rail. Overlay captions clear the measured bar height.
- Updated dependencies [c70aceb]
  - @segnavia/format@0.13.0

## 0.12.0

### Minor Changes

- 01fe469: Let a host export the notes the author sees, print an escaped document title, and show a placeholder on notes sheets that have none.
- 3632f54: Add board kind icons, single-item selection, title actions, and a toolbar list toggle.

### Patch Changes

- @segnavia/format@0.12.0

## 0.11.0

### Minor Changes

- 5332823: Add board zoom methods and the headless board toolbar with optional Share reporting.
- 88a3de9: Add board listing policy, host-provided item names and content search, reveal geometry, and the headless `<segnavia-board-list>` element.
- c6afc85: A slide thumbnail takes the host stylesheet through `css`, as the stage does, so a cover is drawn the way the slide is shown in the player.

### Patch Changes

- Updated dependencies [88a3de9]
  - @segnavia/format@0.11.0

## 0.10.0

### Minor Changes

- c7cd26b: Add the headless board viewer with lazy item resolution, pan and zoom, and cover-to-live detail.

### Patch Changes

- Updated dependencies [ca26399]
  - @segnavia/format@0.10.0

## 0.9.1

### Patch Changes

- @segnavia/format@0.9.1

## 0.9.0

### Minor Changes

- c495b99: Flush pending authoring notes on detach and adopt settled notes from reloaded decks.

  React authoring cleanup now preserves pending notes when its player unmounts.

- 6e2b2dc: Flow long speaker notes onto owned continuation sheets, preserve print color intent inside slide frames, and bound browser print readiness and teardown.
- 82b0071: Add opt-in responsive decks whose screen canvases reflow at the stage box size while rail thumbnails and print remain fixed.

### Patch Changes

- Updated dependencies [82b0071]
  - @segnavia/format@0.9.0

## 0.8.0

### Minor Changes

- 20bd5e6: Add a deck-level framed-image option with per-slide overrides for images and shots.

  Give slide canvases in the styled player a white, host-customizable backdrop while keeping headless stages transparent.

- 26b6621: Add a script-refusing, viewport-lazy slide thumbnail element for deck covers, with a matching React component.
- 591c819: `@segnavia/format` adds deck and slide fit options for image and shot content.

  `@segnavia/frame` applies shared fit geometry to the stage, rail and print output.

### Patch Changes

- Updated dependencies [20bd5e6]
- Updated dependencies [591c819]
  - @segnavia/format@0.8.0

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
  - @segnavia/format@0.7.0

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

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.4.0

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
