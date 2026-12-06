export interface VideoEncoderArguments {
  fps: number
  durationMs: number
  audioPaths: readonly string[]
  filterGraph: string
  outputPath: string
  size: { width: number; height: number }
}

export function videoEncoderArguments(input: VideoEncoderArguments): string[] {
  const audioInputs = input.audioPaths.flatMap((file) => ['-i', file])
  return [
    '-y',
    '-protocol_whitelist',
    'pipe,file',
    '-f',
    'image2pipe',
    '-framerate',
    String(input.fps),
    '-i',
    'pipe:0',
    ...audioInputs,
    '-filter_complex',
    `[0:v:0]crop=${input.size.width}:${input.size.height}:0:0[video];${input.filterGraph}`,
    '-map',
    '[video]',
    '-map',
    '[audio]',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-t',
    (input.durationMs / 1000).toFixed(6),
    '-movflags',
    '+faststart',
    input.outputPath,
  ]
}
