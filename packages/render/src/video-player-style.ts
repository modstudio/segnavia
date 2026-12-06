import { type DeckVideoTheme, PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { RenderRefusedError } from './errors.ts'

const PLAYER_STYLE_PROPERTY_SET: ReadonlySet<string> = new Set(PLAYER_STYLE_PROPERTIES)
const FORBIDDEN_VALUE = /[;{}<>!]|url\(|var\(/i

function refuse(message: string): never {
  throw new RenderRefusedError(message)
}

export function parseVideoPlayerStyle(value: unknown): Record<string, string> | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    refuse('deckVideo playerStyle needs to be a plain object; pass an object of PLAYER_STYLE_PROPERTIES names to string values to clear this refusal.')
  }
  const entries = Object.entries(value)
  for (const [name, propertyValue] of entries) {
    if (!PLAYER_STYLE_PROPERTY_SET.has(name)) {
      refuse(
        `deckVideo playerStyle entry ${JSON.stringify(name)} is not a player property; use one of ${PLAYER_STYLE_PROPERTIES.join(', ')} or remove the entry to clear this refusal.`,
      )
    }
    if (typeof propertyValue !== 'string' || propertyValue.length === 0 || propertyValue.length > 256 || FORBIDDEN_VALUE.test(propertyValue)) {
      refuse(
        `deckVideo playerStyle entry ${JSON.stringify(name)} has an invalid value; pass a non-empty string of at most 256 characters without ;, {, }, <, >, !, url( or var( to clear this refusal.`,
      )
    }
  }
  return Object.fromEntries(entries) as Record<string, string>
}

export function parseVideoTheme(value: unknown): DeckVideoTheme | undefined {
  if (value === undefined || value === 'light' || value === 'dark') return value
  refuse(`deckVideo theme is ${JSON.stringify(value)}; pass light, dark or omit theme to clear this refusal.`)
}
