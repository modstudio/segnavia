import { type Deck, type Device, deviceStageSize, type PublishedShot, type Slide } from '@segnavia/format'
import { resolveControllerDeck } from './controller-deck-resolution.ts'
import { ControllerEdition } from './controller-edition.ts'
import { emitControllerComplete, emitControllerState } from './controller-events.ts'
import { ControllerFrameServing } from './controller-frame-serving.ts'
import { handleControllerKey } from './controller-key.ts'
import { stateForDeckLoad } from './controller-load.ts'
import { controllerUrl, loadControllerUrl } from './controller-load-url.ts'
import { controllerHashIndex, goControllerToSlide, handleControllerHash, prefetchControllerNeighbors, writeControllerHash } from './controller-navigation.ts'
import { captionsPolicy, type PlayerOptions, playerOptionState } from './controller-options.ts'
import { handleControllerPageKey } from './controller-page-key.ts'
import { replacePlacementLifetime, setPlacementOptions } from './controller-placement-options.ts'
import { ControllerPlayback } from './controller-playback.ts'
import { type ContentRefreshResult, refreshControllerContent } from './controller-refresh.ts'
import { resolveFreshContent, takeResolvedContent } from './controller-resolution.ts'
import { type ControllerOptions, type DeckState, initialDeckState, type ResolvedContent } from './controller-types.ts'
import { resetControllerWatched } from './controller-watched-seed.ts'
import { ControllerWindowConnection } from './controller-window.ts'
import { type DeckLoadOptions, reportedDeckLoadOptions } from './deck-load-options.ts'
import { internalDeckLoad } from './deck-load-origin.ts'
import { DeckPlaybackState } from './deck-playback-state.ts'
import { SlideRefusedError } from './deck-refusal.ts'
import { dispatchElementError } from './element-error.ts'
import type { DeckAction } from './keys.ts'
import { navigationError, slideIdAt } from './navigation-error.ts'
import { addNavigationGuard, type NavigationGuardReason, runNavigationGuard } from './navigation-guard.ts'
import { limitNavigation, slideRequest } from './navigation-limit.ts'
import type { PlaybackState } from './playback.ts'
import { hasWindow } from './schedule.ts'
import { deckTimeline, positionAt, slideDurationMs } from './timeline.ts'
import { DEFAULT_VIEWER_SETTINGS, readViewerSettings, writeViewerSettings } from './viewer-settings.ts'

export type { ControllerOptions, DeckState, ResolvedContent, SeekPolicy, WatchedState } from './controller-types.ts'
export type { DeckLoadOptions } from './deck-load-options.ts'
export type { WatchedSeed, WatchedSeedEntry, WatchedSeedSpan } from './watched-seed.ts'
export class DeckController extends ControllerFrameServing {
  declare edition: string | undefined
  private options: ControllerOptions
  private current: DeckState = initialDeckState()
  private exposed = new DeckPlaybackState()
  private playback: ControllerPlayback
  private shows = 0
  private refreshing: Promise<ContentRefreshResult> | null = null
  private shots = new Map<string, Promise<PublishedShot>>()
  private prefetched = new Map<string, Promise<ResolvedContent>>()
  private placementLifetime = new AbortController()
  private lastCue: string | undefined
  private presented: HTMLElement | null = null
  private bodyOverflow = ''
  private windowConnection = new ControllerWindowConnection()
  private completeEmitted = false
  private editions: ControllerEdition
  private settings = { ...DEFAULT_VIEWER_SETTINGS }
  constructor(options: ControllerOptions = {}) {
    super(options.serveFrame, options.forms, options.fonts)
    this.frameServingChanged = () => this.current.deck && this.emit()
    if (options.completeAt !== undefined && (!(options.completeAt > 0) || options.completeAt > 1))
      throw new RangeError(`completeAt ${options.completeAt} is outside the allowed range (0, 1].`)
    this.options = { hash: null, keys: 'stage', seek: 'free', completeAt: 1, ...options }
    this.editions = new ControllerEdition(this.options, (load) => void this.loadDeck(load.input, load.options, false, true).catch(() => {}))
    this.editions.attach(this)
    this.playback = new ControllerPlayback({
      state: () => this.current,
      setState: (state) => {
        this.current = state
      },
      options: () => this.options,
      url: (path) => this.url(path),
      emit: () => this.emit(),
      next: () => this.next(),
      pause: () => this.pause(),
    })
    this.settings = readViewerSettings(this.options.persist !== false)
    this.current = { ...this.current, ...this.settings }
    this.connectWindow()
  }
  get state(): DeckState & PlaybackState {
    return this.exposed.read(this.current)
  }
  get keys(): 'stage' | 'page' {
    return this.options.keys ?? 'stage'
  }
  get captionsPolicy(): 'on' | 'off' | 'viewer' {
    return captionsPolicy(this.current.deck, this.options)
  }
  get device(): Device {
    return this.options.device ?? 'desktop'
  }
  set device(value: Device) {
    if (value === this.device) return
    this.options.device = value
    this.prefetched.clear()
    if (!this.current.slide) return
    void this.refreshContent().then((result) => {
      if (result === 'refreshed' && this.device === value) this.emit()
    })
  }
  setPlayerOptions(options: PlayerOptions) {
    Object.assign(this.options, options)
    const deck = this.current.deck
    if (!deck) return
    this.current = { ...this.current, ...playerOptionState(deck, this.settings.captionsVisible, this.options) }
    this.emit()
  }
  set resolveSlide(resolve: ControllerOptions['resolveSlide']) {
    this.options.resolveSlide = resolve
  }
  set brands(value: ControllerOptions['brands']) {
    this.options.brands = value
  }
  get resolveSlide(): ControllerOptions['resolveSlide'] {
    return this.options.resolveSlide
  }
  addNavigationGuard(guard: (reason: NavigationGuardReason) => void | Promise<void>): () => void {
    return addNavigationGuard(this, guard)
  }
  set placements(value: ControllerOptions['placements']) {
    if (!setPlacementOptions(this.options, value, this.current.deck, this.prefetched)) return
    void this.show(this.current.index).catch((error) => navigationError(this, this.current.playing, this.current.index, error))
  }
  destroy() {
    this.placementLifetime.abort()
    this.stopPresenting()
    this.playback.stopClock()
    this.disconnectWindow()
  }
  connectWindow() {
    this.windowConnection.connect(this.options.hash, this.options.keys, this.onHash, this.onPageKey)
  }
  disconnectWindow() {
    this.windowConnection.disconnect(this.onHash, this.onPageKey)
  }
  async loadUrl(src: string, options?: string | DeckLoadOptions): Promise<void> {
    const parsed = reportedDeckLoadOptions(this, options, src)
    await loadControllerUrl(this, src, (input, base) => this.loadDeck(input, { ...parsed, base: parsed.base ?? base }, false))
  }

  async load(input: unknown, options?: string | DeckLoadOptions): Promise<void> {
    await this.loadDeck(input, reportedDeckLoadOptions(this, options), false)
  }

  async loadDeckValue(input: unknown, options?: string | DeckLoadOptions): Promise<void> {
    await this.loadDeck(input, reportedDeckLoadOptions(this, options), true)
  }

  async [internalDeckLoad](input: Deck): Promise<void> {
    await this.loadDeck(input, {}, true)
  }

  private async loadDeck(input: unknown, loadOptions: DeckLoadOptions, internal: boolean, editionReplay = false): Promise<void> {
    this.editions.record(input, loadOptions, internal)
    const { base, watched } = loadOptions
    const lifetime = replacePlacementLifetime(this.placementLifetime)
    this.placementLifetime = lifetime
    const guarded = this.current.deck ? runNavigationGuard(this, 'load') : undefined
    if (guarded) await guarded
    if (base) this.options.base = base
    const deck = await resolveControllerDeck(this, input, this.options.brands?.source, lifetime.signal, guarded, internal, this.options.edition, base)
    if (!deck || lifetime.signal.aborted) return
    this.prefetched.clear()
    this.shots.clear()
    const hashIndex = controllerHashIndex(deck, this.options.hash)
    const seeded = resetControllerWatched(this.playback, deck, watched)
    const loaded = stateForDeckLoad(
      this.current,
      deck,
      this.settings.captionsVisible,
      this.options,
      hashIndex,
      seeded.reach.index,
      editionReplay,
      watched !== undefined,
    )
    this.current = { ...this.current, ...loaded }
    this.completeEmitted = false
    try {
      await this.show(loaded.index)
    } catch (error) {
      if (lifetime.signal.aborted || this.current.deck !== deck) throw error
      const refusal = new SlideRefusedError(loaded.index, slideIdAt(deck, loaded.index), error)
      dispatchElementError(this, refusal)
      throw error
    }
  }
  async go(index: number): Promise<void> {
    if (!limitNavigation(this.current.seek, this.current.watched.reach, slideRequest(index))) return
    await this.navigate(index)
  }
  private async navigate(index: number): Promise<void> {
    const deck = this.current.deck
    if (!deck || index < 0 || index >= deck.slides.length) return
    try {
      if (index !== this.current.index) await runNavigationGuard(this)
      if (this.current.deck !== deck) return
      await this.show(index, true)
    } catch (error) {
      navigationError(this, this.current.playing, index, error)
    }
  }
  async goToSlide(id: string): Promise<boolean> {
    return goControllerToSlide(this, id)
  }
  contentFor(index: number): Promise<ResolvedContent> {
    const slide = this.current.deck?.slides[index]
    if (!slide) return Promise.reject(new RangeError(`Slide ${index + 1} is outside the deck.`))
    let ready = this.prefetched.get(slide.id)
    if (!ready) {
      ready = this.resolveFresh(slide, index)
      void ready.catch(() => {})
      this.prefetched.set(slide.id, ready)
    }
    return ready
  }
  refreshContent(): Promise<ContentRefreshResult> {
    if (!this.options.resolveSlide && !this.options.placements) return Promise.resolve('refreshed')
    const { index, slide } = this.current
    if (!slide) return Promise.resolve('superseded')
    const shown = this.shows
    let refreshing!: Promise<ContentRefreshResult>
    refreshing = refreshControllerContent(
      index,
      slide,
      (candidate, candidateIndex) => this.resolveFresh(candidate, candidateIndex),
      () => shown === this.shows && index === this.current.index,
      () => (refreshing === this.refreshing ? undefined : this.refreshing),
      (content) => {
        this.current = { ...this.current, content }
      },
      this,
    )
    this.refreshing = refreshing
    return refreshing
  }
  forgetContent(slideId: string) {
    this.prefetched.delete(slideId)
  }
  present(element: HTMLElement) {
    if (this.presented === element) return
    this.stopPresenting()
    this.presented = element
    this.bodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.dataset.presenting = ''
    this.current = { ...this.current, presenting: true }
    this.emit()
  }
  stopPresenting() {
    if (!this.presented) return
    this.presented.removeAttribute('data-presenting')
    document.body.style.overflow = this.bodyOverflow
    this.presented = null
    this.current = { ...this.current, presenting: false }
    this.emit()
  }
  async next(): Promise<void> {
    const deck = this.current.deck
    const index = this.current.index + 1
    if (!limitNavigation(this.current.seek, this.current.watched.reach, slideRequest(index))) return
    if (deck && this.current.index < deck.slides.length - 1) return this.navigate(index)
    this.pause()
    this.dispatchEvent(new CustomEvent('end'))
  }
  async previous(): Promise<void> {
    if (this.current.index > 0) await this.navigate(this.current.index - 1)
  }
  async play(): Promise<void> {
    const { deck, index, slide } = this.current
    this.current = { ...this.current, playing: true }
    if (slide && deck && index + 1 === deck.slides.length && (this.playback.clock?.ended() || slideDurationMs(slide, deck) === null)) return this.go(0)
    if (!slide || !deck || slideDurationMs(slide, deck) === null) return this.next()
    if (this.playback.clock) {
      this.playback.clock.resume()
      this.playback.scheduleTick()
    } else this.playback.startClock(this.current.slideElapsedMs)
    this.emit()
  }
  pause() {
    this.playback.cancelTick()
    this.playback.clock?.pause()
    this.playback.readClock()
    this.current = { ...this.current, playing: false }
    this.emit()
  }
  async seek(deckMs: number): Promise<void> {
    const deck = this.current.deck
    if (!deck) return
    const timeline = deckTimeline(deck)
    const requested = positionAt(timeline, deckMs)
    const allowed = limitNavigation(this.current.seek, this.current.watched.reach, {
      kind: 'position',
      to: { index: requested.index, ms: requested.localMs },
    })
    if (!allowed) return
    const { index, ms: localMs } = allowed
    const entry = timeline.slides[index]
    if (!entry) return
    const wasPlaying = this.current.playing
    try {
      if (index !== this.current.index) await runNavigationGuard(this)
      if (this.current.deck !== deck) return
      if (!(await this.show(index, true))) return
    } catch (error) {
      navigationError(this, this.current.playing, index, error)
    }
    if (entry.untimed) {
      this.current = { ...this.current, playing: false, elapsedMs: entry.startMs, slideElapsedMs: 0, progress: 0 }
      this.emit()
      return
    }
    const slide = deck.slides[index]
    if (!slide) return
    const local = slide.narration?.kind !== 'text' && slide.narration?.live && localMs > 0 ? 0 : localMs
    if (!this.playback.clock) this.playback.startClock(local)
    else {
      this.playback.clock.seek(local)
      this.playback.jump({ index, ms: local })
    }
    if (!wasPlaying) this.pause()
    else {
      this.playback.readClock()
      this.emit()
    }
  }
  setMuted(muted: boolean) {
    this.settings.muted = muted
    if (this.playback.clock) this.playback.clock.muted = muted
    this.current = { ...this.current, muted }
    writeViewerSettings(this.options.persist !== false, this.settings)
    this.emit()
  }
  setCaptionsVisible(visible: boolean) {
    if (this.captionsPolicy !== 'viewer') return
    this.settings.captionsVisible = visible
    this.current = { ...this.current, captionsVisible: visible }
    writeViewerSettings(this.options.persist !== false, this.settings)
    this.emit()
  }
  toggle(): Promise<void> | void {
    return this.current.playing ? this.pause() : this.play()
  }
  // Returns what the key did, so a caller knows whether to prevent its default.
  key(key: string): DeckAction | null {
    const action = handleControllerKey(this, key)
    if (action !== 'exit') return action
    this.stopPresenting()
    this.dispatchEvent(new CustomEvent('exit'))
    return action
  }

  private async show(index = this.current.index, commitNavigation = false): Promise<boolean> {
    const deck = this.current.deck as Deck
    const slide = deck.slides[index] as Slide
    const shown = ++this.shows
    this.playback.stopClock()
    let content: ResolvedContent
    try {
      content = await this.resolve(slide, index)
    } catch (error) {
      if (shown !== this.shows) return false
      throw error
    }
    // A newer show began while this one resolved; it owns the state.
    if (shown !== this.shows) return false
    if (commitNavigation) {
      this.current = { ...this.current, index }
      writeControllerHash(this.options.hash, index)
    }
    const duration = slideDurationMs(slide, deck)
    const playing = this.current.playing && duration !== null
    const timeline = deckTimeline(deck)
    const startMs = timeline.slides[index]?.startMs ?? 0
    this.current = { ...this.current, slide, content, playing, word: null, shown: null, progress: 0, elapsedMs: startMs, slideElapsedMs: 0 }
    this.playback.show(index)
    this.lastCue = undefined
    if (playing) this.playback.startClock()
    this.emit()
    this.dispatchEvent(new CustomEvent('slide', { detail: { index } }))
    this.prefetch()
    return true
  }
  private prefetch() {
    prefetchControllerNeighbors(this.options.prefetch, this.current.deck, this.current.index, (index) => this.contentFor(index))
  }

  private resolve(slide: Slide, index: number): Promise<ResolvedContent> {
    return takeResolvedContent(this.prefetched, slide.id, () => this.resolveFresh(slide, index))
  }
  private async resolveFresh(slide: Slide, index: number): Promise<ResolvedContent> {
    return resolveFreshContent(
      slide,
      index,
      this.options.resolveSlide,
      (path) => this.url(path),
      this.shots,
      this.options.placements,
      this.current.deck ? deviceStageSize(this.current.deck, this.device).width : 1280,
      this.placementLifetime.signal,
    )
  }
  url(path: string): string {
    return controllerUrl(path, this.options.base, hasWindow ? location.href : undefined)
  }
  private emit() {
    this.lastCue = emitControllerState(this, this.state, this.lastCue)
    this.completeEmitted = emitControllerComplete(this, this.current, this.completeEmitted)
  }
  private onHash = () => handleControllerHash(this, this.current.deck, this.options.hash, this.current.seek, this.current.watched.reach)
  private onPageKey = (event: KeyboardEvent) => handleControllerPageKey(this, event)
}
