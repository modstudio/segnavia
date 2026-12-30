import { expect, test } from 'bun:test'
import { chapterParents, storyPageUses } from './chapter-parents.ts'
import type { MasterMapping } from './masters.ts'
import type { IdmlModel } from './model.ts'
import { PageVisibility } from './page-visibility.ts'
import { ReportCollector } from './report.ts'

test('reports a mixed-master chapter as structured data and breaks ties by page order', () => {
  const model: IdmlModel = {
    id: 'mixed',
    preferences: {
      pageWidth: 100,
      pageHeight: 100,
      facingPages: true,
      binding: 'left-to-right',
      margin: { top: 10, bottom: 10, left: 10, right: 10 },
    },
    spreads: [
      {
        id: 's',
        pages: [
          { id: 'opening', name: 'opening', appliedMaster: 'a', stories: ['body'], side: 'right' },
          { id: 'first-verso', name: 'first-verso', appliedMaster: 'a', stories: ['body'], side: 'left' },
          { id: 'second-verso', name: 'second-verso', appliedMaster: 'b', stories: ['body'], side: 'left' },
        ],
      },
    ],
    masterSpreads: [],
    stories: [{ id: 'body', part: 'body' }],
    masterStoryIds: [],
    partsRead: [],
  }
  const mapping: MasterMapping = {
    parents: [],
    css: '',
    mappedStories: new Set(),
    parentFor: (master, role) => `${master}-${role}`,
    marginFor: () => model.preferences.margin,
    visibility: new PageVisibility([], new ReportCollector()),
  }
  const report = new ReportCollector()
  expect(chapterParents('body', model, storyPageUses(model), mapping, report)).toEqual([
    { when: { blank: true }, parent: 'segnavia:blank' },
    { when: { position: 'sectionFirst' }, parent: 'a-recto' },
    { when: { face: 'verso' }, parent: 'a-verso' },
    { parent: 'segnavia:recto' },
  ])
  expect(report.data().mixedMasterChapters).toEqual([{ chapter: 'body', side: 'verso', masters: ['a', 'b'], chosen: 'a' }])
})
