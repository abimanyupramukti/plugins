import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ProgressPanel } from "./client/progress-panel";

export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "progress",
    title: "Progress",
    icon: "ListChecks",
    context: "workspace",
    Component: ProgressPanel,
  });
  client.addCommandCenterItem({
    id: "open-progress",
    title: "Open workspace progress",
    icon: "ListChecks",
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("progress");
    },
  });
  return () => {};
}
