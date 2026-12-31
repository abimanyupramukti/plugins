import assert from "node:assert/strict";
import { test } from "node:test";
import { canWaitOverAMinute, hasForegroundPolling } from "../core/poll-loop.mts";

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
  ["loop that pauses with perl", "until [ -f out.log ]; do perl -e 'select(undef,undef,undef,5)'; done"],
  ["loop that pauses with read", "until [ -f out.log ]; do read -t 5 < /dev/zero; done"],
  ["long perl pause", "echo start; perl -e 'select undef, undef, undef, 45'"],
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

const longWaits: ReadonlyArray<readonly [string, string]> = [
  ["until loop with a short sleep", "until [ -f out.log ]; do sleep 1; done"],
  ["while loop on a process", "while pgrep -f build.sh >/dev/null; do sleep 3; done; tail out.log"],
  ["counted loop over a minute", "for i in $(seq 1 50); do grep -q done out.log && break; sleep 2; done"],
  ["brace range over a minute", "for i in {1..90}; do grep -q done out.log && break; /bin/sleep 1; done"],
  ["listed loop over a minute", "for i in 1 2 3 4 5 6 7 8; do grep -q done out.log && break; perl -e 'select(undef,undef,undef,9)'; done"],
  ["loop that pauses with read", "until grep -q done out.log; do read -t 2 < /dev/zero; done"],
  ["loop inside perl", "perl -e 'until (-e \"out.log\") { select(undef,undef,undef,1) }'"],
  ["log that is followed", "tail -f out.log | grep -m1 done"],
  ["loop nested in a loop", "for a in 1 2; do until [ -f $a ]; do sleep 1; done; done"],
];

const shortWaits: ReadonlyArray<readonly [string, string]> = [
  ["counted loop of a minute", "for i in $(seq 60); do grep -q done out.log && break; sleep 1; done"],
  ["loop of unknown length", "for i in $(seq $tries); do grep -q done out.log && break; sleep 2; done"],
  ["loop that drives an app", "for i in $(seq 100); do press next; sleep 1.5; done"],
  ["loop over lines", "while IFS= read -r line; do open $line; sleep 1; done < urls.txt"],
  ["condition loop without a pause", "while [ $n -lt 90 ]; do n=$((n + 1)); done"],
  ["backgrounded loop", "until [ -f out.log ]; do sleep 1; done & echo started"],
  ["last lines of a log", "tail -n 20 out.log"],
  ["perl that edits text", "perl -pe 's/for/while/' notes.txt"],
  ["loop text in a heredoc", "cat > wait.sh <<'EOF'\nuntil [ -f out.log ]; do sleep 1; done\nEOF"],
];

for (const [name, script] of longWaits) {
  test(`finds a wait over a minute in a ${name}`, () => {
    assert.equal(canWaitOverAMinute(script), true);
  });
}

for (const [name, script] of shortWaits) {
  test(`finds no wait over a minute in a ${name}`, () => {
    assert.equal(canWaitOverAMinute(script), false);
  });
}
