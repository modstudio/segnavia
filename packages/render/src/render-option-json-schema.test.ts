import { expect, test } from 'bun:test'
import { Limits } from '@segnavia/format'
import { z } from 'zod'
import { renderOptionJsonSchemas } from './render-option-schemas.ts'

test('emits input JSON Schema for render options and host limits', () => {
  const schemas = renderOptionJsonSchemas()
  const plainSchemas = JSON.parse(JSON.stringify(schemas)) as Record<string, { properties?: Record<string, unknown>; type?: string }>
  const planSchema = plainSchemas.bookPdf?.properties?.plan
  if (planSchema === undefined) throw new Error('bookPdf JSON Schema needs a plan property')
  const planBranches = (planSchema as { anyOf?: unknown }).anyOf
  if (!Array.isArray(planBranches)) throw new Error('bookPdf plan JSON Schema needs an anyOf branch list')
  const planObjectBranch = planBranches.find(
    (branch): branch is { properties?: Record<string, unknown>; type: 'object' } =>
      typeof branch === 'object' && branch !== null && 'type' in branch && branch.type === 'object',
  )
  if (planObjectBranch === undefined) throw new Error('bookPdf plan JSON Schema needs an object branch')
  expect(planObjectBranch.properties?.version).toBeDefined()
  expect(plainSchemas).toMatchObject({
    pagePdf: {
      type: 'object',
      properties: {
        protection: { properties: { ownerPassword: { type: 'string' } } },
        watermark: { properties: { opacity: { type: 'number', exclusiveMinimum: 0, maximum: 1 } } },
        preflight: { properties: { profile: { anyOf: expect.any(Array) } } },
      },
    },
    bookPdf: { type: 'object', properties: { breaks: { type: 'array', items: { type: 'string' } } } },
    bookPlan: { type: 'object', properties: { breaks: { type: 'array', items: { type: 'string' } } } },
    pagesPdf: { type: 'object' },
    pageImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'jpeg', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        scale: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
        page: { type: 'integer', exclusiveMinimum: 0 },
      },
    },
    coverImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        width: { type: 'integer', exclusiveMinimum: 0 },
      },
    },
    slideImage: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['png', 'jpeg', 'webp'] },
        omitBackground: { type: 'boolean' },
        quality: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 100 } },
        scale: { type: 'number', exclusiveMinimum: 0 },
        width: { type: 'number', exclusiveMinimum: 0 },
      },
    },
    deckPdf: {
      type: 'object',
      properties: {
        layout: { type: 'string' },
        notesPaper: { type: 'object', properties: { paper: expect.any(Object) } },
        labels: { type: 'object', properties: { noSpeakerNotes: { type: 'string' } } },
        forms: { type: 'string' },
      },
    },
    deckVideo: {
      type: 'object',
      properties: {
        size: {
          type: 'object',
          properties: {
            width: { type: 'integer', minimum: 16, maximum: 4096, multipleOf: 2 },
            height: { type: 'integer', minimum: 16, maximum: 4096, multipleOf: 2 },
          },
        },
        fps: { type: 'integer', minimum: 1, maximum: 60 },
        captions: { type: 'boolean' },
        untimedHoldMs: { type: 'number', minimum: 0 },
        device: { type: 'string' },
        playerStyle: { type: 'object' },
        playerCss: { type: 'string' },
        outputPath: { type: 'string' },
      },
    },
  })
  expect(schemas.deckPdf?.properties).not.toHaveProperty('nonce')
  expect(Object.keys(schemas).sort()).toEqual(
    [
      'bookPdf',
      'bookPlan',
      'coverImage',
      'deckPdf',
      'deckVideo',
      'mergePdfs',
      'pageImage',
      'pagePdf',
      'pagesPdf',
      'pdfPageImage',
      'proofImage',
      'slideImage',
      'stampPdf',
    ].sort(),
  )
  expect(schemas.proofImage?.properties).not.toHaveProperty('profile')
  expect(schemas.stampPdf?.properties).not.toHaveProperty('fonts')
  expect(schemas.stampPdf?.properties).not.toHaveProperty('assets')
  expect(schemas.stampPdf?.properties).not.toHaveProperty('assetBudget')
  expect(z.toJSONSchema(Limits, { io: 'input' })).toMatchObject({ type: 'object' })
})
