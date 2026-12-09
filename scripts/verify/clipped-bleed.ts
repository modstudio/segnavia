import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { Document, MM_PER_PT, PX_PER_MM, pageFromDocument, printBoxes } from '@segnavia/format'
import type { OverflowReport, Renderer } from '@segnavia/render'
import { chromium } from 'playwright-core'
import { pageContentScale } from './pdf-content.ts'
import { readPpm } from './pdf-raster.ts'

const close = (left: number, right: number, tolerance: number) => Math.abs(left - right) <= tolerance

function ppmBounds(file: string, matches: (red: number, green: number, blue: number) => boolean): number[] | undefined {
  const { width, height, pixels } = readPpm(file)
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 3
      const red = pixels[pixel] ?? 255
      const green = pixels[pixel + 1] ?? 255
      const blue = pixels[pixel + 2] ?? 255
      if (matches(red, green, blue)) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
  }
  return right < left ? undefined : [left, top, right + 1, bottom + 1]
}

const ppmRedBounds = (file: string): number[] | undefined =>
  ppmBounds(file, (red, green, blue) => red >= 110 && red <= 130 && green < 10 && blue < 10)?.map((value) => value / 4)

function bottomMarkerComparison(
  file: string,
  screenInset: number | undefined,
  matches: (red: number, green: number, blue: number) => boolean,
): { ok: boolean; detail: string } {
  const image = readPpm(file)
  const marker = ppmBounds(file, matches)
  const pdfInset = marker ? image.height - (marker[3] ?? Number.NaN) : Number.NaN
  const expected = (screenInset ?? Number.NaN) * 4
  return { ok: close(pdfInset, expected, 1), detail: `pdf=${pdfInset}px, screen=${expected}px, viewport=${screenInset}px` }
}

const clipMarginHtml = (width: number) =>
  `<style>html{overflow:clip;overflow-clip-margin:100px}body{margin:0}.overflow{position:absolute;left:350px;width:${width}px;height:100px;background:black}</style><div id="clip-margin-overflow" class="overflow"></div>`

async function verifyClipMargin(
  renderer: Renderer,
  executablePath: string,
  check: (what: string, ok: boolean, detail?: string) => void,
): Promise<void> {
  let report: OverflowReport | undefined
  await renderer.pagePdf(
    {
      type: 'document',
      kind: 'page',
      print: { paper: { width: 300, height: 225, unit: 'pt' }, orientation: 'landscape' },
      children: [{ type: 'page', body: { html: clipMarginHtml(100) } }],
    },
    { effects: false, overflow: { report: (value) => (report = value) } },
  )
  const entry = report?.entries[0]
  check(
    'visible overflow inside an overflow clip margin raises the scale and stays in the report',
    (entry?.scale ?? 0) > 1 && entry?.elements.some((element) => element.locator === '#clip-margin-overflow') === true,
    `scale=${entry?.scale}, elements=${entry?.elements.map((element) => element.locator).join(',')}`,
  )

  const browser = await chromium.launch({ executablePath })
  try {
    const rawScale = async (width: number) => {
      const tab = await browser.newPage({ viewport: { width: 400, height: 300 } })
      await tab.setContent(clipMarginHtml(width))
      const scale = await pageContentScale(await tab.pdf({ width: '400px', height: '300px', printBackground: true }))
      await tab.close()
      return scale
    }
    const baseline = await rawScale(50)
    const overflow = await rawScale(100)
    check(
      'Chromium shrinks content visible inside an overflow clip margin without a counter-scale',
      overflow < baseline && close(baseline / overflow, 1.125, 0.000001),
      `baseline=${baseline}, overflow=${overflow}, shrink=${baseline / overflow}`,
    )
  } finally {
    await browser.close()
  }
}

async function verifyExactBottomAnchor(
  renderer: Renderer,
  work: string,
  check: (what: string, ok: boolean, detail?: string) => void,
): Promise<void> {
  const fixture = Document.parse({
    type: 'document',
    kind: 'page',
    size: 'fluid',
    print: { paper: { width: 126.98, height: 253.98, unit: 'mm' }, bleed: 0.01 },
    children: [
      {
        type: 'page',
        body: {
          html: '<style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%}#bottom{position:absolute;right:24px;bottom:45px;width:20px;height:20px;background:rgb(0,120,120)}</style><div id="bottom"></div>',
        },
      },
    ],
  })
  let screenInset: number | undefined
  await renderer.pageImage(fixture, {
    beforeOutput: async (tab) => {
      screenInset = await tab
        .locator('#bottom')
        .evaluate((element) => document.documentElement.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom)
    },
  })
  const file = path.join(work, 'exact-bottom.pdf')
  writeFileSync(file, await renderer.pagePdf(fixture))
  const raster = path.join(work, 'exact-bottom')
  execFileSync('pdftoppm', ['-f', '1', '-singlefile', '-r', '384', file, raster])
  const bottom = bottomMarkerComparison(
    `${raster}.ppm`,
    screenInset,
    (red, green, blue) => red < 10 && green >= 110 && green <= 130 && blue >= 110 && blue <= 130,
  )
  check('a bottom-anchored marker on an exact-size press page keeps its screen distance from the bottom', bottom.ok, bottom.detail)
}

export async function verifyClippedBleed(
  renderer: Renderer,
  work: string,
  executablePath: string,
  check: (what: string, ok: boolean, detail?: string) => void,
): Promise<void> {
  const fixture = Document.parse({
    type: 'document',
    kind: 'page',
    size: 'fluid',
    print: { paper: 'a5', orientation: 'portrait', bleed: 3 },
    children: [
      {
        type: 'page',
        body: {
          html: `<!doctype html><style>
      *{box-sizing:border-box}html,body{margin:0;width:100%;height:100%}body{overflow:hidden;position:relative}
      #trim{position:absolute;inset:var(--segnavia-bleed);overflow:hidden}
      #text{position:absolute;left:24px;top:20px;width:160px;height:24px;overflow:visible;background:rgb(120,0,0)}
      #marker{font:16px Arial,sans-serif}
      #bleed{position:absolute;right:-18px;bottom:12px;width:80px;height:80px;transform:rotate(20deg);background:black}
      #bottom{position:absolute;right:24px;bottom:45px;width:20px;height:20px;background:rgb(0,120,120)}
      #fixed{position:fixed;left:24px;bottom:45px;width:20px;height:20px;background:rgb(120,0,120)}
      @media print{html,body{width:auto;height:auto;min-height:0}body{position:fixed;inset:0}}
    </style><body><div id="trim"><svg id="text"><text id="marker" x="0" y="16">BLEED_MARKER</text></svg><div id="bleed"></div><div id="bottom"></div></div><div id="fixed"></div></body>`,
        },
      },
    ],
  })
  const page = pageFromDocument(fixture)
  if (!page.print) throw new Error('The clipped-bleed fixture has no print setting.')
  let report: OverflowReport | undefined
  let screen: { x: number; y: number; width: number; height: number } | undefined
  let screenBottomInset: number | undefined
  let screenFixedInset: number | undefined
  await renderer.pageImage(fixture, {
    beforeOutput: async (tab) => {
      screen = await tab.locator('#text').evaluate((element) => {
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      })
      screenBottomInset = await tab
        .locator('#bottom')
        .evaluate((element) => document.documentElement.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom)
      screenFixedInset = await tab
        .locator('#fixed')
        .evaluate((element) => document.documentElement.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom)
    },
  })
  const bytes = await renderer.pagesPdf([fixture], {
    effects: false,
    overflow: { report: (value) => (report = value) },
  })
  const file = path.join(work, 'clipped-bleed.pdf')
  writeFileSync(file, bytes)
  const info = execFileSync('pdfinfo', ['-box', file], { encoding: 'utf8' })
  const xml = execFileSync('pdftotext', ['-bbox', file, '-'], { encoding: 'utf8' })
  const raster = path.join(work, 'clipped-bleed')
  execFileSync('pdftoppm', ['-f', '1', '-singlefile', '-r', '288', file, raster])
  const bottomRaster = path.join(work, 'clipped-bleed-bottom')
  execFileSync('pdftoppm', ['-f', '1', '-singlefile', '-r', '384', file, bottomRaster])
  const actualBox = (name: string) =>
    info
      .match(new RegExp(`${name}:\\s+([\\d.-]+)\\s+([\\d.-]+)\\s+([\\d.-]+)\\s+([\\d.-]+)`))
      ?.slice(1)
      .map(Number)
  const boxes = printBoxes(page.print)
  const expectedBox = (box: { x: number; y: number; width: number; height: number }) =>
    [box.x, boxes.media.height - box.y - box.height, box.x + box.width, boxes.media.height - box.y].map((mm) => mm / MM_PER_PT)
  const closeBox = (actual: number[] | undefined, expected: number[]) =>
    actual?.every((value, index) => close(value, expected[index] ?? Number.NaN, 0.5)) ?? false
  const trimScreen = page.print.bleed * PX_PER_MM
  const expectedText = screen
    ? [
        boxes.trim.x / MM_PER_PT + (screen.x - trimScreen) * 0.75,
        boxes.trim.y / MM_PER_PT + (screen.y - trimScreen) * 0.75,
        boxes.trim.x / MM_PER_PT + (screen.x + screen.width - trimScreen) * 0.75,
        boxes.trim.y / MM_PER_PT + (screen.y + screen.height - trimScreen) * 0.75,
      ]
    : []
  const actualText = ppmRedBounds(`${raster}.ppm`)
  const scale = report?.entries[0]?.scale
  const textGeometry =
    actualText && expectedText.length === 4
      ? {
          horizontal: close(actualText[0] ?? Number.NaN, expectedText[0] ?? Number.NaN, 0.5),
          vertical: close(actualText[1] ?? Number.NaN, expectedText[1] ?? Number.NaN, 0.5),
          width: close(
            (actualText[2] ?? Number.NaN) - (actualText[0] ?? Number.NaN),
            (expectedText[2] ?? Number.NaN) - (expectedText[0] ?? Number.NaN),
            0.5,
          ),
          height: close(
            (actualText[3] ?? Number.NaN) - (actualText[1] ?? Number.NaN),
            (expectedText[3] ?? Number.NaN) - (expectedText[1] ?? Number.NaN),
            0.5,
          ),
          verticalOffset: (actualText[1] ?? Number.NaN) - (expectedText[1] ?? Number.NaN),
        }
      : undefined
  check(
    'content crossing a 3mm bleed under a clipping body keeps the screen print geometry',
    scale === 1 &&
      closeBox(actualBox('MediaBox'), [0, 0, boxes.media.width / MM_PER_PT, boxes.media.height / MM_PER_PT]) &&
      closeBox(actualBox('BleedBox'), expectedBox(boxes.bleedBox)) &&
      closeBox(actualBox('TrimBox'), expectedBox(boxes.trim)) &&
      xml.includes('BLEED_MARKER') &&
      textGeometry?.horizontal === true &&
      textGeometry.vertical &&
      textGeometry.width &&
      textGeometry.height,
    `scale=${scale}, boxes=${[actualBox('MediaBox'), actualBox('BleedBox'), actualBox('TrimBox')].map((box) => box?.join('/')).join(',')}, text=${actualText?.join('/')}/${expectedText.join('/')}, vertical offset=${textGeometry?.verticalOffset}pt, px/mm=${PX_PER_MM}`,
  )

  const bottom = bottomMarkerComparison(
    `${bottomRaster}.ppm`,
    screenBottomInset,
    (red, green, blue) => red < 10 && green >= 110 && green <= 130 && blue >= 110 && blue <= 130,
  )
  check('a bottom-anchored marker on a fractional bleed page keeps its screen distance from the bottom', bottom.ok, bottom.detail)
  const fixed = bottomMarkerComparison(
    `${bottomRaster}.ppm`,
    screenFixedInset,
    (red, green, blue) => red >= 110 && red <= 130 && green < 10 && blue >= 110 && blue <= 130,
  )
  check('a fixed marker stays within one device pixel of its screen distance from the bottom', fixed.ok, fixed.detail)

  await verifyExactBottomAnchor(renderer, work, check)
  await verifyClipMargin(renderer, executablePath, check)
}
