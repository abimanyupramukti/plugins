#!/bin/zsh
# One-compile verification for a migration slice.
#
# Steps: destination-module tests -> new IB issues in changed storyboards/XIBs ->
# one build-for-testing (continues after errors) -> optional test-without-building.
emulate -L zsh
setopt pipefail

usage() {
    cat <<'USAGE'
usage: verify.sh --project <App.xcodeproj> --scheme <scheme> [--test-plan <plan>]
                 [--module-dir <path> --module-scheme <scheme>]
                 [--base <ref>] [--ib-base <ref>] [--logs <dir>] [--tests]

  SIM_ID=<udid>   simulator to build and test on (required; pick one with
                  `xcrun simctl list devices available`, one per parallel agent)
  --project       Xcode project or workspace (.xcworkspace uses -workspace)
  --scheme        app scheme that hosts the tests
  --test-plan     test plan to pin (recommended when the scheme lists several)
  --module-dir    destination module package directory (its tests hold the
                  migration-map fixture); skipped when omitted
  --module-scheme scheme of the destination module package
  --base          which changes count for the IB check (default HEAD: uncommitted
                  files plus commits since base)
  --ib-base       ref whose existing IB issues are ignored (default HEAD)
  --logs          log directory (default ./.verify-logs)
  --tests         also run the tests from the same build
USAGE
}

project= scheme= plan= module_dir= module_scheme= base=HEAD ib_base=HEAD logs=.verify-logs run_tests=0
while (( $# )); do
    case $1 in
        --project) project=$2; shift 2 ;;
        --scheme) scheme=$2; shift 2 ;;
        --test-plan) plan=$2; shift 2 ;;
        --module-dir) module_dir=$2; shift 2 ;;
        --module-scheme) module_scheme=$2; shift 2 ;;
        --base) base=$2; shift 2 ;;
        --ib-base) ib_base=$2; shift 2 ;;
        --logs) logs=$2; shift 2 ;;
        --tests) run_tests=1; shift ;;
        -h|--help) usage; exit 0 ;;
        *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
    esac
done
[[ -z $project || -z $scheme || -z $SIM_ID ]] && { usage >&2; exit 2; }

dest="platform=iOS Simulator,id=$SIM_ID"
container=(-project "$project"); [[ $project == *.xcworkspace ]] && container=(-workspace "$project")
app_args=($container -scheme "$scheme" -destination "$dest")
[[ -n $plan ]] && app_args+=(-testPlan "$plan")
mkdir -p "$logs"; logs=${logs:A}
result=0
step() { printf "%-12s %s\n" "$1" "$2"; }
elapsed() { echo "$(( $(date +%s) - $1 ))s"; }

# 1. Destination module tests (value tests + migration-map fixture).
if [[ -n $module_dir ]]; then
    t=$(date +%s)
    ( cd "$module_dir" && xcodebuild test -scheme "$module_scheme" -destination "$dest" -skipPackagePluginValidation ) > "$logs/module-test.log" 2>&1
    if grep -q '\*\* TEST SUCCEEDED' "$logs/module-test.log"; then
        step module-test "passed, $(grep -oE 'Executed [0-9]+ tests' "$logs/module-test.log" | tail -1) ($(elapsed $t))"
    else
        step module-test "FAILED, see $logs/module-test.log"; result=1
    fi
fi

# 2. Changed storyboards/XIBs: only issues that are new versus --ib-base fail.
ib_files=("${(@f)$( { git diff --name-only "$base"; git diff --name-only --cached; git ls-files --others --exclude-standard; } | grep -E '\.(xib|storyboard)$' | sort -u)}")
tmp=$(mktemp -d)
ib_failed=0 ib_count=0
for f in $ib_files; do
    [[ -z $f || ! -f $f ]] && continue
    (( ib_count++ ))
    git show "$ib_base:$f" > "$tmp/base.${f:e}" 2>/dev/null || : > "$tmp/base.${f:e}"
    xcrun ibtool --errors --warnings --compile "$tmp/base-out" "$tmp/base.${f:e}" > "$tmp/base.plist" 2>/dev/null
    xcrun ibtool --errors --warnings --compile "$tmp/new-out" "$f" > "$tmp/new.plist" 2>/dev/null
    rm -rf "$tmp/base-out" "$tmp/new-out"
    if ! python3 - "$tmp/base.plist" "$tmp/new.plist" <<'PY'
import plistlib, sys
def messages(path):
    try:
        d = plistlib.load(open(path, "rb"))
    except Exception:
        return set()
    return {i["message"] for k, v in d.items() if k.endswith((".errors", ".warnings")) for items in v.values() for i in items}
new = messages(sys.argv[2]) - messages(sys.argv[1])
if new:
    print("\n".join(sorted(new)))
sys.exit(1 if new else 0)
PY
    then step ib "FAILED $f"; ib_failed=1; fi
done
rm -rf "$tmp"
if (( ib_failed )); then result=1; else step ib "$ib_count changed file(s), no new issues"; fi

# 3. One app compile for the simulator; keeps going after errors so one round shows them all.
t=$(date +%s)
xcodebuild build-for-testing $app_args -IDEBuildingContinueBuildingAfterErrors=YES > "$logs/app-build.log" 2>&1
if grep -q '\*\* TEST BUILD SUCCEEDED' "$logs/app-build.log"; then
    step app-build "succeeded ($(elapsed $t))"
else
    errors=$(grep -E '^/.+:[0-9]+:[0-9]+: error:' "$logs/app-build.log" | sort -u)
    step app-build "FAILED, $(print -r -- "$errors" | grep -c . ) unique error(s) ($(elapsed $t)), see $logs/app-build.log"
    print -r -- "$errors" | head -40
    exit 1
fi

# 4. Optional tests from the same build.
if (( run_tests )); then
    t=$(date +%s)
    xcodebuild test-without-building $app_args > "$logs/app-test.log" 2>&1
    if grep -qE '\*\* TEST (EXECUTE )?SUCCEEDED' "$logs/app-test.log"; then
        step app-test "passed, $(grep -oE 'Executed [0-9]+ tests, with [0-9]+ failures' "$logs/app-test.log" | tail -1) ($(elapsed $t))"
    else
        step app-test "FAILED, see $logs/app-test.log"; grep -E 'Test Case .* failed' "$logs/app-test.log" | head; result=1
    fi
fi
exit $result
