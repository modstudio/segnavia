import { DEVICES } from '@segnavia/format'
import { forwardedIconSlot, iconSlot } from './icon-slots.ts'

const DEVICE_EXPORT_PARTS = ['device-option', 'device-option-checked', ...DEVICES.map((device) => `device-${device}`)].join(',')

export const PLAYER_MARKUP = `<div class="fit-reserve" aria-hidden="true"></div><div class="player" part="player">
  <div class="body" part="body"><div class="screen" part="screen"><segnavia-stage part="stage"></segnavia-stage><segnavia-refusal part="refusal" exportparts="panel:refusal-panel,heading:refusal-heading,message:refusal-message"></segnavia-refusal></div><segnavia-notes part="notes"></segnavia-notes></div>
  <segnavia-caption part="caption" exportparts="caption,caption-line,word,word-spoken,word-current"></segnavia-caption>
  <div class="bar" part="bar">
    <segnavia-track exportparts="track,segment,segment-fill"></segnavia-track>
    <div class="control-row">
      <div class="start"><segnavia-device exportparts="${DEVICE_EXPORT_PARTS}"></segnavia-device><segnavia-counter exportparts="count:counter"></segnavia-counter><span class="time-separator">·</span><segnavia-time exportparts="time"></segnavia-time></div>
      <div class="center"><segnavia-step to="previous" exportparts="step-button,button:previous-button">${forwardedIconSlot('previous')}</segnavia-step><segnavia-play exportparts="button:play-button">${forwardedIconSlot('play')}${forwardedIconSlot('pause')}</segnavia-play><segnavia-step to="next" exportparts="step-button,button:next-button">${forwardedIconSlot('next')}</segnavia-step></div>
      <div class="end"><div class="actions"><slot name="actions"></slot></div><div class="end-controls"><segnavia-mute exportparts="button:mute-button">${forwardedIconSlot('mute')}${forwardedIconSlot('unmute')}</segnavia-mute><segnavia-captions exportparts="button:captions-button">${forwardedIconSlot('captionsOn')}${forwardedIconSlot('captionsOff')}</segnavia-captions><button class="notes-toggle" part="notes-button" data-act="notes" hidden>${iconSlot('notes')}</button><segnavia-fullscreen exportparts="button:presentation-button">${forwardedIconSlot('enterPresentation')}${forwardedIconSlot('exitPresentation')}</segnavia-fullscreen></div></div>
    </div>
  </div><div class="sound-bar" part="sound-bar" hidden><segnavia-sound></segnavia-sound><segnavia-track exportparts="track:sound-track,segment:sound-segment,segment-fill:sound-segment-fill"></segnavia-track><div class="sound-controls"><segnavia-play exportparts="button:sound-play-button">${forwardedIconSlot('play')}${forwardedIconSlot('pause')}</segnavia-play><segnavia-time exportparts="time:sound-time"></segnavia-time><segnavia-mute exportparts="button:sound-mute-button">${forwardedIconSlot('mute')}${forwardedIconSlot('unmute')}</segnavia-mute></div></div><segnavia-rail exportparts="rail,thumbnail,thumbnail-current,thumbnail-insert-before,thumbnail-insert-after,thumbnail-number,slide-settings-button,slide-menu-button,print-mark,slide-settings-list,slide-settings-panel"></segnavia-rail><div class="below"><slot name="below"></slot></div></div>`
