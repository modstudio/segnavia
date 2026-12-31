# Segnavia

Segnavia holds **pages**, **slides** and **decks** as self-contained HTML, shows them in
any web app (headless, or with appearance-free player geometry), prints them, and lets a slide **play**: narration sets its pace,
and annotations measured on a real app's screens appear as the words that
name them are spoken.

A deck mixes static slides with slides that play. Nothing is compiled into a
video. The images, the narration and the timings stay separate, so a
recaptured screen, an edited sentence or a re-voiced line changes only itself.

> **Status: proof of concept.** Treat the API as unstable until a first
> release.

## Releasing

`bun run version` applies the Changesets release plan and updates every package changelog. The `release.yml` workflow publishes the packages to npm, then tags the released commit and creates or updates the matching GitHub Release with combined notes from those changelogs.

## What it does

| Need | Package |
|---|---|
| Shared document models, validation, and JSON Schema | [`@segnavia/format`](packages/format/README.md) |
| Pure page planning and pagination | [`@segnavia/layout`](packages/layout/README.md) |
| Safe authored HTML, Markdown conversion, and data binding | [`@segnavia/html`](packages/html/README.md) |
| IDML import and conversion into validated books | [`@segnavia/idml`](packages/idml/README.md) |
| Optional offline Mermaid diagrams | [`@segnavia/diagrams`](packages/diagrams/README.md) |
| Markdown source and rich-text editing elements | [`@segnavia/markdown-editor`](packages/markdown-editor/README.md) |
| Headless and styled browser elements for viewing and authoring documents | [`@segnavia/frame`](packages/frame/README.md) |
| React components and hooks for viewers and editors | [`@segnavia/react`](packages/react/README.md) |
| Offline PDF and image rendering | [`@segnavia/render`](packages/render/README.md) |
| Scripted browser capture for flows, screenshots, and measured annotations | [`@segnavia/capture`](packages/capture/README.md) |
| Narration audio, word timing, and alignment | [`@segnavia/voice`](packages/voice/README.md) |

## Document style

`Document.style` is a `StyleSheet` with `tokens`, `textStyles`,
`pageGeometries`, `motifs`, `fonts` and `css` sections. Books and printed pages
accept every section; pages omit `pageGeometries`; decks accept `tokens`,
`textStyles`, `fonts` and `css`; boards accept none. Book free CSS is stored at
`style.css`, and the font manifest, keyed by font name, is stored at `style.fonts` for
books, pages and decks. A style sheet refuses an unknown key at every level,
naming its path.

A document of any kind may name a `brand`. The brand itself is never stored in
the document: the host keeps it and supplies it through `BrandSource` (`brands`
on the elements, `brandSource` on render). The resolved brand sits under the
document's own style, so a document overrides only the styles it sets. A host
that lowers a document by itself calls `resolveBrand` first.

Authoring print and export should call `authoring.draftDeck()`, which returns the deck as shown, including unsaved notes, without waiting for the host save. It returns an already-lowered deck, or `null` before one loads, so print it with `printDeckValue(deck, options)` rather than `printDeck`. `flush()` still waits until every save settles, so a paused save would hang export. `useAuthoring` returns the same controller, including `draftDeck()` and `adoptNotes()`.

## Book structure numbers

Books opt into reader-visible numbers with `numbering.parts` and `numbering.chapters`. Each level supports Arabic, upper- or lower-Roman and Hebrew-letter styles. Parts may override styles for their descendants or restart a count; a part or section may supply one displayed `number`, or use `number: false` to skip the count. The same number reaches the contents, PDF outline, and the `part-number` or `chapter-number` running-head variables. Part `contentsLabel` supplies its shorter contents and outline label. A part with `opens: 'continue'` joins the preceding flow and generates a headless heading when it has no HTML.

## Quick look

Four ways to use it, from bare to finished:

| | Load | You get |
|---|---|---|
| Completely headless | `@segnavia/frame` | `<segnavia-stage unstyled>`: no styles at all; `BASE_CSS` is exported if you want a starting point |
| Headless | `@segnavia/frame` | `<segnavia-stage>`: geometry only, at zero specificity |
| Styled components | `@segnavia/frame/controls` | behavior and geometry you paint through documented parts |
| Player | `@segnavia/frame/player` | an appearance-free `<segnavia-player>` layout |

Use the player with a host stylesheet:

```html
<script type="module" src="segnavia-player.js"></script>
<segnavia-player src="deck.json" notes></segnavia-player>
```

The player defaults to `fit="contain"`, keeping its slide, caption and controls
within the visible viewport. Use `fit="width"` for width-only sizing or
`fit="height"` inside a definite-height host. Controls remain below the slide
by default; `controls="overlay"` draws them over it. `--segnavia-fit-reserve`
is only the host page's chrome — the space above and below the player. The
player itself accounts for caption, bar, `.below` and a stacked rail, so a host
must not put those in the reserve. The library ships no player colors, fonts,
borders, radii, shadows, scrims or transitions. Paint documented parts in host
CSS, and pass that same CSS as `playerCss` for captioned `deckVideo` output.

The published `@segnavia/frame/browser/headless`, `/browser/controls` and
`/browser/player` files are self-contained browser bundles. Controls include
the headless elements, and the player includes both earlier layers, so a page
loads exactly one of them.

Mix your own controls with styled ones:

```html
<script type="module" src="segnavia-controls.js"></script>
<segnavia-stage id="stage" src="deck.json"></segnavia-stage>
<segnavia-caption for="stage"></segnavia-caption>
<segnavia-play for="stage"></segnavia-play> <button>Your own</button> <segnavia-track for="stage"></segnavia-track>
```

Or draw every control yourself, on the headless stage:

```js
import '@segnavia/frame'              // defines <segnavia-stage> and <segnavia-page>; no skin
const stage = document.querySelector('segnavia-stage')   // <segnavia-stage src="deck.json">
const controller = stage.controller
controller.addEventListener('change', ({ detail: state }) => render(state))   // index, playing, word, shown, progress, direction
nextButton.onclick = () => controller.next()
```

Install `@segnavia/diagrams` only when the host draws Mermaid placeholders. Register it once with the convenience entry:

```js
import '@segnavia/diagrams/auto'
```

Or register its lazy provider explicitly:

```js
import { diagrams } from '@segnavia/diagrams'
import { registerDiagramProvider } from '@segnavia/frame/diagrams'

registerDiagramProvider(diagrams)
```

The main diagrams entry exports only this lazy provider. The provider defines
the `diagram` layout provider and draws during its galley phase.

Server rendering draws diagram placeholders when `@segnavia/diagrams` is
installed or a provider is registered. It loads the complete provider script
only for a page, book or deck that contains a diagram.

Book, printed-page and page HTML can opt into copyfit before pagination:

```html
<p data-fit="size, leading" data-fit-min="12px, 1.1"
   data-fit-step="0.5px, 0.05" data-fit-axis="both"
   data-fit-box="parent" data-fit-group="flashcards">
  Text shared at one fitted size across the group
</p>
```

Strategies run in the listed order. An omitted maximum is the authored value,
and `size` is the default strategy. A fit that reaches its bounds remains
visible and is reported as `fit-limit`; strict preflight refuses it.

Source content can publish a measured value as a CSS custom property after
copyfit and before pagination:

```html
<figure class="columns" data-measure="max-content-inline:children" data-measure-as="--widest">
  <span>short</span><span>the-widest-child</span>
</figure>
<style>
  .columns {
    column-count: clamp(1, round(down, calc(var(--widest) / 12rem), 1), 4);
  }
</style>
```

`data-measure` also accepts `block` and `line-count`. Geometric values carry
`px`; line counts are unitless. `describeDocument` exposes supplied composition
measurements under `measured`.

Template and parent-page regions can repeat a child to use their definite block
space, or choose how overset is handled:

```html
<main data-region="practice" data-overflow="truncate">
  <p data-fill="repeat" data-fill-min="2" data-fill-max="12">Practice row</p>
</main>
```

Repeated copies carry zero-based `data-fill-index` values. `grow` preserves
overset, `truncate` removes only whole trailing blocks or lines, and `refuse`
stops composition unless the `region-overset` preflight check is explicitly
`off`.

Install `@segnavia/markdown-editor` and its required Tiptap, CodeMirror and
Lezer peers only when the host edits Markdown:

```js
import '@segnavia/markdown-editor'
```

React hosts keep importing the wrapper from
`@segnavia/react/markdown-editor` and install `@segnavia/markdown-editor`
beside it.

Vue hosts define the elements before mounting, then use the custom elements directly:

```ts
import '@segnavia/frame'
import '@segnavia/markdown-editor'
import { createApp } from 'vue'

createApp(App).mount('#app')
```

```vue
<segnavia-thumbnail :deck="deck" @segnavia-thumbnail-error="onThumbnailError" />
```

When an element may be defined after Vue renders it, use a property binding such as
`:deck.prop="deck"`; a plain late binding writes the attribute as `[object Object]`.
Vue 3.5 or later hosts opt into template prop and event types by importing
`@segnavia/frame/vue` and, when needed, `@segnavia/markdown-editor/vue`.

For a Vue host that reads playback progress, configure the compiler and wire the
controller when the element mounts:

```ts
// vite.config.ts
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('segnavia-') } } })] })
```

```vue
<script setup lang="ts">
import '@segnavia/frame/player'
import type { DeckState, SegnaviaPlayer } from '@segnavia/frame/player'
import { onMounted, onUnmounted, ref } from 'vue'

const player = ref<SegnaviaPlayer | null>(null)
const watched = ref<DeckState['watched']>()
let removeGuard = () => {}
let controller: SegnaviaPlayer['controller'] | null = null
const changed = () => (watched.value = controller!.state.watched)
const completed = (event: Event) => reportComplete((event as CustomEvent<{ watchedMs: number; share: number }>).detail)
const reportComplete = (detail: { watchedMs: number; share: number }) => navigator.sendBeacon('/api/progress', JSON.stringify(detail))
const hostAllowsNavigation = async () => (await fetch('/api/navigation')).ok

onMounted(() => {
  controller = player.value!.controller
  controller.setPlayerOptions({ seek: 'furthest' })
  controller.addEventListener('change', changed)
  controller.addEventListener('complete', completed)
  removeGuard = controller.addNavigationGuard(async () => {
    if (!(await hostAllowsNavigation())) throw new Error('Navigation is not available yet.')
  })
})
onUnmounted(() => {
  controller?.removeEventListener('change', changed)
  controller?.removeEventListener('complete', completed)
  removeGuard()
  controller = null
})
</script>

<template><segnavia-player ref="player" src="/deck.json" /></template>
```

The same controller API works with plain custom elements:

```ts
import '@segnavia/frame/player'
import type { DeckState, SegnaviaPlayer, WatchedSeed } from '@segnavia/frame/player'

const player = document.querySelector<SegnaviaPlayer>('segnavia-player')!
const savedWatched: WatchedSeed = await fetch('/api/progress').then((response) => response.json())
player.watched = savedWatched
player.setAttribute('src', '/deck.json')
const controller = player.controller
controller.setPlayerOptions({ seek: 'furthest' })
const changed = () => {
  document.querySelector('progress')!.setAttribute('value', String(controller.state.watched.share))
}
const completed = (event: Event) => {
  reportComplete((event as CustomEvent<{ watchedMs: number; share: number }>).detail)
}
const reportComplete = (detail: { watchedMs: number; share: number }) => navigator.sendBeacon('/api/progress', JSON.stringify(detail))
const hostAllowsNavigation = async () => (await fetch('/api/navigation')).ok
controller.addEventListener('change', changed)
controller.addEventListener('complete', completed)
const removeGuard = controller.addNavigationGuard(async () => {
  if (!(await hostAllowsNavigation())) throw new Error('Navigation is not available yet.')
})
export function unmount() {
  controller.removeEventListener('change', changed)
  controller.removeEventListener('complete', completed)
  removeGuard()
}
```

`watched`, `complete`, and `share` are client reports, not proof. A host that
gates access or records credit from those reports verifies them on its server.

Fill a reusable design through its existing inert bindings before it enters a
sandboxed frame:

```ts
page.slots = [{ key: 'person.name', label: 'Name', type: 'text', required: true }]
page.html = '<strong data-slot-value="person.name">Design Name</strong>'
viewer.slots = { fill: { id: 'ada', values: { 'person.name': 'Ada' } } }
viewer.page = page
```

Render it on a server:

The host installs `playwright-core` (any version in `^1.55.1`) and supplies
the Chromium binary through `executablePath`.
`@segnavia/render`, `@segnavia/format`, `@segnavia/html` and
`@segnavia/capture` run under Node 22 or later and Bun 1.4.2 or later, and CI
renders under both.

```ts
import { openRenderer } from '@segnavia/render'

const renderer = await openRenderer({ executablePath: '/usr/bin/chromium', concurrency: 2 })
const pdf = await renderer.deckPdf(deck, { layout: 'notes', limits: { sheets: 600 } })
```

### Render a deck to video

Supply an ffmpeg build with `libx264` when opening the renderer. Each call
lays the real player out at the selected device's CSS width (the deck width on
desktop, 820 px on tablet, or 390 px on phone) and draws it at the requested
output pixels through Chromium's device pixel ratio. The encoder crops
rounding to the exact frame size, writes an MP4 with H.264 yuv420p video and
AAC audio, and returns metadata rather than holding the file in memory.
Narration URLs must be approved for `media` and answered by `assets`. Live
browser speech is refused; voice it first. Placed sounds are not part of the
timeline and are omitted. `outputPath` must be a trusted path chosen by the
host: `deckVideo` overwrites it, and removes whatever is at that path if
rendering fails or is aborted.

```ts
const renderer = await openRenderer({
  executablePath: '/usr/bin/chromium',
  ffmpegPath: '/usr/bin/ffmpeg',
})
const video = await renderer.deckVideo(deck, {
  size: { width: 1080, height: 1920 },
  device: 'phone',
  outputPath: '/tmp/deck.mp4',
  captions: true,
  playerCss: 'segnavia-player::part(caption){color:white;background:rgb(0 0 0 / .8)}',
  origins: [{ origin: 'https://assets.example', kinds: ['image', 'media'] }],
  assets,
  onProgress: ({ frames, total }) => drawVideoProgress(frames / total),
  signal,
})
```

Track a render through the work it actually performs. `stages` is fixed before
work starts; `pagesPdf` adds the original zero-based `input` to composition and
setting reports, so a host can average the latest per-input fractions for one
bar.

```ts
const latest = new Map<string, Map<number, number>>()
const pdf = await renderer.pagesPdf(pages, {
  progress: {
    report({ stage, stages, done, total, input }) {
      const own = total === 0 ? 1 : done / total
      const inputs = latest.get(stage) ?? new Map<number, number>()
      if (input !== undefined) inputs.set(input, own)
      latest.set(stage, inputs)
      const stageFraction = input === undefined ? own : [...inputs.values()].reduce((sum, value) => sum + value, 0) / inputs.size
      const fraction = (stages.indexOf(stage) + stageFraction) / stages.length
      drawExportProgress(fraction)
    },
  },
})
```

A Document sent to a printer carries its bleed and marks in `print`: each page, slide or composed page is the trim, and its PDF writes trim and bleed boxes and crop marks.

```ts
const deck = {
  type: 'document',
  kind: 'deck',
  title: 'Quarterly review',
  print: { bleed: 3, marks: true },
  children: [{ type: 'slide', id: 'opening', content: { kind: 'html', html: '<h1>Quarterly review</h1>' } }],
}
```

An HTML slide may set `printAtMs` to choose the millisecond at which its CSS
and Web Animations are frozen for `printDeck`, `printDeckValue` and `deckPdf`; printing defaults
to the slide's start at 0 ms. Scripted slides can listen for
`segnavia:print` and pass drawing work to `event.detail.waitUntil(promise)`.
Printing does not add a bridge to host-served URL slides, so `printAtMs` does
not affect them.

### Frame documents under a strict host CSP

When the host page uses `script-src 'self'` without `unsafe-inline`, opt in to
URL-served library frames with `serveFrame`:

```ts
page.serveFrame = player.serveFrame = async ({ html, policy, kind }) => {
  const response = await fetch('/frame-documents', {
    method: 'POST',
    headers: { 'content-type': 'text/html', 'x-frame-policy': policy, 'x-frame-kind': kind },
    body: html,
  })
  if (!response.ok) throw new Error('The frame store refused the document.')
  return response.text()
}
```

The endpoint returns an HTTP(S) URL. Serve the exact bytes once as `text/html`,
with no CSP header or exactly `policy`; do not reuse or cache a response across
loads, and expire a stored document if a superseded write never fetches it.
Multiple policies in `policy` are joined with `, ` for independent enforcement.
The parent policy must allow the URL through `frame-src`. The frame still
has an opaque origin because its sandbox never gains `allow-same-origin`.
For a served `scripts: 'sandboxed'` document, `script-src 'self'` names the
serving origin; use a dedicated origin that serves no unintended executable
content.

### Serve a page at its own web address

`webPageDocument` turns a prepared page into a complete web page, with no frame
and no scripts:

```ts
import { webPageDocument } from '@segnavia/frame/web-page'

// `page` is filled and its motifs are expanded; `css` holds its font faces.
const { html, policy } = webPageDocument(page, {
  head: {
    title: 'Spring campaign',
    description: 'Help us finish the new wing.',
    canonical: 'https://example.org/spring',
    icon: 'https://example.org/icon.png',
    sharingImage: { src: 'https://example.org/spring.png', alt: 'The new wing' },
  },
  links: { protocols: ['https:', 'mailto:', 'tel:'], origins: ['https://example.org'] },
  origins: [{ origin: 'https://example.org', kinds: ['image'] }],
  css,
})
return new Response(html, {
  headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': policy },
})
```

Always send `policy` as the header. It holds the `sandbox` directive that keeps
the page away from your site's cookies and storage, and browsers ignore that
directive anywhere else. A link outside `links`, a relative link included,
loses its address.

### Host-served URL slide fonts

A host can give a URL slide the same declared fonts as an HTML slide through
the server-safe bridge entry:

```ts
import { bridgeForHost, resolveFonts } from '@segnavia/frame/bridge'

const fonts = deck.style?.fonts
const { css, failures } = await resolveFonts(fonts, { source })
// Include in the served page:
const head = `<style>${css}
[data-segnavia-cues] [data-annotation]:not([data-shown]) { visibility: hidden }
</style><script nonce="${nonce}">${bridgeForHost({ fonts })}</script>`
const body = `<figure data-annotation="0">First mark</figure>
<figure data-annotation="1">Second mark</figure>`
// Return bridged resolved content from the host's resolveSlide seam:
player.resolveSlide = (slide) => slide.content.kind === 'url' ? { ...slide.content, bridge: true } : slide.content
```

`failures` contains faces the source could not supply. The bridge waits for
the declared faces in the served page, reports any that did not load, and
then reports ready to the stage. A narrated URL slide declares `annotationCount`
in the deck document; the stage sends its shown indexes to the bridge, which
sets `data-segnavia-cues` on the root and toggles `data-shown` on the matching
`data-annotation` elements. With no cue message, or a null one, every mark
remains visible. Print sends no cue message, so print shows every mark.
`bridge` belongs to resolved content returned
by `resolveSlide`; a `bridge` key in a deck document is dropped by
`Document.parse`.

Capture an app through its own adapter:

```ts
import { capture } from '@segnavia/capture'

await capture(myHost, myFlows, {
  baseUrl: 'http://localhost:8000',
  outputDirectory: 'shots',
  executablePath: '/usr/bin/chromium',
  output: { format: 'webp', quality: [90, 80, 70], maxBytes: 5_242_880, annotated: true },
})
```

`fixtures/demo-app/` is a complete host: a small app, its adapter and its
flows. `scripts/build-demo.ts` takes it through every package.

## Working on it

```bash
bun install
bun run setup      # point git at the tracked hooks
bun run build      # build every package and the three self-contained browser bundles
bun run check              # the CI gate: rules, Biome, types, all tests and package/release checks
bun run check --changed    # the local gate: rules, Biome, types and tests reached by this branch
bun run drawing:record     # record drawing inputs after raising both drawing versions
bun run setup:php  # the PHP host fixture's validator, once
bun run demo       # capture, narrate, build and render; then check it in Chromium, under Bun and Node, and from PHP
```

`SEGNAVIA_CHROMIUM` names the browser binary for the demo and the rendering
scripts. When it is set, that path is used, and a path that does not exist is
refused. When it is unset, the scripts take the newest Playwright Chromium in
its cache, then Google Chrome.
Repository commands go through `bun run`, which enables workspace source
resolution and refuses stale built output.

The pre-commit hook checks the staged files and runs only the unit tests they
reach; the full `bun run check` runs in CI. The selection rules are in
[`docs/continuous-integration.md`](docs/continuous-integration.md).
When the drawing-input check reports a pixel-affecting change, raise
`IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` together, then run
`bun run drawing:record`. Its declared boundary is checked transitively from
the page, slide and cover image roots through frame, render and layout modules.
The commit-msg hook refuses AI attribution and a subject without the project's
task key, whose prefix is in `.githooks/key-prefix`. `AGENTS.md` holds the rules
every change follows.

## Documentation

- [`docs/continuous-integration.md`](docs/continuous-integration.md): what the required CI job verifies and what remains local
- [`docs/vocabulary.md`](docs/vocabulary.md): the words the API uses and the ones it avoids
- [`docs/architecture.md`](docs/architecture.md): packages, runtimes, seams and data flow
- [`docs/decisions.md`](docs/decisions.md): what was decided and why
- [`docs/form-fields.md`](docs/form-fields.md): authoring print-safe checkboxes, answer lines and answer boxes
- [`docs/continuous-integration.md`](docs/continuous-integration.md): local and CI checks

## License

MIT. See [`LICENSE`](LICENSE).
