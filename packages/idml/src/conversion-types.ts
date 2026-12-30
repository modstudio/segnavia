export interface IdmlFindingPage {
  id: string
  name: string
  spread: string
  appliedMaster?: string
  stories: string[]
  paragraphs: { style: string; text: string }[]
}

export interface IdmlPageUse {
  page: string
  count: number
  texts: string[]
}

export interface IdmlFindings {
  pages: IdmlFindingPage[]
  masters: { name: string; pages: string[] }[]
  sections: { name: string; startPage: string; pages: string[] }[]
  paragraphStyles: { name: string; pages: IdmlPageUse[] }[]
}

export type IdmlPartMarker = { master: string } | { paragraphStyle: string } | { section: true } | { pages: string[] } | { none: true }
export type IdmlTitleAnswer = { paragraphStyle: string } | { firstParagraph: true } | { list: string[] }
export interface IdmlStyleAnswer {
  paragraphStyle: string
}
export interface IdmlOpenerAnswer {
  /** The names of the pages whose art becomes their chapter's opener. */
  pages: string[]
}
export interface IdmlDirectionsAnswer {
  /** The names of the paragraph and character styles whose text is a direction. */
  styles: string[]
}
export interface IdmlAnswers {
  parts?: IdmlPartMarker
  titles?: IdmlTitleAnswer
  chapterTitles?: IdmlStyleAnswer
  openers?: IdmlOpenerAnswer
  directions?: IdmlDirectionsAnswer
}
export type IdmlAnswer = IdmlPartMarker | IdmlTitleAnswer | IdmlStyleAnswer | IdmlOpenerAnswer | IdmlDirectionsAnswer
export interface IdmlPreview {
  parts: { openerPage: string; title?: string; chapters: number }[]
  untitled: number
}
export interface IdmlCandidate {
  answer?: IdmlAnswer
  label: string
  /** The parts the answer would produce; absent where the answer makes no parts. */
  preview?: IdmlPreview
}
export interface IdmlQuestion {
  id: 'parts' | 'titles' | 'chapterTitles' | 'openers' | 'directions'
  prompt: string
  candidates: IdmlCandidate[]
  accepts: 'pages' | 'titles' | 'paragraphStyle' | 'styles'
  /** An optional question left open never refuses an import; the file is mapped without it. */
  optional?: boolean
}
export interface IdmlInspection {
  findings: IdmlFindings
  questions: IdmlQuestion[]
}
