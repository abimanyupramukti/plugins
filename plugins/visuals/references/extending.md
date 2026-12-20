# Adding a composite

Read this only when the user has approved a plugin change that adds a composite. Building a page
never needs it: a page uses the blocks in `documents/index.md`.

All paths below are under `plugins/visuals/`.

## Contents

- When to add one
- Design first
- Files to touch, in order
- Tests
- Checklist
- Worked example: the segmented control
- Version

## When to add one

- Add a composite only for a gap: the format cannot express what a document needs and no
  block comes close.
- A composite is general: it serves any page of its kind. If only one page needs it, use the
  closest block and report the gap as "needs a <name> composite".
- The user approves the addition before you start. It is a plugin change on its own branch or
  commit, not part of building a page.

## Design first

Decide these four, in order, before writing code.

1. **Block syntax.** A fenced block with `key: value` lines, like `options` or `evidence`: a
   lowercase fence name, one record per `---`, a `|` value for several lines. Reuse the field
   names other blocks use (`title`, `summary`, `source`). Something inside the viewer or the
   page, not written in markdown, has no syntax: say "built into …".
2. **Primitives.** List the ones it is made of: label, tag, button, code, cell, row. If you need a
   seventh primitive, stop and ask: that is a design change, not a composite.
3. **Colour.** Take every colour from the meaning table in `design.md`. Never give a colour a new
   meaning; a composite with no status uses ink and grey only.
4. **Behaviour.** Write down what a click, Enter, Space, Esc and the arrow keys do, what a reload
   restores, and how it looks printed (`components/print.css`) and at 700px or less. A composite
   with no behaviour says so.

## Files to touch, in order

1. `core/document.mts`: add the fence name to `BLOCK_TYPES`, the block's type to the `Block`
   union, a `case` in `blockFromFence`, and a parse function that fails with the line
   (`DocumentError`) on a missing or unknown field. Skip this file for a composite with no block
   syntax.
2. `template/doc.js`: add a `render<Name>Block(block)` function and its entry in `BLOCK_RENDERERS`.
   Build the markup from the primitives' classes. Skip it for a composite with no block syntax.
3. `template/components/<name>.css`: its styles, using the tokens (`--s1`…, `--ink`, `--frame`).
   Put it in an existing file when it belongs to one, such as `gallery.css`.
4. `core/assemble.mts`: add a new CSS file's name to `DOCUMENT_STYLES`, and a new script to
   `DOCUMENT_SCRIPTS`. Skip it when both files already exist.
5. `template/<name>.js`: only when it has behaviour. Put the logic in pure functions that take
   a state and an input and return the next state or a string (`segmentAfterKey`,
   `setCompareMode`); keep DOM and event wiring in a thin `hydrate…` function that calls them.
6. `references/documents/blocks-<group>.md`: a `## <Name>` section with a fenced example in
   `markdown`, in the file whose group fits (or a new `blocks-<group>.md` under 250 lines), and a
   row in `references/documents/index.md` §Blocks. The example is built by a test, so it must parse.
7. `references/design.md`: one row in the Composites table, with the block syntax, primitives,
   colour use and behaviour.

## Tests

- **Parser:** in `tests/document.test.mts` or a new `tests/<name>.test.mts`. A valid block gives
  the expected `Block`; each way to write it wrong fails with the line number.
- **Page:** in `tests/doc-page.test.mts` or the new file. Build a document that uses the
  composite and assert its rendered markup, including its classes and ARIA attributes.
- **Pure functions:** one test per function in step 5, loaded with `loadTemplateScripts`.
- No browser, end-to-end or snapshot tests. The golden plan-page test keeps passing.
- `tests/composites.test.mts` already checks that the design.md row has a section in a
  `documents/blocks-*.md` file, a parser block type and a renderer in the assembled page, that
  `documents/index.md` lists every block section, that every stylesheet is assembled and that every
  example in the documents references parses. Run it; don't copy it.

## Checklist

Every line must hold before you ship.

- [ ] The gap is real, and the composite is not built for one page.
- [ ] The syntax follows the `key: value` and fence style; field names are reused.
- [ ] It uses only the six primitives.
- [ ] Its layout uses the layout blocks, its text sits in `.text`, and `tests/design-system.test.mts` passes.
- [ ] `scripts/phone-check.mts` passes on a page that uses it.
- [ ] Every colour is taken from the meaning table.
- [ ] Keyboard, reload and print behaviour are defined.
- [ ] Parser: fence name in `BLOCK_TYPES`, `Block` type, `case`, parse function with line errors.
- [ ] Renderer: function and `BLOCK_RENDERERS` entry.
- [ ] CSS in `template/components/`, and the entry in `assemble.mts`.
- [ ] New tokens: `assets/tokens.css` rebuilt with `node scripts/build-tokens.mts`.
- [ ] Behaviour script and entry, with its logic in pure functions.
- [ ] `documents/blocks-*.md` section with an example that parses, and its `index.md` row.
- [ ] Composites row in `design.md`.
- [ ] Parser, page and pure-function tests.
- [ ] `node --test plugins/visuals/tests/` and `claude plugin validate ./plugins/visuals` pass.
- [ ] The minor version is bumped.
- [ ] No comments that describe code, no npm dependency, no per-page CSS.

## Worked example: the segmented control

No block syntax, so steps 1, 2 and 6 did not apply. Commit `9563a83f`, then `8ae10cb5`.

- **Design:** one bordered group of buttons, of which one is selected. Primitives: button. Colour:
  ink tint on the selected segment, no status colour. Behaviour: `role="radiogroup"`, each segment
  `role="radio"` with `aria-checked`, ← and → move focus, Space or Enter selects.
- `template/components/gallery.css`: `.segmented` and its segment rules (step 3). No new file, so
  `assemble.mts` was unchanged (step 4).
- `template/gallery.js`: `renderSegmented(label, action, segments, selected)` builds the markup
  and `segmentAfterKey(index, key, length)` is the pure arrow-key logic (step 5).
- `tests/gallery.test.mts`: one test for the markup, with one checked segment and one tab stop,
  and one for the key movement, including both ends and an unrelated key.
- `references/design.md`: the Composites row (step 7).
- `8ae10cb5` then used it in the compare view: `viewer.js` calls `renderSegmented` and moves focus
  with `segmentAfterKey`, and its tests were updated.

## Version

A new composite is a new feature: bump the plugin's minor version with
`python3 -I plugins/plugin-maintenance/scripts/sync_manifests.py --bump visuals=minor .`, in its own
`chore(visuals): bump to …` commit.
