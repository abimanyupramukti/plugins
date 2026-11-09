# Build sources: repositories, branches, tags, pull requests

How to find the repository, branch, tag or pull request an Xcode Cloud build starts from. Sources: `get-v1-ciproducts-_id_-primaryrepositories`, `get-v1-scmrepositories-_id_-gitreferences`, `get-v1-scmrepositories-_id_-pullrequests`, `scmpullrequest/attributes-data.dictionary` `[docs 2026-11-09]`; rows from the earlier read `[docs 2026-10-09]`.

## Repositories

| Request | Returns |
|---|---|
| `GET /v1/ciProducts/{id}/primaryRepositories` | `scmRepositories`: `ownerName`, `repositoryName`, `httpCloneUrl`, `sshCloneUrl`, `lastAccessedDate`; `include=scmProvider,defaultBranch` |
| `GET /v1/ciProducts/{id}/additionalRepositories` | Other repositories the product may clone |

A workflow's `repository` relationship is fixed at creation, so a build can only start
from the workflow's own repository.

## Branches and tags

`GET /v1/scmRepositories/{id}/gitReferences?limit=200` returns `scmGitReferences`:
`name`, `canonicalName` (`refs/heads/…`), `kind` (`BRANCH` \| `TAG`), `isDeleted`. Skip
`isDeleted: true` references. The reference `id` is what a build run's
`sourceBranchOrTag` and a manual build's request body expect.

## Pull requests

`GET /v1/scmRepositories/{id}/pullRequests` lists open and closed pull requests Xcode
Cloud knows about. Attributes: `number`, `isClosed`, `isCrossRepository` (a fork),
`sourceBranchName`, `destinationBranchName`, and the source and destination repository
owner and name. A pull request build takes the `scmPullRequests` id in the build run's
`pullRequest` relationship.
