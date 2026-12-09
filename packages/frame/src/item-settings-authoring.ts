import type { Fill, FillValues, SlotDeclaration, SlotValue } from '@segnavia/format'
import { cloneFill, cloneFills, isProvisionalFillId, sameFill } from './item-settings-fills.ts'
import type { ItemSettingsLabels } from './item-settings-labels.ts'
import { FillSaveQueue } from './item-settings-save.ts'

export interface ItemSettingsHandlers {
  createFill(input: { label: string }): Promise<Fill>
  saveFill(fill: Fill): Promise<void>
  saveOverrides?(values: FillValues): Promise<void>
  deleteFill(id: string): Promise<void>
  pickAsset?: (slot: SlotDeclaration) => Promise<SlotValue | undefined>
}

export interface ItemSettingsErrorDetail {
  operation: 'createFill' | 'saveFill' | 'saveOverrides' | 'deleteFill'
  fillId: string | null
  message: string
  error: unknown
}

export interface ItemSettingsAuthoringHost {
  fills: Fill[]
  fill: string | null
  overrides: FillValues
  labels: ItemSettingsLabels
  emitSelect(id: string): void
  refresh(): void
  disconnectAuthoring(): void
}

interface PendingCreate {
  promise: Promise<Fill | null>
  deleted: boolean
  draft: Fill
}

export class ItemSettingsController extends EventTarget {
  private queue: FillSaveQueue
  private overrideQueue: FillSaveQueue
  private pending = new Map<string, PendingCreate>()
  private stopped = false

  private host: ItemSettingsAuthoringHost
  private handlers: ItemSettingsHandlers

  constructor(host: ItemSettingsAuthoringHost, handlers: ItemSettingsHandlers) {
    super()
    this.host = host
    this.handlers = handlers
    this.queue = new FillSaveQueue(
      (fill) => this.handlers.saveFill(fill),
      (fill) => {
        this.host.fills = this.host.fills.map((item) => (item.id === fill.id ? cloneFill(fill) : item))
      },
      (id, error) => this.error('saveFill', id, error),
    )
    this.overrideQueue = new FillSaveQueue(
      (fill) => this.handlers.saveOverrides?.(fill.values) ?? Promise.resolve(),
      (fill) => {
        this.host.overrides = fill.values
      },
      (_id, error) => this.error('saveOverrides', null, error),
    )
    this.seedFills(host.fills)
    this.seedOverrides(host.overrides)
  }

  /**
   * Seeds the host's fill list and returns the list the panel should show,
   * with any dirty or saving draft kept in place of its host value. The host
   * owns which fills exist, so a fill it omits is forgotten, pending save and all.
   * A fill still being created is not the host's yet, so it stays.
   */
  seedFills(fills: readonly Fill[]): Fill[] {
    const shown = fills.map((fill) => (isProvisionalFillId(fill.id) ? fill : this.queue.seed(fill)))
    this.queue.retain(new Set(fills.filter((fill) => !isProvisionalFillId(fill.id)).map((fill) => fill.id)))
    const listed = new Set(fills.map((fill) => fill.id))
    for (const [tempId, pending] of this.pending) {
      if (!pending.deleted && !listed.has(tempId)) shown.push(cloneFill(pending.draft))
    }
    return shown
  }

  get pickAsset(): ItemSettingsHandlers['pickAsset'] {
    return this.handlers.pickAsset
  }

  get canSaveOverrides(): boolean {
    return this.handlers.saveOverrides !== undefined
  }

  update(handlers: ItemSettingsHandlers) {
    this.handlers = handlers
    this.queue.setSave((fill) => this.handlers.saveFill(fill))
    this.overrideQueue.setSave((fill) => this.handlers.saveOverrides?.(fill.values) ?? Promise.resolve())
    this.host.refresh()
  }

  create(provisional: Fill) {
    const label = provisional.label ?? this.host.labels.newFill
    const pending: PendingCreate = { promise: Promise.resolve(null), deleted: false, draft: cloneFill(provisional) }
    pending.promise = this.handlers.createFill({ label }).then(
      (created) => this.created(provisional.id, created),
      (error: unknown) => this.createFailed(provisional.id, error),
    )
    this.pending.set(provisional.id, pending)
  }

  save(fill: Fill) {
    if (isProvisionalFillId(fill.id)) {
      const pending = this.pending.get(fill.id)
      if (pending) pending.draft = cloneFill(fill)
      return
    }
    this.queue.edit(fill)
  }

  seedOverrides(values: FillValues): FillValues {
    return this.overrideQueue.seed({ id: 'design', values }).values
  }

  saveDesign(values: FillValues) {
    if (!this.canSaveOverrides) return
    this.overrideQueue.edit({ id: 'design', values })
  }

  delete(id: string, previousFills: readonly Fill[], previousSelected: string | null) {
    if (isProvisionalFillId(id)) {
      const pending = this.pending.get(id)
      if (!pending) return
      pending.deleted = true
      void pending.promise.then((created) => created && this.deleteHost(created.id, previousFills, previousSelected))
      return
    }
    void this.deleteHost(id, previousFills, previousSelected)
  }

  async flush(): Promise<void> {
    await Promise.all([...this.pending.values()].map((pending) => pending.promise))
    await Promise.all([this.queue.flushAll(), this.overrideQueue.flushAll()])
  }

  detach() {
    this.stopped = true
    this.queue.dispose()
    this.overrideQueue.dispose()
    this.pending.clear()
    this.host.disconnectAuthoring()
  }

  private async created(tempId: string, created: Fill): Promise<Fill | null> {
    const pending = this.pending.get(tempId)
    this.pending.delete(tempId)
    if (this.stopped || !pending) return created
    if (pending.deleted) {
      const remaining = this.host.fills.filter((fill) => fill.id !== tempId)
      this.host.fills = remaining
      try {
        await this.handlers.deleteFill(created.id)
        this.queue.drop(created.id)
      } catch (error) {
        if (!this.stopped) {
          this.host.fills = [...remaining, cloneFill(created)]
          this.host.fill = created.id
          this.error('deleteFill', created.id, error)
        }
      }
      // This branch owns the host delete; returning null keeps the chained delete in delete() from repeating it.
      return null
    }
    const draft = pending.draft
    const merged = cloneFill(created)
    if (draft.label !== undefined) merged.label = draft.label
    merged.values = { ...draft.values }
    const selected = this.host.fill === tempId
    // The host may already list the created fill; then the provisional copy goes.
    const alreadyListed = this.host.fills.some((fill) => fill.id === merged.id)
    this.host.fills = alreadyListed
      ? this.host.fills.filter((fill) => fill.id !== tempId)
      : this.host.fills.map((fill) => (fill.id === tempId ? merged : fill))
    this.queue.seed(created)
    if (selected) {
      this.host.fill = merged.id
      this.host.emitSelect(merged.id)
    }
    if (!sameFill(merged, created)) this.queue.edit(merged)
    return created
  }

  private createFailed(tempId: string, error: unknown): null {
    this.pending.delete(tempId)
    if (this.stopped) return null
    const remaining = this.host.fills.filter((fill) => fill.id !== tempId)
    const selected = this.host.fill === tempId
    this.host.fills = remaining
    if (selected) this.host.fill = remaining[0]?.id ?? null
    this.error('createFill', null, error)
    return null
  }

  private async deleteHost(id: string, previousFills: readonly Fill[], previousSelected: string | null) {
    try {
      await this.handlers.deleteFill(id)
      this.queue.drop(id)
    } catch (error) {
      if (this.stopped) return
      this.host.fills = cloneFills(previousFills)
      this.host.fill = previousSelected
      this.error('deleteFill', id, error)
    }
  }

  private error(operation: ItemSettingsErrorDetail['operation'], fillId: string | null, error: unknown) {
    const detail: ItemSettingsErrorDetail = {
      operation,
      fillId,
      message: error instanceof Error ? error.message : String(error),
      error,
    }
    this.dispatchEvent(new CustomEvent<ItemSettingsErrorDetail>('authoring-error', { detail }))
  }
}
