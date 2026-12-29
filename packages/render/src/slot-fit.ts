import { isMeasuredSlotFit } from '@segnavia/format'
import { documentMarksInkCenter, INK_CENTER_SELECTOR, INK_CENTERED_ATTRIBUTE, slotFitMessageData } from '@segnavia/frame/bridge'
import { type PreparedSlots, requiredSlotRefusal, unmeasuredSlotRefusal } from '@segnavia/html'
import type { BrowserContext, Page } from 'playwright-core'

export async function installSlotFitCapture(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    if (window !== window.top) return
    const target = window as typeof window & { __segnaviaSlotFit?: unknown[] }
    target.__segnaviaSlotFit = []
    window.addEventListener('message', (event) => {
      // Each report keeps which frame sent it, the page it measured.
      const frames = [...document.querySelectorAll<HTMLIFrameElement>('iframe[srcdoc]')]
      const page = Math.max(
        0,
        frames.findIndex((frame) => frame.contentWindow === event.source),
      )
      target.__segnaviaSlotFit?.push(event.data && typeof event.data === 'object' ? { ...event.data, page } : event.data)
    })
  })
}

/**
 * Waits for a document's fonts, then for the bridge to centre the lines an
 * author marked. A frame that marks none is ready at once.
 */
export async function settleTypeBeforeOutput(tab: Page, html: string, timeout: number): Promise<void> {
  await tab.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {})
  if (!documentMarksInkCenter(html)) return
  const centred = tab
    .frames()
    .map((frame) =>
      frame
        .waitForFunction(
          ([marked, done]) => !document.querySelector(marked ?? '') || document.documentElement.hasAttribute(done ?? ''),
          [INK_CENTER_SELECTOR, INK_CENTERED_ATTRIBUTE],
          { timeout },
        )
        .catch(() => {}),
    )
  await Promise.all(centred)
}

function capturedPage(data: unknown): number | undefined {
  return data && typeof data === 'object' && 'page' in data && typeof data.page === 'number' ? data.page : undefined
}

export async function mergeCapturedSlotFit(
  tab: Page,
  slots: PreparedSlots,
  timeout: number,
): Promise<Record<string, string>[] | undefined> {
  await tab
    .waitForFunction(
      () => {
        const messages = (window as typeof window & { __segnaviaSlotFit?: { type?: unknown }[] }).__segnaviaSlotFit ?? []
        const expected = document.querySelector('[data-slot-overflow]') ? 1 : document.querySelectorAll('iframe[srcdoc]').length
        return messages.filter((message) => message?.type === 'segnavia:slot-fit').length >= expected
      },
      undefined,
      { timeout },
    )
    .catch(() => {})
  const messages = await tab.evaluate(() => (window as typeof window & { __segnaviaSlotFit?: unknown[] }).__segnaviaSlotFit ?? [])
  const declared = new Set(slots.declarations.map((slot) => slot.key))
  const measured = new Map<string, number>()
  const captured: Record<string, string>[] = []
  for (const data of messages) {
    const fit = slotFitMessageData(data)
    if (fit) {
      captured.push(Object.fromEntries(Object.entries(fit.slots).filter(([key]) => declared.has(key))))
      for (const [key, state] of Object.entries(fit.slots)) {
        if (isMeasuredSlotFit(state)) measured.set(key, (measured.get(key) ?? 0) + 1)
      }
      slots.mergeFit(fit.slots, fit.lines, capturedPage(data))
    }
  }
  const refusal = requiredSlotRefusal(slots.declarations, slots.report)
  if (refusal) throw refusal
  const measurementRefusal = unmeasuredSlotRefusal(slots.declarations, slots.report, slots.marked, measured)
  if (measurementRefusal) throw measurementRefusal
  return captured.length === 0 ? undefined : captured
}
