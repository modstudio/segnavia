# @segnavia/layout

## 0.81.0

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/format@0.81.0

## 0.80.1

### Patch Changes

- Updated dependencies [93000a7]
  - @segnavia/format@0.80.1

## 0.80.0

### Minor Changes

- b35b927: Print every chunk of `bookPdf(book, { chunks: 'parts' })` from one composed tab, and measure print overflow inside the page. Remove `replayPlanSlice` and `PlanSlice` from layout, the book build's `flowIds` from html, and the paginated book document's page range, `sliceName`, `pageTargets` and `flowPixelPhases` from frame. Raise the cover and image drawing versions.

### Patch Changes

- Updated dependencies [3d780c1]
- Updated dependencies [b35b927]
  - @segnavia/format@0.80.0

## 0.79.0

### Patch Changes

- Updated dependencies [567bcf2]
- Updated dependencies [44b8fb4]
  - @segnavia/format@0.79.0

## 0.78.0

### Patch Changes

- Updated dependencies [8f01114]
  - @segnavia/format@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [1354785]
  - @segnavia/format@0.77.0

## 0.76.0

### Patch Changes

- Updated dependencies [f517f90]
  - @segnavia/format@0.76.0

## 0.75.0

### Patch Changes

- Updated dependencies [3b1953e]
- Updated dependencies [72f17b5]
- Updated dependencies [6bbd2f7]
- Updated dependencies [1641ec4]
- Updated dependencies [a9ec19e]
- Updated dependencies [b3f19bd]
  - @segnavia/format@0.75.0

## 0.74.0

### Patch Changes

- Updated dependencies [4834d61]
  - @segnavia/format@0.74.0

## 0.73.0

### Patch Changes

- Updated dependencies [0eec448]
  - @segnavia/format@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [3e3e845]
  - @segnavia/format@0.72.0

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

## 0.70.0

### Patch Changes

- Updated dependencies [e953746]
- Updated dependencies [5d60d75]
- Updated dependencies [206a5b7]
- Updated dependencies [e4e7a1c]
  - @segnavia/format@0.70.0

## 0.69.12

### Patch Changes

- The cover and image drawing versions rise to 86, so hosts that cache drawings by
  version redraw them once.
- Updated dependencies [40512dd]
- Updated dependencies [a253ba1]
- Updated dependencies [80c496a]
- Updated dependencies [e21d52d]
- Updated dependencies [d645b68]
  - @segnavia/format@0.69.12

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

## 0.69.10

### Patch Changes

- Updated dependencies [922add4]
  - @segnavia/format@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [d79e477]
  - @segnavia/format@0.69.9

## 0.69.8

### Patch Changes

- Updated dependencies [6d1ad55]
  - @segnavia/format@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [61ea8d3]
  - @segnavia/format@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [8365b4c]
  - @segnavia/format@0.69.6

## 0.69.5

### Patch Changes

- Updated dependencies [d4f3a39]
  - @segnavia/format@0.69.5

## 0.69.4

### Patch Changes

- @segnavia/format@0.69.4

## 0.69.3

### Patch Changes

- bcc2fc2: Count mixed-size inline boxes as one visual line and carry chains of fitting keeps across page boundaries. Page breaks can change; a saved plan keeps its old breaks, so compute a new plan to get these.
- Updated dependencies [bcc2fc2]
  - @segnavia/format@0.69.3

## 0.69.2

### Patch Changes

- a995765: Honor computed orphan and widow constraints on paragraphs nested inside block wrappers when paginating books and printed pages. Page breaks can change, so a saved plan for a wrapped document must be computed again.
- Updated dependencies [a995765]
  - @segnavia/format@0.69.2

## 0.69.1

### Patch Changes

- Updated dependencies [c36b9bf]
  - @segnavia/format@0.69.1

## 0.69.0

### Patch Changes

- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/format@0.69.0

## 0.68.1

### Patch Changes

- 0e93ad6: The paginated fill names the space above a section's first line with the trade term and applies its rule in one place. Plans do not change. The cover and image drawing versions rise (to 57 in this release, with the nested-break change) because the embedded pagination script changed, so hosts that cache drawings by version redraw them once.
- Updated dependencies [f47e7e6]
- Updated dependencies [0e93ad6]
  - @segnavia/format@0.68.1

## 0.68.0

### Patch Changes

- e72e60e: Add measured column runs within a pagination block. Balance `data-columns` content by height and keep fitting keep-together runs within one column. Drawing versions rise so hosts redraw kept pictures with the new pagination.
- Updated dependencies [b476cba]
- Updated dependencies [e72e60e]
  - @segnavia/format@0.68.0

## 0.67.4

### Patch Changes

- Updated dependencies [513cb3d]
  - @segnavia/format@0.67.4

## 0.67.3

### Patch Changes

- Updated dependencies [edcebbf]
  - @segnavia/format@0.67.3

## 0.67.2

### Patch Changes

- Updated dependencies [24e5fec]
  - @segnavia/format@0.67.2

## 0.67.1

### Patch Changes

- Updated dependencies [e53ae78]
- Updated dependencies [21a2093]
  - @segnavia/format@0.67.1

## 0.67.0

### Minor Changes

- 13091cb: A section now keeps the space above its first line on the page where it opens, so an opener or cover centered on its page prints centered. Existing Books whose sections have space above their first line will shift down on their opening pages. Saved book plans are now version 10 and must be recomputed.

### Patch Changes

- Updated dependencies [13091cb]
  - @segnavia/format@0.67.0

## 0.66.10

### Patch Changes

- Updated dependencies [5e05523]
  - @segnavia/format@0.66.10

## 0.66.9

### Patch Changes

- 054a30d: `bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about 20% below a single render on macOS and 7 to 16% below on a Linux CI runner.
- Updated dependencies [054a30d]
  - @segnavia/format@0.66.9

## 0.66.8

### Patch Changes

- @segnavia/format@0.66.8

## 0.66.7

### Patch Changes

- 3468c26: pagePdf and each pagesPdf input can now follow a saved PageList. Composition forces each saved page start, refuses lists that cannot be applied or whose final ranges differ, and leaves pagination unchanged when no list is supplied.
- 0df66a8: Preflight facts `pages[].first` and `.last` now name, at each page edge, the nearest `data-segnavia-id` ancestor of the page's first and last content, inline marks included. Content is text and replaced elements in logical order, and side notes are skipped. Before, the facts named boundary blocks only.

  format adds the `PageList` value (`{ version: 1, pages: { first, last }[] }`) and `pageListFromFacts`, which turns preflight facts into a list and refuses a page with no marked range. Saved plans are unaffected, because the new per-line measurements are left out of the plan input fingerprint.

- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/format@0.66.7

## 0.66.6

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.66.6

## 0.66.5

### Patch Changes

- Updated dependencies [7d3c2e7]
  - @segnavia/format@0.66.5

## 0.66.4

### Patch Changes

- Updated dependencies [b905809]
- Updated dependencies [5c4c66e]
- Updated dependencies [6d23b7c]
  - @segnavia/format@0.66.4

## 0.66.3

### Patch Changes

- Updated dependencies [98f17d6]
  - @segnavia/format@0.66.3

## 0.66.2

### Patch Changes

- Updated dependencies [b4ae229]
- Updated dependencies [721b5b2]
  - @segnavia/format@0.66.2

## 0.66.1

### Patch Changes

- Updated dependencies [1538e86]
  - @segnavia/format@0.66.1

## 0.66.0

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/format@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [678a1f7]
- Updated dependencies [040b063]
  - @segnavia/format@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [d69f1c9]
  - @segnavia/format@0.63.0

## 0.62.0

### Patch Changes

- Updated dependencies [346ffe1]
- Updated dependencies [30046ed]
  - @segnavia/format@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [7b6b2d8]
- Updated dependencies [14a5a68]
  - @segnavia/format@0.61.0

## 0.60.3

### Patch Changes

- @segnavia/format@0.60.3

## 0.60.2

### Patch Changes

- @segnavia/format@0.60.2

## 0.60.1

### Patch Changes

- Updated dependencies [6469c74]
  - @segnavia/format@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies [c0b2a1f]
  - @segnavia/format@0.60.0

## 0.59.0

### Patch Changes

- Updated dependencies [9072044]
  - @segnavia/format@0.59.0

## 0.58.0

### Patch Changes

- b1b1694: Resolve content text variables in continuous-book print furniture from their printed target destinations.
- Updated dependencies [5dae2d6]
- Updated dependencies [e7d824d]
- Updated dependencies [10cdfd4]
- Updated dependencies [2db9010]
- Updated dependencies [53efe2d]
- Updated dependencies [8d0c1e2]
- Updated dependencies [d61d20c]
- Updated dependencies [19bac8e]
- Updated dependencies [58aa2a5]
- Updated dependencies [6987b12]
  - @segnavia/format@0.58.0

## 0.57.0

### Minor Changes

- 19773f8: Place rich block and inline side notes in paginated margins with shared side resolution, downward stacking, direction isolation, and margin-overset preflight reporting.
- 73d203d: Add copyfit before pagination with ordered size, leading and tracking strategies,
  shared fit groups, measured fit facts and `fit-limit` preflight reporting.

  This is a clean break for book templates: the former region-only meaning of
  `data-fit-min` and `data-fit-step` is removed. Without `data-fit`, the new
  vocabulary defaults to the `size` strategy.

  The `fitRegionSize` export is removed from `@segnavia/html`. Preflight fit facts
  now have `{ subject, group?, values }` instead of `{ group, size }`; hosts that
  read those facts must use the per-strategy `values` map.

- d171860: Compose justified paragraphs into explicit total-fit lines in paginated books and printed pages. `@segnavia/format` now exports the plain composition-style reader and word-spacing validation used by embedded layout scripts.
- 28b7acb: Clip flow blocks at their column instead of tiling printed pages, and report
  block box, descendant and scroll overflow through preflight as a warning by default and an error under
  the strict profile. Remove the unused layout exports for inline-tiled plan
  pages now that composed pages never tile.
- d235969: Key note series to numbered text lines, with measured lemma anchors and converged line labels in paginated books.
- 8012f7a: Add English Liang-pattern hyphenation points, including dictionary exceptions and maqaf break opportunities.
- 6d22914: Count book division folios without printing them. Contents entries keep an empty number for unprinted pages, authored page references refuse those targets, and pages-total continues to report the counted total.

  Saved plans from earlier plan versions must be recomputed. `pageReferenceFolio` now takes folio print status, division, and reference role in a named options object.

- d0cd093: Move the repeated table header height from `PaginateBlock.headerHeight` to `PaginateLine.headerHeight` in the `Measurements` schema. A page that starts at a line reserves the headers of every table crossing that line, so a break in a block's paragraphs reserves nothing. Set `headerHeight` on the measured line instead of the block; a block-level `headerHeight` is now dropped when measurements are parsed.
- a1419bb: Add configurable line numbers to paginated books and printed documents, including Hebrew numbering, section restarts, margin placement, and preflight collision reports.
- 6d3ecf6: Add total-fit line breaking with box, glue, and penalty items.

### Patch Changes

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
  - @segnavia/format@0.57.0

## 0.56.0

### Patch Changes

- fc051c9: Keep painted block decoration inside flowing page windows.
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

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
  - @segnavia/format@0.54.0

## 0.53.0

### Minor Changes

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

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- 358b110: Paginated books now honor keeps on nested blocks. A list item or other
  block inside a container that sets `break-inside: avoid` is no longer split
  across pages. A nested heading or speaker kept with the next element moves
  with the block that follows its container instead of ending a page alone.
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

## 0.51.0

### Minor Changes

- 1395b57: A book section may set `opens: 'continue'` to join the preceding flowing section's flow without a page break, keeping its own contents entry, outline node, heading destination and running-head title. `BookOpens` gains `continue`, while a part's `opens` stays `recto`, `verso` or `any`. `continue` is refused on the first section of a division or part, on or after a non-flowing section, and together with section `numbering` or `parents`. Recto planning skips a continuing section. A page mark whose element sets `data-mark-scope="flow"` is not carried into a later section's flow, and `PaginateMark` and `PaginatePageMarks` carry that optional `scope`. The `title` running-head source shows the first section title on the page.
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

### Patch Changes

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

## 0.50.0

### Minor Changes

- 8f84d79: Add universal book and printed-page planning, including capped convergence, and route frame composition through the shared plans.
- 2df0afb: Add saved book pagination through format's `Plan`, `Measurements` and
  `fingerprintValue`, and layout's `BookPlan`, `savePlan` and `replayPlan`.
  `bookPlan` computes the saved plan. `bookPdf` now accepts the `plan` and
  `breaks` options, and `describeDocument` accepts a saved `plan` and describes
  its pages.

  The paginate input types (`PaginateBookInput` and its parts) are now defined by
  format's `Measurements` schema and re-exported by layout as types.

### Patch Changes

- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/format@0.50.0
