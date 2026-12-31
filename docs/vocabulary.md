# Vocabulary

The API uses these words and no others for these things. They were chosen to
read the same in every host, and to avoid words a host already uses for
something else.

| Term | Meaning |
|---|---|
| **Page** | A body of HTML or markdown at any size, designed for viewing on screen: a flowing width, a fixed width and height, or an exact width that grows with its content. |
| **Page body** | A page's rendered HTML and, when authored as markdown, that markdown source beside it. Markdown is a body format, not a type: the asset types remain page, deck, book and board. |
| **Condition** | A declared name that marks optional HTML or document nodes. Marked content is present when any of its named conditions is on. |
| **Edition** | A named selection of conditions that are on for one rendering of a Document. |
| **Record body** | The one flow owned by a record. It is the record's HTML when no template is present, or is inserted into the template's `data-record-body` element before record values bind. |
| **Body point** | The single element marked `data-record-body` in a record template. It receives that record's body flow before record values bind. |
| **HTML profile** | A positive description of the blocks, marks, link schemes, alignments, directions and merge-field atoms one host stores in an HTML fragment. The server cleaner and visual editor read the same profile. It may narrow the sanitizer's safe content but can never admit what the sanitizer refuses. |
| **Atom** | A host-defined inline token such as `{{first_name}}` that the HTML editor treats as one non-editable unit. A mark wraps the whole atom or none of it, and the host may draw it without changing its stored token text. |
| **Page geometry** | A named paper, orientation, margins and columns declared in `style.pageGeometries`. A book or printed section names one to print on that paper; without one a book uses its `page` and a printed section uses the document's `print` paper. Press fields such as bleed stay document-wide. |
| **Flowing width** | A page width that grows with its content: `full` follows the viewer, `standard` caps and centers at 1024 CSS pixels, `wide` caps and centers at 1440 CSS pixels, and a number is an exact width. Named caps reflow below their measure. A host may override the two named measures. Legacy `fluid` page data reads as `full`. |
| **Cover** | A page with scripts refused and no bleed, safe area or marks, designed to represent an asset at thumbnail size. Its sheet follows its print setting and defaults to 160 × 100 mm when that setting is absent. |
| **Designed cover** | An optional custom cover supplied by a host for an asset. A host-kept picture of that cover is preferred, followed by drawing its page live in a script-refusing frame; when the cover is absent, the asset keeps its existing cover or thumbnail behavior unchanged. |
| **Bounded** | A `full` `<segnavia-page>` with `bounded` takes the box the host sizes and scrolls inside its own frame. Fixed and measured pages ignore it. Composed papers take the shown column's height once the frame reports it, and keep the host-sized box before that report, after a compose failure, or when `bounded` is set. |
| **Print** | The press geometry of every printable Document. Bleed, safe area and marks apply to pages, printed pages, deck slides, deck notes sheets and book pages. Paper, orientation and margin apply only when the kind's trim is a paper; a deck's trim is its slide and a book's trim is `page.paper`. |
| **Named paper** | A trim preset: `letter`, `legal`, `tabloid`, `a0`–`a6`, `dl`, `half-letter`, `business-card-us`, `business-card-eu`, `business-card-square-us`, `business-card-slim-us`, `postcard-4x6`, `postcard-5x7`, `postcard-6x9`, `postcard-6x11`, `card-square-4in`, `rack-card-4x9`, `rack-card-3.5x8.5`, `poster-12x18`, `poster-16x20`, `poster-18x24` or `poster-24x36`. Names carry a size or region because printers use “standard”, “large” and “euro” for different sizes. |
| **Trim** | The finished size of a printed piece after cutting: a page's paper, a book's `page.paper`, a deck's slide size or a notes sheet's `notesPaper`. |
| **Bleed** | The distance a page's background continues past the trim, so a cut that drifts leaves no white edge. |
| **Safe area** | The distance inside the trim that text keeps clear of. |
| **Marks** | Crop marks drawn outside the bleed, showing where to cut. |
| **Imposition** | How many pages are placed on one paper: the paper, a grid of cells, how the cells fill, and whether there are two sides. Every piece shares one bleed and safe area because the paper has one cutting plan. A label template is an imposition. |
| **Imposed area** | The bounds of every cell on one physical side of an imposition. Its PDF trim box is the union of the cells' trim, and its bleed box is the union of their realized bleed. |
| **Cell** | One place in an imposition's grid. It holds one page, shown at the cell's size. |
| **Side** | The front or the back of a paper. The back is flipped on the long or the short edge. |
| **Panel** | A cell of a folded piece, between two folds or a fold and an edge. |
| **Imposition fit** | How a fixed page is shown in a cell of another shape: `contain` shows all of it, `cover` fills the cell and crops. |
| **Counter-scale** | A solved PDF print scale that cancels Chromium's overflow shrink. It is found from the content extent at narrower layout widths and capped at Chromium's measured maximum shrink of 1.5. |
| **Stage fit** | Which space a stage fits its slide into: `box` uses the stage's own box, while `viewport` uses the available window after reserved room. |
| **Fit (slide)** | How image or shot content occupies its slide: `contain` shows the whole image, `cover` fills and crops, `width` fills the width from the top, and `focus` adjusts a covering crop until every annotation is visible. A slide fit overrides the deck fit. |
| **Layout (deck)** | How screen slide canvases are sized: `fixed` lays them out at the deck size and scales them, while `responsive` lays them out at the stage's real box size without scaling. Rail thumbnails, standalone thumbnails and print remain fixed at the deck size. |
| **Frame (slide)** | An inset card treatment for image or shot content that does not cover its slide, with rounded corners and a shadow. A slide frame setting overrides the deck frame setting. |
| **Press profile** | The CMYK or greyscale ICC profile of the press a piece is printed on. The host supplies it. A PDF render writes the matching CMYK or DeviceGray destination and embeds the profile as its output intent. Supplied images stay in RGB for CMYK and are converted through a greyscale profile for DeviceGray. |
| **Proof** | An image of a page as it will look in the press's inks. A guide, not a contract proof. |
| **Slide** | A page whose canvas follows the deck's layout: the deck size under `fixed`, or the stage's box under `responsive`. Print, rail thumbnails and standalone thumbnails always use the deck size. A slide has an optional non-empty `title`. The default English labels include it in the rail and track accessible names without drawing visible title text, and a host `labels.slide` function receives it as a third argument. It may also have optional notes and narration. A narrated slide may pause for `beforeMs` and `afterMs`; an unnarrated slide may have `holdMs`. Each playback timing is 0–600000 milliseconds. An optional nonnegative `printAtMs` chooses the frozen animation time used for printing; it defaults to 0. Its content is HTML, a host-served URL, a shot, a shot named by reference, an image, or placed media. |
| **Deck** | An ordered set of slides on one canvas size (`DECK_SIZE`, 1280×720, unless set), with optional `playback` (`segmented` or `continuous`: both play through the deck, and differ only in whether the track draws a segment per slide or one seek bar), caption policy (`on`, `off` or `viewer`) and text-narration `readingSpeed` in words per minute. `step`, the earlier playback name, still parses as `segmented`; an absent reading speed means 180 words per minute. |
| **Board** | An asset that places referenced decks, pages, papers, books, media and shots on an unbounded surface, alongside text labels and titled sections. Its item order is its print and auto-arrange order; each item keeps a free position and width while its height follows the intrinsic shape supplied by the host. A host may mark an item `withheld` from this viewer or `gone` while it remains on the board; the board shows only the supplied label or kind and may use a supplied true size. |
| **Board list** | `<segnavia-board-list>`: a headless, searchable list of a board's items, grouped by section, that reveals its selected item or section on the board. An unavailable item contributes only its supplied label, never its host name or resolved title. |
| **Book** | A long document made of optional front matter and one or more chapters, in continuous or paginated mode. |
| **Chapter** | A titled part of a book, with HTML and an optional replacement title for its running head. |
| **Front matter** | The optional entries before a book's chapters. Each is either an authored section with optional title and contents opt-out, or the generated contents entry. |
| **Contents entry** | A front-matter entry that places the generated table of contents at that position; it may have a title but has no authored HTML. |
| **Book page** | The trim, orientation and mirrored margins used by a paginated book. With `rectoOpenings`, each chapter that starts a page, and body page 1, opens on an odd-page recto: right-hand in a left-to-right book and left-hand in a right-to-left book. |
| **Number system** | The Arabic, lower- or upper-case Roman, or Hebrew system used for book page numbers and note markers. |
| **Note marker** | The number system, repeating symbol sequence or fixed unnumbered mark that identifies every note in one series. |
| **Untimed slide** | A slide with neither narration nor `holdMs`. Playback stops there until Play advances. |
| **Timed slide** | A narrated slide or an unnarrated slide with `holdMs`. Its clock advances to the next slide when it ends. |
| **Deck timeline** | Each slide's deck-wide start and duration plus the timed total. Untimed slides are marked and add zero to the total. |
| **Narration** | A slide's timed text. A text narration carries only its text and optional cues, language and direction; its word timings come from the deck reading speed. A voiced narration carries words, duration, optional audio and voice, and may be live, meaning the browser speaks it and learns the timings as it goes. An absent `kind` means voiced. |
| **Cue** | An annotation shown from a spoken word until the slide ends, or until a later word. |
| **Shot** | A captured screen of a real app: a clean image, optionally an annotated rendition, and the annotations measured on that same image. |
| **Annotation** | A ring, numbered badge or labeled arrow, measured on one element at capture time, in the shot's CSS pixels. |
| **Published shot** | What a host serves at a shot's permanent address: one version's image and its geometry together, so they never disagree. |
| **Flow** | A host's scripted path through its app, in named steps, taking shots. |
| **Host** | An app that uses the library, through the seams the library declares. |
| **Frame** | The sandboxed iframe that shows a page's or a slide's HTML. |
| **Followed link** | A link a reader clicked in a frame, reported to a host that sets `followLinks` instead of opened. The host decides what following it means. |
| **Web page document** | A page built as a complete HTML document that a host serves at its own public address, with a head, no frame and no scripts. Its policy header keeps it sandboxed. |
| **Sharing image** | The picture a link preview shows for a web page document, with its alternative text. |
| **Controller** | `DeckController`: the headless deck. It holds slide and deck time, playing state, word, annotations, progress, direction, playback mode, mute and caption visibility, and answers keys. It renders nothing. |
| **Stage** | `<segnavia-stage>`: shows the controller's current slide, scaled to fit, and brings no appearance of its own. |
| **Paper** | `<segnavia-paper>`: shows one paper of imposed pages, scaled to fit, and brings no appearance of its own. |
| **Styled component** | One behavior-and-geometry control (`<segnavia-play>`, `-step`, `-track`, `-counter`, `-time`, `-mute`, `-captions`, `-caption`, `-notes`, `-fullscreen`) whose appearance belongs to the host through documented parts and state. It finds its deck by `for`, by its `controller` property, or from the nearest ancestor that has one. Fullscreen presents in-window by default and offers native browser fullscreen through `mode="native"`. |
| **Player** | `<segnavia-player>`: an appearance-free layout of the styled components around a stage. The host supplies the same look through parts and `playerCss` for captioned video. |
| **Reading direction** | The deck's direction, from its `dir`, else its `lang`, else its title's first strong letter. Paging keys and the player follow it. |
| **Bridge** | The small script of the library's own that runs inside every frame. It relays paging keys, reports height and signals when the frame is painted. Only where author scripts are refused, it answers a selection request from its parent. |
| **Bindings** | `data-<prefix>-*` attributes that fill a page from data with no script. The prefix is the host's. |
| **Slot** | A declared dotted binding path on a reusable page or deck. Slot HTML uses the fixed `slot` binding prefix; its declaration gives the host a label, type, required flag and optional placeholder. |
| **Fill** | One named set of slot values applied before a viewer, thumbnail or print frame is built. Image values may name a host-resolved asset. |
| **As-of** | What calendar day a document's data is for: a fixed date, the current day at the moment it is shown, or a named anchor the host resolves. An absent as-of means the current day. Its zone comes from the stored value, then the host, then UTC. Its moment is written only when the host supplies one, as ISO 8601 local time with the zone's offset and milliseconds only when they are nonzero. |
| **Calendar date** | A real Gregorian date written `YYYY-MM-DD`, interpreted in a stated zone rather than as a bare instant. |
| **Zone** | A time-zone name accepted by `Intl.DateTimeFormat`. It determines the calendar date of an as-of moment and never defaults from the machine. |
| **Motif** | Reusable designed HTML and CSS that a host supplies by key and a page places in its own markup. It may declare fields, fonts and language versions. |
| **App font** | A face the host ships, named by the host (`serif`). Page and motif CSS write `var(--segnavia-font-<name>)` and never spell the family. The library defines that property from the host's `FontSource`. |
| **Local font** | A face installed on the author's machine, named by its family with an app-font fallback. The page's named faces may be sent with one server render as JSON-safe base64; they are never kept, cached, logged or served. A viewer without the face sees the fallback and is told, never blocked. The notice is the host's chrome and is never printed into the page or the PDF. |
| **Brand** | A host-kept `StyleSheet`, including its logo, that a document names by `brand` and the host resolves through `BrandSource`. It is layered under the document's own style and is never stored in the document. A board's brand is the default for each item that names none. |
| **Color pair** | A text color and the background it is read on, both named from the color tokens and listed at `tokens.colorPairs`. The host chooses them. |
| **Contrast ratio** | The WCAG 2.2 SC 1.4.3 ratio of a color pair, from 1 to 21. Body text passes at 4.5 and large text at 3. A translucent background has none. |
| **Logo** | A brand's primary image and optional flat map of host-named versions, such as mono, reversed, mark, stacked and wordmark. `data-motif="segnavia:logo"` draws the merged brand or document logo, and `data-motif-version` selects a version. |
| **Font manifest** | The fonts a document declares, at `style.fonts`, keyed by font name: an app font with the faces it is set in (a weight or an inclusive weight range, style, Unicode range, and `script: 'hebrew'` for a Hebrew face), or a local font with its app-font fallback. |
| **Font failure** | The font, family, and weight, style and range that supplied faces leave uncovered. `unsupplied` means no supplied face covers the region; `unloaded` means the frame did not establish coverage. It is reported and composition continues at the fallback. |
| **Motif placement** | An element with `data-motif` and optional motif field attributes. Expansion keeps the element and replaces its children with the chosen motif version. |
| **Placement** | One asset placed in another, naming the placed asset and the settings belonging to this use. |
| **Placeholder** | The plain bordered image drawn when a placed asset is invalid, missing, refused or fails to resolve. |
| **Imposition placement** | The physical position where one page lands on a printing paper. |
| **Motif version** | One rendition of a motif, keyed by values of its choice fields and chosen by most-specific match. |
| **Parent page** | Named inherited print geometry and named furniture regions on any logical page edge, chosen for each page by the first matching parent rule. Parent-page `data-segnavia-region` boxes are distinct from template `data-region` content targets. |
| **Printed page** | One physical page produced by fragmenting a flowing page; it has a side, parent page, formatted number and total. |

A host may model a full logo grid without imposing separate form and color axes:

```json
{
  "logo": {
    "src": "https://assets.example/primary.svg",
    "alt": "Example",
    "versions": {
      "mono": { "src": "https://assets.example/mono.svg" },
      "reversed": { "src": "https://assets.example/reversed.svg" },
      "mark": { "src": "https://assets.example/mark.svg" },
      "mark-mono": { "src": "https://assets.example/mark-mono.svg" },
      "mark-reversed": { "src": "https://assets.example/mark-reversed.svg" },
      "stacked": { "src": "https://assets.example/stacked.svg" },
      "wordmark": { "src": "https://assets.example/wordmark.svg" }
    }
  }
}
```

## Words the API avoids

| Avoided | Why |
|---|---|
| document, doc | Most apps already use it, and in one host it is the kernel record. |
| sheet, outside `limits.sheets` | One host's design system uses it for the side-panel component. The `limits.sheets` field counts PDF pages; a two-sided paper counts as two. |
| surface | One host uses it for which app you are in. |
| tutorial, video | A deck that plays is still a deck. A tutorial is not a separate thing. |
| paper, as a property of a page | A `Page` has no paper; paper belongs only to its print setting. A paginated `Book` names its trim on its book page. |
