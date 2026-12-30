import type { IdmlFindingPage, IdmlFindings } from './conversion-types.ts'
import type { IdmlModel } from './model.ts'
import { paragraphStyleNamer, styledRanges } from './paragraph-text.ts'

export type { IdmlFindingPage, IdmlFindings, IdmlPageUse } from './conversion-types.ts'

export function idmlFindings(model: IdmlModel): IdmlFindings {
  const masterNames = new Map(model.masterSpreads.map((master) => [master.id, master.name]))
  const pages: IdmlFindingPage[] = model.spreads.flatMap((spread) =>
    spread.pages.map((page) => ({
      id: page.id,
      name: page.name,
      spread: spread.id,
      ...(page.appliedMaster ? { appliedMaster: masterNames.get(page.appliedMaster) ?? page.appliedMaster } : {}),
      stories: [...page.stories],
      paragraphs: [],
    })),
  )
  const masters = model.masterSpreads.map((master) => ({
    name: master.name,
    pages: pages.filter((page) => page.appliedMaster === master.name).map((page) => page.name),
  }))
  const pageIndex = new Map(pages.map((page, index) => [page.id, index]))
  const orderedSections = (model.sections ?? [])
    .map((section) => ({ ...section, index: pageIndex.get(section.pageStart) }))
    .filter((section): section is typeof section & { index: number } => section.index !== undefined)
    .sort((left, right) => left.index - right.index)
  const sections = orderedSections.map((section, index) => ({
    name: section.name,
    startPage: pages[section.index]?.name ?? section.pageStart,
    pages: pages.slice(section.index, orderedSections[index + 1]?.index).map((page) => page.name),
  }))
  const styleName = paragraphStyleNamer(model)
  const storyRanges = new Map(model.stories.map((story) => [story.id, styledRanges(story.root)]))
  for (const page of pages)
    page.paragraphs = page.stories
      .flatMap((story) => storyRanges.get(story) ?? [])
      .flatMap((range) => range.paragraphs.map((text) => ({ style: styleName(range.style), text })))
  const styleUses = new Map<string, Map<string, { count: number; texts: string[] }>>()
  for (const page of pages) {
    for (const range of page.stories.flatMap((story) => storyRanges.get(story) ?? [])) {
      const pageUses = styleUses.get(range.style) ?? new Map()
      const use = pageUses.get(page.name) ?? { count: 0, texts: [] }
      use.count += 1
      const text = range.paragraphs.filter(Boolean).join(' ')
      if (text) use.texts.push(text)
      pageUses.set(page.name, use)
      styleUses.set(range.style, pageUses)
    }
  }
  const paragraphStyles = [...styleUses].map(([id, pageUses]) => ({
    name: styleName(id),
    pages: [...pageUses].map(([page, use]) => ({ page, ...use })),
  }))
  return { pages, masters, sections, paragraphStyles }
}
