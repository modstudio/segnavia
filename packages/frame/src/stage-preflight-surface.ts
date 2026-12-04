import { type DeviceShotDevice, deviceShotFallbacks, type PreflightEntry, type Slide } from '@segnavia/format'
import type { DeckState, ResolvedContent } from './controller.ts'
import { deckFolioAt, deckFolios } from './deck-folios.ts'
import { surfacePreflightFor } from './surface-preflight.ts'

interface ResolvedDeviceShots {
  deck: NonNullable<DeckState['deck']>
  content: Map<string, Extract<ResolvedContent, { kind: 'shot' }>>
}

const resolvedShots = new WeakMap<EventTarget, ResolvedDeviceShots>()
const DEVICE_SHOT_DEVICES: readonly DeviceShotDevice[] = ['tablet', 'phone']

function issue(slide: Slide, device: (typeof DEVICE_SHOT_DEVICES)[number]): PreflightEntry {
  return {
    check: 'device-shot',
    subject: `${slide.id}:${device}`,
    message: `Slide "${slide.id}" has no ${device} shot and uses its fitted desktop shot; add a ${device} shot to clear this issue.`,
  }
}

function addIssue(entries: Map<string, PreflightEntry[]>, slide: Slide, device: DeviceShotDevice): void {
  entries.set(slide.id, [...(entries.get(slide.id) ?? []), issue(slide, device)])
}

function deviceShotEntries(deck: NonNullable<DeckState['deck']>, resolved: ReadonlyMap<string, Extract<ResolvedContent, { kind: 'shot' }>>) {
  const entries = new Map<string, PreflightEntry[]>()
  const fallbacks = deviceShotFallbacks(deck).fallbacks
  for (const device of DEVICE_SHOT_DEVICES) {
    for (const reference of fallbacks[device]) {
      const slide = deck.slides[reference.index]
      if (slide) addIssue(entries, slide, device)
    }
  }
  for (const slide of deck.slides) {
    if (!('kind' in slide.content) || slide.content.kind !== 'shot-ref') continue
    const content = resolved.get(slide.id)
    if (!content) continue
    for (const device of DEVICE_SHOT_DEVICES) if (!content.deviceShots?.[device]) addIssue(entries, slide, device)
  }
  return entries
}

export function setStagePreflightSurface(
  target: EventTarget,
  deck: NonNullable<DeckState['deck']>,
  slide: Slide | null,
  content: ResolvedContent | null,
): void {
  const folios = deckFolios(deck)
  const coordinator = surfacePreflightFor(target)
  coordinator.setSurface(
    deck.slides.map((slide, index) => ({ key: slide.id, folio: deckFolioAt(folios, index).text })),
    'slide',
    true,
  )
  let known = resolvedShots.get(target)
  if (!known || known.deck !== deck) {
    known = { deck, content: new Map() }
    resolvedShots.set(target, known)
  }
  if (slide && content?.kind === 'shot' && 'kind' in slide.content && slide.content.kind === 'shot-ref') known.content.set(slide.id, content)
  coordinator.setEntries(deviceShotEntries(deck, known.content))
}
