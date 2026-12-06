---
'@segnavia/render': minor
'@segnavia/format': minor
---

Apply CSS, fonts, as-of values, placements, and slot fills to deck videos,
refuse options that have no video meaning, and include every resolved picture
input in a stable video basis. `assetBudget` is refused, because the video sets its own asset budget, and `fontLoad.report` now receives font failures from the
video. Image slides and URL slides without the bridge no longer hang while
waiting for an authoring frame that never reports ready.
