# Profile: code style (unproven draft)

Adopting a formatter, lint rule set, naming convention or language mode (strict concurrency, upcoming features) across the codebase. This draft hasn't been run end to end, so check each line against the codebase while charting and record what differs under the plan file's `Project deviations from the profile`.

- **Source of truth:** the style guide or config file (formatter config, lint config, compiler settings). The team is the owner, and owner sync is a team agreement on each rule.
- **Legacy surface:** violations per rule, per package. Count them with the tool itself (`lint --reporter json`, the compiler's warnings as errors).
- **Tier A proof:** the diff is formatter-only or rename-only, and the build plus the test suite pass. For formatter changes, the formatter's own idempotence check holds; for renames, the compiler is the proof.
- **Tier B evidence:** a rule that changes behaviour (concurrency isolation, access control, optional handling) gets a test or written reasoning per site class.
- **Map shape:** (rule, package, site count, tier).
- **Near rule:** mechanical rewrites are Tier A. Anything needing judgement goes to the owner list for the team to decide.
- **Final sweep:** turn the rule on as an error in CI, or in the build settings, never through flags that leak into third-party code.
- **Delete criterion:** the opt-out list for the rule is empty.
- **Likely traps:**
  - exclude generated files and third-party code
  - bot commits from CI formatters land on stacked branches
  - huge mechanical PRs: slice by package even when it's "just formatting"
