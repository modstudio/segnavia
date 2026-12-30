// Which stories the spreads and anchored frames leave the document. What the
// file switched off holds nothing: not its frames, and not a story no shown
// item holds.
import { parseAnchoredFrames } from './anchored-frames.ts'
import { isSwitchedOn } from './placed-art.ts'
import type { IdmlAnchoredFrame, IdmlStory, IdmlStyle, ItemState } from './types.ts'

export type Holder = ItemState & { story: string }

/** Every frame and path of some spreads that holds a story, switched off or not. */
export interface SpreadHolders {
  frames: Holder[]
  textPaths: Holder[]
}

interface HeldStories {
  stories: IdmlStory[]
  anchoredFrames: IdmlAnchoredFrame[]
  masterStoryIds: string[]
  switchedOffStories: string[]
}

/** The stories a switched-on item holds. */
function shownStories(holders: readonly Holder[]): Set<string> {
  return new Set(holders.filter(isSwitchedOn).map((holder) => holder.story))
}

// A master's path text is page furniture like its frames' text, so it never flows as a chapter.
function masterOnlyStories(master: SpreadHolders, body: SpreadHolders): string[] {
  const inBodyFrames = shownStories(body.frames)
  return [...shownStories([...master.frames, ...master.textPaths])].filter((story) => !inBodyFrames.has(story))
}

export function heldStories(stories: IdmlStory[], styles: IdmlStyle[], body: SpreadHolders, master: SpreadHolders): HeldStories {
  const anchoredFrames = parseAnchoredFrames(stories, styles)
  const holders = [...body.frames, ...body.textPaths, ...master.frames, ...master.textPaths, ...anchoredFrames]
  const shown = shownStories(holders)
  const off = new Set(holders.flatMap(({ story }) => (shown.has(story) ? [] : [story])))
  return {
    stories: stories.filter((story) => !off.has(story.id)),
    anchoredFrames,
    masterStoryIds: masterOnlyStories(master, body),
    switchedOffStories: stories.filter((story) => off.has(story.id)).map((story) => story.id),
  }
}
