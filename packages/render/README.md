# @segnavia/render

`@segnavia/render` turns decks, pages, books, and proofs into offline PDF or image output on a server. A host uses it when output must be composed in an isolated browser, bounded by explicit limits, and optionally prepared for print production.

The host implements `assets` to answer approved document requests; `limits.assets` bounds each answer and their combined bytes.

For a large paginated Book, `renderer.bookPdf(book, { chunks: 'parts' })`
plans the whole Book once and prints the front matter, each top-level body Part,
and the end matter sequentially in separate tabs. Each print tab loads only
that chunk's flows and replays its slice of the whole-Book plan. The returned
PDF keeps the whole Book's page labels, outline, Contents and cross-Part page
references. Chunking does not accept a continuous Book, slots, a watermark,
or a press layout. Omit `chunks` to use the unchanged single-print path.

The repository's three-Part synthetic memory probe (about 931 KiB of source
HTML) measures fresh-process peaks over idle. On macOS it recorded 651 MB for
planning, 1,037 MB for a single render and 823 MB for chunking: 20.6% less than
the single render, but not yet 750 MB. On a Linux CI runner the saving varied
from 7% to 16% across three runs (latest: 1,271 MB single, 1,118 MB chunked).
The probe also prints Node and Chromium peaks plus per-stage Node memory so
runtime changes remain visible. Because its result varies that much between
runs, it is not part of the gate or the demo; run it on demand with
`node --conditions=@segnavia/source --experimental-strip-types --no-warnings scripts/verify/book-pdf-chunk-memory.ts`.

`renderer.deckVideo` lays the player out at the selected device width: the
deck's width on desktop, 820 CSS pixels on tablet, or 390 on phone. Chromium
draws that layout at the requested output pixels through its device pixel
ratio, and the encoder crops viewport rounding to the exact requested frame
size. Captions, slide text, and spacing therefore keep the proportions of the
player on that device without a letterbox.

The video applies host `css`, `fonts`, `fontSource`, `localFonts`, as-of inputs,
placements, and one slot fill to its slides before recording. Fonts are
resolved to embedded data URLs, so video rendering makes no additional font
fetches, and `fontLoad.report` receives the font failures of the resolved
faces and of the slide frames. Video progress is reported only through
`onProgress`. `assetBudget` is refused, because the video sets its own asset budget, and print-only options such as `preflight`, page sizing, output hooks,
effects, marks, and press settings are refused as unknown.

## Command line

The package installs `segnavia-render` for a host that needs one offline PDF render per process. It reads one JSON request from standard input and writes only PDF bytes to standard output:

```sh
env -i PATH="$PATH" SEGNAVIA_CHROMIUM=/path/to/chromium /path/to/node_modules/.bin/segnavia-render < request.json > output.pdf
```

The request is `{ "render": "page" | "pages" | "book" | "deck", "document": ..., "options": ..., "fonts"?: ... }`; `pages` takes an array document. The host itself writes this trusted request: its `options`, including `limits`, carry host authority and must not be accepted directly from an untrusted caller. `options` are the corresponding renderer method's JSON-safe options. A `fonts` catalog also requires `SEGNAVIA_FONTS` to name the directory beneath which its face paths resolve. `SEGNAVIA_CHROMIUM_CONTAINER=1` adds `--no-sandbox`, `--disable-setuid-sandbox`, `--disable-dev-shm-usage` and `--disable-gpu`; use it only when rendering inside a container.

Success normally exits 0 with an empty standard error. A refusal exits 2 with one JSON line on standard error under `refusal`; another failure exits 1 with one line under `failure`. The command accepts at most 100 MiB on standard input. Function seams such as assets, brands, reports and hooks are unavailable, and rendering remains offline.

`pagesPdf` refuses with `RenderInputsRefusedError` after settling every input, so `entries` identifies each failed document by its zero-based input index and id. A host may explicitly omit those inputs while keeping the `Uint8Array` return type by supplying a required report:

```ts
const refused = []
const pdf = await renderer.pagesPdf(documents, {
  skipRefused: { report: (entries) => refused.push(...entries) },
})
```

The command-line equivalent is `"options": { "skipRefused": true }`. On success the PDF remains on standard output and one JSON line on standard error contains `{ "refused": [...] }`; without the option, no input is omitted.

For an imposed render, omission re-imposes the surviving inputs so the resulting sheets, placement and marks describe only those survivors. A render-wide failure, including shared slot filling, a deadline or renderer availability, is never skipped.

Use `renderer.stampPdf(bytes, { watermark, protection })` to apply the same watermark and PDF protection model to a PDF supplied by the host. Its image watermark uses the same offline `origins`, `assets` and `assetBudget` seam as the render methods. A text watermark uses `watermark.font`, then the first family in `fonts`, then `sans-serif`. Received files and decoded object streams are bounded by host-only `limits.input.bytes` and `limits.input.streamBytes`. The renderer stays offline and never follows external references in the PDF. Stamping changes the file, so an original digital signature no longer validates.

## Folder fonts

Use `directoryFontSource(catalog, { root })` when a catalog's face `src` values name files beneath one server directory. It refuses absolute paths, parent and symbolic-link escapes, missing paths, and non-regular files. A collection face names the face to extract with `postscriptName`. Loaded families are cached for the lifetime of the source, with default bounds of 16 MiB per face and 32 MiB per family; pass `limits: { each, bytes }` to set host bounds.

Pass the same catalog to `urlFontSource` for a browser-preview host and to `directoryFontSource` for server rendering when the two environments expose the same font files differently. Both produce the same `FontSource` face descriptions.

See the [architecture guide](../../docs/architecture.md) for the full design.

## Entry points

<!-- segnavia:entries -->
| Entry point | Runtime |
|---|---|
| `@segnavia/render` | server |
<!-- /segnavia:entries -->
