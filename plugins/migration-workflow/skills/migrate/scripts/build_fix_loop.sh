#!/bin/zsh
# Build, hand the log to a fixer, repeat — bounded by rounds and a time budget.
emulate -L zsh
usage() {
    cat <<'USAGE'
usage: build_fix_loop.sh [--max-rounds N] [--budget-min M] [--logs DIR] -- <fixer command...>

  BUILD_CMD   the build to run each round (required), e.g.
              'xcodebuild build-for-testing -project App.xcodeproj -scheme App -destination "platform=iOS Simulator,id=$SIM_ID" -IDEBuildingContinueBuildingAfterErrors=YES'
  The fixer gets the round's log path appended as its last argument.
  Stops at zero errors, at the round limit, or when the budget is spent — then
  reports what is left instead of continuing.
USAGE
}
max_rounds=6 budget_min=30 logs=.verify-logs
while (( $# )); do
    case $1 in
        --max-rounds) max_rounds=$2; shift 2 ;;
        --budget-min) budget_min=$2; shift 2 ;;
        --logs) logs=$2; shift 2 ;;
        --) shift; break ;;
        -h|--help) usage; exit 0 ;;
        *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
    esac
done
(( $# )) && [[ -n $BUILD_CMD ]] || { usage >&2; exit 2; }
mkdir -p "$logs"
start=$(date +%s)
for round in {1..$max_rounds}; do
    log="${logs:A}/fix-round-$round.log"
    eval "$BUILD_CMD" > "$log" 2>&1
    build_status=$?
    n=$(grep -cE '^/.+:[0-9]+:[0-9]+: error:' "$log")
    spent=$(( ($(date +%s) - start) / 60 ))
    echo "round $round: $n error line(s), ${spent} min spent"
    (( n == 0 && build_status == 0 )) && { echo "clean"; exit 0; }
    (( n == 0 )) && { echo "build failed (exit $build_status) with no file:line error to fix; see $log"; exit 4; }
    if (( spent >= budget_min )); then
        echo "budget of ${budget_min} min spent; remaining errors:"
        grep -E '^/.+:[0-9]+:[0-9]+: error:' "$log" | sed -E 's/^.*error: //' | sort | uniq -c | sort -rn | head -15
        exit 3
    fi
    "$@" "$log"
done
echo "round limit reached; see $log"
exit 3
