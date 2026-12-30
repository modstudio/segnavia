---
'@segnavia/idml': minor
---

Import IDML type on a path as SVG path text on the page where its path sits, instead of a stray chapter. A path the library cannot place or draw is reported as `TextPath:<cause>` and its text keeps flowing; a master page path never flows.
