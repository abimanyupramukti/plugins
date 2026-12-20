# Text blocks: callout, details, quote, terms, sources

Blocks that shape prose: callouts, collapsible details, quotes, term and comparison tables,
and the source list.
Part of the document format: [index.md](index.md) lists every block and where it is.

## Callout

Variants: `note` (grey, good to know), `important` (plum, the reader must know it to succeed), `warn`
(ochre, something breaks or is lost if ignored) and `win` (green, tagged Goals). Use `important`, not `warn`, when
nothing goes wrong. The body is markdown and may hold code
blocks (use four backticks around it then).

````markdown
```callout note
`openAppWhenRun = true` brings the app to the foreground first.
```
````

## Details

A collapsible block: `summary:` on the first line, then a markdown body that can hold code blocks
(use four backticks around it). It is closed until the reader clicks it or presses Enter on it; the
printed page shows it open.

`````markdown
````details
summary: Why does `ls $IPA` print two errors?

Bash splits the value at the space, so `ls` receives **two words**:

```sh
ls "/Volumes/workspace/Listings Dev.ipa"
```
````
`````

## Quote

A block quote: the text is markdown, and an optional `source:` line (text or a link) shows below it.

````markdown
```quote
Quoting tells bash to treat some characters as plain text instead of shell syntax.
source: [Bash manual](https://www.gnu.org/software/bash/manual/html_node/Quoting.html)
```
````

## Terms and compare

Pipe tables. The first row is the header. For plain data, write the table in the text with no fence
([layout.md](layout.md) §Inline text). `terms` has exactly two columns. In `compare`, a cell can
start with `yes:` (green) or `no:` (grey); the first column names the row.

````markdown
```terms
| Member | Job |
| `static let title` | The name people see |
| `func perform()` | Does the action |
```

```compare
| | Intent only | Intent + App Shortcut |
| Siri phrase | no: None | yes: Works after install |
| Set up by | The user | yes: You, in code |
```
````

## Sources

Lists every `{cite}` link in the document once, wherever you put the block.

````markdown
```sources
```
````
