import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { sendReview } from "../shared/review";

type PaseoApi = PluginHandlerContext["paseo"];

const MAX_QUEUE_MS = 6 * 60 * 60_000;

/**
 * Sends review comments to an agent as Paseo's review attachment. A running agent finishes its
 * turn first: the daemon waits in the background, so closing the tab doesn't drop the review.
 */
export async function deliverReview(paseo: PaseoApi, input: RpcInput<typeof sendReview>): Promise<{ queued: boolean }> {
  const agent = paseo.agents.ref(input.agentId);
  await agent.refresh();
  const send = () =>
    agent.send(input.text, {
      attachments: input.reviews.map((review) => ({
        type: "review" as const,
        mimeType: "application/paseo-review" as const,
        cwd: input.cwd,
        ...review,
      })),
    });
  if (agent.current()?.status !== "running") {
    await send();
    return { queued: false };
  }
  void waitForTurnEnd(agent)
    .then((ended) => (ended ? send() : console.error(`[workspace-harness] gave up queuing a review for agent ${input.agentId}`)))
    .catch((error: unknown) => console.error(`[workspace-harness] queued review for agent ${input.agentId} failed`, error));
  return { queued: true };
}

/** A permission prompt pauses the turn without ending it, so waiting continues past one. */
async function waitForTurnEnd(agent: ReturnType<PaseoApi["agents"]["ref"]>): Promise<boolean> {
  const deadline = Date.now() + MAX_QUEUE_MS;
  while (Date.now() < deadline) {
    const { status } = await agent.waitForFinish(deadline - Date.now());
    if (status === "idle" || status === "error") {
      return true;
    }
  }
  return false;
}
