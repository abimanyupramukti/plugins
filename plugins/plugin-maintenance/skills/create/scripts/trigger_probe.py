#!/usr/bin/env python3
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FRONTMATTER = re.compile(r"\A---\n(.*?)\n---\n", re.S)


def read_description(skill_md: Path) -> str:
    match = FRONTMATTER.match(skill_md.read_text())
    if not match:
        sys.exit(f"{skill_md}: no frontmatter")
    lines = match.group(1).splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("description:"):
            continue
        value = line[len("description:"):].strip()
        if value and value not in (">", ">-", "|", "|-"):
            return value.strip("'\"")
        folded = []
        for continuation in lines[index + 1:]:
            if continuation and not continuation.startswith(" "):
                break
            folded.append(continuation.strip())
        return " ".join(part for part in folded if part)
    sys.exit(f"{skill_md}: no description")


def write_probe_command(project: Path, name: str, description: str) -> None:
    commands = project / ".claude" / "commands"
    commands.mkdir(parents=True, exist_ok=True)
    indented = "\n  ".join(description.splitlines())
    (commands / f"{name}.md").write_text(
        f"---\ndescription: |\n  {indented}\n---\n\n# {name}\n\n{description}\n"
    )


def first_actions(query: str, project: Path, model: str, turns: int, timeout: int) -> list:
    command = [
        "claude", "-p", query,
        "--output-format", "stream-json", "--verbose",
        "--max-turns", str(turns),
        "--disallowedTools", "Write Edit NotebookEdit",
    ]
    if model:
        command += ["--model", model]
    environment = {k: v for k, v in os.environ.items() if k != "CLAUDECODE"}
    try:
        finished = subprocess.run(
            command, cwd=project, env=environment, capture_output=True,
            text=True, timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return [("timeout", "")]
    actions = []
    for line in finished.stdout.splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if event.get("type") == "result" and event.get("subtype") not in ("success", "error_max_turns"):
            actions.append(("error", str(event.get("result") or event.get("subtype"))[:120]))
        if event.get("type") != "assistant":
            continue
        for block in event["message"].get("content", []):
            if block.get("type") == "tool_use":
                actions.append((block["name"], json.dumps(block.get("input", {}))[:120]))
    return actions


def loaded(actions: list, name: str, within: int) -> bool:
    tools = [action for action in actions if action[0] not in ("error", "timeout")][:within]
    return any(tool == "Skill" and name in detail for tool, detail in tools)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run each request through claude -p and report "
        "whether the model loads the skill within its first few tool calls."
    )
    parser.add_argument("skill_md", type=Path)
    parser.add_argument("requests", type=Path, help='JSON list of {"query", "should_trigger"}')
    parser.add_argument("--model", default="")
    parser.add_argument("--within", type=int, default=3, help="tool calls that count")
    parser.add_argument("--timeout", type=int, default=180, help="seconds per request")
    parser.add_argument("--jobs", type=int, default=4, help="requests to run at once")
    arguments = parser.parse_args()

    description = read_description(arguments.skill_md)
    requests = json.loads(arguments.requests.read_text())
    name = f"{arguments.skill_md.resolve().parent.name}-probe-{uuid.uuid4().hex[:6]}"
    failures = 0
    unscored = 0
    with tempfile.TemporaryDirectory() as scratch:
        project = Path(scratch)
        write_probe_command(project, name, description)
        def probe(request: dict) -> list:
            return first_actions(
                request["query"], project, arguments.model, arguments.within, arguments.timeout
            )

        with ThreadPoolExecutor(max_workers=arguments.jobs) as pool:
            results = list(pool.map(probe, requests))
        for request, actions in zip(requests, results):
            problems = [action for action in actions if action[0] in ("error", "timeout")]
            tool_calls = len(actions) - len(problems)
            if problems and tool_calls < arguments.within and not loaded(actions, name, arguments.within):
                unscored += 1
                verdict = "UNSCORED " + problems[0][0]
            else:
                ok = loaded(actions, name, arguments.within) == request["should_trigger"]
                failures += not ok
                verdict = "PASS" if ok else "FAIL"
            expected = "load" if request["should_trigger"] else "skip"
            print(f"{verdict:<17} expected={expected}  {request['query'][:70]}")
            for tool, detail in actions[: arguments.within]:
                print(f"    {tool} {detail}")
    scored = len(requests) - unscored
    print(f"\n{scored - failures}/{scored} scored requests passed; {unscored} unscored")
    return 1 if failures or unscored else 0


if __name__ == "__main__":
    sys.exit(main())
