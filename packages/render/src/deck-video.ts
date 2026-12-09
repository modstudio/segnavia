import type { Deck } from '@segnavia/format'
import { deckVideoBasis, deviceStageSize } from '@segnavia/format'
import type { TabRunner } from './browser-tab.ts'
import { RenderRefusedError } from './errors.ts'
import { readPlayerBundle } from './player-bundle.ts'
import type { RenderDeadline } from './render-deadline.ts'
import { audioFilterGraph, narrationPlacements } from './video-audio.ts'
import { withVideoAudioAssets } from './video-audio-assets.ts'
import { encodeVideo } from './video-encoder.ts'
import { videoEncoderArguments } from './video-encoder-args.ts'
import { videoFrameCount, videoTimeline } from './video-frames.ts'
import { videoLayout } from './video-layout.ts'
import type { DeckVideo, PreparedDeckVideoOptions } from './video-options.ts'
import { captureVideoFrames, prepareVideoTab, reportVideoFontFailures, videoTabHtml } from './video-tab.ts'

export function assertVideoDuration(totalMs: number): void {
  if (totalMs === 0) {
    throw new RenderRefusedError(
      'deckVideo has no duration; give a slide a hold, narration or a positive untimedHoldMs to clear this refusal.',
    )
  }
}

export async function renderDeckVideo(
  deck: Deck,
  options: PreparedDeckVideoOptions,
  ffmpegPath: string | undefined,
  withTab: TabRunner,
  deadline: RenderDeadline,
): Promise<DeckVideo> {
  if (!ffmpegPath)
    throw new RenderRefusedError('deckVideo needs ffmpegPath; pass a working ffmpeg binary to openRenderer to clear this refusal.')
  const signal = options.signal ? AbortSignal.any([options.signal, deadline.signal]) : deadline.signal
  const playerScript = await readPlayerBundle()
  const timeline = videoTimeline(deck, options.untimedHoldMs)
  assertVideoDuration(timeline.totalMs)
  const frameCount = videoFrameCount(timeline.totalMs, options.fps)
  const placements = narrationPlacements(deck, timeline)
  const layout = videoLayout(options.size, deviceStageSize(deck, options.device).width)
  const assetBudget = { bytes: 0 }
  await withVideoAudioAssets(placements, { ...options, assetBudget, signal }, async (audioPaths) => {
    const filterGraph = audioFilterGraph(placements, timeline.totalMs)
    const args = videoEncoderArguments({
      fps: options.fps,
      durationMs: timeline.totalMs,
      audioPaths,
      filterGraph,
      outputPath: options.outputPath,
      size: options.size,
    })
    await encodeVideo(
      ffmpegPath,
      args,
      options.outputPath,
      (write) =>
        withTab(
          {
            viewport: layout.viewport,
            scale: layout.scale,
            scripts: true,
            html: videoTabHtml(options.captions, options.device),
            readiness: { author: false },
            origins: options.origins,
            assets: options.assets,
            assetBudget,
            limits: options.limits,
            deadline: { signal, remaining: deadline.remaining },
          },
          async (tab) => {
            await prepareVideoTab(
              tab,
              playerScript,
              deck,
              layout.layout,
              options.untimedHoldMs,
              options.frameCss,
              options.fontCss,
              options.playerStyle,
              options.playerCss,
            )
            options.onProgress?.({ frames: 0, total: frameCount })
            await captureVideoFrames(
              tab,
              timeline,
              options.fps,
              options.size,
              write,
              (count) => options.onProgress?.({ frames: count, total: frameCount }),
              signal,
            )
            await reportVideoFontFailures(tab, options.fontFailures, options.fontLoad?.report)
          },
        ),
      signal,
    )
  })
  return {
    path: options.outputPath,
    durationMs: timeline.totalMs,
    basis: deckVideoBasis(deck, { ...options, css: options.frameCss }),
    size: options.size,
    fps: options.fps,
  }
}
