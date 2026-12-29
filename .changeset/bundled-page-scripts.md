---
"@segnavia/format": patch
"@segnavia/html": patch
"@segnavia/layout": patch
"@segnavia/frame": patch
"@segnavia/render": patch
---

Previews and prints keep working when a host's build renames segnavia's
functions or splits them over files. The built packages now carry the name and
source of every function a page script is assembled from, so hosts need no
`keepNames` or single-chunk settings. This adds about 350 KB to a minified host
bundle before compression. A page script that fails with a script error now says
which part failed, such as `page composer: x is not defined`.
