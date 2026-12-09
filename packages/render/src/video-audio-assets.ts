import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { assetRefusalText, type Limits, originDecision, resolveLimits } from '@segnavia/format'
import { assetLimitRefusal } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import type { AssetAnswer, AssetBudget, Assets } from './options.ts'
import type { NarrationPlacement } from './video-audio.ts'

export interface VideoAudioAssetOptions {
  origins?: Parameters<typeof originDecision>[2]
  assets?: Assets
  assetBudget?: AssetBudget
  limits?: Limits
  signal: AbortSignal
}

export async function withVideoAudioAssets<T>(
  placements: readonly NarrationPlacement[],
  options: VideoAudioAssetOptions,
  body: (paths: string[]) => Promise<T>,
): Promise<T> {
  if (placements.length === 0) return body([])
  const directory = await mkdtemp(path.join(tmpdir(), 'segnavia-video-'))
  try {
    const paths: string[] = []
    const budget = options.assetBudget ?? { bytes: 0 }
    const limits = resolveLimits(undefined, options.limits).assets
    for (const [index, placement] of placements.entries()) {
      if (options.signal.aborted)
        throw new RenderRefusedError('deckVideo was aborted while loading narration; retry with an active signal to clear this refusal.')
      const decision = originDecision(placement.url, 'media', options.origins, true)
      if (!decision.allowed) {
        throw new RenderRefusedError(
          `deckVideo slide ${placement.slideIndex + 1} narration at ${placement.url} was refused: ${assetRefusalText(decision.refusal)}`,
        )
      }
      let answer: AssetAnswer | undefined
      try {
        answer = await options.assets?.(placement.url, { kind: 'media', signal: options.signal })
      } catch (error) {
        throw new RenderRefusedError(
          `deckVideo slide ${placement.slideIndex + 1} narration at ${decision.origin} was rejected by assets: ${(error as Error).message}; answer the approved media asset to clear this refusal.`,
        )
      }
      if (!answer) {
        throw new RenderRefusedError(
          `deckVideo slide ${placement.slideIndex + 1} narration at ${decision.origin} was unanswered; return its bytes from assets to clear this refusal.`,
        )
      }
      if (options.signal.aborted)
        throw new RenderRefusedError('deckVideo was aborted while loading narration; retry with an active signal to clear this refusal.')
      const exceeded = assetLimitRefusal(placement.url, answer.body.byteLength, budget.bytes, limits)
      if (exceeded)
        throw new RenderRefusedError(
          `${exceeded.message}; raise the matching limits.assets setting or use a smaller narration file to clear this refusal.`,
        )
      budget.bytes += answer.body.byteLength
      const file = path.join(directory, `narration-${index}`)
      await writeFile(file, answer.body)
      paths.push(file)
    }
    return await body(paths)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
