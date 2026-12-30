import { documentPages, openingPage, storyPageUses } from './chapter-parents.ts'
import { bodyStories } from './chapter-stories.ts'
import { ConditionMapper } from './conditions.ts'
import { type AnswerCandidates, readAnswers } from './conversion-answers.ts'
import type { IdmlAnswers, IdmlFindings, IdmlInspection, IdmlPartMarker } from './conversion-types.ts'
import { type DirectionStyle, usedDirectionStyles } from './directions.ts'
import { idmlFindings } from './findings.ts'
import type { IdmlModel } from './model.ts'
import { hasOpenerArt } from './opener-art.ts'
import { NO_OPENERS, type OpenerRequest } from './opener-section.ts'
import { type OpenerPlan, planOpeners } from './openers.ts'
import { type PartModelStories, partModel, type ResolvedPartModel, type StoryFirstPage } from './part-runs.ts'
import { directionQuestions, idmlQuestions, openerQuestions } from './questions.ts'
import { refusal } from './refusal.ts'
import { ReportCollector } from './report.ts'

export interface IdmlConversion {
  findings: IdmlFindings
  storyFirstPages: StoryFirstPage[]
  storyModel: PartModelStories
  openerPlan: OpenerPlan
  parts: ResolvedPartModel
  answers: IdmlAnswers & { parts: IdmlPartMarker }
}

interface ConversionFacts {
  findings: IdmlFindings
  storyFirstPages: StoryFirstPage[]
  storyModel: PartModelStories
  openerPlan: OpenerPlan
  /** The pages where a chapter opens with art. */
  openerPages: string[]
  /** The styles the text uses that may mark directions. */
  usedStyles: DirectionStyle[]
}

/** What the conversion asks of the opening pages. */
export function openerRequest(conversion: IdmlConversion | undefined): OpenerRequest {
  if (!conversion) return NO_OPENERS
  return {
    pages: new Set(conversion.answers.openers?.pages),
    titleStyle: conversion.answers.chapterTitles?.paragraphStyle,
    partOpeners: new Set(conversion.parts.parts.flatMap((part) => part.openerStories)),
  }
}

// Only the layers are read, so nothing is reported.
function openerArtPages(model: IdmlModel, plan: OpenerPlan): string[] {
  const conditions = new ConditionMapper(model.conditional, new ReportCollector())
  const pages = documentPages(model)
  return [...new Set(pages.filter((page) => plan.flows.has(page) && hasOpenerArt(page, conditions)).map((page) => page.name))]
}

function storyStarts(model: IdmlModel): StoryFirstPage[] {
  const uses = storyPageUses(model)
  const masterStories = new Set(model.masterStoryIds)
  const result: StoryFirstPage[] = []
  const seen = new Set<string>()
  for (const spread of model.spreads) {
    for (const page of spread.pages) {
      for (const story of page.stories) {
        if (seen.has(story) || masterStories.has(story)) continue
        const opening = openingPage(story, model, uses)
        if (opening) result.push({ story, page: opening.page.name })
        seen.add(story)
      }
    }
  }
  return result
}

function conversionFacts(model: IdmlModel): ConversionFacts {
  const findings = idmlFindings(model)
  const uses = storyPageUses(model)
  const stories = bodyStories(model, uses)
  const openerPlan = planOpeners(model, stories, uses)
  return {
    findings,
    storyFirstPages: storyStarts(model),
    storyModel: { universe: stories.map((story) => story.id), claimed: openerPlan.claimed },
    openerPlan,
    openerPages: openerArtPages(model, openerPlan),
    usedStyles: usedDirectionStyles(model),
  }
}

function answerCandidates({ openerPages, usedStyles }: ConversionFacts): AnswerCandidates {
  return { openerPages, directionStyles: usedStyles.map((style) => style.name) }
}

export function inspectModel(model: IdmlModel, value: unknown = {}): IdmlInspection {
  const facts = conversionFacts(model)
  const answers = readAnswers(facts.findings, value, answerCandidates(facts))
  if (answers.parts && answers.titles && 'list' in answers.titles) {
    const resolved = partModel(facts.findings, facts.storyFirstPages, answers.parts, answers.titles, facts.storyModel)
    validateTitleCount(resolved, answers.titles.list.length)
  }
  const questions = idmlQuestions(facts.findings, facts.storyFirstPages, answers, facts.storyModel)
  const optional = [...openerQuestions(facts.openerPages, answers), ...directionQuestions(facts.usedStyles, answers)]
  return { findings: facts.findings, questions: [...questions, ...optional] }
}

function validateTitleCount(parts: ResolvedPartModel, supplied: number): void {
  const count = parts.parts.length
  if (supplied !== count)
    throw refusal(
      `the titles answer has ${supplied} titles, but the parts answer produces ${count} parts`,
      `supply exactly ${count} titles in part order`,
    )
}

export function conversionFor(model: IdmlModel, value: unknown = {}): IdmlConversion {
  const facts = conversionFacts(model)
  const answers = readAnswers(facts.findings, value, answerCandidates(facts))
  const resolved = answers.parts
    ? partModel(facts.findings, facts.storyFirstPages, answers.parts, answers.titles, facts.storyModel)
    : undefined
  if (resolved && answers.titles && 'list' in answers.titles) validateTitleCount(resolved, answers.titles.list.length)
  const question = idmlQuestions(facts.findings, facts.storyFirstPages, answers, facts.storyModel).find((open) => !open.optional)
  if (question)
    throw refusal(
      `IDML conversion question ${JSON.stringify(question.id)} is unanswered; candidates: ${question.candidates.map((candidate) => candidate.label).join('; ')}`,
      `inspect the IDML and pass answers.${question.id}`,
    )
  const completeAnswers: IdmlAnswers & { parts: IdmlPartMarker } = answers.parts
    ? { ...answers, parts: answers.parts }
    : { ...answers, parts: { none: true } }
  return {
    ...facts,
    answers: completeAnswers,
    parts: resolved ?? partModel(facts.findings, facts.storyFirstPages, completeAnswers.parts, completeAnswers.titles, facts.storyModel),
  }
}
