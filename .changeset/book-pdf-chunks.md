---
'@segnavia/render': patch
'@segnavia/frame': patch
'@segnavia/layout': patch
'@segnavia/html': patch
'@segnavia/format': patch
---

`bookPdf(book, { chunks: 'parts' })` renders a large paginated Book in segments. The renderer plans the whole Book once, then prints the front matter, each top-level Part and the end matter in turn, each in its own tab holding only that segment's content. It assembles one PDF whose page count, page labels, outline, Contents and cross-Part page numbers, right-hand Part openings, fonts, links and tag tree match a single `bookPdf` render. A continuous Book, slots, a watermark and a press layout are refused with `chunks`. On a synthetic three-Part Book the chunked peak memory was about a quarter below a single render.
