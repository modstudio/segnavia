import { expect, test } from 'bun:test'
import { openShadowRoots } from './shadow-roots.ts'

test.each([
  ['<template shadowrootmode="closed">', '<template shadowrootmode="open">'],
  ["<TEMPLATE title='a > b' ShadowRootMode = 'Closed' id=x>", "<TEMPLATE title='a > b' ShadowRootMode = 'open' id=x>"],
  ['<template shadowrootmode=closed>', '<template shadowrootmode=open>'],
  ['<template shadowrootmode="&#99;losed">', '<template shadowrootmode="open">'],
  [
    '<p>é</p><template shadowrootmode=closed><template shadowrootmode="closed"></template></template>',
    '<p>é</p><template shadowrootmode=open><template shadowrootmode="open"></template></template>',
  ],
])('opens the closed shadow root %s', (closed, open) => {
  expect(openShadowRoots(closed)).toBe(open)
})

const TAG = '<template shadowrootmode="closed">'

test.each([
  ['a textarea', `<textarea>${TAG}</textarea>`],
  ['a style sheet', `<style>/* ${TAG} */</style>`],
  ['a title', `<title>${TAG}</title>`],
  ['a comment', `<!-- ${TAG} -->`],
  ['an attribute value', `<p title='${TAG}'>x</p>`],
  ['another attribute of a template', '<template title=\' shadowrootmode="closed"\' shadowrootmode="open">'],
  ['another element', '<div shadowrootmode="closed">'],
  ['a repeated attribute the browser ignores', '<template shadowrootmode="open" shadowrootmode="closed">'],
])('leaves the same words in %s alone', (_, html) => {
  expect(openShadowRoots(html)).toBe(html)
})
