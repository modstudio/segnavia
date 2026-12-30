/** What each chapter says, which tells imported chapters apart where no title does. */
export function chapterTexts(entries: readonly object[]): string[] {
  return entries.map((entry) => ('html' in entry && typeof entry.html === 'string' ? entry.html.replace(/<[^>]*>/g, '') : ''))
}

interface Said {
  name: string
  attributes: Record<string, string>
  location: string
  children: Said[]
  text?: string
}

/** A story of one paragraph that says the text. */
export function saying(text: string): Said {
  const content = { name: 'Content', attributes: {}, location: `${text}#content`, children: [], text }
  const range = { name: 'ParagraphStyleRange', attributes: {}, location: `${text}#range`, children: [content] }
  return { name: 'Story', attributes: {}, location: text, children: [range] }
}

/** The part of a story that says its own id, to tell it by. */
export function saidStory(id: string): { name: string; content: string } {
  const content = `<Story Self="${id}"><ParagraphStyleRange><Content>${id}</Content></ParagraphStyleRange></Story>`
  return { name: `Stories/Story_${id}.xml`, content }
}
