---
'@segnavia/frame': patch
---

A paginated flow honors a forced page break on any block-level element nested inside a flow child, not only on the flow child itself. For example, `.report-page + .report-page { break-before: page }` now starts each report section on a new page when the sections share one wrapper. Inline elements never break the flow.
