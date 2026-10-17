import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** `all` is the branch against its base plus uncommitted work; `latest` is the last agent turn. */
export const changeScopeSchema = z.enum(["all", "latest"]);

export const changedFileSchema = z.object({
  path: z.string(),
  oldPath: z.string().nullable(),
  status: z.string(),
  additions: z.number().nullable(),
  deletions: z.number().nullable(),
  patch: z.array(z.string()),
  /** Syntax tokens per patch line as `[text, style]`, without the diff marker; null when the language is unknown. */
  highlights: z.array(z.array(z.tuple([z.string(), z.string().nullable()])).nullable()).nullable(),
  truncated: z.boolean(),
});

/** `committed` and `uncommitted` split "all"; `turn` is the latest turn's single section. */
export const changeSectionSchema = z.object({
  id: z.enum(["committed", "uncommitted", "turn"]),
  title: z.string(),
  files: z.array(changedFileSchema),
});

export const workspaceChanges = defineRpc({
  name: "changes.get",
  input: z.object({ cwd: z.string(), scope: changeScopeSchema }),
  output: z.object({
    description: z.string(),
    /** The ref "all" compares against; null for the latest turn. */
    baseRef: z.string().nullable(),
    sections: z.array(changeSectionSchema),
  }),
});

export type ChangeScope = z.infer<typeof changeScopeSchema>;
export type ChangedFile = z.infer<typeof changedFileSchema>;
export type ChangeSection = z.infer<typeof changeSectionSchema>;
