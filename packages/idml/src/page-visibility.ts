// A body page that hides its master items takes a parent page with the same
// margins and no regions. A page whose visibility no chosen parent carries is
// named in the report.
import type { ParentPage } from '@segnavia/format'
import { IDML_NONE_MASTER } from './master-chain.ts'
import type { ReportCollector } from './report.ts'
import type { IdmlPage } from './types.ts'

const hasMaster = (page: IdmlPage) => Boolean(page.appliedMaster && page.appliedMaster !== IDML_NONE_MASTER)

export class PageVisibility {
  private readonly bare = new Set<string>()
  private readonly judged = new Set<string>()

  private readonly parents: ParentPage[]
  private readonly report: ReportCollector

  constructor(parents: ParentPage[], report: ReportCollector) {
    this.parents = parents
    this.report = report
  }

  /** The region-free twin of a parent page, added when first asked for. */
  bareParent(name: string): string {
    const parent = this.parents.find((candidate) => candidate.name === name)
    if (!parent) return name
    const bare = `${name}-bare`
    if (!this.bare.has(bare)) this.parents.push({ name: bare, margin: parent.margin, regions: {} })
    this.bare.add(bare)
    return bare
  }

  judge(page: IdmlPage, parent: string): void {
    if (!hasMaster(page)) return
    this.judged.add(page.id)
    if (parent !== 'idml-none' && (page.showMasterItems === false) !== this.bare.has(parent)) this.lose(page)
  }

  reportUnjudged(pages: IdmlPage[]): void {
    for (const page of pages) {
      if (page.showMasterItems === false && hasMaster(page) && !this.judged.has(page.id)) this.lose(page)
    }
  }

  private lose(page: IdmlPage): void {
    this.report.addOnce(this.report.unsupportedElements, 'Page ShowMasterItems', page.id)
  }
}
