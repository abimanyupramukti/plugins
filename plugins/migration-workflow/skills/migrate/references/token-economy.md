# Token economy

The costliest habits in a migration session, with the cheaper alternative.

| Habit | Cost | Instead |
|---|---|---|
| Reading full-size PNG renders | 130–350 KB each, often re-read 3–5× | `sips -Z 800 in.png --out small.png`, then Read the small file once. Check pixel diffs with a script, not by eye |
| Re-fetching the tracker's migration-map document | ~48 KB per fetch | Read the fixture in the repo |
| Re-finding the living plan comment | ~6 KB per `list_comments` | Keep its id from the first fetch |
| Saving the plan comment after every small change | the whole body each save | Batch the edits; one save per stop point |
| Listing issues with descriptions | 20–35 KB | List titles first, fetch only what you need |
| Streaming build output to the console | unbounded | Log to a file and grep `error:` |
| Two builds per round (a generic build, then a test build) | double the time | One `build-for-testing`, then `test-without-building` |
| Mocking every value before triage | one agent per value | Triage first (`triage.md`), mock only the Tier-B-able values |
| Relaunching a stalled subagent | 10-minute watchdog per stall | After two stalls, move it up one model once, then take it over |

## Shell traps that waste calls
- **zsh glob arguments:** `--include=*.swift` needs quotes.
- **`status` is reserved in zsh:** don't use it as a variable.
- **No `timeout` on macOS:** use the loop's own time budget.
- **Paths with spaces** (`Feature V2/…`): quote every expansion and use `"${(@f)...}"` arrays.
- **Staging:** use explicit paths, and check `git diff --cached --stat` against the intended list before committing.
