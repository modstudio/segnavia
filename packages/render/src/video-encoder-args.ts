export interface VideoEncoderArguments {
  fps: number
  durationMs: number
  audioPaths: readonly string[]
  filterGraph: string
  outputPath: string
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
    input.filterGraph,
    '-map',
    '0:v:0',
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
