// The styled text components: the spoken line and the speaker notes.
//
//   <segnavia-caption for="stage">   the narration, each word lit as it is spoken
//   <segnavia-notes for="stage">     the current slide's notes
//
// Both read in their text's own direction and language, whatever the page
// around them, and set data-empty when the slide has nothing to show.

import { resolveDirection, splitWords } from '@segnavia/format'
import { captionHasContent } from './caption-visibility.ts'
import { SegnaviaDeckControl } from './control.ts'
import type { DeckState } from './controller.ts'
import { TOKENS_CSS } from './controls-style.ts'

export class SegnaviaCaption extends SegnaviaDeckControl {
  private slide = -1
  protected styles() {
    return `${TOKENS_CSS}:host{display:block;font-size:var(--segnavia-caption-size,clamp(15px,1.5vw + 8px,20px));line-height:1.5;--_caption-padding-inline:0px}
      p{margin:0;unicode-bidi:plaintext}
      .line{box-decoration-break:clone;padding-inline:var(--_caption-padding-inline)}
      .line:empty{display:none}
      `
  }
  protected markup() {
    return '<p part="caption"><span class="line" part="caption-line"></span></p>'
  }
  // Words are laid out once per slide and only their classes change as they
  // are spoken, so the line never reflows under the reader.
  protected renderDeck(state: DeckState) {
    const line = this.root.querySelector('p') as HTMLParagraphElement
    const box = line.querySelector('.line') as HTMLSpanElement
    const narration = state.slide?.narration
    const hidden = !captionHasContent(state)
    this.toggleAttribute('data-empty', hidden)
    if (hidden) {
      box.replaceChildren()
      this.slide = -1
      return
    }
    if (this.slide !== state.index) {
      this.slide = state.index
      box.replaceChildren()
      if (narration) {
        line.dir = resolveDirection(narration.dir, narration.lang ?? state.deck?.lang, narration.text)
        line.lang = narration.lang ?? state.deck?.lang ?? ''
        for (const word of splitWords(narration.text)) {
          const span = document.createElement('span')
          span.textContent = word
          box.append(span, ' ')
        }
      }
    }
    const wordParts = {
      current: 'word word-current',
      spoken: 'word word-spoken',
    } as const
    box.querySelectorAll(':scope > span').forEach((span, index) => {
      const mark = index === state.word ? 'current' : state.word !== null && index < state.word ? 'spoken' : null
      span.className = mark ? `word-${mark}` : ''
      span.setAttribute('part', mark ? wordParts[mark] : 'word')
    })
  }
}

export class SegnaviaNotes extends SegnaviaDeckControl {
  protected styles() {
    return `${TOKENS_CSS}:host{display:block}
      h2{margin:0 0 8px}
      p{margin:0;white-space:pre-wrap;unicode-bidi:plaintext}`
  }
  protected markup() {
    return '<h2 part="heading"></h2><p part="notes" dir="auto"></p>'
  }
  protected renderDeck(state: DeckState) {
    const notes = state.slide?.notes ?? ''
    this.toggleAttribute('data-empty', !notes)
    ;(this.root.querySelector('h2') as HTMLElement).textContent = this.labels.notes
    const text = this.root.querySelector('p') as HTMLParagraphElement
    text.textContent = notes
    text.lang = state.deck?.lang ?? ''
  }
}
