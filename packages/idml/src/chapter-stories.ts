import type { IdmlModel, IdmlStory } from './model.ts'

/** The stories that can reach the body, in reading order: not the masters', nor one only an anchored frame holds. */
export function bodyStories(model: IdmlModel, storyPages: { has(story: string): boolean }): IdmlStory[] {
  const anchored = (model.anchoredFrames ?? []).map((frame) => frame.story)
  return orderedStories(model, new Set(anchored.filter((story) => !storyPages.has(story))))
}

function orderedStories(model: IdmlModel, anchoredOnly: Set<string>): IdmlStory[] {
  const order = new Map<string, number>()
  for (const spread of model.spreads) {
    for (const page of spread.pages) {
      for (const story of page.stories) if (!order.has(story)) order.set(story, order.size)
    }
  }
  const masterStories = new Set(model.masterStoryIds)
  return model.stories
    .filter((story) => !masterStories.has(story.id) && !anchoredOnly.has(story.id))
    .sort((left, right) => (order.get(left.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(right.id) ?? Number.MAX_SAFE_INTEGER))
}
