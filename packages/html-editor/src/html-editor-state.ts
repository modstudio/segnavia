import type { HtmlEditorCommands } from './html-editor-policy.ts'

export class HtmlEditorStateEmitter {
  private key = ''
  private readonly dispatch: (commands: HtmlEditorCommands) => void

  constructor(dispatch: (commands: HtmlEditorCommands) => void) {
    this.dispatch = dispatch
  }
  emit(commands: HtmlEditorCommands): void {
    const key = JSON.stringify(commands)
    if (key === this.key) return
    this.key = key
    this.dispatch(commands)
  }
}
