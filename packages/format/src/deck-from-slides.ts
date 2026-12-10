import type { Slide } from './deck.ts'
import type { DocumentInput, Document as DocumentValue } from './document.ts'
import { Document } from './document.ts'
import { deckFromDocument } from './document-lowering.ts'

type SlideFields = Omit<Slide, 'content'>
type ShotContent = Extract<Slide['content'], { kind: 'shot' }>

export type SlideRow = SlideFields & ({ kind: 'html'; html: string } | ShotContent)

export type DeckFromSlidesOptions = Pick<
  DocumentInput,
  'id' | 'title' | 'size' | 'layout' | 'fit' | 'frame' | 'transition' | 'playback' | 'captions' | 'readingSpeed' | 'style'
> & {
  settings?: DocumentInput['settings'] | undefined
  data?: DocumentInput['data'] | undefined
  omitNotes?: boolean | undefined
}

function slideFromRow(row: SlideRow, omitNotes: boolean) {
  if (row.kind === 'html') {
    const { kind, html, notes, ...slide } = row
    return { ...slide, ...(!omitNotes && notes !== undefined ? { notes } : {}), content: { kind, html } }
  }

  const { kind, src, shot, deviceShots, fit, frame, notes, ...slide } = row
  return {
    ...slide,
    ...(!omitNotes && notes !== undefined ? { notes } : {}),
    content: {
      kind,
      src,
      shot,
      ...(deviceShots !== undefined ? { deviceShots } : {}),
      ...(fit !== undefined ? { fit } : {}),
      ...(frame !== undefined ? { frame } : {}),
    },
  }
}

export function deckFromSlides(rows: SlideRow[], options: DeckFromSlidesOptions): DocumentValue {
  const {
    omitNotes = false,
    id,
    title,
    size,
    layout,
    fit,
    frame,
    transition,
    playback,
    captions,
    readingSpeed,
    settings,
    style,
    data,
  } = options
  const slides = rows.map((row) => slideFromRow(row, omitNotes))
  const document = Document.parse({
    type: 'document',
    kind: 'deck',
    ...(id !== undefined ? { id } : {}),
    title,
    size,
    layout,
    fit,
    frame,
    transition,
    playback,
    captions,
    readingSpeed,
    settings,
    style,
    data,
    children: slides.map((slide) => ({ type: 'slide' as const, ...slide })),
  })
  // Refuse a constructed Document that the current deck pipeline cannot play.
  deckFromDocument(document)
  return document
}
