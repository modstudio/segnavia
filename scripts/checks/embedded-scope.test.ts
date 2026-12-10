import { describe, expect, test } from 'bun:test'
import { checkEmbeddedScope } from './embedded-scope.ts'

const replaced = (name: string): string =>
  `${name} is a function declaration that another definition of the same name replaces in one embedded script scope; ` +
  'rename one of them to clear this refusal.'

describe('embedded script scope', () => {
  test('refuses a declared helper replaced by a var hoisted out of a block inside the frame wrapper', () => {
    const script =
      '(function(){\nfunction measureNotes(context,placed){return placed.length}\n' +
      'try{var measureNotes=function(){return []};}catch(error){}\n})();'
    expect(checkEmbeddedScope('composer', script)).toEqual([
      { rule: 'embedded-scope', path: 'composer', message: replaced('measureNotes') },
    ])
  })

  test('refuses two different declarations of one name', () => {
    const script = 'function noteRefusal(input,id){return id}\nfunction noteRefusal(page,id){return page}'
    expect(checkEmbeddedScope('layout', script)).toEqual([{ rule: 'embedded-scope', path: 'layout', message: replaced('noteRefusal') }])
  })

  test('accepts aliases, identical definitions, rebound vars and names local to a function', () => {
    const script =
      'function pageFace(index){return index}\nvar pageFace=function pageFace(index){return index};\n' +
      'var selectParent=selectParent;\nvar scan=function scan(html){return html};' +
      'var raw=scan;var scan=function(html){return raw(html)};\n' +
      'function outer(){var measureNotes=1;return measureNotes}\nfunction measureNotes(){return 0}'
    expect(checkEmbeddedScope('layout', script)).toEqual([])
  })
})
