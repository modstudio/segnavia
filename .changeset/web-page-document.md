---
"@segnavia/frame": minor
---

`webPageDocument`, from the new server-safe entry `@segnavia/frame/web-page`,
builds a prepared page as a complete web page a host serves at its own public
address, with a head for browsers and link previews, no frame and no scripts.
The host sends the returned `policy` as the Content-Security-Policy header.
