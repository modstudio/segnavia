import type { Page as Tab } from 'playwright-core'

export async function awaitComposedAttribute(tab: Tab, composed: string, failed: string): Promise<void> {
  // The render's own bound governs composition.
  await tab.waitForFunction(
    ({ composed, failed }) => document.documentElement.hasAttribute(composed) || document.documentElement.hasAttribute(failed),
    { composed, failed },
    { timeout: 0 },
  )
}
