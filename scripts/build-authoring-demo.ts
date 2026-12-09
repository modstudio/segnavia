import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { Document } from '@segnavia/format'

export async function buildAuthoringDemo(root: string, site: string, shell: (body: string, script?: string) => string) {
  const flowShell = (rail = false) =>
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0}body{padding:24px;box-sizing:border-box}</style></head><body><segnavia-player${rail ? ' rail' : ''} src="deck.json"></segnavia-player><script type="module" src="segnavia-player.js"></script></body></html>`
  writeFileSync(path.join(site, 'flow.html'), flowShell())
  writeFileSync(path.join(site, 'flow-rail.html'), flowShell(true))
  writeFileSync(path.join(site, 'rail.html'), shell('<segnavia-player id="player" rail src="deck.json"></segnavia-player>'))
  writeFileSync(path.join(site, 'rail-rtl.html'), shell('<segnavia-player id="player" rail src="deck-he.json"></segnavia-player>'))
  const probe = Document.parse({
    type: 'document',
    kind: 'deck',
    title: 'Focus probe',
    settings: { scripts: 'sandboxed' },
    playback: 'continuous',
    children: [
      {
        type: 'slide',
        id: 'probe',
        content: {
          kind: 'html',
          html: '<style>@keyframes authoring-fade{from{opacity:0}to{opacity:1}}#print-target{animation:authoring-fade 1s linear both}</style><div id="print-target">Animated</div><input id="thief"><output id="keys">0</output><script>let keys=0;const id=setInterval(()=>document.getElementById("thief").focus(),20);window.stopThief=()=>clearInterval(id);addEventListener("keydown",()=>document.getElementById("keys").textContent=String(++keys))</script>',
        },
        holdMs: 1000,
      },
      { type: 'slide', id: 'second', content: { kind: 'html', html: '<h1>Second</h1>' }, holdMs: 1000 },
    ],
  })
  writeFileSync(path.join(site, 'deck-probe.json'), JSON.stringify(probe))
  writeFileSync(path.join(site, 'deck-probe-rtl.json'), JSON.stringify({ ...probe, settings: { ...probe.settings, dir: 'rtl' } }))
  const printFrames = Document.parse({
    type: 'document',
    kind: 'deck',
    title: 'Print frame probe',
    settings: { scripts: 'sandboxed' },
    children: [
      { type: 'slide', id: 'static', content: { kind: 'html', html: '<h1>Static</h1>' } },
      {
        type: 'slide',
        id: 'animated',
        content: {
          kind: 'html',
          html: '<div id="print-target">Animated</div><script>document.getElementById("print-target").animate([{opacity:0},{opacity:1}],{duration:3000,fill:"both"})</script>',
        },
      },
      {
        type: 'slide',
        id: 'canvas',
        content: {
          kind: 'html',
          html: '<div>Canvas scene</div><script>const canvas=document.createElement("canvas");canvas.width=80;canvas.height=40;document.body.append(canvas)</script>',
        },
      },
    ],
  })
  writeFileSync(path.join(site, 'deck-print-frames.json'), JSON.stringify(printFrames))
  writeFileSync(
    path.join(site, 'authoring.html'),
    shell(
      '<input id="unprotected"><segnavia-player id="player" rail src="deck-probe.json" hash="off"></segnavia-player><script type="module" src="authoring-demo.js"></script>',
    ),
  )
  writeFileSync(
    path.join(site, 'authoring-rtl.html'),
    shell(
      '<segnavia-player id="player" rail src="deck-probe-rtl.json" hash="off"></segnavia-player><script type="module" src="authoring-demo.js"></script>',
    ),
  )
  writeFileSync(
    path.join(site, 'authoring-print-frames.html'),
    shell(
      '<style>segnavia-item-settings{display:block;inline-size:22rem;margin-block-start:1rem;padding:1rem;border:1px solid #aaa}segnavia-item-settings[hidden]{display:none}</style><segnavia-player id="player" rail src="deck-print-frames.json" hash="off"></segnavia-player><segnavia-item-settings id="item-settings" hidden></segnavia-item-settings><script type="module" src="authoring-demo.js"></script>',
    ),
  )
  writeFileSync(
    path.join(site, 'react.html'),
    '<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root,segnavia-player{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="react-demo.js"></script></body></html>',
  )
  writeFileSync(
    path.join(site, 'vue.html'),
    '<!doctype html><html><head><meta charset="utf-8"><style>segnavia-stage,segnavia-thumbnail{display:block;width:320px;height:180px}</style></head><body><div id="late-root"></div><div id="early-root"></div><script type="module" src="vue-demo.js"></script></body></html>',
  )
  for (const entry of ['authoring-demo', 'react-demo', 'vue-demo']) {
    const built = await Bun.build({
      entrypoints: [path.join(root, 'fixtures', `${entry}.ts`)],
      target: 'browser',
      format: 'esm',
      minify: true,
    })
    if (!built.success || !built.outputs[0]) throw new Error(`Could not build ${entry}: ${built.logs.join('\n')}`)
    await Bun.write(path.join(site, `${entry}.js`), built.outputs[0])
  }
}
