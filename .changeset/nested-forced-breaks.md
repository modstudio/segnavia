---
'@segnavia/format': patch
'@segnavia/frame': patch
---

A paginated flow honors a forced page break on any in-flow block-level element nested inside a flow child, not only on the flow child itself. For example, `.report-page + .report-page { break-before: page }` now starts each report section on a new page when the sections share one wrapper. Inline elements, side notes and absolutely or fixed positioned boxes never break the flow.

Pages can paginate differently, so `IMAGE_DRAWING_VERSION` and `COVER_DRAWING_VERSION` rise to 57. A saved book plan whose page-list start falls on its block's first line now records that start as the block's own break, so replaying such a plan refuses with "the plan's inputs changed" until a new plan is computed.
