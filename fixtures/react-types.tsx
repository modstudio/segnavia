import type { ItemSettingsProps, PaperPickerProps, PlayerProps, StageProps } from '@segnavia/react'
import type * as React from 'react'

type Assert<T extends true> = T

const player: PlayerProps = { rail: true, labels: { player: 'Player' } }
const stage: StageProps = { neighbors: true, fit: 'viewport' }
const paperPicker: PaperPickerProps = { value: { paper: 'a4', orientation: 'portrait' }, onChange: (event) => event.detail.paper }
const itemSettings: ItemSettingsProps = { fill: 'mina', onSegnaviaFillSelect: (event) => event.detail }

const playerFromIntrinsic: PlayerProps = {} as React.JSX.IntrinsicElements['segnavia-player']
const intrinsicFromPlayer: React.JSX.IntrinsicElements['segnavia-player'] = {} as PlayerProps

const negativePropAssertions: [
  Assert<'to' extends keyof PlayerProps ? false : true>,
  Assert<'rail' extends keyof StageProps ? false : true>,
  Assert<'to' extends keyof React.JSX.IntrinsicElements['segnavia-player'] ? false : true>,
  Assert<'segnavia-nope' extends keyof React.JSX.IntrinsicElements ? false : true>,
] = [true, true, true, true]

function OverlayHeader({ title, titleAs: TitleTag = 'h2' }: { title?: React.ReactNode; titleAs?: React.ElementType }) {
  return <TitleTag className="text-base">{title}</TitleTag>
}

void [player, stage, paperPicker, itemSettings, playerFromIntrinsic, intrinsicFromPlayer, negativePropAssertions, OverlayHeader]
