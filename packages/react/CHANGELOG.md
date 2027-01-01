# @segnavia/react

## 0.81.0

### Patch Changes

- Updated dependencies [4d3a51c]
  - @segnavia/frame@0.81.0

## 0.80.1

### Patch Changes

- Updated dependencies [8c7df85]
  - @segnavia/frame@0.80.1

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

### Patch Changes

- Updated dependencies [3d780c1]
- Updated dependencies [b35b927]
  - @segnavia/frame@0.80.0

## 0.79.0

### Patch Changes

- Updated dependencies [567bcf2]
  - @segnavia/frame@0.79.0

## 0.78.0

### Patch Changes

- @segnavia/frame@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [a8ae4e5]
  - @segnavia/frame@0.77.0

## 0.76.0

### Patch Changes

- Updated dependencies [f517f90]
  - @segnavia/frame@0.76.0

## 0.75.0

### Patch Changes

- Updated dependencies [6bbd2f7]
  - @segnavia/frame@0.75.0

## 0.74.0

### Patch Changes

- @segnavia/frame@0.74.0

## 0.73.0

### Patch Changes

- @segnavia/frame@0.73.0

## 0.72.0

### Patch Changes

- @segnavia/frame@0.72.0

## 0.71.0

### Patch Changes

- Updated dependencies [563bfde]
  - @segnavia/frame@0.71.0

## 0.70.0

### Patch Changes

- Updated dependencies [e4e7a1c]
- Updated dependencies [45d544b]
  - @segnavia/frame@0.70.0

## 0.69.12

### Patch Changes

- Updated dependencies [40512dd]
- Updated dependencies [a253ba1]
- Updated dependencies [80c496a]
- Updated dependencies [e21d52d]
- Updated dependencies [d645b68]
  - @segnavia/frame@0.69.12

## 0.69.11

### Patch Changes

- Updated dependencies [10a92d3]
  - @segnavia/frame@0.69.11

## 0.69.10

### Patch Changes

- Updated dependencies [922add4]
  - @segnavia/frame@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [d79e477]
  - @segnavia/frame@0.69.9

## 0.69.8

### Patch Changes

- Updated dependencies [6d1ad55]
  - @segnavia/frame@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [61ea8d3]
  - @segnavia/frame@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [8365b4c]
  - @segnavia/frame@0.69.6

## 0.69.5

### Patch Changes

- Updated dependencies [d4f3a39]
  - @segnavia/frame@0.69.5

## 0.69.4

### Patch Changes

- @segnavia/frame@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [bcc2fc2]
  - @segnavia/frame@0.69.3

## 0.69.2

### Patch Changes

- Updated dependencies [a995765]
  - @segnavia/frame@0.69.2

## 0.69.1

### Patch Changes

- Updated dependencies [c36b9bf]
- Updated dependencies [c36b9bf]
  - @segnavia/frame@0.69.1

## 0.69.0

### Patch Changes

- Updated dependencies [161aa44]
- Updated dependencies [d16b615]
  - @segnavia/frame@0.69.0

## 0.68.1

### Patch Changes

- Updated dependencies [f47e7e6]
  - @segnavia/frame@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [b476cba]
  - @segnavia/frame@0.68.0

## 0.67.4

### Patch Changes

- Updated dependencies [513cb3d]
  - @segnavia/frame@0.67.4

## 0.67.3

### Patch Changes

- Updated dependencies [edcebbf]
  - @segnavia/frame@0.67.3

## 0.67.2

### Patch Changes

- Updated dependencies [24e5fec]
  - @segnavia/frame@0.67.2

## 0.67.1

### Patch Changes

- Updated dependencies [e53ae78]
  - @segnavia/frame@0.67.1

## 0.67.0

### Patch Changes

- @segnavia/frame@0.67.0

## 0.66.10

### Patch Changes

- Updated dependencies [5e05523]
  - @segnavia/frame@0.66.10

## 0.66.9

### Patch Changes

- Updated dependencies [054a30d]
  - @segnavia/frame@0.66.9

## 0.66.8

### Patch Changes

- da7ba7d: Printed Pages and its React wrapper can now follow a saved PageList through the `pageList` property. A list that cannot be applied reports the composer's refusal through the viewer's error event.
- Updated dependencies [da7ba7d]
- Updated dependencies [0ca01da]
  - @segnavia/frame@0.66.8

## 0.66.7

### Patch Changes

- Updated dependencies [3468c26]
- Updated dependencies [0df66a8]
- Updated dependencies [ec57bfb]
- Updated dependencies [fed1be8]
- Updated dependencies [3b25444]
  - @segnavia/frame@0.66.7

## 0.66.6

### Patch Changes

- Updated dependencies
  - @segnavia/frame@0.66.6

## 0.66.5

### Patch Changes

- @segnavia/frame@0.66.5

## 0.66.4

### Patch Changes

- @segnavia/frame@0.66.4

## 0.66.3

### Patch Changes

- @segnavia/frame@0.66.3

## 0.66.2

### Patch Changes

- @segnavia/frame@0.66.2

## 0.66.1

### Patch Changes

- Updated dependencies [1538e86]
  - @segnavia/frame@0.66.1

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

## 0.65.0

### Patch Changes

- Updated dependencies [8fdb207]
  - @segnavia/frame@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [678a1f7]
  - @segnavia/frame@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [50abc2a]
- Updated dependencies [d69f1c9]
  - @segnavia/frame@0.63.0

## 0.62.0

### Patch Changes

- Updated dependencies [30046ed]
  - @segnavia/frame@0.62.0

## 0.61.0

### Patch Changes

- @segnavia/frame@0.61.0

## 0.60.3

### Patch Changes

- Updated dependencies [91840d7]
  - @segnavia/frame@0.60.3

## 0.60.2

### Patch Changes

- Updated dependencies [85617c5]
  - @segnavia/frame@0.60.2

## 0.60.1

### Patch Changes

- @segnavia/frame@0.60.1

## 0.60.0

### Minor Changes

- Show a deck at a device. The stage and controller take a `device`, size the stage for it, and show the device's shot, falling back to the desktop shot when a slide has none.
- Let the viewer choose a device in the player. The player's `devices` attribute offers Desktop, Tablet and Phone through the `SegnaviaDevice` toggle; `device` selects one, the initial device follows the viewport width, and a `devicechange` event reports each change.

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies [9caf89a]
- Updated dependencies
  - @segnavia/frame@0.60.0

## 0.59.0

### Patch Changes

- Updated dependencies [2df9821]
  - @segnavia/frame@0.59.0

## 0.58.0

### Minor Changes

- 10cdfd4: Draw imposition crop and fold marks in `segnavia-paper`, using the pieces' shared press so bleed and cell placement match PDF output. Report omitted marks with a `marksomitted` event, exposed to Vue and as React `onMarksomitted`. Export the shared mark thickness from format and keep render output on that value.
- a67bb3b: Let hosts set `forms: 'refuse'` on frame surfaces, controllers and print options to omit `allow-forms` from sandboxed author frames.
- 1fb1cbd: Let hosts opt into serving library-built page, book, slide, printed-page and bridged-thumbnail documents from single-use HTTP(S) URLs so their bridges work under a strict parent Content Security Policy.

### Patch Changes

- Updated dependencies [5dae2d6]
- Updated dependencies [2f388da]
- Updated dependencies [10cdfd4]
- Updated dependencies [53efe2d]
- Updated dependencies [a67bb3b]
- Updated dependencies [1fb1cbd]
- Updated dependencies [19bac8e]
- Updated dependencies [58aa2a5]
- Updated dependencies [6e0d9ff]
- Updated dependencies [6987b12]
- Updated dependencies [cff264d]
  - @segnavia/frame@0.58.0

## 0.57.0

### Minor Changes

- 9121f04: Change preflight coverage shortfalls into the new `coverage-incomplete` check,
  reported as a warning by default and refused under `strict`. Report `status` no
  longer includes `incomplete`; hosts may turn the new check `off` in a custom
  profile.

  `boundPreflightReport` now accepts coverage units and custom bounds in one
  trailing options object; pass custom bounds as `options.bounds`.

- 54d8848: Add a slim page-only browser entry point.
  Allow page elements to use a host-supplied ID mint when parsing documents, and accept it as the React page's `newId` prop.
- a783a10: Add the headless `<segnavia-printed-pages>` windowed viewer with single and facing layouts, fitting, navigation, record mapping, reload preservation, failure reporting, and a React wrapper.
- 5274414: Give sounds a directional cover, add natural and square thumbnail fits, and provide headless image and sound viewers that share the player controls. Shared controls expose their controller as either deck or playback controller, matching what the property accepts. `@segnavia/format` exports `formatDuration`, the clock text that frame's `formatTime` now uses, and `@segnavia/frame` exports `THUMBNAIL_RATIOS`, the table of thumbnail ratios.
- ae7134d: Allow hosts to cap how far board reveals zoom in with `revealMaxZoom` or a per-call `reveal(id, { maxZoom })` override.

### Patch Changes

- Updated dependencies [f94cd2e]
- Updated dependencies [19773f8]
- Updated dependencies [6000aff]
- Updated dependencies [73d203d]
- Updated dependencies [b802e31]
- Updated dependencies [76957b8]
- Updated dependencies [4b4619a]
- Updated dependencies [df8cb9f]
- Updated dependencies [9121f04]
- Updated dependencies [65df494]
- Updated dependencies [d171860]
- Updated dependencies [28b7acb]
- Updated dependencies [d235969]
- Updated dependencies [54d8848]
- Updated dependencies [a783a10]
- Updated dependencies [689c6aa]
- Updated dependencies [1018e31]
- Updated dependencies [34abdf5]
- Updated dependencies [d0cd093]
- Updated dependencies [df2f2cd]
- Updated dependencies [74a8045]
- Updated dependencies [993ff17]
- Updated dependencies [6d22914]
- Updated dependencies [b64e791]
- Updated dependencies [fc68ebf]
- Updated dependencies [943d69d]
- Updated dependencies [8b08d16]
- Updated dependencies [5274414]
- Updated dependencies [dcb677e]
- Updated dependencies [0919a03]
- Updated dependencies [6058a2b]
- Updated dependencies [a04d05b]
- Updated dependencies [ae7134d]
- Updated dependencies [a1419bb]
- Updated dependencies [d7d637c]
  - @segnavia/frame@0.57.0

## 0.56.0

### Minor Changes

- 48d62f3: Carry a book's as-of policy into its view, resolve and fill book and paper days in browser frames, and forward as-of inputs through live board items.

  React Book and Paper bindings expose their `asof` events and React now includes the Board element binding.

- 6c88cd3: Let hosts learn when a page document is drawn, and when a printed page is fully composed, through the page's `ready` event.
- ded2142: Let stages, players, thumbnails and browser deck printing take as-of inputs, bind the resolved deck or page day and report it.
- 02fd3bd: Declare every event dispatched by the page, paper, document, book, and stage elements, including paper `change` and the document slots, page, and change events, with typed Vue listeners. Breaking: a book `error` is now an `ErrorEvent`; read `event.message` or `event.error` instead of `event.detail.message`. Every element `error` now carries an `Error` in `event.error`.

  Add typed React props for report events. The five elements' `onError` callbacks now receive the native `ErrorEvent` rather than React's synthetic error event.

### Patch Changes

- Updated dependencies [fc051c9]
- Updated dependencies [2deede2]
- Updated dependencies [48d62f3]
- Updated dependencies [6c88cd3]
- Updated dependencies [ded2142]
- Updated dependencies [979581b]
- Updated dependencies [a4cf3d5]
- Updated dependencies [7f39300]
- Updated dependencies [343ce7b]
- Updated dependencies [458732b]
- Updated dependencies [3b4872d]
- Updated dependencies [2a61d34]
- Updated dependencies [0181bb3]
- Updated dependencies [02fd3bd]
- Updated dependencies [d449b60]
- Updated dependencies [401ef7c]
- Updated dependencies [592bda3]
- Updated dependencies [0aff593]
  - @segnavia/frame@0.56.0

## 0.55.0

### Patch Changes

- Updated dependencies [49a3ef0]
- Updated dependencies [ade7a55]
- Updated dependencies [73acc54]
  - @segnavia/frame@0.55.0

## 0.54.0

### Patch Changes

- Updated dependencies [24c5777]
- Updated dependencies [c2e0bbb]
- Updated dependencies [a98274d]
- Updated dependencies [9fb55dd]
- Updated dependencies [dd8cf59]
  - @segnavia/frame@0.54.0

## 0.53.0

### Minor Changes

- 370e995: Let slot values and the Fields panel use per-design overrides ahead of shared fills.
- 6b4d309: Resolve a document's as-of day once for page and document previews, browser printing, and page rendering; pass it to host content seams; and expose it to bindings, reports, and element events.
- c775264: Let hosts render every Fields panel control through keyed control renderers.

### Patch Changes

- 56bb43a: Include each package's changelog in its published tarball.
- 7cade3b: Emit each item settings fill edit before its debounced save.
- Updated dependencies [370e995]
- Updated dependencies [3d69490]
- Updated dependencies [b44a38d]
- Updated dependencies [56bb43a]
- Updated dependencies [7f5ed55]
- Updated dependencies [7cade3b]
- Updated dependencies [358b110]
- Updated dependencies [252b705]
- Updated dependencies [6b4d309]
- Updated dependencies [c202b83]
- Updated dependencies [25f56a9]
- Updated dependencies [1bd389b]
- Updated dependencies [c775264]
  - @segnavia/frame@0.53.0

## 0.52.0

### Patch Changes

- Updated dependencies [719d636]
  - @segnavia/frame@0.52.0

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

### Patch Changes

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
  - @segnavia/frame@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [8f84d79]
- Updated dependencies [6ac32e4]
- Updated dependencies [2df0afb]
  - @segnavia/frame@0.50.0

## 0.49.0

### Migrating from 0.48

See the `@segnavia/format` 0.49.0 changelog for what to change in stored documents and host calls.

### Minor Changes

- ea9421b: Pass `{ type: 'document', kind: 'deck', ... }` for decks and `{ type: 'document', kind: 'page', ... }` for screen pages. Deck and page entry points no longer accept the old `Deck` and `Page` input shapes, and `deckFromSlides` now returns a deck `Document`.

### Patch Changes

- ea9421b: Type Vue and React element properties by the values their setters accept.
- Updated dependencies [ea9421b]
- Updated dependencies [ed3c7cd]
- Updated dependencies [7c5952b]
- Updated dependencies [ea9421b]
- Updated dependencies [e126784]
- Updated dependencies [ea9421b]
- Updated dependencies [860d9d3]
- Updated dependencies [ea9421b]
- Updated dependencies [ea9421b]
  - @segnavia/frame@0.49.0

## 0.48.0

### Patch Changes

- Updated dependencies [ed0f315]
- Updated dependencies [8d1c362]
- Updated dependencies [e25fc69]
  - @segnavia/frame@0.48.0

## 0.47.0

### Patch Changes

- Updated dependencies [6ef773e]
- Updated dependencies [100d32f]
- Updated dependencies [1b85f5e]
  - @segnavia/frame@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [19d356b]
  - @segnavia/frame@0.46.0

## 0.45.0

### Minor Changes

- ae3c3e7: Let hosts scroll a page element to a markdown heading.

### Patch Changes

- Updated dependencies [ae3c3e7]
- Updated dependencies [43e786b]
- Updated dependencies [5b151b7]
  - @segnavia/frame@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [e222d0b]
- Updated dependencies [5a64fcc]
- Updated dependencies [70ceccb]
  - @segnavia/frame@0.44.0

## 0.43.0

### Minor Changes

- a039f61: Properties set on an element before its definition loads now take effect. Frame also adds the `@segnavia/frame/element-properties` entry.
- 9501964: Add typed stage frame mount and release event props.

### Patch Changes

- Updated dependencies [0a67036]
- Updated dependencies [a039f61]
- Updated dependencies [9501964]
  - @segnavia/frame@0.43.0

## 0.42.0

### Minor Changes

- 7551f97: Move the Markdown editor into the optional `@segnavia/markdown-editor` package.

  Hosts that used `@segnavia/frame/markdown-editor` install `@segnavia/markdown-editor` and its peers and import from it. `@segnavia/react/markdown-editor` keeps its path but now needs `@segnavia/markdown-editor` installed.

### Patch Changes

- Updated dependencies [7551f97]
- Updated dependencies [30ed75c]
  - @segnavia/frame@0.42.0

## 0.41.0

### Patch Changes

- Updated dependencies [c5e08f1]
- Updated dependencies [31161b0]
- Updated dependencies [ca7e3a2]
- Updated dependencies [c27abf8]
  - @segnavia/frame@0.41.0

## 0.40.1

### Patch Changes

- Publish every package at one version. The 0.40.0 publish stopped partway: `@segnavia/render` and `@segnavia/capture` 0.40.0 were never published. 0.40.1 has the same code as 0.40.0. Use 0.40.1 in place of 0.40.0.
- Updated dependencies
  - @segnavia/frame@0.40.1

## 0.40.0

### Minor Changes

- 636664c: Add full, standard, wide and numeric widths for flowing pages, with shared host overrides across browser and server surfaces.

  The `FLUID_WIDTH` format export is removed. Use `PAGE_WIDTHS` or `resolvePageWidth` instead.

  Legacy `fluid` page data now parses as `{ width: 'full', height: 'auto' }`. Existing cover digests therefore change once, so hosts should expect to redraw cached cover images once. Re-serializing a parsed legacy page writes the new shape, which older library versions cannot read.

- 528b896: Add rich Markdown editing with byte-preserving locked blocks, sanitized schema input, commands, editor state and page-matched CSS and fonts.

  Rich mode is the default.

  Markdown editor user changes now update only the live property; the `markdown` attribute remains the initial or latest host-declared value.

- 2a55d52: Add the headless markdown editor element with source editing, title sources, browser events, commands, keyboard shortcuts, and a React component.

### Patch Changes

- Updated dependencies [636664c]
- Updated dependencies [e008df9]
- Updated dependencies [528b896]
- Updated dependencies [2a55d52]
  - @segnavia/frame@0.40.0

## 0.39.0

### Minor Changes

- 35024b0: Hosts can give decks designed covers, use stable cover picture digests, and render cover images offline at an exact thumbnail width. A cover takes any sheet its print setting describes, and 160 × 100 mm when it has none. Boards and thumbnails display designed covers. Page images with a print setting are drawn at the sheet size and no longer grow to their content height.
- 9f1b83f: Hosts can use one asset resolver to place media in books, decks, and boards across browser and server output. Slot, board, and IDML adapters accept the same placement model.
- 0979253: Resolve placed media in page and book HTML through one host seam: an `img` with `data-segnavia-media` is resolved through the `placements: { resolve, report? }` option on page, paper, document, book, thumbnail and board elements, browser `printPages` and the page and book render options. `@segnavia/format` exports `FLUID_WIDTH`, the viewport width of a fluid page.

### Patch Changes

- Updated dependencies [35024b0]
- Updated dependencies [f8ab208]
- Updated dependencies [9f1b83f]
- Updated dependencies [2341d56]
- Updated dependencies [50e14d4]
- Updated dependencies [0979253]
- Updated dependencies [dd46281]
  - @segnavia/frame@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [b8569dc]
- Updated dependencies [afb281b]
- Updated dependencies [ac8c6e1]
- Updated dependencies
- Updated dependencies [fdd794a]
- Updated dependencies [3d703f5]
- Updated dependencies [c3c0505]
- Updated dependencies [4824f85]
- Updated dependencies [e44df2c]
  - @segnavia/frame@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies
- Updated dependencies [cb5669b]
  - @segnavia/frame@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [042a9fb]
- Updated dependencies [229288f]
- Updated dependencies [6a625f8]
  - @segnavia/frame@0.36.0

## 0.35.0

### Patch Changes

- Updated dependencies [d4b912b]
- Updated dependencies [d7f664c]
- Updated dependencies [1009802]
  - @segnavia/frame@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [64125e7]
- Updated dependencies [99902dc]
- Updated dependencies [a99558e]
  - @segnavia/frame@0.34.0

## 0.33.0

### Patch Changes

- 87881d0: Let a host give each page frame its own accessible name with `label`.
- Updated dependencies [87881d0]
  - @segnavia/frame@0.33.0

## 0.32.0

### Patch Changes

- 95b63be: Let a fluid page take a host-sized box and scroll inside its own frame with `bounded`.
- Updated dependencies [95b63be]
  - @segnavia/frame@0.32.0

## 0.31.0

### Patch Changes

- Updated dependencies [d84b337]
- Updated dependencies [ed79d4a]
  - @segnavia/frame@0.31.0

## 0.30.0

### Patch Changes

- Updated dependencies [0246112]
  - @segnavia/frame@0.30.0

## 0.29.0

### Patch Changes

- @segnavia/frame@0.29.0

## 0.28.0

### Patch Changes

- Updated dependencies [48493cf]
- Updated dependencies [7a398eb]
- Updated dependencies [492e956]
- Updated dependencies [0566139]
- Updated dependencies [ab06b35]
- Updated dependencies [52ba024]
- Updated dependencies [ca43ac9]
- Updated dependencies [f491698]
  - @segnavia/frame@0.28.0

## 0.27.0

### Minor Changes

- efb84cb: Let a page and a motif name app and local fonts. The host supplies app faces through FontSource; a browser helper reads local fonts. Preview, print and server PDF embed the same data: faces for app fonts. A server PDF shows the declared fallback for a local font until server local fonts exist.

### Patch Changes

- Updated dependencies [add7c29]
- Updated dependencies [be667fe]
- Updated dependencies [eadae7c]
- Updated dependencies [f98d1bd]
- Updated dependencies [efb84cb]
- Updated dependencies [bc3b86c]
  - @segnavia/frame@0.27.0

## 0.26.0

### Patch Changes

- @segnavia/frame@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [8aa5beb]
  - @segnavia/frame@0.25.0

## 0.24.0

### Minor Changes

- 7fb9876: Open host-placed item settings from authoring rails and expose current slide settings as an item-settings section.

### Patch Changes

- Updated dependencies [5303c90]
- Updated dependencies [7fb9876]
- Updated dependencies [5303c90]
- Updated dependencies [dfbfc4e]
  - @segnavia/frame@0.24.0

## 0.23.0

### Minor Changes

- b8d700b: Add measured per-slot overflow policies and refuse printing when configured text does not fit.
- 2826705: Add host data sources as a second slot fill layer with per-value hand overrides.
- c47e666: Add a standalone item settings element with a Fields section, fill switcher, and host-owned fill authoring.
- 20456e8: Add QR slots, refuse print and server output with unfilled required slots, and collapse unfilled optional slot elements.

### Patch Changes

- Updated dependencies [b8d700b]
- Updated dependencies [2826705]
- Updated dependencies [c47e666]
- Updated dependencies [8a6826c]
- Updated dependencies [20456e8]
- Updated dependencies [68757a0]
  - @segnavia/frame@0.23.0

## 0.22.0

### Minor Changes

- 20cdad3: Declare reusable item slots and fill them consistently in viewers, thumbnails, browser print, and server renders.

### Patch Changes

- Updated dependencies [20cdad3]
  - @segnavia/frame@0.22.0

## 0.21.0

### Minor Changes

- 2c84e8c: Add optional page identities and a document authoring rail with optimistic drag and keyboard reordering.
- 77ae491: Add translatable named-paper metadata, bounded custom paper validation, stored print-setting schemas, and a paper picker with a React wrapper.

### Patch Changes

- Updated dependencies [2c84e8c]
- Updated dependencies [77ae491]
  - @segnavia/frame@0.21.0

## 0.20.0

### Minor Changes

- 1f9f4c6: Show ordered page documents on responsive, lazily mounted paper sheets; draw a
  page thumbnail at its paper aspect ratio; measure page backgrounds through the
  browser print pipeline; and expose React wrappers for pages, papers, and documents.

### Patch Changes

- Updated dependencies [1f9f4c6]
  - @segnavia/frame@0.20.0

## 0.19.0

### Minor Changes

- 0f1cf64: Let authors choose or reset an animated HTML slide's print moment from a Slide settings list with a live frame scrubber.

### Patch Changes

- Updated dependencies [0f1cf64]
  - @segnavia/frame@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [02c3457]
  - @segnavia/frame@0.18.0

## 0.17.0

### Minor Changes

- ed1d7f1: Rename `step` playback to `segmented`; `step` still parses. Show the deck's time in both playback modes, hide Play on a deck nothing can play, hide host actions while presenting, keep the stage shadow inside the player, fade the rail's scrolled edges, use the closed-caption icon, and label the notes field "Notes".

### Patch Changes

- Updated dependencies [ed1d7f1]
  - @segnavia/frame@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [3c52b32]
  - @segnavia/frame@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [784441c]
  - @segnavia/frame@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [f67a5db]
- Updated dependencies [aea4e97]
  - @segnavia/frame@0.14.0

## 0.13.0

### Patch Changes

- 9a36631: Give each `segnavia-*` React intrinsic its own tag literal, so a host `ElementType` still typechecks as JSX and each tag exposes only its own props.
- Updated dependencies [44ebc49]
- Updated dependencies [c70aceb]
  - @segnavia/frame@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [01fe469]
- Updated dependencies [3632f54]
  - @segnavia/frame@0.12.0

## 0.11.0

### Minor Changes

- c6afc85: A slide thumbnail takes the host stylesheet through `css`, as the stage does, so a cover is drawn the way the slide is shown in the player.

### Patch Changes

- Updated dependencies [5332823]
- Updated dependencies [88a3de9]
- Updated dependencies [c6afc85]
  - @segnavia/frame@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [c7cd26b]
  - @segnavia/frame@0.10.0

## 0.9.1

### Patch Changes

- @segnavia/frame@0.9.1

## 0.9.0

### Minor Changes

- c495b99: Flush pending authoring notes on detach and adopt settled notes from reloaded decks.

  React authoring cleanup now preserves pending notes when its player unmounts.

### Patch Changes

- Updated dependencies [c495b99]
- Updated dependencies [6e2b2dc]
- Updated dependencies [82b0071]
  - @segnavia/frame@0.9.0

## 0.8.0

### Minor Changes

- 26b6621: Add a script-refusing, viewport-lazy slide thumbnail element for deck covers, with a matching React component.

### Patch Changes

- Updated dependencies [20bd5e6]
- Updated dependencies [26b6621]
- Updated dependencies [591c819]
  - @segnavia/frame@0.8.0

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

## 0.6.0

### Patch Changes

- Updated dependencies
  - @segnavia/frame@0.6.0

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
  - @segnavia/frame@0.5.0
