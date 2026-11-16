# Partial staging

## Stage part of a file

When one file holds two logical changes, stage only the hunks of the first.
`git add -p` is interactive and an agent's shell cannot answer it, so build
the patch yourself and apply it to the index:

```bash
git diff path/to/file > "$TMPDIR/part.patch"
```

Edit `part.patch` so it keeps only the hunks of this commit: delete the other
hunks whole, from their `@@` line to the next one, and leave the file header
(`diff --git`, `---`, `+++`) in place. Then check and apply it:

```bash
git apply --cached --check "$TMPDIR/part.patch"
git apply --cached "$TMPDIR/part.patch"
git diff --staged
git diff path/to/file
```

`git diff --staged` must show only this commit's change, and `git diff` the
rest, still unstaged. When a hunk mixes both changes line by line, write the
version of the file this commit should contain to a temporary file and stage
that content directly:

```bash
blob=$(git hash-object -w "$TMPDIR/file-for-this-commit")
git update-index --cacheinfo 100644,"$blob",path/to/file
```

## Undo a wrong stage

```bash
git restore --staged path/to/file
```

This only unstages; the working tree keeps every change.
