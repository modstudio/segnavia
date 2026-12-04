export class ControllerPresentation {
  private presented: HTMLElement | null = null
  private bodyOverflow = ''

  present(element: HTMLElement): boolean {
    if (this.presented === element) return false
    this.stop()
    this.presented = element
    this.bodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.dataset.presenting = ''
    return true
  }

  stop(): boolean {
    if (!this.presented) return false
    this.presented.removeAttribute('data-presenting')
    document.body.style.overflow = this.bodyOverflow
    this.presented = null
    return true
  }
}
