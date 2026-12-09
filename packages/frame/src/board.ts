import {
  type Board,
  type BoardItem,
  type BoardView,
  boardBounds,
  itemAt,
  itemHeight,
  resolvedShape,
  screenToBoard,
  visibleItems,
  zoomToFit,
} from '@segnavia/format'
import { ensureBaseStyle } from './base-style.ts'
import type { BoardItemAction, BoardItemKind } from './board-actions.ts'
import { BoardChrome } from './board-chrome.ts'
import { BoardDecorations } from './board-decorations.ts'
import {
  type BoardEditingBridge,
  type BoardEditingHostValue,
  type BoardPointerDelegate,
  boardEditing,
  createBoardEditingBridge,
} from './board-editing-seam.ts'
import { BoardViewEventDispatcher, boardEvent } from './board-events.ts'
import { BoardFocusAdapter } from './board-focus.ts'
import { BoardFrameInputsElement } from './board-frame-inputs.ts'
import { BoardGestures } from './board-gestures.ts'
import { BoardPointerInput } from './board-input.ts'
import { BoardMounts } from './board-mounts.ts'
import { type BoardItemNames, BoardNames } from './board-names.ts'
import { BoardPainter } from './board-painter.ts'
import { placeBoardItem } from './board-placement.ts'
import * as boardPolicy from './board-policy.ts'
import type { ResolveBoardItem } from './board-resolutions.ts'
import { revealTarget } from './board-reveal.ts'
import { BoardSelection, selectBoardNode } from './board-selection.ts'
import { BoardShapeCache } from './board-shape-cache.ts'
import { BoardItemTitles } from './board-titles.ts'
import { internalBoardValue } from './board-value.ts'
import { upgradeProperties } from './element-properties.ts'
import type { BoardLabels } from './labels.ts'
export class SegnaviaBoard extends BoardFrameInputsElement {
  static observedAttributes = ['edition']
  private value: Board | null = null
  private currentView: BoardView = { zoom: 1, pan: { x: 0, y: 0 }, viewport: { width: 0, height: 0 } }
  private viewWasSet = false
  private initialFitDone = false
  private threshold = 240
  private nameProvider: BoardItemNames | undefined
  private items = new Map<string, BoardItem>()
  private readonly painter = new BoardPainter()
  private readonly viewEvents = new BoardViewEventDispatcher(this)
  private pendingReveal: boardPolicy.PendingReveal | undefined
  private maximumRevealZoom: number | undefined
  private readonly root = this.attachShadow({ mode: 'open' })
  private readonly surface = document.createElement('div')
  private editingHostValue: BoardEditingHostValue | null = null
  private readonly decorations = new BoardDecorations(this.surface, (node, id) => this.selectionState.mount(node, id))
  private readonly shapeCache = new BoardShapeCache(this.decorations)
  private readonly titles = new BoardItemTitles()
  private readonly chrome = new BoardChrome(
    this.titles,
    () => this.value?.items ?? [],
    (id) => this.mounts.nodes.has(id),
    (id) => this.itemName(id),
    () => this.value?.direction ?? 'ltr',
  )
  private readonly selectionState = new BoardSelection(
    this,
    () => this.items,
    () => new Map(this.value?.labels.map((label) => [label.id, label]) ?? []),
    () => new Map(this.value?.sections.map((section) => [section.id, section]) ?? []),
    () => new Map([...this.mounts.nodes, ...this.decorations.nodes]),
    (id, selected) => this.decorations.markSelected(id, selected),
  )
  private readonly mounts = new BoardMounts(
    this.surface,
    this.titles,
    (node, id) => this.selectionState.mount(node, id),
    (id) => this.painter.remove(id),
  )
  private readonly boardFocus = new BoardFocusAdapter(this, {
    board: () => this.value,
    shapes: () => this.shapeCache.value.shapes,
    canReveal: () => this.canReveal,
    entityNode: (id) => this.entityNode(id),
    actionNodes: (id) => this.titles.actionNodes(id),
    reveal: (id) => this.revealItem(id, true),
  })
  private readonly names = new BoardNames(
    () => {
      this.render()
      this.dispatchEvent(boardEvent('segnavia-board-names'))
    },
    (items, error) => this.dispatchEvent(boardEvent('segnavia-board-error', { items, error })),
  )
  private readonly gestures = new BoardGestures(
    this,
    () => this.currentView,
    (view) => this.setView(view),
  )
  private readonly input = new BoardPointerInput(this, this.gestures, {
    item: (id) => (id ? this.items.get(id) : undefined),
    itemAt: (event) =>
      this.value
        ? itemAt(this.value, this.shapeCache.value.shapes, screenToBoard(this.currentView, this.gestures.local(event)))
        : undefined,
    select: (id, toggle) => {
      if (!id) this.selectionState.selection = []
      else this.selectionState.selection = selectBoardNode(this.selectionState.selection, id, toggle)
    },
    selectAll: () => {
      this.selectionState.selection = this.value
        ? [...this.value.items, ...this.value.labels, ...this.value.sections].map((node) => node.id)
        : []
    },
    open: (item) => this.dispatchEvent(boardEvent('segnavia-board-open', { item })),
    boardKey: (event) =>
      boardPolicy.applyBoardKey(
        event,
        this.currentView,
        () => this.fitAll(),
        (view) => this.setView(view),
      ),
    action: (action, item) => this.dispatchEvent(boardEvent('segnavia-board-item-action', { action, item })),
    focus: (id) => this.boardFocus.focus(id),
    focusByTab: (current, backwards) => this.boardFocus.byTab(current, backwards),
  })
  private readonly resize = new ResizeObserver(() => this.measure())
  constructor() {
    super()
    upgradeProperties(this)
    this.surface.part.add('surface')
    this.surface.dir = 'ltr'
    this.root.append(this.surface)
  }
  protected frameInputsChanged() {
    this.render()
  }
  protected override brandsChanged() {
    this.render()
  }
  protected acceptBoardInput(board: Board | null) {
    this.resolutions.configure(this.boardDocument, this.brands)
    this.setBoardValue(board, true)
    this.editingHostValue?.(this.board)
  }
  private setBoardValue(input: Board | null, dispatch: boolean) {
    const previous = this.value
    this.value = input
    this.items = new Map(this.value?.items.map((item) => [item.id, item]) ?? [])
    this.selectionState.reconcile()
    if (this.pendingReveal && !this.items.has(this.pendingReveal.id)) this.pendingReveal = undefined
    this.resolutions.keep(this.value?.items ?? [])
    if (!this.value) this.shapeCache.clear()
    if (this.value) this.dir = this.value.direction
    this.names.update(this.value?.items ?? [], this.nameProvider)
    this.mounts.reconcile(previous, this.value)
    this.render()
    this.fitInitial()
    if (dispatch) this.dispatchEvent(boardEvent('segnavia-board-change', { board: this.board }))
  }
  [internalBoardValue](): Board | null {
    return this.value
  }
  get view(): BoardView {
    return this.currentView
  }
  get kindIcon(): ((kind: BoardItemKind) => Node | null | undefined) | undefined {
    return this.chrome.kindIcon
  }
  set kindIcon(value: ((kind: BoardItemKind) => Node | null | undefined) | undefined) {
    this.chrome.kindIcon = value
    this.chrome.refresh()
    this.dispatchEvent(boardEvent('segnavia-board-icons'))
  }
  get selection(): readonly string[] {
    return this.selectionState.selection
  }
  set selection(value: readonly string[]) {
    this.selectionState.selection = value
  }
  get itemActions(): readonly BoardItemAction[] {
    return this.chrome.itemActions
  }
  set itemActions(value: readonly BoardItemAction[]) {
    this.chrome.itemActions = value
    this.chrome.refresh()
  }
  get labels(): Partial<BoardLabels> {
    return this.chrome.labels
  }
  set labels(value: Partial<BoardLabels>) {
    this.chrome.labels = value
    this.chrome.refresh()
  }
  set view(value: BoardView) {
    this.viewWasSet = true
    this.setView(value)
  }
  get liveWidth(): number {
    return this.threshold
  }
  set liveWidth(value: number) {
    this.threshold = value
    this.render()
  }
  get revealMaxZoom(): number | undefined {
    return this.maximumRevealZoom
  }
  set revealMaxZoom(value: number | undefined) {
    this.maximumRevealZoom = value === undefined ? undefined : boardPolicy.checkRevealMaxZoom(value)
  }
  get resolveItem(): ResolveBoardItem | undefined {
    return this.resolutions.resolver
  }
  set resolveItem(value: ResolveBoardItem | undefined) {
    this.resolutions.resolver = value
    this.render()
  }
  get itemNames(): BoardItemNames | undefined {
    return this.nameProvider
  }
  set itemNames(value: BoardItemNames | undefined) {
    this.nameProvider = value
    this.names.update(this.value?.items ?? [], value)
  }
  itemName(id: string): string {
    const item = this.items.get(id)
    return this.names.name(item, this.resolutions.namingOutcome(item?.address ?? ''))
  }
  invalidateItems(addresses?: readonly string[]): void {
    this.resolutions.drop(addresses)
    this.names.drop(addresses)
    this.names.update(this.value?.items ?? [], this.nameProvider)
    this.render()
  }
  [boardEditing](delegate: BoardPointerDelegate, hostValue: BoardEditingHostValue): BoardEditingBridge {
    if (this.input.delegate || this.editingHostValue)
      throw new Error('board editing is already attached or settling; wait for it before attaching another editor')
    this.input.delegate = delegate
    this.editingHostValue = hostValue
    return createBoardEditingBridge({
      host: this,
      surface: this.surface,
      value: () => this.value,
      view: () => this.currentView,
      shapes: () => this.shapeCache.value.shapes,
      computedShapes: () => this.shapeCache.value,
      facts: () => this.shapeCache.facts,
      measureLabel: (text, direction, width) => this.decorations.measureLabel(text, direction, width, this.currentView.zoom),
      measuredLabelSizes: () => this.decorations.measureMissingLabels(this.value?.labels ?? [], this.currentView.zoom),
      labelShape: (label) => this.decorations.labelShape(label, this.currentView.zoom),
      focusNode: (id) => this.decorations.focusNode(id),
      labelTextNode: (id) => this.decorations.labelTextNode(id),
      sectionTitleNode: (id) => this.decorations.sectionTitleNode(id),
      document: (board) => this.documentWithBoard(board),
      setDropTarget: (id) => this.decorations.setDropTarget(id),
      local: (event) => this.gestures.local(event),
      optimistic: (board) => this.setBoardValue(this.holdBoardEdit(board), false),
      detachInput: () => {
        if (this.input.delegate === delegate) this.input.delegate = null
      },
      release: () => {
        if (this.editingHostValue === hostValue) this.editingHostValue = null
      },
    })
  }
  connectedCallback() {
    ensureBaseStyle(this.surface)
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0
    this.input.connect()
    this.resize.observe(this)
    this.measure()
    this.render()
  }
  disconnectedCallback() {
    this.resize.disconnect()
    this.input.disconnect()
    this.mounts.clear()
    this.decorations.disconnect()
  }
  fitAll() {
    this.pendingReveal = undefined
    const board = this.value
    if (!board || !this.canReveal) return
    const bounds = boardBounds(board, this.shapeCache.value.shapes)
    if (!(bounds.width > 0 && bounds.height > 0)) return
    this.setView(zoomToFit(bounds, { width: this.clientWidth, height: this.clientHeight }, 48))
  }
  zoomIn() {
    this.zoomTo(this.currentView.zoom * boardPolicy.BOARD_ZOOM_FACTOR)
  }
  zoomOut() {
    this.zoomTo(this.currentView.zoom / boardPolicy.BOARD_ZOOM_FACTOR)
  }
  zoomTo(zoom: number) {
    if (!this.value || this.currentView.viewport.width <= 0 || this.currentView.viewport.height <= 0) return
    this.setView(boardPolicy.zoomView(this.currentView, zoom))
  }
  reveal(id: string, options?: { maxZoom?: number }): boolean {
    return this.revealItem(id, true, options?.maxZoom)
  }
  private revealItem(id: string, focus: boolean, maxZoom?: number): boolean {
    const effectiveMaxZoom = boardPolicy.effectiveRevealMaxZoom(maxZoom, this.revealMaxZoom)
    const target = this.value && this.canReveal ? revealTarget(this.value, this.shapeCache.value.shapes, id) : undefined
    if (!target) return false
    const request = boardPolicy.revealRequest(target, { width: this.clientWidth, height: this.clientHeight }, effectiveMaxZoom)
    this.setView(request.view)
    this.pendingReveal = request.pendingReveal
    if (focus) this.boardFocus.afterReveal(id)
    return true
  }
  private entityNode(id: string): HTMLElement | undefined {
    return this.mounts.nodes.get(id) ?? this.decorations.focusNode(id)
  }
  private get canReveal(): boolean {
    return this.clientWidth > 96 && this.clientHeight > 96
  }
  private fitInitial() {
    if (this.initialFitDone || this.viewWasSet || !this.value) return
    if (!this.canReveal) return
    this.initialFitDone = true
    this.fitAll()
  }
  private measure() {
    const viewport = { width: this.clientWidth, height: this.clientHeight }
    if (viewport.width === this.currentView.viewport.width && viewport.height === this.currentView.viewport.height) return
    this.setView({ ...this.currentView, viewport })
    this.fitInitial()
  }
  private setView(value: BoardView) {
    this.pendingReveal = undefined
    this.currentView = { ...value, pan: { ...value.pan }, viewport: { ...value.viewport } }
    this.render()
    this.viewEvents.schedule(() => ({ view: this.currentView }))
  }
  private render() {
    const board = this.value
    if (!board) {
      this.mounts.clear()
      this.decorations.clear()
      return
    }
    this.decorations.render(board, this.currentView)
    this.shapeCache.update(board, (address) => this.resolutions.outcome(address), this.currentView.zoom)
    const half = new Set(
      visibleItems(
        board,
        this.shapeCache.value.shapes,
        this.currentView,
        Math.max(this.currentView.viewport.width, this.currentView.viewport.height) / 2,
      ).map((item) => item.id),
    )
    const full = new Set(
      visibleItems(
        board,
        this.shapeCache.value.shapes,
        this.currentView,
        Math.max(this.currentView.viewport.width, this.currentView.viewport.height),
      ).map((item) => item.id),
    )
    const soundHandles = new Map(board.items.filter((item) => item.kind === 'sound').map((item, index) => [item.id, String(index)]))
    for (const item of board.items) {
      const mounted = this.mounts.nodes.has(item.id)
      if (!boardPolicy.shouldMountItem(mounted, half.has(item.id), full.has(item.id))) {
        if (mounted) this.mounts.unmount(item.id)
        continue
      }
      const node = this.mounts.nodes.get(item.id) ?? this.mounts.mount(item)
      placeBoardItem(node, this.currentView, item, this.shapeCache.value.shapes.items[item.id], this.titles)
      this.paintItem(node, item, soundHandles.get(item.id))
      this.resolve(item)
    }
  }

  private paintItem(node: HTMLElement, item: BoardItem, soundPlacement?: string) {
    const outcome = this.resolutions.outcome(item.address)
    const name = this.names.name(item, this.resolutions.namingOutcome(item.address))
    node.setAttribute('aria-label', name || item.kind)
    this.chrome.render(item)
    const tier = boardPolicy.boardTier(item.width * this.currentView.zoom, this.threshold)
    this.painter.paint(node, item, outcome, tier, (error) => this.fail(item, error), this.frameInputs, soundPlacement)
  }
  private resolve(item: BoardItem) {
    this.resolutions.request(
      item,
      (resolvedItem, outcome) => this.resolutionSettled(resolvedItem, outcome),
      (failedItem, error) => this.fail(failedItem, error),
    )
  }
  private resolutionSettled(resolvedItem: BoardItem, outcome: boardPolicy.BoardResolutionOutcome) {
    const fact = boardPolicy.boardItemFact(outcome)
    const shape = fact ? resolvedShape(fact) : undefined
    const pendingItem = this.pendingReveal ? this.items.get(this.pendingReveal.id) : undefined
    const resolvedId = pendingItem?.address === resolvedItem.address ? pendingItem.id : undefined
    const refit = boardPolicy.shouldRefitReveal(
      this.pendingReveal?.id,
      resolvedId,
      this.pendingReveal?.height ?? 0,
      pendingItem && shape ? itemHeight(pendingItem, shape) : (this.pendingReveal?.height ?? 0),
    )
    if (refit && resolvedId) {
      const maxZoom = this.pendingReveal?.maxZoom
      if (this.value) this.shapeCache.update(this.value, (address) => this.resolutions.outcome(address), this.currentView.zoom)
      this.revealItem(resolvedId, false, maxZoom)
    } else this.render()
    if (outcome.status === 'unavailable' || (outcome.status === 'resolved' && outcome.value.title))
      this.dispatchEvent(boardEvent('segnavia-board-names'))
  }
  private fail(item: BoardItem, error: unknown) {
    if (!this.resolutions.fail(item)) return
    for (const current of this.value?.items ?? []) if (current.address === item.address) this.painter.dispose(current.id)
    this.dispatchEvent(boardEvent('segnavia-board-error', { item, error }))
    this.render()
  }
}
