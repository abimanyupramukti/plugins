# Record blocks: evidence and options

Blocks for PR evidence and decision records.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Evidence

One record per claim, separated by `---`. `status` is `done` (shown as proven), `fail`, `ask`,
`todo` or `blocked`. A record can add `proof` (a sentence), `output` (preformatted lines, indent
the continuation) and `image` (an image, GIF or video file).

````markdown
```evidence
claim: Long text wraps under the number
status: done
proof: Checked at 1440px and 390px.
image: shots/wrap-390.png
---
claim: The unit tests pass
status: done
output: 12 passing
  0 failing
---
claim: Dark theme keeps the contrast
status: fail
proof: The number is too faint.
```
````

## Options

One record per option, separated by `---`. `status` is `chosen` (green), `rejected` (grey) or
`open`; `reason` is required.

````markdown
```options
option: Vendor Pele 1.13.0
status: chosen
reason: Renders in plain Node and follows our colours.
---
option: Load Mermaid from a CDN
status: rejected
reason: Pages must work offline.
```
````
