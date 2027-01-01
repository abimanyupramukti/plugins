import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineFileWrites } from "../core/bash-writes.mts";

const body = "// note\nlet a = 1";
const heredoc = (commandLine: string, delimiter = "EOF") => `${commandLine}\n${body}\n${delimiter}\necho done`;

const written: ReadonlyArray<readonly [string, string, string, boolean]> = [
  ["redirect before the heredoc", heredoc("cat > A.swift <<'EOF'"), "A.swift", false],
  ["redirect after the heredoc", heredoc('cat <<"EOF" > A.swift'), "A.swift", false],
  ["no spaces", heredoc("cat >A.swift <<EOF"), "A.swift", false],
  ["append", heredoc("cat >> A.swift <<EOF"), "A.swift", true],
  ["escaped delimiter", heredoc("cat > A.swift <<\\EOF"), "A.swift", false],
  ["quoted path with a space", heredoc('cat > "My App/A.swift" <<EOF'), "My App/A.swift", false],
  ["variable in the path", heredoc("cat > $DIR/A.swift <<EOF"), "$DIR/A.swift", false],
  ["tee", heredoc("tee A.swift <<EOF > /dev/null"), "A.swift", false],
  ["tee that appends", heredoc("sudo tee -a A.swift <<EOF"), "A.swift", true],
  ["cat piped into tee", heredoc("cat <<EOF | tee A.swift"), "A.swift", false],
  ["a folder change on the same line", heredoc("cd app && cat > A.swift <<EOF"), "app/A.swift", false],
  ["a folder change on an earlier line", heredoc("cd app\ncat > A.swift <<EOF"), "app/A.swift", false],
  ["a command split over two lines", heredoc("cat \\\n  > A.swift <<EOF"), "A.swift", false],
  ["stderr sent elsewhere", heredoc("cat 2>/dev/null > A.swift <<EOF"), "A.swift", false],
];

for (const [name, script, path, appends] of written) {
  test(`finds a write: ${name}`, () => {
    assert.deepEqual(inlineFileWrites(script)[0], { path, text: body, appends });
  });
}

const ignored: ReadonlyArray<readonly [string, string]> = [
  ["a program's output", heredoc("python3 - <<EOF > A.swift")],
  ["a commit message", heredoc('git commit -m "$(cat <<EOF')],
  ["a here-string", 'cat > A.swift <<< "// note"'],
  ["a heredoc inside another program's input", "python3 - <<PY\ncat > A.swift <<EOF\n// note\nEOF\nPY"],
  ["a shell comment", "# cat > A.swift <<EOF\n// note\nEOF"],
  ["a copy", "cat A.swift > B.swift"],
];

for (const [name, script] of ignored) {
  test(`ignores ${name}`, () => {
    assert.deepEqual(inlineFileWrites(script), []);
  });
}

test("finds each file when one command writes several", () => {
  const script = "cat > a.ts <<A && cat > b.ts <<B\none\nA\ntwo\nB\ncat > c.ts <<-C\nthree\n\tC";
  assert.deepEqual(
    inlineFileWrites(script).map(({ path, text }) => [path, text]),
    [["a.ts", "one"], ["b.ts", "two"], ["c.ts", "three"]],
  );
});
