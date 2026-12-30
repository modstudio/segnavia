// Which stories the spreads and anchored frames leave the document. What the
// file switched off holds nothing: not its frames, and not a story no shown
// item holds.
import { parseAnchoredFrames } from './anchored-frames.ts'
import { isSwitchedOn } from './placed-art.ts'
import type { IdmlAnchoredFrame, IdmlStory, IdmlStyle, IdmlTextPath, ItemState } from './types.ts'

type Holder = ItemState & { story: string }

interface SpreadHolders {
  /** The stories in a shown frame. */
  frameStories: Set<string>
  textPaths: IdmlTextPath[]
  /** Every frame and path, switched off or not. */
  holders: Holder[]
}

interface HeldStories {
  stories: IdmlStory[]
  anchoredFrames: IdmlAnchoredFrame[]
  masterStoryIds: string[]
}

function switchedOffStories(holders: readonly Holder[]): Set<string> {
  const shown = new Set(holders.filter(isSwitchedOn).map((holder) => holder.story))
  return new Set(holders.flatMap(({ story }) => (shown.has(story) ? [] : [story])))
}

// A master's path text is page furniture like its frames' text, so it never flows as a chapter.
function masterOnlyStories(master: SpreadHolders, body: Set<string>): string[] {
  const held = new Set([...master.frameStories, ...master.textPaths.filter(isSwitchedOn).map((path) => path.story)])
  return [...held].filter((story) => !body.has(story))
}

export function heldStories(stories: IdmlStory[], styles: IdmlStyle[], body: SpreadHolders, master: SpreadHolders): HeldStories {
  const anchoredFrames = parseAnchoredFrames(stories, styles)
  const off = switchedOffStories([...body.holders, ...master.holders, ...anchoredFrames])
  return {
    stories: stories.filter((story) => !off.has(story.id)),
    anchoredFrames,
    masterStoryIds: masterOnlyStories(master, body.frameStories).filter((story) => !off.has(story)),
  }
}
