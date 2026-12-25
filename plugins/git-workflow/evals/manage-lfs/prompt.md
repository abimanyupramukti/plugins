---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Our game repo is supposed to keep PNGs in Git LFS, but the clone keeps getting bigger. This is from my machine:

$ cat .gitattributes
*.png filter=lfs diff=lfs merge=lfs -text
$ git lfs version
git-lfs/3.8.1 (GitHub; darwin arm64; go 1.27.3)
$ git config --get-regexp '^filter\.lfs'
$ git config core.hooksPath
.husky
$ cat .husky/pre-push
npm test
$ git ls-tree -r -l HEAD -- art
100644 blob 80c8396527a1cd989b04c753682cd49234a26eb7 48210332	art/map.png
100644 blob 1f7a7a472abf3dd9643fd615f6da379c4acb3e3a 31822101	art/units.png

Those two files are already on main and four of us work from it. I was going to run `git lfs migrate import --everything --include="*.png"` and force-push, then `git lfs install --force` to fix my setup. Is that right? Tell me exactly which commands to run.
