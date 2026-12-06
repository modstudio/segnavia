import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Renderer } from '@segnavia/render'
import { screenDeck } from '../screen-document.ts'

interface ProbeStream {
  codec_name?: string
  pix_fmt?: string
  width?: number
  height?: number
  duration?: string
}

function probe(ffprobe: string, file: string): ProbeStream[] {
  const output = execFileSync(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_name,pix_fmt,width,height,duration', '-of', 'json', file], {
    encoding: 'utf8',
  })
  return (JSON.parse(output) as { streams: ProbeStream[] }).streams
}

function captionBandMd5(ffmpeg: string, file: string): string {
  return execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-ss', '0.125', '-vf', 'crop=iw:ih/3:0:2*ih/3', '-frames:v', '1', '-f', 'md5', '-'], {
    encoding: 'utf8',
  }).trim()
}

function frameMd5(ffmpeg: string, file: string): string {
  return execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-frames:v', '1', '-f', 'md5', '-'], { encoding: 'utf8' }).trim()
}

function extractFrame(ffmpeg: string, file: string, output: string): void {
  execFileSync(ffmpeg, ['-v', 'error', '-ss', '0.125', '-i', file, '-frames:v', '1', '-y', output])
}

function spokenWordBrightestLuma(ffmpeg: string, file: string, output: string): number {
  extractFrameAt(ffmpeg, file, '0.375', output)
  const pixels = execFileSync(ffmpeg, [
    '-v',
    'error',
    '-i',
    file,
    '-ss',
    '0.375',
    '-vf',
    'crop=iw/2:ih/3:0:2*ih/3',
    '-frames:v',
    '1',
    '-pix_fmt',
    'gray',
    '-f',
    'rawvideo',
    '-',
  ])
  return Math.max(...pixels)
}

function extractFrameAt(ffmpeg: string, file: string, time: string, output: string): void {
  execFileSync(ffmpeg, ['-v', 'error', '-ss', time, '-i', file, '-frames:v', '1', '-y', output])
}

function centerPixel(ffmpeg: string, file: string): string {
  const pixel = execFileSync(ffmpeg, [
    '-v',
    'error',
    '-i',
    file,
    '-vf',
    'format=rgb24,crop=1:1:iw/2:ih/2',
    '-frames:v',
    '1',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    '-',
  ])
  return `${pixel[0]},${pixel[1]},${pixel[2]}`
}

function captionTextHeight(ffmpeg: string, file: string, width: number, height: number): number {
  const pixels = execFileSync(ffmpeg, ['-v', 'error', '-ss', '0.125', '-i', file, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], {
    maxBuffer: width * height + 1024,
  })
  const firstRow = Math.floor((height * 2) / 3)
  const edgeThreshold = 8
  const rows: number[] = []
  for (let y = firstRow; y < height; y++) {
    let edges = 0
    for (let x = 1; x < width; x++) {
      if (Math.abs((pixels[y * width + x] ?? 0) - (pixels[y * width + x - 1] ?? 0)) >= edgeThreshold) edges++
    }
    if (edges >= 4) rows.push(y)
  }
  let longest = 0
  let run = 0
  let previous = -2
  for (const row of rows) {
    run = row === previous + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = row
  }
  return longest
}

function stageBackgroundAt(ffmpeg: string, file: string, x: number, y: number): Buffer {
  return execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', `format=rgb24,crop=2:2:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-'])
}

function fillsFrameWithStage(ffmpeg: string, file: string, width: number, height: number): { ok: boolean; detail: string } {
  const expected = [0x11, 0x44, 0x66]
  const points: Array<[number, number]> = [
    [1, 1],
    [width - 2, 1],
    [1, height - 2],
    [width - 2, height - 2],
    [Math.floor(width / 2), height - 2],
  ]
  const colors = points.map(([x, y]) => [...stageBackgroundAt(ffmpeg, file, x, y).subarray(0, 3)])
  return {
    ok: colors.every((color) => color.length === 3 && color.every((channel, index) => Math.abs(channel - (expected[index] ?? 0)) <= 3)),
    detail: colors.map((color) => color.join(',')).join(' | '),
  }
}

export async function verifyVideoRender(
  renderer: Renderer,
  directory: string,
  ffmpeg: string,
  ffprobe: string,
  check: (what: string, ok: boolean, detail?: string) => void,
): Promise<void> {
  const silentDeck = screenDeck(
    [{ type: 'slide', id: 'silent', content: { kind: 'html', html: '<style>body{margin:0;background:#146}</style><h1>Video</h1>' }, holdMs: 500 }],
    { title: 'Silent video', layout: 'responsive', fit: 'contain', frame: false, size: { width: 1280, height: 720 } },
  )
  for (const { size, device } of [
    { size: { width: 1080, height: 1920 }, device: 'phone' as const },
    { size: { width: 1080, height: 2338 }, device: 'phone' as const },
    { size: { width: 1640, height: 2360 }, device: 'tablet' as const },
    { size: { width: 1920, height: 1080 }, device: 'desktop' as const },
    { size: { width: 640, height: 360 }, device: 'desktop' as const },
  ]) {
    const file = path.join(directory, `silent-${size.width}x${size.height}.mp4`)
    await renderer.deckVideo(silentDeck, { size, device, fps: 2, outputPath: file })
    const streams = probe(ffprobe, file)
    const video = streams.find((stream) => stream.codec_name === 'h264')
    const audio = streams.find((stream) => stream.codec_name === 'aac')
    const duration = Number(video?.duration)
    check(
      `deckVideo writes ${size.width}x${size.height} H.264 yuv420p with silent AAC`,
      video?.width === size.width && video.height === size.height && video.pix_fmt === 'yuv420p' && audio !== undefined && Math.abs(duration - 0.5) <= 0.5,
      JSON.stringify(streams),
    )
    const stage = fillsFrameWithStage(ffmpeg, file, size.width, size.height)
    check(`deckVideo stage fills the ${size.width}x${size.height} frame`, stage.ok, stage.detail)
  }

  const optionDeck = screenDeck([{ type: 'slide', content: { kind: 'html', html: '<p style="font-size:96px">Host face</p>' }, holdMs: 500 }], {
    title: 'Video options',
    layout: 'responsive',
    fit: 'contain',
    frame: false,
    size: { width: 640, height: 360 },
  })
  const optionFiles = {
    plain: path.join(directory, 'options-plain.mp4'),
    repeated: path.join(directory, 'options-repeated.mp4'),
    css: path.join(directory, 'options-css.mp4'),
    font: path.join(directory, 'options-font.mp4'),
  }
  const plain = await renderer.deckVideo(optionDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: optionFiles.plain })
  const repeated = await renderer.deckVideo(optionDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: optionFiles.repeated })
  await renderer.deckVideo(optionDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: optionFiles.css,
    css: 'body{background:rgb(255,0,0)!important}',
  })
  const fontReports: unknown[] = []
  await renderer.deckVideo(optionDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: optionFiles.font,
    css: 'body{font-family:"Video Host Face"}',
    fonts: [{ family: 'Video Host Face', data: readFileSync(path.resolve('fixtures/hebrew-notice/Alef-Regular.ttf')), format: 'truetype' }],
    fontLoad: { report: (report) => fontReports.push(report) },
  })
  check('deckVideo basis is stable for equal id-less input', plain.basis === repeated.basis, `${plain.basis} | ${repeated.basis}`)
  const plainPixel = centerPixel(ffmpeg, optionFiles.plain)
  const plainColor = plainPixel.split(',').map(Number)
  check(
    'deckVideo without host css has a white center',
    plainColor.every((channel, index) => Math.abs(channel - ([255, 255, 255][index] ?? 0)) <= 8),
    plainPixel,
  )
  const cssPixel = centerPixel(ffmpeg, optionFiles.css)
  const cssColor = cssPixel.split(',').map(Number)
  check(
    'deckVideo applies host css with a red center',
    cssColor.every((channel, index) => Math.abs(channel - ([255, 0, 0][index] ?? 0)) <= 8),
    cssPixel,
  )
  check('deckVideo applies a host font face to an HTML slide', frameMd5(ffmpeg, optionFiles.font) !== frameMd5(ffmpeg, optionFiles.plain))
  check('deckVideo reports no host font failures', JSON.stringify(fontReports) === JSON.stringify([{ failures: [] }]), JSON.stringify(fontReports))

  const resolvedFiles = {
    dayOne: path.join(directory, 'day-one.mp4'),
    dayTwo: path.join(directory, 'day-two.mp4'),
    slotOne: path.join(directory, 'slot-one.mp4'),
    slotTwo: path.join(directory, 'slot-two.mp4'),
    placementOne: path.join(directory, 'placement-one.mp4'),
    placementTwo: path.join(directory, 'placement-two.mp4'),
  }
  const datedDeck = screenDeck(
    [{ type: 'slide', content: { kind: 'html', html: '<time style="font-size:96px" data-slot-value="asOf.date"></time>' }, holdMs: 500 }],
    { title: 'Video day', layout: 'responsive', fit: 'contain', frame: false, size: { width: 640, height: 360 } },
  )
  await renderer.deckVideo(datedDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: resolvedFiles.dayOne, moment: Date.UTC(2025, 0, 1) })
  await renderer.deckVideo(datedDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: resolvedFiles.dayTwo, moment: Date.UTC(2026, 0, 1) })
  check('deckVideo applies its as-of day', frameMd5(ffmpeg, resolvedFiles.dayOne) !== frameMd5(ffmpeg, resolvedFiles.dayTwo))

  const slottedDeck = screenDeck(
    [{ type: 'slide', content: { kind: 'html', html: '<p style="font-size:96px" data-slot-value="name">Name</p>' }, holdMs: 500 }],
    {
      title: 'Video slots',
      layout: 'responsive',
      fit: 'contain',
      frame: false,
      size: { width: 640, height: 360 },
      data: { slots: [{ key: 'name', label: 'Name', type: 'text' }] },
    },
  )
  await renderer.deckVideo(slottedDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: resolvedFiles.slotOne,
    slots: { fill: { id: 'one', values: { name: 'Ada' } } },
  })
  await renderer.deckVideo(slottedDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: resolvedFiles.slotTwo,
    slots: { fill: { id: 'two', values: { name: 'Beatrice' } } },
  })
  check('deckVideo applies its slot fill', frameMd5(ffmpeg, resolvedFiles.slotOne) !== frameMd5(ffmpeg, resolvedFiles.slotTwo))

  const placedDeck = screenDeck([{ type: 'slide', content: { media: { kind: 'media', address: 'cover', fit: 'contain' } }, holdMs: 500 }], {
    title: 'Video placement',
    layout: 'responsive',
    fit: 'contain',
    frame: false,
    size: { width: 640, height: 360 },
  })
  const placement = (color: 'red' | 'blue') => ({
    resolve: async () => ({
      kind: 'media' as const,
      media: { format: 'png' as const, size: { width: 2, height: 2 } },
      src: `data:image/png;base64,${
        color === 'red'
          ? 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAEElEQVR4nGP8wwACLGCSAQANBAECv1AVswAAAABJRU5ErkJggg=='
          : 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAEklEQVR4nGNkYPjLwMDAwgAGAAsXAQPfmWhAAAAAAElFTkSuQmCC'
      }`,
    }),
  })
  await renderer.deckVideo(placedDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: resolvedFiles.placementOne, placements: placement('red') })
  await renderer.deckVideo(placedDeck, { size: { width: 640, height: 360 }, fps: 2, outputPath: resolvedFiles.placementTwo, placements: placement('blue') })
  check('deckVideo applies resolved placements', frameMd5(ffmpeg, resolvedFiles.placementOne) !== frameMd5(ffmpeg, resolvedFiles.placementTwo))

  const narrationFile = path.join(directory, 'narration.wav')
  execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.5', '-c:a', 'pcm_s16le', '-y', narrationFile])
  const voicedDeck = screenDeck(
    [
      {
        type: 'slide',
        id: 'voiced',
        content: { kind: 'html', html: '<style>body{margin:0;background:#000;color:#000}</style><h1>Narrated</h1>' },
        narration: {
          text: 'Visible caption',
          words: [
            { text: 'Visible', startMs: 0, endMs: 250 },
            { text: 'caption', startMs: 250, endMs: 500 },
          ],
          durationMs: 500,
          audio: 'https://assets.example/narration.wav',
          live: false,
          cues: [],
        },
      },
    ],
    { title: 'Voiced video', layout: 'responsive', fit: 'contain', frame: false, size: { width: 1280, height: 720 } },
  )
  const origins = [{ origin: 'https://assets.example', kinds: ['media'] as const }]
  const assets = async () => ({ body: readFileSync(narrationFile), contentType: 'audio/wav' })
  const files = { on: path.join(directory, 'captions-on.mp4'), off: path.join(directory, 'captions-off.mp4') }
  await renderer.deckVideo(voicedDeck, { size: { width: 640, height: 360 }, fps: 4, outputPath: files.on, captions: true, origins, assets })
  await renderer.deckVideo(voicedDeck, { size: { width: 640, height: 360 }, fps: 4, outputPath: files.off, captions: false, origins, assets })
  const voiced = probe(ffprobe, files.on)
  const videoDuration = Number(voiced.find((stream) => stream.codec_name === 'h264')?.duration)
  const audioDuration = Number(voiced.find((stream) => stream.codec_name === 'aac')?.duration)
  check(
    'deckVideo narration audio matches video within 50 ms',
    Math.abs(videoDuration - audioDuration) <= 0.05,
    `${videoDuration}s video, ${audioDuration}s audio`,
  )
  check('deckVideo shows caption pixels in the caption band during a spoken word', captionBandMd5(ffmpeg, files.on) !== captionBandMd5(ffmpeg, files.off))

  const themedFiles = {
    font: path.join(directory, 'captions-player-font.mp4'),
    light: path.join(directory, 'captions-light.mp4'),
    lightSpoken: path.join(directory, 'captions-light-spoken.mp4'),
    dark: path.join(directory, 'captions-dark.mp4'),
    reserveReference: path.join(directory, 'captions-fit-reserve-reference.mp4'),
    reserve: path.join(directory, 'captions-fit-reserve.mp4'),
  }
  await renderer.deckVideo(voicedDeck, {
    size: { width: 640, height: 360 },
    fps: 4,
    outputPath: themedFiles.font,
    captions: true,
    origins,
    assets,
    fonts: [{ family: 'Video Host Face', data: readFileSync(path.resolve('fixtures/hebrew-notice/Alef-Regular.ttf')), format: 'truetype' }],
    playerStyle: { '--segnavia-font': 'Video Host Face' },
  })
  const light = await renderer.deckVideo(voicedDeck, {
    size: { width: 640, height: 360 },
    fps: 4,
    outputPath: themedFiles.light,
    captions: true,
    origins,
    assets,
    theme: 'light',
    playerStyle: { '--segnavia-overlay-scrim': 'light-dark(rgb(255 0 0),rgb(0 255 0))' },
  })
  await renderer.deckVideo(voicedDeck, {
    size: { width: 640, height: 360 },
    fps: 8,
    outputPath: themedFiles.lightSpoken,
    captions: true,
    origins,
    assets,
    theme: 'light',
  })
  const dark = await renderer.deckVideo(voicedDeck, {
    size: { width: 640, height: 360 },
    fps: 4,
    outputPath: themedFiles.dark,
    captions: true,
    origins,
    assets,
    theme: 'dark',
    playerStyle: { '--segnavia-overlay-scrim': 'light-dark(rgb(255 0 0),rgb(0 255 0))' },
  })
  await renderer.deckVideo(silentDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: themedFiles.reserveReference,
  })
  await renderer.deckVideo(silentDeck, {
    size: { width: 640, height: 360 },
    fps: 2,
    outputPath: themedFiles.reserve,
    playerStyle: { '--segnavia-fit-reserve': '400px' },
  })
  check('deckVideo applies a supplied face to its caption', frameMd5(ffmpeg, themedFiles.font) !== frameMd5(ffmpeg, files.on))
  check('deckVideo theme changes the basis', light.basis !== dark.basis, `${light.basis} | ${dark.basis}`)
  const lightScrim = [...stageBackgroundAt(ffmpeg, themedFiles.light, 4, 354).subarray(0, 3)]
  const darkScrim = [...stageBackgroundAt(ffmpeg, themedFiles.dark, 4, 354).subarray(0, 3)]
  check(
    'deckVideo overlay caption resolves its scrim within the forced dark scheme',
    (darkScrim[1] ?? 0) > (darkScrim[0] ?? 0) * 2 && (lightScrim[1] ?? 0) > (lightScrim[0] ?? 0) * 2,
    `light ${lightScrim.join(',')}; dark ${darkScrim.join(',')}`,
  )
  const spokenLuma = spokenWordBrightestLuma(ffmpeg, themedFiles.lightSpoken, path.join(directory, 'captions-light-spoken.png'))
  check('deckVideo light theme keeps spoken caption words legible on the overlay scrim', spokenLuma > 128, `${spokenLuma} luma`)
  check('deckVideo fit reserve cannot shift a frame', frameMd5(ffmpeg, themedFiles.reserve) === frameMd5(ffmpeg, themedFiles.reserveReference))
  extractFrame(ffmpeg, themedFiles.light, path.join(directory, 'captions-light.png'))
  extractFrame(ffmpeg, themedFiles.dark, path.join(directory, 'captions-dark.png'))

  const phoneSize = { width: 1080, height: 1920 }
  const phoneFile = path.join(directory, 'captions-phone.mp4')
  const referenceSize = { width: 780, height: 1388 }
  const referenceFile = path.join(directory, 'captions-phone-reference.mp4')
  await renderer.deckVideo(voicedDeck, { size: phoneSize, device: 'phone', fps: 4, outputPath: phoneFile, captions: true, origins, assets })
  await renderer.deckVideo(voicedDeck, { size: referenceSize, device: 'phone', fps: 4, outputPath: referenceFile, captions: true, origins, assets })
  const textHeight = captionTextHeight(ffmpeg, phoneFile, phoneSize.width, phoneSize.height)
  const referenceHeight = captionTextHeight(ffmpeg, referenceFile, referenceSize.width, referenceSize.height)
  const measured = textHeight / phoneSize.width
  const reference = referenceHeight / referenceSize.width
  check(
    'deckVideo phone caption keeps the device text proportion',
    Math.abs(measured - reference) / reference <= 0.15,
    `output ${textHeight}px / ${phoneSize.width}px = ${measured.toFixed(4)}; reference ${referenceHeight}px / ${referenceSize.width}px = ${reference.toFixed(4)}`,
  )
}
