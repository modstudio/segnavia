# Working in this repository

These rules hold for every change. Where a check enforces a rule, the rule is
stated once and the check is named.

## What this is

A library, not an app. It serves every host alike: code never names a host
product (`scripts/checks/rules.ts`, `checkHostNames`, with names from
`host-names.local`), and what a host owns
(storage, sharing, tickets, tenancy, its own UI) stays in the host. A
host-specific need becomes a parameter, a hook or a host adapter, never a
branch on who is calling. Adoption notes for a named host belong with that
host, never in this repository.

## The library owns its seams

A seam is declared here and implemented by a host: `Host` in capture,
`BrandSource` for named brands, `resolveSlide` and `css` on the deck, `placements.resolve` for placed assets, `inline` for printing, `VoiceProvider`
and `alignedProvider` for voice. A host conforms to a seam; a seam is never
shaped around one host. When a need does not fit an existing seam, design the
seam first and write it into `docs/architecture.md`.

## Packages and imports

`architecture.ts` is the manifest: each package's runtime and what it may
import. `scripts/checks/rules.ts` (`checkImports`, `checkManifest`) enforces
it, including that `package.json` and the manifest agree. Its rules:

- A universal package (`format`, `html`) runs in a browser and on a server, so
  it uses no Node built-in and no Node global.
- A workspace package is reached only through an entry point its
  `package.json` exports, never by a path into its `src/`.
- `frame` is for the browser, but its declared server-safe entry points
  (`svg`, `timeline`, `bridge`, `print-document`) never reach a browser-only
  file. Server code imports those, never the element.
- A boundary that is not in `architecture.ts` is not a boundary. Add the rule
  there before relying on it.

## Model before branching

Behavior follows from a model of the real thing; outcomes are computed from
it, never special-cased. Every conditional that picks a behavior raises a
question: what fact does this branch stand for, and where does that fact
belong in the model? Usually the answer moves the branch into data: a field,
a setting, a computed value, a table.

When several conditions combine, step back before writing them. Name the
dimensions the cases vary along, write out the matrix of their combinations,
and model the dimensions, so the code reads the model instead of listing
cases. A note's numbering and its placement are two settings, not two kinds
of note; a document variant is a selection over named parts, not a set of
toggles. A branch that resists being modeled means a concept is missing:
find it rather than hard-coding the case.

## Design research

Names follow the trade's own terms. Before naming a concept, check what leading layout and design software and platforms call it, and use that term unless our model differs; a name we coin says why.

Research for a design here draws on layout engines, typesetting systems,
paged-media renderers and design platforms such as InDesign, for their
ideas and for the problems those tools ran into. What this library builds
may exist nowhere else: its model follows from the real thing, never from
another tool's API.

## Code

- Policy is a pure function over plain values. An adapter gathers facts and
  applies the decision. The timeline, geometry, bindings, sanitizer, limits
  and paper maths are pure, and their tests sit beside them.
- Validate once, at the edge: `Document.parse` where input arrives, typed
  values inside.
- A refusal names what it could not establish and what clears it.
- Biome owns formatting and lint (`biome.json`). ESLint adds type-aware
  rules and size caps for the strict packages listed in `STRICT_SOURCE_ROOTS`
  (`architecture.ts`, `eslint.config.ts`), and `tsconfig.strict.json` checks
  them under the strict compiler flags. Configure a rule in its owner's
  config; never suppress one inline (`checkTypeScriptSuppressions`).
  Cognitive complexity is capped in both.
- Every change is responsible for the strict ESLint and TypeScript findings it
  introduces. The `strict-ratchet` check compares the change with its real base;
  existing findings may remain, measured findings may hold or shrink, and
  findings may move with their code, but no baseline or suppression records the
  debt. An unmeasured finding on a line the change inserts without replacing
  another is introduced even when an identical one was removed; a moved line
  is not inserted. The check lists
  existing findings on modified lines without failing.
- Strict debt retires as files are worked, never through a change made only
  to clear it. When a change edits a line that carries an existing finding and
  the fix stays on that line, fix it; leave a fix that would reach other files.
  A root joins `STRICT_SOURCE_ROOTS` once `bun run strict:probe` reports it
  clean.
- A source file stops at ESLint's `max-lines` cap of 300 code lines. A file
  over the cap may shrink but never grow: split out a concern rather than
  add to it, and never raise the cap.
- Meet a size cap (`max-lines`, `max-lines-per-function`, `max-len`, complexity)
  by restructuring the code, never by compressing it. Joining statements,
  packing expressions onto one line, dropping blank lines, or shortening names
  to get under a cap hides the problem the cap measures.

## Headless first

The library owns behavior, structure and geometry. Styled components and the
player ship no appearance; hosts paint documented parts, custom properties and
state attributes. Keyboard focus and drag insertion feedback use currentColor.
The headless layers keep their plain token defaults. `checkStyledAppearance`
enforces the boundary without applying it to those headless defaults.

## Bidirectional text

Text the library writes or lays out takes its own direction: logical CSS
properties only (`inline`, `block`, `start`, `end`), library-written text
isolated, direction resolved by `resolveDirection` from `dir`, then `lang`,
then the first strong letter. A new place that shows text says how it
handles direction.

Hebrew books and seforim are a first-class use, not a localization. Their conventions are requirements a general layout tool misses, so a feature that numbers, notes or paginates text is designed and tested for them from the start (Design direction, in the doc store).

## Security invariants

- Author HTML is always shown in a frame sandboxed without same-origin; the one
  exception is a web page document, below. A
  scripted frame adds `allow-forms` under `form-action 'none'` unless the host refuses forms; a refused-script
  frame does not. Under `scripts: 'refuse'` a nonce CSP keeps author scripts
  from running while the bridge still runs. A standalone thumbnail without a
  `shrink`, `truncate` or `refuse` slot omits the bridge, uses an empty sandbox and sets
  `script-src 'none'`. Never add `allow-same-origin`.
- A host may show a library-built frame document from a URL it serves through
  `serveFrame`. The frame keeps the same sandbox, policy and bridge, and the
  host serves the exact bytes once, with no CSP header or exactly the frame's
  own; expire unfetched writes, and use a dedicated frame origin because a served
  `scripts: 'sandboxed'` frame binds `script-src 'self'` to that origin.
- Author HTML may also be served with no frame, as a web page document
  (`webPageDocument`). Author scripts are refused, the document carries no
  bridge and no script, and its links are cleaned by a required `LinkPolicy`.
  The host sends the returned policy as the CSP header; its `sandbox
  allow-popups allow-popups-to-escape-sandbox` keeps the origin opaque, and a
  meta element cannot carry it. Never add `allow-same-origin` or
  `allow-scripts` to it.
- A message from a frame is trusted by `event.source`, never by
  `origin` (`messageFrom`). From a document the library wrote with refused
  scripts, it is also trusted only with that document's token, because a
  document that replaced the frame's own could send one from the same window.
  The token is fresh for each document and held only in its bridge; a frame
  that runs author scripts never receives one. The bridge relays exactly a key's name, a height,
  a ready signal, an animation report, a bounded slot-fit report, a bounded
  `segnavia:font-failures` report of at most 64 entries and 256 characters per
  field whose weight is an integer from 1 to 1000 or a two-integer range within those bounds and whose reason is exactly `unsupplied` or `unloaded`, and, from a
  paginated book frame, a bounded `segnavia:book-place` report: a position key
  parsed by the book model and at most 256 characters. From a paginated book
  frame or a printed-page frame, a bounded `segnavia:compose-failure` report: the composer's refusal
  text, at most 1024 characters; a plain page or slide frame that carries layout provider scripts
  may send the same bounded report, carrying a provider's refusal. Paginated book and printed-page frames may also send `segnavia:compose-progress`: integer `pages` and `total` from 0 to 10,000, with pages no greater than total. Those same composed frames, and plain page and slide frames whose profile enables a check, may send `segnavia:preflight`, bounded to 64 issues per check; subjects and blocks to 256 characters, messages to 1024, folios to 32, facts to 10,000 pages, 256 fitted groups and 256 region records, fit groups and sizes to 256 and 64 characters, each region record to counts from 0 to 10,000 and at most 50 dropped ids of at most 256 characters, and page and slot coverage to integer measured and total counts from 0 to 10,000 with measured no greater than total and absent slot coverage treated as `{ measured: 0, total: 0 }`. The host re-applies those bounds. The host checks
  selection replies against a size bound. A refused-script page answers exactly three inbound message
  types from its parent: a selection request; a heading request, whose heading
  id is at most 256 characters and is matched only against heading elements,
  answered with the request id and a finite top or null; and
  `segnavia:book-layout` in a
  paginated book frame. The book-layout message is accepted only when `layout`
  is exactly `pages` or `flow` and `place` is absent or obeys that same bound.
  Slot fit is safe because filled items refuse author scripts, leaving only
  the nonce-authorized bridge able to post from a filled frame.
  A page or slide frame may send `segnavia:sound-play` with exactly one
  `placement` handle of at most 256 characters. The host re-applies that bound,
  trusts the message like any other from that frame, and drops handles absent from the
  current resolved document. A scripted frame can start its own placed sounds
  without a click.
  A refused-script frame whose host sets `followLinks` may send
  `segnavia:link-follow` with exactly one `href` of at most 2048 characters. The
  host re-applies that bound and its `LinkPolicy`, and accepts the message only
  with the document's token, so never from a frame that runs author scripts.
  The host never opens the address itself.
  A frame built with `bridgeForHost` accepts exactly four inbound message types
  from its parent: `segnavia:freeze`, `segnavia:release`, `segnavia:inspect` and
  `segnavia:cue`. The `annotations` of a `segnavia:cue` is null, or at most 256
  sorted unique integers from 0 to 255, and the message only sets
  `data-segnavia-cues` on the root element and toggles `data-shown` on
  `[data-annotation]` elements.
- Rendering is offline: Chromium never reaches the network. In every author document, a request under an approved origin and path is answered by the host's `assets` seam within the host-only `limits.assets` caps. An unapproved or unanswered request refuses the render. Service workers are blocked. The render tab's own document is served once from the reserved origin `http://segnavia.invalid/` under a CSP `sandbox` without `allow-same-origin`, so its origin stays opaque; every other request to that origin is refused.
- No secret is stored. A provider reads its key from the host at the moment
  of use (`elevenLabsProvider({ apiKey: () => ... })`), never at import.

## Comments and docs

A comment states what the code does now and why. It never narrates history
and never cites a tracker key (`checkComments`). Docs describe the current
design; git keeps the record of how it changed.

## Tests

A test earns its standing cost: it fails on a subtle defect whose cost
justifies it. Unit tests run in process, spawn nothing, and sit beside their
module as `<module>.test.ts`. A browser belongs to `bun run demo`, which plays
the deck in Chromium and checks what is on screen; it is not part of the gate.

A browser check that fails intermittently is deleted by default. Timing and
sub-pixel geometry make such checks costly to stabilize, and a fixed one tends
to flake again. Keep one only when it guards a costly defect that no unit test
or golden catches; then fix it once, and delete it if it flakes again. Never
rerun a check to green. A deletion's commit names what the check covered and
why losing it is acceptable.

## Commits

- The pre-commit hook runs `bun run check --changed --staged`. A failed check
  means the commit did not happen: fix it and commit again. Never pass
  `--no-verify`. The full `bun run check` runs in CI.
- The subject is `<KEY>-<n> <Imperative sentence>`, with no type prefix
  (`.githooks/commit-msg`). The key's prefix is the one in
  `.githooks/key-prefix`, which the project's tracker assigned.
- No AI attribution in a message (`.githooks/commit-msg`).
- Every task, branch and commit carries its key.
