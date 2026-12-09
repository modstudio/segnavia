// The words the styled components and the player say, in the host's
// language. A host passes its own; these are the defaults.

import { isHebrew } from '@segnavia/format'
import { defaultFrameTitle, type FrameTitle } from './frame-title.ts'

export interface PlayerLabels {
  refused: string
  play: string
  pause: string
  previous: string
  next: string
  slide: (number: number, total: number, title?: string) => string
  frameTitle: FrameTitle
  slides: string
  rail: string
  editNotes: string
  savingNotes: string
  savedNotes: string
  tryNotesAgain: string
  printsAt: (seconds: string) => string
  slideOptions: string
  itemSettings: string
  slideSettings: string
  printFrame: string
  printFrameDescription: string
  printFrameStart: string
  printFrameAt: (seconds: string) => string
  printFrameMark: (value: string) => string
  printFrameValue: (current: string, total: string) => string
  back: string
  done: string
  resetPrintMoment: string
  noSettingsForSlide: string
  noSpeakerNotes: string
  notes: string
  showNotes: string
  hideNotes: string
  enterFullscreen: string
  exitFullscreen: string
  mute: string
  unmute: string
  showCaptions: string
  hideCaptions: string
  seek: string
  time: (elapsed: string, total: string) => string
  enterPresentation: string
  exitPresentation: string
  player: string
  device: string
  desktop: string
  tablet: string
  phone: string
}

export interface BoardLabels {
  itemAction: (label: string, name: string) => string
  labelEdit: string
  labelResize: string
  sectionTitleEdit: string
}

export const ENGLISH_BOARD_LABELS: BoardLabels = {
  itemAction: (label, name) => `${label} ${name}`,
  labelEdit: 'Edit label',
  labelResize: 'Resize label',
  sectionTitleEdit: 'Edit section title',
}

export function boardLabels(labels: Partial<BoardLabels>): BoardLabels {
  return { ...ENGLISH_BOARD_LABELS, ...labels }
}

export const ENGLISH_LABELS: PlayerLabels = {
  refused: 'This could not be shown',
  play: 'Play',
  pause: 'Pause',
  previous: 'Previous slide',
  next: 'Next slide',
  slide: (number, total, title) =>
    title === undefined ? `Slide ${number} of ${total}` : `\u2068${title}\u2069, slide ${number} of ${total}`,
  frameTitle: defaultFrameTitle,
  slides: 'Slides',
  rail: 'Slides',
  editNotes: 'Notes',
  savingNotes: 'Saving…',
  savedNotes: 'Saved',
  tryNotesAgain: 'Try again',
  printsAt: (seconds) => `Prints at ${seconds} s`,
  slideOptions: 'Slide options',
  itemSettings: 'Item settings',
  slideSettings: 'Slide settings',
  printFrame: 'Print frame',
  printFrameDescription: 'The moment this slide is frozen at when it is printed or exported to PDF.',
  printFrameStart: 'Start',
  printFrameAt: (seconds) => `${seconds} s`,
  printFrameMark: (value) => `Print frame: ${value}`,
  printFrameValue: (current, total) => `${current} s / ${total} s`,
  back: 'Back',
  done: 'Done',
  resetPrintMoment: 'Reset',
  noSettingsForSlide: 'No settings for this slide',
  noSpeakerNotes: 'No speaker notes',
  notes: 'Notes',
  showNotes: 'Show notes',
  hideNotes: 'Hide notes',
  enterFullscreen: 'Full screen',
  exitFullscreen: 'Exit full screen',
  mute: 'Mute',
  unmute: 'Unmute',
  showCaptions: 'Show captions',
  hideCaptions: 'Hide captions',
  seek: 'Seek',
  time: (elapsed, total) => `${elapsed} / ${total}`,
  enterPresentation: 'Present',
  exitPresentation: 'Exit presentation',
  player: 'Slide player',
  device: 'Device',
  desktop: 'Desktop',
  tablet: 'Tablet',
  phone: 'Phone',
}

export function playerLabels(labels: Partial<PlayerLabels>): PlayerLabels {
  return { ...ENGLISH_LABELS, ...labels }
}

export function bookLabel(lang: string | undefined): string {
  return isHebrew(lang) ? 'ספר' : 'Book'
}
