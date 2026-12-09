// The local gate: every check, each failure attributed to the check that
// raised it. `bun run check` runs it, and the pre-commit hook runs it before
// any commit is made.

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import getReleasePlan from '@changesets/get-release-plan'
import { PLAYER_STYLE_PROPERTIES } from '@segnavia/format'
import { PACKAGES, REACT_PACKAGE_ALLOWLIST, SOURCE_CONDITION, STRICT_SOURCE_ROOTS } from '../architecture.ts'
import { selectChangedTests } from './checks/changed.ts'
import { checkDrawingInputs } from './checks/drawing-inputs.ts'
import { hostNamesFile } from './checks/host-names.ts'
import { checkRandomUuidSource } from './checks/random-uuid-source.ts'
import { type RatchetChange, type RefusedFinding, ratchetDecision } from './checks/ratchet.ts'
import { type ChangedPath, changedPaths, restorePendingSwap, withBaseSwap } from './checks/ratchet-swap.ts'
import type { PackageExports } from './checks/readme.ts'
import { type ChangesetRelease, checkReleasePlan, type DeclaredChangeset } from './checks/release-plan.ts'
import {
  checkBunEngine,
  checkChromiumEnvironmentRead,
  checkComments,
  checkHostNames,
  checkImports,
  checkManifest,
  checkReactDependencies,
  checkSourceResolution,
  checkTypeScriptSuppressions,
  checkVueDependencies,
  type Finding,
  packageOf,
  readmeFindings,
  type Workspace,
} from './checks/rules.ts'
import { checkSideEffects, type SideEffectsPackage } from './checks/side-effects.ts'
import { selectChangedStrictSourceFiles } from './checks/strict-files.ts'
import { checkStrictTypeScriptManifest } from './checks/strict-manifest.ts'
import { collectStrictFindings, strictRootsForChanges } from './checks/strict-reports.ts'
import { checkStyledAppearance } from './checks/styled-appearance.ts'
import {
  checkStyledParts,
  type StyledPartSource,
  styledDeviceNames,
  styledElementNames,
  styledElementSource,
} from './checks/styled-parts.ts'
import { testVacuityFindings } from './checks/test-vacuity.ts'
import { checkVueImports } from './checks/vue-imports.ts'
import { changedDrawingInputPaths, drawingInputState, readDrawingInputRecord } from './drawing-input-state.ts'
import { cleanGitEnv } from './review-artifact.ts'

const ROOT = path.resolve(import.meta.dir, '..')
const tsTranspiler = new Bun.Transpiler({ loader: 'ts' })
const tsxTranspiler = new Bun.Transpiler({ loader: 'tsx' })

function scanImports(relative: string, text: string): string[] {
  const transpiler = relative.endsWith('.tsx') ? tsxTranspiler : tsTranspiler
  return transpiler.scanImports(text).map((entry) => entry.path)
}

function hostNames(): string[] {
  const commonDir = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT })
    .stdout.toString()
    .trim()
  const file = hostNamesFile(ROOT, commonDir, existsSync)
  if (!file) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

function workspaces(): Map<string, Workspace> {
  const map = new Map<string, Workspace>()
  for (const [name, rule] of Object.entries(PACKAGES)) {
    const manifest = JSON.parse(readFileSync(path.join(ROOT, 'packages', name, 'package.json'), 'utf8')) as {
      name: string
      exports: Record<string, string>
      engines?: Record<string, string>
      dependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
      optionalDependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    map.set(manifest.name, {
      name: manifest.name,
      path: `packages/${name}/package.json`,
      rule,
      engines: manifest.engines,
      exports: Object.keys(manifest.exports),
      manifestImports: [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})],
      dependencies: manifest.dependencies,
      peerDependencies: manifest.peerDependencies,
      optionalDependencies: manifest.optionalDependencies,
      devDependencies: manifest.devDependencies,
      sources: sources().filter((source) => source.startsWith(`packages/${name}/`)),
    })
  }
  return map
}

const PATTERNS = [
  'packages/*/src/**/*.{ts,tsx}',
  'packages/*/test-fixtures/**/*.{ts,tsx}',
  'scripts/**/*.{ts,tsx}',
  'fixtures/**/*.{ts,tsx}',
  'architecture.ts',
]
const TEST_PATTERNS = [
  'packages/**/*.{ts,tsx,js,jsx,mts,mtsx,mjs,mjsx,cts,ctsx,cjs,cjsx}',
  'scripts/**/*.{ts,tsx,js,jsx,mts,mtsx,mjs,mjsx,cts,ctsx,cjs,cjsx}',
]
// Test discovery intentionally excludes test helpers, which are support modules rather than suites.
const TEST_FILE = /\.(test|spec)\.[mc]?[jt]sx?$/

function sources(): string[] {
  const found = new Set<string>()
  for (const pattern of PATTERNS) for (const file of new Bun.Glob(pattern).scanSync({ cwd: ROOT })) found.add(file)
  return [...found].sort()
}

function testFiles(): string[] {
  const found = new Set<string>()
  for (const pattern of TEST_PATTERNS) {
    for (const file of new Bun.Glob(pattern).scanSync({ cwd: ROOT })) if (TEST_FILE.test(file)) found.add(file)
  }
  return [...found].sort()
}

function packageReadmeFindings(packageName: string, names: string[]): Finding[] {
  const manifestPath = `packages/${packageName}/package.json`
  const manifest = JSON.parse(readFileSync(path.join(ROOT, manifestPath), 'utf8')) as {
    name: string
    exports: PackageExports
  }
  const readmePath = `packages/${packageName}/README.md`
  const readme = existsSync(path.join(ROOT, readmePath)) ? readFileSync(path.join(ROOT, readmePath), 'utf8') : null
  return readmeFindings({
    name: manifest.name,
    exports: manifest.exports,
    rule: PACKAGES[packageName] as Workspace['rule'],
    readme,
    hostNames: names,
  })
}

function styledPartsFindings(): Finding[] {
  const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8')
  const controlsPath = 'packages/frame/src/controls.ts'
  const captionPath = 'packages/frame/src/caption.ts'
  const files = {
    controls: read(controlsPath),
    caption: read(captionPath),
    rail: read('packages/frame/src/rail.ts'),
    railReorder: read('packages/frame/src/rail-reorder.ts'),
    slideSettings: read('packages/frame/src/slide-settings-controller.ts'),
    authoringStyle: read('packages/frame/src/authoring-style.ts'),
    authoring: read('packages/frame/src/authoring.ts'),
    refusal: read('packages/frame/src/refusal.ts'),
    device: read('packages/frame/src/device-control.ts'),
    paperPicker: read('packages/frame/src/paper-picker.ts'),
    playerMarkup: read('packages/frame/src/player-markup.ts'),
    player: read('packages/frame/src/player.ts'),
  }
  const source = (path: string, text: string): StyledPartSource => ({ path, text })
  const classSource = (path: string, text: string, className: string) => source(path, styledElementSource(text, className))
  return checkStyledParts({
    docsPath: 'docs/architecture.md',
    documentation: read('docs/architecture.md'),
    elements: styledElementNames(read('packages/frame/src/styled-elements.ts')),
    devices: styledDeviceNames(read('packages/format/src/device.ts')),
    sources: {
      'segnavia-player': source(
        'packages/frame/src/player-markup.ts',
        `${files.playerMarkup}\n${files.player}\n${files.authoringStyle}\n${files.authoring}`,
      ),
      'segnavia-refusal': classSource('packages/frame/src/refusal.ts', files.refusal, 'SegnaviaRefusal'),
      'segnavia-play': classSource(controlsPath, files.controls, 'SegnaviaPlay'),
      'segnavia-step': classSource(controlsPath, files.controls, 'SegnaviaStep'),
      'segnavia-counter': classSource(controlsPath, files.controls, 'SegnaviaCounter'),
      'segnavia-fullscreen': classSource(controlsPath, files.controls, 'SegnaviaFullscreen'),
      'segnavia-track': classSource(controlsPath, files.controls, 'SegnaviaTrack'),
      'segnavia-rail': source('packages/frame/src/rail.ts', `${files.rail}\n${files.railReorder}\n${files.slideSettings}`),
      'segnavia-time': classSource(controlsPath, files.controls, 'SegnaviaTime'),
      'segnavia-mute': classSource(controlsPath, files.controls, 'SegnaviaMute'),
      'segnavia-captions': classSource(controlsPath, files.controls, 'SegnaviaCaptions'),
      'segnavia-caption': classSource(captionPath, files.caption, 'SegnaviaCaption'),
      'segnavia-notes': classSource(captionPath, files.caption, 'SegnaviaNotes'),
      'segnavia-device': classSource('packages/frame/src/device-control.ts', files.device, 'SegnaviaDevice'),
      'segnavia-paper-picker': classSource('packages/frame/src/paper-picker.ts', files.paperPicker, 'SegnaviaPaperPicker'),
    },
  })
}

function styledAppearanceFindings(): Finding[] {
  // Document rail, base and item-settings are headless or authoring surfaces
  // that keep plain token defaults, so they are outside the styled viewing layer.
  const paths = [
    'packages/frame/src/player-style.ts',
    'packages/frame/src/controls-style.ts',
    'packages/frame/src/controls.ts',
    'packages/frame/src/caption.ts',
    'packages/frame/src/device-control-values.ts',
    'packages/frame/src/rail.ts',
    'packages/frame/src/rail-reorder.ts',
    'packages/frame/src/refusal.ts',
    'packages/frame/src/paper-picker.ts',
    'packages/frame/src/authoring-style.ts',
    'packages/render/src/video-tab.ts',
  ]
  return checkStyledAppearance(
    paths.map((relative) => ({ path: relative, text: readFileSync(path.join(ROOT, relative), 'utf8') })),
    PLAYER_STYLE_PROPERTIES,
  )
}

function structural(names: string[]): Finding[] {
  const all = workspaces()
  const findings: Finding[] = []
  for (const workspace of all.values()) findings.push(...checkManifest(workspace, all))
  findings.push(...checkReactDependencies([...all.values()], REACT_PACKAGE_ALLOWLIST))
  findings.push(...checkVueDependencies([...all.values()]))
  findings.push(...checkBunEngine(readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8'), [...all.values()]))
  findings.push(...styledPartsFindings())
  findings.push(...styledAppearanceFindings())
  const rootManifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
  const tsconfig = JSON.parse(readFileSync(path.join(ROOT, 'tsconfig.json'), 'utf8')) as {
    compilerOptions: { customConditions?: string[] }
  }
  const strictTsconfig = JSON.parse(readFileSync(path.join(ROOT, 'tsconfig.strict.json'), 'utf8')) as { include?: string[] }
  const biomeConfig = JSON.parse(readFileSync(path.join(ROOT, 'biome.json'), 'utf8')) as {
    formatter?: { lineWidth?: number }
    overrides?: { includes?: string[]; formatter?: { lineWidth?: number } }[]
  }
  findings.push(...checkStrictTypeScriptManifest(STRICT_SOURCE_ROOTS, strictTsconfig.include ?? [], biomeConfig))
  const packages = Object.keys(PACKAGES).map((name) => {
    const relative = `packages/${name}/package.json`
    const manifest = JSON.parse(readFileSync(path.join(ROOT, relative), 'utf8')) as { exports: Record<string, Record<string, string>> }
    return { path: relative, exports: manifest.exports }
  })
  findings.push(
    ...checkSourceResolution({
      sourceCondition: SOURCE_CONDITION,
      packages,
      customConditions: tsconfig.compilerOptions.customConditions ?? [],
      scripts: rootManifest.scripts,
    }),
  )
  for (const name of Object.keys(PACKAGES)) {
    if (!sources().some((file) => file.startsWith(`packages/${name}/`)))
      findings.push({ rule: 'architecture', path: `packages/${name}`, message: 'declared in architecture.ts but has no source.' })
  }
  for (const name of Object.keys(PACKAGES)) {
    const manifestPath = `packages/${name}/package.json`
    const manifest = JSON.parse(readFileSync(path.join(ROOT, manifestPath), 'utf8')) as { sideEffects?: boolean | string[] }
    findings.push(...packageReadmeFindings(name, names))
    if (!Array.isArray(manifest.sideEffects)) continue
    const sourcePattern = `packages/${name}/src/**/*.ts`
    const sideEffectsPackage: SideEffectsPackage = {
      path: manifestPath,
      sideEffects: manifest.sideEffects,
      sources: [...new Bun.Glob(sourcePattern).scanSync({ cwd: ROOT })].map((relative) => ({
        path: relative,
        text: readFileSync(path.join(ROOT, relative), 'utf8'),
      })),
    }
    findings.push(...checkSideEffects(sideEffectsPackage))
  }
  for (const relative of sources()) {
    const text = readFileSync(path.join(ROOT, relative), 'utf8')
    const file = { path: relative, text, imports: scanImports(relative, text) }
    const owner = packageOf(relative)
    if (owner) {
      const workspace = all.get(`@segnavia/${owner}`)
      if (!workspace)
        findings.push({ rule: 'architecture', path: relative, message: `packages/${owner} is not declared in architecture.ts.` })
      else findings.push(...checkImports(file, workspace, all), ...checkVueImports(file))
      findings.push(...checkHostNames(file, names))
    }
    findings.push(
      ...checkComments(file),
      ...checkTypeScriptSuppressions(file),
      ...checkChromiumEnvironmentRead(file),
      ...checkRandomUuidSource(file),
    )
  }
  for (const relative of testFiles()) {
    const text = readFileSync(path.join(ROOT, relative), 'utf8')
    for (const finding of testVacuityFindings(relative, text)) {
      findings.push({ rule: 'test-vacuity', path: `${relative}:${finding.line}`, message: finding.message })
    }
  }
  return findings
}

async function run(name: string, command: string[]): Promise<boolean> {
  // Under a hook, git's location variables point at the repository being
  // committed; a step that runs git elsewhere must not inherit them.
  const proc = Bun.spawn(command, { cwd: ROOT, stdout: 'pipe', stderr: 'pipe', env: cleanGitEnv() })
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
  if (code !== 0) console.error(`\n✗ ${name}\n${(out + err).trim()}`)
  else console.log(`✓ ${name}`)
  return code === 0
}

async function checkPlannedReleaseBumps(): Promise<boolean> {
  const plan = await getReleasePlan(ROOT)
  const releaseFindings = checkReleasePlan(plan.changesets as DeclaredChangeset[], plan.releases as ChangesetRelease[])
  if (releaseFindings.length === 0) {
    console.log('✓ release plan')
    return true
  }
  console.error('\n✗ release plan')
  for (const finding of releaseFindings) {
    console.error(
      `${finding.name}: planned ${finding.planned} exceeds declared maximum ${finding.declaredMaximum}; a peer or dependency range is pulling a larger bump.`,
    )
  }
  return false
}

function gitLines(args: string[]): string[] {
  const result = Bun.spawnSync(['git', ...args], { cwd: ROOT, stderr: 'pipe' })
  if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim() || `git ${args.join(' ')} failed.`)
  return result.stdout
    .toString()
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function changedFiles(staged: boolean): string[] {
  const changes = changedPaths(ROOT, strictBase(staged), staged)
  return [...new Set(changes.flatMap((change) => [change.basePath, change.headPath]).filter((file) => file !== undefined))]
}

function strictBase(staged: boolean): string {
  if (staged) return 'HEAD'
  const [mergeBase] = gitLines(['merge-base', 'HEAD', 'origin/main'])
  if (!mergeBase) throw new Error('Could not find the merge base with origin/main.')
  return mergeBase
}

function strictFiles(changes: readonly ChangedPath[], side: 'base' | 'head'): string[] {
  const files = changes.flatMap((change) => {
    const file = side === 'base' ? change.basePath : change.headPath
    return file !== undefined && /\.tsx?$/u.test(file) ? [file] : []
  })
  return [...new Set(files)]
}

function ratchetChange(changes: readonly ChangedPath[]): RatchetChange {
  const changed = changes.flatMap((change) => [change.basePath, change.headPath]).filter((file) => file !== undefined)
  const renames = changes.flatMap((change): [string, string][] =>
    change.status === 'renamed' && change.headPath !== undefined && change.basePath !== undefined
      ? [[change.headPath, change.basePath]]
      : [],
  )
  return { changedPaths: new Set(changed), renames: new Map(renames) }
}

function printRatchetRefusal(finding: RefusedFinding): void {
  const reason =
    finding.reason === 'grew'
      ? `grew from ${String(finding.previousMeasure)} to ${String(finding.measure)}; shrink it to ${String(finding.previousMeasure)} or below`
      : 'introduced by this change; fix it, or remove the change that caused it'
  console.error(`✗ strict-ratchet  ${finding.path}:${String(finding.line)}: ${finding.rule} ${finding.message} (${reason})`)
}

async function checkStrictRatchet(staged: boolean): Promise<boolean> {
  try {
    restorePendingSwap(ROOT)
    const base = strictBase(staged)
    const changes = changedPaths(ROOT, base, staged)
    const change = ratchetChange(changes)
    const roots = strictRootsForChanges([...change.changedPaths], !staged)
    const headFiles = staged ? strictFiles(changes, 'head') : undefined
    const baseFiles = staged ? strictFiles(changes, 'base') : undefined
    const head = await collectStrictFindings(ROOT, roots, headFiles)
    const baseFindings = await withBaseSwap(ROOT, base, changes, () => collectStrictFindings(ROOT, roots, baseFiles))
    const refused = ratchetDecision({ base: baseFindings, head, change })
    if (refused.length === 0) {
      console.log(`✓ strict-ratchet (${roots.length.toLocaleString('en-US')} roots)`)
      return true
    }
    for (const finding of refused) printRatchetRefusal(finding)
    return false
  } catch (error) {
    console.error(`✗ strict-ratchet  could not compare strict findings: ${error instanceof Error ? error.message : String(error)}`)
    console.error('  Fix the reported tool or base error, then run the check again.')
    return false
  }
}

const names = hostNames()
const findings = structural(names)
try {
  const drawingRecord = readDrawingInputRecord(ROOT)
  const currentDrawingWithoutChanges = drawingInputState(ROOT, [])
  let changedDrawingFiles: string[] = []
  if (drawingRecord.fingerprint !== currentDrawingWithoutChanges.fingerprint) {
    const changedDrawing = changedDrawingInputPaths(() => changedFiles(false))
    changedDrawingFiles = changedDrawing.paths
    if (changedDrawing.failure) findings.push({ rule: 'drawing-inputs', path: 'drawing-inputs.json', message: changedDrawing.failure })
  }
  const currentDrawing = { ...currentDrawingWithoutChanges, changedFiles: changedDrawingFiles }
  for (const message of checkDrawingInputs(drawingRecord, currentDrawing)) {
    findings.push({ rule: 'drawing-inputs', path: 'drawing-inputs.json', message })
  }
} catch (error) {
  findings.push({ rule: 'drawing-inputs', path: 'drawing-inputs.json', message: error instanceof Error ? error.message : String(error) })
}
for (const finding of findings) console.error(`✗ ${finding.rule}  ${finding.path}: ${finding.message}`)
if (names.length === 0) console.log('! host-name rule was not enforced; create host-names.local to enable it.')
if (findings.length === 0) {
  const rules =
    names.length === 0
      ? 'architecture, chromium-path, comments, readme, tracker keys, test vacuity'
      : 'architecture, chromium-path, host names, comments, readme, tracker keys, test vacuity'
  console.log(`✓ ${rules} (${sources().length} files)`)
}

const changed = process.argv.includes('--changed')
const staged = process.argv.includes('--staged')
const selection = changed ? selectChangedTests(changedFiles(staged), PACKAGES) : undefined
const testPaths = selection
  ? [...selection.packages.map((name) => `packages/${name}`), ...(selection.scripts ? ['scripts'] : [])]
  : ['packages', 'scripts']

const results = [
  await checkStrictRatchet(staged),
  await run('biome', ['bunx', 'biome', 'check', '.']),
  await run('typecheck', ['bunx', 'tsc', '--noEmit', '-p', '.']),
]
const lintFiles = changed ? selectChangedStrictSourceFiles(changedFiles(staged), STRICT_SOURCE_ROOTS) : STRICT_SOURCE_ROOTS
if (lintFiles.length > 0) results.push(await run('lint', ['bunx', '--bun', 'eslint', '--max-warnings=0', ...lintFiles]))
else console.log('✓ lint (no strict files selected)')
if (STRICT_SOURCE_ROOTS.length > 0) results.push(await run('strict types', ['bunx', 'tsc', '-p', 'tsconfig.strict.json']))
else console.log('✓ strict types (strict set is empty)')
if (testPaths.length > 0)
  results.push(await run(`unit tests (${testPaths.join(', ')})`, ['bun', '--conditions=@segnavia/source', 'test', ...testPaths]))
else console.log('✓ unit tests (none selected)')
if (!selection || selection.packageChecks) {
  results.push(await run('package shape', ['bun', '--conditions=@segnavia/source', 'scripts/check-packages.ts']))
  results.push(await checkPlannedReleaseBumps())
  results.push(await run('release dry run', ['bun', 'run', 'release', '--dry-run', '--offline']))
}

const hooks = Bun.spawnSync(['git', 'config', 'core.hooksPath'], { cwd: ROOT }).stdout.toString().trim()
if (hooks !== '.githooks') console.warn('! git hooks are not configured; run `bun run setup`.')

const failed = findings.length > 0 || results.includes(false)
console.log(failed ? '\ncheck failed' : '\ncheck passed')
process.exit(failed ? 1 : 0)
