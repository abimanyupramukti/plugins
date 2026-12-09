// Read-only Xcode Cloud tools. Each returns compact JSON: JSON:API wrappers
// removed, related objects resolved inline, empty values dropped.

import { AscClient, AscError, MAX_PAGES, query, refs, type Document, type Resource } from './asc.mts'

type Args = Record<string, unknown>

export interface Tool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  run: (client: AscClient, args: Args) => Promise<unknown>
}

const ISSUE_LIMIT = { ERROR: 50, TEST_FAILURE: 50, WARNING: 20, ANALYZER_WARNING: 20 } as const
const FAILING_TEST_LIMIT = 50

const string = (args: Args, name: string): string | undefined => {
  const value = args[name]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

const requireString = (args: Args, name: string): string => {
  const value = string(args, name)
  if (!value) throw new Error(`${name} is required`)
  return value
}

const integer = (args: Args, name: string, fallback: number, max: number): number => {
  const value = args[name]
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(1, Math.floor(value)), max) : fallback
}

const segment = (id: string) => encodeURIComponent(id)

const compareVersions = (a: string, b: string) => {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

// Xcode Cloud versions carry a build number in `version` (17F113) and the
// readable release in `name` (Xcode 26.6). Aliases such as "Latest Release"
// have no digits in the name and sort first; prereleases follow their release.
const releaseOf = (name: string) => name.match(/\d+(?:\.\d+)*/)?.[0]
const prereleaseRank = (name: string) => (/\bbeta\b/i.test(name) ? 2 : /\bRC\b/.test(name) ? 1 : 0)
const newestToolchainFirst = (a: { name: string }, b: { name: string }) => {
  const left = releaseOf(a.name)
  const right = releaseOf(b.name)
  if (!left || !right) return left ? 1 : right ? -1 : 0
  return compareVersions(right, left) || prereleaseRank(a.name) - prereleaseRank(b.name) || b.name.localeCompare(a.name)
}

const toolchainLabel = (resource: Resource | undefined) =>
  resource ? `${attr(resource, 'name') ?? '?'} (${attr(resource, 'version') ?? '?'})` : undefined

const find = (included: Resource[], ref: { id: string; type: string } | undefined) =>
  ref ? included.find((entry) => entry.id === ref.id && entry.type === ref.type) : undefined

const related = (resource: Resource, name: string, included: Resource[]) =>
  find(included, refs(resource.relationships?.[name]?.data)[0])

const attr = (resource: Resource | undefined, name: string) => resource?.attributes?.[name]

const cutNote = (documents: Document[], hint: string) =>
  documents.some((document) => document.truncated)
    ? `List cut at the ${MAX_PAGES}-page limit; App Store Connect has more. ${hint}`
    : undefined

const withCutNote = <T>(items: T[], documents: Document[], hint: string) => {
  const note = cutNote(documents, hint)
  return note ? { note, items } : items
}

async function productIdFor(client: AscClient, args: Args): Promise<string> {
  const productId = string(args, 'product_id')
  if (productId) return productId
  const bundleId = string(args, 'bundle_id')
  if (!bundleId) throw new Error('Pass product_id or bundle_id')
  const apps = await client.get(`/v1/apps?${query({ 'filter[bundleId]': bundleId, 'fields[apps]': 'bundleId' })}`)
  const app = (apps.data as Resource[]).find((entry) => attr(entry, 'bundleId') === bundleId)
  if (!app) throw new Error(`No App Store Connect app has bundle ID ${bundleId}`)
  try {
    return (await client.getOne(`/v1/apps/${segment(app.id)}/ciProduct?${query({ 'fields[ciProducts]': 'name' })}`)).data.id
  } catch (error) {
    if (error instanceof AscError && error.status === 404) throw new Error(`Xcode Cloud is not set up for ${bundleId}`)
    throw error
  }
}

function iconUrl(templateUrl: string, size: number) {
  return templateUrl.replace(/\{w\}/g, String(size)).replace(/\{h\}/g, String(size)).replace(/\{c\}/g, 'bb').replace(/\{f\}/g, 'png')
}

const conditionKeys = [
  ['branch', 'branchStartCondition'],
  ['pullRequest', 'pullRequestStartCondition'],
  ['tag', 'tagStartCondition'],
  ['scheduled', 'scheduledStartCondition'],
  ['manualBranch', 'manualBranchStartCondition'],
  ['manualPullRequest', 'manualPullRequestStartCondition'],
  ['manualTag', 'manualTagStartCondition'],
] as const

function patternsText(value: unknown): string {
  const patterns = value as { isAllMatch?: boolean; patterns?: { pattern: string; isPrefix?: boolean }[] } | undefined
  if (!patterns || patterns.isAllMatch) return 'any'
  return (patterns.patterns ?? []).map((entry) => (entry.isPrefix ? `${entry.pattern}*` : entry.pattern)).join(', ') || 'none'
}

function startConditionSummary(attributes: Record<string, unknown>): string[] {
  return conditionKeys.flatMap(([label, key]) => {
    const condition = attributes[key] as Record<string, unknown> | null | undefined
    if (!condition) return []
    const parts = [`${label}: ${patternsText(condition.source)}`]
    if (condition.destination) parts.push(`-> ${patternsText(condition.destination)}`)
    const schedule = condition.schedule as Record<string, unknown> | undefined
    if (schedule) {
      const days = Array.isArray(schedule.days) && schedule.days.length > 0 ? ` ${schedule.days.join(',')}` : ''
      parts.push(`(${schedule.frequency}${days} ${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')} ${schedule.timezone ?? ''})`.replace(' )', ')'))
    }
    return [parts.join(' ')]
  })
}

function actionSummary(action: Record<string, unknown>): string {
  const test = action.testConfiguration as { kind?: string; testPlanName?: string } | undefined
  const plan = test?.kind === 'SPECIFIC_TEST_PLANS' ? ` plan ${test.testPlanName}` : ''
  return `${action.actionType} ${action.platform} "${action.name}" scheme ${action.scheme}${plan}${action.isRequiredToPass === false ? ' (optional)' : ''}`
}

const WORKFLOW_INCLUDE = {
  include: 'xcodeVersion,macOsVersion,repository',
  'fields[ciXcodeVersions]': 'version,name',
  'fields[ciMacOsVersions]': 'version,name',
  'fields[scmRepositories]': 'ownerName,repositoryName',
}

function toolchain(workflow: Resource, included: Resource[]) {
  const xcode = related(workflow, 'xcodeVersion', included)
  const macOs = related(workflow, 'macOsVersion', included)
  const repository = related(workflow, 'repository', included)
  // A null relationship is what the API returns for a workflow pinned to a
  // custom alias (or with no version set); the API has no alias object.
  const unset = (name: string) => (workflow.relationships?.[name]?.data === null ? 'none in API (custom alias or unset)' : undefined)
  return {
    xcodeVersion: toolchainLabel(xcode) ?? unset('xcodeVersion'),
    macOsVersion: toolchainLabel(macOs) ?? unset('macOsVersion'),
    repository: repository ? `${attr(repository, 'ownerName')}/${attr(repository, 'repositoryName')}` : undefined,
  }
}

function buildRunSummary(run: Resource, included: Resource[]) {
  const a = run.attributes ?? {}
  const commit = a.sourceCommit as { commitSha?: string; message?: string; author?: { displayName?: string } } | undefined
  const reference = related(run, 'sourceBranchOrTag', included)
  const workflow = related(run, 'workflow', included)
  return {
    id: run.id,
    number: a.number,
    workflow: attr(workflow, 'name'),
    status: a.completionStatus ?? a.executionProgress,
    startReason: a.startReason,
    cancelReason: a.cancelReason,
    ref: attr(reference, 'name'),
    pullRequest: a.isPullRequestBuild || undefined,
    commit: commit?.commitSha
      ? `${commit.commitSha.slice(0, 10)} ${(commit.message ?? '').split('\n')[0]}${commit.author?.displayName ? ` (${commit.author.displayName})` : ''}`
      : undefined,
    issueCounts: a.issueCounts,
    created: a.createdDate,
    started: a.startedDate,
    finished: a.finishedDate,
  }
}

export const tools: Tool[] = [
  {
    name: 'list_apps',
    description:
      'List App Store Connect apps with their ID, name, and bundle ID. Optionally filter by bundle ID and include an App Store icon URL.',
    inputSchema: {
      type: 'object',
      properties: {
        bundle_id: { type: 'string', description: 'Exact bundle ID to find, e.g. com.example.app' },
        include_icons: { type: 'boolean', description: 'Add an icon URL per app (apps that never uploaded a build have none)' },
      },
    },
    async run(client, args) {
      const bundleId = string(args, 'bundle_id')
      const plain = { 'fields[apps]': 'name,bundleId', 'filter[bundleId]': bundleId, limit: 200 }
      const withIcons = {
        ...plain,
        include: 'appStoreIcon',
        'fields[apps]': 'name,bundleId,appStoreIcon',
        'fields[buildIcons]': 'iconAsset',
      }
      const document =
        args.include_icons === true
          ? await client.getAll(`/v1/apps?${query(withIcons)}`).catch((error: unknown) => {
              if (error instanceof AscError && error.status === 400) return client.getAll(`/v1/apps?${query(plain)}`)
              throw error
            })
          : await client.getAll(`/v1/apps?${query(plain)}`)
      const apps = document.data
        .filter((app) => !bundleId || attr(app, 'bundleId') === bundleId)
        .map((app) => {
          const asset = attr(related(app, 'appStoreIcon', document.included), 'iconAsset') as { templateUrl?: string } | undefined
          return {
            id: app.id,
            name: attr(app, 'name'),
            bundleId: attr(app, 'bundleId'),
            iconUrl: asset?.templateUrl ? iconUrl(asset.templateUrl, 256) : undefined,
          }
        })
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      return withCutNote(apps, [document], 'Pass bundle_id to look up one app.')
    },
  },
  {
    name: 'list_ci_products',
    description:
      'List Xcode Cloud products (one per app or framework set up for Xcode Cloud) with the app name and bundle ID. Use the product ID with list_workflows, list_repositories, and list_build_runs.',
    inputSchema: { type: 'object', properties: {} },
    async run(client) {
      const document = await client.getAll(
        `/v1/ciProducts?${query({ include: 'app', 'fields[ciProducts]': 'name,productType,app', 'fields[apps]': 'name,bundleId', limit: 200 })}`,
      )
      const products = document.data
        .map((product) => {
          const app = related(product, 'app', document.included)
          return {
            productId: product.id,
            name: attr(product, 'name'),
            type: attr(product, 'productType'),
            appId: app?.id,
            appName: attr(app, 'name'),
            bundleId: attr(app, 'bundleId'),
          }
        })
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      return withCutNote(products, [document], 'This tool has no filter; pass bundle_id straight to list_workflows instead.')
    },
  },
  {
    name: 'list_workflows',
    description:
      'List the Xcode Cloud workflows of one product, with a one-line summary of start conditions and actions, Xcode/macOS versions, and repository. Pass product_id or bundle_id. Use get_workflow for the full definition.',
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', description: 'Xcode Cloud product ID (from list_ci_products)' },
        bundle_id: { type: 'string', description: "App bundle ID; resolved to the app's Xcode Cloud product" },
      },
    },
    async run(client, args) {
      const productId = await productIdFor(client, args)
      const document = await client.getAll(`/v1/ciProducts/${segment(productId)}/workflows?${query({ ...WORKFLOW_INCLUDE, limit: 200 })}`)
      return {
        productId,
        note: cutNote([document], 'This tool has no filter.'),
        workflows: document.data
          .map((workflow) => {
            const a = workflow.attributes ?? {}
            return {
              id: workflow.id,
              name: a.name,
              enabled: a.isEnabled,
              locked: a.isLockedForEditing || undefined,
              ...toolchain(workflow, document.included),
              startConditions: startConditionSummary(a),
              actions: Array.isArray(a.actions) ? a.actions.map((action) => actionSummary(action as Record<string, unknown>)) : [],
              lastModified: a.lastModifiedDate,
            }
          })
          .sort((a, b) => String(a.name).localeCompare(String(b.name))),
      }
    },
  },
  {
    name: 'get_workflow',
    description:
      'Get one Xcode Cloud workflow exactly as the API stores it: every attribute (all seven start conditions, actions with destination, test configuration and archive audience), plus Xcode/macOS version and repository. Environment variables and post-actions are not in the API and never appear.',
    inputSchema: {
      type: 'object',
      properties: { workflow_id: { type: 'string', description: 'Workflow ID (from list_workflows)' } },
      required: ['workflow_id'],
    },
    async run(client, args) {
      const id = requireString(args, 'workflow_id')
      const { data, included } = await client.getOne(`/v1/ciWorkflows/${segment(id)}?${query(WORKFLOW_INCLUDE)}`)
      const xcode = related(data, 'xcodeVersion', included)
      const macOs = related(data, 'macOsVersion', included)
      return {
        id: data.id,
        ...toolchain(data, included),
        xcodeVersionId: xcode?.id,
        macOsVersionId: macOs?.id,
        attributes: data.attributes,
      }
    },
  },
  {
    name: 'list_xcode_versions',
    description:
      'List Xcode versions available in Xcode Cloud: aliases such as "Latest Release" first, then newest release first. Each has its readable name, build number, and compatible macOS versions. Use the id in a workflow relationship. Set include_test_destinations for the simulator devices and runtimes each version offers.',
    inputSchema: {
      type: 'object',
      properties: {
        include_test_destinations: { type: 'boolean', description: 'Include devices and runtimes for test actions (large)' },
      },
    },
    async run(client, args) {
      const fields = args.include_test_destinations === true ? 'version,name,testDestinations,macOsVersions' : 'version,name,macOsVersions'
      const document = await client.getAll(
        `/v1/ciXcodeVersions?${query({
          include: 'macOsVersions',
          limit: 200,
          'limit[macOsVersions]': 50,
          'fields[ciXcodeVersions]': fields,
          'fields[ciMacOsVersions]': 'version,name',
        })}`,
      )
      const versions = document.data
        .map((xcode) => ({
          id: xcode.id,
          name: String(attr(xcode, 'name') ?? ''),
          build: attr(xcode, 'version'),
          macOsVersions: refs(xcode.relationships?.macOsVersions?.data)
            .flatMap((ref) => find(document.included, ref) ?? [])
            .map((macOs) => ({ id: macOs.id, name: String(attr(macOs, 'name') ?? ''), build: attr(macOs, 'version') }))
            .sort(newestToolchainFirst),
          testDestinations: attr(xcode, 'testDestinations'),
        }))
        .sort(newestToolchainFirst)
      return withCutNote(versions, [document], 'This tool has no filter.')
    },
  },
  {
    name: 'list_repositories',
    description: "List the source repositories connected to an Xcode Cloud product (primary and additional), with each repository's default branch.",
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', description: 'Xcode Cloud product ID' },
        bundle_id: { type: 'string', description: 'App bundle ID, resolved to its product' },
      },
    },
    async run(client, args) {
      const productId = await productIdFor(client, args)
      const params = query({
        include: 'defaultBranch',
        'fields[scmRepositories]': 'ownerName,repositoryName,httpCloneUrl,lastAccessedDate,defaultBranch',
        'fields[scmGitReferences]': 'name',
        limit: 200,
      })
      const documents: Document[] = []
      const listing = async (kind: 'primary' | 'additional') => {
        const document = await client.getAll(`/v1/ciProducts/${segment(productId)}/${kind}Repositories?${params}`)
        documents.push(document)
        return document.data.map((repository) => ({
          id: repository.id,
          kind,
          name: `${attr(repository, 'ownerName')}/${attr(repository, 'repositoryName')}`,
          defaultBranch: attr(related(repository, 'defaultBranch', document.included), 'name'),
          cloneUrl: attr(repository, 'httpCloneUrl'),
          lastAccessed: attr(repository, 'lastAccessedDate'),
        }))
      }
      const repositories = [...(await listing('primary')), ...(await listing('additional'))]
      return { productId, note: cutNote(documents, 'This tool has no filter.'), repositories }
    },
  },
  {
    name: 'list_git_references',
    description: 'List branches and tags Xcode Cloud sees in a repository (deleted ones skipped). Optionally filter by kind or a name substring.',
    inputSchema: {
      type: 'object',
      properties: {
        repository_id: { type: 'string', description: 'Repository ID (from list_repositories)' },
        kind: { type: 'string', enum: ['BRANCH', 'TAG'] },
        name_contains: { type: 'string', description: 'Case-insensitive substring of the branch or tag name' },
      },
      required: ['repository_id'],
    },
    async run(client, args) {
      const repositoryId = requireString(args, 'repository_id')
      const kind = string(args, 'kind')
      const needle = string(args, 'name_contains')?.toLowerCase()
      const document = await client.getAll(
        `/v1/scmRepositories/${segment(repositoryId)}/gitReferences?${query({ 'fields[scmGitReferences]': 'name,kind,isDeleted', limit: 200 })}`,
      )
      const references = document.data
        .filter((reference) => attr(reference, 'isDeleted') !== true)
        .filter((reference) => !kind || attr(reference, 'kind') === kind)
        .filter((reference) => !needle || String(attr(reference, 'name')).toLowerCase().includes(needle))
        .map((reference) => ({ id: reference.id, name: attr(reference, 'name'), kind: attr(reference, 'kind') }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      return withCutNote(references, [document], 'kind and name_contains filter only the pages fetched, so a branch or tag beyond them is missing.')
    },
  },
  {
    name: 'list_build_runs',
    description:
      'List recent Xcode Cloud build runs, newest first, for a workflow (workflow_id) or a whole product (product_id or bundle_id). The API cannot filter by status server-side; status filters here page through recent runs client-side and stop after about 1,000 runs, so an empty filtered result means no match among those. Returns a summary per run; use get_build_run for the actions, issues and tests.',
    inputSchema: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: 'Workflow ID (from list_workflows). When set, product_id and bundle_id are ignored.' },
        product_id: { type: 'string', description: 'Xcode Cloud product ID (from list_ci_products), to list runs of every workflow.' },
        bundle_id: { type: 'string', description: 'App bundle ID, used to find the product when product_id is not given.' },
        status: {
          type: 'string',
          enum: ['SUCCEEDED', 'FAILED', 'ERRORED', 'CANCELED', 'SKIPPED', 'RUNNING', 'PENDING'],
          description: 'Keep only runs with this completion status or progress',
        },
        limit: { type: 'number', description: 'Runs to return (default 10, max 100)' },
      },
    },
    async run(client, args) {
      const workflowId = string(args, 'workflow_id')
      const path = workflowId
        ? `/v1/ciWorkflows/${segment(workflowId)}/buildRuns`
        : `/v1/ciProducts/${segment(await productIdFor(client, args))}/buildRuns`
      const limit = integer(args, 'limit', 10, 100)
      const status = string(args, 'status')
      const matches = (run: Resource) =>
        !status || run.attributes?.completionStatus === status || run.attributes?.executionProgress === status
      const document = await client.getAll(
        `${path}?${query({
          sort: '-number',
          limit: status ? 100 : limit,
          include: 'sourceBranchOrTag,workflow',
          'fields[ciBuildRuns]':
            'number,createdDate,startedDate,finishedDate,sourceCommit,isPullRequestBuild,issueCounts,executionProgress,completionStatus,startReason,cancelReason,sourceBranchOrTag,workflow',
          'fields[scmGitReferences]': 'name,kind',
          'fields[ciWorkflows]': 'name',
        })}`,
        (data) => data.filter(matches).length >= limit || data.length >= 1000,
      )
      return document.data
        .filter(matches)
        .slice(0, limit)
        .map((run) => buildRunSummary(run, document.included))
    },
  },
  {
    name: 'get_build_run',
    description:
      'Explain one Xcode Cloud build run: its actions with status, compiler errors and warnings (file:line), failing tests per device, and artifact download links (short-lived). Issues and tests are listed only for actions that did not succeed, and capped at 50 errors, 50 test-failure issues, 50 failing tests and 20 warnings of each kind, so a full list can be longer. Use this to answer "why did the build fail".',
    inputSchema: {
      type: 'object',
      properties: {
        build_run_id: { type: 'string', description: 'Build run ID (from list_build_runs)' },
        include_warnings: { type: 'boolean', description: 'Also list warnings and analyzer warnings (errors are always listed)' },
      },
      required: ['build_run_id'],
    },
    async run(client, args) {
      const id = requireString(args, 'build_run_id')
      const includeWarnings = args.include_warnings === true
      const run = await client.getOne(
        `/v1/ciBuildRuns/${segment(id)}?${query({ include: 'sourceBranchOrTag,workflow', 'fields[scmGitReferences]': 'name,kind', 'fields[ciWorkflows]': 'name' })}`,
      )
      const actions = await client.getAll(`/v1/ciBuildRuns/${segment(id)}/actions?${query({ limit: 200 })}`)
      const details = await Promise.all(
        actions.data.map(async (action) => {
          const a = action.attributes ?? {}
          const failed = a.completionStatus !== 'SUCCEEDED'
          const [issues, tests, artifacts] = await Promise.all([
            failed || includeWarnings
              ? client.getAll(`/v1/ciBuildActions/${segment(action.id)}/issues?${query({ limit: 200 })}`)
              : Promise.resolve({ data: [], included: [] }),
            failed && a.actionType === 'TEST'
              ? client.getAll(`/v1/ciBuildActions/${segment(action.id)}/testResults?${query({ limit: 200 })}`)
              : Promise.resolve({ data: [], included: [] }),
            client.getAll(`/v1/ciBuildActions/${segment(action.id)}/artifacts?${query({ limit: 200 })}`),
          ])
          const shown = (type: keyof typeof ISSUE_LIMIT) =>
            issues.data
              .filter((issue) => attr(issue, 'issueType') === type)
              .slice(0, ISSUE_LIMIT[type])
              .map((issue) => {
                const file = attr(issue, 'fileSource') as { path?: string; lineNumber?: number } | undefined
                const path = file?.path?.replace(/^file:\/\/\/Volumes\/workspace\/repository\//, '')
                const location = path ? `${path}${file?.lineNumber ? `:${file.lineNumber}` : ''} ` : ''
                return `${location}${attr(issue, 'message') ?? ''}`.trim()
              })
          const failingTests = tests.data
            .filter((test) => ['FAILURE', 'MIXED'].includes(String(attr(test, 'status'))))
            .slice(0, FAILING_TEST_LIMIT)
            .map((test) => {
              const destinations = (attr(test, 'destinationTestResults') as { deviceName?: string; osVersion?: string; status?: string }[] | undefined) ?? []
              return {
                test: `${attr(test, 'className') ?? ''}.${attr(test, 'name') ?? ''}`,
                status: attr(test, 'status'),
                message: attr(test, 'message'),
                failedOn: destinations
                  .filter((destination) => destination.status !== 'SUCCESS')
                  .map((destination) => `${destination.deviceName} ${destination.osVersion}`),
              }
            })
          return {
            id: action.id,
            name: a.name,
            type: a.actionType,
            status: a.completionStatus ?? a.executionProgress,
            requiredToPass: a.isRequiredToPass,
            issueCounts: a.issueCounts,
            note: cutNote([issues, tests, artifacts], 'issueCounts has the full totals; issues, tests or artifacts past the limit are not shown.'),
            errors: shown('ERROR'),
            testFailureIssues: shown('TEST_FAILURE'),
            warnings: includeWarnings ? [...shown('WARNING'), ...shown('ANALYZER_WARNING')] : undefined,
            failingTests,
            artifacts: artifacts.data.map((artifact) => ({
              type: attr(artifact, 'fileType'),
              name: attr(artifact, 'fileName'),
              size: attr(artifact, 'fileSize'),
              url: attr(artifact, 'downloadUrl'),
            })),
          }
        }),
      )
      const status = run.data.attributes?.completionStatus
      const neverStarted = details.length === 0 && run.data.attributes?.executionProgress === 'COMPLETE'
      const note =
        status === 'ERRORED'
          ? 'ERRORED means an Xcode Cloud infrastructure error, not a failure in the code.'
          : neverStarted
            ? 'The run ended before any action started, so the API has no issues or logs for it. The reason (for example a workflow configuration or source checkout problem) is only shown on the build page in App Store Connect or Xcode.'
            : undefined
      return {
        ...buildRunSummary(run.data, run.included),
        note: [note, cutNote([actions], 'Later actions are not shown.')].filter(Boolean).join(' '),
        actions: details,
      }
    },
  },
]

// Drops null, undefined, empty strings, empty arrays and empty objects so the
// output carries only what the API actually set. A workflow's raw `attributes`
// stay untouched: a PATCH built from them needs every field as stored.
export function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact).filter((entry) => !isEmpty(entry))
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, entry]) => [key, key === 'attributes' ? entry : compact(entry)] as const)
    return Object.fromEntries(entries.filter(([, entry]) => !isEmpty(entry)))
  }
  return value
}

function isEmpty(value: unknown) {
  if (value === null || value === undefined || value === '') return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return Object.keys(value).length === 0
  return false
}
