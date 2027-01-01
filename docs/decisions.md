# Decisions

Each decision states what holds and why. Challenge one with evidence and a
replacement, and record the new ruling here.

## Target document architecture

These decisions govern the target architecture and do not describe the
document architecture that exists today.

**F1 — One layered document model.** Every document profile uses one
`Document` model with separate structure, style, content and data layers.
Measurements, plans and reports are derived. One model gives an external agent
one stable edit surface and lets each layer change without rewriting the
others; separate models would preserve the coupling the target is intended to
remove.

**F2 — The document model is a clean break.** The target replaces the current
deck, page, book and board input models without a parse-time upgrade or a
compatibility layer. Hosts migrate stored documents, and public breaks receive
major changesets. A compatibility path would make both models part of the new
foundation and keep the duplication the model is designed to end.

**F3 — Content has one stored form and two views.** Content is stored as HTML
with minted block ids. It can be read and changed either as a whole HTML
fragment or through a JSON block view with per-block operations. A single
stored form prevents two representations from drifting while retaining both
native HTML authoring and stable, structured edits.

**F4 — Design tokens use an owned interoperable schema.** Tokens use the
library's own schema, compatible with a W3C design-tokens subset, with import
and export. Owning validation keeps the style model bounded and type-safe,
while subset compatibility lets token data move across tools without making an
external draft the library's runtime contract.

**F5 — Pure planning belongs in a universal layout package.** The target adds
`@segnavia/layout` for page planning, slicing, variables, parent-page selection
and folio computation. Planning must run and be tested in process without a
browser, while remaining embeddable in a frame for composition.

**F6 — Structural PDF goldens precede the refactor.** Golden fixtures for each
document family land before the value-type, model or composer changes. A clean
break removes compatibility checks as a safety net, so structural PDF facts
are the characterization that shows whether output changed across each slice.

## Product

**Layers stay separate and uncompiled.** Images, narration text, audio and
timings are separate files tied together by a deck. Swapping a slide,
re-voicing a line or recapturing a screen changes only that piece. Every
comparable tool surveyed compiles to a video file, which is the gap this
fills.

**Narration drives the pace.** A voiced slide's length comes from its stored
word timings; a text narration derives the same timeline from the deck's
reading speed. Cues are bound to those words. Fixed durations drift from the
voice or reading pace. That drift is where tools like this usually fail.

**A tutorial is a deck.** There are static slides and slides that play.
Speaker notes are already on every slide in both studios, so they are close
to narration already.

**A page is not paper.** A page is designed for the web at any size. Paper is
only an export setting.

**A printed piece is a page on paper, not a new kind of page.** A postcard, a
label and a brochure panel are pages. Trim, bleed, sides and the grid they
are placed on live in the print setting and the imposition. A page designed
for the screen then prints without being redesigned, and a printed piece
shows on screen as it is.

**On two sides, pages come in pairs.** A front and then its back, so a host
lists a piece's two faces together and the library puts the back behind the
front. A printer's duplex setting must match the imposition's flip, or the
backs land mirrored.

**Where a page lands on paper is a pure function.** Imposition is arithmetic
over plain values, so it is tested without a browser, and a browser and a
server place every page identically.

**In a cell, the cell decides.** A cell is the finished product, so its size,
bleed and safe area replace the page's own print setting. The placement
reports the scale, so the host can tell its user instead of the page being
shrunk silently.

**A page in a cell is centered on the cut.** A covering page is centered on
its trim, never on its bleed box, so the cut piece shows the design centered
even where the bleed is uneven; it is scaled to cover the wider bleed and the
crop is reported for each side. A fixed page shown whole sits inside its
trim and so has no bleed: a fixed design that must bleed is shown covering.

**Press color is as close as a browser allows, and says where it stops.**
Solid colors, gradient stops and shadow colors are converted to the press's
inks; supplied images and the blend inside a gradient or a shadow are not
guaranteed. The render names
what it left in RGB. The engines that convert a whole PDF carry licenses an
MIT library cannot bundle, so a full converter is the host's to pass in.

**A render with a press profile refuses what it cannot convert.** Anything
left in RGB would print in a color nobody chose, so content the rewrite does
not know is a refusal that names it, not a line in a report. A CMYK press
leaves authored images as supplied and reports them. A greyscale press
converts them too, so nothing in its output is left in RGB.

**A gradient the browser computes is sampled into the press's inks.** A conic or repeating gradient has no list of stops in the PDF, only a program; the render evaluates it and writes the samples in the press's device space, CMYK or grey, so its stops and its blend print in press colors.

**The library ships no catalogue of label stock.** Stock numbers differ by
maker and country and change. A grid in millimeters describes any of them, so
a host supplies the stock it uses as a value.

**An imposition has at most ten thousand cells on a paper.** A placement is
made for every cell before any render limit applies, so the bound is enforced
at the edge. A host that wants a lower one enforces it.

**A reloaded deck keeps the slide a reader is on.** A host that reorders or edits slides under an open viewer reloads the deck; the reader stays on the same slide, found by its id, and when that slide was removed, on the position it held, clamped to the new length. A link past the last slide opens the last slide.

## Shape of the library

**It is a library with seams it owns.** No host's specifics live in it. Each
host implements the seams in its own repository. A need that does not fit
becomes a new seam, designed here.

**It is extracted before the second feature, not after.** Building inside the
first app and extracting later is where tools like this die. The capture
engine moved out of the first capture host as soon as a second consumer
(playing decks) existed.

**There are separate packages in one repository.** A host takes only what it
uses, for example the viewer without capture. A playing slide is a deck
slide, so it all lives in one repository.

**Code never names a host.** It is enforced by `checkHostNames`, using names
from `host-names.local`. Adoption notes live with each host.

**Media describes its source and carries no bytes.** The host stores the file
and fills its facts, as it must to store it at all, so the library never
reads a source file. A placement names media by the host's address, the way
every placed asset is named, and the host supplies what to draw when it
resolves.

**What a container accepts is a table.** `PLACEMENT_ACCEPTS` lists the kinds
each container takes, so a new kind or container is one row, read by one
check, never a branch per kind.

## Capture

**A clean image plus measured geometry is the primary output.** Drawing
annotations into the image would stop a viewer showing them on cue. The
annotated rendition is still available for pages that embed a still image.

**Geometry belongs to the image version it was measured on.** A recapture can
move an element, and coordinates stored apart from their image go stale. A
host serves both together as a `PublishedShot`. A deck names the shot by
address (`shot-ref`), so a recapture reaches every deck.

**A target must match exactly one visible element.** A missing element means
the screen changed, and an ambiguous one means the annotation could land on
the wrong thing. Either way a person must look, so the flow fails and names
the step.

**A named arrow side is drawn there or not at all.** Moving the arrow
silently could point it at something the narration does not describe.

## Viewing

**There is one frame model for every host.** It is sandboxed with
`allow-scripts` and never `allow-same-origin`. Under `scripts: 'refuse'` a
nonce CSP blocks author scripts while the library's bridge runs. This keeps
one host's rule (no author scripts) and another host's behavior (keys pressed
inside a slide still page the deck) at once. The first host's key relay never
worked under refused scripts; this design closes that gap.

**Fonts reach every frame as data: faces in its own css.** A page and a motif
name the fonts they use. Preview, browser print and server PDF resolve app
font names through one `FontSource` and prepend the same `@font-face` rules to
that frame's css, so screen and print cannot differ for app fonts. A source
may answer that the target author document already loads a face; the frame
then writes only the family property and embeds nothing for it, and a
document the library builds itself, such as a notes sheet, reports that face
as unsupplied because nothing there loads it. A local
font is a browser face. For one server render, the host may send only the
page's named local faces as JSON-safe base64 transport; render validates and
embeds them under their declared families, reports absent faces as fallbacks,
and retains nothing after that call. Every local reference's fallback is an
app font, so the host still supplies a `FontSource` to establish it; a missing
local face is told and never blocks. The host must not persist or log the
transport either. By default a page does not embed a font itself and the
sanitizer removes an author-written data face. A host may opt in to author
data fonts when its content model calls for them; other font URLs remain
refused.

**Live data or script, never both, holds across the whole page.** A page
whose `scripts` is not `refuse` places only motif versions without live data;
a live-data motif there is refused at save and at expansion. A nested frame
cannot keep filled data from the page's script: its `srcdoc` and any message
relayed to it live in the page's own document and realm, and the script can
replace the child frame with its own.

**Messages are trusted by `event.source`, and by the document's token where
author scripts are refused.** A sandboxed frame's `origin` is `"null"` and
proves nothing. The window outlives a document an outside page replaced, so a
refused-script document also proves itself with a token only its bridge holds;
a scripted one cannot keep a secret from its author and has none. A paging key's name, a height, a ready
signal, an animation report and a bounded slot-fit report cross. On a
refused-script document, a selection reply crosses in answer to a request from
its parent.

**Every block of text takes its own direction.** A page's `dir` lays out the
page, but each paragraph, heading and list item without its own valid `dir`
reads in the direction of its first letter (`BLOCK_DIRECTION_CSS`). An English
sentence on a right-to-left page keeps its full stop on the right, and aligns
to its own start. A block with its own valid `dir` is excluded because the
user-agent `[dir]` rule loses to any author rule. The frame rule has zero
specificity, so a host's CSS can override it.

**Height reports are batched with a timer.** A browser may stop animation
frames in a cross-origin frame that is off screen. A report batched on an
animation frame was then never sent, and the page kept its placeholder height.

**Pages measure the root element's box, except composed papers on screen.**
`scrollHeight` is never less than the frame's own viewport, so a frame would
never shrink to a short page. A screen frame showing composed papers measures
the body's box because its composer pins the root to the viewport.

**Viewing owns behavior and geometry; hosts own appearance.** The player and
styled controls ship no colors, fonts, borders, shadows, radii, scrims or
transitions. Focus and drag insertion feedback remain visible with
`currentColor`. Hosts paint documented parts and states; captioned video takes
the same stylesheet through `playerCss`. `PLAYER_STYLE_PROPERTIES` contains
only geometry. The library ships no look and no `theme` attribute: host design
systems own those choices, and a second look would be a standing support
burden. Headless elements keep their plain token defaults.

**The elements are Web Components with no framework.** A custom element
works in Vue, React and plain HTML alike, and a framework wrapper is a thin
hook over the controller.

**Arrow keys follow reading direction.** In a right-to-left deck the left
arrow moves forward, as horizontal navigation does in a right-to-left
interface. Page keys and Space do not mirror.

**The slide counter is isolated left to right.** In a right-to-left context
the neutral slash reorders `3 / 4` into `4 / 3`.

**A paused or static shot shows every annotation, as print does.** Only a
playing slide reveals them on cue.

## Rendering

**A paginated flow has one width and each page has its parent's height.** A
flow's text-holding parents, every one its parent rules can select, must leave
the same text width because the galley breaks its lines once; print and IDML import refuse a mismatch.
Pagination selects and carries each page's parent, whose text height determines
that page's capacity, while the galley caps images at the shortest of the
flow's parent text areas so they can fit on every page that holds the flow. Copyfit, fill and measured
properties run before pagination selects a page's parent, so a templated holder is
staged at the least text width and least text height across the parents its rules
can select, the one area that holds on every page it may land on.

**Rendered PDFs are composed from top-level documents.** `printableDeck` and
`printablePages` are frame-based documents for a browser to show and print.
Their print bridge lifts the computed root or propagated body background onto
a full-page layer because Chromium does not paint a sandboxed frame's canvas
background. The renderer renders each slide or page at top level and places it
with the same geometry functions so PDF composition remains independent of the
browser print document.

**Bleed is root padding on a page with no browser margin.** Chromium paints
no background in its page margins and clips content placed there, so a margin
cannot hold bleed. The PDF page is printed at the bleed box, and the trim and
bleed boxes and the crop marks are added afterwards. Padding insets only the
first paper, so a page with bleed or marks is one printed piece, and content
that needs a second paper is refused.

**Every printed page and piece gets an exact origin-zero paper box.**
Chromium snaps paper dimensions to its own grid regardless of the unit it is
given, so the renderer moves page content and link annotations with the box to
keep the top edge fixed. The origin stays at zero because PDF embedders such as
pdf-lib ignore a MediaBox origin. The press path corrects the printed bleed box
the same way before it counts papers and draws its own exact boxes, and each
imposition piece is corrected to the paper it was printed at before it is
embedded. A browser page more than 2 points from the requested paper is refused
rather than treated as rounding.

**Flowing printed pages are composed inside the page document.** The library
ships zero-specificity safe fragmentation rules by default, keeping table rows,
figures and images whole and a heading with what follows; author or host CSS
overrides them, and `fragmentation: 'none'` removes them. Printed pages go
through the same composer as a paginated book: the flow is poured into a galley
at the text-area width, its line boxes are measured, and the pure planner in
`@segnavia/layout` chooses every break. Each block's computed `break-inside`,
`break-before`, `break-after`, orphans and widows become keeps and forced breaks;
tables record avoided row groups as line runs so they break between rows
in that plan, because Chromium print does not honor them. Each planned page
then holds windowed clones of the galley on an exact paper, with the parent page
selected for its role. In print those clones take `break-before`,
`break-after` and `break-inside` of `auto`, because the plan already made every
break and Chromium would otherwise fragment a clone again and push its content
below the clip. For the same reason each window, repeated table header and
page note is size-contained: Chromium fragments by layout boxes, and a clone
whose content lays out taller than it paints would otherwise be split at a
sheet edge, its rest printed on the next sheet behind the clip. Head and foot motifs are expanded by the host first, and the nonce-bound
composer fills their formatted printed-page number and total. Post-print PDF
stamping is not used for flowing pages because a browser print cannot perform
the same read-back and stamping pass.

**Rendering is offline by construction.** Everything a document shows
arrives inside it.

**A grown page is measured with the viewport collapsed.** A document is
never shorter than its viewport.

## Voice

**Synthesis is cached by content.** The cache key is provider, voice, text and,
when given, the per-synthesis voice settings, so audio voiced under other
settings is not reused. Editing one slide re-voices that slide only, and
playback is deterministic. A provider's identity includes its model and its
pronunciation dictionaries, so changing either re-voices every slide it
touches.

**A host owns one pronunciation lexicon, independent of the voice engine.**
The lexicon is published as a native dictionary where the engine supports
one, with longer terms published first, and can be archived when retired.
Refusals preserve the engine's status and reason. Otherwise a provider
respells the script before synthesis. Captions
keep the script's spelling: when the engine's aligned word count matches the
script, each word takes the script's text and keeps its timing.

**IPA is inline for preview and a dictionary rule for production.** A provider
declares the inline IPA form its model reads. The lexicon wrapper uses that
form to let a host hear an IPA entry before publishing, while the published
pronunciation dictionary remains the production reading. This avoids creating
and archiving a provider dictionary for every preview.

**Synthesis cancellation crosses provider wrappers.** Narration forwards the
host's abort signal and checks it after synthesis, before writing cached audio
or timings. `alignedProvider` forwards the signal to synthesis only because its
alignment seam takes no options.

**An aligner that loses a word is refused.** One missing word would shift
every cue after it.

**Live speech is for drafts.** Browser voices sound robotic and their timing
varies by engine. A deck that ships uses recorded narration.

## Stack

**Press color uses the library's own engine.** The library takes no color
engine dependency because the available packages are either unmaintained or
large and copyleft, while this library needs only three conversions. Its black
point steps are translated from LittleCMS under the MIT license. LittleCMS is a
vendored test fixture, with its license, that the tests compare against. It is
never a dependency and is never shipped.

**Bun workspaces, TypeScript, Zod 4, Biome, `playwright-core`.** These match
multiple hosts. `playwright-core` runs under Bun in one host's production and
in this repository's demo. Another host runs Node, so capture and render must
also be proven under Node.

**Zod schemas are the source of the JSON Schema.** A PHP host reads the
generated schema; it cannot import TypeScript types.

**htmlparser2 parses HTML.** It is what one host's format package already
uses, and it runs in both runtimes.

**The library has no Remotion dependency.** Remotion's Player can play a
composition live, but a company of more than three people embedding it in a
product needs the paid automation license. The player here is a few hundred
lines over an audio clock, which is all the job needs.

**The license is MIT and the repository is public.**
