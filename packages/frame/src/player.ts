// <segnavia-player>: the finished player; hosts wanting less use its components or the headless stage and controller.
// Attributes: src, theme, notes, hash, prefetch, transition,
// transition-duration, playback, captions, presentation, fit, devices and device. Properties:
// controller, resolveSlide, watched, css, cspExtra, forms, labels and transition. The actions
// and below slots add host chrome. Parts expose the player, stage, notes,
// caption, bar, controls, track segments and caption words. Data attributes mirror the state for styling: data-slide,
// data-playing, data-word, data-shown, data-direction and data-actions.

import type { SegnaviaControl } from './control.ts'
import { deckHasNarration } from './control-values.ts'
import type { DeckController, DeckState } from './controller.ts'
import { playerAttributeOptions } from './controller-options.ts'
import type { SegnaviaFullscreen } from './controls.ts'
import { DeckSourcesElement } from './deck-sources.ts'
import { defineEditionPropertyAccessor } from './edition-property.ts'
import { upgradeProperties } from './element-properties.ts'
import { isEditableLetterShortcut } from './keys.ts'
import { ENGLISH_LABELS, type PlayerLabels, playerLabels } from './labels.ts'
import type { SegnaviaSound } from './media-elements.ts'
import { OverlayControlsVisibility } from './overlay-controls.ts'
import { PLAYER_ATTRIBUTES } from './player-attributes.ts'
import { PlayerDeviceView } from './player-device.ts'
import { definePlayerForwardedPropertyAccessors, type PlayerForwardedProperties } from './player-forwarded-properties.ts'
import { handlePlayerKey } from './player-key.ts'
import {
  containSlideSize,
  measuredBarHeight,
  type PlayerControls,
  type PlayerFit,
  PlayerMeasureChanges,
  playerChromeHeight,
  playerControls,
  playerFit,
} from './player-layout.ts'
import { PLAYER_MARKUP } from './player-markup.ts'
import { connectPlayerRefusal } from './player-refusal.ts'
import { PlayerSoundPlayback } from './player-sound.ts'
import { PLAYER_CSS } from './player-style.ts'
import { definePlayerWatchedPropertyAccessor, queuePlayerSourceLoad } from './player-watched.ts'
import type { SegnaviaRail } from './rail.ts'
import type { SegnaviaRefusal } from './refusal.ts'
import type { SegnaviaStage } from './stage.ts'
import { createSourceController } from './stage-source-controller.ts'
import { CONTROLLER_STYLED_ELEMENTS, STYLED_ELEMENTS } from './styled-elements.ts'
import type { WatchedSeed } from './watched-seed.ts'

const COMPONENTS = Object.values(STYLED_ELEMENTS)
  .filter((tag) => tag !== STYLED_ELEMENTS.player)
  .join(',')
const CONTROLS = CONTROLLER_STYLED_ELEMENTS.join(',')

function playerPresentation(player: HTMLElement): 'window' | 'native' | 'off' {
  const presentation = player.getAttribute('presentation')
  return presentation === 'native' || presentation === 'off' ? presentation : 'window'
}

export class SegnaviaPlayer extends DeckSourcesElement {
  static {
    definePlayerForwardedPropertyAccessors(SegnaviaPlayer.prototype)
    defineEditionPropertyAccessor(SegnaviaPlayer.prototype)
    definePlayerWatchedPropertyAccessor(SegnaviaPlayer.prototype)
  }
  static observedAttributes = PLAYER_ATTRIBUTES
  declare anchors: PlayerForwardedProperties['anchors']
  declare edition: string | undefined
  declare asOf: PlayerForwardedProperties['asOf']
  declare moment: PlayerForwardedProperties['moment']
  declare css: PlayerForwardedProperties['css']
  declare cspExtra: PlayerForwardedProperties['cspExtra']
  declare forms: PlayerForwardedProperties['forms']
  declare fonts: PlayerForwardedProperties['fonts']
  declare origins: PlayerForwardedProperties['origins']
  declare slots: PlayerForwardedProperties['slots']
  declare transition: PlayerForwardedProperties['transition']
  declare watched: WatchedSeed | undefined
  readonly controller: DeckController
  private root = this.attachShadow({ mode: 'open' })
  private stage: SegnaviaStage
  private sound: SegnaviaSound
  private soundPlayback: PlayerSoundPlayback
  private deviceView: PlayerDeviceView
  private words: PlayerLabels = ENGLISH_LABELS
  private resize = new ResizeObserver(() => this.scheduleMeasure())
  private measureFrame = 0
  private measureChanges = new PlayerMeasureChanges()
  private overlay = new OverlayControlsVisibility((hidden) => this.toggleAttribute('data-controls-hidden', hidden))

  constructor() {
    super()
    this.controller = createSourceController(this)
    this.root.innerHTML = `<style>${PLAYER_CSS}</style>${PLAYER_MARKUP}`
    this.stage = this.root.querySelector('segnavia-stage') as SegnaviaStage
    this.sound = this.root.querySelector('segnavia-sound') as SegnaviaSound
    this.deviceView = new PlayerDeviceView(this, this.root, this.stage)
    this.soundPlayback = new PlayerSoundPlayback(this.controller, this.sound, (visible) => {
      this.root.querySelector<HTMLElement>('.sound-bar')?.toggleAttribute('hidden', !visible)
      this.scheduleMeasure()
    })
    connectPlayerRefusal(this.root, this.stage)
    for (const control of this.controlElements()) if (control.tagName !== 'SEGNAVIA-RAIL' || this.rail) control.controller = this.controller
    for (const control of this.root.querySelectorAll<SegnaviaControl>(
      '.sound-bar segnavia-track,.sound-bar segnavia-play,.sound-bar segnavia-time,.sound-bar segnavia-mute',
    ))
      control.controller = this.sound.controller
    ;(this.root.querySelector('segnavia-fullscreen') as SegnaviaFullscreen).targetElement = this
    this.controller.addEventListener('change', (event) => {
      const state = (event as CustomEvent<DeckState>).detail
      this.soundPlayback.deckChanged(state)
      this.update(state)
    })
    this.stage.addEventListener('segnavia-sound-play', this.soundPlayback.handle as EventListener)
    this.controller.addEventListener('exit', () => {
      if (document.fullscreenElement === this) void document.exitFullscreen()
    })
    this.root.addEventListener('keydown', this.onKey as EventListener)
    this.addEventListener('pointermove', this.revealOverlay)
    this.addEventListener('touchstart', this.revealOverlay)
    this.addEventListener('focusin', this.focusOverlay)
    this.addEventListener('focusout', this.blurOverlay)
    this.root.querySelector('.notes-toggle')?.addEventListener('click', () => this.toggleAttribute('notes'))
    this.actionsSlot().addEventListener('slotchange', () => {
      this.syncAssignedActions()
      this.scheduleMeasure()
    })
    this.syncAssignedActions()
    upgradeProperties(this)
  }
  get labels(): PlayerLabels {
    return this.words
  }
  // Labels are the host's to translate; every component takes them.
  set labels(labels: Partial<PlayerLabels>) {
    this.words = playerLabels(labels)
    this.stage.frameTitle = this.words.frameTitle
    for (const component of this.componentElements()) component.labels = this.words
    if (this.controller.state.deck) this.update(this.controller.state)
    this.dispatchEvent(new CustomEvent('segnavia-labels'))
  }
  set resolveSlide(resolve: DeckController['resolveSlide']) {
    this.controller.resolveSlide = resolve
  }
  set serveFrame(value: DeckController['serveFrame']) {
    this.controller.serveFrame = value
    this.stage.serveFrame = value
  }
  get rail(): boolean {
    return this.hasAttribute('rail')
  }

  set rail(value: boolean) {
    this.toggleAttribute('rail', value)
  }

  get fit(): PlayerFit {
    return playerFit(this.getAttribute('fit'))
  }

  set fit(value: PlayerFit) {
    if (value === 'contain') this.removeAttribute('fit')
    else this.setAttribute('fit', value)
  }

  get controls(): PlayerControls {
    return playerControls(this.getAttribute('controls'))
  }

  set controls(value: PlayerControls) {
    if (value === 'below') this.removeAttribute('controls')
    else this.setAttribute('controls', value)
  }

  authoringMount(): HTMLElement {
    return this.root.querySelector('.below') as HTMLElement
  }

  authoringRail(): SegnaviaRail {
    return this.root.querySelector('segnavia-rail') as SegnaviaRail
  }

  setAuthoringScriptsRefused(refused: boolean) {
    this.stage.setAuthoringScriptsRefused(refused)
  }

  freezeAuthoringFrame(slideId: string, atMs: number) {
    this.stage.freezeAuthoringFrame(slideId, atMs)
  }

  authoringFrameReady(slideId: string): Promise<void> {
    return this.stage.authoringFrameReady(slideId)
  }

  hasAuthoringFrame(slideId: string): boolean {
    return this.stage.hasAuthoringFrame(slideId)
  }

  releaseAuthoringFrame(slideId: string) {
    this.stage.releaseAuthoringFrame(slideId)
  }

  authoringAnimationMessage(event: MessageEvent) {
    return this.stage.authoringAnimationMessage(event)
  }

  requestAuthoringAnimationReport() {
    this.stage.requestAuthoringAnimationReport()
  }

  connectedCallback() {
    this.resize.observe(this)
    // Overlay keeps the host still when the bar grows, so the bar is observed too.
    this.resize.observe(this.root.querySelector('.bar') as HTMLElement)
    this.resize.observe(this.root.querySelector('.below') as HTMLElement)
    window.addEventListener('resize', this.scheduleMeasure)
    window.addEventListener('orientationchange', this.scheduleMeasure)
    window.visualViewport?.addEventListener('resize', this.scheduleMeasure)
    this.stage.frameTitle = this.words.frameTitle
    if (!this.stage.controller) this.stage.controller = this.controller
    this.passTransitionAttributes()
    void this.configurePresentation()
    this.scheduleMeasure()
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.measureFrame)
    this.resize.disconnect()
    window.removeEventListener('resize', this.scheduleMeasure)
    window.removeEventListener('orientationchange', this.scheduleMeasure)
    window.visualViewport?.removeEventListener('resize', this.scheduleMeasure)
    this.overlay.dispose()
    this.soundPlayback.disconnect()
  }

  attributeChangedCallback(name: string, _: string | null, value: string | null) {
    if (name === 'edition') this.controller.edition = value ?? undefined
    if (name === 'src' && value) {
      this.passPlayerOptions()
      queuePlayerSourceLoad(this, value, (src, options) => this.controller.loadUrl(src, options))
    }
    if (name === 'playback' || name === 'captions') this.passPlayerOptions()
    if (name === 'notes' && this.controller.state.deck) {
      this.update(this.controller.state)
      this.scheduleMeasure()
    }
    if (this.deviceView?.attributeChanged(name, this.clientWidth)) this.scheduleMeasure()
    if (name === 'fit' || name === 'controls') this.scheduleMeasure()
    if (name === 'transition' || name === 'transition-duration') this.passTransitionAttributes()
    if (name === 'presentation') void this.configurePresentation()
  }

  // The bar's height, or, when compact CSS flattens it into the player grid
  // (display:contents, no box), the rows its pieces now occupy.
  private barHeight(): number {
    return measuredBarHeight(this.root) + (this.root.querySelector<HTMLElement>('.sound-bar')?.offsetHeight ?? 0)
  }

  private actionsSlot(): HTMLSlotElement {
    return this.root.querySelector('slot[name="actions"]') as HTMLSlotElement
  }

  private syncAssignedActions() {
    this.toggleAttribute('data-actions', this.actionsSlot().assignedElements().length > 0)
  }

  private passPlayerOptions() {
    this.controller.setPlayerOptions(playerAttributeOptions(this))
  }

  private passTransitionAttributes() {
    for (const name of ['transition', 'transition-duration']) {
      const value = this.getAttribute(name)
      if (value === null) this.stage.removeAttribute(name)
      else this.stage.setAttribute(name, value)
    }
  }

  private controlElements(): SegnaviaControl[] {
    return [...this.root.querySelectorAll<SegnaviaControl>(CONTROLS)]
  }

  private componentElements(): Array<SegnaviaControl | SegnaviaRefusal> {
    return [...this.root.querySelectorAll<SegnaviaControl | SegnaviaRefusal>(COMPONENTS)]
  }

  private async configurePresentation() {
    const presentation = playerPresentation(this)
    const control = this.root.querySelector('segnavia-fullscreen') as SegnaviaFullscreen
    if (presentation !== 'window' && this.controller.state.presenting) this.controller.stopPresenting()
    if (presentation !== 'native' && document.fullscreenElement === this) await document.exitFullscreen()
    control.hidden = presentation === 'off'
    control.setAttribute('mode', presentation === 'native' ? 'native' : 'window')
  }

  private togglePresentation() {
    if (playerPresentation(this) === 'off') return
    ;(this.root.querySelector('segnavia-fullscreen') as SegnaviaFullscreen).toggle()
  }

  private update(state: DeckState) {
    const deck = state.deck
    if (!deck) return
    const player = this.root.querySelector('.player') as HTMLElement
    const open = this.hasAttribute('notes')
    player.dir = state.direction
    player.lang = deck.lang ?? ''
    player.setAttribute('aria-label', this.words.player)
    player.classList.toggle('notes-closed', !open)
    player.classList.toggle('silent', !deckHasNarration(state))
    this.dataset.layout = deck.layout
    this.setAttribute('role', 'region')
    this.deviceView.sync(this.clientWidth)
    const toggle = this.root.querySelector('.notes-toggle') as HTMLElement
    toggle.hidden = !deck.slides.some((slide) => slide.notes)
    toggle.setAttribute('aria-label', open ? this.words.hideNotes : this.words.showNotes)
    toggle.setAttribute('aria-pressed', String(open))
    const time = this.root.querySelector('segnavia-time') as HTMLElement
    ;(this.root.querySelector('.time-separator') as HTMLElement).hidden = time.hidden
    this.dataset.slide = String(state.index + 1)
    this.dataset.playing = String(state.playing)
    this.dataset.word = state.word === null ? '' : String(state.word)
    this.dataset.shown = state.shown === null ? 'all' : state.shown.join(',')
    this.dataset.direction = state.direction
    this.overlay.setPlaying(state.playing)
    if (this.measureChanges.update(state)) this.scheduleMeasure()
  }

  private scheduleMeasure = () => {
    cancelAnimationFrame(this.measureFrame)
    this.measureFrame = requestAnimationFrame(() => this.measure())
  }

  private measure() {
    this.deviceView.sync(this.clientWidth)
    // Overlay clearance reads this on the caption. It must not live on the host:
    // a slotted action sized from it would feed barHeight() and grow without bound.
    const caption = this.root.querySelector('segnavia-caption') as HTMLElement
    const barHeightPx = `${this.barHeight()}px`
    if (caption.style.getPropertyValue('--segnavia-bar-height') !== barHeightPx) {
      caption.style.setProperty('--segnavia-bar-height', barHeightPx)
    }
    const screen = this.root.querySelector('.screen') as HTMLElement
    if (this.fit !== 'contain' || this.controller.state.presenting) {
      screen.style.removeProperty('block-size')
      this.stage.style.removeProperty('inline-size')
      this.stage.style.removeProperty('block-size')
      return
    }
    const deck = this.controller.state.deck
    if (!deck) return
    const viewport = window.visualViewport
    const availableHeight = viewport?.height ?? window.innerHeight
    const screenStyle = getComputedStyle(screen)
    const rail = this.root.querySelector('segnavia-rail') as HTMLElement
    const below = this.root.querySelector('.below') as HTMLElement
    const chromeHeight = playerChromeHeight({
      overlay: this.controls === 'overlay',
      captionHeight: caption.offsetHeight,
      barHeight: this.barHeight(),
      belowHeight: below.offsetHeight,
      stackedRailHeight: this.rail && rail.offsetWidth === screen.clientWidth ? rail.offsetHeight : 0,
      screenPadding: (Number.parseFloat(screenStyle.paddingBlockStart) || 0) + (Number.parseFloat(screenStyle.paddingBlockEnd) || 0),
    })
    const reserve = (this.root.querySelector('.fit-reserve') as HTMLElement).offsetHeight
    if (deck.layout === 'responsive') {
      const height = Math.max(0, availableHeight - reserve - chromeHeight)
      screen.style.blockSize = `${height}px`
      this.stage.style.inlineSize = '100%'
      this.stage.style.blockSize = `${height}px`
      return
    }
    const stageSize = this.deviceView.size(deck)
    const size = containSlideSize({
      availableWidth: screen.clientWidth - (Number.parseFloat(screenStyle.paddingInlineStart) || 0) - (Number.parseFloat(screenStyle.paddingInlineEnd) || 0),
      availableHeight,
      chromeHeight,
      reserve,
      ratio: stageSize.width / stageSize.height,
    })
    screen.style.blockSize = `${size.height}px`
    this.stage.style.inlineSize = `${size.width}px`
    this.stage.style.blockSize = `${size.height}px`
  }

  // The stage handles keys pressed on it. Elsewhere in the player, paging keys
  // still page, but Space and Enter keep their meaning on a focused button.
  private onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented) this.overlay.key()
    if (event.key.toLowerCase() === 'f' && !isEditableLetterShortcut(event.key, event.composedPath()[0])) {
      if (playerPresentation(this) === 'off') return
      if (this.controller.key(event.key) === 'present') {
        event.preventDefault()
        this.overlay.key()
        this.togglePresentation()
      }
      return
    }
    if (handlePlayerKey(this.controller, this.stage, event)) this.overlay.key()
  }

  private revealOverlay = () => this.overlay.interact()
  private focusOverlay = () => this.overlay.focus(true)
  private blurOverlay = () => queueMicrotask(() => this.overlay.focus(this.root.activeElement !== null))
}
