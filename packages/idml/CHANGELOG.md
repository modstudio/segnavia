# @segnavia/idml

## 0.81.0

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/format@0.81.0
  - @segnavia/html@0.81.0

## 0.80.1

### Patch Changes

- Updated dependencies [93000a7]
  - @segnavia/format@0.80.1
  - @segnavia/html@0.80.1

## 0.80.0

### Patch Changes

- Updated dependencies [3d780c1]
- Updated dependencies [b35b927]
  - @segnavia/format@0.80.0
  - @segnavia/html@0.80.0

## 0.79.0

### Patch Changes

- Updated dependencies [567bcf2]
- Updated dependencies [44b8fb4]
  - @segnavia/format@0.79.0
  - @segnavia/html@0.79.0

## 0.78.0

### Patch Changes

- Updated dependencies [8f01114]
  - @segnavia/format@0.78.0
  - @segnavia/html@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [1354785]
  - @segnavia/format@0.77.0
  - @segnavia/html@0.77.0

## 0.76.0

### Patch Changes

- Updated dependencies [f517f90]
  - @segnavia/format@0.76.0
  - @segnavia/html@0.76.0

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

## 0.74.0

### Patch Changes

- Updated dependencies [4834d61]
  - @segnavia/format@0.74.0
  - @segnavia/html@0.74.0

## 0.73.0

### Patch Changes

- Updated dependencies [0eec448]
  - @segnavia/format@0.73.0
  - @segnavia/html@0.73.0

## 0.72.0

### Minor Changes

- 3e3e845: `importIdml` takes `origins`, the approvals `sanitize` takes, and keeps asset images under them. A kept address displays and prints only where the host also approves it in the frame or render `origins` and answers it from the render `assets` seam. Every image address the import drops is named, with why, in `report.strippedAssetContent` under the linked URI, and no entry is left out. `@segnavia/html` adds `sanitizeNamingImages`, and asset refusals gain the reason `removed-markup`.
- 1384901: Leave out what an IDML file has switched off. An item with `Visible="false"` now contributes no text as well as no art, and a layer with `Printable="false"` is left out of the default edition as a hidden layer is.

### Patch Changes

- Updated dependencies [3e3e845]
- Updated dependencies [741046b]
  - @segnavia/html@0.72.0
  - @segnavia/format@0.72.0

## 0.71.0

### Minor Changes

- 5add595: Keep IDML pages that hold art or nothing. A page no story reaches becomes a designed page of its own when it has visible art, or lies before the body starts, so front matter keeps its pages and numbering. Hidden items are no longer drawn as art.
- 50fad59: Import chapter art as a chapter opener. A new optional `openers` question and `IdmlOpenerAnswer` name, by page, the chapters whose opening art becomes `section.opener` artwork over a real heading; the paragraph the title is read from is not printed again. A page that cannot open its chapter keeps its title block and is reported.
- 065431e: Title imported IDML chapters from the paragraph style the host names, through a new optional `chapterTitles` question and answer, and never from story ids. A question marked `optional` never refuses an import. `IdmlCandidate.preview` is now optional. A section or part whose label is blank no longer has a contents or outline entry.
- e63cdc9: Import instruction styles as directions. A new optional `directions` question and `IdmlDirectionsAnswer` name the paragraph and character styles whose text is a direction; each becomes a declared direction type with that text style. `directionLayout.arrangement` is new: `columns`, the default, arranges adjacent directions as before, and `flow` leaves each where it is in the text, with no columns, table or centering. The import sets `flow`. `@segnavia/html` exports `hasContent`, the test for whether a direction shows anything.
- d9e6966: Import paragraph shading and borders as text-style `shading`, `border`, `padding` and `boxWidth`. Borders were not imported before. A text style's `padding` also takes a size per logical side, `blockStart`, `blockEnd`, `inlineStart` and `inlineEnd`; one size keeps working, and `@segnavia/format` exports `PADDING_SIDES`, `isPaddingSides` and `PaddingSides`. Shading colours are now hex with their tint mixed in. Adjacent imported boxes with the same settings join, and a border adds its own width to the box. What the settings cannot say stays CSS or is reported.
- Import IDML type on a path as SVG path text on the page where its path sits, instead of a stray chapter. A path the library cannot place or draw is reported as `TextPath:<cause>` and its text keeps flowing; a master page path never flows.

### Patch Changes

- Updated dependencies [563bfde]
- Updated dependencies [065431e]
- Updated dependencies [e63cdc9]
- Updated dependencies [d9e6966]
- Updated dependencies [e0a45c4]
  - @segnavia/format@0.71.0
  - @segnavia/html@0.71.0

## 0.70.0

### Patch Changes

- db91a37: Recognize workarounds in imported stories: empty paragraphs become space before the next block, typed numbers in sequence become ordered lists, and tab-built structures, master furniture frames and per-item master overrides are reported.
- 17d0eac: Import IDML conditions, condition sets and hidden layers as conditions and editions, with an `as-exported` default edition, and report `layers` and `unknownConditions`.
- 5d60d75: IDML named paragraph and character styles import as text styles linked by
  `basedOn`. The import report adds `styleNames` and `styleInheritance`.
- ea98a7c: Import IDML masters as parent pages linked by `basedOn`, carry margin text frames at any edge as regions, and give pages that hide master items a region-free parent.
- 10f0ba7: Import IDML sections as front matter, body and restart numbering, and report what does not carry over under `sectionNumbering`.
- 5b10765: Give a chapter face that no InDesign page of its story takes the parent page of the story's first page master, so a reflowed page no longer falls back to the built-in running head.
- Updated dependencies [e953746]
- Updated dependencies [e953746]
- Updated dependencies [5d60d75]
- Updated dependencies [5d60d75]
- Updated dependencies [206a5b7]
- Updated dependencies [e4e7a1c]
  - @segnavia/format@0.70.0
  - @segnavia/html@0.70.0

## 0.69.12

### Patch Changes

- Updated dependencies [40512dd]
- Updated dependencies [a253ba1]
- Updated dependencies [80c496a]
- Updated dependencies [e21d52d]
- Updated dependencies [d645b68]
  - @segnavia/format@0.69.12
  - @segnavia/html@0.69.12

## 0.69.11

### Patch Changes

- Updated dependencies [10a92d3]
  - @segnavia/format@0.69.11
  - @segnavia/html@0.69.11

## 0.69.10

### Patch Changes

- Updated dependencies [922add4]
  - @segnavia/format@0.69.10
  - @segnavia/html@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [d79e477]
  - @segnavia/format@0.69.9
  - @segnavia/html@0.69.9

## 0.69.8

### Patch Changes

- Updated dependencies [6d1ad55]
  - @segnavia/format@0.69.8
  - @segnavia/html@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [61ea8d3]
  - @segnavia/format@0.69.7
  - @segnavia/html@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [8365b4c]
  - @segnavia/format@0.69.6
  - @segnavia/html@0.69.6

## 0.69.5

### Patch Changes

- Updated dependencies [d4f3a39]
  - @segnavia/format@0.69.5
  - @segnavia/html@0.69.5

## 0.69.4

### Patch Changes

- Updated dependencies [cbb9ea6]
  - @segnavia/html@0.69.4
  - @segnavia/format@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [bcc2fc2]
  - @segnavia/format@0.69.3
  - @segnavia/html@0.69.3

## 0.69.2

### Patch Changes

- Updated dependencies [a995765]
  - @segnavia/format@0.69.2
  - @segnavia/html@0.69.2

## 0.69.1

### Patch Changes

- Updated dependencies [c36b9bf]
  - @segnavia/format@0.69.1
  - @segnavia/html@0.69.1

## 0.69.0

### Patch Changes

- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/format@0.69.0
  - @segnavia/html@0.69.0

## 0.68.1

### Patch Changes

- Updated dependencies [f47e7e6]
- Updated dependencies [0e93ad6]
  - @segnavia/format@0.68.1
  - @segnavia/html@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [b476cba]
- Updated dependencies [e72e60e]
  - @segnavia/format@0.68.0
  - @segnavia/html@0.68.0

## 0.67.4

### Patch Changes

- Updated dependencies [513cb3d]
  - @segnavia/format@0.67.4
  - @segnavia/html@0.67.4

## 0.67.3

### Patch Changes

- Updated dependencies [edcebbf]
  - @segnavia/format@0.67.3
  - @segnavia/html@0.67.3

## 0.67.2

### Patch Changes

- Updated dependencies [24e5fec]
  - @segnavia/format@0.67.2
  - @segnavia/html@0.67.2

## 0.67.1

### Patch Changes

- Updated dependencies [e53ae78]
- Updated dependencies [21a2093]
  - @segnavia/format@0.67.1
  - @segnavia/html@0.67.1

## 0.67.0

### Patch Changes

- Updated dependencies [13091cb]
  - @segnavia/format@0.67.0
  - @segnavia/html@0.67.0

## 0.66.10

### Patch Changes

- Updated dependencies [5e05523]
  - @segnavia/format@0.66.10
  - @segnavia/html@0.66.10

## 0.66.9

### Patch Changes

- Updated dependencies [054a30d]
  - @segnavia/html@0.66.9
  - @segnavia/format@0.66.9

## 0.66.8

### Patch Changes

- @segnavia/format@0.66.8
- @segnavia/html@0.66.8

## 0.66.7

### Patch Changes

- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/format@0.66.7
  - @segnavia/html@0.66.7

## 0.66.6

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.66.6
  - @segnavia/html@0.66.6

## 0.66.5

### Patch Changes

- Updated dependencies [7d3c2e7]
  - @segnavia/format@0.66.5
  - @segnavia/html@0.66.5

## 0.66.4

### Patch Changes

- Updated dependencies [b905809]
- Updated dependencies [5c4c66e]
- Updated dependencies [6d23b7c]
  - @segnavia/format@0.66.4
  - @segnavia/html@0.66.4

## 0.66.3

### Patch Changes

- Updated dependencies [98f17d6]
  - @segnavia/format@0.66.3
  - @segnavia/html@0.66.3

## 0.66.2

### Patch Changes

- Updated dependencies [b4ae229]
- Updated dependencies [721b5b2]
  - @segnavia/format@0.66.2
  - @segnavia/html@0.66.2

## 0.66.1

### Patch Changes

- Updated dependencies [1538e86]
  - @segnavia/format@0.66.1
  - @segnavia/html@0.66.1

## 0.66.0

### Patch Changes

- Updated dependencies
  - @segnavia/format@0.66.0
  - @segnavia/html@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/format@0.65.0
  - @segnavia/html@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [678a1f7]
- Updated dependencies [040b063]
  - @segnavia/format@0.64.0
  - @segnavia/html@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [d69f1c9]
  - @segnavia/html@0.63.0
  - @segnavia/format@0.63.0

## 0.62.0

### Patch Changes

- Updated dependencies [346ffe1]
- Updated dependencies [30046ed]
  - @segnavia/format@0.62.0
  - @segnavia/html@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [7b6b2d8]
- Updated dependencies [14a5a68]
  - @segnavia/format@0.61.0
  - @segnavia/html@0.61.0

## 0.60.3

### Patch Changes

- @segnavia/format@0.60.3
- @segnavia/html@0.60.3

## 0.60.2

### Patch Changes

- @segnavia/format@0.60.2
- @segnavia/html@0.60.2

## 0.60.1

### Patch Changes

- Updated dependencies [6469c74]
  - @segnavia/format@0.60.1
  - @segnavia/html@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies [c0b2a1f]
  - @segnavia/format@0.60.0
  - @segnavia/html@0.60.0

## 0.59.0

### Patch Changes

- Updated dependencies [9072044]
- Updated dependencies [df08514]
- Updated dependencies [2df9821]
- Updated dependencies [4551106]
  - @segnavia/html@0.59.0
  - @segnavia/format@0.59.0

## 0.58.0

### Patch Changes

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

## 0.57.0

### Minor Changes

- 31c2def: Add paragraph composer, word-spacing, and hyphenation style properties with CSS compilation, reading, and IDML import support.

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
- Updated dependencies [689c6aa]
- Updated dependencies [4417f9e]
- Updated dependencies [dac1f50]
- Updated dependencies [1018e31]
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
  - @segnavia/format@0.57.0
  - @segnavia/html@0.57.0

## 0.56.0

### Patch Changes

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

### Patch Changes

- Updated dependencies [9d871c5]
- Updated dependencies [4467aa3]
- Updated dependencies [49a3ef0]
- Updated dependencies [ade7a55]
  - @segnavia/format@0.55.0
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

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
- Updated dependencies [dd8cf59]
  - @segnavia/format@0.54.0
  - @segnavia/html@0.54.0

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

## 0.52.0

### Patch Changes

- Updated dependencies [719d636]
  - @segnavia/format@0.52.0
  - @segnavia/html@0.52.0

## 0.51.0

### Minor Changes

- 498edfc: Declare a document's fonts as a font manifest and report every face that is missing. `StyleSheet.fonts` is now a record keyed by font name: an app font with its `FontDeclaration` faces (`weight`, `style`, `unicodeRange`, `script: 'hebrew'`), or a local font with its fallback. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. A declared face the host does not supply is reported `unsupplied`, and one Chromium does not load is reported `unloaded`; composition continues at the fallback. Render reports through `fontLoad.report({ failures })`, and the page, paper, stage and book elements dispatch `fontfailure`. Add `matchFaces`, `rangeSample`, `fontManifestWithReferences` and `persistedFontManifestWithReferences`. Breaking: the retired `FontReference[]` form of `style.fonts` is refused, and a font the source does not know no longer refuses the render.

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
  - @segnavia/html@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [24b0cc8]
- Updated dependencies [8f84d79]
- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/html@0.50.0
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

- e126784: Mint required node and content-block ids through a host-supplied `newId` seam, preserve existing ids, and refuse duplicates across one document.

### Patch Changes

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

### Patch Changes

- Updated dependencies [ed0f315]
- Updated dependencies [e25fc69]
  - @segnavia/format@0.48.0
  - @segnavia/html@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [6ef773e]
- Updated dependencies [b9754e3]
- Updated dependencies [1b85f5e]
  - @segnavia/format@0.47.0
  - @segnavia/html@0.47.0

## 0.46.0

### Patch Changes

- @segnavia/format@0.46.0
- @segnavia/html@0.46.0

## 0.45.0

### Patch Changes

- @segnavia/format@0.45.0
- @segnavia/html@0.45.0

## 0.44.0

### Minor Changes

- 9a9988e: Add `inspectIdml` and answer-driven IDML part mapping. Imports whose source offers ambiguous structure now refuse with the open question and its candidate labels; inspect the file, choose from its previews, and pass the choice through `answers` to clear the refusal.

### Patch Changes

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

### Patch Changes

- Updated dependencies [817cfb2]
- Updated dependencies [4f77670]
  - @segnavia/html@0.43.0
  - @segnavia/format@0.43.0

## 0.42.0

### Patch Changes

- @segnavia/format@0.42.0
- @segnavia/html@0.42.0

## 0.41.0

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

### Patch Changes

- Updated dependencies [636664c]
- Updated dependencies [e008df9]
- Updated dependencies [12c57ab]
- Updated dependencies [528b896]
  - @segnavia/format@0.40.0
  - @segnavia/html@0.40.0

## 0.39.0

### Minor Changes

- 8a73551: IDML imports preserve tables as native HTML tables, including their grid structure, repeating row regions, spans, direction, and layered table and cell styles.
- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.

### Patch Changes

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

### Patch Changes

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

### Patch Changes

- Updated dependencies [b8c262d]
- Updated dependencies [bf40e80]
  - @segnavia/format@0.37.0
  - @segnavia/html@0.37.0

## 0.36.0

### Patch Changes

- @segnavia/format@0.36.0
- @segnavia/html@0.36.0

## 0.35.0

### Patch Changes

- @segnavia/format@0.35.0
- @segnavia/html@0.35.0

## 0.34.0

### Minor Changes

- 7e2f884: Compose inherited master-page furniture into imported heads and feet.
- 0bd398a: Render IDML paragraph shading colors, tints, offsets, and rounded corners.
- 8e42c2c: Render inline anchored text frames in their host stories and keep anchored-only stories out of the chapter list.

### Patch Changes

- 2710068: Derive recto-only chapter openings from the pages where imported chapters begin.
  - @segnavia/format@0.34.0
  - @segnavia/html@0.34.0

## 0.33.0

### Patch Changes

- @segnavia/format@0.33.0
- @segnavia/html@0.33.0

## 0.32.0

### Minor Changes

- 7e2829c: Import opener title blocks from polygon art, separate header stories, and host-mapped linked SVG assets.
- d58171d: Map IDML font families and faces through a synchronous host seam into Book font references and CSS.

### Patch Changes

- @segnavia/format@0.32.0
- @segnavia/html@0.32.0

## 0.31.0

### Patch Changes

- @segnavia/format@0.31.0
- @segnavia/html@0.31.0

## 0.30.0

### Minor Changes

- 9c7de65: Map applied IDML master spreads to Book parent pages with running marks and folios.

### Patch Changes

- Updated dependencies [0246112]
- Updated dependencies [677a43a]
  - @segnavia/html@0.30.0
  - @segnavia/format@0.30.0

## 0.29.0

### Minor Changes

- 0e118dc: Import story text, paragraph and character styles, columns, direction, language, and keep settings into validated books.

### Patch Changes

- @segnavia/format@0.29.0
- @segnavia/html@0.29.0

## 0.28.0

### Minor Changes

- 650da8f: Read an IDML package into a Book with document setup and one placeholder chapter per story, plus an import report.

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
