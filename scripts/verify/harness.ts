// What every browser check shares: the published site, one Chromium page,
// and a check that records its result and what it saw.

import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { type Browser, chromium, type Page } from 'playwright-core'
import { chromiumPath } from '../chromium-path.ts'

export const ROOT = path.resolve(import.meta.dir, '../..')
export const SITE = path.join(ROOT, 'out/site')
export const EVIDENCE = path.join(ROOT, 'out/evidence')
export const BOUNDED_WAIT_MS = 5000

export interface Harness {
  page: Page
  url(path: string): string
  check(what: string, ok: boolean, detail?: string): void
  // The data attributes an element mirrors its state into.
  state(selector: string): Promise<Record<string, string | undefined>>
  // The test runs in the page, so it can use only its own arguments: pass
  // anything it needs as `arg`.
  waitFor<A = undefined>(
    selector: string,
    test: (data: DOMStringMap, arg: A) => boolean,
    options?: { arg?: A; timeout?: number },
  ): Promise<void>
  // A real click at the center of a frame, as a presenter makes. Playwright's
  // element click misplaces a target inside a scaled, sandboxed frame.
  clickFrame(selector: string): Promise<void>
  evidence(name: string): Promise<void>
  failures(): number
  errors: string[]
  releaseHeldFrames(): void
  close(): Promise<void>
}

export async function openHarness(): Promise<Harness> {
  mkdirSync(EVIDENCE, { recursive: true })
  const heldFrames = new Set<ReadableStreamDefaultController<Uint8Array>>()
  const servedFrames = new Map<string, { html: string; policy: string }>()
  let servedFrameId = 0
  const server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const url = new URL(request.url)
      if (url.pathname === '/served-frame' && request.method === 'POST') {
        const id = String(++servedFrameId)
        servedFrames.set(id, { html: await request.text(), policy: request.headers.get('x-segnavia-policy') ?? '' })
        return new Response(`/served-frame/${id}`)
      }
      if (url.pathname.startsWith('/served-frame/')) {
        const id = url.pathname.slice('/served-frame/'.length)
        const frame = servedFrames.get(id)
        if (!frame) return new Response('Not found', { status: 404 })
        servedFrames.delete(id)
        return new Response(frame.html, {
          headers: { 'content-type': 'text/html; charset=utf-8', ...(frame.policy ? { 'content-security-policy': frame.policy } : {}) },
        })
      }
      if (url.pathname === '/held-frame.html') {
        const background = url.searchParams.has('red') ? 'rgb(255,0,0)' : 'rgb(88,28,135)'
        const encoder = new TextEncoder()
        let heldController: ReadableStreamDefaultController<Uint8Array> | undefined
        return new Response(
          new ReadableStream({
            start(controller) {
              heldController = controller
              heldFrames.add(controller)
              controller.enqueue(
                encoder.encode(
                  `<!doctype html><style>html{background:${background}}</style><body style="margin:0;height:100vh;display:grid;place-items:center;color:white">held</body>`,
                ),
              )
            },
            cancel() {
              if (heldController) heldFrames.delete(heldController)
            },
          }),
          { headers: { 'content-type': 'text/html; charset=utf-8' } },
        )
      }
      const file = Bun.file(path.join(SITE, path.normalize(url.pathname.replace(/^\/$/, '/index.html'))))
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 })
    },
  })
  const browser: Browser = await chromium.launch({
    executablePath: chromiumPath(),
    // Recorded narration plays without a gesture, as it would after a click on Play.
    args: ['--autoplay-policy=no-user-gesture-required'],
  })
  const context = await browser.newContext({ viewport: { width: 1280, height: 816 } })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  // Every message a page receives, so a check that waited in vain can say
  // what did arrive.
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.defineProperty(window, '__messages', { value: seen })
    window.addEventListener('message', (event) => seen.push(String((event.data as { type?: unknown })?.type)))
  })
  let failed = 0
  return {
    page,
    errors,
    releaseHeldFrames() {
      for (const controller of heldFrames) controller.close()
      heldFrames.clear()
    },
    url: (file) => `http://localhost:${server.port}/${file}`,
    check(what, ok, detail = '') {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`)
      if (!ok) failed++
    },
    state: (selector) => page.locator(selector).evaluate((element: HTMLElement) => ({ ...element.dataset })),
    async waitFor(selector, test, options = {}) {
      await page
        .waitForFunction(
          ([css, body, arg]) => {
            const element = document.querySelector(css as string) as HTMLElement | null
            // The test arrives as source, since a function cannot cross into the page.
            return element ? new Function('data', 'arg', `return (${body})(data, arg)`)(element.dataset, arg) : false
          },
          [selector, test.toString(), options.arg] as const,
          { timeout: options.timeout ?? 20000 },
        )
        .catch(() => {})
    },
    async clickFrame(selector) {
      const box = await page.locator(selector).boundingBox({ timeout: 20000 })
      if (!box) throw new Error(`${selector} has no box to click.`)
      const frame = await (await page.locator(selector).elementHandle())?.contentFrame()
      if (!frame) throw new Error(`${selector} has no frame to focus.`)
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      await frame.evaluate(() => {
        ;(window as unknown as { __segnaviaPointerEntered?: boolean }).__segnaviaPointerEntered = false
        addEventListener(
          'pointermove',
          () => {
            ;(window as unknown as { __segnaviaPointerEntered?: boolean }).__segnaviaPointerEntered = true
          },
          { once: true },
        )
      })
      // A stationary pointer can leave Chromium's out-of-process frame hit test
      // on the frame owner. Entering the child first proves the click will reach it.
      await page.mouse.move(0, 0)
      await page.mouse.move(point.x, point.y)
      await frame
        .waitForFunction(() => (window as unknown as { __segnaviaPointerEntered?: boolean }).__segnaviaPointerEntered === true, undefined, {
          timeout: BOUNDED_WAIT_MS,
        })
        .catch(() => {
          throw new Error(`${selector} did not receive the pointer within ${BOUNDED_WAIT_MS} ms.`)
        })
      await page.mouse.click(point.x, point.y)
      // A sandboxed frame runs in its own process, so focus reaches it after
      // the click returns. A key pressed before then goes to the host page.
      await frame
        .waitForFunction(() => document.hasFocus(), undefined, { timeout: BOUNDED_WAIT_MS })
        .catch(() => {
          throw new Error(`${selector} did not take focus within ${BOUNDED_WAIT_MS} ms of the click.`)
        })
    },
    evidence: async (name) => {
      await page.screenshot({ path: path.join(EVIDENCE, name) })
    },
    failures: () => failed,
    async close() {
      await browser.close()
      server.stop()
    },
  }
}
