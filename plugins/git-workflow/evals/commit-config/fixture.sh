#!/usr/bin/env bash
set -euo pipefail

git init -q -b main .
git config user.name "Eval Author"
git config user.email "eval@example.com"
git config commit.gpgsign false

cat > package.json <<'JSON'
{
  "name": "shop-web",
  "version": "1.4.0",
  "private": true,
  "dependencies": {
    "lodash": "4.17.20"
  },
  "devDependencies": {
    "@commitlint/cli": "^19.0.0",
    "@commitlint/config-conventional": "^19.0.0"
  }
}
JSON
mkdir -p src
printf 'export const total = (items) => items.reduce((sum, item) => sum + item.price, 0);\n' > src/cart.js
git add -A
git commit -q -m "feat: add cart total"
git commit -q --allow-empty -m "chore: bump typescript"
git commit -q --allow-empty -m "chore: update eslint"
git commit -q --allow-empty -m "fix: handle null user"
git commit -q --allow-empty -m "chore: bump lodash to 4.17.20"

cat > commitlint.config.js <<'JS'
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [2, 'always', ['feat', 'fix', 'docs', 'refactor', 'test', 'build', 'ci', 'perf', 'revert']],
  },
};
JS
git add commitlint.config.js
git commit -q -m "ci: enforce commit types with commitlint"

sed -i.bak 's/"lodash": "4.17.20"/"lodash": "4.17.21"/' package.json
rm package.json.bak
