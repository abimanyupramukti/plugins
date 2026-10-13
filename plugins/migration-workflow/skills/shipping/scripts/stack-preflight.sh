#!/bin/zsh
# Checks before pushing a branch of a stacked migration series.
emulate -L zsh
usage() {
    cat <<'USAGE'
usage: stack-preflight.sh --parent <branch> [--expect <sha>] [--paths-file <file>] [--remote origin]

  --parent      the previous slice's branch (the PR base)
  --expect      the parent tip you built on; fails if origin moved (someone restacked)
  --paths-file  intended staged paths, one per line; fails if the index differs
Checks: parent exists on the remote; current branch contains the remote parent tip;
current branch does not track the parent; if the current branch has no PR but a
PR exists for the same commits under another head, warns (renames close PRs);
staged files match --paths-file.
USAGE
}
parent= expect= paths_file= remote=origin
while (( $# )); do
    case $1 in
        --parent) parent=$2; shift 2 ;;
        --expect) expect=$2; shift 2 ;;
        --paths-file) paths_file=$2; shift 2 ;;
        --remote) remote=$2; shift 2 ;;
        -h|--help) usage; exit 0 ;;
        *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
    esac
done
[[ -z $parent ]] && { usage >&2; exit 2; }
fail=0
ok() { print "ok    $1"; }
bad() { print "FAIL  $1"; fail=1; }

git fetch -q "$remote" "$parent" 2>/dev/null
tip=$(git rev-parse -q --verify "refs/remotes/$remote/$parent")
if [[ -z $tip ]]; then
    bad "$remote/$parent does not exist — push the parent first (is it only local in another workspace?)"
else
    ok "$remote/$parent at ${tip[1,10]}"
    [[ -n $expect && $tip != $(git rev-parse "$expect") ]] && bad "$remote/$parent moved from ${expect[1,10]} to ${tip[1,10]} — rebase onto the new tip and say so"
    git merge-base --is-ancestor "$tip" HEAD && ok "branch contains the parent tip" || bad "branch does not contain $remote/$parent — rebase onto it"
fi

branch=$(git branch --show-current)
upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null) || upstream=
if [[ $upstream == "$remote/$parent" || $upstream == "$parent" ]]; then
    bad "$branch tracks $upstream — a plain push would land on the parent's PR; run: git branch --unset-upstream"
else
    ok "upstream: ${upstream:-none}"
fi

if command -v gh >/dev/null; then
    open_here=$(gh pr list --head "$branch" --state open --json number -q '.[].number' 2>/dev/null)
    if [[ -n $open_here ]]; then
        ok "open PR #$open_here uses $branch — never rename this branch"
    else
        sha=$(git rev-parse HEAD)
        other=$(gh pr list --state open --search "$sha" --json number,headRefName -q '.[] | "#\(.number) \(.headRefName)"' 2>/dev/null)
        [[ -n $other ]] && bad "HEAD is already the head of $other under a different branch name — pushing a renamed branch leaves that PR behind"
    fi
fi

if [[ -n $paths_file ]]; then
    staged=$(git diff --cached --name-only | sort)
    intended=$(grep -v '^\s*$' "$paths_file" | sort)
    if [[ $staged == $intended ]]; then
        ok "staged files match $paths_file"
    else
        bad "staged files differ from $paths_file:"
        diff <(print -r -- "$intended") <(print -r -- "$staged") | sed 's/^/        /'
    fi
fi
exit $fail
