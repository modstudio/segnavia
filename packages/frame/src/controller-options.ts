import { type Deck, type DeviceShotDevice, type PublishedShot, parsePlayback, type Slide, type SlideContent } from '@segnavia/format'
import type { ControllerOptions, DeckState, ResolvedContent } from './controller-types.ts'

export type PlayerOptions = Pick<ControllerOptions, 'playback' | 'captions' | 'seek'>
// Seek is set by the host, not by an attribute.
export type PlayerAttributeOptions = Pick<ControllerOptions, 'playback' | 'captions'>

export function playerAttributeOptions(player: HTMLElement): PlayerAttributeOptions {
  const playback = player.getAttribute('playback')
  const captions = player.getAttribute('captions')
  return {
    playback: parsePlayback(playback),
    captions: captions === 'on' || captions === 'off' || captions === 'viewer' ? captions : undefined,
  }
}

export function captionsPolicy(deck: Deck | null, options: PlayerOptions): 'on' | 'off' | 'viewer' {
  return options.captions ?? deck?.captions ?? 'viewer'
}

export function playerOptionState(
  deck: Deck,
  captionsVisible: boolean,
  options: PlayerOptions,
): Pick<DeckState, 'playback' | 'captionsVisible' | 'seek'> {
  const captions = captionsPolicy(deck, options)
  return {
    playback: options.playback ?? deck.playback ?? 'segmented',
    captionsVisible: captions === 'on' ? true : captions === 'off' ? false : captionsVisible,
    seek: options.seek ?? 'free',
  }
}

type ResolvedShot = Extract<ResolvedContent, { kind: 'shot' }>
type ShotReference = Extract<SlideContent, { kind: 'shot-ref' }>

export function referenceOverrides(content: ResolvedShot, reference: ShotReference): ResolvedShot {
  return {
    ...content,
    ...(reference.fit ? { fit: reference.fit } : {}),
    ...(reference.frame !== undefined ? { frame: reference.frame } : {}),
  }
}

export function assertPublishedShotAnnotations(slide: Slide, published: PublishedShot): void {
  const expected = published.shot.annotations.length
  for (const [device, value] of Object.entries(published.deviceShots ?? {}) as [
    DeviceShotDevice,
    NonNullable<PublishedShot['deviceShots']>[DeviceShotDevice],
  ][]) {
    const actual = value?.shot.annotations.length
    if (actual === undefined || actual === expected) continue
    throw new Error(
      `Slide "${slide.id}" device ${device} has ${actual} annotations, but its desktop shot has ${expected}; recapture the ${device} shot with ${expected} annotations or remove it to use the desktop fallback to clear this refusal.`,
    )
  }
}

export function resolvedPublishedShot(href: string, published: PublishedShot, reference: ShotReference): ResolvedShot {
  const deviceShots = Object.fromEntries(
    Object.entries(published.deviceShots ?? {}).map(([device, value]) => [
      device,
      value ? { ...value, src: new URL(value.src, href).href } : value,
    ]),
  ) as PublishedShot['deviceShots']
  return referenceOverrides(
    {
      kind: 'shot',
      src: new URL(published.src, href).href,
      shot: published.shot,
      ...(published.deviceShots ? { deviceShots } : {}),
    },
    reference,
  )
}
