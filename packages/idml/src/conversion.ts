import { openingPage, storyPageUses } from './chapter-parents.ts'
import { orderedStories } from './chapter-stories.ts'
import { readAnswers } from './conversion-answers.ts'
import type { IdmlAnswers, IdmlFindings, IdmlInspection, IdmlPartMarker } from './conversion-types.ts'
import { idmlFindings } from './findings.ts'
import type { IdmlModel } from './model.ts'
import { type OpenerPlan, planOpeners } from './openers.ts'
import { type PartModelStories, partModel, type ResolvedPartModel, type StoryFirstPage } from './part-runs.ts'
import { idmlQuestions } from './questions.ts'
import { refusal } from './refusal.ts'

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
  const anchoredIds = new Set((model.anchoredFrames ?? []).map((frame) => frame.story))
  const anchoredOnly = new Set([...anchoredIds].filter((story) => !uses.has(story)))
  const stories = orderedStories(model, anchoredOnly)
  const openerPlan = planOpeners(model, stories, uses)
  return {
    findings,
    storyFirstPages: storyStarts(model),
    storyModel: { universe: stories.map((story) => story.id), claimed: openerPlan.claimed },
    openerPlan,
  }
}

export function inspectModel(model: IdmlModel, value: unknown = {}): IdmlInspection {
  const facts = conversionFacts(model)
  const answers = readAnswers(facts.findings, value)
  if (answers.parts && answers.titles && 'list' in answers.titles) {
    const resolved = partModel(facts.findings, facts.storyFirstPages, answers.parts, answers.titles, facts.storyModel)
    validateTitleCount(resolved, answers.titles.list.length)
  }
  return { findings: facts.findings, questions: idmlQuestions(facts.findings, facts.storyFirstPages, answers, facts.storyModel) }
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
  const answers = readAnswers(facts.findings, value)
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
