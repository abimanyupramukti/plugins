---
kind: lesson
id: shell-scripting-0011
title: Trimming and defaulting values
course: Shell Scripting
number: 11
minutes: 13
win: read `${CI_XCODEBUILD_EXIT_CODE:-unset}`, `${CI_BRANCH#qa-}` and the two lines inside `send_request`, and say exactly what text each one gives.
links:
  - "[Course map](../index.md)"
  - "[Loops, arrays and expansion](../reference/loops-arrays-and-expansion.md)"
---

## Overview

You already use `"$NAME"` to get a variable's value. Inside `${ }`, bash can also change that value on the way out: fill in a default, or cut a piece off the start or end. This is *parameter expansion*.[Bash](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html){cite} The forms in this lesson never change the variable itself, and they don't start another program.

## `${VAR:-default}`: a value for when there is none

`${VAR:-default}` gives `default` if `VAR` is unset or empty, and `VAR`'s value otherwise.[Bash](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html){cite} The log header uses it (`ci_post_xcodebuild.sh`, line 124):

```sh
print_header_line "Action" "${CI_XCODEBUILD_ACTION:-unset}, exit ${CI_XCODEBUILD_EXIT_CODE:-unset}"
```

Xcode Cloud sets `CI_XCODEBUILD_EXIT_CODE` only after it has run `xcodebuild`.[Apple](https://developer.apple.com/documentation/xcode/environment-variable-reference){cite} If it is missing, the log says `exit unset` instead of a confusing `exit ` followed by nothing.

```terms
| CI_XCODEBUILD_EXIT_CODE is… | "exit ${CI_XCODEBUILD_EXIT_CODE:-unset}" |
| not set at all | `exit unset` |
| set but empty (`""`) | `exit unset` |
| `65` | `exit 65` |
```

The same trick picks a folder in `ci_install_tools.sh` (line 9): use `$TMPDIR`, the system's folder for temporary files,[POSIX](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap08.html#tag_08_03){cite} and `/tmp` if it isn't set.

```sh
XCODEGEN_DIRECTORY="${TMPDIR:-/tmp}/xcodegen-$XCODEGEN_VERSION"
```

## `#` and `%`: cut text off the start or the end

`${VAR#pattern}` removes `pattern` from the **start** of the value; `${VAR%pattern}` removes it from the **end**. If the pattern doesn't match there, nothing is removed.[Bash](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html){cite} Patterns work as in `case` (lesson 7): `*` matches any text, `?` any one character.

From `qa_branch_browserstack_custom_id` (line 393), which names a QA upload after its branch:

```sh
printf '%s' "${CI_BRANCH#qa-}"
```

```terms
| CI_BRANCH | ${CI_BRANCH#qa-} |
| `qa-login-otp` | `login-otp` |
| `feat/qa-login` | `feat/qa-login` (no `qa-` at the start) |
| `qa-` | empty, which is why the script then checks `[ -z "$branch_part" ]` |
```

### Shortest or longest: one sign or two

When the pattern contains `*`, it can match more than one length of text. One sign (`#`, `%`) removes the **shortest** match; two signs (`##`, `%%`) remove the **longest**.[BashGuide](https://mywiki.wooledge.org/BashGuide/Parameters#Parameter_Expansion){cite} `send_request` (lines 93–95) relies on this:

```sh
response=$(curl -sS -w '\n%{http_code}' "$@" 2>&1)
REQUEST_STATUS="${response##*$'\n'}"
REQUEST_BODY="${response%$'\n'*}"
```

`curl` puts a new line and the status code after the reply (lesson 12 explains how). `$'\n'` is how bash writes a newline character.[Bash](https://www.gnu.org/software/bash/manual/html_node/ANSI_002dC-Quoting.html){cite} So `*$'\n'` means "any text, then a newline". With a three-line reply followed by `200`:

```sh
response=$'{\n  "ok": true\n}\n200'
```

```compare
| Write | Removes | Gives |
| `${response#*$'\n'}` | start, up to the **first** newline | the last three lines |
| `${response##*$'\n'}` | start, up to the **last** newline | `200` → `REQUEST_STATUS` |
| `${response%$'\n'*}` | end, from the **last** newline | the reply → `REQUEST_BODY` |
```

Only the double `##` reliably leaves just the status, however many lines the reply has.

### One more `#`: length

`${#VAR}` is the number of characters in the value, just as `${#NAME[@]}` was the number of elements (lesson 10).[Bash](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html){cite} Line 391 keeps a BrowserStack `custom_id` within 100 characters. `$(( … ))` does arithmetic:[Bash](https://www.gnu.org/software/bash/manual/html_node/Arithmetic-Expansion.html){cite}

```sh
local prefix="iOS."                     # ${#prefix} is 4
local scheme_suffix=".$1"               # ".Dev": ${#scheme_suffix} is 4
local max_branch_length=$((BROWSERSTACK_CUSTOM_ID_MAX_LENGTH - ${#prefix} - ${#scheme_suffix}))   # 100 - 4 - 4 = 92
```

## Try it | 3 minutes

Type `/bin/bash` first. Ignore the note about zsh.

````steps
- predict: **Predict first** both lines (`unset` removes a variable), then run:

  ```sh
  unset CI_XCODEBUILD_EXIT_CODE
  echo "exit ${CI_XCODEBUILD_EXIT_CODE:-unset}"
  CI_XCODEBUILD_EXIT_CODE=65
  echo "exit ${CI_XCODEBUILD_EXIT_CODE:-unset}"
  ```
- predict: **Predict** both lines:

  ```sh
  CI_BRANCH=qa-login-otp
  echo "${CI_BRANCH#qa-}"
  CI_BRANCH=feat/qa-login
  echo "${CI_BRANCH#qa-}"
  ```
- Make a reply like `send_request` gets. **Predict** each output before you run it:

  ```sh
  response=$'{\n  "ok": true\n}\n200'
  echo "${response##*$'\n'}"
  echo "${response%$'\n'*}"
  echo "${response#*$'\n'}"
  ```
- predict: **Predict** the number:

  ```sh
  prefix="iOS."
  echo "${#prefix}"
  ```
````

Type `exit` to leave bash. If you got `exit unset` then `exit 65`, `login-otp` then the unchanged branch, `200` then the reply, and 4, you have it.

## Check yourself

Answer from memory; each question takes one attempt. Question 6 revisits lessons 6 and 7.

```quiz
question: `CI_XCODEBUILD_EXIT_CODE` is **set but empty**. What does `"exit ${CI_XCODEBUILD_EXIT_CODE:-unset}"` give?
a: exit, followed by nothing at all
b: exit unset, since empty counts too
c: exit 0, since empty means success
d: an error, since the value's empty
answer: b
feedback: With the colon, `:-` uses the default when the variable is unset **or** empty.
---
question: `CI_BRANCH` is **`qa-checkout-v2`**. What is `${CI_BRANCH#qa-}`?
a: `qa-checkout`
b: `checkout`
c: `qa-checkout-v2`
d: `checkout-v2`
answer: d
feedback: `#` removes `qa-` from the start and keeps everything else.
---
question: `CI_BRANCH` is **`release/qa-fix`**. What is `${CI_BRANCH#qa-}`?
a: `release/qa-fix`
b: `release/fix`
c: `fix`
d: (empty)
answer: a
feedback: `#` only removes a match at the **start**. The value starts with `release/`, so nothing is removed.
---
question: `response` holds three lines, and the last is `403`. What does `${response##*$'\n'}` give, **with two `#`**?
a: everything except the first line
b: only the first line shown
c: only the last line, 403
d: everything except the last line
answer: c
feedback: `##` removes the **longest** match of "any text, then a newline" from the start: everything up to the last newline. One `#` would stop at the first newline and give the last two lines.
---
question: `NOTES="WhatToTest.en-US.txt"`. What is `${NOTES%.txt}`, with **`%` instead of `#`**?
a: `WhatToTest`
b: `WhatToTest.en-US`
c: `.txt`
d: `WhatToTest.en-US.txt`
answer: b
feedback: `%` removes the pattern from the **end**. `.txt` is there, so it goes.
---
question: `send_request` ends with `[[ $REQUEST_STATUS == 2?? ]]`. Which status **matches the pattern `2??`**?
a: `2000`
b: `403`
c: `20`
d: `204`
answer: d
feedback: Each `?` matches exactly one character, so `2??` is "2 followed by exactly two characters": 200 to 299 for status codes.
```

## Next

```next
Read next: [BashGuide · Parameter Expansion](https://mywiki.wooledge.org/BashGuide/Parameters#Parameter_Expansion) — a table of every form, with short examples.
Keep: [Reference · Loops, arrays and expansion](../reference/loops-arrays-and-expansion.md).
Then: Previous: [Lesson 0010 · Loops and arrays](0010-loops-and-arrays.md) · Next: [Lesson 0012 · Talking to web services: curl and jq](0012-curl-and-jq.md) · [Course map](../index.md)
Stuck or curious?: Ask your teacher (Claude). For example: `print_header` writes `${APP_VERSION:+$APP_VERSION }`. How is `:+` different from `:-`?
```
