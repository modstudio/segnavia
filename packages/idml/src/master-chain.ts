// A parent page's base is the master its own master page applies, else the
// spread's BasedOn, and none when master items are hidden. Parent pages refuse
// unknown bases and cycles, so faulty links are dropped here and reported.
import type { ReportCollector } from './report.ts'
import type { IdmlMasterPage, IdmlMasterSpread } from './types.ts'

export const IDML_NONE_MASTER = 'n'
const MAX_BASE_DEPTH = 8

export type PageRole = 'recto' | 'verso'

export interface MasterNode {
  master: IdmlMasterSpread
  page: IdmlMasterPage
  /** The role the parent page was built for; a single-page master serves both as recto. */
  role: PageRole
  name: string
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'master'

export function parentName(master: IdmlMasterSpread, role: PageRole): string {
  return `idml-${slug(master.name)}-${master.pages.length === 1 ? 'recto' : role}`
}

export function pageSideForRole(role: PageRole, rtl: boolean): 'left' | 'right' {
  return role === 'recto' ? (rtl ? 'left' : 'right') : rtl ? 'right' : 'left'
}

/** The physical side a master page is built on: its own, else the one its role faces. */
export function masterPageSide(page: IdmlMasterPage, role: PageRole, rtl: boolean): 'left' | 'right' {
  if (page.side === 'left' || page.side === 'right') return page.side
  return pageSideForRole(role, rtl)
}

export function masterPage(master: IdmlMasterSpread, role: PageRole, rtl: boolean): IdmlMasterPage | undefined {
  if (master.pages.length === 1) return master.pages[0]
  const side = pageSideForRole(role, rtl)
  return master.pages.find((page) => page.side === side)
}

export function masterRoles(master: IdmlMasterSpread): PageRole[] {
  return master.pages.length === 1 ? ['recto'] : ['recto', 'verso']
}

function baseId(master: IdmlMasterSpread, page: IdmlMasterPage): string | undefined {
  if (master.showMasterItems === false || page.showMasterItems === false) return undefined
  const applied = page.appliedMaster === IDML_NONE_MASTER ? undefined : page.appliedMaster
  const id = applied ?? master.basedOn
  return id === IDML_NONE_MASTER ? undefined : id
}

export class MasterChains {
  private readonly byId: Map<string, IdmlMasterSpread>
  // A decided node holds its base, or undefined when it has none or the link was dropped.
  private readonly bases = new Map<string, MasterNode | undefined>()

  private readonly rtl: boolean
  private readonly report: ReportCollector

  constructor(masters: IdmlMasterSpread[], rtl: boolean, report: ReportCollector) {
    this.byId = new Map(masters.map((master) => [master.id, master]))
    this.rtl = rtl
    this.report = report
  }

  node(master: IdmlMasterSpread, role: PageRole): MasterNode | undefined {
    const page = masterPage(master, role, this.rtl)
    if (!page) return undefined
    return { master, page, role: master.pages.length === 1 ? 'recto' : role, name: parentName(master, role) }
  }

  baseOf(node: MasterNode): MasterNode | undefined {
    return this.bases.get(node.name + node.master.id)
  }

  /** The applied masters and every master a surviving link reaches. */
  reach(applied: ReadonlySet<string>): Set<string> {
    const reached = new Set([...this.byId.keys()].filter((id) => applied.has(id)))
    for (const id of reached) {
      const master = this.byId.get(id)
      if (!master) continue
      for (const role of masterRoles(master)) {
        const node = this.node(master, role)
        if (!node) continue
        this.walk(node)
        const base = this.baseOf(node)
        if (base) reached.add(base.master.id)
      }
    }
    return reached
  }

  // Follows one chain from its applied end, so a chain past the limit loses its far links.
  private walk(start: MasterNode): void {
    const path = new Set<string>()
    let node: MasterNode | undefined = start
    while (node) {
      const key: string = node.name + node.master.id
      path.add(key)
      const base: MasterNode | undefined = this.bases.has(key) ? this.bases.get(key) : this.link(node, path)
      const tooDeep: boolean = base !== undefined && path.size > MAX_BASE_DEPTH
      if (tooDeep) this.fault('master base depth', node)
      this.bases.set(key, tooDeep ? undefined : base)
      node = tooDeep ? undefined : base
    }
  }

  private link(node: MasterNode, path: ReadonlySet<string>): MasterNode | undefined {
    const id = baseId(node.master, node.page)
    if (!id) return undefined
    const master = this.byId.get(id)
    const base = master ? this.node(master, node.role) : undefined
    if (!base) this.fault(`master base unknown:${id}`, node)
    else if (path.has(base.name + base.master.id)) this.fault('master base cycle', node)
    else return base
    return undefined
  }

  private fault(key: string, node: MasterNode): void {
    this.report.addOnce(this.report.unsupportedElements, key, `${node.master.name}#${node.page.id}`)
  }
}
