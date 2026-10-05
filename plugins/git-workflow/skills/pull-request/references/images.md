# Images in PR Descriptions

`gh` and the GitHub API cannot upload images. Only GitHub's web editor can, and
it hosts them at `https://github.com/user-attachments/assets/<id>`. Those URLs
follow the repo's access rules, so they work for private repos and leak nowhere
else. An agent cannot create them, so the upload is a hand-off: you prepare,
the user drags and drops, you finish.

## Workflow

1. **Render the images as PNGs into a folder git ignores**, named so their
   order is obvious: `.context/pr-images/01-yellow-200.png`, `02-…`. Check the
   folder is ignored before writing into it; if it is not, ignore it locally
   without touching the repo's `.gitignore`:

   ```bash
   git check-ignore -q .context/pr-images/x.png || echo '.context/' >> .git/info/exclude
   ```

   The images are inputs to the upload, not part of the change: never commit
   them, and never link them from the repo or the PR.

2. **Write the body with one placeholder per image**, an HTML comment so it
   renders as nothing until it is filled: `<!-- IMG:yellow-200 -->`. Create or
   edit the PR as usual, then give the user the folder path and the file list,
   in placeholder order.

3. **The user uploads.** On github.com they click Edit on the PR description,
   drag the PNGs in, copy the generated URLs, and send them back. They can
   cancel the edit afterwards; uploaded files keep their URLs.

4. **Swap each placeholder for an `<img>` tag** and update the body from a
   file: `gh pr edit <n> --body-file <file>`.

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

Inside a PR template, images go in the section they illustrate; they do not get
a heading of their own.

## Don'ts

- Do not host images anywhere else — imgur, gists, S3, a branch in the repo.
  Those either leak a private repo's screens publicly or outlive its access
  rules.
- Do not invent or guess a `user-attachments` URL. Until the user sends real
  ones, leave the placeholders in and say which are still waiting.
