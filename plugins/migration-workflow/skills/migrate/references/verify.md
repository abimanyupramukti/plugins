# Verification

The goal is **one compile per round that reports every error**. Not a compile per package, and not a generic build followed by a test build.

## The verify command
Use the plan file's verify command. If the project has none yet, start from the migrate skill's `scripts/verify.sh`. Every `scripts/…` path in this file is in the migrate skill's directory (`<migrate skill directory>/scripts/`), not the project's; run the commands from inside the repo, since they build it.

```bash
scripts/verify.sh --help
SIM_ID=<udid> scripts/verify.sh --project App.xcodeproj --scheme App-Dev --test-plan Main \
  --module-dir Packages/DesignSystem --module-scheme DesignSystem [--tests]
```

What the script does:
1. **Module tests:** the destination module's tests, which include the fixture.
2. **IB check:** `ibtool` on changed storyboards and XIBs. Only issues that are new compared with `--ib-base` count.
3. **App build:** one `build-for-testing` with `-IDEBuildingContinueBuildingAfterErrors=YES`. Its errors are printed deduplicated.
4. **Tests (`--tests`):** `test-without-building` from that same build. Run it only when logic changed, not for value-only slices.

## Rules
- **Pin one simulator by udid.** Check `xcrun simctl list devices available` and `xcrun simctl runtime list` first: a runtime can be restricted to certain device types and fail in confusing ways. Give each parallel build agent its own simulator.
- **Use the machine's build queue** when the user's instructions name one: run the verify script or build loop through it, so parallel sessions don't compete for memory.
- **Build from the repo root** when building packages, if any package folder has a stale resolved pin.
- **Know the baseline first.** Record failures that were already there on the untouched branch, and list them in the PR's notes instead of chasing them.
- **No extra builds.** Don't add second-app or per-package builds the plan doesn't ask for. Each one costs minutes per slice.
- **Read the log, not the console.** Write the full log to a file and grep it for `error:`, so the build output never floods context.
- **Regenerate the project** (e.g. `xcodegen generate`) after adding or renaming source files. A stale project masks real errors and rewrites resolved package pins.

## Final sweep loop
The end-of-item sweep fixes missing imports, prefix cleanups and leftovers by turning on the check and fixing from the log:

```bash
export BUILD_CMD='xcodebuild build-for-testing … -IDEBuildingContinueBuildingAfterErrors=YES'
scripts/build_fix_loop.sh --max-rounds 6 --budget-min 30 -- python3 scripts/fix_missing_imports.py
# prefix cleanup: strip everywhere, then restore only what the compiler rejects
python3 scripts/strip_type_prefix.py strip --types UIColor,Color '<app>/*.swift' 'Packages/*/Sources/*.swift'
scripts/build_fix_loop.sh --budget-min 30 -- python3 scripts/strip_type_prefix.py restore
```

- It builds, counts errors, runs the fixer on the log, and repeats until it reaches zero errors, the round limit, or the time budget.
- Run the loop, and any long verify run, as a background command when the agent has one and continue when its completion notice arrives; never sleep or poll. Otherwise run it in the foreground with the longest timeout, lowering `--budget-min` to fit the shell's limit, and report what's left.
- When the budget runs out it stops and reports. Don't restart it blindly: look at what's left (often type-checker timeouts that need a hand fix).
- Turn the flag on in the build settings (e.g. `SWIFT_UPCOMING_FEATURE_MEMBER_IMPORT_VISIBILITY`, `.enableUpcomingFeature(...)` in packages), never through `OTHER_SWIFT_FLAGS`, which leaks into third-party packages.
