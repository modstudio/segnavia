import { DEVICES, Limits, OriginApproval, PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { z } from 'zod'
import { unknownFirstRenderObject } from './render-option-errors.ts'
import { asOfShape, type HostPath, stringOption } from './render-option-schema-shared.ts'

export const DECK_VIDEO_HOST_PATHS = [
  ['newId'],
  ['assets'],
  ['fonts'],
  ['fontSource'],
  ['brandSource'],
  ['fontLoad'],
  ['localFonts'],
  ['slots'],
  ['placements'],
  ['anchors'],
  ['onProgress'],
  ['signal'],
  ['asOf', 'report'],
] as const satisfies readonly HostPath[]

type DeckVideoHostKey = Extract<(typeof DECK_VIDEO_HOST_PATHS)[number], readonly [string]>[0]
export const DECK_VIDEO_HOST_OPTION_KEYS = Object.fromEntries(DECK_VIDEO_HOST_PATHS.filter((path) => path.length === 1).map(([key]) => [key, true])) as Record<
  DeckVideoHostKey,
  true
>

function playerStyleValue(name: string) {
  const message = `deckVideo playerStyle entry ${JSON.stringify(name)} has an invalid value; pass a non-empty string of at most 256 characters without ;, {, }, <, >, !, url( or var( to clear this refusal.`
  return z
    .string({ error: message })
    .min(1, message)
    .max(256, message)
    .refine((value) => !/[;{}<>!]|url\(|var\(/i.test(value), message)
    .optional()
}

const playerStyleShape = Object.fromEntries(PLAYER_STYLE_PROPERTIES.map((name) => [name, playerStyleValue(name)])) as Record<
  (typeof PLAYER_STYLE_PROPERTIES)[number],
  ReturnType<typeof playerStyleValue>
>
const playerStyleObject = z.strictObject(playerStyleShape, {
  error: (issue) =>
    issue.code === 'unrecognized_keys'
      ? `deckVideo playerStyle entry ${JSON.stringify(issue.keys[0])} is not a geometry property; use one of ${PLAYER_STYLE_PROPERTIES.join(', ')}, or move appearance to playerCss to clear this refusal.`
      : 'deckVideo playerStyle needs to be a plain object; pass an object of PLAYER_STYLE_PROPERTIES names to string values to clear this refusal.',
})
const PlayerStyle = Object.assign(
  z.preprocess((value, ctx) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
      ctx.addIssue({
        code: 'custom',
        message: 'deckVideo playerStyle needs to be a plain object; pass an object of PLAYER_STYLE_PROPERTIES names to string values to clear this refusal.',
      })
    }
    return value
  }, playerStyleObject),
  { shape: playerStyleObject.shape },
) as unknown as typeof playerStyleObject

const VideoSize = unknownFirstRenderObject(
  'deckVideo',
  ['size'],
  { width: z.number().int().min(16).max(4096).multipleOf(2), height: z.number().int().min(16).max(4096).multipleOf(2) },
  'deckVideo options.size needs integer width and height; pass even integers from 16 through 4096 to clear this refusal.',
  (value) => {
    for (const name of ['width', 'height'] as const) {
      const side = value[name]
      if (!Number.isInteger(side))
        return 'deckVideo options.size needs integer width and height; pass even integers from 16 through 4096 to clear this refusal.'
      if ((side as number) < 16 || (side as number) > 4096)
        return `deckVideo size ${name} is ${side as number}; pass a value from 16 through 4096 to clear this refusal.`
      if ((side as number) % 2 !== 0) return `deckVideo size ${name} is odd; pass an even ${name} for H.264 yuv420p to clear this refusal.`
    }
    return undefined
  },
)

const PlayerCss = z
  .string({ error: 'deckVideo playerCss needs to be a string; pass CSS text or omit it to clear this refusal.' })
  .refine(
    (value) => !/url\(/i.test(value),
    'deckVideo playerCss contains url(); the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.',
  )
  .refine(
    (value) => !/@import/i.test(value),
    'deckVideo playerCss contains @import; the video chrome takes no external resources. Remove it, and pass fonts through the fonts option, to clear this refusal.',
  )

function fpsRefusal(value: unknown): string {
  return `deckVideo fps is ${String(value)}; pass an integer from 1 through 60 to clear this refusal.`
}

const untimedHoldRefusal = 'deckVideo untimedHoldMs needs to be a nonnegative finite number; pass one to clear this refusal.'
const outputPathRefusal = 'deckVideo outputPath is missing; pass the MP4 output file path to clear this refusal.'
const deviceRefusal = 'deckVideo device needs to be desktop, tablet or phone; pass one of those devices or omit it to clear this refusal.'
export const CAPTIONS_NEED_PLAYER_CSS =
  "Captions need playerCss: deckVideo paints captions only with the host's stylesheet. Pass playerCss, or set captions: false."

const DeckVideoOptionsObject = unknownFirstRenderObject(
  'deckVideo',
  [],
  {
    edition: stringOption('deckVideo', 'edition'),
    origins: z
      .array(OriginApproval, {
        error: 'deckVideo options.origins needs to be an array of origin approvals; pass an array or omit origins to clear this refusal.',
      })
      .optional(),
    css: stringOption('deckVideo', 'css'),
    limits: Limits.optional(),
    boundMs: z.number({ error: 'deckVideo options.boundMs needs to be a number; pass a number or omit boundMs to clear this refusal.' }).optional(),
    ...asOfShape('deckVideo', true),
    size: VideoSize,
    playerStyle: PlayerStyle.optional(),
    playerCss: PlayerCss.optional(),
    fps: z
      .number({ error: (issue) => fpsRefusal(issue.input) })
      .int({ error: (issue) => fpsRefusal(issue.input) })
      .min(1, { error: (issue) => fpsRefusal(issue.input) })
      .max(60, { error: (issue) => fpsRefusal(issue.input) })
      .optional(),
    captions: z.boolean().optional(),
    untimedHoldMs: z.number({ error: untimedHoldRefusal }).nonnegative({ error: untimedHoldRefusal }).optional(),
    device: z.enum(DEVICES, { error: deviceRefusal }).optional(),
    outputPath: z.string({ error: outputPathRefusal }).min(1, { error: outputPathRefusal }),
  },
  'deckVideo options need to be an object; pass an options object to clear this refusal.',
)

export const DeckVideoOptionsSchema = Object.assign(
  DeckVideoOptionsObject.superRefine((options, ctx) => {
    if (options.captions && !options.playerCss) {
      ctx.addIssue({
        code: 'custom',
        path: ['captions'],
        message: CAPTIONS_NEED_PLAYER_CSS,
      })
    }
  }),
  { shape: DeckVideoOptionsObject.shape },
) as typeof DeckVideoOptionsObject

export type DeckVideoDataOptions = z.output<typeof DeckVideoOptionsSchema>
