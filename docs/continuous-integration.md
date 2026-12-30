# Continuous integration

The `CI` workflow runs for every pull request to `main` and every push to
`main`. The only required check is the final `CI passed` job. It reports
success only when every job below succeeds:

- `check` checks out full history, installs the locked dependencies and runs
  the code part of `bun run check` on Ubuntu. Full history supplies the merge
  base with `origin/main` used by the strict-finding comparison.
- `Package` runs the package part of the gate in parallel: package shape, the
  release plan and the release dry run.
- `build-demo` builds the browser demo on Ubuntu. The demo writes its own
  `audio/tone.wav`, then the job uploads `out/` for the verifier jobs.
- `verify-demo` downloads that build and runs three Ubuntu jobs, each with one
  shard of the browser verification and poppler's PDF tools.
- `verify-render` runs the rendering verification on Ubuntu under both Bun and
  Node, with Ubuntu's poppler and the FOGRA39L press profile from colord-data.
  Its Bun leg also checks the structural PDF goldens with poppler against
  baselines recorded from the Ubuntu `demo` artifact. That leg proves the Bun support declared by `@segnavia/render`,
  `@segnavia/format`, `@segnavia/html` and `@segnavia/capture`, and the
  `bun-engine` gate rule keeps that package list and their minimum version
  aligned with the leg.
  Poppler draws DeviceCMYK with a fixed model of press inks rather than the
  PDF's output intent, so the press-color checks proof against a profile of a
  real press condition: FOGRA39L, or macOS's Generic CMYK where that is present.

The poppler install steps use `scripts/ci/apt-install.sh`, which points the
runner at the 1.1.1.1 and 9.9.9.9 public resolvers for the apt run only and
retries apt. This keeps a fault in the runner's default resolver for the Ubuntu
mirrors from failing the job.

CI installs the Chrome for Testing build that `CHROME_VERSION` names in
`.github/workflows/ci.yml`, not the day's stable, and passes its executable
path to the demo and rendering scripts through `SEGNAVIA_CHROMIUM`. The
renderer works under Chrome 158, but the demo's probe-slide key check fails
there, so CI stays on 157 until that check works on current stable. Each job
caches Bun's install cache by `bun.lock`.

Set `SEGNAVIA_VERIFY_SHARD` to a one-based `index/count` pair to run only that
share of the demo verifier sections. For example,
`SEGNAVIA_VERIFY_SHARD=2/3 bun --conditions=@segnavia/source scripts/verify-demo.ts`
runs the second of three shares. With the variable unset, the script runs every
section in its original order.

The fidelity scripts (`bun run fidelity`) use macOS tools and are not part of
CI.

The PHP host fixture is not part of CI. It needs a separate Composer install
and does not add coverage to the Bun and Node browser verification performed
by the required job. Run `bun run setup:php` and `bun run demo` locally to
include that fixture.

## Locally

`bun run check` is the full gate CI runs as two parallel jobs. It checks repository structure,
formatting and lint with Biome, type-aware lint with ESLint, types, every unit
test, package shape, and a release dry run. The `lint` and `strict types` steps
cover the source roots listed in `architecture.ts`'s strict set, currently
capture, diagrams, format, html-editor, layout, markdown-editor, react and voice. The set
grows as packages are brought under every strict ESLint and TypeScript rule;
`tsconfig.strict.json` must list exactly the same roots. Strict TypeScript runs one compilation over that set and its
dependencies, but refuses only diagnostics in strict roots or a failed run with
no parsable diagnostic. Diagnostics only in imported non-strict packages remain
the strict ratchet's responsibility.

Package shape packs every package as a host installs it and compiles every
published entry point from consumer projects that check library declarations
(`skipLibCheck: false`) under `strict`, `exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`,
`noFallthroughCasesInSwitch` and `noPropertyAccessFromIndexSignature`. The
same consumer asserts that each `RENDER_OPTION_SCHEMAS` parse output is
assignable to its renderer method's options. The published declarations must
hold for the strictest consumer, not only for this repository's own settings.

Repository structure includes each package README's entry table, which
`bun run readmes` generates from the package's exports and the runtime rules in
`architecture.ts`; the gate refuses a table that no longer matches.

The pre-commit hook runs `bun run check --changed --staged`. The structural,
Biome and type checks still cover the repository. Unit tests run for:

- every package with a staged file, and every transitive dependent declared in
  `architecture.ts`;
- the script tests, when a package is selected (script tests import package
  source), or a file under `scripts/` or `architecture.ts` changed;
- every package and the script tests, for any other path, such as
  `package.json`, `bun.lock`, `tsconfig.json`, `biome.json` or `fixtures/`.

Markdown files and `docs/` select no tests. A rename counts as both its old and
its new path.

The `strict-ratchet` part of the staged check compares the working tree with
`HEAD`. It runs strict ESLint on staged TypeScript files and strict TypeScript
on their containing roots, and refuses only findings introduced by the change.
A finding in a file the change does not touch, on the same line and under the
same rule as a base finding, is that existing finding even when its message
reads differently, because a type it names was reworded elsewhere.
An unmeasured finding on a line the change inserts is introduced even when the
base held the same one. Inserted means written without replacing a line, and a
line removed elsewhere in the change and written here has moved instead. A line
that replaces another is held to the base's count, and the existing findings on
it are listed as an advisory that does not fail the check.
The pre-push hook runs `bun run check --changed`; that branch scope compares
the working tree with the merge base of `origin/main`, includes transitive
package importers, and is the same comparison used by the CI check job. A
staged pass therefore does not promise a branch pass.

Run `bun run check --changed` by hand for the same focused check against the
branch diff from its merge base with `origin/main`. Package-shape checks and
the release dry run normally run only in the full gate; changed mode runs both
when a `package.json` or `scripts/publish.ts` changed.
