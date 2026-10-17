import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AppearanceSettings } from "./client/appearance-settings";
import { ChangesPanel } from "./client/changes-panel";
import { addLongMessageCollapsing } from "./client/long-message";
import { ProgressPanel } from "./client/progress-panel";
import { WorktreesPanel } from "./client/worktrees-panel";

export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "progress",
    title: "Agent progress",
    icon: "ListChecks",
    context: "workspace",
    Component: ProgressPanel,
  });
  client.addCommandCenterItem({
    id: "open-progress",
    title: "Open agent progress",
    icon: "ListChecks",
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("progress");
    },
  });
  client.addWorkspacePanel({
    id: "worktrees",
    title: "Repo worktrees",
    icon: "GitFork",
    context: "workspace",
    Component: WorktreesPanel,
  });
  client.addCommandCenterItem({
    id: "open-worktrees",
    title: "Open repo worktrees",
    icon: "GitFork",
    keywords: ["worktree", "conductor", "supacode", "checkout"],
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("worktrees");
    },
  });
  client.addWorkspacePanel({
    id: "changes",
    title: "Turn changes",
    icon: "GitCompare",
    context: "workspace",
    Component: ChangesPanel,
  });
  client.addCommandCenterItem({
    id: "open-changes",
    title: "Open turn changes",
    icon: "GitCompare",
    keywords: ["diff", "changes", "turn", "review"],
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("changes");
    },
  });
  client.addSettingsScreen({
    id: "appearance",
    title: "Appearance",
    icon: "Type",
    Component: AppearanceSettings,
  });
  return addLongMessageCollapsing(client);
}
