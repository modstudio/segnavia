import { type Deck, fingerprintValue, type OriginApproval } from '@segnavia/format'
import { originsKey } from './content-value.ts'
import type { DeckController, DeckState } from './controller.ts'
import { dispatchElementError } from './element-error.ts'
import { EMPTY_RESOLVED_FONTS, type FontsOptions, type ResolvedFonts, resolveFonts } from './page-fonts.ts'
import { stageFontFailures } from './stage-font-failures.ts'
import { stageFontsInput } from './stage-font-property.ts'

interface FontResolution {
  fonts: string
  input: FontsOptions | undefined
  origins: string
  generation: number
  controller?: AbortController
  resolved?: ResolvedFonts
  rejected?: Deck
}

const resolutions = new WeakMap<object, FontResolution>()

export function cancelStageFonts(host: object): void {
  resolutions.get(host)?.controller?.abort()
  resolutions.delete(host)
}

export function stageFonts(
  host: object,
  deck: Deck,
  input: FontsOptions | undefined,
  origins: Iterable<OriginApproval> | undefined,
  current: () => boolean,
  ready: (resolved: ResolvedFonts) => void,
  failed: (error: unknown) => void,
): ResolvedFonts | undefined {
  const fonts = fingerprintValue(deck.style?.fonts)
  const originKey = originsKey(origins)
  let state = resolutions.get(host)
  if (state?.fonts === fonts && state.input === input && state.origins === originKey && (!state.rejected || state.rejected === deck))
    return state.resolved
  state?.controller?.abort()
  state = { fonts, input, origins: originKey, generation: (state?.generation ?? 0) + 1 }
  resolutions.set(host, state)
  if (!input) {
    state.resolved = EMPTY_RESOLVED_FONTS
    return state.resolved
  }
  const controller = new AbortController()
  state.controller = controller
  const generation = state.generation
  void resolveFonts(deck.style?.fonts, { ...input, origins, signal: controller.signal }).then(
    (resolved) => {
      const latest = resolutions.get(host)
      if (controller.signal.aborted || latest !== state || latest.generation !== generation) return
      latest.resolved = resolved
      latest.controller = undefined
      if (!current()) return
      ready(resolved)
    },
    (error) => {
      const latest = resolutions.get(host)
      if (controller.signal.aborted || latest !== state || latest.generation !== generation) return
      latest.controller = undefined
      if (!current()) {
        resolutions.delete(host)
        return
      }
      latest.resolved = EMPTY_RESOLVED_FONTS
      latest.rejected = deck
      failed(error)
      ready(EMPTY_RESOLVED_FONTS)
    },
  )
  return undefined
}

export function resolvedStageFonts(
  host: object & EventTarget,
  deck: Deck,
  input: FontsOptions | undefined,
  origins: Iterable<OriginApproval> | undefined,
  current: () => boolean,
  ready: () => void,
  failed: (error: unknown) => void,
): ResolvedFonts | undefined {
  const failures = stageFontFailures(host)
  failures.begin(deck)
  const resolved = stageFonts(
    host,
    deck,
    input,
    origins,
    current,
    (resolved) => {
      failures.report(host, resolved.failures)
      ready()
    },
    failed,
  )
  if (resolved) failures.report(host, resolved.failures)
  return resolved
}

interface StageFontHost extends HTMLElement {
  controller: DeckController | null
  fonts: FontsOptions | undefined
  origins: Iterable<OriginApproval>
}

export function stageFontsForUpdate(stage: StageFontHost, deck: Deck, update: (state: DeckState) => void): ResolvedFonts | undefined {
  return resolvedStageFonts(
    stage,
    deck,
    stageFontsInput(stage) ?? stage.controller?.fonts,
    stage.origins,
    () => stage.isConnected,
    () => {
      const attached = stage.controller
      if (attached) update(attached.state)
    },
    (error) => dispatchElementError(stage, error),
  )
}
