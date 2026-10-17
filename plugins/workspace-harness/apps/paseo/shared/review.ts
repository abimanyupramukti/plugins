import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const diffLineSchema = z.object({
  oldLineNumber: z.number().nullable(),
  newLineNumber: z.number().nullable(),
  type: z.enum(["context", "add", "remove"]),
  content: z.string(),
});

/** One comment in Paseo's `application/paseo-review` attachment, as its Diff tab sends it. */
export const reviewCommentSchema = z.object({
  filePath: z.string(),
  side: z.enum(["old", "new"]),
  lineNumber: z.number(),
  body: z.string(),
  context: z.object({
    hunkHeader: z.string(),
    targetLine: diffLineSchema,
    lines: z.array(diffLineSchema),
  }),
});

export const sendReview = defineRpc({
  name: "review.send",
  input: z.object({
    agentId: z.string(),
    text: z.string(),
    cwd: z.string(),
    /** One review attachment per diff mode, e.g. committed against the base and uncommitted. */
    reviews: z
      .array(
        z.object({
          mode: z.enum(["uncommitted", "base"]),
          baseRef: z.string().nullable(),
          comments: z.array(reviewCommentSchema).min(1),
        }),
      )
      .min(1),
  }),
  output: z.object({ queued: z.boolean() }),
});

export type DiffLine = z.infer<typeof diffLineSchema>;
export type ReviewComment = z.infer<typeof reviewCommentSchema>;
