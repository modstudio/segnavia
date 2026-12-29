---
"@segnavia/format": patch
"@segnavia/html": patch
"@segnavia/frame": patch
---

An edition can keep a conditional passage and mark it, with `marked`: the
passage carries `data-segnavia-marked`, and a condition's optional `label` is
stamped as `data-segnavia-label` for the host's style to show.
`data-segnavia-condition-except` leaves a passage out when a condition is on.
A composed justified paragraph also keeps italics and other inline formatting
on every line.
