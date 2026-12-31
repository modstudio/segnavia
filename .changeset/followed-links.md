---
"@segnavia/format": patch
"@segnavia/html": minor
"@segnavia/frame": minor
"@segnavia/react": minor
---

A page, book, printed pages, paper, stage, player or board tells its host when
a reader follows a link. Set `followLinks` to a `LinkPolicy`: a click in a frame
that refuses author scripts then keeps the frame on its page, and the element
raises `segnavia-link-follow` with `{ href }`, typed as `LinkFollowDetail`. The
host opens the address, or not. Without the option nothing changes.
`@segnavia/html` exports `linkResolver`, which judges one address against a
`LinkPolicy`, and `openShadowRoots`, which opens closed declarative shadow roots
in HTML. The React components take the same `followLinks` prop and an
`onSegnaviaLinkFollow` handler, and the Vue opt-in types the event.
The drawing versions rise because the frame code they cover changed; drawings
look the same.
