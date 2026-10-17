import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** `main` is the repository's own checkout; `external` covers tools such as Conductor and Supacode. */
export const worktreeCategorySchema = z.enum(["main", "paseo", "external"]);

/** A checkout from `git worktree list`, whichever tool created it. */
export const worktreeSchema = z.object({
  path: z.string(),
  branch: z.string().nullable(),
  head: z.string().nullable(),
  locked: z.boolean(),
  isCurrent: z.boolean(),
  category: worktreeCategorySchema,
  /** The tool an external worktree's path points to, such as "Conductor". */
  tool: z.string().nullable(),
  /** The active Paseo workspace for this folder, in any project. */
  workspaceId: z.string().nullable(),
});

/** What an archived Paseo worktree of this repository left behind: its folder, its branch, or both. */
export const archivedLeftoverSchema = z.object({
  workspaceId: z.string(),
  name: z.string(),
  path: z.string(),
  /** Set while the folder is still on disk. */
  folderExists: z.boolean(),
  /** The local branch the worktree was on, while it still exists and no other worktree has it checked out. */
  branch: z.string().nullable(),
});

export const repositoryWorktrees = defineRpc({
  name: "worktrees.list",
  input: z.object({ cwd: z.string() }),
  output: z.object({ worktrees: z.array(worktreeSchema), leftovers: z.array(archivedLeftoverSchema) }),
});

/** The outcome for one leftover; `error` explains whatever was kept. */
export const leftoverCleanupSchema = z.object({
  workspaceId: z.string(),
  name: z.string(),
  removedFolder: z.boolean(),
  deletedBranch: z.string().nullable(),
  error: z.string().nullable(),
});

export const cleanArchivedWorktrees = defineRpc({
  name: "worktrees.clean-archived",
  input: z.object({ cwd: z.string() }),
  output: z.object({ results: z.array(leftoverCleanupSchema) }),
});

/** Force-deletes the branch of one archived workspace whose folder is gone, merged or not. */
export const deleteArchivedBranch = defineRpc({
  name: "worktrees.delete-archived-branch",
  input: z.object({ cwd: z.string(), workspaceId: z.string() }),
  output: leftoverCleanupSchema,
});

export type Worktree = z.infer<typeof worktreeSchema>;
export type WorktreeCategory = z.infer<typeof worktreeCategorySchema>;
export type ArchivedLeftover = z.infer<typeof archivedLeftoverSchema>;
export type LeftoverCleanup = z.infer<typeof leftoverCleanupSchema>;
