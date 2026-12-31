import {
  type Deck,
  type Device,
  type Folio,
  type FontFailure,
  firstStrongDirection,
  type OriginApproval,
  type PixelSize,
  type PreflightProfile,
  type Slide,
} from '@segnavia/format'
import { applyLanguageStyles, expandLogoMotifs, MotifRefusedError } from '@segnavia/html'
import {
  type BuiltFrameDocument,
  buildFrameDocument,
  type FormsOption,
  frameSandbox,
  frameStyleSheets,
  newNonce,
  StyleSheetRefusedError,
} from './bridge.ts'
import type { DeckController, ResolvedContent } from './controller.ts'
import { frameBrandLogo } from './frame-style-sheets.ts'
import type { FrameTitle } from './frame-title.ts'
import { type ServedFrameKind, type ServeFrame, writeFrameDocument } from './frame-write.ts'
import { annotationFocusBox, fitImage, imageFrameStyle } from './image-fit.ts'
import { LAYOUT_FRAME_ATTRIBUTE, type LoadedLayoutScript, layoutsUsed, loadLayoutScripts } from './layout.ts'
import { recordFrameScripts } from './link-follow.ts'
import { type PreparedSlots, slotHtml } from './slot-render.ts'
import { annotationSvg } from './svg.ts'

const canvasLayouts = new WeakMap<HTMLElement, (size: PixelSize) => void>()

interface StageCanvasOptions {
  css: string
  csp: string
  forms?: FormsOption | undefined
  origins?: Iterable<OriginApproval> | undefined
  fontCss?: string | undefined
  fontFailures?: FontFailure[] | undefined
  frameTitle: FrameTitle
  loaded: () => void
  slots?: PreparedSlots | undefined
  bridge?: boolean | undefined
  bridgeForHost?: boolean | undefined
  folio: Folio
  failed?: (error: Error) => void
  preflight?: PreflightProfile | undefined
  layoutScripts?: readonly LoadedLayoutScript[] | undefined
  serveFrame?: ServeFrame | undefined
  reportLinks?: boolean | undefined
  kind?: Extract<ServedFrameKind, 'slide' | 'thumbnail'> | undefined
  device?: Device | undefined
  size?: PixelSize | undefined
}

type ShotContent = Extract<ResolvedContent, { kind: 'shot' }>

export function shotContentForDevice(content: ShotContent, device: Device): ShotContent {
  const selected = device === 'desktop' ? undefined : content.deviceShots?.[device]
  return selected ? { ...content, src: selected.src, shot: selected.shot } : content
}

function htmlFrameDocument(deck: Deck, html: string, options: StageCanvasOptions): BuiltFrameDocument | undefined {
  try {
    const { logo, owner } = frameBrandLogo(deck)
    const expanded = expandLogoMotifs(html, logo, owner)
    return buildFrameDocument(applyLanguageStyles(slotHtml(expanded, options.slots), deck), {
      scripts: deck.scripts,
      nonce: newNonce(),
      dir: deck.dir,
      lang: deck.lang,
      fonts: deck.style?.fonts,
      sheets: frameStyleSheets(deck.style, deck.brand, options.fontCss),
      css: options.css,
      csp: options.csp || undefined,
      origins: options.origins,
      fontFailures: options.fontFailures,
      reportHeight: false,
      bridge: options.bridgeForHost ? true : options.bridge,
      bridgeForHost: options.bridgeForHost,
      preflight: options.preflight,
      layoutScripts: options.layoutScripts,
      reportLinks: options.reportLinks,
    })
  } catch (error) {
    if (!(error instanceof StyleSheetRefusedError || error instanceof MotifRefusedError) || !options.failed) throw error
    options.failed(error)
    return undefined
  }
}

function writeFrame(iframe: HTMLIFrameElement, document: BuiltFrameDocument, options: StageCanvasOptions): void {
  void writeFrameDocument(iframe, document, options.kind ?? 'slide', options.serveFrame, () =>
    iframe.addEventListener('load', options.loaded, { once: true }),
  ).catch((reason) => options.failed?.(reason instanceof Error ? reason : new Error(String(reason))))
}

function refusalLayoutScript(html: string, reason: unknown): LoadedLayoutScript {
  const name = layoutsUsed(html)[0] ?? 'selected'
  const message = reason instanceof Error ? reason.message : String(reason)
  return { name, script: `throw new Error(${JSON.stringify(message)})`, priority: 0, order: 0, selects: '*' }
}

function writeHtmlFrame(iframe: HTMLIFrameElement, deck: Deck, html: string, options: StageCanvasOptions): boolean {
  recordFrameScripts(iframe, deck.scripts)
  if (layoutsUsed(html).length === 0) {
    const srcdoc = htmlFrameDocument(deck, html, { ...options, layoutScripts: [] })
    if (srcdoc !== undefined) writeFrame(iframe, srcdoc, options)
    return srcdoc !== undefined
  }
  if (htmlFrameDocument(deck, html, { ...options, layoutScripts: [] }) === undefined) return false
  iframe.setAttribute(LAYOUT_FRAME_ATTRIBUTE, '')
  void loadLayoutScripts(html).then(
    (layoutScripts) => {
      const srcdoc = htmlFrameDocument(deck, html, { ...options, layoutScripts })
      if (srcdoc !== undefined) writeFrame(iframe, srcdoc, options)
    },
    (error) => {
      const failure = error instanceof Error ? error : new Error(String(error))
      options.failed?.(failure)
      const srcdoc = htmlFrameDocument(deck, html, { ...options, layoutScripts: [refusalLayoutScript(html, failure)] })
      if (srcdoc !== undefined) writeFrame(iframe, srcdoc, options)
    },
  )
  return true
}

export function layoutStageCanvas(canvas: HTMLElement, size: PixelSize) {
  canvas.style.inlineSize = `${size.width}px`
  canvas.style.blockSize = `${size.height}px`
  canvas.style.marginBlockStart = `${-size.height / 2}px`
  canvas.style.marginInlineStart = `${-size.width / 2}px`
  canvasLayouts.get(canvas)?.(size)
}

function stageCanvasContent(
  controller: DeckController,
  deck: Deck,
  slide: Slide,
  content: ResolvedContent,
  options: StageCanvasOptions & { size: PixelSize },
): HTMLElement {
  const size = options.size
  const canvas = document.createElement('div')
  canvas.className = 'segnavia-stage__canvas'
  canvas.dataset.slideId = slide.id
  canvas.style.overflow = 'hidden'
  if (content.kind === 'html' || content.kind === 'url') {
    const iframe = document.createElement('iframe')
    iframe.className = 'segnavia-stage__frame'
    // A URL slide's host-served document is outside the frame policy that blocks form submission.
    iframe.setAttribute(
      'sandbox',
      options.bridge === false ? '' : frameSandbox(content.kind === 'url' ? 'refuse' : deck.scripts, options.forms),
    )
    iframe.title = options.frameTitle(deck.title, options.folio.number)
    if (content.kind === 'html') {
      if (!writeHtmlFrame(iframe, deck, content.html, options)) {
        layoutStageCanvas(canvas, size)
        return canvas
      }
    } else {
      iframe.addEventListener('load', options.loaded, { once: true })
      iframe.src = controller.url(content.src)
    }
    canvas.append(iframe)
  } else {
    const layer = document.createElement('div')
    layer.className = 'segnavia-stage__media'
    layer.style.position = 'absolute'
    layer.style.inset = '0 auto auto 0'
    layer.style.transformOrigin = '0 0'
    const image = document.createElement('img')
    image.className = 'segnavia-stage__image'
    image.alt = content.kind === 'image' ? content.alt : content.shot.title
    image.dir = firstStrongDirection(image.alt) ?? 'auto'
    image.addEventListener('error', () => options.failed?.(new Error(`The image for slide "${slide.id}" could not be loaded.`)), {
      once: true,
    })
    image.style.display = 'block'
    let imageSize: PixelSize | undefined = content.kind === 'image' ? undefined : content.shot.size
    let slideSize: PixelSize = size
    const position = () => {
      if (!imageSize) return
      const focus = content.kind === 'shot' ? annotationFocusBox(imageSize, content.shot.annotations) : undefined
      const placement = fitImage(slideSize, imageSize, content.fit ?? deck.fit, focus, content.frame ?? deck.frame)
      layer.style.inlineSize = `${imageSize.width}px`
      layer.style.blockSize = `${imageSize.height}px`
      layer.style.transform = `translate(${placement.x}px, ${placement.y}px) scale(${placement.scale})`
      image.style.inlineSize = `${imageSize.width}px`
      image.style.blockSize = `${imageSize.height}px`
      Object.assign(image.style, imageFrameStyle(placement, slideSize))
    }
    canvasLayouts.set(canvas, (size) => {
      slideSize = size
      position()
    })
    if (content.kind === 'image') {
      image.addEventListener(
        'load',
        () => {
          imageSize = { width: image.naturalWidth, height: image.naturalHeight }
          position()
          options.loaded()
        },
        { once: true },
      )
    } else {
      position()
      image.addEventListener('load', options.loaded, { once: true })
    }
    image.src = controller.url(content.src)
    layer.append(image)
    if (content.kind === 'shot') {
      const annotations = document.createElement('div')
      annotations.className = 'segnavia-stage__annotations'
      annotations.style.position = 'absolute'
      annotations.style.inset = '0'
      annotations.style.inlineSize = `${content.shot.size.width}px`
      annotations.style.blockSize = `${content.shot.size.height}px`
      annotations.innerHTML = annotationSvg(content.shot.size, content.shot.annotations, 'currentColor')
      layer.append(annotations)
    }
    canvas.append(layer)
  }
  layoutStageCanvas(canvas, size)
  return canvas
}

export function stageCanvas(
  controller: DeckController,
  deck: Deck,
  slide: Slide,
  content: ResolvedContent,
  options: StageCanvasOptions,
): HTMLElement {
  const shown = content.kind === 'shot' ? shotContentForDevice(content, options.device ?? 'desktop') : content
  return stageCanvasContent(controller, deck, slide, shown, { ...options, size: options.size ?? deck.size })
}
