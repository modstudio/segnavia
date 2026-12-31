import type { ParentRules, PrintedPages } from '@segnavia/format'
import { type ChildNode, isTag } from 'domhandler'
import { continuingFlowRoots } from './book/book-continue.ts'
import { type BuiltSection, flowAttribs, numberingAttribs, recordAttribs } from './book/book-held.ts'
import { element } from './book/dom.ts'
import { bindRecordValues } from './record-values.ts'
import { parse, serialize } from './sanitize.ts'
import { styleSetAttribute } from './style-names.ts'

type PrintedSection = NonNullable<PrintedPages['sections']>[number]

export function printedSectionBodies(section: PrintedSection): string[] {
  return 'pages' in section ? section.pages.map((page) => page.html) : [section.html]
}

export function withPrintedSectionBodies(section: PrintedSection, bodies: string[]): PrintedSection {
  return 'pages' in section
    ? { ...section, pages: section.pages.map((page, index) => ({ ...page, html: bodies[index] ?? page.html })) }
    : { ...section, html: bodies[0] ?? section.html }
}

function headingDestinations(nodes: readonly ChildNode[], prefix?: string): string[] {
  const ids: string[] = []
  for (const node of nodes) {
    if (!isTag(node)) continue
    if (/^h[1-6]$/.test(node.name) && node.attribs['data-segnavia-id']) {
      node.attribs.id = prefix ? `${prefix}-${node.attribs['data-segnavia-id']}` : (node.attribs.id ?? node.attribs['data-segnavia-id'])
      ids.push(node.attribs.id)
    }
    ids.push(...headingDestinations(node.children, prefix))
  }
  return ids
}

function printedHeadingDestinations(html: string, destinations: string[], prefix?: string): string {
  const document = parse(html)
  const ids = headingDestinations(document.children, prefix)
  destinations.push(...ids)
  return serialize(document.children)
}

export interface PrintedSectionHtml {
  html: string
  destinations: string[]
}

function sectionOutlineHtml(section: PrintedSection, destinations: string[]): string {
  if ('pages' in section) return section.pages.map((page) => printedHeadingDestinations(page.html, destinations)).join('')
  const bound = bindRecordValues(section)
  return printedHeadingDestinations(bound.html, destinations, bound.record ? bound.id : undefined)
}

export function printedSectionOutlineHtml(section: PrintedSection): PrintedSectionHtml {
  const destinations: string[] = []
  return { html: sectionOutlineHtml(section, destinations), destinations }
}

export function printedSectionFlows(sections: readonly PrintedSection[], rules: ParentRules): PrintedSectionHtml {
  const destinations: string[] = []
  const built: BuiltSection[] = sections.map((section) => {
    const fixed = 'pages' in section
    const document = parse(fixed ? '' : sectionOutlineHtml(section, destinations))
    const attribs = flowAttribs(
      section.opens,
      section.parentRules ?? rules,
      {
        ...numberingAttribs(section.numbering),
        'data-sequence': 'body',
        ...(section.styleSet === undefined ? {} : { [styleSetAttribute]: section.styleSet }),
        ...(!fixed && section.record ? recordAttribs(section.record) : {}),
        ...(fixed ? { 'data-segnavia-kind': 'fixed' } : {}),
      },
      section.pageGeometry,
    )
    const children =
      'pages' in section
        ? section.pages.map((page, index) =>
            element(
              'div',
              { 'data-segnavia-designed-page': String(index + 1), hidden: '' },
              parse(printedHeadingDestinations(page.html, destinations)).children,
            ),
          )
        : document.children
    return {
      info: { id: section.id, kind: 'chapter', division: 'body', title: section.title, opens: section.opens },
      node: element('div', { 'data-segnavia-flow': section.id, id: section.id, ...attribs }, children),
    }
  })
  return {
    html: continuingFlowRoots(built)
      .map((section) => serialize(section.node))
      .join(''),
    destinations,
  }
}
