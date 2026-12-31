# @segnavia/frame

`@segnavia/frame` provides the controller, headless and styled custom elements, browser printing, and server-safe document builders for viewing and authoring documents. A host uses the entries that match its surface, from an unstyled page or deck stage to a complete player or document editor.

The deck accepts `resolveSlide` for host resolution of a slide's content and `css` for host styling.

The player and styled controls ship only behavior and geometry. Hosts own their
appearance through documented parts, geometry custom properties and state
attributes. Their stylesheet reaches captioned video through `playerCss`.

Placement-capable surfaces use `placements.resolve` to ask the host for placed assets.

Printing accepts `inline` to let the host turn a slide image path into loadable content.

`<segnavia-printed-pages>` keeps `pageCount` as the number of composed pages and
exposes the read-only `sheetCount`. When its Document declares an imposition,
the viewer presents each printed side with `part="sheet"`; imposed placements
inside it use `part="cell"`. The `page` event detail is `{ page, pageCount,
sheet, sheetCount }`, where `sheet` is the physical sheet in view. Sheet slots
are ordered front then back per physical sheet. They identify their navigable
slot with `data-slot`, physical sheet with `data-sheet`, and printed side with
`data-side`; each cell's `data-page` is the composed page it holds.
Its `pageList` property takes a saved `PageList` and makes every paper break
where that list says; a list the document can no longer follow fires `error`
naming the page.
The viewer uses its own box for windowing, navigation and page fitting when it
scrolls or its block size does not grow with its content. Otherwise all three
use the visible band of its nearest scrolling ancestor across shadow roots, or
the window.

See the [architecture guide](../../docs/architecture.md) for the full design.

## Entry points

<!-- segnavia:entries -->
| Entry point | Runtime |
|---|---|
| `@segnavia/frame` | browser |
| `@segnavia/frame/deck` | browser |
| `@segnavia/frame/deck-model` | universal |
| `@segnavia/frame/page` | browser |
| `@segnavia/frame/printed-pages` | browser |
| `@segnavia/frame/svg` | universal |
| `@segnavia/frame/timeline` | universal |
| `@segnavia/frame/bridge` | universal |
| `@segnavia/frame/diagrams` | universal |
| `@segnavia/frame/layout` | universal |
| `@segnavia/frame/image-fit` | universal |
| `@segnavia/frame/stage-layout` | universal |
| `@segnavia/frame/print-document` | universal |
| `@segnavia/frame/printed-page-document` | universal |
| `@segnavia/frame/web-page` | universal |
| `@segnavia/frame/book-document` | universal |
| `@segnavia/frame/composer` | universal |
| `@segnavia/frame/motifs` | universal |
| `@segnavia/frame/fonts` | universal |
| `@segnavia/frame/styled-elements` | universal |
| `@segnavia/frame/headless-elements` | universal |
| `@segnavia/frame/element-properties` | universal |
| `@segnavia/frame/base-style` | browser |
| `@segnavia/frame/vue` | types only |
| `@segnavia/frame/vue-types` | types only |
| `@segnavia/frame/player` | browser |
| `@segnavia/frame/controls` | browser |
| `@segnavia/frame/authoring` | browser |
| `@segnavia/frame/document-authoring` | browser |
| `@segnavia/frame/board-editing` | browser |
| `@segnavia/frame/item-settings` | browser |
| `@segnavia/frame/local-fonts` | browser |
| `@segnavia/frame/icons` | universal |
| `@segnavia/frame/browser/headless` | browser |
| `@segnavia/frame/browser/controls` | browser |
| `@segnavia/frame/browser/player` | browser |
| `@segnavia/frame/browser/player-bundle` | data |
<!-- /segnavia:entries -->
