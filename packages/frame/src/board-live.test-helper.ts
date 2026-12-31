import type { liveBoardItem } from './board-live.ts'

type LiveBook = Extract<Parameters<typeof liveBoardItem>[0], { kind: 'book' }>

export function bookItem(foot = '<span data-motif="held"></span>'): LiveBook {
  return {
    kind: 'book' as const,
    size: { width: 100, height: 140 },
    view: {
      html: '<main data-segnavia-galleys></main>',
      pagination: {
        paper: { width: 100, height: 140 },
        margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
        columnGap: 0,
        geometries: [
          {
            paper: { width: 100, height: 140 },
            margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
            columns: { count: 1, gap: 0 },
            parents: [{ name: 'body', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } }],
          },
        ],
        direction: 'ltr' as const,
        numbering: { frontMatter: 'roman-lower' as const, body: 'arabic' as const, printed: { frontMatter: true, body: true } },
        rectoOpenings: false,
        orphans: 2,
        widows: 2,
        parents: [
          {
            name: 'body',
            regions: { foot: { edge: 'blockEnd' as const, html: foot } },
            margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
          },
        ],
        endnotePlacement: 'book' as const,
        contents: { pageNumbers: true, depth: 2 },
      },
    },
  }
}
