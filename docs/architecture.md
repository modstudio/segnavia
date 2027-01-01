# Architecture

## Packages

```
format  ◄── html          (universal: browser and server)
  ▲       ▲
  └── idml ┘              (universal: IDML package import)
  ▲
  ├── layout              (universal: pure page planning, embeddable as frame script; html and frame import it)
  ├── frame ◄── diagrams  (browser; diagrams is optional and its payload is server-safe)
  │     ▲  ▲
  │     │  ├── markdown-editor (browser; optional editor engines are required peers)
  │     │  └── html-editor     (browser; also imports html; Tiptap is a required peer)
  │     └───── react      (browser adapter; React is a peer dependency here only; its markdown-editor subpath needs markdown-editor)
  │     ▲
  │     ├── render        (server: host-supplied playwright-core and Chromium, pdf-lib, qpdf-wasm)
  │     │     ▲
  │     └─────┴── capture (server: flows, shots, annotations)
  └── voice               (server: providers, cache)
```

The types-only Vue opt-ins live in `frame` and `markdown-editor`; Vue itself is supplied by the consumer.
Every published package includes its `CHANGELOG.md` alongside its built distribution and license.

| Package entry | What it provides |
|---|---|
| `@segnavia/frame/element-properties` | Server-safe `ELEMENT_PROPERTIES`: each element's tag, host-set properties and every DOM event name it dispatches; and `upgradeProperties`, which applies properties set before an element's definition loaded. Generated property accessors take an explicit change callback when their owner needs notification. Adapters map those event names to their own prop conventions, React owns its typed `on…` maps, and the Vue opt-ins derive their typed props and events from the same descriptors. The page, paper, document, book and stage elements report a failure as a non-bubbling `error` `ErrorEvent` whose `error` is an `Error`; the stage also reports changes to its applicable refusal through `refusalchange`. |
| `@segnavia/frame/base-style` | `ensureStyle`, which installs a named stylesheet once per document or shadow root, for browser packages that need it without importing frame's elements. |
| `@segnavia/frame/vue` | A types-only Vue 3.5+ opt-in that derives global component props and typed events for every frame descriptor: a custom event carries its typed detail, a native event such as `ErrorEvent` keeps its own class, and an event name whose type differs by element takes that element's own entry. Its JavaScript is empty and no runtime entry imports it. |
| `@segnavia/frame/vue-types` | Types-only helpers shared by both Vue opt-ins. It makes no Vue augmentation, and the packed-package check asserts that its JavaScript is empty. |
| `@segnavia/markdown-editor/vue` | The editor's types-only Vue 3.5+ global component opt-in, derived from its property and event descriptor. Its JavaScript is empty and no runtime entry imports it. |

Inside `frame` there are three layers. A host takes the first two, or all three:

| Layer | What it is | Appearance |
|---|---|---|
| `DeckController` | All behavior: slides, play, watched-time accounting, seek policy, per-slide clocks, cues, viewer settings, keys in reading direction, exact and clamped slide links in the address when a `hash` prefix opts it in, neighbor content, reload identity, and in-window presentation. Events: `change`, `slide`, `cue`, `complete`, `error`, `end`, `exit`. The `error` event is an `ErrorEvent` whose `error` is a `DeckRefusedError` or `SlideRefusedError`; a slide refusal's `index` is on that error. Its clock and scheduler can be swapped, so the gate tests it; the `clock` option receives `(slide, audio, deck)`, where `deck` is the `NarrationPacing` input that sets text narration timing. | None: it renders nothing. |
| `Playback` | The narrow play, pause, mute, seek and time seam shared by `DeckController` and the controller exposed by `<segnavia-sound>`. Its state carries derived facts each source computes, so a control reads them rather than asking what it is bound to: `timeline` (a deck's slide segments, or one segment for a sound), `playable`, `audible` (whether there is sound to mute), `reach` (how far seeking may go, 0 to 1) and `lockedFrom` (the first segment seeking may not enter). The play, mute, time and the track's continuous mode bind to it. Deck-only controls and the track's segmented mode act only when the bound controller is a `DeckController`, and do nothing for any other playback. A control's `controller` property returns whichever controller it is bound to. | None. |
| Deck viewing (`@segnavia/frame/deck`) | The slim headless entry for a host driven by `DeckController`. It defines only `<segnavia-stage>` and `<segnavia-thumbnail>`; a page thumbnail defines `<segnavia-page>` only when it constructs one. | Only the same geometry as the headless elements. |
| Page viewing (`@segnavia/frame/page`) | The slim headless page entry. It defines only `<segnavia-page>` and exports `SegnaviaPage`, `createPageElement`, `HEADLESS_ELEMENTS`, `SELECTION_REPLY_MS` and the types for its host-set properties. | Only the same geometry as the headless elements. |
| `<segnavia-stage>`, `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-book>` | Light DOM elements that show one slide, one page, one paper of imposed pages, or one book in sandboxed frames. A stage scales to its box or the available window, can keep its neighboring slides mounted, and takes `anchors`, `asOf` and `moment` for its deck day. A flowing page has a full, named or numeric width and grows to its content. A page also shows a printed Document as composed papers in one scrolling column; after composition the library sets inline `block-size` on the frame's `html` and `body` to the sum of the papers' heights and inline `height` on `<segnavia-page>` to the reported height, so these declarations override host CSS unless it uses `!important`. Composed papers keep the host-sized box before that report, after a compose failure, or when `bounded` is set. They ignore the page size and named widths, and slots, selection reading and heading scrolling are refused for them. Only a full page takes the host-sized element box and scrolls inside its frame when its `bounded` boolean attribute or property is set; named and numeric flowing pages, like fixed pages, ignore `bounded`. The page element clips and never scrolls. Legacy `fluid` page data reads as full. A host names the page frame with `label`. The page's `ready` event fires once per shown document after it is drawn, and for a printed page after the last page is composed; a superseded or failed document, a document that slot filling replaces, and a document shown with `showUrl`, fires none. `page.scrollToHeading(id, options)` accepts the ids returned by `markdownOutline(page.body)`, scrolls the frame document as far as it can, then prepends a zero-size marker carrying its own geometry to scroll the page element's ancestors by the remaining scaled sheet offset. It resolves false when the heading is absent; `--segnavia-heading-scroll-margin` offsets the host scroll for sticky chrome. Image and shot content chooses `contain`, `cover`, `width` or annotation-aware `focus` fit, with a slide setting overriding the deck default. A book is continuous by default. Paginated books use reflected `layout="pages"` by default or `layout="flow"`, keep the top reading position when that layout changes, and use direction-aware two-page spreads with `spread` in pages layout. Continuous books ignore `layout`. | Only geometry, in `BASE_CSS`, every rule inside `:where()` with zero specificity. Colors are custom properties with plain defaults. |
| `<segnavia-image>`, `<segnavia-sound>` | Headless media viewers. An image takes a parsed `media` value and `src` and keeps the media's own extent. A sound takes a parsed `sound` value and `src`, owns an audio element with `preload="none"`, and exposes its `Playback` as `controller` for the existing styled controls. | Only geometry in `BASE_CSS`; no color. |
| `<segnavia-track>` | One slider and one tab stop for deck progress in both modes. Continuous mode measures milliseconds; segmented mode measures slides and announces the current slide's number and title. In segmented mode, inline-end, Up and Page Down move to the next slide; inline-start, Down and Page Up move to the previous slide; Left and Right follow the deck direction; Home moves to the first slide; and End moves to the furthest allowed slide. Locked segments remain a navigation fact, not a disabled control. The pointer-clickable segment buttons are hidden from the accessibility tree and sit in the track's shadow root, so a window key handler sees the event target retargeted to the `<segnavia-track>` host. | Its own segmented track and progress appearance. |
| Styled components (`@segnavia/frame/controls`) | `<segnavia-play>`, `<segnavia-step>`, `<segnavia-track>`, `<segnavia-counter>`, `<segnavia-time>`, `<segnavia-mute>`, `<segnavia-captions>`, `<segnavia-caption>`, `<segnavia-notes>`, `<segnavia-refusal>`, `<segnavia-fullscreen>`, `<segnavia-device>` and `<segnavia-paper-picker>`: each a behavior and geometry piece. Player controls connect by `for`, `controller` or the nearest ancestor. The device control is a roving-tabindex radio group over its `devices`, emits `change`, and takes all its words from `PlayerLabels`. The refusal component shows its `refusal` message and is hidden when that property is null. The paper picker owns no storage; its `value` is a print setting and it emits `change` for the host to persist. | None. Hosts paint documented parts and states; focus and insertion feedback use `currentColor`. |
| `<segnavia-item-settings>` (`@segnavia/frame/item-settings`) | A standalone panel of named sections that a host places anywhere. `addSection({ id, label, render(container, context) })` adds a section and returns a disposer. The built-in Fields section appears when the element has slot declarations: a fill switcher, one input per declared type, per-design and source overrides, and live warnings and every slot's reported state from `SlotReport`. `slideSettingsSection(authoring)` supplies the current deck slide's settings as a host-added Slide section. `attachItemSettings` wires host writes. | Geometry only, in `:where()`. Colors, type sizes and weight, gap scale, control size and padding, focus ring, and the controls' corner radius are `--segnavia-*` custom properties with plain defaults. |
| `<segnavia-player>` (`@segnavia/frame/player`) | The appearance-free player layout: a two-row control bar around a stage, with time, notes, captions, sound, presentation, translatable labels and host chrome slots. It forwards `anchors`, `asOf` and `moment` to its stage. `playback` and `captions` override the deck; `presentation` is `window` by default, or `native` or `off`. Its default `fit="contain"` keeps the whole player in the visible viewport when possible; `fit="width"` sizes from its inline space alone and `fit="height"` fits the stage inside a host-provided definite height. `controls="below"` keeps caption and controls after the slide; `controls="overlay"` places them over it. Presentation always keeps its existing height-fitted layout. | Behavior and geometry only. The host paints its documented parts and supplies the same CSS as `playerCss` for captioned video. |

### Styled element parts

These parts are public styling API. A part with state carries a second name
formed from its base name and the state it mirrors, whether an ARIA attribute,
a data attribute or a class. The `styled-parts` gate check keeps this table
aligned with the parts declared and exported by every styled element.

<!-- styled-parts:start -->
| Element | Parts |
| --- | --- |
| `segnavia-player` | `actions`, `bar`, `body`, `caption`, `caption-line`, `captions-button`, `counter`, `device-desktop`, `device-group`, `device-option`, `device-option-checked`, `device-phone`, `device-tablet`, `mute-button`, `next-button`, `notes`, `notes-action`, `notes-button`, `notes-button-pressed`, `notes-editor`, `notes-label`, `notes-panel`, `notes-status`, `play-button`, `player`, `presentation-button`, `previous-button`, `print-mark`, `rail`, `rail-more-after`, `rail-more-before`, `refusal`, `refusal-heading`, `refusal-message`, `refusal-panel`, `screen`, `segment`, `segment-continuous`, `segment-fill`, `segment-fill-current`, `segment-fill-done`, `segment-locked`, `slide-menu-button`, `slide-settings-action`, `slide-settings-action-done`, `slide-settings-button`, `slide-settings-item`, `slide-settings-list`, `slide-settings-output`, `slide-settings-panel`, `slide-settings-text`, `slide-settings-title`, `sound-bar`, `sound-mute-button`, `sound-play-button`, `sound-segment`, `sound-segment-continuous`, `sound-segment-fill`, `sound-segment-fill-current`, `sound-segment-fill-done`, `sound-segment-locked`, `sound-time`, `sound-track`, `stage`, `step-button`, `thumbnail`, `thumbnail-current`, `thumbnail-insert-after`, `thumbnail-insert-before`, `thumbnail-number`, `thumbnail-preview`, `thumbnail-preview-current`, `time`, `time-separator`, `track`, `word`, `word-current`, `word-spoken` |
| `segnavia-refusal` | `heading`, `message`, `panel` |
| `segnavia-play` | `button` |
| `segnavia-step` | `button`, `step-button`, `wrapper` |
| `segnavia-counter` | `count` |
| `segnavia-fullscreen` | `button` |
| `segnavia-track` | `segment`, `segment-continuous`, `segment-fill`, `segment-fill-current`, `segment-fill-done`, `segment-locked`, `track` |
| `segnavia-rail` | `print-mark`, `rail`, `rail-more-after`, `rail-more-before`, `slide-menu-button`, `slide-settings-action`, `slide-settings-action-done`, `slide-settings-button`, `slide-settings-item`, `slide-settings-list`, `slide-settings-output`, `slide-settings-panel`, `slide-settings-text`, `slide-settings-title`, `thumbnail`, `thumbnail-current`, `thumbnail-insert-after`, `thumbnail-insert-before`, `thumbnail-number`, `thumbnail-preview`, `thumbnail-preview-current` |
| `segnavia-time` | `time` |
| `segnavia-mute` | `button` |
| `segnavia-captions` | `button` |
| `segnavia-caption` | `caption`, `caption-line`, `word`, `word-current`, `word-spoken` |
| `segnavia-notes` | `heading`, `notes` |
| `segnavia-device` | `device-desktop`, `device-group`, `device-option`, `device-option-checked`, `device-phone`, `device-tablet` |
| `segnavia-paper-picker` | `orientation-group`, `orientation-option`, `orientation-option-pressed`, `picker`, `picker-label`, `picker-legend`, `size-option` |
<!-- styled-parts:end -->

`unstyled` on the stage, page or paper drops even the geometry, for a host that lays them out itself.

### Standalone media

A resolved sound placement is a library-owned button carrying a short handle,
not the sound URL. It shows the same face as `soundCover`, built by `soundFace`.
Only a surface that can play a sound draws the button: page, stage and board
resolution carry a handle map, and markup-only resolution, such as a book's,
keeps the missing-placement placeholder for a sound answer. Each page, stage or
board numbers its own sounds in surface
order, so `placement` in every sound event is a per-surface decimal handle no
longer than 256 characters, never a document id. The frame bridge reports that
handle as one bounded `segnavia:sound-play` message. The page or stage that owns
the frame resolves the handle; a board resolves it directly. Each raises a
bubbling, composed, cancelable `segnavia-sound-play` event with
`{ sound, src, placement }`. Unknown handles and messages from any other frame
are dropped. A host outside the player handles that event and plays
the detail in its own `<segnavia-sound>` with styled controls. The player does
the same internally; its sound and deck playback pause each other, its
sound controls exist only while the placed sound is playing, and the sound stops
when the reader leaves the slide it was started from. Headless elements
add no media controls or appearance.

### Followed links

A frame's sandbox lets a plain link replace the frame's own document and stops
`_blank` and `_top` from doing anything. A host that sets `followLinks` to a
`LinkPolicy` takes the click instead: the frame stays on its page, and the
element raises a bubbling, composed `segnavia-link-follow` event with
`{ href }`. The library never opens the address; the host decides what
following means. Page, book, printed pages, paper, stage, player and board take
the option. A thumbnail never reports, on its own or inside a board. A board's
shield covers its live items so that a pointer moves and selects them, so a
link there is followed from the keyboard and not by a pointer click.

Only a frame that refuses author scripts reports. Its bridge cancels a plain
primary click, or the same from the keyboard, on a link the sanitizer keeps an
address on: `a`, `area` and SVG `a`, whatever their `target` or `download`. It
sends the address as written in one bounded
`segnavia:link-follow` message. A fragment link still moves within the document,
and a modified or already cancelled click keeps its own behavior. An address
over 2048 characters is cancelled and not sent. Two cases follow from what a click reveals. A document
that reports links opens its closed shadow roots, because a click inside one
hides the link. A click on an SVG `use` whose drawing only contains links is
cancelled and not sent, because it does not say which link was chosen.

Links are reported only by a document that holds a document token
([Trusting a frame's messages](#trusting-a-frames-messages)), so a scripted
frame, a frame showing a host's own URL and a document that replaced the
library's never raise the event.

The element that owns the frame judges the address with its policy through
`linkResolver`, the same decision the sanitizer makes. The event's `href` is the
address as that policy read it. Relative and refused addresses raise nothing, so
a host resolves its own relative links before it shows the content.

Setting or clearing the option rebuilds the frames it applies to, except a page
showing a host's own URL; changing the policy applies to the next click without
a reload. The policy's iterables are read once, when it is set, and the property
returns that copy. A stage uses its own policy, or else its
controller's. A visible printed page keeps reporting while its replacement is
composed.

### Trusting a frame's messages

A host element takes a message only from its own frame's window
(`event.source`). The window alone is not enough for a document that refuses
author scripts: a refresh in its own HTML can still replace it with an outside
document, which runs scripts in the same window and could send any message the
bridge sends.

So each such document the library writes into a live frame carries a token of
128 random bits, fresh for that document. The bridge holds it in its own
closure, ahead of anything the author wrote, and adds it to every message. The
element remembers, for each `iframe`, the token of the document it last wrote
there, from the moment `srcdoc` or `src` is set. It ignores a message without
exactly that token, and removes the token before reading the rest. This is
always on and needs nothing from a host. `serveFrame` receives the token only
inside the exact bytes it serves.

A document that runs author scripts never receives a token, because its author
could read it. It, a frame showing a host's own URL and a document built for
printing or rendering are trusted by their window alone. A composer script runs
outside the bridge's closure, so it hands its preflight report and the reader's
place to the bridge through an event inside the document, and the bridge sends
them.

Hosts read watched progress from `DeckController.state.watched` and the
controller's `change` and `complete` events; this works directly from custom
elements and does not require React. `seek: 'furthest'` is an optional client
navigation policy, and ordered host navigation guards can refuse an allowed
target. A load may start from a saved `WatchedSeed`, keyed by slide id. For a
timed slide, `watchedThrough` supplies its full duration, otherwise supplied
spans are clamped and merged; `reached` alone restarts that slide at zero. For
an untimed slide, either `reached` or `watchedThrough` marks it shown, and spans
have no meaning. `watchedThrough` takes precedence over spans. Entries whose
slide ids are absent from the loaded edition are dropped rather than applied by
position. The seed carries watched facts only, never a completion threshold:
the loaded deck's `completeAt` computes completion and reach is derived from the
facts. Under `seek: 'furthest'`, a host-initiated load carrying a seed opens at
that reach even when it replaces another deck; a hash-selected slide takes
precedence. An edition replay instead keeps the currently shown slide by
identity while replaying the seed facts. A seed already meeting that threshold emits `complete` once, after the
first `change` for the load. `watched`, `complete`, and `share` are client reports, not proof: a
host that gates anything on them verifies the report on its server.

Seed identity depends on stored slide ids. Parsing content without stored ids
mints new random ids, so a later seed cannot match and its entries are dropped.
A deck the player or stage loads with a root id is the exception: its missing
ids are minted with `deterministicNewId`, so reloading equal content keeps them.
Elsewhere, hosts persist parsed ids with the content or parse with
`deterministicNewId` when they need reproducible ids.

Slide HTML remains in a sandbox without same-origin authority. By default, a
host content security policy must allow the inline nonce-bearing bridge script
inherited by the slide's `srcdoc`; a host `script-src 'self'` policy without
`unsafe-inline` renders the slide but blocks that bridge. A host that cannot
admit the bridge uses `serveFrame` to return an HTTP(S) URL for the exact
library-built document. It serves those bytes once, or for a short time, as
`text/html`, with no CSP response header or exactly the supplied `policy`, and
must not cache one response across loads because each document has a fresh
nonce. Multiple policies are joined with `, `, the HTTP syntax for independently
enforced policies. The seam may be called for a write superseded before its URL
is loaded, so the host must expire unfetched documents. The parent policy's
`frame-src` must admit the returned URL. The frame
keeps its sandbox without `allow-same-origin`, its own policy, its bridge, and
the same trust in its messages. For `scripts: 'sandboxed'`, however, `script-src 'self'`
binds to the serving origin instead of the opaque `srcdoc` origin. That origin
must serve no unintended executable content; a dedicated frame origin is
recommended. Narration from the host
loads when `media-src` allows its origin (for example, `media-src 'self'` for
same-origin audio). The frame's own policy still limits execution to its bridge.

### Web page documents

`webPageDocument(page, options)`, from the server-safe entry
`@segnavia/frame/web-page`, builds a page as a complete document that a host
serves at the page's own public address, with no frame. It takes an `HtmlPage`
that is already filled and has its motifs expanded, and returns
`{ html, policy }`.

The host must send `policy` as the `Content-Security-Policy` header. The
document repeats the policy in a meta element, except for its `sandbox
allow-popups allow-popups-to-escape-sandbox` directive, which browsers honor
only in a header. That directive gives the document an opaque origin, so it
cannot read the cookies or storage of the site that serves it. Links still open
in the same tab or a new one, and their targets keep their own origin. A link
followed from the page carries `SameSite=Lax` cookies to its target and
withholds `SameSite=Strict` ones.

The document holds no script: author scripts are refused and there is no
bridge. The body passes through `sanitize` with the required `links` policy, so
a link outside it loses its address, and form controls are removed. Data font
faces already in the prepared page are kept, as a frame keeps them; a host that
refuses them does so where it cleans the author's HTML. Placed
sounds, layout providers and slot fitting depend on scripts and do nothing
here. A page's `size` belongs to the element that shows it; a host that wants a
centered measure sets it in `css`.

`head` supplies the title, description, canonical address, icon and sharing
picture. The Open Graph tags repeat those same values, the viewport tag is
always written, and the author's own `meta` elements are dropped so they cannot
compete. Language and direction come from the page. A refusal has the code
`web-page` and names the page field or option as its subject: a page that runs
scripts, a printed page, unfilled slots, a canonical or sharing address that is
not absolute http(s), or an icon the policy would block.

`architecture.ts` declares each package's runtime and imports, and
`bun run check` enforces it. Its `bundles` list records build-only imports that
are inlined into published output and therefore belong only in devDependencies.
Its `testImports` list records devDependencies that only `*.test.ts` and
`*.test-helper.ts` modules may import.
The gate also runs `checkVueDependencies`: no
package manifest may name Vue in a dependency field, because consumers supply
it for the types-only opt-ins. `format`, `html` and `idml` run anywhere. `idml`
accepts package bytes, refuses unsupported ZIP forms and bounded-resource
violations, and returns a validated book-kind `Document` plus an import report.
Body stories become sections in its body division. Every named paragraph and
character style, used or not, becomes a text style in
`Document.style.textStyles`, linked to its named parent by `basedOn`, and the
paragraphs and runs that apply it carry its `segnavia-style-<name>` class. The
name is a slug of the style's full group path; paragraph and character styles
share one namespace, and a later collision in file order takes a numeric
suffix. A text style holds the properties its IDML style sets itself. What a
text style cannot say stays in `Document.style.css` under the same class, with
inherited declarations included because CSS classes do not follow `basedOn`. A
property also stays CSS where a descendant declares none, which `basedOn`
cannot express, or where an inheriting descendant resolves it to a different
value, as alignment does across directions. IDML's own `$ID/` styles are the
base rather than text styles: a style with no named parent takes their
properties as its own, and one applied directly is an `idml-*` class in
`Document.style.css`, as local overrides are. An unused style asks the host for
no font and adds nothing to the report. A `basedOn` that names no style of its
kind or closes a cycle is dropped, and a chain over eight links is cut where it
exceeds them, the cut style taking what it inherited. Physical indents and
alignment are resolved to logical properties by each paragraph's direction.
Paragraph shading and borders become the text style's `shading`, `border`,
`padding` and `boxWidth`. A colour and its tint are mixed into one hex colour.
Padding is each side's offset plus the indent on that side, written once where
the four agree; a border as wide as its text leaves the indent out. The matching margins stay CSS and are reduced by the offsets,
so the offsets do not move the text. A border's width counts in the box, as CSS
borders do. `border` holds one width and one radius: differing side widths stay
CSS whole, and differing corner radii stay CSS beside a `border` with no
radius. Shading without a border keeps its radius in CSS, since a text style
has a radius only on a border. A border as wide as its text is `boxWidth:
text`, and InDesign draws it round the text, so its indents go to CSS: the
paragraph's alignment leaves one margin, the indent less the outward offset, a
width limit holds the other side, and a centred box whose sides differ is
shifted. Its paragraphs state their `dir`. Where a paragraph is both
shaded and bordered, the shading gives the box its edge and a border offset,
radius or width setting that differs is reported, as are a stroke other than
solid, its gap, end cap and join settings, unrounded corner shapes, a negative
radius, which is drawn square, and a border InDesign closes at a split.
Adjacent boxes with the same settings join, as InDesign's merging of
consecutive borders and shading does. A local override restates the box's CSS.
Joining reads the text style, so an override that changes what a boxed
paragraph paints is reported as `MergeConsecutiveParaBorders`.
Each master becomes a
parent page whose `basedOn` is the master its own master page applies, else the
spread's `BasedOn`, and none where master items are hidden. A base is emitted
even when no body page applies it, and an unknown base, a cycle or a link past
eight is dropped and reported. Parent pages merge regions by name, so a region
holds the whole chain's boxes on the applying master's margins, base boxes
beneath its own. It is omitted where the margins equal the base's and the base's
region already draws the same boxes, and is empty where the base's region must
not show. A body page with `ShowMasterItems="false"` takes a `<parent>-bare`
page with the same margins and no regions. A parent page that states no margin
of its own, as `idml-none` does, takes its base's margin through `basedOn`. One
parent rule stands for several
pages of a flowing chapter, so master and visibility are counted together, and a
page whose visibility its chosen parent does not carry is reported. A chapter
face that no InDesign page of its story takes uses the parent of the first
page's master, with master items shown.
Single-column paragraphs in a multi-column frame carry `data-columns` within
the bound `html` exports.

A file records how its author got an effect on the page, so body stories are
read for the effect. Pure recognizers run over each story's paragraphs, outside
table cells and master stories. An empty paragraph is dropped and its space
before, leading and space after are added to the next block's space before,
together with the space after of the paragraph above, because adjacent margins
collapse; a paragraph above that states no space after is given none. It stays
where no block with content follows, where a table is on either side, or where
it also starts a column, frame or page or draws shading, a border or a rule.
Consecutive paragraphs that open with a number and a space or tab, counting
from 1 or alef without a gap over two or more, become one `ol`, each `li`
keeping its paragraph's classes, direction and language, with a marker that
repeats the typed form; a broken sequence, and one in an anchored frame, stays
text. A speaker label, a repeated refrain, aligned paired phrases and a
tab-separated item row have no item yet, so they are reported and keep their
tabs; a lone ordinary tab is none of them. The report's `workarounds` names
each pattern, every location and the item it became, or `unmodeled`, and also
lists the master frames that became a folio or a running-head template.

A chapter has the title the file sets in the paragraph style the host names,
never one made from the file's internal ids. It is the plain text of the first
paragraph in that style that carries text, read from the headers its title block claims, from the
top, and then from its own flow; the paragraph stays where it is, unless its
page opens the chapter with its art, where it leaves the text. Without an
answer or such a paragraph the chapter's title is blank, and a section or part
with a blank label has no contents or outline entry.

Art on a chapter's opening page becomes its section's opener for the pages the
host names, over the heading the section title prints. The artwork is the page's
art and linked files on shown layers, in page coordinates, and its height is
that of the box around them. A lone linked file keeps the `src` of the `img` the
`asset` seam returns, or becomes a `data:` URL of its `svg`; several items are
one `data:` SVG, which holds a linked file only as data, since an image loads
nothing of its own. Art whose colour the file does not resolve is black there,
because an image inherits none. The paragraph the title was read from leaves the
claimed header or the flow, and the rest of the header text leads the chapter's
own, from the top. A page that cannot open its chapter keeps its title block,
and the report counts it under the cause: `opener:part opener` where a part
opens with the story, `opener:untitled` where the chapter has no title,
`opener:missing asset` where a linked file gives no address after sanitizing,
`opener:address not data` where an address that is not data would have to share
one image with other items, and `opener:art with no area`. Art on a hidden layer
of an asked-for page is never part of an opener and is counted under
`opener:art on a hidden layer`, whatever becomes of the page.

IDML type on a path is path text on the page where its path sits: the host
item's outline as a `<path>` with the story as one `<text><textPath>` line, as
under **Type on a path**, on a designed art page or in the title block of the
chapter that opens there (ahead of the text where the page also opens with art).
The story leaves the flow. A host item with no fill or stroke draws nothing
else. `StartBracket` and `EndBracket` are lengths in points along the path from
its first anchor; on a closed path the text runs forward from the start bracket,
a whole turn where the brackets meet, so the outline is drawn twice over for the
text to run on past the first anchor. `Justification` places the line at the
start bracket, the end bracket or midway, as sides of the line as seen, in either
direction. `TextAlignment` picks the `dominant-baseline`. The path's id comes from
the IDML `TextPath`, so it is unique in the document.

A path that cannot be drawn is reported as `TextPath:<cause>` and its story
keeps flowing as text: `page of flowing text`, `off page`, `threaded` (the story
also runs through a frame or another path), `hidden layer` (a page no
story reaches, after the body starts, that shows nothing else is not kept), `no path`, `compound path`,
`mirrored item`, `scaled item`, `brackets`, `PathEffect:<value>` other than
rainbow, `PathAlignment:<value>` other than centre on a stroked item,
`TextAlignment:<value>`, `multiple paragraphs`, and `unsupported content` (a
table, list, anchored object or forced line break, none of which one line can
hold). `missing story` names a path whose story the file does not hold, so
nothing flows for it. A path on a switched-off item (`Visible="false"`) is
reported as `TextPath:hidden`, and its story is left out of the document unless
a shown frame or path also holds it.

A flipped path is drawn the other way, from the same first anchor, with the
bracket range measured from the other end. A nonzero `PathSpacing` and a
justification a path has no side for are reported under
`unsupportedStyleProperties`, and the path is drawn without them: how the file's
spacing value maps to `letter-spacing` is not established. A path on a master page is
reported as `TextPath:master page`; like a master frame's text, its story never
flows as a chapter.

IDML sections become the book's numbering divisions. The body begins at the
first section that restarts the count in a system of higher rank than the
first section's: roman ranks below arabic, and arabic below Hebrew. The
sections before it are front matter, in the first section's system, and the
body takes the system of the section that begins it. Front matter is stated only
where the body's first page falls between chapters and parts: where one runs
across it, the document states no front-matter system and has no front division,
and the earlier sections take the body's system and are reported. Where no
chapter or page of its own is on the front pages, the document states the
front-matter system and has no front division. Where no such section exists, everything is body in the first
section's system. Every other restart is a restart on the chapter, inside a part
or not, that starts on the section's first page; a division already starts at 1.
A file with no section, or one that only continues the count, states no
numbering. The report's `sectionNumbering` lists each `section`, the name of the
`page` it starts on and a `reason`: `style` where it takes its division's system, `prefix`,
`restart` where the number is outside what the system can print, `insideChapter`
or `noChapterStart` where no chapter starts on its page, `partOpener` where only
a part's opener does, and `unknownPage` where its start page is not in the file.

IDML conditions become the document's conditions, and each condition set an
edition holding the conditions the set shows. Each layer that is hidden or does
not print (`Printable="false"`) becomes a `layer:<name>` condition, and what
follows about hidden layers holds for both. The default edition, `as-exported`,
is computed from the file and holds every condition visible when it was
exported, so no such layer's. A condition name holds no space, because a marker in HTML
lists names between spaces: each run of spaces becomes a hyphen, a collision
takes a numeric suffix, and the definition's `label` keeps the file's name.
A condition reference in the text is
percent-decoded, and the text the file wraps as hidden is read and kept like any
other. A condition set that names no condition of the file makes no edition and
is reported under `unmappedFeatures.conditionSet`. Conditional text carries its
conditions on its run, and a paragraph whose
content and closing break are all conditional carries them itself, so it leaves
no empty block; an empty conditional paragraph is kept. A chapter whose frames
are all on hidden layers carries their conditions on its section, or on its text
alone where a title block with other items, or the header text beside an
opener, leads it. Title-block items, master
furniture and anchored frames carry their own layer's condition. A condition the
file applies but does not define leaves its text shown and is reported under
`unknownConditions` with locations. The model cannot hide part of a flow, so a
story with frames on both hidden and shown layers stays shown and is reported
under `unmappedFeatures.hiddenLayerFrame`. An item switched off by itself
(`Visible="false"`, its own or a group's) is reported under
`unmappedFeatures.hiddenItem` and contributes no text and no art, whether it
sits on a page, on a master or anchored in a story. A story only such items hold
is left out of the document; one a shown frame or path also holds stays. A path
on such an item on a page is also listed as `TextPath:hidden`; on a master page
it is listed as `TextPath:master page`, like any master path. A file left with
nothing to import this way is refused as switched off. The report's `layers` lists every
layer with `visible`, `printable`, its count of page `items` and, for a hidden or
non-printing one, its `condition`. A file with no condition and no such layer
declares no conditions, editions or default edition.

IDML conversion is inspect-then-convert. `inspectIdml(bytes, answers?)` returns
plain JSON findings for pages, applied masters, sections and paragraph-style
page use, plus the still-open conversion questions. A question has an `id`, a
plain-language prompt and candidate answers computed from the file; a parts or
titles candidate previews the parts, titles and chapter counts it produces, and
a `chapterTitles` candidate, which changes no part, has no preview. The host
may answer the `parts` question with a master, paragraph style, sections, an
explicit opener-page list or `none`, then answer the dependent `titles`
question with a paragraph style, each opener's first paragraph or a title list.
The parts question always offers explicit opener pages and keeping the book flat
beside every structural candidate. Therefore any structural signal opens the
question rather than being guessed; only a file with no structural signal stays
flat without answers. The previews and conversion consume the same resolved
part model, including titles and the emitted chapter set. An unanswered question
refuses import until the host passes the answer through
`IdmlImportOptions.answers`; the refusal names the open question and its
candidate labels. Invalid answers name the facts the file actually holds.
A question marked `optional` never refuses an import: left open, the file is
mapped without it. `chapterTitles`, which names the paragraph style that titles
chapters, is one, and `openers`, which names by page the chapters that open with
their art, is another; its candidates are the pages where a chapter opens with
art, one each, and an answer naming any other page is refused. `directions`,
which names the paragraph and character styles whose text is a direction, is the
third; its candidates are the named styles the text uses, and an answer naming
any other is refused. Each named style becomes a `directionTypes` entry with
that text style, one for each kind that carries the name. Its paragraphs and
runs carry the direction role, the type and their own `dir`: a paragraph's
resolved direction, a run's declared one, else its first strong letter, else its
paragraph's. One that shows neither text nor art is left unmarked. The import
sets `directionLayout.arrangement` to `flow`, so the pages keep the file's
layout. Names alone never make a style a direction.

Tables become native `table`, `colgroup`, row-region and `td` elements. Their
named cell anchors determine the grid, so source order cannot change placement;
header and footer regions repeat through the paginator. A table nested in a cell
is reported as an unsupported `Table` and not rendered. Table, region and cell
styles are equal-specificity classes in layer order, followed by deduplicated
local override classes. Collapsed CSS borders preserve one shared edge and let
the wider stroke win; this differs from InDesign when its last-applied stroke is
narrower, but avoids visibly doubled shared strokes.
Text frames anchored inline in story text become inline-block `idml-anchored`
spans at their source position, with their nested paragraphs represented as
block-displayed spans so paragraph HTML remains valid. Anchored-only stories do
not become chapters; unsupported anchor positions and nesting beyond three
levels are reported.
For facing-page documents, `rectoOpenings` is on only when at least one emitted
chapter has a source page and every such chapter's first source page is a recto.
Chapters without a source page and claimed title-block headers are excluded, and
verso-opening chapters are named in the import report. Single-sided imports leave
it off.
Applied master spreads become mirrored parent pages. Margin text frames become
positioned boxes in a head, foot, inside or outside region, where inside is the
binding side; a corner frame goes to the head or foot, and a frame overlapping
the text area is reported. Match Character Style variables become marks,
and auto page-number characters become folios. When every applied master
shares its margins, those become the book page margins; when they differ, the
report names differences that change only the vertical margins, while a width
difference within one flow is refused, naming the masters and both widths.
On a chapter's first page, polygon groups become positioned inline SVG in a
leading title block. A separate one-page header story is claimed into that
block instead of becoming its own chapter. Linked graphic frames keep their
position and size; the synchronous `asset` seam may supply sanitized SVG for
them, but the importer never reads or fetches the linked URI. The host names
the origins that markup may use in `origins`, and the finished document is
judged against the same ones. Active host markup removed by sanitizing is
reported by URI, as is each image address it drops, with why. An unresolved art fill uses
`currentColor`, so reported artwork remains visible. A body page that no story
reaches becomes a designed section of one full-paper page, with no title, when
it has art that shows as exported, or lies before the body starts, blank or not.
The body starts where its numbering does, or, where the file marks no such
place or nothing is on or after it, on the first page a story reaches; a blank
page after that is not added. A file with no story imports where it has such
pages.
The section opens on any side, takes the page's applied master as its parent,
the bare one where master items are off, places the art where the file does, and
counts in section numbering, so art and blank pages ahead of the body make a
front division. It stands before the first chapter that starts after it, ahead
of the parts where it leads them. An unfilled shape, an unsupported shape or a
link the `asset` seam does not answer is reported and the page stays. A page
inside a flowing chapter is not added. Polygon groups, links and other
placements on any other page, including master-spread placements, are reported
rather than silently dropped.
The report names every unmapped element, style or override property, special
character, language and spot color, with locations, and lists the fonts the
styles reference. Its `styleNames` lists, for each named IDML style name, every
text style name it became, in file order, so a paragraph and a character style
sharing a name both appear. Its `styleInheritance` names, under `unknownParent`,
`cycle` or `depth`, the styles whose inheritance was repaired. Its
`unmappedFeatures` lists, by feature (`composer`,
`alternateLayout` or `objectStyle`), the names of IDML features for which the
document has no carrier; a composer is listed only when the library approximates
it. A body page that overrides master items is listed there by id, under
`masterItemOverride`. The importer's synchronous `font` seam maps each distinct
IDML family and style pair to an app or local font reference. A local answer
also declares its app-font fallback on the document; absent mappings are reported.
An unmapped font emits no `font-family`, while known weight and italic intent
from its IDML style name still apply to the inherited family.
It never resolves linked resources or reaches the network. `frame` defines
the custom elements, but its server-safe entry points are the single source
of the deck model, the frame document, the annotation drawing, fit and image-fit geometry, the
timeline and the print document. The browser uses that frame-based print layout; the
server uses its geometry while composing top-level renders.
Frame imports the universal HTML package for the one binding transform shared
by live, thumbnail and print documents.

## Document input and migration

A host writes one `Document` and sets `kind` to `deck`, `page`, `printed`,
`book` or `board`. Every public viewing, printing and rendering edge parses that
document once, refuses a kind it does not accept, and lowers the parsed value to
the pipeline's internal value. `jsonSchemas().document` is one `oneOf` host
schema keyed on `kind` and derived from the kind profiles; the former book,
page, deck and board schemas are no longer published. Dotted requirements, a
title given at the root or in metadata, child forms and cross-references are
relationships checked only by `Document.parse`.

Element properties that take a `Document` return the parsed `Document` that the
host set. Lowered values stay private. Frame's symbol-named load methods are the
in-library path for passing lowered values between elements; they are not a
host contract.

The common root fields are `type: 'document'`, `kind`, optional `id`, `metadata`,
`title`, `limits`, `settings`, `style`, `data`, `children`, and the named
definition collections. A node has a `type` and optional `id`. Node schemas are
discriminated by `type`, so a known type reports its own field errors at their
full document paths. Where a node may be one of several types (document
children, a command's node), a missing or unknown type is refused with the
received value and the stable list of known node types. The profile for the
document kind then refuses a known type that kind does not accept, naming the
types it does, and determines which other root fields and definition
collections are accepted.

`Document.parse(input, { newId })` is the structural edge. It preserves every
supplied node id and uses the host's `newId` function for every missing root,
child, and definition id; without that option it uses
`globalThis.crypto.randomUUID()`, falling back outside a secure context to a
version 4 UUID built with `globalThis.crypto.getRandomValues()`. Its parsed
`Document` type therefore requires an id on every node. Duplicate node ids are
refused with both node locations. A book or printed `Document` is also lowered
during parsing, with the same lowering render uses, and checked against the
`Book` or `Page` policies, so an error that would refuse the render refuses the
parse instead. Each such issue names a path in the document; one the mapping
cannot place keeps the lowered path under the document kind. Cover SHA-256 digests require `crypto.subtle`;
call `coverDigest` on a server or over HTTPS because browsers expose it only in
a secure context.

`parseDocument` from `@segnavia/html` is the content edge used by viewers and
renderers. It runs the structural edge, converts markdown input once to stored
HTML while retaining the markdown source beside it, parses each content fragment structurally, and preserves or mints
`data-segnavia-id` on paragraphs, headings, list items, figures, and table
rows. One `newId` function supplies both node and block ids. Duplicate block
ids are refused across the whole document. Hosts that need reproducible output
pass `deterministicNewId(input)`, which skips node and block ids already in the
input, including plain HTML `id` anchors. It does not decode entity-encoded
attribute values; a collision through one reaches the existing duplicate-id
refusal. The deterministic function mints missing node ids from the root id and
missing block ids from their owning node id, with a separate sequence for each
owner. Editing one node therefore does not renumber blocks on another node with
a supplied id; blocks later in the edited node can still be renumbered. Stored
ids make later parses idempotent. A host keeps ids by storing the Document that
`parseDocument` returns (or reading back an element's Document getter where one
exists). Frame deck loading uses deterministic ids when the input Document has
a root id, so reloading equal deck content does not rebuild its frames; a deck
without a root id keeps the random default. Content reloaded through other
parsing paths without ids gets new ids. Active HTML remains present
at this edge; the sandboxed realize policy sanitizes or refuses it when the
content is shown.

The same edge validates print-safe form fields on `data-segnavia-field` and
their length, line-count, rule, and checked attributes. Markdown task lists
lower to accessible checkbox field spans rather than native controls; the
converter policy has no control exemption. Every content frame receives the
field geometry in the frame base layer. Every ordinary field rule has zero
specificity. A pseudo-element rule is written `:where(subject)::before` or
`:where(subject)::after`: a pseudo-element cannot sit inside `:where()`, so
those rules carry element-level specificity. A filling line's direct parent
becomes its positioned, inline-clipping containing block. `frameDocument`
derives a separate size sheet from validated line lengths and box line counts
without rewriting author HTML.

### Migration from legacy deck and page input

| Legacy shape and field | Document form |
|---|---|
| deck root | `{ type: 'document', kind: 'deck', ... }` |
| deck `title` | root `title` |
| deck `size` | root `size` |
| deck `layout` | root `layout` |
| deck `fit` | root `fit` |
| deck `frame` | root `frame` |
| deck `transition` | root `transition` |
| deck `playback` | root `playback` |
| deck `captions` | root `captions` |
| deck `scripts` | `settings.scripts` |
| deck `dir` | `settings.dir` |
| deck `lang` | `settings.lang` |
| deck `slots` | `data.slots` |
| deck `slides` | root `children`, with `type: 'slide'` on every slide |
| slide fields | unchanged beside the added node `type`; `id`, optional non-empty `title`, `content`, `notes`, `narration`, and timing fields stay on the slide node. The default English labels include the title in the rail and segmented-track accessible name without making it visible slide content; a host `labels.slide` function receives it as a third argument. |
| page root | `{ type: 'document', kind: 'page', children: [{ type: 'page', ... }] }` |
| page `id` | `children[0].id` |
| page `body` | `children[0].body` |
| page `html` | `children[0].body.html` |
| page `markdown` | `children[0].body.markdown`; after `parseDocument`, the body also carries the lowered `html` |
| page `size` | root `size` |
| page `scripts` | `settings.scripts` |
| page `dir` | `settings.dir` |
| page `lang` | `settings.lang` |
| page `print` | root `print` |
| page `limits` | root `limits` |
| page `slots` | `data.slots` |
| page `fonts` | `style.fonts` |

`deckFromSlides` still builds a deck document. Its options now use document
nesting: pass `{ settings: { scripts, dir, lang }, data: { slots } }` instead of
putting those values directly in the options. Its optional `style` is the deck
document's `StyleSheet` and follows the same lowering path as a directly parsed
document. Its optional `id` sets the document's root identity. `deckFromSlides`
mints any missing node id randomly at build time, but a stable root id makes
the missing block ids reproducible when the deck is later loaded with
`deterministicNewId`, as frame deck loading does. Each row's supplied slide id
owns the sequence for its missing block ids, so inserting or reordering other
slides does not renumber them. Without a root `id`, each call keeps its
generated random root id.

### Migration from legacy book input

| Legacy field | Book Document form |
|---|---|
| book root | `{ type: 'document', kind: 'book', ... }` |
| `title` | root `title` |
| `authors` | `metadata.authors` |
| `subject` | `metadata.subject` |
| `mode` | root `mode` |
| `limits` | root `limits` |
| `page` | root `page` |
| `scripts` | `settings.scripts` |
| `dir` | `settings.dir` |
| `lang` | `settings.lang` |
| `frontMatter` | a `division` node with `name: 'front'`; its entries become that node's `children` |
| `body` | a `division` node with `name: 'body'`; its entries become that node's `children` |
| `chapters` | the same `division` with `name: 'body'`; each chapter becomes a `section` containing a `flow` child |
| `endMatter` | a `division` node with `name: 'end'`; its entries become that node's `children` |
| `parentPages` | root `parentPages`, with `type: 'parentPage'` on every definition |
| `templates` | root `templates`, with `type: 'template'` on every definition |
| `slots` | `data.slots` |
| `fonts` | `style.fonts` |
| `css` | `style.css` |
| `numbering` | root `numbering`; `frontMatter` and `body` choose folio systems, while `parts.style` and `chapters.style` choose structure-number styles |
| `footnotes` | root `footnotes` |
| `endnotes` | root `endnotes` |
| `notes` | root `noteSeries`, with `type: 'noteSeries'` on every definition |
| `rectoOpenings` | root `rectoOpenings` |
| `orphans` | root `orphans` |
| `widows` | root `widows` |
| `fragmentation` | root `fragmentation` |
| `contents.pageNumbers` | a `contents` node's `pageNumbers` |
| `contents.depth` | a `contents` node's `contentsDepth` |
| part `name`, `title`, `contentsLabel`, `html`, `number`, `numbering`, `contents`, `opens`, `parentRules`, `children` | a `part` node with the same fields and `type: 'part'` |
| chapter `title`, `html`, `number` | a `section` node holding a `flow` child; the flow holds `html` |
| section `title`, `contentsLabel`, `subtitle`, `contents`, `contentsDepth`, `number`, `opens`, `parentRules` | the same fields on a `section` node |
| designed section `pages[].html` | `section.children[]` page nodes with `body: { html }` |
| templated section `template` | `section.template` |
| templated section `pages[].template` and `pages[].regions` | page-node `template` and `regions` fields under `section.children` |
| placed section `placement` | one `placed` node under `section.children` |
| contents entry `title`, `opens`, `parentRules` | a `contents` node with the same fields |

### Migration from legacy board input and nested resolver values

| Legacy field or payload | Board Document form |
|---|---|
| board root | `{ type: 'document', kind: 'board', ... }` |
| board `title` | root `title` |
| board `direction` | `settings.dir` |
| board `items` | root `children`, with `type: 'item'` on every item |
| board `labels` | root `children`, with `type: 'label'` on every label |
| board `sections` | root `children`, with `type: 'boardSection'` on every section |
| item, label and section fields | unchanged beside the node `type` |
| board item `kind: 'image'` | board item `kind: 'media'` |
| resolved deck item's `deck` payload | a deck `Document` |
| resolved page item's `page` payload | a page `Document` |
| resolved paper item's `pages[]` payload | page or printed `Document` values |
| placement resolver `{ kind: 'page', page }` payload | `{ kind: 'page', page: Document }`; the nested document has kind `page`, or `printed` when printed pages are intended |
| board element `change`, `share`, and editing callback output | a board `Document`, not the lowered board value |

Board child order across node kinds has no meaning. Parsing canonicalizes
`children` to items, then labels, then board sections, while preserving order
within each kind.

### Declared but not yet supported

Parsing refuses division `settings.numbering` and parent-page `regions`. Division numbering uses the richer shared `Numbering`
value, while the current Book carries only a number system. It also refuses `limits` on
deck and board documents. Remove the named field or node to clear the refusal.
Node `id` is accepted and preserved; deck slides and board children require one
until the id-minting slice lands, while a lowering may omit it where the current
internal value has no id.

### Editions

Books and printed documents declare named `counters` at the root. Each
counter has a `format` of `arabic`, `hebrew`, `roman-lower`, `roman-upper`,
`alpha-lower` or `alpha-upper`. Latin letters continue from Z to AA.
An optional `style` names a character style. Counters start at one and
continue across sections unless `restart: 'section'` resets them.

After edition selection, the renderer visits empty `data-counter` elements
in authored order, including headings, record bodies and notes before note
placement. Parts and records carry the current count across their boundaries.
The renderer isolates each number in a `bdi` with direction from
`resolveDirection`. The marker retains its ID and character style.
A second pass recognizes the generated number and resolves its links again.
`data-start` sets the value at that marker. A marker needs an ID only
when a link such as `<a data-ref="number" href="#example"></a>` refers to it.
References can precede their markers. Duplicate IDs, including section and
part IDs, missing targets and counts above `Number.MAX_SAFE_INTEGER` are refused. Page references still use `data-ref="page"`.

`resolveCounters(document)` from `@segnavia/html` returns the markers in
order with optional `id`, `counter`, numeric `value` and formatted `text`.
`formatNumber(value, format)` from `@segnavia/format` formats one value.
The print and view copies carry the numbers while stored HTML stays authored.

A Document declares named conditions in `conditions` and named editions in
`editions`. Each edition turns on the names in `conditions` and `marked`.
Either list can be empty. A name in both lists is marked. A Document with
conditions requires `defaultEdition`.

HTML uses `data-segnavia-condition="name name"` on a block or inline range.
Any active name keeps the element. Nesting requires each enclosing condition
to match. A name in `data-segnavia-condition-except` removes the element
when the edition turns it on through `conditions` alone, even when an inclusion
matches. A marked exception keeps the passage if its inclusions match and no
unmarked active exception removes it. An exception alone keeps the element
when all its names are off or marked. Page, section, division, part and placed nodes
use `conditions: string[]`. A marked name keeps a matching node without adding
a mark to its content. `Document.parse` refuses undeclared references and
empty HTML condition lists.

`resolveEdition` removes hidden content and strips the source markers before
contents, outline, notes, folios and pagination. It refuses an unknown edition.
Authors put an adjoining space inside a conditional inline range when that
space should disappear with it. Kept text retains its own `dir` and `lang`.

The resolver strips authored values of all four mark and label attributes. On each retained HTML element it writes matching marked names in
declaration order, separated by spaces, to `data-segnavia-marked`. It joins
their optional condition labels in the same order with a comma and space.
Only elements with a label receive `data-segnavia-label`. A host style can
shade a passage with `[data-segnavia-marked~="shabbos"]` and print the label
once at its start.
For exceptions the resolver writes `data-segnavia-marked-except` and joins
the optional `exceptLabel` values into `data-segnavia-label-except` using
the same ordering and separators. A passage can carry both pairs. The host
can print each label at the start, including both on a single passage, with
these rules. The generated text takes its direction from its first strong
letter. The combined rule isolates each label with Unicode first-strong
isolates.

A condition may name a text style in `style`. For each retained element the
resolver appends the classes for marked inclusions and exceptions in condition
declaration order. Document lowering checks these references against the
merged brand and document text styles, even when the current edition leaves
a condition off. When the document names a brand and no brand sheet is
supplied, the check waits for a lowering that has it.

```css
[data-segnavia-label]::before {
  content: attr(data-segnavia-label);
  unicode-bidi: plaintext;
}
[data-segnavia-label-except]::before {
  content: attr(data-segnavia-label-except);
  unicode-bidi: plaintext;
}
[data-segnavia-label][data-segnavia-label-except]::before {
  content: "\2068" attr(data-segnavia-label) "\2069 · \2068" attr(data-segnavia-label-except) "\2069";
}
```

The library supplies no appearance.

Paragraph styles can set `keepTogether: true` to keep a paragraph or a wrapping
block such as a `div` on one page or column. The style compiler emits
`break-inside: avoid` for the active style set. The composer turns the
computed `break-inside` into the block's keep flag, and the planner moves the block
whole when it fits in an empty area.
A taller block can break between lines. On a wrapper, `keepWithNext` keeps
the group with the first line that follows it.

Paragraph styles may set `keepLastWords` to an integer from 2 to 5. After language
phrases and note calls are resolved, HTML lowering marks the last words with
`data-segnavia-keep-last-words` and disables wrapping and hyphenation there.
The composer treats the marked text as unbreakable. Inline markup and copied
characters are preserved. A maqaf joins words for counting and note calls
do not count. An explicit break restarts the count. A final segment with
no more than the requested number of words needs no marker.

The paragraph composer preserves inline ancestors across line breaks and
keeps ids and labels on the first piece. Paragraphs with a label or an exclusion label
on the paragraph or a descendant use native line breaking so generated
content participates in measurement. Page windows clip the resulting line boxes.

Browser player, stage, page, thumbnail, document, paper, printed-pages and board
elements accept `edition` as a property and attribute and resolve it before
lowering the Document. Changing it reloads the retained Document through the
element's existing error path. Browser print builders for decks, printable
pages, printed pages and books accept the same name in their options; omitting
it selects the Document's `defaultEdition` on every path.

A section, division or part whose children the edition removes entirely, and
which carries no HTML of its own, is removed with them, so a lowering never
receives an empty container. An edition that removes every top-level child is
refused, because it leaves nothing to render.

A record node is `{ type: 'record', id?, title?, template?, values?, children? }`,
where `children`, when present, is exactly one flow. A record may use a template,
a flow, or both. With both, the HTML layer inserts the flow into the template's
single `data-record-body` element and then binds values across the composed HTML;
without a template, the flow is the record's HTML and values must be empty. A
record with a flow and a template whose HTML holds no body point, or more than
one, is refused at parse and again when the template is resolved at composition.
A template body point stays empty when that record has no flow. When the flow has
a strong first letter, the body point takes that direction so its content does
not inherit an unrelated template direction; a flow of only weak or neutral text
leaves the direction unset and inherits the template's.

When present, a named record template declares text `slots`. Lowering replaces
each record in reading order with one flowing section that opens on a new page,
restarts at page one, and carries the record index, count and values. Paginated
books admit records at the root, inside divisions and inside parts wherever they
admit flowing sections; a body record needs a title, while front- and end-matter
records follow those divisions' untitled flowing-section rule. The HTML layer
binds record values into `data-slot-value` elements before a host fill runs.
Record templates cannot set parent pages. Records lower to per-record sections
in paginated layout and compose once per record in a printed document.

Parent-page furniture is filled from declared variables through named head
templates. `record` variables expose a record's `index` or `count`; they print
Arabic digits unless the declaration names another number system. `folio` and
`pages` variables select numbering, document or record scope. Record slot paths
remain author data and do not expose plan-derived values.

### Markdown page bodies

A page document accepts one page node whose `body` is `{ markdown }` (authored
source) or `{ html, markdown? }` (a stored body, where `markdown` is the source
of that exact HTML).
The content edge stores it as `{ html, markdown? }`: `markdown` is present only
when it is the source of that exact HTML. An HTML edit clears the source, while
undo restores the whole prior body. `bodyHtml` and the page-body resolver in the
universal HTML package pass HTML through and convert markdown with remark before
applying the library sanitizer. The resolver also accepts a markdown-only input
body and takes alert labels and approved origins for that conversion. Frame page,
document and browser-print loads, and render page and pages loads, resolve the
body once at that parsing edge. Motifs, slots, placements, pagination,
thumbnails, covers and board views receive only the resolved HTML. A weak memo
on the body object makes another resolution with the same language and labels
free.

The markdown dialect includes GFM tables, tasks, strikethrough and autolinks;
YAML frontmatter as a property list; container directives with sanitized data
attributes; GitHub alerts with isolated English or Hebrew labels; inert
Mermaid placeholders; overflow wrappers around tables and other fences; and
Unicode-preserving, duplicate-safe heading ids. Raw HTML inside markdown is not rendered.
Markdown links admit fragments, HTTP, HTTPS and mail; images admit HTTP, HTTPS
and supported data images. Other schemes and active attributes are removed.
The generated overflow style is zero-specificity geometry with logical
properties; print constrains tables to the page and wraps preformatted text.
The sandbox and bridge message set are unchanged.

Mermaid placeholders are drawn inside their sandboxed frame by the library's
nonce-authorized script, with author scripts still refused. The exact Mermaid
bundle is wholly inlined so screen, browser print and server rendering stay
offline. It loads only when the final body contains a
`pre[data-segnavia-diagram="mermaid"]` placeholder, whether that body came from
markdown conversion or was supplied as HTML; plain documents carry none of it.
The optional `@segnavia/diagrams` package owns Mermaid. Its complete provider
script contains Mermaid 12.2.0 and the drawing adapter. The `diagram` layout
provider selects Mermaid placeholders and draws them in its galley phase, so
drawing settles before bridge readiness and before pagination.
Each diagram is rendered independently, its SVG text resolves its own
direction, and a parse failure leaves the source with the parser's first
message line and reports one `layout-report` issue.

Each browser entry is one self-contained file with no static sibling imports,
so a page without a diagram loads exactly that file. The one permitted sibling
is the relative diagram chunk built from the diagrams package's prebuilt script.
The headless, controls and player bundles each register a provider that imports
that chunk dynamically only after a document carries the diagram placeholder.
Under the repository source condition, Bun reads the source diagram entry while
Node reads the built string, because Node cannot import the Mermaid bundle as
text.

Ordinary hosts opt into drawing by calling `registerDiagramProvider(diagrams)`,
where `diagrams` is the lazy provider from `@segnavia/diagrams`, or by importing
`@segnavia/diagrams/auto`. The registry lives at
`globalThis[Symbol.for('segnavia.layout-providers')]`, so duplicate copies of
frame see the same provider. The diagrams package's main entry exports only the
lazy provider: it has no import side effect and does not statically load the
script module. Only its `./auto` entry registers. A page, book or browser print
containing a diagram refuses through its existing load-error path when no
provider is registered. Server render dynamically loads the optional diagrams
package when no provider is registered. It refuses diagram content when neither
source is available, and imports no diagram module for content without a diagram.

Layout providers are host-supplied, offline scripts registered through the
server-safe `@segnavia/frame/layout` entry. A provider's `selects` value is one
compound selector made from an optional tag and attribute presence, exact-value
or token tests. A provider is used when content names it in
`data-segnavia-layout`, matches its `selects` value or matches a library marker.
Names and matches come from parsed element attributes, so text in comments,
scripts, styles or code samples selects nothing. A provider used through a
library marker that is not registered refuses with that marker's remedy. Only
used providers are loaded. They are injected under the frame nonce, after
the runtime and ahead of any document script, so the runtime exists before the
composer or bridge reaches a phase. A provider script containing `</script`
refuses at load, naming the provider. Each provider's definition loads in its
own `try`; one that throws refuses the phase with "failed to load", naming that
provider, and later providers still define. A document that selects a provider
without the runtime installed refuses instead of skipping the phase.

The frame runs each provider serially in priority and registration order.
`galley` runs after source shaping and before pagination. `composed` runs after
page-note settlement and before the screen scales the pages, so both phases
measure in unscaled page coordinates. It is never re-paginated, and the overset
checks run after it. Plain pages and slides run both phases as part of the
bridge's ready join; a slide frame signals loaded only when its layout document
is written, and a provider that fails to load writes a document that carries
the refusal. A provider receives its selected elements plus `ink`, `lineBoxes`,
and bounded `report` helpers. `ink` searches every selected element and throws
when its text is not found. Reports enter preflight as `layout-report`;
rejected, thrown and timed-out phases use the existing compose-failure path.

**Data the host keeps.** The host keeps the parsed page body, including its
markdown source beside the lowered HTML when the page was authored as markdown.
Titles remain host data beside a page; markdown does not create a new asset
type.

### Markdown editor

`@segnavia/markdown-editor` is the browser-only package that defines
`<segnavia-markdown-editor>`. It is an optional, ordinary package entry: the
frame, player, headless and controls bundles do not import it. The editor
uses frame's `createPageElement`, `HEADLESS_ELEMENTS`, `SegnaviaPage`, fonts
entry and `ensureStyle` helpers, and its `@segnavia/frame/element-properties`
entry for late-set property replay. `ensureStyle` installs a named stylesheet once
per document or shadow root; `ensureBaseStyle` uses it for frame's base style.
The editor's Tiptap, CodeMirror, Lezer, Marked (`^17.0.1`) and Mermaid-language
engines are required peers, so a host supplies one shared copy. Each markdown
manager receives its own `new Marked()`, so the editor never changes the global
Marked instance supplied by the host. The element has an open shadow root and
supplies behavior and zero-specificity geometry only. `unstyled` removes
that geometry. Its stylesheet is installed once per document or shadow root
and is not part of frame's `BASE_CSS`.

The element reflects `mode`, `title-source` and `unstyled`. The `markdown`
attribute is the initial or host-declared value, like an input's `value`;
user edits change the live property without reflecting to the attribute. A
later attribute or property write replaces the document with fresh history.
The editor reads `\r\n` and a lone `\r` as `\n`, so the value it holds and
reports has `\n` line endings only.
`dir` and `lang` are native attributes and are inherited; the title field and
each source line resolve their own direction with `dir="auto"`. `title` is a
property. A `title` attribute, including one a framework wrote before the
element was defined, is read once as the document title and then removed,
because a native `title` attribute would put a tooltip over the whole editor.
`titleSource` is `separate` by default, or `leading-heading`. A separate title
does not alter the body; `null` and `undefined` hide its line. In
`leading-heading` mode the body owns the title, the title line is always
visible, and its value is the first nonblank level-one ATX heading or the empty
string when there is none. A non-empty title adds or replaces that heading,
with one blank line before a non-empty body; clearing the field removes the
heading, while setting the property to `null` or `undefined` is ignored. The
heading is absent from both the source and rich editors and joined back into
markdown. The
split happens only when a host sets `markdown` or changes `titleSource`, so a
heading typed into the source editor remains body text. A textless `#` heading
also remains body text, unlike the reference transform, which retains it.
`modes` is the read-only `['rich', 'source']` list and rich is the default.
Host mode writes are silent; keyboard and command changes emit a mode event.

Rich mode is TipTap in the shadow root. Markdown stays the source of truth.
Entering rich parses it; leaving rich saves it. An unchanged switch is
byte-for-byte silent, while an edit stitches newly serialized nodes among the
original block separators so every untouched block keeps its exact source.
Inside an edited block, backslash escapes, character references, footnote
references, defined reference links and images, and inline HTML tags and
comments keep their exact source as opaque inline atoms. Footnote definitions
are locked blocks, and list looseness is part of the list node. One rule applies
to bullet, ordered and task lists: a blank line makes the list loose only when
it separates base-indent items or direct block children of an item, not when it
is inside a fence or nested list or trails the final item. These constructs
therefore keep their source exactly when their containing block is edited.
Frontmatter, directive containers, Mermaid and host-named fences, GitHub
alerts and raw HTML are locked atoms. Comments and link definitions are
carried silently and keep their place: an edit beside one stays on the same
side of it. A locked atom shows its isolated host label, or an ordinary
nested `<segnavia-page>` rendering that block as Markdown with author scripts
refused. It exposes `part="locked-block"` and labeled atoms also expose
`data-locked-label`; there is no editor chrome.

An opaque inline atom exposes `part="raw-inline"` and has no native tooltip.
Its `img` role represents the non-editable inline atom as one named object
inside the editable region. Its accessible name includes both its display text
and exact source; the source is direction-resolved and isolated, and the host
may replace the `labels.rawInline(display, source)` wording. It has no
appearance by default beyond inline padding and bidirectional isolation. Hosts
may style it with these properties:

| Property | Default |
|---|---|
| `--segnavia-markdown-raw-inline-color` | `inherit` |
| `--segnavia-markdown-raw-inline-background` | `transparent` |
| `--segnavia-markdown-raw-inline-border` | `none` |
| `--segnavia-markdown-raw-inline-radius` | `0` |
| `--segnavia-markdown-raw-inline-padding` | `.15em` |

Rich mode records source form on the schema node or mark and prints that form
when an edit elsewhere causes its block to be serialized. This preserves
underscore or asterisk emphasis and strong delimiters, bullet markers, ATX or
setext headings (including the written setext underline), hard-break style,
code-fence character and length and info-string spacing, ordered-list delimiter
and every item's written number, and link-title quoting. Content created by a
command or paste has no recorded form and uses the serializer default. A
recorded form that would change meaning in its new context also falls back to
that default. The renderers decide the cases that data settles, such as an
unsafe fence or a title quote, one construct at a time. An ordered list keeps
its written numbers only while its items keep their recorded positions; once
an item is added, removed or moved, the whole list is numbered from its start,
keeping its delimiter. In the rare case that a block still does not read back as the same
document, all of that block's recorded forms revert to the defaults, so a
block takes at most two renders.

Table rows retain their source text. An unchanged row is printed as written;
an edited row is serialized into its recorded cell spacing where the same
columns remain, while a structural row change uses current table formatting.
The delimiter row remains as written unless the column count changes. Plain
square brackets remain unescaped when re-reading the serialized block produces
the same rich document; only a bracket needed to prevent a link, reference or
footnote is escaped.

Rich mode holds schema nodes, including inline images. Links and images from
commands or paste use the Markdown reader URL rule. Optional `linkOrigins`
further restricts absolute HTTP(S) links, but not images. Pasted HTML goes
through the schema, refused links keep their text, refused images disappear,
and links never open on click.

`lockedFences` maps case-insensitive fence languages to labels. `css` is
sanitized as page CSS and applied in the shadow root; `html` and `body`
selectors therefore do not match rich content. A `css` write applies to rich
content and to every locked nested page in place, without rebuilding the
editor. A write of `lockedFences`, `fonts`, `fontReferences` or `alertLabels`
whose value equals the current one changes nothing, so a host may pass a fresh
object on every render; a different value rebuilds rich mode. `fonts` is the
page element's font source option and `fontReferences` is the page-style
reference list, resolved and refused exactly as a page resolves and refuses
them. Faces are registered in `document.fonts` as `FontFace` objects and removed on
change or disconnect, because Chromium ignores shadow-root `@font-face`.
`alertLabels` flows to locked nested pages. `labels` is a partial override of
the editor's English library-written strings, currently the raw-inline
accessible-name function; a labels change re-labels existing atoms in place
without rebuilding rich mode. Every rich block carries
`dir="auto"`.

The source editor is CodeMirror with GFM, history, wrapping and per-line text
direction. Fenced languages come from CodeMirror's language data; Mermaid is
loaded lazily. It uses CodeMirror's base theme only. A host may color its small
highlight set with these properties, all of which default to `inherit`:

| Property | Syntax |
|---|---|
| `--segnavia-markdown-comment` | Comments |
| `--segnavia-markdown-keyword` | Keywords and metadata |
| `--segnavia-markdown-string` | Strings and regular expressions |
| `--segnavia-markdown-literal` | Numbers, booleans and atoms |
| `--segnavia-markdown-heading` | Headings and strong text |
| `--segnavia-markdown-link` | Links and URLs |
| `--segnavia-markdown-code` | Inline and fenced code |
| `--segnavia-markdown-mark` | Markdown punctuation and separators |
| `--segnavia-markdown-invalid` | Invalid syntax |

Every editor event bubbles and crosses the shadow boundary.
`segnavia-markdown-change` carries `{ markdown }` and is suppressed when that
string was last emitted. `segnavia-title-change` carries `{ title }`.
`segnavia-mode-change` carries `{ mode }` after a user-requested actual mode
change. `segnavia-save` carries no detail. `segnavia-editor-state` carries
`{ marks, nodes, canUndo, canRedo }` in command vocabulary, fires after rich
transactions and selection changes, and is suppressed while unchanged.
`segnavia-link-request { href }` is emitted only by Mod-K; the host answers
with `run('link', { href })`. `segnavia-raw-inline-indicate` carries
`{ source, display, rect: { x, y, width, height }, via }` when a raw-inline atom
is under the pointer or selected as a node, and `null` when none is indicated.
Selection indication wins while pointer and selection indications
both hold. The event is suppressed while unchanged and ends on pointer leave,
selection departure, blur, mode change, any rich-view rebuild or disconnect.
The disconnect `null` is dispatched after the editor has left the document, so
it reaches listeners on the element itself, not an ancestor; an ancestor
listener ends its tooltip when it removes the editor.

`run(command, args?)` returns whether it applied. Commands cover bold, italic,
code, strike, paragraph and heading levels, bullet, ordered and task lists,
quote, code block, link and unlink, table insertion and row, column and table
deletion, undo, redo, mode toggle and edit-in-source. Rich-only commands refuse
in source mode. Edit-in-source requires a selected locked atom and positions
the source cursor at that block.

User edits emit change events: source and rich edits emit
`segnavia-markdown-change`, while title edits emit
`segnavia-title-change` and, for a leading-heading title,
`segnavia-markdown-change`. Host property writes emit no change events because
the host already knows what it wrote. A host `markdown` write also starts a
fresh source-editor history, so undo cannot restore content from before that
write.

| Key | Action |
|---|---|
| CodeMirror defaults; TipTap default marks, nodes and history | Editing and history in the active mode |
| Mod-S | Emit `segnavia-save` from either editor or the title |
| Mod-Alt-M | Toggle mode |
| Mod-B / Mod-I / Mod-E / Mod-Shift-S | Bold / italic / code / strike |
| Mod-Alt-0 / Mod-Alt-1…6 | Paragraph / heading level |
| Mod-Shift-8 / Mod-Shift-7 / Mod-Shift-9 | Bullet / ordered / task list |
| Mod-Shift-B / Mod-Alt-C | Quote / code block |
| Mod-K / Mod-Shift-K | Request link / unlink |
| Mod-Alt-Shift-T | Insert a 3×3 table with a header row |
| Mod-Alt-Shift-R / Mod-Alt-Shift-Backspace | Add / delete row inside a table |
| Mod-Alt-Shift-C / Mod-Alt-Shift-Delete | Add / delete column inside a table |
| Mod-Alt-Shift-X | Delete table |
| Mod-Z / Mod-Shift-Z | Undo / redo |
| Enter on a selected locked block | Edit that block in source mode |
| Enter in the title | Refused; the title remains one line |

**Data the host keeps.** The editor owns no persistence. The host keeps the
emitted markdown and title, then supplies them back as properties. React hosts
load the optional component from `@segnavia/react/markdown-editor`; the main
React entry does not load the editor or CodeMirror.
Vue hosts opt into the editor's types through `@segnavia/markdown-editor/vue`.

A render host supplies both the `playwright-core` client, any version in the
render package's peer range, and the Chromium binary it launches through
`executablePath`.

Video rendering has a second host executable seam: `ffmpegPath` on
`openRenderer`. `deckVideo` probes that binary for `libx264`, streams PNG
frames to it, and asks it for H.264 yuv420p video, AAC audio and a fast-start
MP4. The player lays the deck out at the selected device's width (the deck
width for desktop, 820 CSS pixels for tablet or 390 for phone), and Chromium's
device pixel ratio draws that layout at the requested output width. The layout
height follows the output aspect, and the encoder crops any viewport rounding
at the bottom to produce the exact requested pixels without a letterbox. The
library supplies no encoder binary. It resolves the frame package's
built player bundle lazily and reads it as data; a source checkout must be
built before video rendering. Narration files still enter only through the
approved offline `assets` seam: the host lists `media` in `kinds` for every
approved origin that serves narration audio. Chromium remains offline, ffmpeg
receives only the temporary files produced from those approved answers, and
the per-call temporary directory is removed when the call settles. The host
chooses `outputPath` as a trusted path that the renderer may overwrite. If
encoding fails or is aborted, `deckVideo` removes whatever is at that path.
Narration is the only video audio: event-triggered placed sounds stay outside
the deck timeline and are omitted from the video.

Before loading the offline player, `deckVideo` establishes the render day,
fills one slot copy, resolves placed media and host fonts, and embeds the font
faces as data-URL CSS. The player receives the combined font and host CSS for
its sandboxed slide frames; the render document also receives the font faces.
The separate `playerCss` option carries the host's player-chrome stylesheet.
The library's video geometry CSS stays in the player's shadow root with
`!important`, and the host cannot override it. The video tab adds `playerCss`
to its document, where it styles the chrome through the same parts and custom
properties used by a live host page. Captioned video therefore requires
non-empty `playerCss`; uncaptioned video does not.
`playerStyle` carries the live player's public `--segnavia-*` properties to the
video player itself, so captions can use an embedded face and the host's player
colors, sizing and radius. Its values must be resolved literals: `var()` and
`url()` are refused. The overlay caption keeps its dark scheme and line box,
so a video's captions look the same whatever the page scheme or slide content.
Its basis fingerprints the prepared deck, resolved author CSS, `playerCss` and
established day in addition to the video geometry, timing and player style
inputs. A host stylesheet change therefore makes a stored video stale, while
`DECK_VIDEO_RENDERER_VERSION` continues to mark library renderer changes; hosts
should use `deckVideoBasis` rather than separately hashing these inputs. Equal
inputs use deterministic block ids, while speaker notes remain outside the basis. A
document without a root id mints those ids from a seed that omits notes and
narration, so editing either never renames a block. Capture waits for and
freezes only the slide frames that report ready: an HTML frame, or a URL frame
served with the bridge. Other slides are recorded as drawn.

The `segnavia-render` executable is the process boundary for hosts that render one PDF from one JSON request. The request selects `pagePdf`, `pagesPdf`, `bookPdf` or `deckPdf`; it carries the document, JSON-safe method options and an optional `FontCatalog`. The host itself writes this trusted request because its options, including `limits`, carry host authority; it is not an untrusted request format. `SEGNAVIA_CHROMIUM` supplies the browser executable, and `SEGNAVIA_FONTS` roots a catalog-backed `directoryFontSource`. `SEGNAVIA_CHROMIUM_CONTAINER=1` adds the container arguments, including `--no-sandbox` and `--disable-setuid-sandbox`, and is only for rendering inside a container. An empty environment invocation preserves `PATH` so `/usr/bin/env` can locate Node and names the installed executable by path. The executable keeps rendering offline and offers no assets or other function seam. It writes only the PDF to standard output; typed refusals use exit 2 and one JSON standard-error line whose causes name `adviceFor` as `author`, `host` or `null`, while other failures use exit 1 and a distinct JSON shape. For a `pagesPdf` request, JSON `skipRefused: true` opts into omission; success keeps the PDF on standard output and writes one standard-error JSON line containing the refused input entries. Standard input is bounded at 100 MiB.

`Board` is the portable value for an unbounded collection of referenced
assets, labels and sections. It stores each item's width but not its height.
A label's authored `width` is its wrap width: absent, its lines remain
unwrapped; present, text wraps at that width and its height follows. Its
measured `size` is separate, counts only for the width at which it was measured,
and is recomputed after text or width changes. Parsing refuses a width below
`LABEL_MIN_WIDTH` and names the label; `label-set` instead clamps it to that
minimum. The host supplies one `BoardItemFact` per item address, the browser may
supply `measureLabel(text, direction, width)`, which receives the authored width, and
`boardShapes(board, facts, { measureLabel })` computes `{ shapes, provisional,
estimated }`. A label's box comes through `labelShape`, from its stored size,
then its measured size, then `BOARD_LABEL_ESTIMATE`. `provisionalShape` gives
the first-guess shape for an item whose fact is missing, and `provisional`
lists those item ids; `resolvedShape` is the one per-kind rule. A fact whose
kind differs from its item's kind is refused. Frame re-exports
`resolvedShape` and `provisionalShape` from format. Bounds, board-to-screen
transforms, visibility, hit-testing and grid or row arrangement live in universal
`@segnavia/format`, so browser and server callers use the same calculations
without loading an element.

Board labels share selection, drag and arrow nudges with items. A single
selected label shows the `label-resize-handle` part on its inline-end edge by
its own text direction; dragging it keeps the inline-start edge fixed, and
double-clicking it removes the width so the label is unwrapped again, keeping
the same edge.
Double-clicking a label or pressing Enter when it alone is selected opens the
`label-editor` textarea over its box. The editor follows the label while the
board view or value changes, grows with its text, uses the label's font and
direction, and keeps text keys away from board shortcuts. Enter inserts a line
break; Mod+Enter or blur commits one `label-set`, while Escape cancels.
Unchanged, empty or whitespace-only text makes no entry and never removes the
label. Closing either way leaves the label selected; explicit commit or cancel
returns focus to the board, while blur leaves focus at its new target. Removing
the label remotely closes without committing or moving focus.
`describeBoard(board, shapes, options)` reads a board's structure for an agent
without a browser: sections in board order with their members and auto-layout
cells, loose items, labels, the board's title and direction, and the overlaps
between them. A `section` or `region` option narrows the entities, and an
overlap is reported when either of its two entities is selected, so it may name
one outside the result. Entities page by cursor in one order (sections with
their members, then loose items, then labels), each overlap on the page of its
earlier selected entity. `concise` omits boxes, and `provisional` and
`estimated` name the boxes on the page that are still guesses.
A board's unbounded surface is its canvas, while a slide's canvas is bounded.

Every package is built as ESM JavaScript and declarations with tsdown;
its tsdown platform comes from the package's runtime in `architecture.ts`.
Installed hosts resolve package exports to `dist`. Repository commands pass
the `@segnavia/source` export condition, also configured for TypeScript, so
Bun and Node resolve workspace imports directly to `src` while developing.

### HTML profiles and the HTML editor

An `HtmlProfile` (`@segnavia/html`) names what a stored HTML fragment may
contain: its blocks (`p`, heading levels in `h`, `ul`, `ol` with an optional
`start`, `hr`), its marks (`bold`, `italic`, `underline`, `link`), the link
schemes in `links.schemes`, the logical alignments in `align`, and whether
`direction` is kept, and whether `atoms` (merge fields) are recognized, with
`pattern: 'double-brace'`. `HTML_PROFILE_MAPPING` is the one table from each profile
entry to the tags and attributes that express it. A host stores the profile
and passes the same value to the server and to the editor.

`cleanHtml(html, profile)` reduces any HTML to what the profile admits and is
universal, so a host cleans stored or pasted HTML on the server. The
sanitizer's refusals run first. An unadmitted inline element is unwrapped and
keeps its text. An unadmitted block becomes a paragraph when the profile
admits `p`, and a block inside a phrasing element is unwrapped. Non-document
text (style, title, template, noscript, head and comments) is removed with its
element. A link whose scheme is not admitted is unwrapped, and only admitted
alignment and direction attributes survive. A list item whose only child is a
paragraph with no admitted attribute is written as that paragraph's inline
content; this is normalization, so nothing is reported. Under `atoms`, a
merge field is stored as plain token text: `{{name}}`, where the name is a
letter or `_` followed by letters, digits, `_`, `-` or `.`.
`DOUBLE_BRACE_ATOM_NAME` and `DOUBLE_BRACE_ATOM_TOKEN` export that one grammar
for the cleaner and the editor. Spaces just inside the braces are dropped;
anything else in braces, or a token split by markup, stays text. Every removal
is a `DroppedContent` entry shaped as
`{ kind: 'element' | 'attribute' | 'scheme' | 'style', name, path }`, with a
1-based sibling path and the report capped at the first 256 entries. Cleaning
the output again changes nothing.

An HTML profile and the sanitizer answer different questions. The sanitizer
refuses active or otherwise unsafe content for every host. A profile narrows
that safe set to the content one host stores. It composes with the sanitizer
rather than replacing it: a profile can never admit an element, attribute,
style or link scheme that the sanitizer refuses.

`@segnavia/html-editor` is the browser-only package that defines
`<segnavia-html-editor>`, a headless visual editor bound to a profile. Like
the markdown editor it is an optional package entry that no frame bundle
imports; it uses frame's `@segnavia/frame/element-properties` and
`@segnavia/frame/base-style` entries, and `@tiptap/core` and
`@tiptap/starter-kit` are required peers. The element has an open shadow
root, installs its zero-specificity geometry once per document or shadow
root, and `unstyled` removes it.

The profile is the editor's schema: only the Tiptap nodes and marks the
profile admits are loaded, attribute parsing keeps only admitted alignments
and directions, and links are limited to the profile's schemes, so the
editor's state never holds content the profile refuses. Its properties are
`html`, `profile`, `labels`, the read-only `commands` record and `dropped`.
Setting `html` opens it through `cleanHtml`, stores the report in `dropped`
and fires `segnavia-html-dropped` when content was lost. Reading `html`
returns `cleanHtml` of the editor's serialization, so opening HTML and reading
it back equals `cleanHtml` of the input. The `html` attribute is reflected,
including after edits. Each real edit fires `segnavia-html-change` with the
new HTML; a change in command state fires `segnavia-editor-state` with the
`commands` record. The full event surface is `segnavia-html-change`,
`segnavia-html-dropped`, `segnavia-editor-state` and `error`. The first three
bubble and cross the shadow boundary. `error` is a non-bubbling `ErrorEvent`
from a failed `drawAtom`; the editor falls back to its default atom drawing.
`run(command, args)` runs `bold`, `italic`, `underline`,
`link`, `heading`, `bullet-list`, `ordered-list`, `align`, `direction`,
`undo` or `redo`. A command or value outside the profile throws a refusal
naming the profile field that admits it, and its `commands` entry is
disabled. Alignment is written as logical `text-align`; direction `auto` is
the default and writes no `dir`. `labels` override the English accessible
name per key.

Under `atoms`, each valid token becomes an inline atom: one uneditable,
selectable unit that a mark wraps whole and that serializes back to its token
text, keeping its marks. A host draws it with `drawAtom(name)`, returning a
node or a string shown as text. Without one, the default drawing is a span
with `part="atom"`, role `img`, `dir=auto` and the accessible name
`labels.atom(name)`, the name isolated by the direction resolved from the
surrounding `dir`, then `lang`, then the name. Changing `labels` or `drawAtom`
redraws the atoms in place, keeping selection and undo history. A `drawAtom`
that throws falls back to the default drawing, and the element fires a
non-bubbling `error` event naming the atom.

The editor is headless. Its zero-specificity base CSS supplies only geometry:
the host is a block, `part="editor"` can shrink and scroll, and its
`.ProseMirror` fills the block and removes the browser outline. `unstyled`
removes those rules. Hosts style the open shadow root through `part="editor"`
and default atoms through `part="atom"`; the package defines no public custom
properties.

### As-of: the day a document's data is for

A stored page, book or deck may say what day its data is for: a `fixed` date,
`current` (the day of the moment it is shown), or an `anchor` that the host
resolves to a date. The day is a calendar date in a zone and may retain the
host-supplied instant it was read from. Its zone comes from the record, then the
host's `asOf.zone`, then UTC, and never from the machine. The page, paper,
document, book, stage and thumbnail preview surfaces; the items a board draws;
browser page and deck print; and the server
renders `pagePdf`, `pagesPdf`, `pageImage`, `coverImage`, `deckPdf`,
`slideImage`, `bookPdf` and `bookPlan` take a `moment`:
now by default, or a stated moment for a replay. They resolve the day once at
their load edge and pass it to the
host's applicable `anchors.resolve`, `slots.resolve`, `MotifSource.data` and
`placements.resolve` seams. Decks do not expand motifs. The day is bindable
under the reserved slot root `asOf`.
`asOf.moment` is ISO 8601 text with the resolved zone's offset when the host
supplied a moment, and is omitted for a fixed day or when the clock supplied the
moment. The elements report it in a non-bubbling `asof` event, while `printPages`, `printDeck`, `printDeckValue`, `pagePdf`,
`pagesPdf`, `pageImage`, `coverImage`, `deckPdf`, `slideImage`, `bookPdf` and `bookPlan`
report it through `asOf.report`. A
print or render whose pages resolve to distinct days under `slots.resolve` is
refused so each day can be produced separately. An anchor the host cannot
resolve refuses, naming the anchor. A paper reports each distinct page day and
refuses distinct days when one `slots.resolve` answer would have to serve them
all. A board forwards its as-of inputs to its items and reports no day itself.

The output of `pagePdf`, `pagesPdf`, `pageImage`, `coverImage`, `deckPdf`,
`bookPdf` and `slideImage` records that one established as-of day as its
creation and modification date: in the PDF
Info dictionary and XMP, as a PNG `Creation Time` text chunk, and as XMP in
JPEG and WebP. A host moment is written as an instant in the day's zone, with
the offset in whole minutes; a fixed day, or an anchor without a host moment,
is written as a date only. A current day without a host moment, mixed days and
an absent day carry no date. Proof output remains undated.
Render time is never metadata, identical inputs produce identical bytes, and
PDFs carry neither a Producer nor a Creator.

## The seams

The library declares every seam, and hosts implement them. Nothing in the
library names a host.

For a continuous book, the host calls `bookDocument` from `@segnavia/html`
and passes its HTML and the book's title, direction, language and script policy
as a `BookView` to `<segnavia-book>`. `bookView(book)` builds that view for
either mode. A paginated view also carries `flow`, a continuous build of the
same content, and the resolved `pagination` object (paper size and margins in
millimeters, direction, number systems, recto openings, orphans and widows,
default parent pages, endnote placement, contents settings, variables and head
templates). A `BookView` carries the book's optional `asOf` policy so browser
and server book output resolve the same day. A continuous view has neither
pagination field. The frame library validates that view and
shows it in one internally scrolling sandboxed frame. A continuous view scrolls
as one document. A paginated screen uses separate sandboxed documents for pages
and flow, so each build's author CSS and ids apply natively only to that view.
The pages document composes its galley as usual. The flow document is created
on the first switch to flow, or at mount when flow is the initial layout, and
stays mounted while hidden after that. Each document reports its bounded
`data-segnavia-position` at the viewport top, and the element sends that place
to the incoming document to keep it in view. `bookDocument` models its output as a `print`, `galley` or
`flow` build: continuous books default to print, paginated books default to a
galley, and only paginated books may request flow. A paginated view uses the same composer as paginated print,
then scales its paper-sized pages to the frame's width. Its `spread` boolean
attribute and property rebuild the frame as direction-aware two-page spreads;
page one occupies its recto side after an empty leading slot. Resizing changes
only the presentation scale and does not paginate again.

A host can pass `chunks: 'parts'` to `bookPdf` for a large paginated Book. The
renderer composes the whole Book once in one tab, from the document a single
print uses, and reads the plan from it. It then prints the front matter, each
top-level body Part and the end matter in turn from that tab: each print keeps
only its chunk's papers in the page, printed papers are dropped, and later ones
wait outside the document. The composer's galley leaves the page before the
first print. The composed papers must number the plan's pages. The tab closes
before assembly, which loads each chunk once, sets its exact page sizes, joins
the chunks, offsets their named destinations, resolves links across chunks, and
writes the whole plan's single page-label tree and the Book's single outline
before one save. The composition therefore remains the authority for Contents
numbers, page references, recto blanks, running furniture and folios. Each
chunk keeps its own embedded font subsets. A host's `beforeOutput` runs once,
on the composed Book. Chunking is refused for a continuous Book and with slots,
a watermark, or a press layout; omitting `chunks` prints the Book at once.

The synthetic three-Part memory probe
(`scripts/verify/book-pdf-chunk-memory.ts`) runs planning, single rendering and
chunking in fresh Node processes and samples their process trees over idle. It
fails unless the chunked peak is at least 15% below the single peak. Its result
varies between machines, so it runs on demand rather than in the render
verification.

Paginated print uses
the server-safe `@segnavia/frame/book-document` entry, which embeds
`layoutScript()` from `@segnavia/layout` under the bridge nonce. The composer's
own functions and the layout script share one script scope, where a later
definition of a name replaces a function declared earlier, so `bun run check`
refuses a declared function that another definition of the same name replaces
(`checkEmbeddedScope`). Contents and note links are ordinary
in-page anchors handled inside the frame, and the bridge carries only its
existing key, height and ready messages unless its parent requests the bounded
selection reply available to refused-script documents. Its
`FrameOptions.failureAttribute` names the composer's refusal attribute. When
that attribute appears, the bridge sends `segnavia:compose-failure` once and
never sends ready.

While a paginated book or printed page dresses its converged plan with progress reporting enabled, the composer yields after 50 ms of work and after the final page. Without progress reporting, dressing stays in one task. Its total counts the present plan entries selected for dressing; an absent selected entry therefore completes at `0/0`. It writes `data-segnavia-compose-progress` as `pages/total`; a measure-only document dresses nothing and writes no progress. A note-overlap repair pass holds the report at its high-water mark while the total is unchanged. When repair changes the planned total, the held mark becomes the lesser of the old mark and the new total, and the final report names the repaired plan's count. The bridge sends the bounded `{ pages, total }` as `segnavia:compose-progress`, the receiving edge re-bounds it, and the current book or page generation emits `composeprogress`.

Books and printed pages use one frame composer. Printed pages never tile
content: a flow block wider than its column is clipped at the column edge. In print, every descendant of a composed text area takes `break-before`, `break-after` and `break-inside` of `auto` with `!important`: the plan has already decided every break, and Chromium would otherwise fragment a clipped window clone again and push the author's forced breaks and kept boxes below the clip. For the same reason every composed viewport (a flow window, a repeated table header, a page note) is size-contained: Chromium fragments by layout boxes, so without containment a clone whose content lays out taller than it paints, such as a scaled wrapper, would be split at the sheet edge and print the rest on the next sheet, where the clip hides it. Size containment makes the viewport monolithic without making it a containing block for fixed content. After copy fitting, source-region filling and measured-property resolution, the composer rewrites every justified `p` element using the paragraph composer style as one block line span per total-fit line. Notes are included because they are emitted as `p` elements. It measures grapheme clusters on the logical inline axis, uses language hyphenation when enabled, splits inline markup at line boundaries, and gives each non-final line its planned word spacing; written hyphens are hidden from accessibility. Paragraph styles inherit `textAlignLast` like `textAlign`. Its values are `start`, `center`, `end` and `justify`. IDML imports the last-line alignment of justified styles, resolving physical sides against paragraph direction. The composer applies the alignment to the final line span before pagination, so a page break leaves the preceding line justified. Every line takes the paragraph's base direction as the browser resolved it before composition: a valid `dir`, else under `unicode-bidi: plaintext` the first strong letter, else the computed direction. The space at a break stays at the end of the preceding line, so the text, selection and PDF text layer keep it. An inline element split across lines is cloned into each line; only the first clone counts, so a `data-variable` element yields one value with its full text and a note reference yields one reference. The original children and composed inline size make this pass idempotent and allow recomposition at a changed measure. The composer retains each line's adjustment ratio so preflight can report a line outside the paragraph's word-spacing limits without changing its breaks. This pass precedes the layout provider's galley phase so providers, pagination, held notes and window clones observe the explicit lines. It runs only in paginated book and printed-page documents: continuous and flow book views, plain pages and slides keep browser line breaking, as does a paragraph whose composer style is `single-line`.

Its measure stage pours each
flow into a galley sized from its configured text area and records block and
line boxes, including content-edge block ids. A line also records the outer
edge of painted box decoration that opens or closes on it: borders,
backgrounds, shadows and outlines on its block or block-level ancestors.
For ruled balanced directions, `PaginateBlock` or its nested `columnRuns`
entry also records `sharedColumnStart` and `sharedColumnEnd` in pixels.
These distances from the outer decoration edges to the first and last lines
reserve space once for all columns on the opening and closing fragments.
Other blocks omit them.
`planBook` and bounded layout convergence turn those measurements into page
windows cut from the full line extents, including those decoration edges. The
dress stage clones
those windows, fills parent-page furniture, and produces the composed papers.
Presentation, page markers, printed-page counting and single-paper selection
are config values; the runtime does not select behavior from a document kind.

The element emits `ready` when that bridge message arrives and emits an `ErrorEvent`
with `message` and an `Error` in `error` when loading, validation or paginated composition fails.
Book and printed-page composition also collects one bounded preflight report from values the pipeline already has, with one issue per check-and-subject id. `inline-overflow` reports the part of a flow block's box, overflowing descendants or scroll overflow that lies outside its column; the block is clipped at the column edge in books and printed pages. `hj-violations` reports each positive-measure composed paragraph whose worst line has an adjustment ratio outside −1 through +1, naming that line's word-spacing percent and the folio of the page that shows it. Region and furniture overset come from the composer dress stage; slot overset comes from the composed frame's cached, non-posting slot-fit measurement, which waits without spending its retry budget while the frame is hidden and reports once the frame is laid out; missing fonts come only from in-frame declared-face loading; missing placements come from placement resolution with its reason; invalid custom properties and fetching CSS constructs come from the one host-CSS scan, whose definition set spans the composed base, brand and document sheets, with an inline-furniture computed-style backstop for custom properties. It writes `data-segnavia-preflight`, posts `segnavia:preflight`, and the host edge re-bounds the report before the book or page element emits `preflight`; error-severity issues refuse through the existing composition failure path. The `off` profile skips collection and every channel. The authoritative bridge message list and bounds are the Security invariants in `AGENTS.md`.

Every bounded preflight report carries page or slide coverage in `coverage: { measured, total }` and slot coverage in `coverage.slots` with the same two counts. A page, slide or slot coverage shortfall produces the `coverage-incomplete` check at the bounding edge, as a warning by default and an error under `strict`; a host may set the check to `off`. Report status describes issue severity only: `errors` when any error exists, `warnings` when any warning exists and otherwise `clean`. Absent page or slide coverage is treated as complete and absent slot coverage as `{ measured: 0, total: 0 }` for compatibility at a bounding edge. Render functions have complete page or slide coverage over their requested surface; slot coverage is complete only when every marked slot was measured. `deckPdf`, `slideImage` and plain, non-composed covers run slot-overset, font-missing and coverage-incomplete checks because those are the facts those surfaces establish; all other profile checks are off there. A printed cover keeps the composed preflight report and the composer's full check set under the host profile. Deck and slide issues identify their 1-based slide number in `location.folio`, with library-written folios remaining isolated from surrounding bidirectional text, while a cover issue has no folio. Those render options resolve the same preflight profile before browser work, report the bounded result before output, and refuse an error-severity issue with its preflight refusal text. An `off` profile collects and reports nothing.

`segnavia-document` and `segnavia-stage` also accept a `profile` and emit bubbling, composed `preflight` events. Their frames, like a plain `segnavia-page` frame, run slot-overset, font-missing and coverage-incomplete checks and post one bounded `segnavia:preflight` report, which the host re-bounds. The element keeps the latest report for each page or slide, including after a lazy frame unmounts, and merges them with coverage over the total pages or slides, giving each issue its 1-based page number or the slide's deck folio. A later report for the same page or slide replaces the earlier one. The stage keys reports by slide id: a deck change keeps the report of every slide still in the deck, since a reused frame shows identical content, and drops the rest; the document clears its reports when its pages are rebuilt. An unmeasured page or slide produces one aggregate `coverage-incomplete` issue from the merged coverage. An invalid profile is refused before any state changes, and an `off` profile builds frames without the report and ignores any report that arrives.

A book's optional `css` travels with its `BookView` and is sanitized before it
is shown or printed. It never keeps an author data face; a host supplies book
fonts through `FontSource` and checks `sanitizeBookCss(css).removed` at its own save
edge, as it uses `findActiveContent` for HTML. Generated font CSS
comes first, then book CSS, then the host render `css` option, so the host
retains the final override in every render view.
Book CSS keeps structural layout rules unlayered and puts its overridable contents and notes appearance defaults in the lowest `segnavia.base` layer.

A host that serves a URL slide resolves the deck's manifest through the
server-safe bridge entry, includes both the resulting CSS and the bridge in
the served page. Its `resolveSlide` seam returns the URL as resolved content
with `bridge: true`; `bridge` is not part of a deck document and
`Document.parse` refuses such a key. The complete host recipe is in
[Host-served URL slide fonts](../README.md#host-served-url-slide-fonts).

A URL slide with cues declares `annotationCount`, an integer from 0 to 256, in
the deck document so parsing can bound every cue index. Its resolved content
must declare `bridge: true`. The stage posts the bounded `segnavia:cue` shown
indexes whenever they change, and again when the frame loads and when it
reports ready.
`bridgeForHost` trusts only its parent window, sets `data-segnavia-cues` on the
root and toggles `data-shown` on matching `[data-annotation]` elements. With no
message, or a null one, every annotation is visible; print sends no message. The host bridge's complete inbound set is `freeze`,
`release`, `inspect` and `cue`, with the bounds recorded in the Security
invariants.

The host reports the resolver's `unsupplied` failures at its own boundary.
The bridge waits for every declared face, reports `unloaded` failures, and
then tells the stage it is ready. The stage remains sandboxed without
same-origin, and its bounded failure report is trusted like every other frame message;
this adds no inbound frame message.

| Seam | Where | What the host supplies |
|---|---|---|
| `registerDiagramProvider` | `@segnavia/frame/diagrams` | A compatibility wrapper that registers the supplied offline script as the `diagram` layout provider. `@segnavia/diagrams` exports the lazy provider and its `/auto` entry registers it. |
| `Host` and `HostSession` | `capture/src/host.ts` | Session setup (`context`, `contextFor(flow)`, where the flow identity names its device), CSS to hide account details, `extras` for each flow and device (an API client, seeded data, a CLI bridge), `beforeNavigate` (wait for capacity), `observe` (watch responses), `refuseShot` (veto a broken screen), `close`. A host that declares its own `Extras` supplies the `extras` factory; only the default empty record may omit it. |
| `resolveSlide` | `DeckController` option and property; `<segnavia-player>` property | Content minted when a slide is shown: a single-use ticket URL, a signed image, a fresh shot. |
| `resolveFonts` | `@segnavia/frame/bridge` | Resolves a deck font manifest through the host's `FontSource` into embeddable CSS and bounded `unsupplied` failures for a host-served URL slide. |
| `contentFor` | `DeckController` | Resolved content for a neighbor without navigating; the stage shares the controller's prefetch cache. |
| `go`, `goToSlide` | `DeckController` | Navigate by the deck's current index or by stable slide id. `goToSlide` resolves true when the deck is on that slide afterward, and false for an unknown id or a navigation that did not land there. A navigation that waited on a navigation guard while a new deck loaded is dropped, never applied to the new deck. |
| `addNavigationGuard` | `DeckController` | Register a load and cross-slide navigation guard. Guards are awaited in registration order; the returned function removes that guard. A rejection takes the controller's `error` path. Seek policy refuses a locked target before consulting guards. |
| `readSelection()` | `<segnavia-page>`, `<segnavia-stage>` | The reader's current selection string and the document's `innerText` from a page or the stage's shown slide whose author scripts are refused. On a page, a read already posted to a document that slot filling replaces is cancelled, while a read still waiting is answered by the replacing document once it has loaded and reported ready. A stage read is refused during a pending turn and a pending read is cancelled when the shown slide changes. For a stage URL slide, resolved content declares `bridge: true` and `scripts: 'refuse'` to vouch that the host served it through `frameDocument` with author scripts refused. The bridge answers only a request from its parent. Both strings keep their document order without reordering for direction. |
| `scrollToHeading()` | `<segnavia-page>` | Scrolls to an id returned by `markdownOutline(page.body)`, resolves false for an unknown id, and refuses host-served pages and pages whose author scripts run. |
| `AnchorSource`, `anchors`; `asOf`; `moment`; `slots.resolve` | `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-document>`, `<segnavia-book>`, `<segnavia-stage>`, `<segnavia-player>`, `<segnavia-thumbnail>`, live `<segnavia-board>` items, `printPages`, `pagePdf`, `pagesPdf`, `pageImage`, `coverImage`, `deckPdf`, `slideImage`, `bookPdf`, `bookPlan` | The host offers named anchors and resolves one from the surface moment, current calendar day and zone. The slots resolver receives the one established `AsOfDay` and returns the fill for that preview, print or render load. Missing, unoffered, null and invalid anchor answers refuse with the anchor and requested day. |
| `MotifSource`, `motifs` | `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-document>`, `<segnavia-book>`, page `<segnavia-thumbnail>` views, live board page, paper and book items, `printPages`, `pagePdf`, `pagesPdf`, `pageImage`, `bookPdf` | Reusable designed content by key and optional pinned revision, plus per-placement live data and allowed authored link origins. The optional `placed` callback receives the chosen versions, motif fonts and unavailable binding paths. Book section HTML expands motifs before its screen or PDF document is built; page and book parent-page furniture use the same printed-page context. Decks and slides do not expand host motif placements; their library `segnavia:logo` placement needs no source and does expand. |
| Printed document | `<segnavia-page>`, `pagePdf`, `pagesPdf` and browser `printPages` | A printed document holds designed pages, flowing sections and records in author order. A section may name a geometry from `style.pageGeometries`, so the document can compose several papers. Its folios come from the section plan's counted and restart settings; parent rules choose each page's parent, face and side. Named parent pages supply binding-relative logical margins and inherited named regions on `blockStart`, `blockEnd`, `inlineStart` (binding) or `inlineEnd` (outer). The built-in `head` and `foot` names use the two block edges. Each region becomes a `data-segnavia-region` box; this parent-page furniture is distinct from a template's `data-region` content target. The composer measures content in each section's paper-sized boxes, resolves declared variables and named head templates for each planned page, and fills every parent region through `fillRegion`. Composition waits for fonts and images, and printing waits for the composer; failures and page-limit overruns are refused. |
| `css` | `<segnavia-stage>`, `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-player>`, render options | House style. |
| `playerCss` | `deckVideo` render options | The host's player-chrome stylesheet over documented parts and custom properties. The video tab adds it to its document, outside the player's shadow-root geometry CSS. It takes no external resources: `url()` and `@import` are refused. |
| `cspExtra` | `<segnavia-stage>`, `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-player>` | The host's own CSP emitted as a second policy that is enforced independently and can only narrow the frame's policy. |
| `forms: 'refuse'` | `<segnavia-stage>`, `<segnavia-page>`, `<segnavia-book>`, `<segnavia-paper>`, `<segnavia-document>`, `<segnavia-thumbnail>`, `<segnavia-board>`, `<segnavia-player>` / `DeckController` and print-document options | Omits `allow-forms` from a `scripts: 'sandboxed'` author frame. Without the option, scripted frames keep `allow-scripts allow-forms`; `form-action 'none'` remains in the frame policy in both cases. |
| `serveFrame` | `<segnavia-page>`, `<segnavia-book>`, `<segnavia-printed-pages>`, `<segnavia-paper>`, `<segnavia-player>` / `DeckController`, `<segnavia-board>` and bridge-carrying thumbnails | Receives `{ html, policy, kind }` and returns an HTTP(S) URL that serves that exact single-use frame document; multiple policies are joined with `, `. A host must expire unfetched superseded writes. For served `scripts: 'sandboxed'` documents, `script-src 'self'` binds to the serving origin, which should be dedicated and serve no unintended executable content. Without the option, frames use `srcdoc`. Bridgeless thumbnails and browser printing remain on `srcdoc`. |
| `followLinks` | `<segnavia-page>`, `<segnavia-book>`, `<segnavia-printed-pages>`, `<segnavia-paper>`, `<segnavia-stage>`, `<segnavia-player>`, `DeckController` and live `<segnavia-board>` items | The `LinkPolicy` a followed link must satisfy. A frame that refuses author scripts keeps its page and the element raises `segnavia-link-follow` with `{ href }`; without the option a click behaves as the sandbox leaves it. Thumbnails, printing and server rendering never report. |
| `scripts` | thumbnails, page preview, playback and render | A thumbnail always uses `refuse`; `<segnavia-page>` uses the page's mode, playback uses the deck's mode, and render uses the document's mode except that its margin layer uses `refuse`. A registered layout provider runs in every mode, including `refuse`, because its script carries the frame nonce, so layout-measuring code belongs in a provider. |
| `alertLabels` | `<segnavia-page>`, `<segnavia-markdown-editor>` | Host overrides for the library-written GitHub alert labels in converted Markdown; locked editor views pass them to their nested page. |
| `newId` | `<segnavia-page>` property; page and book render options; React page prop | The host's id function, passed to `Document.parse` when a page loads, so nodes and blocks missing an id get the host's ids. The function may receive the owning node id as an optional argument when it mints a block id. Setting it re-parses a page held as raw input; set it before `page`, or pass a stable function. A page loaded as an already-parsed value keeps its ids. |
| `labels`, `frameTitle` | `<segnavia-player>`, `<segnavia-stage>` | The player's words and the localized frame title. `defaultFrameTitle` supplies the English default, and the position is recomputed after a reorder. |
| `--segnavia-*` custom properties | stage, page, paper and player | Headless surfaces retain their plain token defaults, including annotation color, cue fade, transition duration and transition fit scale. `--segnavia-keep-with: next \| previous` keeps an inline element with the adjacent word on its line, or a block element with the adjacent block on its page or column. `--segnavia-shot-backdrop` supplies the plain canvas behind contained images and shots. `--segnavia-heading-scroll-margin` is a length offsetting where a heading lands for a host's sticky chrome and defaults to `0px`. The styled player accepts only geometry through `PLAYER_STYLE_PROPERTIES`: rail size, stage gutter, fit reserve, bar height, control size, play size and caption size. Appearance belongs in host CSS and reaches video through `playerCss`. |
| Item-settings custom properties | `<segnavia-item-settings>` | The Fields panel reads `--segnavia-radius` (`0`), `--segnavia-label-size` (`.85rem`), `--segnavia-title-size` (`.95rem`), `--segnavia-title-weight` (`600`), `--segnavia-control-size` (`2.25rem`), `--segnavia-control-padding-block` (`.4rem`), `--segnavia-control-padding-inline` (`.6rem`) and `--segnavia-button-padding-inline` (`.75rem`). Its spacing scale is `--segnavia-gap-small` (`.25rem`), `--segnavia-gap-medium` (`.5rem`), `--segnavia-gap-large` (`.75rem`) and `--segnavia-gap-xlarge` (`1.25rem`). Keyboard focus uses `--segnavia-focus-ring-color` (`--segnavia-accent`, then `currentColor`), `--segnavia-focus-ring-width` (`2px`) and `--segnavia-focus-ring-offset` (`1px`). Unset properties preserve the panel's default layout. |
| `neighbors` | `<segnavia-stage>` | Whether previous and next frames remain mounted, inert and visually hidden when author scripts are refused. A deck with sandboxed scripts mounts no neighbors because a running author script in a hidden frame could take the page's keyboard focus. On a turn, its inert, assistive-technology-hidden `data-incoming` frame loads at the minimum nonzero opacity beneath the `data-active` frame, so Chromium draws it without a visible trace through a transparent active slide. After load and two parent animation frames, the incoming frame moves above the active frame for the configured transition, becomes active, and the outgoing frame is removed. A bounded timeout completes a stalled swap, and a later turn cancels one still pending. Reloading an open deck rebuilds a mounted frame when its resolved content, scripts mode, host CSS, extra CSP or form refusal changes, while keeping the selected id and leaving the address unchanged. A bridge-declared frame that misses ready stays mounted through rerenders of its resolution and is rebuilt when the slide next resolves; a late ready recovers it. The visible frame and its annotations keep the deck's direction. |
| `segnavia-frame-mount`, `segnavia-frame-release` | `<segnavia-stage>` | Frame lifecycle events with detail `{ slideId, content }`, where `content` is the exact resolved object used by the frame. |
| `transition`, `transition-duration` | `<segnavia-stage>`, `<segnavia-player>` | A host override for deck turns. Kind is `none`, `fade` or `slide`; duration is an integer from 0 to 2000 milliseconds. The object property takes precedence over the two independently read attributes. Invalid attribute values are ignored. Reduced-motion readers always receive an instant turn. |
| `refusal`, `data-refused`, `refusalchange` | `<segnavia-stage>` | The refusal that still applies to the attached controller's current deck and shown content, its code mirrored for host styling, and a non-bubbling event whenever its identity changes or clears. Replacing or detaching the controller clears it. A deck refusal clears when another deck loads. A controller slide refusal applies only while that slide and the same resolved content remain current. A frame refusal belongs to that slide's pooled frame and appears whenever the slide is shown with the same content; a late bridge ready signal clears one caused by `BridgeReadyTimeoutError`, while a frame refused for another reason stays refused. The headless stage adds no refused-state appearance; `<segnavia-refusal>` supplies the styled panel used by the player. |
| `keys` | `DeckController` option | `'stage'` for stage-local keys or `'page'` for bounded page-wide arrows and page keys. In page mode, form fields retain arrows and page keys, while Escape still ends an in-window presentation. Arrows follow reading direction. |
| `playback`, `captions`, `seek`, `completeAt`, `setMuted`, `setCaptionsVisible` | `DeckController` options and methods | A host may override the deck's segmented or continuous playback mode and caption policy, position the pure deck timeline, and expose viewer sound and caption choices. The `seek` policy is `'free'` by default; `'furthest'` clamps position seeks to the fully watched reach and silently refuses forward slide navigation beyond it. `completeAt` is in `(0, 1]` and defaults to `1`. `setPlayerOptions` can change `playback`, `captions` and `seek`. Viewer choices share one guarded local-storage record and can be disabled with `persist: false`. `load`, `loadUrl` and `loadDeckValue` accept a base string or `DeckLoadOptions { base?, watched? }`; edition reloads replay those recorded options. |
| `watched`, `seek` | `DeckState`; `<segnavia-player>` property | `DeckState.watched` reports `{ ms, share, reach, complete }`: merged played time, its weighted deck share, the furthest position preceded entirely by watched content, and whether `completeAt` has been reached. `seek` reports the active seek policy. Loading resets watched state before installing that load's optional seed. The player's `watched` property supplies a seed to its next `src` load and is then cleared, including when that load refuses. The player starts a `src` load in a microtask, so `watched` and `src` set in the same task apply to that load in either order. A seed that fails validation dispatches `DeckRefusedError` with the `RangeError` as its cause, and the load rejects without fetching. |
| `complete` | `DeckController` event | Fires once per loaded deck, after the `change` that first reports `watched.complete`, with detail `{ watchedMs, share }`. Skipping under the free policy does not count as watched time. |
| `actions`, `below` slots | `<segnavia-player>` | Host chrome beside the built-in actions or below the control bar. Presentation hides the rail, the `below` slot and the host `actions`; it keeps the built-in controls. |
| `connectWindow`, `disconnectWindow` | `DeckController` | Resume or suspend the controller's hash and page-key listeners. A disconnected player stops presentation, pauses playback and suspends its controller's listeners; reconnecting resumes the listeners but not playback. A disconnected stage does the same for a host-owned controller, while a stage-created controller is destroyed. Moving either element in the DOM therefore preserves its usable controller in a paused state. |
| `present`, `stopPresenting`, `presenting`, `data-presenting` | `DeckController` and `DeckState` | The element to present over the window, the exit operation, readable state and the `data-presenting` host styling hook. |
| `fit="viewport"`, `reserve`, `fitted`, `segnavia-fit` | `<segnavia-stage>` | Window fitting, fixed block-start and block-end room in CSS pixels, and the resulting scale and size. Inline padding and block edges follow CSS writing direction. |
| `inline` | print options | A way to turn a slide's image path into a data URL for offline rendering. |
| `title`, `labels.noSpeakerNotes` | print options | An escaped document `<title>` (the deck title by default; omitted when empty), and the placeholder printed on a notes sheet that has none when some other slide has notes. |
| `printDeck`, `printDeckValue` | `frame` | Browser deck-print entries. `printDeck` takes a Document and resolves its edition and brand before lowering it. Mirroring `load` and `loadDeckValue`, `printDeckValue` takes an already-lowered `Deck`, uses its supplied brand, and has no `edition`, `brands` or `newId` options. Both then resolve the as-of day, fills, limits and notes font through the same print path. |
| `notesFont` | print options (`printDeck`, `printDeckValue`, `deckPdf`, `printableDeck`) | An app-font name for the notes sheet's number and notes text. `printDeck`, `printDeckValue` and `deckPdf` resolve it through `FontSource` (`fonts` in the browser, `fontSource` on `deckPdf`) and embed a supplied face as `data:` in the notes head, so the notes print alike on every machine. The library builds the notes document, so a `{ present: true }` answer cannot provide its face: the notes head receives only the `--segnavia-font-<name>` property, no `@font-face`, and an `unsupplied` failure is reported while the sheet uses its fallback. `printableDeck` does not resolve the face: pass the `{ family, css }` from `resolveNotesFontCss` as `notesSheetFont`, or print with `printDeck` or `printDeckValue`, or render with `deckPdf`. With no name, the sheet uses `sans-serif`. A name the source does not know is also reported as an `unsupplied` font failure and the notes print at the fallback. A name that is not an app-font name, a named font without a `FontSource`, or a named `notesFont` on `printableDeck` without `notesSheetFont`, is refused before rendering with a message naming the font and what clears it. |
| `notesSheetFont` | `printableDeck` | The resolved `{ family, css }` from `resolveNotesFontCss`. `printDeck`, `printDeckValue` and `deckPdf` pass it. A named `notesFont` without this value is refused; print with `printDeck` or `printDeckValue`, render with `deckPdf`, or resolve it with `resolveNotesFontCss` and pass the result, to clear the refusal. |
| `fonts` | render options | Faces to embed, either from bytes or by an approved font URL. An optional `unicodeRange` is a CSS unicode-range list so same-family, same-weight, same-style faces each draw their own script. A byte-backed collection face carries its PostScript name so the named face can be extracted before it reaches Chromium. URL faces are fetched through `assets` during an offline render. |
| `FontSource`, `fonts` | `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-document>`, `<segnavia-stage>`, `<segnavia-player>`, `DeckController`, page and slide `<segnavia-thumbnail>` views, live board page and paper items, `<segnavia-book>`, `printPages`, `printDeck`, `printDeckValue`; render `fontSource` on `pagePdf`, `pagesPdf`, `pageImage`, `bookPdf`, `deckPdf` | App fonts by the host's name. `font(name, { signal })` returns the family, faces and optional generic, or `undefined` if unknown. A face carries either `data` bytes or an absolute `url`; a URL must be under an approved `font` origin and path and is serialized from its canonical parsed form before entering style text. Every frame references the same URL so the browser can share one download, while a byte face remains embedded as `data:` in each frame. Server renders answer URL requests through `assets`. `FontCatalog` describes byte-backed answers once. `catalogFontSource` adapts a byte loader, `urlFontSource` fetches in the host process, `directoryFontSource` reads beneath one server root, `googleFontSource` fetches Google Fonts CSS and subset bytes in the host process, and `fontSources` asks complete sources in order without merging their faces. Each ready-made source caches a loaded family for its lifetime, evicts rejected loads, and defaults to 16 MiB per face and 32 MiB per family. A collection face names the face to extract with `postscriptName`. Supplied faces of one family and style cover a declaration together over their CSS weight bands and Unicode ranges. `fontCoverageGaps` subtracts their union from the declared region; a face without a weight is weight 400, and one without a Unicode range covers every code point. A font the source does not know, or a gap its faces leave, is reported as an `unsupplied` font failure naming the uncovered weight and range while composition continues at the fallback. Supplied faces the document does not declare are still embedded. A source may instead return `{ family, present: true, faces: [] }` when the target author document already loads the face; the resolver then emits its family property without another `@font-face` rule or an `unsupplied` failure. An answer whose font has no non-empty `family`, whose `faces` is not an array, or one of whose faces has no non-empty `family` is refused before any face is matched, `present: true` answers included, with a message naming the app font and the missing field. Page CSS uses `var(--segnavia-font-<name>)` and never spells the family. A stage resolves the deck manifest again only when the fonts, font source or origins change, reuses a successful resolution across loads, retries a rejected resolution on the next load, gives the CSS to each HTML slide frame and reports the bounded resolution failures once for each load; repeated load-failure reports from its pooled frames are deduplicated for that load. Bridgeless slide thumbnails receive the CSS but cannot report failures. URL slides remain host-served. A local font's fallback is also an app font. When a page, its placed motifs, or a book names an app font directly or as a local fallback and no `fonts` option / `fontSource` is supplied, the library refuses with `FontRefusedError` naming the place and the font; supply a `FontSource` to clear it. A library-generated notes sheet cannot use a present face and reports it as `unsupplied` as described by `notesFont`. |
| `StyleSheet.fonts`, `fontLoad`, `fontfailure` | document style; render `fontLoad` on `pagePdf`, `pagesPdf`, `pageImage`, `bookPdf`, `deckPdf`, `slideImage`; the `fontfailure` event on `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-stage>` and `<segnavia-book>` | `StyleSheet.fonts` is a font manifest keyed by font name. An app entry is `{ faces, generic? }`, each face a `FontDeclaration` with optional `weight` (an integer from 1 to 1000 or an inclusive `[min, max]` range), `style`, `unicodeRange` and `script: 'hebrew'`. Overlapping weights with the same style and Unicode range are duplicate declarations. A local entry is `{ local, fallback }`. A Hebrew face with no range covers `U+0590-05FF,U+FB1D-FB4F`. `Document.parse` refuses an unknown field, a malformed range, an out-of-range weight and duplicate faces, naming the font and face. Each declared face is checked twice with the same coverage rule: against what the source supplied (`unsupplied`), and in its page, book or printed-page frame (`unloaded`). The frame loads every face whose weight-and-code-point region intersects the declaration, removes a face that fails to load from the covering set, and reports the resulting gaps before composition. Printed pages resolve and embed app-font CSS through the same path as ordinary pages. The frame writes its failures to the root `data-segnavia-font-failures` attribute and posts the bounded `segnavia:font-failures` report. A `FontFailure` names the font, family, uncovered weight, style and range, and its reason. Render merges both kinds and calls `fontLoad.report({ failures })`, and an element dispatches `fontfailure` with `detail.failures`, bubbling and composed; this includes a printed Document shown by `<segnavia-page>`. The `font-missing` preflight subject includes the gap's weight and range. No callback means no report, and a failure never stops composition. |
| `BrandSource`, `brands` | `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-board>`, `DeckController` and `<segnavia-stage>`; render `brandSource` on page, book and deck entry points | A host resolves a document's brand name to a strict `Brand`. The resolved sheet is layered whole as `segnavia.brand`; an unknown or invalid brand refuses instead of rendering unbranded. A board brand defaults each item that names none, while an item's own brand wins whole. Elements that receive a `Document` resolve before lowering. A book view, `loadDeckValue` and `printDeckValue` take already-lowered values and use their supplied `brand`; a host that lowers directly calls `resolveBrand` first. |
| `font` | `@segnavia/idml` import options | The host synchronously maps each distinct IDML family and style pair to an app or local font reference while importing. Local answers include an app-font fallback, which the importer also declares separately on the document. Returning `undefined`, or omitting the seam, leaves the font unmapped and reported: it emits no `font-family`, but known weight and italic intent from the IDML style still apply to the inherited family. |
| `asset` | `@segnavia/idml` import options | While importing title blocks and the designed pages of art no story reaches, the host is called synchronously at most once per distinct linked URI across the whole import and may return inline SVG markup. The importer reports active content in the raw markup by URI, sanitizes it, and places the clean result in the linked frame's sized slot. Returning `undefined` leaves the slot empty, and the importer never reads or fetches the URI. Each image address sanitizing drops is also reported by URI. The art of a page the host named as a chapter opener is asked for and sanitized the same way, but fills no slot: a lone `img` gives its `src` as the opener's artwork address and a lone `svg` becomes a `data:` URL, while a file sharing the image with other items must be carried as data. An opener-page link left unanswered is reported as `opener:missing asset`, and the page keeps its title block. |
| `origins` | `@segnavia/idml` import options | The approvals of the `origins` row below, applied to the `asset` seam's markup and to the imported document's active-content judgment. A kept address is only stored: it displays and prints where the host also approves it in the frame or render `origins`, and an offline render refuses unless the `assets` seam answers it within `limits.assets`. |
| `localFonts` | frame `packLocalFaces`; render `pagePdf`, `pagesPdf`, `pageImage`, `bookPdf` | JSON-safe local faces sent with one render: family, format, optional weight, style and PostScript name, and base64 bytes. Their host-set count and decoded-byte ceilings are `limits.localFonts`; `DEFAULT_LIMITS` supplies 64 faces and 32 MiB when either is absent. Frame and render enforce the resolved values, and render also validates each signature. Render embeds only families named by the page, its motifs or the book, and releases the decoded faces when that call ends. A `FontSource` is still required to establish each local reference's app-font fallback. The report callback lists each named local family that used its fallback; a missing local face never refuses the render. Neither the render library nor a host may persist, cache or log the transport, its bytes or its installed-font metadata. |
| `fontReferenceRefusals` | `@segnavia/html`; host save path | The host calls it at save with the page HTML, its fonts references and the known app names, and shows the refusal strings as-is. |
| `readLocalFonts`, `packLocalFaces` | `@segnavia/frame/local-fonts` | Named local fonts from the Local Font Access API, where the browser offers it (Chromium desktop with permission). Both functions accept a document's optional `FontManifest` directly or an array of `FontReference`s; `fontManifestReferences` from `@segnavia/format` (re-exported from `@segnavia/frame/fonts`) performs the browser-independent conversion. The host calls `readLocalFonts` from a user gesture and passes returned `faces` as `fonts.local` for browser output alongside the `FontSource` that establishes every app-font fallback. The API's PostScript name selects a face when its blob contains a collection; the extracted bytes, rather than the collection size, count toward the transport limit. Unavailable entries (`unsupported`, `denied`, `not-installed`, `unreadable`) carry the declared fallback so the host can tell the author before printing; the library never prints the notice. `packLocalFaces(faces, fonts, limits?)` selects only faces named by the page and motifs and produces the JSON-safe transport for one server render; it refuses past the bound, naming the face and the limit. Callers without the API, permission or a named face get the fallback. |
| `Limits`, `limits` | page and book documents; browser print, render options, `packLocalFaces`, `exceedsLimits`, document descriptions | One value models the measured ceiling (`pages`, `sheets`, `bytes`, `slides`, `slideBytes`, `notesBytes`, concise-description block-text Unicode code points, local-font count and bytes, and `assets.bytes`/`assets.each`) separately from its source. The default `limits.pages` is 500 composed papers for a printed document or book. A document may declare a higher `limits.pages`, while a host page limit binds only when it is lower than the document's limit or the default; the default-limit refusal is `The composed flow is 501 papers, above the pages limit of 500; declare a higher limits.pages on the document, or shorten the content to clear this refusal.` At the `bookPdf` option edge, `Plan.parseStructure` checks a supplied plan's shape and aligned folio arrays without applying a page ceiling because the book is not known yet. Once the filled book is known, render checks that plan, or a plan re-read after composition, against the resolved document and host page limit; a page excess is a `RenderLimitError` with its structured `exceeded` entry. A document may also declare `descriptionTextChars`; asset limits are host-only and default to 50 MiB per document and 10 MiB per asset. `resolveLimits` takes the smaller document/default and host ceiling for both, records which source binds pages, supplies local-font, asset and description-text defaults, and leaves other absent host measures unbounded. `parseLimits` validates each source at its entry edge. `bytes` applies to files the renderer produces; browser printing has no file bytes to measure. Every enforcement path obtains its text or in-frame template from the format-owned limit refusal formatter, which names the measure, value, binding setting and clearing action. Direct refusals carry their ordered measure, limit, actual value, optional location and unchanged sentence in an `exceeded` list; that list names the limit refusals among all reasons when a render refusal aggregates limit and non-limit reasons. Limit refusal classes that extend `Refusal` also carry one `limit` cause per exceeded entry in `refusals`. Format exposes `LimitExceededError`, frame keeps local-font limit refusals catchable as `FontRefusedError`, and render exposes `RenderLimitError`, which remains a `RenderRefusedError`; `isLimitExceeded` recognizes each through the same structured list. Refusals composed inside sandboxed frames remain bounded text across the frame boundary. Concise document descriptions are the exception: they bound a view and refuse nothing. |
| `Imposition` | print and render options; a printed `Document`'s `imposition` | The paper, grid, sides and flip of the host's label stock or card. Optional crop marks stay outside every cell bleed, shorten or report omission when paper margins are narrow, and may add corner marks in usable gaps. A `fold` makes the cells panels of a single two-sided piece. `markColor` is black by default or registration color so the marks print on every plate. Imposed marks are drawn by PDF rendering, as single-page marks are; browser printing does not draw either. |
| `Watermark`, `watermark` | `pagePdf`, `pagesPdf`, `bookPdf`, `deckPdf`, `stampPdf`, `pageImage`, `slideImage`, `coverImage` | A text or image overlay on all or selected 1-based physical reader pages. Text inherits the document CSS, resolved fonts and direction unless `lang`, `dir` or `font` overrides it; generated text is isolated. Opacity defaults to 0.15, size to 60% of trim width, position to the center on both logical axes, and rotation to the trim diagonal mirrored for right-to-left text. The separate layer uses the ordinary offline asset policy. It is stamped over each selected reader page as a PDF `/Artifact` with pagination/watermark properties before finishing; imposed output is stamped before reader pages are placed on press sheets. An image render draws the same markup in a top-layer overlay immediately before capture, and an unapproved watermark image or one that fails to decode refuses the render. Book numbering includes front matter. Each deck notes sheet, including an overflow sheet, takes its own physical number; without notes, the physical number is the slide number. |
| `PAPER_METADATA`, `PAPER_GROUPS`, `PrintSetting`, `PrintSettingInput` | `format`, paper picker and hosts | Display names, sold-unit sizes and stable picker groups for every named paper; a tolerant stored-setting reader and a strict writer. Custom paper sides are normalized to millimeters and limited to 10–2000 mm by `Paper` itself. Picker labels can replace every displayed string. |
| `<segnavia-paper-picker>` | `frame/controls` and React | A grouped named-paper select, bounded custom width, height and unit fields, and a portrait/landscape toggle. The host supplies and persists its `{ paper, orientation }` value; `change.detail` carries the next value. |
| press profile | render options | A CMYK or greyscale ICC profile, as bytes, and a report callback for the destination, residual authored RGB images and conversion counts read back from the output. |
| `protection` | `pagePdf`, `pagesPdf`, `bookPdf`, `deckPdf`, `stampPdf` | AES-256 PDF protection applied after every other finishing pass. `ownerPassword` is generated from 32 random bytes when absent and is never returned; `openPassword` is optional. `permissions.print` is `none`, `low`, or `high` (default), while `copy`, `modify`, `annotate`, `fillForms`, and `assemble` default to false. Accessibility extraction is always allowed. The encrypted bytes receive the final byte-limit check. |
| `stampPdf` | render | Watermarks and/or protects PDF bytes supplied by the host. It preserves the received page, document structure, outline, annotations and language while placing the watermark in each page's viewed trim, crop or media frame and respecting `/Rotate`. Image watermarks use the host's `origins`, `assets` and `assetBudget` seam under the ordinary offline asset policy. A text watermark uses `watermark.font`, then the first family in `fonts`, then `sans-serif`. `limits.input.bytes` defaults to 100 MiB and bounds the file before parsing; `limits.input.streamBytes` defaults to 16 MiB and bounds every decoded object and cross-reference stream stage. Both limits are host-only. Received PDFs are never allowed to fetch external references. Stamping a digitally signed PDF changes its bytes, so its original signature no longer validates. |
| `proof`, `proofImage` | render options and renderer | A page, slide or supplied image shown as it will print through a CMYK press profile. The proof is the decision tool: no gamut report or per-image warning is produced. |
| `VoiceProvider`, `InlineIpaForm`, `alignedProvider`, `VoiceSynthesisOptions` | `voice` | A speech engine and, where it gives no timings, an aligner. A provider may declare the inline IPA form its model reads as `phoneme-tag` or `slashes`; `alignedProvider` takes that fact from the host. Per-synthesis voice settings and an optional abort signal cross the provider seam as plain options. `alignedProvider` forwards them to synthesis only because its alignment seam takes no options. Narration checks the signal again before writing audio or timings. |
| `Lexicon`, `lexiconProvider`, `publishElevenLabsLexicon`, `archiveElevenLabsLexicon`, `pronunciationDictionaries` | `format`, `voice` | The host's pronunciation list. A term is one or more words separated by single spaces. `lexiconProvider(inner, lexicon, { phonemes: true })` previews entries with IPA in the inline form declared by the provider, respells entries without IPA, and merges the engine-word run produced by each replacement back into the script caption and its full timing span; ordinary use respells every entry. The wrapper does not declare an inline IPA capability of its own. `publishElevenLabsLexicon` creates a dictionary or replaces an existing dictionary's rules, orders longer terms before terms they contain, returns its id and version id, defaults its rules to case-sensitive matching, and accepts a case-sensitivity setting and abort signal. A case-insensitive publish refuses colliding terms with `LexiconCollisionError`. `archiveElevenLabsLexicon` retires a dictionary by id. Both entry points expose refused requests as `LexiconRefusedError` with the provider status and reason. The dictionary is passed to the ElevenLabs provider. |
| `prefix`, `links`, `linkOrigins`, `dataFonts`, `origins` | `html`, frame and render options | `origins` adds `{ origin, kinds, pathname? }` approvals for `script`, `style`, `font` and `image` fetches without replacing `DEFAULT_ORIGINS`. An approved origin must be potentially trustworthy and expressible by a frame CSP source: https, or http on `localhost`, a `.localhost` name or an address in `127.0.0.0/8`; the default approvals remain https-only. IPv6 loopback is refused because a frame's CSP cannot carry an IPv6 source. The same potentially trustworthy origin admission applies to `linkOrigins`; because the Markdown link policy allows `http:`, listing a loopback http origin there admits Markdown http links to that origin. Approvals are additive and never narrow a built-in or host approval, so a pathname on a built-in origin does not restrict that origin's existing unscoped approval. Otherwise, a `pathname` limits the approval to that exact, case-sensitive path or its whole-segment descendants; approvals for an origin and kind combine. A readable prefix uses canonical RFC 3986 path characters, while an unreadable prefix, a dot-segment escape or a literal `%2F` or `%5C` in the parsed path approves nothing. This separator check cannot see a server that decodes again (such as `%252F`) or treats `;` as a path parameter, so a prefix is a directory boundary only on a server that decodes once. Google Fonts styles and files are approved by default; Fontsource styles at `https://cdn.jsdelivr.net/fontsource/css` and font files at `https://cdn.jsdelivr.net/fontsource/fonts` are approved by default for their respective kinds; Iconify, Unsplash, Unsplash+ and Pexels image origins are image-only. The five default script CDNs are script-only and require exact versions, including under a path prefix; the jsDelivr Fontsource approvals above are separate style and font approvals. Every author frame derives its CSP from the same policy. A path prefix is exact during sanitizing and offline rendering, but CSP does not check a source expression's path after a redirect in a browser frame. `assetOriginRefusals` returns one `AssetRefusal` per refused reference, with its authored `url`, optional parsed `origin`, `kind`, stable `reason`, human `message` and separate clearing `advice`; `adviceFor` is `author` or `host` according to who can act on that advice. Relative CSS fetches and script sources on script-refusing frames are included, while a CSS fragment reference such as `url(#x)` is not an asset fetch and is not reported. A render refuses on every reported refusal except `scripts-off`, because a refused-script frame never runs the script. `originDecision` returns the same record on its refused branch. `sanitizeNamingImages` returns what `sanitize` does with one such record of kind `image` for each place an image address was removed: `img` `src` and `srcset`, a picture's `source` `srcset`, `video` `poster`, an image input's `src`, SVG `image` and `feImage` links, `background` and CSS `url()`. Each candidate of a removed `srcset` is named, and an address no approval would keep where it stands has the reason `removed-markup`. The `data` of an `object`, `embed` or frame is a document's address and is not counted. The other fields govern bindings, link elements and author-written data fonts independently. |
| `assets` | render options | The host's async `Assets` seam, exported from `@segnavia/render`, answers an approved author asset with an `AssetAnswer`, also exported from `@segnavia/render`. For author HTML containing `<img src="https://app.example/media/logo.png">`, the host can call `renderer.pagePdf(page, { origins: [{ origin: 'https://app.example', kinds: ['image'], pathname: '/media' }], assets: async (url, { signal }): Promise<AssetAnswer \| undefined> => { const response = await fetch(url, { signal }); if (!response.ok) return undefined; return { body: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'application/octet-stream' } }, limits: { assets: { each: 10 * 1024 * 1024, bytes: 50 * 1024 * 1024 } } })`. The renderer never fetches the URL itself; the `assets` answer carries bytes and a content type, and an unanswered URL refuses the render. Author asset URLs must be absolute URLs at CSP-expressible potentially trustworthy origins, so relative URLs, non-loopback HTTP URLs and IPv6 loopback URLs are refused; `pathname` is optional, and `limits.assets` is host-only. Chromium remains offline, blocks service workers and refuses request types outside the four fetch kinds. |
| `slots`, `SlotSource` | Page, deck, paper/document viewers, thumbnails, browser print and render options | A host registers named sources whose `fields` identify the slot keys they supply and whose abortable `list` returns fills. For an item, the host passes the selected source fill as `source`, the selected hand fill as `fill`, and the design's own values as `overrides`. Values resolve in order from design overrides, hand fill, source and then the declaration's placeholder for display only. It may also supply an async `resolveAsset` seam and a report callback. `@segnavia/format` exports `SlotKey`, `SlotValue` and `FillValues` schemas, the same rules declarations use, for hosts that validate fill values. The resolver receives an `AbortSignal`, which the host should honor so timed-out rendering work stops promptly. Item HTML uses the fixed `slot` binding prefix, so filling is the existing inert `@segnavia/html` transform before a frame document is built. Paper and document options may add item-level `declarations`; those merge with declarations on their pages. `printPages`, `printDeck`, `printDeckValue`, `pagePdf`, `pagesPdf` and `deckPdf` also accept `fills` instead of a single `fill`/`source`: one copy of the item per entry, in entry order, in one print document or PDF. Giving both is refused. A copy that would be refused (required unfilled, overflowed or unmeasured refuse slot, or scripts) refuses the whole job before any output, listing every refused entry by fill id or index with its slot keys and states; `skipRefused` prints the remaining copies and reports each entry, including refused ones, and still refuses when none remain. Every copy counts against the existing page, sheet and render limits. |
| `placements` (`resolve`, `report`) | Page, paper, document, book, deck player and thumbnail elements; live board items; `printPages`; page, book and deck render options | The host resolves placed assets to offline values and may receive reports for placeholders. `ResolvedPlacement` is the media/page subset HTML can consume; frame's `ResolvedAsset` adds the existing resolved deck, paper, book and shot board values. |
| `pageWidths` (`standard`, `wide`) | Page, paper, document, book, thumbnail and board elements; `printPages`; page and book render options; React properties and descriptors | Optional CSS-pixel measures for the named flowing widths. Missing values use `PAGE_WIDTHS`: standard 1024 and wide 1440. A named page caps its inline size at its measure, centers with logical margins and reflows below the cap. A numeric flowing width remains exact. A full page has no measure and follows its host, while render and placement resolution use the standard width as its viewport. `resolvePageWidth` is the one policy used by screen, print, render and placement resolution, so an override changes all of them together. |
| `<segnavia-item-settings>`, `attachItemSettings` | `frame/item-settings`, React and Vue | An opt-in browser entry defines a headless panel the host places anywhere. Properties are the merged `declarations`, `fills`, selected fill id, per-design `overrides`, optional source fill, optional live `SlotReport`, `ItemSettingsLabels` (partial sets fall back to English), and optional `controls`. The four control renderers are `fillSwitcher`, `field`, `asset` and `action`; each receives its fill-list or slot-field view together with resolved `dir` and labels, plus the callbacks for that kind, and returns `{ element, update(view), dispose() }`. The asset view's `canPickAsset` says whether a picker is available. Actions identify `override`, `use-source` or `design-only`. Controls remain keyed by slot and the fill switcher by Fields section, so a render updates the same element and preserves its state and focus; a removed slot, replaced renderer or disconnected element disposes them. Renderer functions must be stable across renders, defined at module scope or memoized: a new renderer function is a replacement, so its controls are disposed and created again. The panel stamps `data-slot` on slot controls and `data-action` on actions. A host owns keyboard behavior inside its returned elements. Omitted renderers use the native controls. It emits `segnavia-fill-select` with the selected id and emits the bubbling, composed `segnavia-fill-input` with the edited `Fill` on every fill edit before saving; neither event is sent for a fill still being created under a provisional id. `addSection({ id, label, render(container, context) })` appends a named section; `render` receives a snapshot `{ declarations, fills, fill, overrides, source, report, labels, dir }` and is called again, after the container is emptied, when any of those inputs change. The disposer removes the section and empties its container. Fields appears when declarations are present. `attachItemSettings(element, { createFill, saveFill, saveOverrides?, deleteFill, pickAsset? })` owns optimistic writes: `createFill({ label })` returns the host `Fill` (the element shows a provisional local id it never sends to the host), `saveFill` and `saveOverrides` are debounced 600 ms, `deleteFill(id)` removes a host fill, and `pickAsset(slot)` returns a `SlotValue` or `undefined` if cancelled. A host that supplies `saveOverrides` gets a This design only toggle for each field; its edits write only the design values, while ordinary edits write only the selected fill. Rejection rolls back and emits `authoring-error` with the operation. When the host refreshes `fills` or `overrides` while its value has an unsaved or in-flight edit, the panel keeps that draft and adopts the host's latest value once the save settles with no newer edit; a fill the host omits is dropped along with its pending save, and a detached controller writes nothing back to the element. `flush()` waits for pending creates and saves. The host owns every write; the element makes no network call. `useItemSettings` attaches the same controller. |
| `deckFromSlides` | `format` | A host can turn generic HTML and shot rows into a parsed deck `Document`, carrying deck options, its optional root `id` and `StyleSheet`, and optional slide titles, timing, narration and notes. `deckFromSlides` mints missing node ids randomly at build time. A stable root `id` makes block ids reproducible when the deck is later loaded with `deterministicNewId`, as frame deck loading does, and each supplied slide id owns the sequence for its missing block ids. Without a root id, each call gets a new random root id. `omitNotes` produces a public projection without notes; `Document.parse` is the validation edge. |
| `rail`, `<segnavia-rail>` | player and `frame/controls` | A host can compose the styled listbox alone or enable it on the player. It lazily mounts script-refusing 16:9 previews near the viewport, clears a preview that leaves the observed margin, invalidates a pending mount for that thumbnail, never clears the current slide, follows current-slide identity, and navigates through the controller. A render moves only the items whose position changed, so a rerender or reorder never reloads a mounted thumbnail frame. The player places it at inline start; at compact below-controls it sits below the transport row and above host actions, and it hides during presentation. In the desk layout the rail's grid track takes its size from the body row, so the list is a scroll box and only nearby thumbnails stay mounted, whatever the deck length. `--segnavia-rail-size` sets thumbnail width. |
| `designedCover` | `<segnavia-board>.resolveItem`, `<segnavia-thumbnail>` and React | The host supplies `{ cover: CoverInput; picture?: string }`. A board accepts it on every resolved board-item kind; a thumbnail accepts it as a property. Both prefer the kept picture and otherwise draw the parsed cover live. Placement answers do not carry this seam. |
| `<segnavia-thumbnail>` | `frame` and React | The headless seam for a host's deck covers in cards, strips and search results. It draws one HTML, image, URL or shot slide through a private `DeckController`, sharing the rail's script-refusing canvas policy. Its `anchors`, `asOf` and `moment` resolve the deck's day, or the page's day for a page thumbnail, and it emits `asof`. A thumbnail document carries the nonce-authorized bridge and allows scripts only when its HTML contains a `shrink`, `truncate` or `refuse` slot marker that the library must fit, or it marks a line `data-path-align="ink-center"`, as the stage would; otherwise its sandbox is empty and its CSP refuses every script. Rail thumbnails always carry the bridge, with author scripts refused, because the authoring print moment asks each one whether its slide animates. It follows its own inline size at the deck aspect ratio by default; its `ratio` property is `natural` by default or `square`, which fits the whole face into a square. It mounts only near the viewport and removes the canvas when far away. `deck`, `index`, `resolveSlide` and `base` select and resolve content; `designedCover: { cover: CoverInput; picture?: string }` lets the host replace that fallback with a designed cover; `thumbnail` and `canvas` parts let a host add rings, rounding or shadows. Resolution failures leave it empty and emit `segnavia-thumbnail-error`. It takes the host stylesheet through `css`, as the stage does, so a cover matches the slide in the player. |
| `<segnavia-board>` | `frame` | The headless viewer for a `Board`. It places items, labels and sections in screen pixels, pans and zooms without scaling live text, mounts only nearby items, and switches from covers to script-refusing live elements at `liveWidth`. Its `origins` approvals reach every designed-cover and live deck, page, paper and book frame it draws. A live deck is its first slide through `<segnavia-thumbnail>`, whose frames run the bridge only for filled slots that need fitting; a live page, paper or book mounts its element with scripts refused. Every item carries a shield, so pointer and wheel input reaches the board and never a frame. Board coordinates are physical: x is measured from the left, while `direction` governs arrange and the board's own text rather than placement. The host's async `resolveItem(item)` property supplies content or an `UnavailableBoardItem` whose state is `withheld` or `gone`; an unavailable answer uses the resolved kind vocabulary, so a media item is answered with kind `image`. `itemNames(items)` supplies names, one batch for the items not yet named. Both are cached by address; resolved results last for the element's lifetime, but a resolved result is dropped when the item at its address changes kind. `invalidateItems(addresses?)` synchronously drops resolutions and names for the given addresses, or all addresses when omitted, and asks again for items in view. Setting a different `itemNames` drops every cached name and ignores any answer still pending from the old function. `itemName(id)` reads a host name and then the resolved title. An unavailable item instead exposes only its optional label, including while an invalidated item is resolving again, uses its optional size for board geometry, and draws the label or kind in the `placeholder-label` part without emitting an error; its item node carries `data-board-item-state`. `kindIcon(kind)` creates a fresh kind icon for every board title and list row, and changing it emits `segnavia-board-icons`. `itemActions` adds kind-filtered title buttons, localized by `labels`, whose activation emits `segnavia-board-item-action`; `labels.labelResize` and `labels.labelEdit` name the label handle and editor. An item's name sits above its start corner in the board's direction, keeps its own direction inside and truncates before its actions. `selection` holds valid item, label and section ids once each in selection order, while `selected` is its first-id view; click, Shift-click, Space, Escape and Cmd/Ctrl+A update it. Each change emits `segnavia-board-selection` with `{ entries, entry, items, item, labels, label, sections, section }`; each entry is tagged with `kind` and its corresponding entity. Items, labels and section titles are buttons in the Tab order computed by format's `boardFocusOrder`: each section title, its members and contained labels in reading order, then loose items and labels, with each mounted item's action buttons immediately after that item; moving past either end focuses the adjacent element outside the board. The editing overlay exposes `label-resize-handle` and `label-editor` parts for host styling. A resolved or unavailable result is checked before it is cached: its kind must match the item's, and its size must be finite and positive. A rejection, a refused result or a live view that fails to mount leaves the item a placeholder that is not retried while its result stays cached, and emits one `segnavia-board-error`. Page, paper and book results carry the explicit natural `size` the board reserves; for fluid and auto-height pages the host chooses that size. Setting a new board keeps each mounted item whose id, address and kind are unchanged, so its live view does not reload, then emits `segnavia-board-change`; `segnavia-board-names` fires when host names arrive, a resolved item supplies a title, an item settles unavailable, or `invalidateItems` drops cached names. `view`, `fitAll()`, `zoomIn()`, `zoomOut()`, `zoomTo(zoom)`, `reveal(id, { maxZoom? })` and `segnavia-board-view` expose view state. `reveal` fits an item, label or section into view, clamped to the board's zoom range and the optional maximum, focuses its node, and refits an item once its resolved shape changes its height unless the view has moved since. `revealMaxZoom` caps every reveal unless a call supplies its own `maxZoom`. Without editing attached, the element measures an unsized label for display only and writes nothing; a stored size wins over the painted box for geometry. `segnavia-board-open` hands opening back to the host. |
| `<segnavia-board-list>` | `frame` | A headless searchable list connected to a board by `target` or `for`. It groups items under their first section, leaves unsectioned items last, and shows a fresh `kindIcon` before each item name but not a section. It searches host names immediately and asks the optional `searchItems(query, signal)` host seam for content matches after a debounce. It follows board direction; each name aligns to the list's start and keeps its own direction inside, so a Hebrew name in a left-to-right list lines up with its neighbors and truncates from its end. A board change or a new `searchItems` clears content matches and searches again. It reveals and selects an item before emitting `segnavia-board-select`; a section reveal does not change selection. It emits `segnavia-board-search-error` when a non-aborted host search fails. Labels localize its search, empty and untitled text. |
| `<segnavia-board-toolbar>` | `frame` | Headless list, zoom, reset and fit controls connected to a board by `target` or `for`. `list` or `list-for` optionally binds a board list and exposes its first toggle button; `segnavia-board-list-toggle` is cancelable before the list's `hidden` state changes. It follows the board direction, reports Share through `segnavia-board-share` when `shareable`, and leaves sharing and placement to the host. Labels are translatable. The `icon-list`, `icon-zoom-out`, `icon-zoom-in`, `icon-fit` and `icon-share` slots have no default icons. |
| `attachAuthoring(player, handlers, options?)` | `frame/authoring` | An opt-in browser entry attaches only the editors represented by async host handlers. `saveNotes({ slideId, notes })` enables notes, while `savePrintMoment({ slideId, printAtMs })` enables Slide settings only for HTML slides that report animation; `printAtMs: null` resets printing to the slide start. Slide settings is an internal registry whose entries decide applicability, label their current value and open their panel; Print frame is its first setting. Its panel explains that the selected moment is used when printing or exporting to PDF, offers a live millisecond scrubber on the animation timeline, falls back to ten seconds when its length is unknown, and freezes the live slide while it is open. The slider's arrow keys step 100 milliseconds, or one second with Shift. Its list, panel, values, actions and print-mark words are `PlayerLabels`. `AuthoringOptions.notesMaxLength` sets the notes field limit and defaults to 20,000. `AuthoringOptions.itemSettings` adds a labeled button at the rail's start that dispatches a bubbling, composed `segnavia-item-settings-open` event from the player with `{ slideId }`; the host opens its own settings element wherever it placed it. `slideSettingsSection(authoring)` returns a host-added `slide` section that follows the current slide, shows the same applicable settings and panels as the rail menu, and uses the same save queue. The library owns optimistic order, rollback, autosave, pending and dirty state; the host owns every write and the entry makes no network call. `flush()` saves pending work without starting a save on a clean deck and returns the deck the author sees, including drafts whose save failed. `draftDeck()` returns that same authored deck synchronously, without waiting for persistence, so export and print can pass it to `printDeckValue(deck, …)` even while a host save is paused; it is `null` before a deck loads, so the caller checks it first. `adoptNotes(notes)` seeds host notes through the save queue and updates the visible field when that slide's text changed, without `load`, navigation-guard, prefetch or shot clearing. It captures the save queues before awaiting, so a `detach()` during a save still returns those drafts, and after `detach()` it uses the last queues the same way. `useAuthoring` returns that same controller, including `draftDeck` and `adoptNotes`. `detach()` tears down authoring synchronously, starts flushing the captured queues, and its promise settles after those saves. A host that must guarantee the save before navigating awaits `detach()` itself; React cleanup starts it without awaiting because React cleanup cannot be async. |
| `attachBoardEditing(board, options)` | `frame/board-editing` | An opt-in browser entry adds move, resize, remove, add, arrange, label-text and section-title editors without putting them in viewer bundles. A label or section title is edited in place by double-click or by Enter when it is the sole selection; `editLabel(id)` opens a label for a host. Each label commit is one `edit-label` entry and each section-title commit is one `rename-section` entry. `editors.labelText`, `editors.labelResize` and `editors.sectionTitle` independently switch those editors off; label resizing requires both `editors.resize` and `editors.labelResize`. `limits.labelTextChars` bounds editor input in Unicode code points without limiting host commands or parsed documents. `labels.labelResize`, `labels.labelEdit` and `labels.sectionTitleEdit` name the label handle, the label editor and the title editor. Remove accepts item, label and section ids in one undo entry; section removal releases its members and selects them. Section title dragging moves the section and its members, while its click selects only the section; arrow keys move a selected section with edit kind `move-section`. `BoardEditing.command(commands, label)` runs one atomic format command batch against the canvas's computed shapes and resolved facts, returning its adjustments or refusal; `shapes()` reads those same computed, provisional and estimated shapes. A successful command is one labeled undo entry of kind `command`, while a refusal sends and records nothing. `BoardEditing.apply` joins host section, label and property operations to the same serial queue and per-writer undo history; a label either call adds without a size is measured into that creating entry, and an `apply` that changes a label's text or width without setting its size remeasures it in the same entry. `applyRemote` rebases a `DocumentBatch` without emitting a change. A conflicting host apply or remote batch is refused whole and tells the host to rebuild it against the current board. Each change gives the host `{ board, before, batch, edit, signal }`, where applying `batch` to `before` reproduces `board`. Remote edits and whole-board host assignments rebase local history, drop a conflicting gesture whole, abort only conflicting queued work, and preserve redo. Rejection restores the value before the failed local edit, discards later queued work and emits `segnavia-board-edit-error`. The `segnavia-board-history` event reports `{ canUndo, canRedo }` whenever that availability changes. `detach()` removes editing input and overlays while pending changes continue to settle. The host owns every write and the entry makes no network call. |
| React components and hooks | `@segnavia/react` | A separate adapter maps React properties, attributes, events and forwarded refs onto frame custom elements. A host captures the mounted element with a callback ref, then passes that element to `useDeckController(element)` to observe controller changes or `useAuthoring(player, handlers, options?)` to own the optional authoring attachment. Both hooks follow element identity across conditional mounts and replacements. React and React DOM are peers of this package only. |

### Inline IPA preview

Inline IPA support is model data on `VoiceProvider`, not a branch on a provider
name. ElevenLabs declares the following forms:

| Model | `inlineIpa` | Source |
|---|---|---|
| `eleven_flash_v2` | `phoneme-tag` | [Text-to-speech best practices](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices), which says phoneme tags are compatible only with this model |
| `eleven_v4` | `slashes` | [ElevenLabs models](https://elevenlabs.io/docs/overview/models), which documents IPA between forward slashes |
| Every other model | absent | No documented inline form |

The models documentation calls `eleven_turbo_v2` functionally equivalent to
Flash v2, while the best-practices documentation limits phoneme tags to
`eleven_flash_v2`. Because those statements conflict, turbo v2 declares no
inline form until support is confirmed. The table in the ElevenLabs provider
is the implementation point to amend.

Phoneme preview writes `<phoneme alphabet="ipa" ph="…">word</phoneme>` for a
single-word entry under `phoneme-tag`, or `/…/` in place of a term under
`slashes`. A missing provider capability, a multi-word phoneme tag, IPA that
would break either inline notation, or a term that would break phoneme-tag
markup refuses before synthesis. The missing-capability refusal points to a
provider whose model reads inline IPA rather than naming vendor models. The
engine's words must equal the emitted token counts recorded for the caption
groups; when they do, every run is merged from its first start through its last
end and receives the script text. A count mismatch keeps the engine's captions.
The provider id ends in `-ipa`, keeping preview audio separate from respelled
narration.

Pass `fontSources(googleFontSource({ families: { body: { family: 'Heebo', weights: [[100, 900]] } } }))` as `fontSource` to `renderer.bookPdf` and `renderer.pagePdf`. Each weight is a number or an inclusive range. The default is normal 400. The host requests css2 with `GOOGLE_FONTS_USER_AGENT` for variable WOFF2, accepts up to 256 KiB and 256 blocks, and counts every subset against the family byte limit. Google Fonts families use SIL OFL or Apache 2.0. Check the selected family's license when distributing fonts.

Choose a font source by where the host keeps font bytes. Use `urlFontSource` for host-process HTTP(S) fetches, `directoryFontSource` for files under one server root, or `catalogFontSource` for another bounded byte store. `urlFontSource` refuses non-HTTP(S) schemes. Use one shared `FontCatalog` for preview and rendering so family, format, weight, style, PostScript selection and Unicode coverage cannot drift. Combine distinct stores with `fontSources`; the first source that knows a name supplies its whole family. Chromium remains offline because every ready-made source resolves bytes before the faces are embedded as `data:` CSS.

A font collection is detected by its `ttcf` signature, independently of its declared format. A collection face must name its PostScript name; the format package reads that face's table directory, drops `DSIG`, and produces standalone TrueType or OpenType bytes with new offsets and checksums. A standalone sfnt that carries a PostScript selector must have the same name in its `name` table, which covers Local Font Access implementations that return an already separated face. WOFF and WOFF2 are already single fonts and keep their bytes without a name-table check. Font CSS, installed-font reading and render transport decoding all resolve this model before Chromium sees the bytes, so CSS never declares the collection format.

The authoring reorder handler receives slide identity and old and new indexes. One move may be pending; while it is, `dirty` is true and `dirty-change` fires, and when it settles either way `dirty` is recomputed. Resolution keeps the optimistic order and rejection restores it and emits `authoring-error`. The notes handler receives slide identity and text. Notes save after 600ms, keep at most one save in flight per slide, coalesce later edits into a follow-up save, flush before a slide change, on detach, and through `flush()` when the host must wait for persistence, remain editable after a rejection, and expose dirty changes. Print-moment saves start immediately and use the same per-slide serialization, draft preservation, navigation guard, dirty state and `authoring-error` behavior; their error operation is `printMoment`. An entry stays dirty while an in-flight write differs from the current value, and a flush joins that write before treating the entry as clean. A deck reload by the host adopts host notes and print moments for each settled slide without making the editor dirty or emitting `dirty-change`; an entry with an unsaved edit or in-flight save preserves its local value until it settles and a later reload by the host adopts the host value. `adoptNotes` applies the notes seed without loading a deck. A load that preserves a notes draft starts that flush without awaiting it, so an internal rail move is not blocked by a paused notes save; slide navigation still waits. Navigation and optimistic reorder do not adopt notes from their deck state. The library installs no `beforeunload` warning: the host owns any warning based on `dirty`. While the notes editor has focus, the stage and every thumbnail reload with scripts refused so a slide cannot retain keyboard focus, then restore their prior script policy on blur. Authoring labels extend `PlayerLabels` and partial label sets fall back to English.

`@segnavia/react` releases in the fixed package group like the other packages.

Board sections default to auto layout. Their optional `cells` place each member on explicit zero-based row and column tracks; auto tracks take their largest member, empty tracks collapse, and board direction chooses the physical start side for columns. A manual section preserves its members' free positions. Attaching board editing settles every section and measures every unsized label once, sending one `settle` change when either geometry or a stored label size changes. That attach change is rebased through local history but is not an undo entry, so undo never removes a first measurement. Auto-section edge and gap drops update cell placement, removal closes the member's row gap, resize relays on release, keyboard nudges are ignored, and a `drop-marker` previews placement without live reflow.

Boards use the board profile of `DocumentOp`, so items, labels, sections and every other document node share one operation model. Section membership uses anchored `setMember` operations and grid layout uses `setCells`; ordinary fields use `setFields`. `applyOps` keeps its fingerprint gate for host batches, while `rebaseOps` applies operations against their own priors and reports same-row conflicts. The element stores local forward and inverse operations for per-writer undo rather than snapshots.

`BoardCommand` is a discriminated union of per-verb objects that further board verbs extend. Item placement targets a section with optional ordering anchors, a position beside an entity, free space, or a point; logical sides and resize anchors resolve through the board's direction. `item-add` finds its shape first in `options.facts[address]`, then from an existing item at the same address. Section, label and board verbs (`section-add`, `section-remove`, `section-set`, `label-add`, `label-remove`, `label-set`, `board-set`) place a section or label with a `PlacementTarget` (beside an entity, free space, or a point); with no target, a new section anchors at its members' top-start corner and a new label or empty section goes to the first free spot past the content. Label size and authored-width measurement follow the `Board` rules above. `editBoard(document, commands, shapes, options)` takes a parsed board `Document`; another document kind is refused naming the kind. It applies a command batch atomically and names the command index, what could not be established, and what clears the refusal when no result can be produced. A successful result reports `changed` entities whose boxes differ, `adjustments` for decisions the caller did not state, the edited `document`, and a `batch` whose base fingerprints the input document and whose operations reproduce the edited document from that input.

Every command settles the sections it touches through `settleBoard`. Consequently, a title-only `section-set` on a settled board changes only the title; on an unsettled board it lays out an auto section or fits a manual one.

## Player surface

The player keeps `src`, `notes`, `hash`, `prefetch`, transition attributes, `controller`, `resolveSlide`, `css`, `cspExtra`, `labels`, `anchors`, `asOf`, `moment` and the `transition` property. `devices` is a space-separated list of offered device views. The device control is hidden whenever fewer than two devices are offered; an absent `devices` attribute offers desktop only. With several offered devices, available player width chooses the nearest view through `deviceForWidth`; an offered `device` attribute overrides that default. A viewer choice reflects to `device`, emits one `devicechange`, and is forwarded to both stage and rail without changing controller playback state. The player's events are `segnavia-labels` and `devicechange`. `fit` is `width`, `height` or `contain`, with `contain` the default. Containment chooses the largest active-device-ratio slide no wider than the player less `--segnavia-stage-gutter` on each side, for which the whole player fits within the visible viewport block size: the slide, caption, bar (via `measuredBarHeight`, including the flattened compact track, transport, device and host-action rows), `.below` slot, and, at compact below-controls, the stacked rail. This chrome is measured in one place for both fixed and responsive layouts. The slide has a 240px block-size floor, centers when height is limiting, and may scroll in a shorter viewport. `--segnavia-fit-reserve`, whose default is `0px`, subtracts only height the host keeps for its own page chrome; it is not for the player's caption, bar, `.below` slot or rail. The size responds to connection, player and viewport resizing, orientation changes, fit and control placement changes, a new or resized deck, presentation changes, device changes, and notes or rail toggles; playback ticks and scrolling do not remeasure it. At compact widths the player keeps its content height.

The `controls` attribute is `below` by default or `overlay`. Overlay keeps the player box equal to the slide box and places caption and bar geometry over its bottom edge; host CSS paints their documented parts. The bar stays visible while paused or ended, during interaction and while a control has focus. During playback it hides after three seconds without pointer, touch or handled-key activity, and reveals before hidden controls can receive focus. The caption remains visible above the bar and moves to the slide's bottom edge when the bar hides. Reduced-motion readers receive no fade. The `actions` slot remains in the bar and the `below` slot remains outside the overlaid player box. With `rail`, the rail keeps its column at the inline start, or its row below the slide at narrow widths, and the overlay covers the slide alone. Presentation retains its existing layout, and existing narrow-layout rules still hide secondary controls.

The control track occupies the first bar row. The second row keeps previous, play and next centered between time at the start and actions, mute, captions, notes and presentation at the end.

Corners belong to the host. Image-frame geometry and the Markdown raw-inline `--segnavia-markdown-raw-inline-radius` token remain independent of the styled layer. Headless thumbnail geometry inherits its containing corner.

Compact below-controls uses one recipe. The player's container query and its measure path share `COMPACT_PLAYER_WIDTH` (560). At that width and below, with `controls` below and not presenting, the bar flattens into the player grid: slide, caption, track, transport row, device row, rail, host actions side by side, then `below`. The device switch leaves the transport row for a full-width row of its own, centered with its labels, so it cannot cover Previous or Play; a hidden switch takes no row. The shadow tree is the same at every width: `.actions` stays inside `.end`, and the device switch keeps its place at the start of the transport row, so keyboard order is the device switch, then Play, Next, host actions, end controls, then rail, even though compact paints the actions last. Moving `.actions` after `segnavia-rail` was tried and rejected, because Chromium's Tab then left the player at the rail and never reached the actions; reachability outranks matching the painted order. A slotted `<button>` with text stretches to its share of the row instead of keeping the icon-button square. Overlay compact does not flatten: the bar stays stacked on the slide, the device row and then the actions are further rows of that bar, and the rail sits below the slide. Presentation keeps the bar as a box, hides the rail, and also keeps desk DOM. With no assigned `slot="actions"` nodes the player drops `data-actions` and the actions row is hidden, so containment reserves no height for it. Compact transport padding uses logical insets. Overlay caption clearance uses `--segnavia-bar-height`, an internal custom property the player sets on the caption from the measured bar; it is not host output. At compact widths the player still hides the counter and notes panel and, below 380px, presentation.

The `actions` slot accepts any host element before the built-in end controls. Slotted buttons receive the player's icon-button geometry and visible focus treatment; the host paints them. The `below` slot keeps arbitrary host chrome beneath the bar. Both slots hide while presenting, as the `actions`, `below` slots row states.

The styled controls use copied Lucide icons under the ISC license; attribution and the applicable license texts ship in `@segnavia/frame`'s `THIRD-PARTY-NOTICES`.
Headless hosts can import the typed SVG strings individually from `@segnavia/frame/icons`; the headless entry does not include them.
Every built-in icon can instead be supplied as slotted content. The player forwards `icon-play`, `icon-pause`, `icon-previous`, `icon-next`, `icon-mute`, `icon-unmute`, `icon-captions-on`, `icon-captions-off`, `icon-enter-presentation`, `icon-exit-presentation` and `icon-notes` to the matching control; the same slots work directly on standalone controls.

Every inner styling hook crosses the player shadow boundary; the public hooks are listed per element in [Styled element parts](#styled-element-parts). `caption-line` reaches the overlay caption line box, while control sizing reads `--segnavia-control-size` and `--segnavia-play-size`.

## How a deck plays

1. The deck `Document` is parsed and lowered, which refuses a cue naming a word or
   annotation that does not exist and a slide id used twice. A URL slide can
   declare `annotationCount` so its host-drawn annotations are checked at this
   edge. Its `layout` is
   `fixed` by default or may opt into `responsive`. A stage's `device` is
   `desktop`, `tablet` or `phone`; `deviceStageSize` keeps `deck.size` for
   desktop and selects the fixed `DEVICE_SIZES` entry for tablet or phone. A
   fixed deck lays every screen canvas out at that device size and scales it to the stage. A responsive
   deck instead lays its screen canvas and HTML frame out at the stage box's
   rounded CSS-pixel size, at scale 1; a missing definite height falls back to
   the device aspect ratio. Image, shot, focus, frame and annotation geometry use
   that responsive canvas size too. Rail thumbnails, standalone thumbnails and print/PDF canvases
   follow the device in the player rail; standalone thumbnails and print/PDF canvases
   remain fixed at `deck.size`, so a responsive deck's screen and PDF layouts
   may differ.
2. For each slide shown, the controller runs `resolveSlide` if it is set. `contentFor(index)` does the same without navigating and shares the prefetch cache. A `shot-ref` is
   fetched as a `PublishedShot`, cached per address, and resolved relative to
   that address. Shot content and `PublishedShot` may carry tablet and phone
   values in `deviceShots`. The selected device uses that native shot or fits
   the desktop shot as a letterboxed fallback; a resolved reference refuses a
   device shot whose annotation count differs from desktop. The `device-shot`
   preflight check reports each fallback with its slide folio, is off by default,
   and is an error under `strict`. `deviceForWidth` chooses a preferred offered
   device from the available width. A reference's fit and frame settings are copied to the resolved shot and
   override the deck's settings, as do an inline image or shot's own settings;
   otherwise image and shot content uses the deck's `contain` fit and unframed
   default. `fitImage` is the server-safe pure
   geometry shared by the stage, rail and print document. `contain` centers the
   whole image, `cover` centers a crop that fills the canvas, and `width` fills
   its width from the top unless a short image needs vertical centering. `focus`
   starts from `cover`, zooms out only enough to show the padded union of every
   annotation ring, badge, arrow and arrow label, and moves that focus into view
   while the image covers the canvas wherever its dimensions permit. The
   geometry stays pure, so an arrow label's width is estimated at 0.6 em per
   character rather than measured. That covers ordinary Latin, capitals and
   Hebrew, but a label made mostly of unusually wide glyphs can exceed the
   estimate and be cropped at its ends. When framing is enabled, a placement
   that does not cover every slide edge is recomputed inside an inset that scales
   with the slide's shorter side, using 56 px at the 720 px reference size, and
   its image receives counter-scaled rounded corners and a shadow. A covering
   image stays unframed, and the annotation layer remains unclipped. The styled
   stage and rail slide canvases are transparent until a host sets
   `--segnavia-shot-backdrop` or paints their parts.
3. HTML goes into a frame through `frameDocument`. Every author frame's CSP
   starts from `default-src 'none'`; `style-src`, `font-src` and `img-src` list
   the approved sources for their respective kinds: a bare origin for an
   unscoped approval, or the origin plus the prefix both without and with a
   trailing slash for a prefixed approval. A redirect is not re-checked against
   the prefix. Refused-script frames also
   write `worker-src 'none'`. In those frames, `manifest-src`, `prefetch-src`
   and `child-src` inherit `'none'` from the default; these are the intentional
   exceptions to keeping every other fetch directive at its prior value. A host `csp` is emitted as a second
   `<meta http-equiv="Content-Security-Policy">`, enforced independently, so it
   can only narrow the frame's policy. The CSP and the bridge
   come first, before anything the author wrote. Under `scripts: 'refuse'`
   the policy admits only the bridge's nonce. The bridge handles in-page link
   clicks inside the frame and relays nothing for them: with `base-uri 'none'`,
   an `srcdoc` frame otherwise resolves `#id` against its parent's URL.
   `origins` is the one kind-aware, CSP-expressible potentially trustworthy origin policy used by sanitization,
   every author frame's CSP and author-asset routing. The render tab's reserved
   document origin is served and refused by the route handler before that policy applies. Converted Markdown, page thumbnails,
   live composed-page views and their measuring and printable frames all carry
   that policy. Cover-image renders also carry both `origins` and the host `assets`
   seam. A scripted frame additionally
   applies script approvals. Its frame sandbox adds `allow-forms` so submit events reach
   author handlers unless the host sets `forms: 'refuse'`, while `form-action 'none'`
   blocks real submissions. Refused-script
   frames omit `allow-forms`; no author frame receives `allow-same-origin`.
   The sanitizer requires an exact version for static markup on
   known package CDNs, and the render route applies that rule to runtime
   requests. A viewer CSP cannot pin a runtime import's version, so hosts treat
   an unscoped approved origin as trusted for mutable URLs too; a prefixed
   approval scopes that trust to the path represented by its CSP sources.
   An author's root `dir` and `lang` win over values supplied to
   `frameDocument`, and neither attribute is duplicated, for every caller.
   Chrome's Local Network Access blocks an approved loopback origin when the host page is public https. A server render behaves differently: measured with an approved `http://localhost` font, the request reached route interception, the `assets` seam answered it and the face loaded without an LNA refusal. Connections remain refused in scripted frames. Rendering stays offline: `assets(url, { kind, signal })`
   answers approved requests from the host through route fulfillment within `limits.assets`;
   an absent answer refuses the render by URL, and Chromium never reaches the
   network.
   At a host save edge, `activeContentFindings` returns one
   `ActiveContentFinding` for each construct the sanitizer would remove. Each
   finding names its element, optional attribute or CSS construct, and the
   `AssetRefusal` records that caused its removal; `activeContentText` projects
   the finding to the stable text returned by `findActiveContent`.
4. `narrationTiming` reads a voiced narration's stored words and duration, or
   derives a text narration's words and duration with pure `pacedWords` at the
   deck's `readingSpeed` (180 words per minute when absent). Pacing counts
   Unicode characters other than combining marks, so pointing does not alter
   Hebrew timing. `slideDurationMs` adds `beforeMs`, narration duration and `afterMs`, or
   reads `holdMs` for an unnarrated slide. Without either narration or a hold
   the slide is untimed. `deckTimeline` gives every slide its start and
   duration, marks untimed entries and totals timed durations, and
   `positionAt` maps a deck-wide time back to a slide and an offset within it.
   The frame timing functions require the deck's pacing input, so every host
   computes text timing at the same reading speed. Pure `slideStateAt`, built on `phaseBounds`, gives export and playback the
   same computed word, cues and phase, including a distinct `untimed` phase for slides
   without a duration. A slide without narration shows all its annotations.
5. A timed slide gets a positionable clock. `timedClock` uses wall time for
   before, after and hold phases, audio time during recorded narration, and
   narration timing if playback is refused. `speechClock` uses browser speech
   for live narration; seeking it returns to the slide start, and muting
   cancels speech while paced timing finishes the slide. Pause preserves the
   position. On each frame the controller publishes slide and deck elapsed
   time, total time, progress, word and annotations.
6. With `neighbors` and `scripts: 'refuse'`, the stage keys frames by slide id and keeps the selected slide plus its previous and next slide. Hidden neighbors are inert. A frame failure belongs to that slide's frame entry and shows as the stage refusal whenever that slide is shown with the entry's content, including after a failed neighbor is reused. A turn reveals the already-running neighbor without changing its document; if that neighbor is still loading, the turn waits for it or the bounded swap timeout. Evicting a frame drops the controller's cached resolution for that slide so a rebuilt frame resolves afresh. `segnavia-frame-mount` and `segnavia-frame-release` carry `{ slideId, content }`; a mount fires once its frame is in the stage, and every mounted frame produces one mount followed by one release, including rebuild and disconnect, while a resolution never mounted produces neither. When the stage clears and rebuilds its frames for the same controller after the shown slide's frame was mounted, it asks the controller to resolve the shown slide afresh; otherwise, or if that resolution fails, it rebuilds from the content already resolved. A URL returned by the controller's `resolveSlide` seam may carry a stable `reuseKey`; when both resolutions carry one, the pool compares that key instead of the single-use `src`. A URL may also declare `bridge: true`; after its load event the stage requires the existing bridge ready message within `bridgeReadyTimeoutMs` (10 seconds by default), and reports a `SlideFrameError` carrying the slide's `slideId` and current deck `index` if it does not arrive. A URL slide with cues requires that declaration at show time; the stage posts its shown annotations when they change and once more at bridge readiness. The failed frame remains mounted through rerenders of that resolution and is replaced when the slide next resolves, while a late ready clears its `BridgeReadyTimeoutError`, restores readiness and permits selection reads; other frame failures survive a ready message. For `readSelection`, that declaration is trusted only with `scripts: 'refuse'`, which says the host served the document through `frameDocument` with author scripts refused; a bridge made by `bridgeForHost` has no selection listener. A ready pooled frame remains ready, and removing or replacing a frame cancels its wait. URL frames without the declaration remain load-only. A deck with `scripts: 'sandboxed'` mounts no neighbors because a running author script in a hidden frame could take the page's keyboard focus. On a turn it loads the incoming canvas beneath the active canvas at `LOADING_CANVAS_OPACITY` (1/255), inert, makes it active after the load event and two parent animation frames, and only then releases the outgoing canvas; a bounded timeout completes a stalled load. The deck's `transition` (`{ kind: 'none' | 'fade' | 'slide', duration }`) chooses the turn's motion, an absent setting meaning an instant turn, and a host's `transition` property or attributes override it. A fade or slide transition runs while both frames are present, after a refused-script neighbor is revealed or after the incoming frame is ready on the swap path, and the outgoing frame remains until motion ends. Slide direction follows the deck's inline direction. Reduced motion, `none`, and a zero duration settle instantly. A later turn finishes running motion and starts from the frame then visible, while a turn during loading cancels a frame created for the pending turn and leaves a reused neighbor mounted. Reloading a reordered deck keeps the selected id and its frame; removing it keeps the old position, clamped into the new bounds. Reloading replaces a mounted frame when its resolved content, scripts mode, host CSS or extra CSP changes, while keeping the selected id and leaving the address unchanged. Assigning a stage or element property a value equal to its current one changes nothing: `origins` compare by the approval policy they produce and `profile` by its content, so a host that passes a fresh but equal value on every render neither rebuilds nor repaints a frame.
7. A constructed controller leaves the address alone by default. Passing a hash prefix opts it into URL ownership: a first load reads an exact prefixed slide number, clamped to the deck's bounds, while `go`, keys and live hash changes navigate directly and replace the address rather than adding history. The standalone player and a stage-created controller default their hash prefix to `slide-`; `hash="off"` opts them out.
8. In page-key mode, arrows and page keys work outside form fields, Space has no deck action, and Escape ends an in-window presentation. `m` toggles mute, `c` toggles viewer-controlled captions, and `f` returns `present` for the host to handle. These three letters are ignored when typed into an input, textarea, select or editable element, in the page listener, the player and keys relayed from a slide frame. `present(element)` marks the chosen element with `data-presenting`, locks body overflow and uses `--segnavia-backdrop`; `stopPresenting`, stage disconnection and controller destruction restore it. `<segnavia-fullscreen>` uses this window-presentation path by default; `mode="native"` opts into the browser Fullscreen API.
9. `fit="viewport"` scales from the stage's unscaled inline space and `window.innerHeight`, subtracting its block-start edge and `reserve` at both block edges. While presenting it uses the presented element's block size. It reports `{ scale, width, height }` through `fitted` and `segnavia-fit`; window, visual-viewport and stage resizes trigger a new measurement. A responsive player uses full width: `fit="height"` and presentation fill their available height, `fit="contain"` fills visual-viewport height minus `--segnavia-fit-reserve` and the player's own chrome (caption, bar, `.below`, stacked rail), and `fit="width"` gets height from the deck aspect ratio. Fixed players retain their scaled sizing.
10. When a timed slide ends, play advances in either playback mode. An untimed
    slide stops and waits; Play there advances to the next slide.

## Bidirectional text

Every place the library writes or lays out text follows the text's own
direction:

- **Blocks in a frame** keep their own valid `dir`; otherwise ordinary blocks take the
  direction of their first strong letter (`BLOCK_DIRECTION_CSS`), under the
  page's `dir`.
- **Fitted text boxes** keep their own `dir`. Otherwise the block's `lang`
  determines direction when possible. With neither, the first strong letter
  determines direction. HTML preparation writes the language direction or
  `dir="auto"` on the block.
- **Capitalization** on paragraph and character styles uses `textTransform` (`none` or
  `uppercase`) and `fontVariantCaps` (`normal` or `small-caps`). Each property
  inherits independently through `basedOn`. Browser views and print apply CSS
  to the authored text. The paragraph composer measures browser ranges along
  the inline axis and keys widths by the computed settings and language.
  IDML AllCaps, SmallCaps and Normal each set both properties so a change
  of mode resets the previous one.
- **Multilingual paragraphs** take direction from the block's `dir`, then its
  `lang`, then the document's declared direction or language, falling back to
  left to right. A paragraph or character style opts in with `languages`, a map of language
  tags to required `fontFamily` stacks or tokens. Each entry can set
  `sizeAdjust` (a percentage of the inherited size, default 100), `fontWeight`,
  `fontStyle`, `letterSpacing` and `color`. With `basedOn`, a child replaces
  each matching entry in full and inherits other tags and `surroundingMarks`.
  Each tag must resolve through `Intl.Locale` maximization to a distinct
  Unicode script. Languages sharing a script need author markup.
- **Phrase isolation** runs on render HTML for screen and print using the
  merged brand and document styles. A block wearing a multilingual text style,
  or a stretch wearing a multilingual character style,
  gets one isolated `lang` and `dir` span per run of matching letters, except
  for its base language script. An inline stretch uses its nearest language
  or the document language and keeps its direction. A nested multilingual
  style ends the enclosing run and controls its own phrases. Combining marks and intervening
  spaces, digits and punctuation travel with the run. `surroundingMarks`
  defaults to `base`. With `base`, if one mark of a pair of (), [], {}, ⟨⟩ or «»
  falls inside the phrase, its mate joins the phrase across punctuation and
  whitespace. Another bracket stops the extension. The `phrase` setting instead follows its own rule: adjacent paired quotes and brackets
  travel with it too. Sentence punctuation stays outside. Inline formatting
  can split at a phrase edge only on `b`, `strong`, `i`, `em`, `u`, `s`, `sub`,
  `sup`, `small`, `mark` and `span` with only class and style values totalling
  under 256 characters. Other containers stay whole and are segmented inside,
  so a phrase crossing one can occupy several isolates. Blocks, breaks and
  replaced elements end a run. An authored `lang` subtree stays out of automatic
  segmentation. Each explicit language within it gets matching script settings
  and a direction from its script when missing. The generated markup lives only
  in the render.
- **Paragraph character rules** use the merged text styles in screen and print
  HTML. A paragraph style inherits `nestedStyles` as a list and `digitStyle`
  as a name. A child replaces either setting it supplies. Each name must
  resolve to a character style. For example, `nestedStyles: [{ style: "lead",
  words: 2 }, { style: "label", through: ":" }]` styles the first two
  words, then the text through the first colon. Each rule starts at the next
  non-whitespace character. A word is a run between whitespace or zero-width
  spaces containing a letter or number. A maqaf group counts as one word.
  A short group takes the available words. A missing delimiter stops the list.
  Note calls are skipped. Independently, `digitStyle` styles each run of
  Unicode decimal digits. Shading, border and logical padding on that character
  style draw a box around the run. The paragraph composer measures the inline
  edges of the box along with its text.
  The renderer places rule spans inside language phrases and digit spans
  inside nested styles. Authored inline formatting takes precedence.
  Ranges can span inline formatting and split at container boundaries.
  The authored HTML and text stay intact.
- **Delivery labels** mark how words are said. A Document declares
  `deliveries` as a list of names with nonempty `labels` maps, for example
  `{ name: "quietly", labels: { en: "Quietly:", he: "בשקט:" } }`.
  A block or span in a flow, part, page, slide or record body carries
  `data-segnavia-delivery="quietly"`. The nearest authored `lang` on the
  element or an ancestor selects the label, falling back to the document
  language. The library tries the whole tag, its primary subtag, the
  document language by the same rule, then the first declared label.
  On screen and in print it prepends a `data-segnavia-delivery-label` span
  with the selected language and its own explicit direction, followed by
  one space. The label supplies its punctuation. The block uses the same
  direction rule as a multilingual paragraph. The authored marker stays
  intact and the label exists only in render HTML. `Document.parse` refuses
  undeclared names, multiple names on one element and markers on void or
  replaced elements or in templates and regions.
- **Filled-in values** are isolated (`dir="auto"`), so a value in one
  direction cannot reorder the sentence around it.
- **Captions** follow the narration's `dir`, else its `lang`, else its text.
  Each word is its own span, so highlighting never reorders the line.
- **Annotation labels** render in their own direction. **Badges** sit at the
  top corner on the captured app's inline-end side, using the direction
  measured at capture (`Shot.dir`).
- **Paging keys** follow the deck's reading direction (`keyAction`), whether they originate on the stage, on the page or through a frame relay.
- **The styled layer** uses logical properties throughout, mirrors its icons, and
  isolates the slide counter left to right.
- **Notes** in print take their own direction, inside a document in the
  deck's direction.
- **Paced timing** pauses at Hebrew and Arabic punctuation as at Latin, and
  cue words match without niqqud.

## Long documents

A repeated table header contains only the table's caption, column groups and header group. It copies every element's resolved style, pins the measured column sizes and drops the table's block-start margin, so author rules scoped through ancestors remain visible without cloning those ancestors or the table body. An unresolved column is left to table layout and named on the repeated header. Pseudo-elements styled only through an ancestor-scoped selector cannot be copied into the detached header and remain unsupported.

`Book` in this section is the lowered value produced by `bookFromDocument`,
not a host-authored input. Hosts author and parse a book `Document`; frame and
render consume the lowered `Book`, whose section ids are already required.

A `Book` is either continuous, where the screen is one scrolling flow, or paginated, where a page size and complete logical margins are required. Its reading tree has `frontMatter`, `body` and `endMatter` divisions, and each division may contain sections or recursive named parts up to six levels deep. A part may provide a title and an opening page; a title-only part points its contents and outline destination at the first section in its subtree. One canonical flattening carries division, tree path, depth and enclosing part facts to validation and rendering. Flowing sections carry HTML, while designed sections carry full-paper pages and templated sections fill named `data-region` elements. The Book declares slots, typed variables and named head templates. Content sets variables with `data-variable`; section-title, named enclosing part-title, folio, page-total and record variables come from page facts. A continuous print gives each content set point a hidden target, reads its named PDF destination, and resolves `start`, `first` and `last` with the same carry and flow-scope policy as the composer. It treats a set point as the page start when no printed text baseline lies above it; non-text content such as an image above the set point is the remaining difference from paginated mode. Parent-page region HTML, including the built-in `head` and `foot` regions, places a head template by name. Every composer and server-margin path resolves that template from the page's variable map and record slots through `fillRegion`. Host motifs remain available in book HTML, but reserved library placements are refused in content; head-template placements are legal only in parent-page furniture. A counted blank contributes to totals without showing a folio, while an uncounted page does not.

A book or printed document can declare `styleSets` at its root. Each style set
maps an existing text style name to the properties it changes. For example,
`styleSets: { quiet: { body: { color: "#444" } } }` changes the body color.
A supplied property replaces its whole value, including a border or language
map. The style keeps its original kind. The document and brand supply the
remaining properties. The reader resolves `basedOn` after applying the set,
so a child follows changes to its parent unless it defines the property itself.

A section or book part selects a set with `styleSet: "quiet"`. A part passes
its selection to descendants until another selection takes over. Each set
starts from the document styles. Opener, direction type and condition styles
use their existing names. Running heads and other furniture outside the
section use document styles. A continued section keeps its direct flow
children, which carry the selection when copied into a page.

A web reader can call `resolveSectionStyles(document, section, brand)` from
`@segnavia/format` with the actual section or part node in the parsed document
and the resolved brand when required. The returned merged sheet contains
flattened text styles. Unknown set names, unknown styles and changed kinds
are refused. A named brand defers style validation until it is supplied.

A flowing book section can declare `opener` with optional `artwork: { src }`, `height`, `kavana` and `description`. The section needs a non-blank `title`. The library writes that title as an in-flow h1, followed by the kavana and the visible description. The same section title supplies the contents and running head under the usual section rules. An opaque layer covers the entire heading and kavana, even when the decorative image is shorter than the text. It spans the text area at its intrinsic aspect ratio, or fits inside a box of the given positive absolute CSS height. With no artwork the text is visible. Blank kavana and description values are omitted.

A book's `settings.openerStyles` lowers to `Book.openerStyles` for all section openers. Its optional `title`, `kavana` and `description` name paragraph text styles. Each element receives the corresponding style class. An unknown name or a character style is refused when the document and brand styles are resolved. A named brand defers this check until the brand is supplied.

The opener title follows the section's direction and language with the book's defaults. The kavana and description each use the section's `dir`, then its `lang`, then their own first strong letter. With no direction from those sources they read left to right.

A non-blank opener kavana supplies the `kavana` head-template variable. It clears at the next section without a kavana. A document supplying this value cannot also declare a variable of that name. The `opener-artwork` preflight check reports an absent or blank source as an error under the default and strict profiles. A profile can turn the check off for text openers. Paginated viewers and paginated printing with preflight use this check. Continuous books run no preflight checks.

A section or part title, `contentsLabel` and `subtitle` may be a string or ordered text runs carrying `lang` and `dir`. Generated headings and contents preserve those runs, while ids, attributes, running heads and PDF bookmarks use `plainText`, which joins run text without adding separators. An authored subheading keeps its sanitized inline content in the contents; links are unwrapped and note calls, hidden content and internal ids are removed. A section's non-empty `contentsLabel` replaces its title in the contents entry and PDF bookmark, while its non-empty `subtitle` appears beneath that entry only. `contents: false` leaves the section's title and every heading it owns, including headings on designed and templated pages, out of both the contents and the shared PDF outline. Heading collection still assigns destination ids before that visibility choice. Each entry string resolves through `entryDirection`: its own first strong letter takes precedence, with the book direction and language as fallback.

Every section may set `opens` to `recto`, `verso`, `any` or `continue`. `continue` joins a flowing section to the preceding flowing section in the same division or part without a page break, while preserving its contents entry, outline node, heading destination and section-title variable boundary. It is refused on the first section of a sequence, on or after a non-flowing section, and together with section numbering or parent rules; using another opener or removing the incompatible setting clears the refusal. A section may also set strict `numbering` with `counted: false` or `restart: N`, where N is a positive integer in the division's numbering-system range. `counted: false` makes every page in the section uncounted. `restart: N` lowers on the section's first non-blank page to folio `Numbering` with start N and restart true. The two fields together are contradictory and refused. Section numbering is refused for continuous books, which cannot apply it; use paginated layout or remove section numbering to clear the refusal. The default opening is `recto` when `rectoOpenings` is on, otherwise `any`. Under recto openings the body begins on a recto, so its odd folios fall on rectos and a body that opens verso begins with a blank page. The plan inserts a blank before a section whose first page would fall on the wrong side.

A numbering run begins on the first page, at a division change, on the first non-blank page of a section that restarts, and at each record. Continuing sections share a run. A counted blank before a delayed restart remains in the preceding run, while an uncounted page belongs to its run without advancing or ending its total. A `folio` variable and a `pages` variable with `of: 'numbering'` use the same run. The total is the last counted folio text in that run, in its number system; a run with no counted page has an empty total. Document and record scopes remain independent. The continuous margin path has one run per division because continuous books refuse section and record restarts.

`parentRules` is an ordered list of `{ when?, parent }` on a document, section, template or part. Conditions may name a document or section first/last position, a recto or verso face, or blankness. Every stated condition must match, the first matching rule wins, and the last rule is an unconditional required default. The precedence for templated pages is section, then template, then book, then the built-in list. Other sections use their own list, then the book's list, then their built-in list; for a designed page that built-in list is `[{ parent: 'segnavia:blank' }]`, so without declared rules it has no opener or recto/verso alternation. Designed pages have role `fixed`; templated pages have role `body`, including their first page, so they carry folio and section-title variables for parent-page templates. Selection first runs while pages fill with last-position facts false, then runs over the finished pages; a parent change whose text area differs is refused because it would invalidate pagination. `planBookPages` serves only the continuous furniture layer, while `resolveBookPagination` carries the resolved parents used by paginated layout. `book.parentPages` adds named parent pages with `basedOn` to the four built-ins. Host parents cannot use the `segnavia:` namespace; a host restyles a built-in by giving the parent a new name, basing it on the built-in and selecting that new name in `parentRules`. `Book.parse` refuses an unknown parent name, an unknown or duplicate template name, a template name or templated-page region key that is not an HTML name token, and a flowing section whose text-holding parents differ in text width. The width refusal names the flow, both parents and both widths, and IDML import applies the same rule.

Page numbering is set separately for front matter and the body. `numbering.printed` independently controls whether each division's counted folios print; both divisions default to true. An unprinted folio still has its number and advances the count, but its page furniture and `segnavia:folio` value are empty. A generated contents entry on that page remains listed with an empty number. An explicit page reference to it is refused, naming the target and asking for a printed target or for that division's `printed` setting to be enabled. Front matter and body may share a number system only when at least one division does not print its folios. Notes belong to named series declared by `notes: [{ name, placement, numbering, marker, title, contents, contentsLabel }]`: placement is `page`, `chapter`, `part` or `book`, while numbering restarts by `chapter`, `part`, `book` or `{ heading: n }` for an authored heading level from 2 through 6. `footnotes.restart` accepts the same numbering scopes. A book-placed series is listed in the contents and outline by default when it has notes; `contents: false` omits it, and a non-empty `contentsLabel` replaces its title in both lists. Those two fields are refused on other placements. `footnote` and `endnote` are the two default series, configured by the compatible `footnotes` and `endnotes` settings; a declaration with either default name overlays its supplied fields on that default in its original position, and further series follow in declaration order. Each resolved series carries its id stem and whether ids use chapter scope or the series' numbering scope. The default footnote keeps its `fn` stem and chapter-scoped ids, including when it numbers through the book; the default endnote keeps its `en` stem and follows its numbering scope. Other series use a `note-<name>` stem and their numbering scope. Heading-scoped ids use both the chapter or chapter-zero section key and the heading-run ordinal. A marker is an Arabic, lower- or upper-case Roman or Hebrew number system, `symbols` for the default `* § ‖ ¶` sequence, `{ symbols: ['*', '†', '‡', '§'] }` for a series-supplied sequence, or `{ mark: '⁂' }` for a fixed unnumbered mark. Symbol sequences cycle through their entries and then repeat each entry twice, three times and onward. Supplied entries and fixed marks contain one to eight non-whitespace characters; a supplied sequence is nonempty, and its entries have distinct primitive roots so their repeated marks cannot collide. Fixed-mark notes still receive unique internal counters and ids. An omitted footnote marker prefers the first marker in the language's order, while an omitted endnote marker prefers Arabic; when that preference conflicts, the series takes the first nonconflicting marker in the language's order. Hebrew (`he` or `iw`) tries Hebrew, Arabic, symbols and lower-case Roman; other languages try symbols, Arabic, lower-case Roman and Hebrew. Two used number-system series conflict when their systems match. Symbol-like series conflict when entries have the same primitive root or a fixed mark is a repetition of a sequence entry. A number system conflicts with a symbol-like marker made only from that system's characters: decimal digits for Arabic, the corresponding Roman letters for either Roman system, and Hebrew letters plus geresh or gershayim for Hebrew.

The transform computes a numbering scope and a placement target from each series and the canonical book-section entry. Chapter scope uses the flowing chapter number, with front matter and held sections sharing scope zero; part scope uses the innermost enclosing part id and falls back to book scope outside a part. Heading scope walks the authored text independently of contents listing and depth. Its ordinal-zero run precedes the first heading at the configured level, and every matching heading starts the next run. Chapter-zero sections keep separate ordinals under namespaced section ids, while a section with `opens: 'continue'` carries forward the heading scope and last ordinal of the flowing section it joins. A page series becomes its own continuous note block or paginated notes galley. Continuous blocks under one paragraph appear in series declaration order and carry only that series' notes. On each page, the used series stack in declaration order in one notes area; each group contributes its measured top gap and its note fragments, while a group with no notes takes no space. A continued note remains in its series group on the next page. A chapter series follows its owning section, except that front-matter notes fall to book end; a part series follows the part's last section, and a book series sits between body and end matter. Collected sections are ordered by series declaration. Their heading is the series title. Only a book-placed series lists its section in the contents and outline; notes that fall to book end from a chapter or part series stay unlisted. Inside a section, notes fall into runs, one per numbering scope. A run is headed by `p.segnavia-notes-scope` when its numbers restart and the numbering scope is no wider than the placement (heading, chapter, part, then book). Heading-numbered chapter placement prints only `p.segnavia-notes-scope[data-segnavia-scope="heading"]` run labels. Part and book placement print the chapter title once as a group label and the authored heading's language runs as each headed run label; ordinal zero has no run label. Page footnotes restart without printing labels. Other headings use the scope's title, and every label's direction is resolved from its text. A series numbered through the book, a run whose scope has no title (part numbering outside any part), and the shared chapter-zero run of front matter and held sections print no heading. Continuous mode refuses chapter and part placement.

An authored note may have an id. A later `<a data-note-ref="id">` becomes another call carrying the original marker and linking to the one body; it is marked `data-segnavia-note-repeat`, and pagination does not measure it as another page-note call. A reference without an earlier authored note is refused. The composer finds first calls through `.segnavia-note-ref > a` and admits only targets in the page-note galley, so the measurement has no dependency on a default series name.

A note body containing only inline content is a paragraph. When any authored element in the note would close an open paragraph, the body is instead a classed and identified `div` that preserves the authored children. Its marker or line label runs into the deepest first child that holds text; before an empty first block, list, table or other non-running block it remains directly in the body on its own line. This applies to every placement, including page notes, whose continuations do not repeat the marker.

A paginated book without a page is refused. More than one contents entry is refused. Front matter and the body cannot use the same numbering system when both divisions print, and page margins must leave a text area. Orphans and widows default to two lines; a block may override them through CSS. `fragmentation: 'safe'` adds zero-specificity keep rules, while `'none'` leaves breaking to authored CSS. Column blocks declare `data-columns` from 2 to 4 and take their gap from `page.columnGap`. A run of columns balances on each page by height: its tallest column is as short as it can be without splitting a keep-together run, unless that run is taller than the page's text area. A measured block may also carry `columnRuns`, line ranges set in columns within the block; the lines outside them take the block's own count. A flow child, or an element inside it, whose computed `column-count`, or fallback `data-columns`, is greater than one produces these runs with its computed gap; a flow child's own `data-columns` keeps the page-gap model above. The galley holds one author-width column, while each direct `column-span: all` child widens back across the container and remains outside the runs. Each column window starts at the container's painted content box and steps by the scaled column width and gap; its clone keeps everything before the window and drops the container's children that lie wholly after it. A visible computed `column-rule` is drawn between adjacent non-empty author column windows, centered in their gap and spanning their page row from its highest window top to its lowest window bottom. A row is a run of one flow's windows of one column count whose column index keeps rising, because a row's windows settle a few pixels apart; spanning children end a row, and page-level `data-columns` blocks do not inherit this author rule. Nested column containers, including a CSS column container inside a flow child whose `data-columns` exceeds one, containers whose block extents overlap, `column-fill: auto` with a definite block size, non-direct spanners, non-uniform ancestor transforms, inline borders, painted backgrounds and counts above 12 refuse with the responsible element and property and the change that clears the refusal. Head templates name variable and record-slot parts. Content variables choose `start`, `first` or `last`; section-title and part-title variables remain scoped to their flow; folio and page-total variables choose numbering, document or record scope. A part-title variable names a part and reads the nearest enclosing part of that name, including the part's own opening pages, or resolves empty outside it. The plan carries one resolved variable map per page, and every furniture path fills templates from that map. `data-region` names and fit lengths are validated at the parse edge. `bookDocument` builds the ordered sections, generated contents and note bodies as one pure HTML transform, and paginated mode lays page-note bodies out in per-series galleys.

### Line numbers and side notes

Paginated books and printed documents may set `settings.lineNumbers` and mark a content field's top-level block or container with `data-line-numbers`; text blocks beneath a marked container count, while headings, figures and tables do not. The layout package derives displayed numbers purely from measured block lines and the finished plan, with restart by page, section or never. The interval displays multiples of that interval, while `start` sets the counter's first value. The composer draws the resulting isolated text after composition, outside the text measure, so it does not alter wrapping and the same geometry reaches screen and PDF. Physical outer and inner sides follow the page face; logical start and end sides follow each numbered block's direction. In the text area a number on the text area's outer edge stands a gap away from its column, and a number on an interior column edge sits in the column gap. A number that crosses the page edge, a furniture region or the column gap, or that overprints another number in the margin, enters preflight as `margin-overset`.

Those documents may also set `settings.sideNotes` and place the presence attribute `data-side-note` on a block or inline element in flowing content. The element is removed from the text measure while its rich HTML, heading semantics, identity and own resolved direction remain intact. Galley measurement anchors a block note to the first counted line of the immediately following measured block, falling back to that block's first line and then to the note's static position when no block follows; an inline note anchors to its containing line. Logical start and end follow that anchor block's computed direction. Layout maps each anchor through the finished page window and resolves outer, inner, start or end through the same side model as line numbers. The composer moves one window instance into the margin band, keeps its outer edge one gap inside the drawn inner edge of margin line numbers on that side (or the page edge when there are none), keeps its other edge one gap from the text area, and stacks overlapping notes downward. A margin too narrow for the resulting note band, or a note that crosses the page, furniture or a line number, is a `margin-overset` issue with a `side-note:<id>` subject. Side notes do not flow or carry to another page, and footnote placement is unchanged.

A note series may set `key: 'line'` to replace counter calls with line-keyed apparatus labels. Its note follows an optional immediately preceding `data-lemma` element and prints the counted number of the line where that lemma begins, the lemma text, its `lemmaSeparator` (default `]`), and the note text; without a lemma it prints only the number and note. The reading text keeps the lemma and receives only a zero-size measurement anchor in place of the call. A series marker chooses the label's number system and must be numeric; when omitted, the document's resolved line-number system is used. Number and lemma are isolated independently while the plain separator remains in the apparatus direction, allowing Unicode bidirectional mirroring. Line labels are filled from the previous plan alongside page references and participate in the same bounded convergence loop, so page-restarted labels and held-note widths settle before composition. Line numbers are counted only by the paginated composer, so a line-keyed series needs paginated mode and `settings.lineNumbers`, and the book refuses it otherwise. The label's number carries its own attribute, `data-segnavia-line-label-number`, so it stays inline in the note rather than taking the margin number's geometry. The composer fills labels in the source galley and refuses any label it cannot fill: one whose anchor sits outside counted flowing text, such as in a designed or templated section, or a document whose labels arrive without their series configuration. It never prints a label with no number. The call's anchor keeps its link to the note body for measurement but is taken out of tab order.

`bookPdf` prints a continuous book with a page setting, or a paginated book from the library's page plan. Continuous mode prints the body first to locate every destination, including the hidden anchors for content-variable set points, inserts blank pages when recto openings are enabled, and checks a second body print against that prediction. The destination page and vertical position order each page's set points; because that order does not reconstruct columns, a multi-column continuous flow can order set points differently from the composer. Front and body form one page-variable sequence, so a content value set in front matter carries into the body as it does in paginated mode. When a declared content variable picks `start`, the renderer reads printed text only on pages carrying set points; a set point is at the start when that page has no text baseline above its destination. Non-text content above a set point is not seen by this test, unlike the paginated composer's line-based decision. Front matter is reprinted with its final front- and body-page numbers, and an odd front matter receives a trailing blank. The page planner selects the default recto, verso, opener or blank parent for each physical page. Those parents place the library's section-title and folio head templates in their regions; opener and blank parents omit the title template, and blank parents omit the folio template. A separate Chromium print renders and overlays that furniture layer, then the renderer joins front and body and rewrites contents and note links to explicit destinations before applying effects, press and limit passes.

A paginated page window recursively trims block containers to the content painted by that window. Each child outside the window stays as an empty stub, so selectors still count it, and the stub beside the kept content takes the height of the stubbed boxes, which keeps the galley's measured positions. List ordinals and resolved `dir="auto"` values are pinned on retained content. A box that holds inline content, a table, flex, grid, multicolumn, inline-level or transformed subtree stays whole; counters or quote-depth drivers keep their flow whole, while `:has()` or `:empty` keeps a flow whole only when the selector can match within it. Each retained line is checked against its galley position after placement, and a mismatching top-level block is replaced by its full clone before printing.

**Per-section paper.** A paginated book may print sections on different paper. `style.pageGeometries` declares named geometries, each with a paper, an orientation, margins and columns. A flowing, designed, templated or placed section chooses one with `pageGeometry`. A section without `pageGeometry` uses the book's `page`; the default is the absence of a name, never a reserved one. Each section is built, measured and paginated at its own geometry's text area. Its default parent pages take their margins from that geometry, and a placed asset or motif is resolved at that geometry's paper width. The whole book is still one composition and one print. Each geometry becomes a named `@page` size, every page carries its geometry's name, Chromium prints with `preferCSSPageSize`, and the renderer then corrects each PDF page to its own size. The trim and bleed boxes come from each page's own trim, plus the document-wide `print` bleed: press fields never vary by section. Folios continue across geometries, and recto and verso stay physical page parity. The page plan records a page's geometry only when it is named. A page at the book's own geometry therefore keeps the fingerprint it had before geometries existed, and a plan saved for a single-geometry book still replays. The paginated screen view shows every page at one shared scale, fitted to the largest page. In a spread the two pages meet at the spine and the shorter page is centered vertically. A book with one geometry shows exactly as before. Parsing refuses an unknown geometry name; `pageGeometry` in a continuous book, which has one screen flow and one paper; a `continue` section whose resolved geometry differs from its predecessor's; and a named parent whose text area does not fit its section's paper. An imposition whose pages have more than one geometry is refused at print time, naming the pair. Each refusal names what clears it.

Page margins must leave a positive text area on every resolved parent page. A
flowing section's column measure uses its shared parent text width, while text
height follows each page's selected parent. Its galley image cap is the minimum
text height across the text-holding parents its parent rules can select, so an image measured in
the galley can fit every page that holds the flow; page-note image clones use
the same cap. Before pagination decides each page's parent, a templated holder is
staged for copyfit, fill and measured properties at the least text width and least
text height across the text-holding parents its parent rules can select. A section's
first content stays on its opener: a first unit that
does not fit the opener's text area is refused, naming the opener parent and its
height, rather than moved to a body page. Only a page that leftover notes from
the previous section fill takes a body parent before the opener.

### Tagged PDF structure

PDF tagging follows one print policy: books and printed documents are tagged,
while plain pages are not. A `pagesPdf` join is tagged only when every input is
a printed document; if any input is plain or becomes a composed sheet, every
part is printed untagged. This keeps the decision on document facts rather than
on the render entry point.

Chromium creates each tagged part's structure. The PDF join owns preserving it:
it puts every part's top-level elements under one `Document` element, hoisting
a part's sole `Document` element, renumbers every page `StructParents` and link
annotation `StructParent` into one `ParentTree`, merges `RoleMap` and `ClassMap`,
and sets `MarkInfo /Marked true`. Marked-content ids remain page-local. A join
containing both tagged and untagged parts refuses and asks the caller to print
every part tagged or every part untagged instead of producing a partial tree.

### Merging finished PDFs

`Renderer.mergePdfs` combines finished library PDFs without re-rendering them.
Each part gets a collapsed top-level outline entry using its host label or its
document title, with that part's existing outline nested beneath it. Named
destinations are retained as `<part>/<name>` entries in code-unit order, and
every link, whether named, explicit or a GoTo action, is rewritten to an explicit
destination within its own part. A part entry targets the top of the part's
first page. Each part is read under bounds: its outline to 10,000 entries and
depth 64, its destination name tree to 100,000 entries and depth 64, and any
cycle in either refuses the part. The host supplies
the merged document metadata once. Protection and watermarking remain a
separate `stampPdf` operation.

When every part is tagged, their structure is preserved beneath one `Document`
element; a differing part language is retained on its top structure elements.
If any part is untagged, the result is wholly untagged and reports the original
indexes of those parts. Part failures are collected and refuse the batch unless
`skipRefused` is true and at least one part remains. Whole-merge sheet, byte and
deadline limits always refuse. The merge carries no catalog `/Dests`, page
labels, viewer preferences, open action or AcroForm; library-produced PDFs do
not rely on those catalog features.

Two drawn layers are outside that tree. Imposed press sheets are untagged
because composition draws their pieces as form XObjects. A continuous book's
margin-layer furniture is likewise drawn as form XObjects and is not part of
the book's structure tree.

### Printed book structure

Part and chapter numbers are opt-in structure numbers, separate from page folios and from the internal chapter counter used by notes. Root `numbering.parts.style` and `numbering.chapters.style` enable their levels. Styles are `arabic`, `roman-lower`, `roman-upper` and `hebrew`; English defaults to upper Roman parts and Arabic chapters, while a Hebrew book defaults both levels to Hebrew letters. A part may override either style for its descendants and set `numbering.parts.restart` or `numbering.chapters.restart` to a positive integer start value. Style and restart inherit independently from their nearest enclosing part, so a nested part that changes only the restart keeps the outer style. Chapter counts continue across parts unless restarted, while nested part counts restart in each parent. An authored non-empty string or positive-integer `number` replaces one node's displayed text without removing it from the count; `number: false` skips that node. `Document.parse` refuses an authored integer or restart above the effective style's maximum, naming the node path, value, style and maximum before a formatter can throw. Front matter, end matter, contents, generated notes and records are not chapters.

The computed number is shared by the contents, PDF outline and text variables. Contents place it before the label in an isolated `segnavia-contents-number` span; the outline uses “number label”. `chapter-number` reads the current chapter and is empty on a part opening page that has no chapter; `part-number` names a part as `part-title` does. A part's `contentsLabel` replaces its title in both lists. These generated classes and values are headless and add no appearance.

A part may use `opens: 'continue'` after a flowing section when its resolved geometry is unchanged and it sets no `parentRules`. Authored part HTML joins that flow. Without HTML, the library generates an isolated `segnavia-part-heading` containing `segnavia-part-heading-number` and `segnavia-part-heading-title` spans. A continuing part cannot be first in its division or part sequence or follow a non-flowing section. Other parts retain their forced print break, and a non-continuing title-only part remains an outline level rather than gaining a page.

Part depth is added to the heading level inside a section for both contents and PDF outlines. A `contents` node's `contentsDepth`, which defaults to 2, lowers to `contents.depth` and counts only levels inside each section, so adding parts does not remove chapter h2 entries and parts always appear when included. A section's optional `contentsDepth` caps its own entries at the lower of that value and the book depth; it cannot raise the book depth, and `contents: false` still removes the section and its headings. A chapter's headings start at level 2 under its level-1 title, while a designed or templated page's `<h1>` shares the title's level 1, so a cap of 1 lists a chapter's title alone and a designed section's title with its page `<h1>` headings. The separate root `outline.depth` accepts 1 through 6, defaults to 6, is available only on book and printed documents, and is unaffected by section contents caps.

Every heading carries independent `listed.contents` and `listed.outline` facts. Author HTML sets both with `data-segnavia-listed`: an absent attribute means both, `contents` means only the printed contents, `outline` means only the PDF outline, and `none` means neither. Other values are refused with that accepted list. The removed `data-contents="exclude"` is refused with `data-segnavia-listed="outline"` and `data-segnavia-listed="none"` as its replacements. A book section with `contents: false` still omits its title and owned headings from both lists. A heading listed in neither needs no id and is not collected; a listed heading without an id is refused.

`documentOutline(source, plan?)` is the pure shared outline policy. HTML gathers its plain `OutlineSource`: document direction, resolved depth, headings in document order and block ids in document order. Each `OutlineEntry` carries `id`, `title`, heading `level`, structural `depth`, and an optional physical 1-based `page`. Structural depth nests under the nearest earlier lower heading rank, so missing ranks do not create missing depths. When a saved plan is supplied, a heading takes the page of the latest page start at or before its block in document order. A page whose start carries no id is a barrier: a heading after it and before the next id-bearing start gets no page rather than a guessed one.

Paginated book views carry that canonical source as `pagination.outline`, so the browser composer and PDF outline writer do not reconstruct separate heading lists. The composer gives every listed heading an `aria-level` equal to its structural outline depth and gives an unlisted heading `role="none"`. When an outline entry such as a title-only part has no heading block, the home clone receives a direction-isolated, visually hidden `role="heading"` node at the entry's depth. Its zero-specificity geometry is one pixel, one line and overflow-hidden; it is not clipped out of Chromium's structure tree. A cloned element whose source id is homed in another window loses that id and is `aria-hidden`, leaving one semantic home for that content whether or not the view carries an outline. Only heading levels, `role="none"` and hidden outline headings depend on `pagination.outline`.

One PDF outline writer consumes that policy for both books and printed documents. Each heading destination is kept as a link target by a hidden block of zero-width links, which books and printed documents place outside `[data-segnavia-galleys]`: the composer measures every child of a flow as a block, so a block inside a flow would add flow extent and could open an empty page. Outline branches open collapsed, and every bookmark uses a UTF-16BE text string and an explicit page destination retained across joins. A viewer reads a bookmark title by its first strong letter, or left to right when it has none. When that direction differs from the document direction, the renderer prefixes exactly one matching RLM or LRM, so a title with no strong letter in a right-to-left document is marked RLM. A PDF with an outline opens its outline pane.

The outline uses the same `contentsLabel` choice as the contents entry, but omits the subtitle. The bookmark keeps its own direction rule after that choice; `entryDirection` applies to the contents label and subtitle.

Document metadata has a title, optional ordered `authors`, optional `subject`, optional language, and optional host-defined extra string fields. One PDF writer serves books and printed pages: it writes the title, semicolon-joined authors, subject, and extras to the Info dictionary; the language to the catalog; and the defined fields to Dublin Core XMP. Extra fields also pass through under XMP's `pdfx` namespace. A book supplies these document facts from its book model. `pagePdf` and `pagesPdf` accept them once for the render job, after all pages have been joined or imposed, rather than on any individual page. Without job metadata those paths remove the placeholder title Chromium derives from the render tab's reserved origin, `segnavia.invalid`, while preserving an author title. The printed-page preview frame carries the same escaped title and keeps the page language on its root; the metadata language is a PDF catalog fact. Continuous and paginated book printing add structure after their links have become explicit destinations and refuse a heading whose printed destination cannot be established.

Paginated mode measures Chromium line boxes and their opening and closing box-decoration edges, plans pages and folios with `planBook`, and prints the composed papers once. A block's breakable lines descend through in-flow block-level children at any depth; tables retain row-band measurement, while images and figures retain their own boxes. A forced page break (`break-before` or `break-after` of `page`, `left`, `right`, `recto` or `verso`) on any in-flow block-level descendant of a flow child (not a side note, an absolutely or fixed positioned box, or a composed continuation) starts a page at the first line the descendant owns, or at the first line after it; a break at the block's own first line, or past its last line, is the block's own break, and an inline-level box never breaks the flow. Each planning unit extends from the lesser of its line top and opening decoration edge to the greater of its line bottom and closing decoration edge. Flow ends use that full extent. An internal window edge starts at the lesser of the adjacent extents' midpoint and the next unit's opening edge, then stays between the preceding line's bottom and the next line's top. Thus a box split between lines is sliced, an opening decoration wins over an overlapping trailing shadow, and no edge enters either line box. A window's first block keeps the offset of its first in-flow content from the galley even when a descendant margin collapses through the block start. A rendered, in-flow table measures as its own rows' bands, whether it is the block or sits inside one, such as Markdown's wrapper, so it breaks between rows; a nested table contributes its own recursively measured row bands to its outer row and therefore breaks between its own rows. Each measured line carries the combined height of the headers for the tables crossing its top. A page reserves the header height of the line where its first window starts, and every column of that page is charged that height. Every table crossing that line repeats its header, regardless of other content in the block, with outer headers above inner headers at each table's inline position. Repeated headers are the resolved snapshot described under repeated table headers: caption, column groups and header group in their resolved style, with pinned column sizes and no block-start margin. The composer waits for the galley to settle, records measured keeps, and refuses flows that never establish measurable lines. Page-reference convergence repeats composition until every reference agrees with the resulting plan. The plan carries each page’s display folio, whether that folio prints, its numbering-run total and resolved variables as its single source; a null display folio marks an uncounted, blank or counted-but-unprinted page, and `folioPrints` tells the last apart from the others. Plan version 10 keeps the space before a section's first line in its first page window, yielding as much of that space as needed to leave room for the first line and the notes that print with it; plans from earlier versions must be recomputed. The composer fills generated contents numbers and authored page references through the same selector but reads their role from a sanitizer-reserved, library-owned contents marker: a contents entry on an unprinted page gets an empty number, while an authored reference to it refuses. The continuous margin layer resolves its joined front-and-body page sequence with the same layout-package carry and pick policy as the paginated composer, resolves named head templates from those page variables, and fills parent regions through `fillRegion`. Designed and templated pages retain their measured holders, and page-note clones are aligned and settled against their galley measurements before composition completes. Dressing runs in yielded chunks and publishes progress without changing page order, counts or folios; pages stay monotone within a planned total, and a changed repair total ends at that repaired count. After final composition, the enabled preflight checks report their issues, with region and furniture overset among them, along with page folios, region subjects, each page's first and last marked ids, and fitted sizes. A page's first id is the nearest `data-segnavia-id` ancestor of the first content on its first line, and its last id is that of the last content on its last line. Content is text and replaced elements in DOM order, so the ids follow logical order in either direction; side notes and out-of-flow content are skipped, and a line without a marked owner falls back to its block's id. `pageListFromFacts` turns those facts into a format `PageList`, `{ version: 1, pages: { first, last }[] }` of at most 10,000 pages with ids of at most 256 characters, and refuses a page with no marked range. The composer writes the bounded report to `data-segnavia-preflight`, posts it to the host, and refuses an error-severity issue before marking the document composed; an `off` profile collects and publishes nothing. Book, printed-page and page-image renders can enable the same profile, receive the re-bounded report before output, and refuse the same error text; a profile that does not resolve is refused where the render options are parsed, before any browser work. Their optional `progress.report` binding receives bounded render progress and is not installed when the option is absent. Each report is `{ stage, stages, done, total, input? }`: `stages` is the render's ordered subset of `compose`, `set`, `impose` and `finish`, and each stage counts only work that render actually performs. A `set` unit is one output part printed by a tab, counted before setting starts; convergence retries refine their part without adding units. `pagesPdf` reports `compose` and `set` separately for each surviving input under its original zero-based `input`; an input refused before work reports nothing, while an input refused after reporting leaves its last report in place. For slot fills, `pagesPdf` and `deckPdf` span their compose, set and impose totals across every copy, so each done count advances through the copies: `pagesPdf` per original input and `deckPdf` for the whole deck. `pagePdf` reports each copy under its copy index as `input`. A host can draw one bar by averaging the latest fractions for the surviving inputs in a stage. Progress is monotone per stage and input, and `impose` and `finish` report only the pass that produces the output. Render's `OverflowReport` remains limited to print geometry and no longer carries region or furniture entries.

A printed page's composition can be saved and followed. Preflight facts report each composed page's first and last marked id, and `pageListFromFacts` turns them into a `PageList`: a version and, per page, `first` and `last` ids. `pagePdf`, each `pagesPdf` input and the `<segnavia-printed-pages>` viewer accept a `pageList`, so either side can follow breaks the other saved, even when fonts or measures shift slightly. The viewer carries its list into its page count and into every paper it composes; setting it reloads the viewer, and a refusal fires the viewer's `error` event. Before composing, the composer refuses a list that names an id the document no longer marks, an id marked more than once, or marks out of document order, naming the page concerned. It then forces each saved page start: a block start takes `breakBefore`, and a start inside a block gets a forced line break before it whenever content of that block precedes it, so the measured line carrying the mark takes `breakBefore` whichever way the paragraph composer breaks. Of the per-line clones a justified paragraph makes, only the first fragment of a marked inline counts. After pagination the composer compares each page's marked range with the list and refuses on the first page that differs, or on the first page past the list's end. A `pageList` on a page without `printedPages` is refused. Each refusal names what clears it; for a stale list, that is previewing again and saving a new list, or rendering without `pageList`. Without a list, pagination is unchanged.

For slot-filled `pagesPdf`, the input-less impose total also spans every copy. For slot-filled `deckPdf`, the input-less set and impose totals span every copy; the copy-index rule above applies to `pagePdf`.

Each rendered tab receives a prepared-slots document view whose `marked` counts are derived from the frames it renders. Frames measured together form one group, while separately measured pages and slides form separate groups, and every view reads the shared live fit report.

`filledBook` returns `{ value, slots }`: the filled book and the prepared slots, which every print of that book receives explicitly. `filledPage`, `filledPages` and `filledDeck` return the same shape, and a deck records one frame of measurement marks per slide.

Parent-page region HTML, including the built-in `head` and `foot` regions, places `segnavia:head-template` with a
`data-motif-name`. The template joins declared variable or record-slot parts,
drops empty parts, optionally collapses equal sides, and isolates every value in
its own `bdi`; the separator uses the template direction. Every composer and
server margin fill resolves the template for the page and passes it through the
shared `fillRegion` path. Unknown templates, variables and record slots are
refused while parsing, as is a placement whose element is not closed.

The library declares the variables `segnavia:section-title`, `segnavia:folio`
and `segnavia:pages-total` and the templates `segnavia:running-head` and
`segnavia:folio`, which the built-in parents place. A parsed book, document,
printed page or book-view pagination holds only the author's declarations, so it
re-parses to the same value; every consumer joins the library entries at the
point of use through `withLibraryEntries`. An author name starting with
`segnavia:` is refused, and so is every reserved motif key other than
`segnavia:head-template` in parent-page region HTML, including the built-in
`head` and `foot` regions. A head-template
placement anywhere else is refused with the remedy of moving it into a parent
region.

An authored text variable with `from: 'part-title'` names a part through its
required `part` field. It resolves to the nearest enclosing part of that name,
is set once at the start of each flow, and resolves empty when that flow is
outside the part. Parsing refuses a part name that the document does not
declare.

Document and record numbers have one rule, `bookVariablePageNumbers`: the plan
and the server margin layer both count across the whole document, front matter
included, in the body numbering system. A blank page counts toward the record
that opens after it and shows no folio.

## Media and placement

Media is an asset kind beside deck, page, paper, book, sound and shot: a placed graphic, raster or vector. `Media.parse` reads the facts a host fills when it stores the file; the value describes the source and never carries its bytes. `format` is the source format (`png`, `jpeg`, `gif`, `webp`, `svg`, `pdf`, `ai`), and `MEDIA_FORMATS` states what each format has: pages for PDF and Illustrator, a pixel resolution for raster. `size` is intrinsic, in pixels for raster and points for vector. A PDF or Illustrator file lists its `pages`, each with an optional name (an artboard name or page label), its `media`, `crop`, `trim`, `bleed` and `art` boxes in points, a quarter-turn `rotate`, and a positive `userUnit`. For vector-draw rendering, the selected PDF page's source bytes are authoritative: render reads `rotate` and `userUnit` from those bytes and replaces the host's values. `alt`, `caption` and `credit` carry their text with an optional `lang` and `dir`; `mediaTextDirection` resolves each through `resolveDirection`. Media a host extracts from one page or artboard of a PDF or Illustrator file records `derivedFrom` (the source's address, its page and an optional name), so the host can extract it again after the source changes; a format with pages cannot itself be derived.

Sound is an asset kind whose `format` is `mp3`, `m4a`, `ogg` or `wav` and whose positive `durationMs` records its duration. Its `title`, `description`, `caption` and `credit` are media text, and its optional `image` names its cover media.

A `Placement` is one asset placed in another. It names the placed asset by `kind` and the host's `address` and carries what belongs to this use: for media, the `page` (a 1-based number or a name) and the page `box` that bounds it, a `crop` of physical inset edges as CSS lengths or percentages, a `fit`, and an `alt` that overrides the asset's. `Placement.parse(input, container, placed?)` reads what the container accepts from `PLACEMENT_ACCEPTS`: a board accepts every kind, page and deck accept media and sound, a book accepts media and pages, and paper accepts only media. It refuses page, box and crop on any kind but media, and page and box when the placed media is given and has no pages. A page name or number the source does not have is not refused here; it is reported when the placement resolves. A crop whose opposite edges together leave no area is refused. `findPlacementCycle` walks a graph of placements by address and returns the first chain that reaches its own start, and `checkPlacementCycles` refuses it, naming the chain. Every refusal is a `PlacementRefusedError` naming the field and what clears it. `jsonSchemas()` includes both shapes for hosts that do not run TypeScript.

Page and book HTML place media through an `img` with `data-segnavia-media`, plus optional `data-segnavia-page`, `data-segnavia-box` and `data-segnavia-crop`. Page accepts a positive integer or a name; a digit string with leading zeroes remains a name. The host seam is `placements.resolve`, a `ResolvePlacement`: `(placement, { purpose, width?, signal, day? }) => Promise<ResolvedPlacement | undefined>`, where purpose is `screen` or `print` and `day` is the established as-of day on every surface that resolves one. Width is the image's positive integer width or the document viewport width when the caller knows it; it is absent when no placed width is available, and the resolver then chooses its own rendition.

A book entry `{ kind: 'placed', placement }` accepts media or a page. Frame resolves it before building the book: a page becomes the same designed section used by an authored designed page, while media becomes a designed section containing the ordinary resolved image; either result keeps the entry's title, contents setting, opening side and parent pages. Live preparation without `placements` builds that section with the placement placeholder so pagination remains stable. Server print preparation instead refuses the first unresolved entry by path and asks the caller to pass `placements`. A deck slide may carry `{ media: placement }`; its player, thumbnail, browser print, PDF and slide-image paths resolve that placement and draw the result through the existing image-slide path. Print paths request print purpose. A declared sound placement refuses every print and PDF path with `SoundPrintRefusedError` and code `sound-print` before resolution or placeholder output; screen purpose continues to use the placeholder when it has no media rendition. Without `placements`, a media slide draws the placeholder. Missing, failed, unsafe or wrong-kind answers use the same classifier, placeholder and report reasons as placed HTML images.

A board item stores the shared asset kind `media`; the former stored kind `image` is no longer accepted. One address names one asset of one kind, so the board document edge refuses an address used by items of different kinds. Its `resolveItem` seam still answers media items with its `{ kind: 'image', src, width, height }` drawing value, and may instead answer an item as unavailable as described in the `<segnavia-board>` row. `AssetResolver` is the host-facing `ResolvePlacement<ResolvedAsset>` type accepted by the frame placement option and every adapter. `boardItemFrom(resolve, signal?)` adapts it to the board seam and uses the optional board-batch signal. `slotAssetFrom(resolve, context?)` adapts it to slot `resolveAsset`; context can supply purpose and width, purpose defaults to screen, and width is omitted today unless the adapter caller supplies one because the slot seam exposes no placed box. `idmlAssetFrom(resolve, uris, context)` resolves a supplied URI set ahead of import and returns today's synchronous URI-only `IdmlAssetMap` of sanitized image markup; the importer continues to make no network call.

Motifs expand first, then placements resolve. Normal book sanitizing follows resolution. Page HTML is shown in its sandboxed frame without library sanitizing, so the resolver itself applies the same PNG, JPEG, GIF, WebP and SVG `data:` image rule that the sanitizer applies to an image source. When the author omitted `alt`, the media alt is used; when the image has neither `lang` nor `dir`, its declared language and resolved direction are written with that adopted text. Crop becomes `object-view-box: inset(...)` after any authored declarations.

For a PDF media answer, `bytes` optionally carries the source file. Only `pagePdf`, `pagesPdf` and `bookPdf` (placed book entries included) draw it as vectors, and only they load and validate the bytes; screen views and every other operation pass the answer through unchanged and draw the host's `src` rendition, so a bad source cannot replace a good `src` there. Vector-draw print resolution selects a 1-based page number or a name from `media.pages`, defaults the boundary to crop and applies the PDF box fallback chain (crop to media; trim, bleed and art to crop and then media). It lays out a transparent marker image whose natural size is that boundary's displayed size in CSS pixels, 96/72 per point (`CSS_PIXELS_PER_POINT`), so a placement with no authored size prints at the page's own size. `object-view-box: inset()` resolves a px crop in that natural space, so the renderer converts px insets to points before applying them to the page box; percentages apply directly. A crop that leaves no area, or a marker split across output pages, refuses the render with `RenderRefusedError`, naming the placement and what clears it (a smaller crop; keeping the placed element on one page, for example with `break-inside: avoid`). A selected page with no content stream is blank and draws nothing. A source `/UserUnit` that is missing, not finite or not positive reads as 1, the PDF default. At print time the marker is wrapped in a link so Chromium reports its fragmented output page and rectangle. That wrapper changes selectors that depend on the marker's parent or sibling position, including child combinators, adjacent siblings and `:first-child`; print styles for placed PDFs must account for it. The renderer validates the bytes with the bounded received-PDF loader, measures each marker's paper, content and ancestor clip rectangles, then replaces the marker after Chromium printing with the selected page as a clipped transparency-group Form XObject inside a PDF `/Artifact`. One source is loaded per address and one form is embedded per address, page and box. The copy carries page contents and resources only, so source annotations, actions, JavaScript and embedded files do not enter the output. An answer without `bytes` draws `src` exactly as before. The host retains both source bytes and any derived screen rendition; the library stores neither.

For that screen rendition, the host calls render's `pdfPageImage` with the source bytes, a 1-based page number, the same optional page box and a pixel width. Render rasterizes the selected page offline in its own Chromium and returns a white-ground PNG. Boxes, `/Rotate` and `/UserUnit` come from the bytes, not from `media.pages`: a page inherits its MediaBox and CropBox from its page tree, while bleed, trim and art are read only from the page itself; a box is read from any two opposite corners, and an optional box that is not four finite numbers enclosing an area counts as absent, so the same fallback chain applies. The PNG has the requested width and the selected box's aspect as displayed, so a page turned a quarter by `/Rotate` swaps its sides. A page beyond the PDF's page count, a page with no usable MediaBox, or a size above the 50-million-pixel ceiling refuses with `RenderRefusedError`. The host stores that PNG as media with `derivedFrom` pointing to the source PDF and answers screen-purpose `placements.resolve` requests with its image `src`. The frame remains an image consumer and never parses the untrusted PDF.

An invalid placement, missing answer, refused source or resolver failure leaves an `img` containing a light-gray bordered SVG data-image placeholder and `data-segnavia-placement="missing"`. The optional report receives its address, page, reason and any failure message. `<segnavia-page>`, `<segnavia-paper>`, `<segnavia-document>`, `<segnavia-book>` and page `<segnavia-thumbnail>` views accept `placements: { resolve, report? }`, as do live board page, paper and book items, browser `printPages`, `printDeck` and `printDeckValue`, and render's page, book and deck PDF and image operations. The frame elements use screen purpose and browser/PDF printing uses print purpose. Deck resolution owns an abort signal that ends when its controller is destroyed or its deck is replaced; board adapters accept their resolution batch's signal. Without the option, authored page placement attributes remain authored, while placed book entries and deck slides use their documented placeholder or refusal behavior.

## How a shot is made

The default capture viewport is 1280×720, the same aspect ratio and size as
the default deck canvas. Capturing at the deck's aspect ratio therefore needs
no fitting; image and shot fit is for captures whose shape intentionally
differs from their deck. `CaptureConfig.devices` optionally runs every selected
flow once for each listed device. Desktop uses `CaptureConfig.viewport`; tablet
and phone use `DEVICE_SIZES`. `FlowContext.device` names the current run so a
flow can take a device-specific path. The same device is part of the
`FlowIdentity` passed to `contextFor`, `extras`, `observe` and `refuseShot`, so
the host can provide matching context such as mobile input or touch support.
Desktop captures remain in
`Manifest.shots`; tablet and phone captures are stored by device and shot key
in `Manifest.deviceShots`.

1. `capture` launches Chromium, calls `host.open`, and runs each selected
   flow and device in its own context.
2. `flow.shot` settles the page and measures each annotation's element. A
   target must match exactly one visible element inside the viewport, or the
   flow fails, naming the step and the locator.
3. `layoutAnnotation` turns each box into a ring, badge and arrow.
4. The clean image is written. If asked, the same SVG the viewer draws is
   overlaid to write the annotated rendition.
5. Only a flow-device run that finishes moves its shots out of staging.
   `manifest.json` keeps the latest shot per key and device, and `report.json`
   records every flow and device, including where a failure screenshot was
   saved.

## How pages are printed on paper

A page stays a page: it is laid out as on screen, and everything about paper
is in its print setting or in an imposition. A host shows a page alone with
`<segnavia-page>`, an ordered document with `<segnavia-document>`, and an
imposition's cells with `<segnavia-paper>`; switching
between them is the host's control. A page with a print setting exports
on its paper (`pagePdf`), its trim, bleed, safe area and crop marks are carried
into that PDF, and `pageImage` draws it at the print sheet's size without
growing the image to the page's content height. A deck lays out one slide on each sheet of its frame-based
print document (`printableDeck`). The `Imposition` value and its arithmetic (`impose` and
`fitPage`) are built in `format`; `printablePages` builds an imposition's print
document for a browser, and `pagesPdf` renders and composes pages onto its
papers. `printPages` prints the imposed papers from the browser. A page with
parent pages expands to one composed printed page per planned page, and
`printPages` places each one in its own imposition cell, its trim aligned to the
cell's trim. The cell must be the printed paper at 100% with `fit: contain` and
no fold. Plain pages and composed pages in one call form a single page sequence
on that imposition. `pagesPdf` and `pagePdf` impose the same way: each
composed page is embedded once and drawn into its cell with its bleed box as the
piece and its trim aligned to the cell's trim, in one sequence with plain pages,
and each input's outline points at the sheet that holds that page's first
placement. The placement geometry is one `format` function, shared by the
browser and the PDF, so both put a page in the same place. The print-only
frame bridge carries a propagated root or body background onto a full-page
element, so root colors reach paper without changing the on-screen page.
`pageImage` may select one 1-based `page` from a composed printed-page run;
the selected paper keeps its planned folio, and a selection that is not a
whole number from 1 through the run's length refuses with its page count. An absent selector retains the first-paper image
behavior, while a plain page has only page 1. `pageImage`, `slideImage` and
`coverImage` accept `omitBackground: true` for transparent PNG or WebP output.
The browser canvas and the library's unpainted paper become transparent, while
authored backgrounds, motifs, watermarks and proof conversion remain content.
JPEG refuses this option because it has no alpha channel.

A host gives a kept page or slide picture an immutable key made from its
content digest, `IMAGE_DRAWING_VERSION`, and the browser build it chose through
`executablePath`. The content digest covers the document, slots, media and
fonts. The drawing version covers the frame document, layout script, render
image path and Chromium settings; the browser build remains a host fact.
Document lowering in `format` and page markup in `html` sit outside the
fingerprint except the `html` modules that `drawing-input-paths.ts` lists, so
a change to the rest that alters pictures raises both versions by hand. `COVER_DRAWING_VERSION`
uses the same drawing-input boundary. `drawing-input-paths.ts` declares the
drawing and non-drawing sides of that boundary. `drawing-inputs.json`
fingerprints the drawing side, the pinned `playwright-core` version and the
offline Chromium arguments. The boundary test walks the transitive frame, render and layout
graph from the page, slide and cover image roots; HTML and format remain
limited to the declared sanitizer boundary. When the drawing-input check fails, raise both versions and run
`bun run drawing:record` after deciding that the changed source can alter the
drawn result.

Every ordinary page frame, including browser print and render output, resolves
its root direction from the page's declared `dir`, then its `lang`, then the
first strong letter in its visible HTML text, with left to right as the
fallback. A `dir` on the author's own `<html>` root takes precedence and is not
duplicated. Composed printed pages resolve direction by the same rule in their
own builder.

For `pagePdf`, each part of `pagesPdf`, and each printed part of `bookPdf`, placed PDF forms are drawn after `printToPDF` and backdrop raster tagging, and before joining, watermarking, press effects and protection. Chromium's document tagging therefore precedes the artifact forms. This keeps their measured geometry local to the Chromium part while allowing every later PDF pass to treat the vector page as ordinary page content. The renderer removes the print-time link wrapper (see Media and placement) and its tagging references when it draws the form.

`pagePdf`, `pagesPdf`, `bookPdf`, `deckPdf`, `pageImage`, `slideImage` and
`coverImage` may add a render-only watermark. For PDFs, Chromium prints its
text or image in a separate transparent layer using the document CSS and
fonts. The renderer draws that layer over the trim inside an artifact marked
as a pagination watermark, before press conversion and output limits run, so
it never enters the document's structure tree. A `pagesPdf` selection names
reader pages; imposition therefore stamps each selected reader page before it
is placed on a press sheet. Books count every joined page, including front
matter. Deck notes count each printed sheet independently, including overflow
sheets; a deck without notes numbers its slide pages by slide number. An image
render adds the same markup in the browser top layer after readiness and
preflight, immediately before capture, so the author document and every
on-screen player remain unchanged. Watermark images pass the render's
ordinary asset policy: an unapproved image or one that fails to decode
refuses the render.
Two-sided imposition, crop marks and folds are built.

After the browser prints a plain page (one without bleed or marks and without
`preferCssPageSize`), a printed document, a book, a page with bleed or marks, or an imposition
piece, the renderer sets every page box to the exact size it asked for at
origin 0: the paper, the bleed box, or the piece's paper. A printed-document or book page is set to its own section geometry's paper, or to that paper's bleed box; the refusal for a page that differs names the page and its geometry. Chromium snaps printed paper dimensions to its own grid
regardless of the unit it is given, so the renderer moves the page content and
link annotations with the box to keep the top edge fixed. The zero origin is
required because a PDF embedder such as pdf-lib's ignores a MediaBox origin.
The press path corrects its page before counting papers, then draws its own
exact trim, bleed and media boxes around it, and an imposition piece is
corrected before it is embedded, so both are drawn at scale 1. A browser page whose width or height is more than 2 points from the requested
paper is refused rather than treated as a rounding difference.

**Trim, bleed and safe area.** `Print` has `bleed`, `safe` and `marks`. Its
`paper` is the trim, the finished size after cutting. These settings are
document-wide and apply separately to every paper in a printed document.
Identity imposition refuses mixed papers. The page lays out inside the trim. A
page's root background continues through the bleed. A book's
bleed is part of its CSS page box, so an `@page` background paints it and a
root background stops at the trim. In both,
`--segnavia-bleed` and `--segnavia-safe` give author CSS the two distances, so
a picture can run off the edge and text can stay clear of the cut. `marks`
draws crop marks outside the bleed. `markColor` is `'black'` by default or
`'registration'` for a Separation All stroke that prints on every plate, and is
refused unless `marks` is enabled. The PDF page grows by the bleed and the
marks and carries the trim and bleed boxes, so a print shop's software finds
the cut. The two properties are set wherever the page is shown; the bleed is
painted only in a PDF. Viewport units measure the bleed box. With bleed or
marks, every composed paper in a printed document is its own printed piece and
receives the document's press settings. A designed page remains fixed to one
piece, while a flowing section may compose several pieces. Without press
settings, each paper prints at its trim size. A postcard face is one such
piece. `pagesPdf` can join several pieces in one PDF without putting them on the
same paper; putting several pages on one paper belongs to imposition.

Every printable Document carries its press geometry in `print`. Its `bleed`,
`safe`, `marks` and `markColor` fields apply to every printable kind. A page or
printed page takes its trim and optional paper fields from `print`; a book keeps
its trim in `page.paper`, and a section that names a page geometry takes that
geometry's paper as its trim; a deck slide uses its slide size at CSS's 96 px/in;
and a deck notes sheet uses `notesPaper`. Paper, orientation and margin are
therefore refused in a deck or book `print`. Each PDF piece writes trim and
bleed boxes and render-only crop marks. Browser printing keeps trim-size papers
and draws neither bleed nor marks. The `<segnavia-paper>` preview uses the
pieces' shared press for its cells and draws the imposition marks from the same
geometry as the PDF. Their screen color is `var(--segnavia-mark, #000)`.
When at least one mark is omitted, the element dispatches `marksomitted` with
the imposition-wide `{ omittedMarks }` report; it dispatches no event for an
empty report.

**Imposition marks.** `marks` on an `Imposition` defaults off. When enabled,
`impositionMarks` returns crop-mark segments for each physical side and lists
any marks that do not fit. Each cut line has one mark at each outer edge of the
grid; touching cells share their cut line, while a gap gives each of its sides
a separate cut line. A mark begins outside the outermost cell bleed, keeps a
1mm gap, and is at most 5mm long. A narrow margin shortens it to 2mm; a shorter
mark is omitted and reported through the render `marks.report` callback rather
than refusing the render. `cornerMarks` optionally adds marks in usable cell
gaps and is refused unless `marks` is enabled. Back-side geometry follows the
duplex flip exactly, and right-to-left fill order does not change physical cut
positions. On a folded piece, internal column edges get dashed fold marks
instead of crop marks; the outer trim edges still get solid crop marks. The
server PDF compositor draws these marks with the same 0.25-point lines as
single-page crop marks, in black or in registration color when `markColor` is
`'registration'`. `markColor` is refused unless `marks` is enabled. Under a
CMYK press, Separation All is kept; under a greyscale press the marks become
DeviceGray black. Single-page marks are render-only, so imposed marks are also
render-only; browser `printPages` draws neither.

**Imposition.** An `Imposition` places many pages on one paper. It holds a
paper, an orientation, margins, a grid of cells (columns, rows, cell size and
gaps), and how the cells fill: `sequence` puts one
page in each cell in reading order, and `repeat` puts one page in every cell.
An imposed PDF keeps the paper as its media box. A composed sheet declares its
imposed area with trim and bleed boxes. Each box is the union of its grid cells
on that physical side, using the same full grid that the marks frame; the
back-side area follows the duplex flip. A cell's realized bleed is clipped by
its gaps and paper edges, so the bleed box stays within the media box. A
printed page under an identity imposition instead declares its own press boxes;
without bleed, both boxes are the sheet.
A printed `Document` may carry its own `imposition`, so the document states how
its pages go to press. `Document.parse` refuses it at `imposition` when the
document has no `print.paper`, when its pages or sections are on different
paper, when it folds, when `fit` is anything but `contain`, or when its cell is
not the page's paper at 100%. Each refusal names what clears it. Other document
kinds refuse the field. Browser `printPages`, `pagesPdf` and `pagePdf` read the field through
`documentImposition`, so a call that prints such a Document may leave out its own
imposition; giving both is refused, and so are two inputs that declare different
impositions. Pages on one imposition must agree on bleed and safe; a mismatch
refuses, naming the page. The printed-pages viewer presents that imposition as
one slot per printed side at the sheet paper size, ordered front then back, with
one composed-page frame at 100% in each placement and the sheet's paper marks.
When neither is given, a call holding a printed Document prints one page per
sheet of its paper, and a call of plain pages alone refuses until it passes an
imposition.
Its lengths are in one unit named once: millimeters, inches or points (72 to
the inch), so a host writes its stock's numbers as the maker gives them. A
custom paper on `Print` takes the same three units. Placements are always in
millimeters. An imposition has at most ten thousand cells on a paper.
`skip` leaves that many cells empty at the start of the first paper, for
label stock that is partly used.
`impose` is a pure function in `format`. From an imposition and a number of
pages it returns each page's placement: which paper, which side, and where in
millimeters. A grid that does not fit its paper is refused when the
`Imposition` is parsed, naming the overflow in millimeters; `impose` returns
placements only. The cell's bleed and safe area come from the imposition,
because the cell is the finished product. `fitPage` reports the scale, bands
`{ inline, block }` and crop `{ top, right, bottom, left }` in millimeters, and
whether the cell differs from the page's own trim. The page's print setting is
used only for that comparison, not to set the cell's geometry.

When a fixed page and its cell differ in shape, the imposition's `fit`
decides. `contain`, the default, shows the whole page centered and leaves
bands on two sides. `cover` fills the cell and its bleed and may crop any of
the four sides; a side with less bleed has more crop. A page is never
stretched. A full flowing page is laid out at the width of its cell's bleed
box and inset to the trim by the print document. A named flowing page is
capped at its measure and centered in the trim, while a numeric flowing page
keeps its exact layout width and scales to the trim.

A cell's bleed never reaches its neighbor: it stops halfway across the gap,
so cells that touch have no bleed on the edges they share. A placement names
the edges where its bleed was cut short, so a host can warn that a drifting
cut may show the neighbor there. An outer cell's bleed is limited by the
distance from the cell to the paper's edge. A fixed page shown with `contain`
gets no bleed, so a fixed design that must bleed uses `cover`. A page with no
fixed height is clipped at its cell's bleed box if it is taller.

A host shows one paper of an imposition with `<segnavia-paper>`, a headless
element that scales the paper and all of its cells to the box the host gives it.

`<segnavia-document>` takes `pages` and `print` properties, or the same values
through `load(pages, print)`. It shows one scrolling column in source order,
labels each sheet with its one-based page number, follows the host's direction,
and caps every sheet at its paper's natural CSS-pixel size. The sheet edge and
shadow use overridable `--segnavia-sheet-edge` and `--segnavia-paper` values.
Only pages near the viewport receive `<segnavia-page>` children, so a long
document keeps its sandboxed frames bounded. `<segnavia-thumbnail>` accepts a
`page` and `print` instead of a `deck` to draw a document cover at its paper's
aspect ratio with the same lazy thumbnail lifecycle.

Pages may carry an optional `id`. Viewing, printing, and thumbnails do not
require it. `attachDocumentAuthoring(document, { movePage }, options?)` from
`@segnavia/frame/document-authoring` adds a page rail
whose thumbnails use the document paper and the document's `slots`, so they
show the same fill as the pages, tracks the page in view, and scrolls the
selected page into view. A new `slots` value reaches the existing thumbnails
without rebuilding the rail; the same object again changes nothing. Dragging or pressing Alt with an arrow moves a
page optimistically and calls `movePage({ pageId, fromIndex, toIndex })`.
Rejection restores the prior order and emits `authoring-error`; `dirty` and
`dirty-change` cover the pending write. Reordering is disabled, without
removing the thumbnails, unless every page has a unique id. Each rail item
leaves room for page settings but registers none yet. With
`options.itemSettings`, a labeled button at the rail's start dispatches a
bubbling, composed `segnavia-item-settings-open` event from the document with
the current `{ pageId }`; the host opens its own settings element wherever it
placed it. `useDocumentAuthoring` exposes the same attachment and option
through `@segnavia/react`.

`@segnavia/react` exports `Page`, `PrintedPages`, `Book`, `Paper`, and `Document`
wrappers in addition to `Thumbnail`; object values are assigned as element properties rather than
serialized as attributes.

A label template is an imposition: label stock is a grid. The host supplies
the grid of the stock it sells or uses, and the library ships no catalogue of
stock numbers. Filling labels from records is the host's use of bindings,
one page per record.

Pages and decks may declare reusable slots as dotted binding paths with a
label, a `text`, `phone`, `email`, `link` or `image` type, an optional
placeholder and an optional required flag. Their HTML places those values with
the existing bindings under the fixed library prefix, for example
`data-slot-value="person.name"` or `data-slot-src="logo"`. A fill has an id,
an optional label and values keyed by those paths. Image values are data URLs
or `{ asset }` references; a host resolves a reference to a data URL before
the HTML reaches its sandbox. Missing values retain the design's authored
text, while declared placeholders replace it. Reports map every declaration
to `filled`, `placeholder`, `unavailable` or `invalid`; measured fit replaces
`filled` with `fit`, `shrunk` or `overflowed`. A fill is applied by
the page, document, paper, stage, thumbnail, browser print and server render
paths before they construct a frame document, so values never cross the frame
boundary as script or markup.
An item that runs its own scripts cannot receive a fill, because those scripts
could read filled values and resolved assets; set `scripts` to `refuse` or show
the item without a fill.

A motif places reusable HTML and CSS in a page before its slots are prepared.
The library does not scope motif CSS; motif authors choose selectors that fit
the page that places it. A motif's bindings use the fixed `slot` prefix and are
filled per placement from `MotifSource.data`, so the page's own fill does not
reach inside a motif. Motif version choice uses the placement's own
`data-motif-lang`, then the non-empty explicit expansion language, then the
document's non-empty `<html lang>`; an empty or whitespace `data-motif-lang`
counts as absent. Versions rank by language closeness, then by `when`
specificity: an exact language, then the same primary subtag, then a
language-neutral version whose primary subtag is `zxx`. A neutral version also
fits a page with no language, and equally close, equally specific versions
refuse. A neutral version's element keeps the placement's authored `lang` and
`dir`. It takes `lang` only when the placement declares its own language, other
than `zxx`, that differs from the surrounding one, and `dir` from the version,
the authored attribute or that stamped language, in that order. Nested motifs
expand in the reading language, and the data hook's placement record carries it,
or `zxx` when there is none. The
live-data-or-script rule covers the whole page: a page
whose `scripts` is not `refuse` may place only motif versions without live data.
Save-time validation and expansion both refuse a live-data motif on such a page.
The `segnavia:` motif-key prefix is reserved for library furniture. Host motif
placements and `MotifSource` results must use keys outside that prefix.
`data-motif="segnavia:logo"` is the library placement for the merged style
sheet's logo. `data-motif-version` selects one host-named version; the placement
refuses when the logo or version is absent. Expansion keeps the placement's
attributes and replaces its children with one image whose alternative text,
language and direction come from the selected logo value. A version without
alternative text inherits the primary logo's text with its language and
direction. Pages, HTML slides, books and parent-page regions expand it without a
`MotifSource`. An https logo remains an
ordinary image fetch, so server rendering answers it only through `assets` under
an approved `image` origin.

`<segnavia-item-settings>` edits those fills beside the item. The host sets
`declarations`, `fills`, the selected fill id, per-design `overrides`, an optional source fill and the
live `report` from a viewer's `slots.report` callback. Fields lists fills by
label (falling back to id), adds, renames and removes them, and shows one
input per declaration: text, phone (`tel`), email, link and qr (`url`), and
image (a file input that reads a data URL, plus Choose asset when `pickAsset`
is supplied). A value whose `report.origins[key]` is `source` is read-only
with Override; Override stores a hand value, and Use source clears it.
When the host supplies `saveOverrides`, every value also has a This design only
toggle. Turning it on copies the shown value into the design's overrides without
changing the shared fill; edits then save only those overrides. Turning it off
clears the design value so the fill, source or placeholder layer shows again.
Slot values resolve from the first non-empty design override, selected fill,
host source and declaration placeholder, in that order. Reports identify a
winning design override with the `design` origin.
Required slots carry a marker and `aria-required`. Each reported slot shows a
readable state label with `part="state"` and its state in `data-state` for host
styling. Report states and their overflowed or shrunk warnings apply only to
the fill named by the report. Warnings remain separate: missing (required and
not filled), overflowed and shrunk.
The built-in controls expose `fills`, `fill-select`, `fill-label`, `fill-add`,
`fill-remove`, `slot-input`, `asset-file`, `asset-pick`, `slot-action` and
`design-only` parts.
The element resolves direction from `dir` then `lang`; each value input uses
`dir="auto"`. `attachItemSettings` is the write seam, as `movePage` is for
documents. React exports `ItemSettings` and `useItemSettings`.

A `qr` slot accepts the same HTTPS link value as a `link` slot. Its value binding
is replaced by an accessible SVG QR code with error correction level M, a
four-module quiet zone and dark modules colored by the bound element's CSS.

Required declarations must be `filled` before browser printing or server
rendering begins. A refusal lists every required key and its report state;
viewers and thumbnails still show the prepared design for inspection.

An optional slot can put `data-slot-present="key"` on its layout item. The item
is removed unless that slot is `filled`, so its flex or grid gap collapses with
it while authored content without that binding remains available as a preview.

**Sides.** An imposition's `sides` is `one` by default or `two`, and its `flip`
is `long` by default or `short`. With two sides, pages are a front followed by
its back, and an odd last page has a blank back. `impose` mirrors a back across
the named flip: on portrait paper a long flip mirrors x and a short flip y,
while landscape paper swaps those axes. A composed PDF and the browser print
document emit front then back for each physical paper, including a blank back,
so duplex pairing never shifts. `<segnavia-paper>` selects the shown face with
its `side` property and attribute. `limits.sheets` counts those PDF pages, so a
two-sided imposition uses two per physical paper.

**Folds.** A folded piece is an imposition whose cells are panels: one row,
columns that may differ in width, two sides, and a fold between adjacent
columns. `fold` is `half` (2 panels), `letter` (roll/C-fold, 3), `z` (3, equal
panels), `gate` (3), or `custom` (the host's `panels` widths, at least two).
Presets compute panel widths that fill the paper with the horizontal margins;
letter and gate narrow each tuck-in panel by `FOLD_TUCK_IN_MM` (1.5 mm, a round
value in the usual 1/32–1/16 in finishing allowance). A gate fold's flaps are
each a quarter of the usable width minus `FOLD_TUCK_IN_MM`; the center is the
width left after the two flaps (`availableMm − 2×flap`). The host may override
`panels`; a custom fold requires them. A preset given `panels` keeps them only
with exactly as many widths as its columns, refused by name otherwise.
Columns, rows, sides, fill, skip and column gap are derived or must already
match: one row, two sides, sequence, no skip, panels touching. `cell.height`
is required; `cell.width` is unused. Widths plus horizontal margins must equal
the paper width within 0.01 mm; leftover sheet is refused for folds only.
`impose` refuses a page count other than 2 × the panel count, so extra pages
never start another paper.

The author designs each panel as a page. The preset maps those pages onto both
sides. Author pages are 1-based, listed per printed side in logical column
order (column 0 at inline-start). `dir` and `mirrorPlacement` handle RTL and
the long-edge flip; the map is the same for LTR and RTL. Side A is the outside
(the front cover); side B is the inside. Column a0 is backed by b(last).

| Fold | Side A (outside) | Side B (inside) |
| --- | --- | --- |
| half | 4, 1 | 2, 3 |
| letter (roll) | 5, 6, 1 | 2, 3, 4 |
| Z | 5, 6, 1 | 2, 3, 4 |
| gate | 2, 6, 1 | 3, 4, 5 |

Letter's tuck-in is A column 0 / B last (pages 5 and 4). Gate's tuck-ins are
the two outer columns (pages 2/5 and 1/3); page 1 is the cover half that sits
at inline-start when closed. Custom widths use the letter/roll map generalized
to n panels: A `[n+2 … 2n, 1]`, B `[2 … n+1]`.

When `marks` is on, each fold gets short dashed marks in the margin beyond the
bleed at both ends of the fold line (2 mm on, 1 mm off, 0.25 pt), and solid
crop marks stay on the outer trim edges. The same gap, 5 mm max and 2 mm
minimum as crop marks apply; a shorter mark is omitted and reported. Browser
`printPages` draws neither. A stapled booklet, whose pages are reordered
across several papers, is not covered.

`printableDeck` and `printablePages`, in `frame`'s server-safe print entry, are
the frame-based documents a browser shows and prints. Chromium paints no
background inside a sandboxed frame when it prints to PDF, and the sandbox is
never removed, so a browser's own print dialog loses slide and page
backgrounds. The renderer does not print those documents: it renders each
slide or page on its own as a top-level document and places the result using
the same geometry functions as the frame-based layout. Backgrounds and bleed
therefore print, the composed output stays vector, and the two paths cannot
place content differently. A page that runs its own code is waited for exactly
as it is by `pagePdf`, including its `window.pageReady` signal. Without an
imposition, `pagesPdf` joins each page's own PDF, which is how a postcard's
front and back share one file. The host's `limits.sheets` ceiling counts PDF pages,
including both sides of an imposed physical paper.

A slide is a fixed page at the deck's size, so a deck prints through an
imposition too. `printableDeck` builds the frame-based papers for browser
printing, and `deckPdf` renders every slide at top level before composing the
same placements, preserving backgrounds. A grid of two columns and three rows
is a handout of six slides to a paper. On an imposed render, the Document's
`print.marks` and `print.markColor` are not drawn per piece; the paper uses the
imposition's marks. Piece bleed and safe area still come from the Document's
`print`. Every piece on one imposition must have the same `print.bleed` and
`print.safe`, because one physical paper has one cutting plan; composition
refuses the first piece that differs. The notes layout takes paper fields from `notesPaper` and press fields
from the deck's `print`; it and an imposition do not
combine, and `beforeOutput` is not called for an imposed deck because there is
no single frame-based document on which to run it.

Each built HTML slide document freezes its Web Animations, including CSS
animations and transitions, at the slide's nonnegative `printAtMs`, or at 0 ms
when that field is absent. It freezes before and after authored print work so an
animation started by that work cannot keep moving. The bridge dispatches a
`segnavia:print` `CustomEvent` on the slide window with
`detail: { atMs, waitUntil(promise) }`; `waitUntil` lets a canvas, WebGL or other
scripted slide finish drawing that instant before it reports ready:

```js
window.addEventListener('segnavia:print', (event) => {
  event.detail.waitUntil(drawSceneAt(event.detail.atMs))
})
```

Image, font and authored print waits share the existing four-second print
deadline; a wait that never settles cannot hold printing beyond it. A host may
include a bridge in the URL slide it serves, but printing adds no
bridge to a host-served URL slide, so `printAtMs` does not affect it.
The live stage and thumbnails do not pass a print moment and never freeze.

The notes layout belongs to the slide whose number it carries. The sheet sets
the slide number and the notes text in `sans-serif` unless the host names an
app font through `PrintOptions.notesFont`. It uses the
slide's speaker notes when present and falls back to narration text only when
speaker notes are absent. A slide whose notes fall back to narration counts as
having notes. When some slides have notes and others do not, each empty slide
prints the `noSpeakerNotes` label (English default "No speaker notes") in the
notes box, whose `dir="auto"` follows the label; when no slide has notes, the
notes area stays empty. A host overrides the label through `PrintOptions.labels`
or `PlayerLabels`. Its first paper carries the slide thumbnail and the
start of the notes; overflow continues on notes-only papers marked with the
same slide number and “continued”. The browser print document and `deckPdf`
share that pagination and ownership, so a thumbnail is placed only on its
slide's first notes paper and no notes are clipped. The thumbnail is bounded by
both paper axes so even a tall deck leaves a visible notes area. Library-written
numbering and continuation text are isolated, while the notes resolve their own
direction from their content. `printableDeck`, `printDeck` and `printDeckValue` write an escaped
`<title>` from `options.title` or the deck title into the slides, notes and
imposed documents, and omit the tag when that title is empty. Browser hosts bound accepted notes before
printing with `exceedsLimits` and `limits.notesBytes`; the renderer also stops notes
pagination at its `limits.sheets` ceiling.

Every sandboxed slide and page document used for printing receives
`print-color-adjust: exact` and `-webkit-print-color-adjust: exact` itself;
putting those properties only on the containing print document cannot cross a
frame boundary. For documents the library builds, root and propagated body
backgrounds print through a fixed layer behind the content; element background
colors, CSS background images and `<img>` elements print as authored when the
user enables Background graphics. The bridge decodes both CSS and element
images before reporting readiness, and moves a decoded CSS image resource onto
an image layer because Chromium drops it as a sandboxed-frame background. A URL
slide keeps its own print styling and readiness because the library cannot
inject into it. The sandbox remains without same-origin access. Browser
printing waits for slide readiness, images and fonts only until one shared
deadline, then crosses a
two-animation-frame paint barrier before opening the dialog. The off-screen
host stays alive until `afterprint`, with a bounded fallback for engines that
do not dispatch it; a host-provided print hook remains synchronous for
deterministic integration paths. The outer print document contains no inline
script: host-context code paginates notes and places natural images after
readiness, so a strict host content security policy cannot disable either.

The frame bridge sends a relayed key, height, readiness, animation timing,
slot fit, a `segnavia:font-failures` report bounded to 64 entries and 256 characters per field, with weight limited to an integer from 1 to 1000 or a two-integer range within those bounds, and, from a paginated book frame, the reader's bounded place to its host. Every message of a refused-script document carries its document token. A font failure reason is exactly `unsupplied` or `unloaded`; a malformed report is rejected whole. The page and stage send selection requests only to
documents whose author scripts are refused, and check replies against a size bound. A page sends a bounded heading request only to the same refused-script documents; the reply contains its request id and a finite top or null.
On `DOMContentLoaded`, its keep pass gives each element whose computed `--segnavia-keep-with` is `next` or `previous` its inline gap or block break, without adding a message.
From a paginated book frame or a printed-page frame, bounded `segnavia:compose-progress` reports precede the terminal signal, and a bounded `segnavia:compose-failure` report carries the composer's refusal:
text, at most 1024 characters.
On a refused-script page the bridge answers three inbound messages from its parent: a `segnavia:selection-request`, a bounded `segnavia:heading-request`, and, in a paginated book frame, `segnavia:book-layout`. The heading request carries an id of at most 256 characters. The bridge matches it only against heading elements, scrolls its own document as far as possible, and replies with the request id and the remaining finite top, or null when absent. A paginated book frame accepts `segnavia:book-layout` only
from its parent, only when `layout` is exactly `pages` or `flow`, and only when
`place` is absent or a parsed position key of at most 256 characters. It reports
`segnavia:book-place` with the same bounded key. The selection request's `segnavia:selection` reply contains the reader's selection string and the
page's `innerText`. Both strings retain document order without reordering for
direction. A filled
item's author scripts are refused, so only the nonce-authorized bridge can send
its bounded slot-fit record. A non-default text-slot overflow is marked on its bound
element as `data-slot-overflow="<percent-encoded key>:<mode>[:<minimum px>]"`.
After images and fonts settle, the bridge waits while its document has no layout,
then applies truncation or shrinking and measures the element's own inline and
block overflow. It reports one worst state per slot before readiness; a slot
that still has no box after the laid-out retry budget is `unmeasured`, without
overriding a measured state for the same key. A composed document's hidden copy
of its source (`data-segnavia-galley-source`) never gets a box in print, so a
box-less slot there is not waited for. Browser and server printing consume
that same report, and an overflowed or unmeasured `refuse` slot prevents output.

**Type on a path.** An author sets a line on any path with SVG's own
`<text><textPath href="#id">`; the browser shapes and places the letters on
screen and in the PDF. In InDesign's Type on a Path terms:

| InDesign | In the page |
| --- | --- |
| The path | the `<path>` the `textPath` names |
| Align Center | `dominant-baseline="central"`: the path runs through the middle of the letters, which spaces them evenly on curves |
| Align Baseline | `dominant-baseline="alphabetic"` |
| Align Ascender | `dominant-baseline="text-before-edge"` |
| Align Descender | `dominant-baseline="text-after-edge"` |
| Start, center and end brackets | `text-anchor` with `startOffset` |
| Flip | draw the path the other way |
| Spacing | `letter-spacing` |
| Overset | the slot overflow marker |

Chrome ignores `text-top` and `text-bottom` on a `textPath`, and does not
support its `side` attribute. Sharp turns are not tightened automatically;
`letter-spacing` is the manual remedy. Path text without the overflow marker is
plain SVG: letters past the end of the path are hidden and nothing is reported.

A slot that fills a line on a path puts `data-slot-value` on the `textPath`,
not on the `text`: filling an element replaces its children, so filling the
`text` replaces the `textPath` and the line leaves the path.

A slot's overflow marker on path text, on the `text` or its `textPath`, fits the
computed text length to the length of path the anchor and direction leave from
`startOffset`, not to a box; the composed-document fit leaves such a slot to the
bridge for that reason. A line that still overflows, in any mode, is drawn
whole and reported `overflowed`: the bridge gives it its own copy of the path,
continued straight along the end tangents, and leaves the authored path as it
was. An `svg` block
is measured as one box, never by the lines of text inside it. The same measurer
serves the composed book's pagination, its measured line counts and preflight,
and a layout provider's `lineBoxes` on a page or slide. A `truncate` slot gets no ellipsis on a path. A reference to anything but a
`path`, a path with `pathLength` or a path of no length reports `unmeasured`.

**Ink centering.** `central` is the middle of the font's box. Hebrew has no
ascender but lamed, and nekudos hang below the letters, so it sets such a line
low. `data-path-align="ink-center"`, on a `textPath` or on a `text` holding
exactly one, centers the line by what it prints: once fonts are ready, in the
same pass as the slot fit, the bridge measures the line's text (after
`text-transform`) on a canvas in the line's computed font and direction, and
sets `dominant-baseline: alphabetic` with a `baseline-shift` of
-((ascent - descent) / 2) em, which follows a shrinking size. It needs no
overflow marker and leaves spacing and fit alone. A marked element with no
single line, or a failed measurement, keeps its authored alignment; HTML is
untouched. A server render waits for it before output. Measured in Chromium
only: Safari and Firefox are not measured, and may place stacked marks
differently.

**Fitted size.** For each line on a path that a slot's overflow marker fits,
`SlotReport.lines[key]` holds `{ size, length }`: the final computed font size
and the final `getComputedTextLength()`, both in the SVG's user units, one
entry per line in document order, so a host can draw a band to a name's length.
HTML slots and unmeasured lines add nothing, and a composed document counts its
pages, not its source. Measuring a page again replaces its entries. An imposed
browser print that places one page more than once lists it once per placement.

**Sideways overflow.** On screen, content that overflows a page sideways is
clipped at the page edge. Chromium's print path instead shrinks the whole page
to fit it. A render at a fixed size (a page with a fixed width and height and
no print paper, each deck slide, each imposed piece) therefore prints with
paint containment on its root, so the overflow is clipped as on screen and the
page keeps its own scale. A flowing page and a page printed on paper,
including each kept book print, instead measure sideways overflow under print
media after the page is ready and its fonts have loaded. Physical rightward
overflow uses a solved print scale. Chromium lays a print with scale `s` out at
the narrower width `P / s`, then shrinks it by the lesser of the content ratio
and its measured maximum shrink of 1.5. The renderer searches integer layout
widths between `ceil(P / 1.5)` and `P` for the narrowest width whose rightward
content reaches `P`, then uses `P / width`; if content already reaches `P` at
the narrowest layout it uses exactly 1.5. This accounts for page-relative
content whose overflow changes with the layout width. Only content Chromium
would show counts: an element clipped by an ancestor (one whose `overflow-x` is
not `visible`, or with paint containment, a `clip-path` or a legacy `clip`)
counts only up to that ancestor's clip edge, and under `overflow: clip` the edge
extends by `overflow-clip-margin`. So content that runs into a page's own bleed
and is clipped there prints at the screen's size. Physical leftward
overflow is not shrunk and gets no counter-scale. In a right-to-left root,
generated content overflowing rightward is a known limit because neither
scroll extent nor element boxes expose it, so it cannot be detected. The
content keeps its true size, overflow is clipped at the page edge, and fixed
content can still repeat on every paper. The overflow report records the page
width, extent, clipped amount at each edge, scale used and up to twenty
contributing elements for every print retained in the output; it names an
element that runs past the page even when an ancestor clips it. The deck's
printable document does not counter-scale because its contained, fixed slides
are the printed pieces.

**Effects in PDF readers.** Chromium writes CSS shadows and blurs as
luminosity soft masks. Rule 1 rewrites a mask whose transparency group paints
one grayscale image over the default black backdrop: the masked constant-color
rectangle becomes an image whose direct alpha soft mask is that grayscale
image. Rule C handles a nested-mask composite when every varying color and
coverage layer is a shading along one shared affine axis. It samples color and
combined coverage every 0.5 pt along that axis into an interpolated,
one-sample-wide RGB image and DeviceGray image soft mask, then replaces only
the composite's paint. Shading types, functions, coordinates and matrices,
the mask chain and constant opacity must all be established from the PDF;
otherwise the composite stays as Chromium wrote it.

Both rules hold every graphics state a rewrite depends on to one allow-list,
including the states set inside a mask group or a nested form. A `gs` adds
its keys to the state already in effect, so each state is read merged with
the earlier ones under the same `q`. A form must have no `/Matrix` or the
identity. A graphics state may set only `/Type`, `/SMask`, a finite `/ca`,
`/CA` 1 and `/BM /Normal`. Rule C bakes an outer or alpha-mask `/ca` into its
coverage. A `/ca` other than 1 on the image Rule 1 copies, or on a Rule C
color or luminosity layer, keeps the mask as written.

`effects: false` preserves Chromium's masks; an absent `effects` option enables
the rewrite, and `effects.report` receives separate Rule 1 and Rule C counts
and a count of masks kept as written. On every render, the effects rewrite also
declares `/DeviceRGB` on each page or Form transparency group that has no color
space because Chromium painted the group in RGB and an unspecified space can
make PDF readers mute its colors. A group that already declares a color space,
including a DeviceGray luminosity-mask group, keeps it. When a transparency
group paints a captured backdrop-filter JPEG and then a non-Normal blend, the
rewrite hoists only that tagged JPEG paint into the parent immediately
before the group, carrying the clip chain and CTM that applied to the image so
rounded corners stay. A form that merely contains the JPEG keeps its other paints.
The removal is only the clip path, the `cm` operators, and the image `Do`; if that
image's enclosing graphics frame also holds another paint operator, the hoist is
left as written. Color operators that only set fill or stroke color are not paint,
so Chromium's `RG`/`rg` beside the image `Do` still hoists. A clip or `cm` that
applies to the image outside any `q`…`Q` frame also leaves the form as written,
because the frost could not reproduce it. A nested form `/Matrix`
on the path to the image is emitted as `cm` in the frost. Clip and `cm` stay in
source order so a transform that precedes its clip still clips in the transformed
space.
If that form then has no non-Normal blend, the rewrite drops its transparency
Group: isolation there is only an artifact, and a nested isolated group whose
remaining paint is a soft-masked fill composites against white in CoreGraphics
instead of over the hoisted frost. A form that still has a non-Normal blend
keeps its Group, so Screen still blends against the group's fill.
The captured frost then sits beneath the element's group,
matching the screen, which composites backdrop-filter output beneath the
element's isolated group so `mix-blend-mode` Screens only against the group's
own fill, not the frost. The JPEG is only the filtered backdrop; the element's
authored background stays in the group above it. A non-transparent
background-color is promoted to a solid image layer above the JPEG so that fill
paints where CSS paints background-color. The group keeps the isolation Chromium wrote. Under a press destination,
the following press rewrite converts these declarations to the destination space
with the other RGB groups. Before Chromium writes a PDF, the renderer
finds visible elements whose computed `backdrop-filter` is not `none`. It hides
their descendants, border and own background, captures each border box from Chromium at
`effects.raster.dpi` (150 by default) as an sRGB JPEG at
`effects.raster.quality` (85 by default), removes the JPEG's embedded profile,
then restores the border and background and installs that JPEG as the bottom
background-image layer beneath the element's original background layers and any
promoted background-color layer, with
matching size, position, repeat, origin and clip per layer, while disabling its backdrop
filter, and sets `isolation: isolate` so Chromium keeps that element's group
instead of wrapping the page. The JPEG layer uses the border box at true size
without repeating, so Chromium supplies the existing rounded clip, paints the
authored border and background once, keeps descendants and links above it, and leaves text
vector and selectable.
`--segnavia-raster-dpi` on the element overrides the render dpi.

The renderer accepts dpi 72 through 600 and quality 1 through 100. It charges
the planned pixels before capture and the encoded bytes afterward against the
same per-image and per-render ceilings as press images. After printing, it
matches each captured byte sequence and pixel size to an unchanged DCTDecode
image and declares that profile-free image as DeviceRGB; a missing exact match
is refused rather than accepting a Chromium re-encoding. Chromium stores equal
JPEGs once, so one image answers for every region with those pixels. The matched image is
tagged as a generated backdrop raster before pages are joined or imposed.
`effects.report.raster` counts those images. The effects rewrite
runs before the press rewrite, which converts generated Rule 1 images and Rule
C's RGB samples to the destination space without reporting them as authored RGB images.
Generated backdrop JPEGs are decoded by the renderer's browser and converted
through the same press engine, even when authored images are kept.

Rule 2, for vector mask groups, is unbuilt because the corrected reader
measurements do not show a defect that needs it. Rule 3 is left out because
measurements showed that combining nested masks did not fix the reader defect.
Rule 4 is the unbuilt fallback for a nested composite whose layers do not share
one axis. It is distinct from backdrop-filter capture because Chromium does
paint backdrop-filter on screen while omitting it from PDF output.

**Color for a press.** A browser draws in RGB, so a PDF render is RGB unless
the host passes `press.profile`: the ICC profile of the press, as bytes. The
library ships none. `pagePdf`, `pagesPdf` and `deckPdf`, including imposed
forms, rewrite the finished PDF once. Solid fills and strokes, including text and shadow colors and colors
inside Type 3 glyphs, and every axial or radial gradient stop are converted
through the profile. With a CMYK profile, a black or near-neutral gray becomes black ink alone, so text
prints sharp. `press.neutralTolerance` sets the largest channel difference treated
as neutral in 8-bit units from 0 to 255 and defaults to 3; 0 keeps the exact-neutral
rule, and every tolerance also snaps what that rule snaps. It is validated but has no effect with a greyscale profile: every color goes through that profile so its dot gain applies. The CMYK black ink amount is one minus the mean of the RGB channels. Non-mask transparency groups use the destination space. Under a greyscale destination every group is DeviceGray; colors in alpha and luminosity mask sources instead use the PDF luminosity formula, with no profile dot gain, because they represent opacity. Under a CMYK
destination, `press.images` defaults to `keep`, so raster images, including
images drawn by Type 3 glyphs such as color emoji, stay byte-for-byte as the
author supplied them and are the only RGB the result may retain. With
`press.images: 'convert'`, RGB XObject, Type 3 glyph and inline images are
rewritten as DeviceCMYK through the same profile and neutral policy as vector
color. `press.imageEncoding` defaults to `lossless` (Flate with a PNG predictor).
With `imageEncoding: 'jpeg'`, four-channel DeviceCMYK rasters are written as
baseline sequential DCTDecode: 8-bit, no subsampling, the IJG luminance
quantization table scaled by `press.imageQuality` (integer 1 to 100, default 85),
and Annex K Huffman tables. The JPEG carries an APP14 Adobe marker with transform
0 so readers treat four components as CMYK, not YCCK; samples stay PDF DeviceCMYK
(0 = no ink) with no `/Decode` array, which is the polarity Poppler, pdf.js and
Acrobat share. Soft masks stay lossless Flate, and a greyscale destination is
unchanged. A quality given with lossless encoding, a quality outside 1–100, or
`imageEncoding` without `images: 'convert'` is refused by name. On a 192×128
noise-plus-gradient photograph, convert PDFs measured 138 078 bytes lossless,
105 419 at JPEG quality 85 (mean/max CMYK channel error 1.67/21) and 98 526 at
quality 60 (mean/max 3.29/59). Gray and CMYK images and image masks stay as supplied, and a soft mask
remains attached to its converted image. Under a greyscale destination, supported supplied
images are rewritten as DeviceGray through the profile; images inside mask
sources instead use PDF luminosity so opacity does not receive dot gain.
`press.report.destination` says whether the output is `cmyk` or `gray`, and
`press.report.convertedImages` counts supplied raster objects converted to the destination. The report also receives only residual unconverted RGB images' pixel dimensions and color-space kinds, plus
counts of converted fills, strokes, gradient stops, sampled shadings and groups read back from
the finished PDF, and the number of conversions snapped to black by the configured
tolerance beyond the exact-neutral rule.

An image render accepts `proof: { profile }` on `pageImage` and `slideImage`.
After Chromium draws the page or slide exactly as usual, every raster pixel,
including pixels from authored images, is taken from sRGB to CMYK and back
through that output profile. `proofImage(image, { profile, format })` applies
the same proof to a supplied PNG, JPEG or WebP and returns PNG by default. It
uses Chromium's offline image decoder and supports PNG, JPEG and WebP output.
Proof input and output are each capped at `MAX_PROOF_IMAGE_BYTES` (200,000,000
bytes), and decoded work at `MAX_PROOF_IMAGE_PIXELS` (50,000,000 pixels).
The proof is a visual guide for deciding what to print, not a contract proof;
the library reports no gamut measure or per-image warning.

An unfamiliar color operator, function, group or stream
filter is refused by name rather than left in RGB. Function-based shadings are
converted by sampling their calculator program onto a type 0 function in the destination space,
8 bits per sample, capped at `MAX_SHADING_SAMPLES` (1 048 576). Painted bounds are
gathered for the whole document in a pass before any conversion, under its own
`MAX_DOCUMENT_CONTENT_BYTES` budget. That pass replays each page's Contents in
order every time a stream appears, and walks resources reached from content
(forms, Type 3 glyphs, tiling patterns, soft masks) with a fresh tracker. The
tracker unions fill and stroke path boxes after the content CTM (strokes grown by
the current line width, join and miter). For each use of a shading, that
rectangle maps through the inverse of (pattern `/Matrix` times shading
`/Matrix`) and intersects the shading Domain; the union over every use becomes
both the Type 0 function's Domain and the shading's own Domain. The two are kept
equal because a Type 1 shading's Domain must lie within its function's (ISO
32000-1, Table 79); a reader that enforces it, such as Ghostscript, drops a
pattern whose function covers less than its shading. The sample grid
is the largest per-use grid over that Domain, one sample per 0.5 pt through each
use's combined matrix. A use the pass cannot bound samples the full Domain under
that ceiling, so a sampled Domain is never smaller than a painted use needs. Sample counts across one rewrite are capped at
`MAX_DOCUMENT_SHADING_SAMPLES` (4 194 304), the fidelity suite's four Type 1
shadings at the per-shading cap, charged before a shading is evaluated. Calculator
work across one rewrite is capped at `MAX_DOCUMENT_CALCULATOR_OPERATIONS`
(436 207 616), eight max-size Chromium conic programs, charged before evaluation
as samples times the program's operator count. The
interpreter bounds each evaluation at `MAX_CALCULATOR_PROGRAM_BYTES`
(8192), `MAX_CALCULATOR_OPERATORS` (4096) and `MAX_CALCULATOR_STACK` (32). Sampled
data counts against `MAX_DOCUMENT_CONTENT_BYTES` and is charged before evaluation. Axial and radial shadings are
converted by their stops. The catalog's output intent
embeds the same profile with `/GTS_PDFX` and `/N 4` for CMYK or `/N 1` for greyscale, so a press interprets the device numbers
through the profile that made them. When images are converted, the renderer supplies the press library with
a JPEG decoder backed by one offline Chromium tab per render; the browser only
decodes JPEG bytes, while the library owns profile conversion and PDF rewriting.
The input byte ceiling is checked before
the rewrite, and the existing sheet and byte limit enforcement runs afterward,
so limits also measure the bytes and pages actually returned. Profile reads are bounded by
`MAX_PROFILE_BYTES` (32 MiB) and `MAX_PROFILE_TAGS` (256). Every inflated
content stream is bounded by `MAX_CONTENT_BYTES` (32 MiB) before tokenization.
One rewrite or read-back pass is bounded by `MAX_DOCUMENT_CONTENT_BYTES` (128
MiB) across all decoded content streams, and rewritten streams are compressed
again before the PDF is saved. `MAX_OPERANDS` (32) bounds the operands retained
while the tokenizer waits for an operator. Every PDF the renderer loads with
pdf-lib, including each slide or piece it embeds, first passes `loadPdf`, which
inflates each object stream and cross-reference stream with a running limit of
`MAX_PDF_STREAM_BYTES` (16 MiB) and refuses one that would pass it before
pdf-lib parses the file.

Under a greyscale destination a supplied image may be DeviceRGB, DeviceGray,
ICCBased with one or three components, or Indexed over one of those. It may be
uncompressed, FlateDecode with no predictor or a PNG predictor, or DCTDecode,
at 8 bits per component, or 1, 2, 4 or 8 for Indexed, with the default Decode
array. Anything else is refused by name. A Flate image inflates to at most its
exact decoded size. A JPEG that the renderer's browser cannot decode is refused
with the browser's message. `MAX_IMAGE_PIXELS` (50 000 000) bounds one image,
and `MAX_TOTAL_IMAGE_PIXELS` (400 000 000) bounds all images converted in one
render. `MAX_IMAGE_BYTES` (200 000 000) bounds one encoded image and
`MAX_TOTAL_IMAGE_BYTES` (800 000 000) bounds all encoded images decoded in one
render. Converted samples default to lossless Flate compression with a PNG predictor;
`press.imageEncoding: 'jpeg'` stores four-channel CMYK as DCTDecode instead.
An image painted both normally and inside a mask source gets a profile
variant for the page and a luminosity variant for the mask. One used only in
mask sources is replaced by its luminosity variant. No RGB copy is left in the
file either way.

The proof replaces a gamut report: a user judges the proofed page or image.
A host that wants its own converter runs it on the PDF the renderer returns;
the library has no converter hook.

The built rewrite is done when its read-back report finds no RGB outside the
authored images and reports that the page's text, solid fill and gradient were
converted.

The grid fills in the imposition's reading direction: from the top
inline-start corner, so the first cell of a right-to-left imposition is at
the top right. Each page keeps its own direction inside its cell. Marks carry
no text.

## Covers

A designed cover is a page built at thumbnail size. Its sheet follows its print
setting and defaults to `COVER_SHEET`, 160 × 100 mm, when that setting is
absent. Wherever an asset is shown small, one ordered preference list chooses
the host's kept designed-cover picture, then the designed cover drawn live in a
script-refusing frame, then the asset's existing cover or thumbnail unchanged.

`Cover.parse` takes a page Document whose page body contains stored HTML, lowers
it to the page used by cover consumers, fills the default cover sheet when the
Document root has no print setting and accepts the sheet described by an
explicit print setting on that root. A print setting on the page node is not
read. A host with a markdown body passes the Document through
`@segnavia/html`'s `parseDocument` first. The legacy Page input is not accepted.
It refuses bleed, a safe area, marks and page scripts: a
cover is a picture for the screen and is drawn live in a script-refusing frame,
so it must look the same there as in its image. Board cover tiers and standalone
thumbnails contain any cover aspect whole and centered without cropping or
stretching; a live cover is scaled from its own sheet rather than laid out at
the tile size.

A designed cover is honored on a board item and on `<segnavia-thumbnail>`.
The host attaches it through the board's `resolveItem` result or the thumbnail's
`designedCover` property. It is not part of `ResolvedAsset`: a designed cover
returned through the placement seam is ignored. A thumbnail live cover receives
the thumbnail's slot data. A board has no slot-data option, so its live cover is
drawn without slot data; a host whose board cover binds slots keeps and supplies
the cover picture instead.

`coverDigest` and `renderer.coverImage` both accept the same stored `CoverInput`
and parse it at their boundary. `coverDigest` refuses an already parsed `Cover`;
a holder of one passes `coverDigestMaterial(cover, options)` to
`digestCoverMaterial`. The digest gives the cover picture an immutable address.
It hashes the canonical page without identity metadata, the sheet, the cover
drawing version, the host's renderer stamp, sorted host-supplied font file
identifiers and sorted motifs. It does not hash placed media or slot data the
picture draws, so a host whose cover places media or binds slots folds their
revision into the renderer stamp. The host may draw the cover through
`renderer.coverImage(cover, { width, format })`, which draws it offline with no
approved dependencies to WebP (the default) or PNG exactly `width` pixels wide
at the sheet's aspect, keep the picture under that digest and serve it from an
address carrying the digest.
The library stores no cover document, picture or digest cache.

## How a render stays safe

Every render runs in its own context, offline, with requests that leave the
page refused, WebSockets closed and the browser's own sockets sent to a dead
proxy. The route handler serves the tab document once from
`http://segnavia.invalid/`, sandboxed without same-origin so its origin stays
opaque, and refuses every other request to that reserved origin; approved
author assets continue through the host's asset seam. Author
scripts run only when the page or deck allows them. A render
waits for the conjunction of the facts its document requires: a page that runs
code must call `window.pageReady()`, and a document that carries layout
providers must receive the library bridge's signal after the layout runtime's
`galley` and `composed` phases settle. The diagram provider is one such layout
provider. These facts are independent, so an author's early ready call cannot
stand in for unsettled layout and settled layout cannot stand in for the
author's call. Refused-script documents require only the layout fact when their
profile enables it. `waitForPageReady: false` opts out of both waits. Renders
call `beforeOutput` with the live page after that readiness and before output;
the hook runs under the page's deliberate script policy, where `scripts:
'refuse'` permits only nonce-bearing scripts and therefore refuses an inline
script added with `page.addScriptTag({ content })`, `scripts: 'sandboxed'`
allows author inline scripts, `page.evaluate` runs hook code in either mode,
and the nonce is not exposed. Renders
are bounded by `RENDER_BOUND_MS`, queued at
the renderer's `concurrency`, and checked against the host's `limits`.
Chromium never shares a renderer process between browser contexts, so a page
that exhausts memory or hangs takes down only its own render. The renderer
caps that heap at `DEFAULT_JS_HEAP_MB` megabytes (`jsHeapMb` to change it). A crashed page is
refused as `RenderRefusedError`. If the browser process exits, in-flight
renders fail as `RendererUnavailableError` as soon as it exits, without waiting
for the render bound, and the next render relaunches it.
A render after `close()` is refused. Every render entry point refuses an option key it does not define, including a key nested in `protection`, `protection.permissions` or `watermark`, before any browser work; the `RenderRefusedError` names the call and the option path, such as `bookPdf options.protection.extra`. A press-layout page printed onto more than one paper is refused as `RenderOversetError`, carrying its zero-based input `page` and printed `papers`; an unusable press or proof ICC profile is refused as `RenderColorProfileError`, carrying its `profile` use plus the `found` and `supported` facts. Both remain `RenderRefusedError`s so a host can read those facts without parsing their messages.

`RENDER_OPTION_SCHEMAS` exposes strict schemas for the serializable options of all thirteen renderer calls: `bookPdf`, `bookPlan`, `pagePdf`, `pagesPdf`, `pageImage`, `coverImage`, `deckPdf`, `deckVideo`, `slideImage`, `proofImage`, `pdfPageImage`, `stampPdf` and `mergePdfs`. Host-only callbacks, byte-backed values and seams remain on the TypeScript option types and are absent from those schemas. `proofImage` therefore requires its host-only `profile` bytes even though its serializable schema omits them. A JSON host composes the schema or calls `parseRenderCallOptions`, the only render-options parser, when it wants the same `RenderRefusedError` as the renderer. `renderOptionJsonSchemas()` emits the input-side JSON Schemas. The renderer enters through that same parser before it uses host-only options. A schema's parse output, combined with any required host-only fields, is plain data that the schema and the renderer accept again unchanged, and its type is assignable to the call's option type under `exactOptionalPropertyTypes`; internal shapes such as the composed preflight are built after validation. An explicitly undefined optional option or callback is treated as absent.

`pagesPdf` assigns each document its zero-based position in the input array, the same position used by overflow reporting. Parsing, edition and brand resolution, page composition, local resources, that page's slot-fill safety and that page's browser rendering are input-scoped; options, deadlines, an empty collection, collection-wide required, conflicting or unmeasured slot results, compatibility across surviving inputs and joined-output limits are render-scoped. Only a typed refusal or recognized limit error can become an `InputRefusal { index, id?, error }`; timeouts, a fired deadline abort, renderer unavailability and programming errors propagate without being skipped, while their messages still name the input whose work failed. By default `RenderInputsRefusedError` (code `render-inputs`) names every failed input and omits none. Passing `skipRefused: { report }` explicitly drops refused inputs without placeholders, preserves survivor order, and reports the entries once before the promise resolves; `skipRefused: false` is the same as omitting the option, and skipping still refuses when no input survives. An imposed render settles every input's pieces together and, when omission is requested, imposes the survivors again so their placement, geometry, press, marks and physical pages are recomputed. Font declarations resolve once over the surviving inputs, and each page keeps the failures caused by its own references. Joined `sheets` and `bytes` limits apply only after survivor output is assembled, and the method still returns `Uint8Array`.

### Refusals

The coded refusal classes in this table extend `Refusal` from
`@segnavia/format`. Their `code` identifies the refusal kind, their optional
`subject` identifies the value or resource, and their `refusals` array carries
structured causes when one operation collected several refusals. An empty
`refusals` array means the error itself is the one cause.

| Code | Refusal |
|---|---|
| `deck` | Deck establishment; subject is the deck URL when loaded from one |
| `slide` | Slide content establishment; subject is the slide id |
| `slide-frame` | Establishing a slide's canvas, including its document, style sheet, layout scripts, image or bridge readiness; subject is the slide id |
| `as-of` | As-of anchor resolution |
| `font-face` | Font face parsing |
| `placement` | Media placement |
| `sound-print` | Printing placed sounds; subject is the first placement and each placement is a structured cause |
| `duplicate-id`, `unminted-id` | Document identity |
| `motif` | Motif expansion |
| `font-css` | Font CSS generation |
| `required-slots`, `unmeasured-slots`, `slot-fill`, `slot-fills-conflict`, `slot-fills` | Slot filling |
| `pdf-parts` | Collected finished-PDF part failures |
| `render-inputs` | Collected `pagesPdf` input failures, with zero-based entries and 1-based cause subjects |
| `paginated-book` | Paginated book construction |
| `style-sheet` | Style sheet compilation |
| `font` | Font resolution |
| `printed-pages` | Printed-page geometry |
| `web-page` | Building a web page document; subject is the page field or option |
| `lexicon`, `lexicon-collision` | Voice lexicon publication; a collision names each folded form as its subject |
| `render`, `render-limit`, `render-overset`, `render-color-profile` | Rendering |
| `asset` | Collected non-limit asset refusal or unanswered asset request |

Asset causes use the origin-policy reasons `not-absolute`, `unapproved-origin`,
`outside-approved-path`, `unversioned-script`, `scripts-off` and
`unreadable-srcset`, or `unanswered`, `host-rejected`, `late-answer`,
`unsupported-fetch` and `asset-limit`. Each asset cause names in `adviceFor`
who can act on its clearing advice: `host` when the advice is to add an
`origins` approval, answer the request or raise a limit, and `author` when the
document itself must change. `unanswered`, `host-rejected`, `late-answer` and
`asset-limit` are always for the host; `unsupported-fetch` is always for the
author. An asset limit surfaces as
`render-limit` with an `asset-limit` cause. A render or font limit cause uses
`limit`, while the error keeps its complete facts in `exceeded`.

`LimitExceededError` remains a `RangeError` and is identified by its
`exceeded` list. `BoardCommandRefusal` and `DocumentCommandRefusal` remain
outside the base because they carry `clearing`. Block-level id refusals and
other uncoded refusals remain plain `Error` instances.

## Data the host keeps

The library keeps no storage. A host stores decks and pages, its shot library
(versions, permanent addresses, usage via `shotsUsed`), media files with the
`Media` facts it fills for each, designed cover pages and the cover pictures it
keeps under their `coverDigest`, tickets, sharing and tenancy, and serves
`PublishedShot` JSON at each shot's address.

## Target design (not the current design)

> **Target:** Everything in this section describes the intended architecture.
> The sections above describe the architecture that exists today. Until a
> target slice lands, its names, packages, schemas, pipeline stages and seams
> are not available.

The target has one layered `Document` model and one composition pipeline for
deck, page, printed, book and board profiles. Structure, style, content and
data remain independently editable. Measurements, pagination plans and reports
are derived values, never authored state. The same model supports screen and
print, with print developed in depth first.

### Kadesh passages

Paragraph styles and delivery labels are current. Paragraph styles select fonts
and settings by language, isolate other scripts and use declared direction as
described in **Bidirectional text**. Directions and siman openers are current too. The passage roles extend the
running HTML with attributes backed by Document declarations. Removing the
attributes leaves ordinary HTML. The render derives its markup each time.

1. **Marked passages.** An edition's `marked` conditions keep the passage and
   stamp `data-segnavia-marked` with the condition name. A style can shade it
   and show the optional condition `label`. Nested conditions combine with
   AND. A condition turned on through `conditions` alone removes a passage
   that names it in `data-segnavia-condition-except`. If the edition marks
   that condition, the exception keeps the passage when its inclusions match
   and no other exception removes it. The resolver writes the name to
   `data-segnavia-marked-except` and the optional `exceptLabel` to
   `data-segnavia-label-except`.
2. **Directions.** A block or inline span carries `data-segnavia-role="direction"`
   and `data-segnavia-type`. The Document declares `directionTypes` in reading
   order. Each has a name and optional editor label, marker and text style.
   The marker is an isolated first child with `data-segnavia-direction-marker`.
   A marker can be text or a picture with `src`, a non-empty `alt` description
   and optional `height`, which must be above zero. The image follows the document's image policy and
   keeps its orientation, colors and aspect ratio. Its default height is one
   line of the direction, and a shorter picture is centered on that line. An
   optional `baselineShift` moves the picture up, or down when negative,
   without moving text or changing the line height: only the paint moves, so
   line and page measurement are unaffected. The line meant here is the
   direction's own line height; on a line that other content makes taller, the
   picture stays near the top.
   Blocks take their direction from their own direction, language or the Document.

   `directionLayout.arrangement` says whether the library arranges marked
   blocks. Under `flow` each stays where it is in the text, with no set, columns,
   table or centering; its role, type, text style, marker and preflight are
   unchanged. Under `columns`, the default, adjacent sibling blocks form a set
   after edition resolution, across whitespace and comments. Inline spans stay in
   the line. `directionLayout` also defaults to three columns (range 2 to 6) and
   `centerWhenSingle: true`. A single takes full width. Multiple types that fit use a one-row presentation table with
   one top-aligned cell per type. The table follows the reading direction and
   keeps authored order within each type. One type or more types than columns
   use balanced columns, capped at the item count, with whole items in type order.
   In composed books and printed pages, an optional `unevenLimit` above one
   switches to balanced columns when the tallest stack exceeds that multiple
   of the shortest. A wrapping `data-columns` overrides the set, with 1 stacking.

   The document's `directionLayout.ruleAbove` and `ruleBelow` each take a
   `color` (hex or color token), a dimension for `width` and an optional
   dimension for the gap from the text (`offset`); neither may be negative.
   Each rule spans the full
   table or balanced set. Singles and authored column groups omit the rules.
   The table applies its rules after the inline reset. Its single row must
   fit on one page or pagination refuses it. Balanced sets can span pages.
   The composer paints the opening rule across the first row of clipped
   column windows and the closing rule below the tallest column on the last
   page. Document lowering checks rule color tokens against the merged brand
   and document sheets.

   Parsing refuses unknown roles and undeclared direction types. The
   `empty-direction` preflight check defaults to error for a surviving direction
   without text or an image. A marker alone leaves the direction empty. The
   document stays saveable and the error blocks print for the affected edition.

### Target domain model

```mermaid
flowchart LR
  subgraph Authored[Authored Document]
    DOC[Document<br/>profile, metadata, settings]
    STRUCT[Structure<br/>typed node tree<br/>minted node ids]
    STYLE[Style<br/>Brand + StyleSheet]
    CONTENT[Content<br/>stored HTML fragments<br/>minted block ids]
    DATA[Data<br/>slots, records, fills]
    DOC --> STRUCT
    DOC --> STYLE
    DOC --> CONTENT
    DOC --> DATA
  end

  subgraph Derived[Derived values]
    MEASURE[Measurements<br/>block and line boxes<br/>fit results]
    PLAN[Plan<br/>pages, breaks, folios<br/>variables, parent pages]
    REPORT[Report<br/>overflow, fit, fonts<br/>counts and progress]
    MEASURE --> PLAN --> REPORT
  end

  STRUCT --> MEASURE
  STYLE --> MEASURE
  CONTENT --> MEASURE
  DATA --> MEASURE
  STRUCT --> PLAN

  OPS[DocumentOp batch<br/>atomic and invertible] --> DOC
  EDIT[editDocument] --> OPS
  DOC --> DESCRIBE[describeDocument]
  DOC --> DIFF[diffDocuments]
  DIFF --> OPS
```

`Document.kind` is a profile: `deck`, `page`, `printed`, `book` or `board`.
It constrains the node types and outputs that apply, but does not select a
different root model. The structure tree includes divisions, parts, sections,
records, pages, flows, slides, placements, generated contents, parent pages,
templates, note series, variables, conditions and the board item, label and
section nodes. Every node has a stable id minted through the `newId` seam.
Names remain the human address for deliberately named concepts such as styles,
variables, templates and parent pages.

Shared concepts have one value type each: paper and orientation, logical
margins, size, direction, numbering, metadata and limits. Logical margins have
one physical mapping for imposition. Direction uses the shared `Direction` and
`TextDirection` values rather than inline enums.

The target style layer combines a host-resolved `Brand` with the document's
partial `StyleSheet`. A style sheet contains an optional brand logo, typed tokens, a font-face manifest
with first-class Hebrew faces, named paragraph and character styles with
`basedOn`, named page geometries, furniture motifs and free CSS. Its token
schema is compatible with a W3C design-tokens subset.
`exportDesignTokens` writes the `color`, `dimension` and `fontFamily` groups,
each with its `$type`. Colors are sRGB components with a six-digit `hex`
fallback. Dimensions in px and rem stay as they are; mm, pt, cm and in export
as px at 96 px per inch, with the authored value and unit under
`$extensions["org.segnavia"]`, which import prefers. An em token is refused,
naming the token. `importDesignTokens` flattens group paths with `-`, resolves
`{group.token}` aliases, and refuses a cycle, an unresolved alias, `$ref`, an
unknown `$type` or a non-sRGB color space, naming the token path. Other
`$extensions` are not kept on token import. `exportDesignTokens(tokens, { logo })`
writes the logo under the root `$extensions["org.segnavia"].logo`, and
`importBrandLogo` reads and revalidates it independently. Color pairs travel
beside it as `colorPairs`, which `importDesignTokens` reads and validates.
Text styles, page geometries, motifs, fonts and free CSS are
not exchanged. `brandSpecimen(brand, { lang })` returns a continuous book that
shows a brand's logo and named versions, colors, color pairs, font families and
text styles in Latin and Hebrew samples.

`tokens.colorPairs` lists which text color is read on which background, each a
`{ text, background }` of color token names. The host chooses the pairs; none is
inferred from a name. `mergeStyleSheets` keeps the brand's pairs and then the
document's, with an exact repeat once, and refuses a pair naming a color absent
from the merged colors. A sheet parsed alone may name an unknown color, because
a document may name a brand's. Pairs write no CSS. `colorPairContrast(tokens)`
returns each pair's WCAG 2.2 SC 1.4.3 `ratio`, unrounded, with `body` true from
4.5 and `large` true from 3. Translucent text is composited on its background in
sRGB first. A translucent background leaves all three null, since the color
behind it is unknown. A low ratio is reported and never refuses a brand. The
specimen draws each pair as text on its background and shows the ratio rounded
down, so a failing ratio never reads as the threshold.

The compiler produces one sheet in cascade-layer order:
`segnavia.base`, `segnavia.brand`, `segnavia.document`, then
`segnavia.author`. Tokens become `--segnavia-*` custom properties and named
styles become classes.

Paragraph and character styles inherit `shading`, `border` and `padding`
through `basedOn`. Shading and border color take any text color. Border
width, optional corner radius and padding take dimensions of zero or more.
`padding` is one size for all four sides, or `blockStart`, `blockEnd`,
`inlineStart` and `inlineEnd`, where a side left out has none. A style's
padding replaces its base's whole. Both colors and dimensions accept tokens. A paragraph's `boxWidth` defaults to
`column`. With `text` the block fits its content up to the column width.
Logical margins place it according to its alignment and direction. Inline
passages keep their inline layout.

Paragraph styles accept `ruleAbove` and `ruleBelow` with the same color, width and
optional offset as direction rules. The block's `::before` and `::after` draw
the rules inside its shading and borders, with the offset between each rule
and the text. The composer counts the rules in the first and last line extents.
Joined boxes carry their shading and side borders across the gap between blocks. A `marker` uses the same string or picture
as a direction marker. It appears once before the first line, after any direction
marker, in its own direction. These settings inherit through `basedOn` and apply
once per styled text block without block descendants. List and table containers
are excluded. HTML preparation marks the block with `data-segnavia-paragraph-rules`
for display and print. The marker is excluded from text selection. On a split paragraph,
the opening rule and marker appear on the first part and the closing rule on
the last.

Adjacent sibling blocks with matching resolved column boxes share their
outline. HTML preparation marks the adjoining edges before the composer
copies the blocks. CSS removes those edges, their corner radii and their
padding, so a box's inner space lies at its outer edges only. The
browser lays out the original margins, including author CSS. The frame
measures and paints the gap between blocks. Script-free slide thumbnails
preserve the spacing and leave the gap unpainted. The page and column windows
clip the galley at a break, leaving the outline open on both sides.
Author CSS can target the same style classes in the author layer.

A flow block marked `data-align` aligns its `data-line` rows. Each row's
`data-piece` children take paragraph styles and occupy columns in the row's
reading direction, resolved from its direction, language or first strong letter
in that order. The nearest aligning block owns the row, even when other
blocks intervene. Its paragraph style sets `pieceGap` to a nonnegative dimension
or dimension token. The default is 1em in the aligning block's type size.

The browser measures the widest piece in each column across rows with layout
boxes. The paragraph composer leaves rows and paragraphs containing them intact.
Composition refuses a gap that leaves no room for the columns. After
subtracting the gaps, each column keeps its natural width up to an equal share
of the available measure. Narrow columns release their unused share to the
remaining columns. Wide pieces wrap inside their columns. Spare space stays at
the end. Short rows use the first columns, and a single piece spans the row
without contributing to column widths. The composer measures each row as one
line and copies the resolved tracks into page windows, so a page break between
rows preserves alignment. The continuous book view recalculates the tracks
when fonts load or the view resizes.

Paragraph text styles may set `composer` (`paragraph` by default or
`single-line`), `wordSpacing` (minimum, desired and maximum percentages,
defaulting to 80/100/133; each value is from 0 to 1000 percent with at most two
decimal places, and minimum is less than or equal to desired, which is less
than or equal to maximum) and `hyphenate` (true by default). They compile to
`--segnavia-composer`, `--segnavia-word-spacing` and
`--segnavia-hyphenate`. Pages and slides carry these values in their compiled
styles but do not apply them; paginated book and printed-page composition owns
their layout behavior.

Content has one stored form: HTML. Every block that lacks a
`data-segnavia-id` receives a minted id at the parse edge, and an existing id
survives the round trip. Callers can replace a whole HTML fragment or use a
JSON block view of id, element-name kind, text, style class, attributes,
content address and nearest enclosing block. A content address names a node,
one of its content fields and, for a record-valued field such as `regions`, a
key. Block-view `text` is the element's DOM text content: nested block text is
included and block boundaries add no spaces. This deliberately differs from
the visible-text rule for headings, contents and head-template values. The fragment
accessor models HTML strings, page bodies, HTML slide content and records of
strings in one table. Speaker notes are plain text and hold no blocks.
Heading author attributes are parsed at the same edge. `data-segnavia-listed`
accepts `none`, `outline` or `contents`; omission lists the heading in both the
printed contents and PDF outline.

`insertBlock`, `setBlock`, `moveBlock` and `removeBlock` parse and serialize
the affected fragment and compile the result to prior-valued `setContent`
`DocumentOp`s. Changed fragments are grouped by node and field, so moving
between two keys of one record field produces one field-level op; a move across
fields or nodes produces one removal op and one insertion op. The caller
batches and applies those ops, so staleness, atomicity and undo stay properties
of `applyOps`. The two-sided block context table records both where each block
kind may stand and which block children a block kind accepts. It permits list
items directly in lists, table rows directly in table containers, and other
block kinds outside those special containers while keeping block children out
of phrasing-only parents. Every fragment a block op writes must serialize
unchanged after parsing again; the parser's content model is the backstop for
contexts the block table does not describe.
Block ops do not sanitize: active-content policy remains at realize, where the
sandbox policy sanitizes or refuses it. Styles are referenced by class and
variables by declared name.

A variable is declared by name in `Document.variables` and typed by its
`kind`. A `text` variable takes its value `from` the content, from section
titles or from the title of a named enclosing part, and its `pick` chooses, per page, the value in force at the page's
first line (`start`), the first value set on the page (`first`, the default)
or the last (`last`); a page that sets none takes the value carried from
earlier pages. Section-title and part-title values are carried only within their flow. A
`folio` or `pages` variable is the page's folio or the page total, counted
`of` the division numbering, the whole document or the page's record. `meta`
variables read `title`, `subject`, a locale-joined
`authors` list or a key declared in `metadata.extra`; document parsing refuses
an undeclared metadata key, a `meta` variable in a document kind that carries
no metadata (a printed document), and a document `lang` that `Intl` rejects
while a `meta` variable needs it. These document values are identical on every page.
Content refers to a variable with `data-variable`; `Document.parse` refuses an
undeclared reference, a repeated name and a name under the reserved
`segnavia:` prefix, naming the node or template whose HTML holds the reference.
It also refuses a `data-motif-*` field on an element without `data-motif`;
checking a field against the motif's declared fields stays with motif expansion.
The plan resolves every declared variable for each page
into `PlanPage.variables`, and a blank page carries none and leaves the
carried values unchanged.

`Measurements` records block and line boxes plus fit results. `Plan` records
pages, first and last block ids, breaks, folios, resolved variables, parent-page
choices and fingerprints. It unifies saved pagination and forced break plans;
a stale plan refuses and names the first page that no longer matches. Saved plan
version 3 introduced record-scoped and whole-document numbering and each page's
resolved variables in its page fingerprint. Version 4 adds the selected parent
name to that fingerprint; a plan below version 4 must be recomputed. `Report`
records bounded overflow, fit, font, count and progress facts. Strict mode
turns report entries into refusals.

`DocumentOp` generalizes the board operation model. Nodes are addressed by id;
definition nodes use a discriminated collection location rather than special
cases for parent pages, templates, note series, variables, or conditions.
Set operations carry their prior values and explicit lists for absent keys, so
every operation survives a JSON round trip. A `DocumentBatch` holds the
operations and a base from `fingerprintDocument`, an `fnv1a64:` fingerprint of
the parsed document's canonical, key-sorted JSON. The hash detects staleness;
it is not a security control.

`applyOps` applies a batch to a copy, validates the final value through
`Document.parse`, and returns it only when parsing neither mints an id nor
changes a field. Every refusal leaves the input untouched. A refusal that one
operation causes names that operation's index. A final value that fails
validation is refused as the batch's result. `fingerprintDocument`, `applyOps`
and `diffDocuments` take only a parsed Document and refuse anything else with
"parse it first". A document's id and kind are its identity. No operation sets
them, and `diffDocuments` refuses two documents whose root ids or kinds differ.
A stale base lists prior-value mismatches by node and field; when all
priors still match, it reports that the document changed outside the batch's
targets and gives both fingerprints. In either case the caller clears the
refusal by rebuilding the batch against the current document. Operations
insert, remove and move nodes, set structural fields, replace a schema-native
content field as an opaque value, set style keys, set anchored board membership
with `setMember`, and replace board grid cells with `setCells`. `rebaseOps`
applies operations against their priors without a fingerprint gate and reports
conflicts, while `invertOps` supplies undo,
`inverseBatch` binds that inverse to the after-document fingerprint, and
`diffDocuments` produces operations between two parsed documents. It emits
a move only for a node whose parent or rank among its surviving siblings
changes, so removing a node emits no moves for siblings that keep their order.
`jsonSchemas()` publishes `documentOp` and `documentBatch`, so a host that does
not run TypeScript can validate the batches it exchanges.
`editDocument` in universal `html` compiles agent-facing commands addressed by
id or name into one atomic `DocumentBatch`, using the same HTML parse edge for
new content and block ids. `describeDocument`, also in `html`, exposes the node
tree, definitions, block view and current document style keys as plain values
without requiring a browser. The current model has no per-node styles or style
inheritance; those arrive with the StyleSheet, so the description does not
invent a cascade. Concise detail bounds each block's text to the resolved
`descriptionTextChars` code points without splitting a grapheme and replaces an
elided tail with an ellipsis; full detail returns the text intact. Plan and
report sections arrive with the saved `Plan` and the
layout `Report`, and there are no placeholder fields before those values exist.
`documentCommandJsonSchema()` publishes the command input schema from `html`.
Boards use the same operations, including section and label edits
and rebasing local history over host operations.

### Target composition pipeline

```mermaid
flowchart TD
  INPUT[(Stored Document)] --> PARSE[1. Parse<br/>format · universal<br/>validate, mint ids]
  PARSE --> RESOLVE[2. Resolve<br/>host seams<br/>brand, fonts, assets, data, providers]
  RESOLVE --> REALIZE[3. Realize<br/>html · universal<br/>frame documents, CSS, galley, config]
  REALIZE --> MEASURE[4. Measure<br/>frame · browser<br/>fonts, fit, block and line boxes]
  MEASURE --> PLAN[5. Plan<br/>layout · universal<br/>pages, breaks, folios, variables]
  PLAN --> DRESS[6. Dress<br/>frame · browser<br/>slices, furniture, margins, line numbers]
  DRESS --> REPORT[7. Report<br/>frame + render<br/>bounded reports; strict refusal]
  REPORT --> SCREEN[Screen view<br/>frame viewers]
  REPORT --> PRINT[8. Print<br/>render · server + Chromium<br/>paperViewport]
  PRINT --> FINISH[9. Finish<br/>render · server<br/>join, impose, metadata, tags, press]
  FINISH --> PDF[(PDF)]
```

| Stage | Input | Output | Owner and runtime |
|---|---|---|---|
| Parse | Stored input | Validated `Document` with ids | `format`, universal |
| Resolve | Parsed document and host addresses | Resolved brand, fonts, assets, motifs, placements, data and providers | Host seams at the library edge |
| Realize | Document plus resolved values | Frame documents, layered CSS, galley and composition configuration | `html`, universal |
| Measure | Realized documents and loaded fonts | `Measurements` | `frame`, browser |
| Plan | Structure, settings and measurements, or a saved plan | Fingerprinted `Plan` | `layout`, universal and pure |
| Dress | Realized content and plan | Page slices with furniture, margins and line numbers | `frame`, browser |
| Report | Dressed pages and measured outcomes | Bounded `Report`, or a strict-mode refusal | `frame` and `render` |
| Print | Reported pages and paper settings | Browser-produced PDF pages | `render`, server with Chromium |
| Finish | Printed pages and document settings | Joined, imposed and structured PDF | `render`, server |

Measure, plan and dress form one composer for every document profile. Planning
is pure and runs in process, with a capped fixed-point loop for page references
and head-template variables. It may replay a saved `Plan` after checking its
fingerprints. Dressing is separate from page breaking: it slices the planned
content, selects parent-page regions and adds furniture and marginal material.
Measurement groups overlapping inline boxes into one visual line without letting a tall box join adjacent lines, and records the computed orphan and widow constraints of nested block containers. Planning applies those constraints at every wrapper depth and carries every fitting chain of overlapping keeps across a page boundary.
Layout providers run in priority order at two phases: `galley`, before the
first pagination measurement, and `composed`, after note settlement.

Copyfit runs once after fonts and images are ready. Layout providers, including
the `diagram` provider, then run their `galley` phase before the first pagination
measurement. Authors mark source content with `data-fit`, an
ordered list of `size`, `leading` and `tracking`; `data-fit-min`,
`data-fit-max` and `data-fit-step` carry one bound per strategy. The optional
strategy list defaults to `size`. The optional
`data-fit-axis` chooses `block`, `inline` or `both`, `data-fit-box` chooses the
element or its parent, and `data-fit-group` shares the smallest fitted values
across every named member. The fitted inline styles remain on the galley source,
so every dressed page and printed copy inherits the same values. A page copy
whose box is narrower than its galley source keeps those values and reports
its overflow; it never shrinks alone. A search that exhausts its bounds
contributes `fit-limit` to preflight instead of clipping.

Bounds are absolute CSS lengths, except that leading may be a unitless ratio
of at least 1.0; unitless tracking is refused at the edge. Applied leading
never falls below the fitted size. A slot whose overflow is `shrink` is
lowered to this stage with its `minSize` as the size bound, so a shrunk slot
has one size on every page copy; author fit attributes on a shrink slot's own
element are refused, since the slot already declares its fit.

Measured properties run once after source-shaping stages and before the first
pagination measurement. `data-measure` selects
`max-content-inline:children`, `block` or `line-count`, and
`data-measure-as` names the CSS custom property written on that source element.
The measurement fact carries its kind, numeric value and unit. Geometric
values are pixel lengths and line counts are unitless. Inline
max-content is read from range boxes over whole grapheme clusters, so marks
remain part of their base letter. Those boxes, and the composer's paragraph
widths, are read with line breaking and justification off on the element and its
descendants, since either one distorts a grapheme's box. A direct child without
text contributes its own logical inline box. The inline style is inherited by every page
copy, and the same `{ id, name, kind, value, unit }` facts appear in
`Measurements.properties`. `describeDocument` includes supplied fit and
property facts in its `measured` section. A line count is read from the same
line model the paginator measures, so it agrees with the planned block.

A measured element needs a block subject, as a fitted one does: it is a block
element or sits inside one. Book template and designed-page region HTML gets
no minted block id, so a measure there needs an authored `data-segnavia-id` on
the element or a block ancestor. A parent-page region is rebuilt on every page
from its source, so a measure there could not take effect and is refused at
the edge. A measured element inside a `data-fill="repeat"` child is also
refused at the edge: fill-index styling can make the copies differ, while
measurement facts have one key per block. An element with no layout boxes when
the stage runs, such as one under `display: none`, refuses the composition by
its block id rather than leaving the property unset.

An author derives a column count without another attribute by using the
measured width in CSS, for example
`column-count: clamp(1, round(down, calc(var(--widest) / 12rem), 1), 4)`.

Template fill runs once after copyfit and before measured properties and the
first pagination measurement. `data-fill="repeat"` is accepted only on a direct
child of a template or parent-page region, and `data-overflow` only on the
region element itself. Both are refused at the parse edge elsewhere, including
designed and authored pages; `data-measure` inside the repeated child is also
refused there. The repeated child is copied until the region's definite block
space is used, within positive integer `data-fill-min` and `data-fill-max`
bounds capped at 10,000; copies carry a zero-based `data-fill-index`.
Parent-page regions are absolutely positioned furniture and never affect flow,
so their repeat runs while each attached page copy is dressed and before its
overflow is handled. An indefinite runtime block size, a copy that adds no
block extent, a maximum above the bound, or a minimum that cannot fit refuses
composition by region.

Regions choose `data-overflow="grow|truncate|refuse"`. Grow preserves the
existing overset behavior. Truncate removes trailing whole blocks or whole
lines and reports `region-truncated`; cuts therefore never separate a Hebrew
mark from its base letter. Refuse names the region, folio and excess under the
default profile, including printed pages, and only explicit
`region-overset: off` suppresses it. Preflight `facts.regions` has one record per
region subject, keeps the smallest fill count across its page copies, and
records truncation counts, up to 256 regions; each truncation carries at most 50
dropped ids while retaining the full total.

The environment is always an input. `paperViewport` supplies the print
viewport, timing bounds are options and loaded fonts are measured facts.
Prepared slot state is explicit rather than hidden. The bridge carries bounded
`segnavia:compose-progress` messages, and the receiving edge checks their bounds
again. Rendering exposes them only through an explicitly supplied
`progress.report` binding and stays offline.

### Target packages and seams

```mermaid
flowchart LR
  HOST[Host]

  subgraph Universal[Universal packages]
    FORMAT[format<br/>Document, values, ops<br/>Measurements, Plan, Report]
    LAYOUT[layout<br/>pure planning, slicing<br/>variables, parents, folios]
    HTML[html<br/>edit and describe<br/>sanitize, ids, realize]
    IDML[idml<br/>map imported structures<br/>onto Document]
  end

  subgraph Browser[Browser runtime]
    FRAME[frame<br/>measure, dress, bridge<br/>elements and viewers]
  end

  subgraph Server[Server runtime]
    RENDER[render<br/>print and finish]
  end

  LAYOUT -->|imports| FORMAT
  HTML -->|imports| FORMAT
  IDML -->|imports| FORMAT
  FRAME -->|imports| FORMAT
  FRAME -->|imports| HTML
  FRAME -->|embeds planner| LAYOUT
  RENDER -->|imports server-safe entries| FRAME
  RENDER -->|imports| FORMAT

  HOST -. brand .-> FORMAT
  HOST -. newId .-> FORMAT
  HOST -. assets .-> HTML
  HOST -. layoutProvider .-> FRAME
  HOST -. fonts, motifs, placements, data .-> FRAME
  HOST -. print options .-> RENDER
```

`format` owns the document schemas, shared value types, style schema,
operations and all derived-value schemas. The board becomes a document profile.
The new universal
`@segnavia/layout` package owns pure planning, slicing, variable resolution,
parent-page selection and folio computation; the planner can also be embedded
as script text in a frame. `html` owns the agent-facing edit and description
functions because they combine the format model with HTML block parsing and
ops; it also owns sanitizing, block-id minting, realization and CSS compilation.
`frame` owns measurement, dressing, the bridge, viewers
and screen elements. `render` owns printing and finishing, including one
metadata writer and one outline writer. `idml` maps named styles, regions,
sections and conditions onto `Document`.

Page scripts are assembled at run time from `fn.name` and `fn.toString()`, and
the embedded functions call one another by those names. A host's bundler rewrites
both, so `scripts/build.ts` records in each built module the name and source of
every function a page script reads (`scripts/page-functions/record.mjs`), and
`fn.name` and `fn.toString()` answer with them in any host build. The record step
learns the functions by running the generators listed in
`scripts/page-functions/generators.mjs`, and records by name the few listed there
that no generator can reach. Its guard fails the build when generating a script
reads an unrecorded function, or a generator exported under the usual names is not
listed. An embedded
function is therefore declared at its module's top level (a declaration, a
constant, or a member of a constant object or array), and a constant it reads is
declared in the script under a literal name. The self-contained browser bundles are
built before the record step and carry no recorded sources. `scripts/verify/bundled-host.ts` checks a minified, split
host build with and without `keepNames`.

`<segnavia-printed-pages>` is the headless screen viewer for a printed
document. It measures the document once, gives every paper its full
`paperViewport` box immediately, and composes only papers near the part of
it that is visible. The viewer uses its own box when it scrolls or when its
block size does not grow with its content. Otherwise it uses the visible box
of its nearest scrolling ancestor across shadow roots, or the window, for
windowing, navigation and page fitting alike. Visible papers
compose first, one per task, so the page stays responsive while the rest
fill in. Composed papers remain mounted through a larger keep window. The
viewer owns paper and spread navigation, while `recordFor(page)` is the host's
explicit mapping from papers to records. Single and facing layouts preserve
the document direction; fitting and zooming transform the paper geometry
without changing the composed document.

When the Document carries an imposition, each viewer slot is one printed side
at the sheet paper size, ordered front then back per physical sheet. A slot
holds one composed-page frame per placement and draws the sheet's paper marks;
windowing composes the cells of nearby slots. `pageCount` remains the number of
composed pages, the read-only `sheetCount` reports physical sheets, and the
`page` event detail is `{ page, pageCount, sheet, sheetCount }`. Hosts may style
the unstyled `sheet` and `cell` parts.

The document model adds `BrandSource.brand` to resolve a brand by name;
`layoutProvider` registers named work by phase and priority; `newId` mints node
and block ids; and `assets` resolves an address to bytes within a budget.
Existing seams remain. A host continues to own storage, its agent, sharing,
tenancy and UI.

### Target delivery roadmap

This roadmap associates every slice with its child task and every existing
roadmap task that the slice absorbs. A dash means that the slice introduces no
absorbed roadmap task.

| Phase | Slice task and title | Absorbed roadmap tasks |
|---|---|---|
| 0 | SEGNA-383 — S0.1 Golden structural PDFs (absorbs 353) | SEGNA-353 |
| 0 | SEGNA-384 — S0.2 The design in the repo docs | — |
| 1 | SEGNA-385 — S1.1 Shared paper, margin, size and direction values (absorbs 355's types and the 250 folio table) | SEGNA-355 types; SEGNA-250 folio table |
| 1 | SEGNA-386 — S1.2 One numbering model and one folio function | — |
| 1 | SEGNA-407 — S1.3 One limits value (rest of 355) | remainder of SEGNA-355 |
| 2 | SEGNA-408 — S2.1 The `Document` structure schema | — |
| 2 | SEGNA-387 — S2.2 Minted node and block ids | — |
| 2 | SEGNA-388 — S2.3 `DocumentOp`, `applyOps`, `invertOps` and `diffDocuments` | — |
| 2 | SEGNA-409 — S2.4 Block view and block ops | — |
| 2 | SEGNA-389 — S2.5 `editDocument` and `describeDocument` | — |
| 2 | SEGNA-390 — S2.6 Boards on `DocumentOp` (absorbs the board-section and label edit request) | Board section and label edit request |
| 3 | SEGNA-391 — S3.1 `StyleSheet` schema and CSS layer compiler (absorbs 357) | SEGNA-357 |
| 3 | SEGNA-392 — S3.2 Brand seam and W3C token import and export (absorbs 380) | SEGNA-380 |
| 3 | SEGNA-393 — S3.3 Font manifest with Hebrew faces (absorbs 356 and the font-load part of 361) | SEGNA-356; font-load part of SEGNA-361 |
| 3 | SEGNA-410 — S3.4 Asset and font origins (absorbs 354) | SEGNA-354 |
| 4 | SEGNA-394 — S4.1 `@segnavia/layout` package and the pure plan stage | — |
| 4 | SEGNA-395 — S4.2 Measure and dress runtime, with one composer | — |
| 4 | SEGNA-396 — S4.3 Sections, records and openers (absorbs 342, 346, 348 and 350) | SEGNA-342; SEGNA-346; SEGNA-348; SEGNA-350 |
| 4 | SEGNA-397 — S4.4 Variables and head templates (absorbs 347, 349, 351 and the re-scoped 343) | SEGNA-347; SEGNA-349; SEGNA-351; re-scoped SEGNA-343 |
| 4 | SEGNA-411 — S4.5 Parent-page regions and selection (absorbs 339) | SEGNA-339 |
| 4 | SEGNA-398 — S4.6 One saved `Plan` (absorbs 205, 252, 365 and 251) | SEGNA-205; SEGNA-252; SEGNA-365; SEGNA-251 |
| 5 | SEGNA-399 — S5.1 Layout report and strict mode (absorbs 364, 371 and the report half of 361) | SEGNA-364; SEGNA-371; report part of SEGNA-361 |
| 5 | SEGNA-412 — S5.2 Compose progress (absorbs the progress half of 359) | progress part of SEGNA-359 |
| 5 | SEGNA-400 — S5.3 Fit, measured properties, and fill and overflow (absorbs 362, 369 and 363) | SEGNA-362; SEGNA-369; SEGNA-363 |
| 6 | SEGNA-413 — S6.1 Line numbers and side titles (366) | SEGNA-366 |
| 6 | SEGNA-401 — S6.2 Layout providers (367) | SEGNA-367 |
| 6 | SEGNA-414 — S6.3 Printed-pages viewer (370) — delivered | SEGNA-370 |
| 6 | SEGNA-402 — S6.4 Outline and tags (372) | SEGNA-372 |
| 6 | SEGNA-403 — S6.5 Form fields (345) | SEGNA-345 |
| 6 | SEGNA-415 — S6.6 Protection and watermark (360) | SEGNA-360 |
| 6 | SEGNA-404 — S6.7 Variants (241) | SEGNA-241 |
| 6 | SEGNA-405 — S6.8 Paragraph composer (203) | SEGNA-203 |
| 6 | SEGNA-406 — S6.9 IDML onto the new model | — |

The critical path is S0.1, S1.1, S1.2, S2.1, S2.2, S4.1, S4.2 and S5.1.
The structural PDF goldens precede every refactor and characterize output
through the value-type, model and composer phases. The clean document-model
break lands in S2.1; there is no compatibility layer or parse-time upgrade.
Each slice is its own release and can be rolled back by staying on the prior
release.
