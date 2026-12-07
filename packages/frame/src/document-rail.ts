import type { Page, Print, SlotsOptions } from '@segnavia/format'
import { loadThumbnailPageValue } from './document-value-load.ts'
import type { FontsOptions } from './page-fonts.ts'
import { railSelection } from './rail-navigation.ts'
import { RAIL_REORDER_CSS, RailReorder, type RailReorderIntent } from './rail-reorder.ts'
import type { SegnaviaThumbnail } from './thumbnail.ts'

// Document authoring is outside the styled viewing layer. Keep its existing
// plain token defaults private so controls-style.ts can remain appearance-free.
const DOCUMENT_RAIL_CORNERS = `:host{
  --_radius:var(--segnavia-radius,12px);
  --_radius-control:calc(var(--_radius) * 5 / 6);
  --_radius-panel-button:calc(var(--_radius) * 7 / 12);
  --_radius-mark:calc(var(--_radius) * 1 / 3);
  --_radius-line:calc(var(--_radius) * 1 / 6);
}`

const CSS = `${DOCUMENT_RAIL_CORNERS}
:host{display:block;inline-size:var(--segnavia-rail-size,160px);min-block-size:0;color:var(--segnavia-ink,CanvasText)}
ol{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;max-block-size:100vh;overflow:auto;list-style:none;margin:0;padding:12px}
li{flex:none;position:relative}button{font:inherit}
.item-settings{box-sizing:border-box;inline-size:100%;min-block-size:36px;padding:6px 10px;border:1px solid var(--segnavia-line,color-mix(in srgb,CanvasText 18%,transparent));border-radius:var(--_radius-panel-button);background:var(--segnavia-surface,Canvas);color:var(--segnavia-ink,CanvasText);cursor:pointer;unicode-bidi:isolate}
button[data-index]{all:unset;box-sizing:border-box;display:block;inline-size:100%;cursor:pointer;border-radius:var(--_radius-control);position:relative}
button:focus-visible{outline:2px solid var(--segnavia-accent,#356ae6);outline-offset:2px}
.preview{position:relative;display:block;overflow:hidden;inline-size:100%;aspect-ratio:var(--_page-aspect);border:1px solid var(--segnavia-line,color-mix(in srgb,CanvasText 18%,transparent));border-radius:inherit;background:var(--segnavia-surface,Canvas)}
[aria-selected="true"] .preview{border:2px solid var(--segnavia-accent,#356ae6)}
segnavia-thumbnail{inline-size:100%;block-size:100%;pointer-events:none}
${RAIL_REORDER_CSS}
.number{position:absolute;z-index:2;inset-inline-start:6px;inset-block-end:5px;min-inline-size:1.5em;padding:1px 4px;border-radius:var(--_radius-mark);background:color-mix(in srgb,Canvas 84%,transparent);color:CanvasText;font:600 11px/1.4 system-ui;text-align:center}
`

export class SegnaviaDocumentRail extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' })
  private pages: readonly Page[] = []
  private selected = 0
  private reorder = new RailReorder({
    root: this.root,
    count: () => this.pages.length,
    horizontal: () => false,
    direction: () => (getComputedStyle(this).direction === 'rtl' ? 'rtl' : 'ltr'),
    buttons: () => this.buttons(),
    excludes: () => false,
  })
  private selectPage: (index: number) => void = () => {}
  private itemSettings: { label: string; open: () => void } | null = null
  private slotOptions: SlotsOptions | undefined
  private fontOptions: FontsOptions | undefined

  constructor() {
    super()
    this.root.innerHTML = `<style>${CSS}</style><ol part="rail"></ol>`
  }

  connectedCallback() {
    this.setAttribute('role', 'listbox')
    this.setAttribute('aria-label', 'Pages')
    this.root.addEventListener('click', this.clicked)
    this.root.addEventListener('keydown', this.keydown as EventListener)
    this.reorder.attach()
  }

  get slots(): SlotsOptions | undefined {
    return this.slotOptions
  }

  set slots(value: SlotsOptions | undefined) {
    if (this.slotOptions === value) return
    this.slotOptions = value
    for (const thumbnail of this.thumbnails()) thumbnail.slots = value
  }

  get fonts(): FontsOptions | undefined {
    return this.fontOptions
  }

  set fonts(value: FontsOptions | undefined) {
    if (this.fontOptions === value) return
    this.fontOptions = value
    for (const thumbnail of this.thumbnails()) thumbnail.fonts = value
  }

  configure(pages: readonly Page[], print: Print | null, css: string, select: (index: number) => void) {
    this.pages = pages
    this.selectPage = select
    const list = this.root.querySelector('ol') as HTMLOListElement
    list.replaceChildren()
    if (this.itemSettings) {
      const item = document.createElement('li')
      item.dataset.itemSettings = ''
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'item-settings'
      button.textContent = this.itemSettings.label
      button.setAttribute('aria-label', this.itemSettings.label)
      item.append(button)
      list.append(item)
    }
    pages.forEach((page, index) => {
      const item = document.createElement('li')
      if (page.id) item.dataset.pageId = page.id
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.index = String(index)
      button.setAttribute('role', 'option')
      button.setAttribute('aria-label', `Page ${index + 1} of ${pages.length}`)
      const preview = document.createElement('span')
      preview.className = 'preview'
      const thumbnail = document.createElement('segnavia-thumbnail') as SegnaviaThumbnail
      loadThumbnailPageValue(thumbnail, page)
      thumbnail.print = print
      thumbnail.css = css
      thumbnail.slots = this.slotOptions
      thumbnail.fonts = this.fontOptions
      preview.append(thumbnail)
      const number = document.createElement('span')
      number.className = 'number'
      number.part.add('thumbnail-number')
      number.textContent = String(index + 1)
      button.append(preview, number)
      item.append(button)
      list.append(item)
    })
    this.reorder.sync()
    this.setSelected(Math.min(this.selected, Math.max(0, pages.length - 1)))
  }

  setReorderEnabled(enabled: boolean) {
    this.reorder.setEnabled(enabled)
  }

  setItemSettings(label: string | null, open: (() => void) | null) {
    this.itemSettings = label && open ? { label, open } : null
  }

  subscribeReorder(listener: (intent: RailReorderIntent) => void): () => void {
    return this.reorder.subscribe(listener)
  }

  setSelected(index: number) {
    this.selected = index
    for (const button of this.buttons()) {
      const current = Number(button.dataset.index) === index
      button.tabIndex = current ? 0 : -1
      button.setAttribute('aria-selected', String(current))
      button.setAttribute('part', current ? 'thumbnail thumbnail-current' : 'thumbnail')
      if (current) button.scrollIntoView({ block: 'nearest' })
    }
  }

  private buttons() {
    return [...this.root.querySelectorAll<HTMLButtonElement>('button[data-index]')]
  }

  private thumbnails() {
    return [...this.root.querySelectorAll<SegnaviaThumbnail>('segnavia-thumbnail')]
  }

  private clicked = (event: Event) => {
    if ((event.target as Element).closest('.item-settings')) {
      this.itemSettings?.open()
      return
    }
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-index]')
    if (!button) return
    const index = Number(button.dataset.index)
    this.setSelected(index)
    this.selectPage(index)
  }

  private keydown = (event: KeyboardEvent) => {
    const direction = getComputedStyle(this).direction === 'rtl' ? 'rtl' : 'ltr'
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const next = railSelection(this.selected, event.key, this.pages.length, false, direction)
    if (next === this.selected) return
    event.preventDefault()
    this.setSelected(next)
    this.buttons()[next]?.focus()
  }
}
