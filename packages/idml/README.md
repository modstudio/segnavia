# @segnavia/idml

`@segnavia/idml` inspects IDML package bytes and converts supported stories, styles, masters, tables, and artwork into a validated book-kind `Document`. A host uses it to present structural conversion questions, supply font and linked-art mappings, and import the resolved result without network access. `importIdml` returns that document with its import report.

Each named paragraph and character style becomes a text style linked to its parent by `basedOn`, and formatting a text style cannot hold stays in the document's CSS under the same class. The report's `styleNames` lists, for each IDML style name, the text style names it became in file order, and `styleInheritance` names the styles whose `BasedOn` was repaired because it was unknown, cyclic or too deep.

Each master spread becomes a parent page linked to its base by `basedOn`, with its margin text frames in head, foot, inside and outside regions. A body page that hides master items takes a `-bare` parent page with no regions. A chapter face that no InDesign page of its story takes uses the parent of the first page's master, with master items shown.

Body stories are read for what a file built by hand stands for. An empty paragraph becomes space before the next block, and two or more paragraphs numbered in sequence from 1 or א become an ordered list. Tab-built structures stay as text. The report's `workarounds` lists each pattern with its locations and the item it became, or `unmodeled`, and a per-item master override is listed under `unmappedFeatures.masterItemOverride`.

IDML sections become the front matter and body divisions, each in one number system, with a restart on the chapter that starts a restarting section. The report's `sectionNumbering` lists, with its page, each section whose style, prefix or start did not carry over.

Conditions become conditions, condition sets become editions, and each layer that is hidden or does not print becomes a `layer:<name>` condition. An item switched off by itself contributes no text or art. The default edition, `as-exported`, shows what the file showed; `resolveEdition` from `@segnavia/html` applies it. Spaces in a condition name become hyphens, and its `label` keeps the file's name. The report lists every layer under `layers`, undefined conditions under `unknownConditions`, a condition set that names none of the file's conditions under `unmappedFeatures.conditionSet`, and what the document cannot hide under `unmappedFeatures.hiddenLayerFrame`. Switched-off items are listed under `unmappedFeatures.hiddenItem`.

See the [architecture guide](../../docs/architecture.md) for the full design.

## Entry points

<!-- segnavia:entries -->
| Entry point | Runtime |
|---|---|
| `@segnavia/idml` | universal |
<!-- /segnavia:entries -->
