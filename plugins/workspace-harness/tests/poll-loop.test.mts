import assert from "node:assert/strict";
import { test } from "node:test";
import { hasForegroundPolling } from "../core/poll-loop.mts";

const denied: ReadonlyArray<readonly [string, string]> = [
  ["while loop", "while ! curl -s localhost:3000; do sleep 5; done"],
  ["until loop on several lines", "until [ -f out.log ]\ndo\n  sleep 5\ndone"],
  ["for loop", "for i in $(seq 1 30); do gh pr checks 12 && break; sleep 10; done"],
  ["arithmetic for loop", "for ((i=0; i<30; i++)); do sleep 5; done"],
  ["sleep as the loop condition", "while sleep 5; do date; done"],
  ["loop after another command", "cd app && while true; do test -f x && break; sleep 5; done"],
  ["loop inside a substitution", 'status="$(while :; do sleep 5; done)"'],
  ["loop after a heredoc", "cat <<'EOF' > a\ndon't\nEOF\nwhile true; do sleep 5; done"],
  ["sleep after a nested loop", "for a in 1 2; do for b in 1; do :; done; sleep 5; done"],
  ["sleep behind an assignment in a loop", "while true; do LANG=C /bin/sleep 5; done"],
  ["long sleep after another command", "true; sleep 21; x"],
  ["long sleep after &&", "make build && sleep 30"],
  ["long sleep on a second line", "echo start\nsleep 20"],
  ["long sleep in minutes", "echo start; sleep 1m"],
  ["long sleep split over arguments", "echo start; sleep 10 15"],
  ["long sleep in a condition", "if true; then sleep 60; fi"],
  ["long sleep in a substitution", "echo \"$(sleep 45)\""],
  ["long sleep after a backgrounded server", "npm start & sleep 25; curl localhost"],
];

const allowed: ReadonlyArray<readonly [string, string]> = [
  ["leading sleep, which the tool blocks itself", "sleep 30; gh run view"],
  ["short sleep outside a loop", "open -a Simulator; sleep 5; echo ready"],
  ["sleep of nineteen seconds", "true; sleep 19"],
  ["sleep of unknown length", 'true; sleep "$DELAY"'],
  ["loop that pauses between screen taps", "for tab in home saved; do press $tab; sleep 2; screenshot $tab.png; done"],
  ["loop with a sleep of unknown length", 'while true; do sleep "$DELAY"; done'],
  ["loop without sleep", "for f in *.mts; do node --check $f; done"],
  ["sleep after a finished loop", "for f in a b; do echo $f; done; sleep 2"],
  ["loop text in double quotes", 'git commit -m "replace while true; do sleep 1; done"'],
  ["loop text in single quotes", "rg 'for i in x; do sleep 60; done' src"],
  ["loop text in a heredoc", "cat > poll.sh <<EOF\nwhile true; do sleep 60; done\nEOF"],
  ["loop text in a commit heredoc", "git commit -m \"$(cat <<'EOF'\nfix: don't poll (yet)\nwhile true; do sleep 60; done\nEOF\n)\""],
  ["loop text in a comment", "ls # while true; do sleep 60; done"],
  ["sleep as a plain word", "while read -r line; do echo sleep $line; done < f"],
  ["backgrounded sleep", "true; sleep 60 & wait"],
  ["backgrounded watchdog group", "true; ( sleep 60; kill $pid ) >/dev/null 2>&1 & run-it"],
  ["heredoc marker inside arithmetic", "echo $((1<<3)); ls"],
  ["empty command", ""],
];

for (const [name, script] of denied) {
  test(`denies a ${name}`, () => {
    assert.equal(hasForegroundPolling(script), true);
  });
}

for (const [name, script] of allowed) {
  test(`allows a ${name}`, () => {
    assert.equal(hasForegroundPolling(script), false);
  });
}
