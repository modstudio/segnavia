// Makes an answered opening page's art the chapter's opener, over a heading of the chapter's own.
import { chapterTitle } from './chapter-titles.ts'
import type { IdmlConversion } from './conversion.ts'
import type { IdmlModel } from './model.ts'
import { hasOpenerArt, openerArtwork, type SectionOpener } from './opener-art.ts'
import { unmarked, withoutTitle } from './opener-title.ts'
import { paragraphStyleNamer } from './paragraph-text.ts'
import { layerHeld, type PlacedArtContext } from './placed-art.ts'
import type { IdmlPage, IdmlStory } from './types.ts'

/** What the host asks of the opening pages. */
export interface OpenerRequest {
  /** The names of the pages whose art opens a chapter. */
  pages: ReadonlySet<string>
  titleStyle: string | undefined
  /** The stories a part opens with, which are no section of their own. */
  partOpeners: ReadonlySet<string>
}

export function openerRequest(conversion: IdmlConversion | undefined): OpenerRequest {
  return {
    pages: new Set(conversion?.answers.openers?.pages),
    titleStyle: conversion?.answers.chapterTitles?.paragraphStyle,
    partOpeners: new Set(conversion?.parts.parts.flatMap((part) => part.openerStories)),
  }
}

/** Says, for a story that may give up its title, which paragraph styles are the title's. */
export function titleMarks(
  model: IdmlModel,
  conversion: IdmlConversion | undefined,
): (story: string) => ((style: string | undefined) => boolean) | undefined {
  const { pages, titleStyle } = openerRequest(conversion)
  const plan = conversion?.openerPlan
  const stories = new Set<string>()
  for (const [page, flow] of plan?.flows ?? []) {
    if (!pages.has(page.name)) continue
    stories.add(flow)
    for (const frame of page.bodyFrames ?? []) if (plan?.claimed.has(frame.story)) stories.add(frame.story)
  }
  const styleName = paragraphStyleNamer(model)
  const titles = (style: string | undefined) => style !== undefined && styleName(style) === titleStyle
  return (story) => (titleStyle !== undefined && stories.has(story) ? titles : undefined)
}

interface OpeningPage {
  page: IdmlPage
  flow: { story: IdmlStory; mapped: { html: string } }
  /** The claimed headers, from the top of the page. */
  headers: { frame: { story: string; layer?: string }; html: string }[]
}

export interface OpenedChapter {
  opener: SectionOpener
  /** The header text that stays ahead of the chapter's own. */
  lead: string
  /** The chapter's own text. */
  text: string
}

// The chapter as its opener leaves it, or why the page cannot open it.
function opening(
  model: IdmlModel,
  { page, flow, headers }: OpeningPage,
  request: OpenerRequest,
  context: PlacedArtContext,
): OpenedChapter | 'part opener' | 'untitled' | 'missing asset' {
  if (request.partOpeners.has(flow.story.id)) return 'part opener'
  const held = new Map([[flow.story.id, headers.map((header) => header.frame.story)]])
  const title = chapterTitle(model, request.titleStyle, held)(flow.story)
  const pieces = title ? withoutTitle([...headers.map((header) => header.html), flow.mapped.html]) : undefined
  if (!pieces) return 'untitled'
  const opener = openerArtwork(page, context)
  if (!opener) return 'missing asset'
  const lead = headers.map((header, index) => {
    const html = pieces[index] ?? ''
    return html ? layerHeld(html, header.frame.layer, context.conditions) : ''
  })
  return { opener, lead: lead.join(''), text: pieces.at(-1) ?? '' }
}

/** Undefined where the page was not asked for, or cannot open its chapter, which is reported. */
export function openedChapter(
  model: IdmlModel,
  entry: OpeningPage,
  request: OpenerRequest,
  context: PlacedArtContext,
): OpenedChapter | undefined {
  if (!request.pages.has(entry.page.name) || !hasOpenerArt(entry.page, context.conditions)) return undefined
  const chapter = opening(model, entry, request, context)
  if (typeof chapter !== 'string') return chapter
  context.report.add(context.report.unsupportedElements, `opener:${chapter}`, entry.page.id)
  return undefined
}

/** A mapped story as it reads where it gives up no title. */
export function keptWhole<T extends { mapped: { html: string } }>(entry: T): T {
  return { ...entry, mapped: { ...entry.mapped, html: unmarked(entry.mapped.html) } }
}
