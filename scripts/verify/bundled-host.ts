// A host bundles the built packages with its own settings: its bundler renames
// functions and splits them over files. The page scripts must still run.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { type Browser, chromium, type Page } from 'playwright-core'
import { rolldown } from 'rolldown'
import { printedPagesViewerFixture } from '../build-printed-pages-viewer-demo.ts'

type Check = (what: string, ok: boolean, detail?: string) => void

const ROOT = path.resolve(import.meta.dirname, '../..')
const built = (file: string) => JSON.stringify(path.join(ROOT, 'packages', file))

const ENTRY = `import ${built('frame/dist/printed-pages-entry.js')}
import { printedPageDocument } from ${built('frame/dist/printed-page-document.js')}
const fixture = ${JSON.stringify(printedPagesViewerFixture)}
const viewer = document.querySelector('segnavia-printed-pages')
window.failures = []
viewer.addEventListener('error', (event) => window.failures.push(event.message))
viewer.fonts = { source: { font: async () => ({ family: 'sans-serif', faces: [], generic: 'sans-serif', present: true }) } }
viewer.document = fixture
window.hostState = () => ({ pages: viewer.pageCount ?? 0, frames: viewer.querySelectorAll('iframe').length, failures: window.failures })
window.composeDocument = () => printedPageDocument(fixture, { nonce: 'bundled' })
`

async function bundle(directory: string, keepNames: boolean): Promise<void> {
  const entry = path.join(directory, 'entry.js')
  writeFileSync(entry, ENTRY)
  const build = await rolldown({ input: entry, platform: 'browser', logLevel: 'silent' })
  await build.write({
    dir: path.join(directory, 'site'),
    format: 'esm',
    minify: true,
    keepNames,
    codeSplitting: {
      groups: [
        { name: 'format', test: /packages[\\/]format[\\/]/ },
        { name: 'frame', test: /packages[\\/]frame[\\/]/ },
      ],
    },
  })
  await build.close()
}

const PAGE_SHELL =
  '<!doctype html><segnavia-printed-pages style="display:block;inline-size:900px;block-size:500px"></segnavia-printed-pages>' +
  '<script type="module" src="entry.js"></script>'

interface HostState {
  pages: number
  frames: number
  failures: string[]
}

async function serve(work: string): Promise<{ origin: string; close: () => void }> {
  const server = createServer((request, response) => {
    if (request.url?.endsWith('/')) {
      response.setHeader('content-type', 'text/html')
      response.end(PAGE_SHELL)
      return
    }
    try {
      const body = readFileSync(path.join(work, path.normalize(request.url ?? '/')))
      response.setHeader('content-type', 'text/javascript')
      response.end(body)
    } catch {
      response.statusCode = 404
      response.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('The bundled host server has no port.')
  return { origin: `http://127.0.0.1:${String(address.port)}`, close: () => server.close() }
}

async function checkPreview(page: Page, errors: readonly string[], shape: string, check: Check): Promise<void> {
  const shownOrFailed = 'window.hostState?.().failures.length > 0 || (window.hostState?.().pages >= 12 && window.hostState().frames > 0)'
  await page.waitForFunction(shownOrFailed, undefined, { timeout: 30_000 }).catch(() => undefined)
  const shown = await page
    .evaluate<HostState>('window.hostState()')
    .catch((): HostState => ({ pages: 0, frames: 0, failures: ['the viewer never started'] }))
  check(
    `a minified split host build ${shape} previews printed pages`,
    shown.pages >= 12 && shown.frames > 0 && shown.failures.length === 0 && errors.length === 0,
    [...errors, ...shown.failures, `${String(shown.pages)} pages`].join('; '),
  )
}

// The string a server composes, opened as its own page.
async function checkComposed(browser: Browser, html: string, shape: string, check: Check): Promise<void> {
  const composed = await browser.newPage()
  const errors: string[] = []
  composed.on('pageerror', (error) => errors.push(error.message))
  await composed.setContent(html)
  const settled =
    "document.documentElement.getAttribute('data-segnavia-compose-failure') ?? " +
    "(document.documentElement.hasAttribute('data-segnavia-composed') ? 'composed' : null)"
  const outcome = await composed
    .waitForFunction(settled, undefined, { timeout: 30_000 })
    .then(async (handle) => String(await handle.jsonValue()))
    .catch(() => 'never composed')
  check(
    `a minified split host build ${shape} composes a printed document`,
    outcome === 'composed' && errors.length === 0,
    [...errors, outcome].join('; '),
  )
  await composed.close()
}

interface Host {
  browser: Browser
  origin: string
  work: string
}

async function checkShape({ browser, origin, work }: Host, keepNames: boolean, check: Check): Promise<void> {
  const shape = keepNames ? 'with keepNames' : 'without keepNames'
  const directory = path.join(work, keepNames ? 'kept' : 'renamed')
  mkdirSync(directory)
  await bundle(directory, keepNames)
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`${origin}/${path.basename(directory)}/site/`)
  await checkPreview(page, errors, shape, check)
  const html = await page.evaluate<string>('window.composeDocument()').catch(String)
  await checkComposed(browser, html, shape, check)
  await page.close()
}

export async function verifyBundledHost(executablePath: string, check: Check): Promise<void> {
  const work = mkdtempSync(path.join(tmpdir(), 'segnavia-bundled-host-'))
  const server = await serve(work)
  const browser = await chromium.launch({ executablePath })
  try {
    for (const keepNames of [true, false]) await checkShape({ browser, origin: server.origin, work }, keepNames, check)
  } finally {
    await browser.close()
    server.close()
    rmSync(work, { recursive: true, force: true })
  }
}
