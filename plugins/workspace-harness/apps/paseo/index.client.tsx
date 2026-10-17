import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ProgressPanel } from "./client/progress-panel";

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
  return () => {};
}
