# Images in PR Descriptions

GitHub hosts PR images at `https://github.com/user-attachments/assets/<id>`.
Those URLs follow the repo's access rules, so they work for private repos and
leak nowhere else. Recent `gh` uploads images there itself with `--attach`;
older `gh` cannot, and the upload becomes a hand-off to the user.

## Contents

- 1. Render the images
- 2. Upload with `--attach`
- 3. Hand-off, when `--attach` is missing
- Markup
- Don'ts

## 1. Render the images

Render them as PNGs into a folder git ignores, named so their order is
obvious: `.context/pr-images/01-yellow-200.png`, `02-…`. Check the folder is
ignored before writing into it; if it is not, ignore it locally without
touching the repo's `.gitignore`:

```bash
git check-ignore -q .context/pr-images/x.png || echo '.context/' >> .git/info/exclude
```

The images are inputs to the upload, not part of the change: never commit
them, and never leave a link to them in the PR.

## 2. Upload with `--attach`

Check that this `gh` has it:

```bash
gh pr edit --help | grep -q -- '--attach' && echo attach || echo hand-off
```

`hand-off` means skip to section 3.

Write the body with one reference per image, in the place it belongs, as
`![alt](<path>)`. gh resolves the path against the body file's directory,
falling back to the working directory, so keep `body.md` at the repo root and
write repo-root paths:

```markdown
![yellow-200 before](./.context/pr-images/01-yellow-200-before.png)
```

Then pass every file with `--attach`, running `gh` from the repo root:

```bash
gh pr create ... --body-file body.md \
  --attach ./.context/pr-images/01-yellow-200-before.png \
  --attach ./.context/pr-images/02-yellow-200-after.png
gh pr edit <n> --body-file body.md --attach ...   # an existing PR
```

- `gh` uploads each file and rewrites the matching `![]()` reference to its
  `user-attachments` URL. A file with no reference is appended to the end of
  the body.
- Only the `![]()` form is documented as rewritten. Do not write
  `<img src="./…">` and expect the same.
- Alt text comes from the body's reference. For a file with no reference,
  give it after `#`: `--attach './02.png#yellow-200 after'`.
- One command takes up to 50 files.
- `gh pr comment` takes `--attach` too, but images that illustrate the change
  go in the description, where reviewers read it.
- A body file kept somewhere else (`.context/pr-body.md`) needs paths relative
  to that folder: `./pr-images/01.png`, not `./.context/pr-images/01.png`.

**Read back.** If some uploads fail, `gh` still updates the PR with the ones
that succeeded and exits non-zero, so check the body:

```bash
gh pr view <n> --json body -q .body | grep -n '](\./'
```

Every hit is an image that did not upload. Re-run `gh pr edit` with
`--attach` for those files only, and keep the body as `gh` left it.

**Set the width.** `--attach` leaves `![alt](https://github.com/user-attachments/assets/<id>)`.
Read the body back, swap each into the `<img>` markup below with the URL it
already has, and `gh pr edit <n> --body-file <file>`. Copy every URL from the
body; never type one.

## 3. Hand-off, when `--attach` is missing

If a browser tool driving the user's logged-in session is available, it can
do the drag-and-drop in step 2 for them. Otherwise:

1. Write the body with one placeholder per image, an HTML comment so it
   renders as nothing until it is filled: `<!-- IMG:yellow-200 -->`. Create or
   edit the PR as usual, then give the user the folder path and the file list,
   in placeholder order.
2. On github.com the user clicks Edit on the PR description, drags the PNGs
   in, copies the generated URLs, and sends them back. They can cancel the
   edit afterwards; uploaded files keep their URLs.
3. Swap each placeholder for an `<img>` tag and update the body from a file:
   `gh pr edit <n> --body-file <file>`.

## Markup

`<img>`, not `![]()`, so the width can be set:

```html
<img src="https://github.com/user-attachments/assets/<id>" width="280" alt="<what it shows>">
```

- Alt text names what the image shows: the colour, the screen, the state.
- The caption — old and new values, what changed — goes in text beside the
  image, not only inside it. Text is what search, screen readers, and a
  reviewer skimming the diff can see.
- Before/after is a table with one row per change:

  ```markdown
  | | Before | After |
  |---|---|---|
  | yellow-200 `#FFE58F` → `#FFE07A` (ΔE00 2.1) | <img …> | <img …> |
  ```

  With `--attach`, put the `![]()` references in those cells; the width step
  turns them into `<img>` tags.

Inside a PR template, images go in the section they illustrate; they do not get
a heading of their own.

## Don'ts

- Do not host images anywhere else — imgur, gists, S3, a branch in the repo.
  Those either leak a private repo's screens publicly or outlive its access
  rules.
- Do not invent or guess a `user-attachments` URL. Take each one from the
  body `gh` rewrote or from the user; until then, leave the reference or
  placeholder in and say which images are still waiting.
