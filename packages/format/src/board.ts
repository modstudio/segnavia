import { z } from 'zod'
import { closedObject, isRecord, isUnknownArray } from './closed-object.ts'
import { Box, MeasuredSize } from './deck.ts'
import { TextDirection } from './direction.ts'
import { AssetKind } from './placement.ts'
import { refineBoard } from './refine-board.ts'

const BoardKind = AssetKind

// The board's minimum width is about one em: the smallest width that holds one glyph at the board's label text size, in board units.
export const LABEL_MIN_WIDTH = 16

export const BoardItem = closedObject({
  id: z.string(),
  kind: BoardKind,
  address: z.string().min(1, 'item address is empty; provide a non-empty address'),
  x: z.number(),
  y: z.number(),
  width: z.number().positive('item width is not positive; provide a width greater than zero'),
})
export type BoardItem = z.infer<typeof BoardItem>

export const BoardLabel = closedObject({
  id: z.string(),
  text: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().optional(),
  size: MeasuredSize.optional(),
})
export type BoardLabel = z.infer<typeof BoardLabel>

export const GridCell = closedObject({
  id: z.string(),
  row: z.number(),
  column: z.number(),
})
export type GridCell = z.infer<typeof GridCell>

export const BoardSection = closedObject({
  id: z.string(),
  title: z.string(),
  rectangle: Box,
  items: z.array(z.string()),
  layout: z.enum(['auto', 'manual']).optional(),
  cells: z.array(GridCell).optional(),
})
export type BoardSection = z.infer<typeof BoardSection>

export const BoardProperties = closedObject({
  title: z.string(),
  direction: TextDirection,
})

const BoardShape = z.preprocess(
  (value) => {
    if (!isRecord(value)) return value
    const board = value
    return {
      ...board,
      sections: isUnknownArray(board['sections'])
        ? board['sections'].map((section) => {
            if (!isRecord(section) || !isUnknownArray(section['items'])) return section
            const seen = new Set<unknown>()
            return {
              ...section,
              items: section['items'].filter((id) => {
                if (seen.has(id)) return false
                seen.add(id)
                return true
              }),
            }
          })
        : board['sections'],
    }
  },
  BoardProperties.extend({
    items: z.array(BoardItem),
    labels: z.array(BoardLabel),
    sections: z.array(BoardSection),
  }),
)

export const Board = BoardShape.superRefine((board, ctx) => {
  refineBoard(board, ctx, LABEL_MIN_WIDTH)
})
export type Board = z.infer<typeof Board>
