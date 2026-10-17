import { type PluginWorkspacePanelProps, usePaseo, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  type ArchivedLeftover,
  cleanArchivedWorktrees,
  deleteArchivedBranch,
  type LeftoverCleanup,
  repositoryWorktrees,
  type Worktree,
  type WorktreeCategory,
} from "../shared/worktrees";

const REFRESH_INTERVAL_MS = 10_000;
const SHORT_HEAD_LENGTH = 8;
const CATEGORIES: readonly { category: WorktreeCategory; title: string }[] = [
  { category: "main", title: "Main checkout" },
  { category: "paseo", title: "Paseo worktrees" },
  { category: "external", title: "Other tools" },
];

type Theme = PluginWorkspacePanelProps["theme"];

export function WorktreesPanel({ theme, layout, workspaceId, navigation }: PluginWorkspacePanelProps) {
  const cwd = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const projectId = useWorkspace(workspaceId, (workspace) => workspace.projectId);
  const paseo = usePaseo();
  const fetchWorktrees = useRpc(repositoryWorktrees);
  const cleanArchived = useRpc(cleanArchivedWorktrees);
  const deleteBranch = useRpc(deleteArchivedBranch);
  const styles = useMemo(() => makeStyles(theme, layout.compact), [theme, layout.compact]);
  const query = useQuery({
    queryKey: ["repository-worktrees", cwd],
    queryFn: () => fetchWorktrees({ cwd: cwd ?? "" }),
    enabled: cwd !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  // Only a folder without a workspace is created; everything else navigates to the one it has.
  const open = useMutation({
    mutationFn: async (path: string) =>
      (await paseo.workspaces.create({ source: { kind: "directory", path, projectId: projectId ?? undefined } })).id,
    onSuccess: (openedId) => navigation?.openWorkspace({ workspaceId: openedId }),
  });
  // Archiving deletes only folders Paseo created, so other worktrees can be closed and reopened later.
  const close = useMutation({
    mutationFn: (closingId: string) => paseo.workspaces.archive(closingId),
    onSuccess: () => query.refetch(),
  });
  const cleanup = useMutation({
    mutationFn: () => cleanArchived({ cwd: cwd ?? "" }),
    onSettled: () => query.refetch(),
  });
  const branchDeletion = useMutation({
    mutationFn: (leftoverId: string) => deleteBranch({ cwd: cwd ?? "", workspaceId: leftoverId }),
    onSettled: () => query.refetch(),
  });
  const goTo = (worktree: Worktree) =>
    worktree.workspaceId
      ? navigation?.openWorkspace({ workspaceId: worktree.workspaceId })
      : open.mutate(worktree.path);

  if (query.isPending) {
    return (
      <View style={styles.screen}>
        <Text style={styles.muted}>Loading worktrees…</Text>
      </View>
    );
  }
  if (query.isError) {
    return (
      <View style={styles.screen}>
        <Text style={styles.error}>Could not list worktrees: {String(query.error)}</Text>
      </View>
    );
  }

  const { worktrees, leftovers } = query.data;
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.screen}>
      <Text style={styles.summary} accessibilityRole="header">
        {worktrees.length === 0 ? "Not a git repository" : countLabel(worktrees.length, "worktree")}
      </Text>
      <Text style={styles.muted}>
        Every checkout of this repository. Go to switches to its Paseo workspace; a folder without one is added to this
        project as it is, without creating a new worktree.
      </Text>
      {open.isError ? <Text style={styles.error}>Could not open the worktree: {String(open.error)}</Text> : null}
      {close.isError ? <Text style={styles.error}>Could not close the workspace: {String(close.error)}</Text> : null}
      {CATEGORIES.map(({ category, title }) => {
        const members = worktrees.filter((worktree) => worktree.category === category);
        if (members.length === 0) {
          return null;
        }
        return (
          <View key={category} style={styles.group}>
            <Text style={styles.groupTitle} accessibilityRole="header">
              {title} · {members.length}
            </Text>
            <View style={styles.section}>
              {members.map((worktree) => (
                <WorktreeRow
                  key={worktree.path}
                  worktree={worktree}
                  isOpening={open.isPending && open.variables === worktree.path}
                  canNavigate={navigation !== undefined}
                  onPress={() => goTo(worktree)}
                  isClosing={close.isPending && close.variables === worktree.workspaceId}
                  onClose={
                    worktree.workspaceId && worktree.category !== "paseo" && !worktree.isCurrent
                      ? () => worktree.workspaceId && close.mutate(worktree.workspaceId)
                      : undefined
                  }
                  styles={styles}
                />
              ))}
            </View>
          </View>
        );
      })}
      {leftovers.length > 0 || cleanup.data || cleanup.isError || branchDeletion.data || branchDeletion.isError ? (
        <ArchivedLeftovers
          leftovers={leftovers}
          isCleaning={cleanup.isPending}
          onClean={() => cleanup.mutate()}
          results={cleanup.data?.results ?? null}
          error={cleanup.isError ? String(cleanup.error) : null}
          deletingId={branchDeletion.isPending ? (branchDeletion.variables ?? null) : null}
          onDeleteBranch={(leftoverId) => branchDeletion.mutate(leftoverId)}
          deletion={branchDeletion.data ?? null}
          deletionError={branchDeletion.isError ? String(branchDeletion.error) : null}
          styles={styles}
        />
      ) : null}
    </ScrollView>
  );
}

function WorktreeRow({
  worktree,
  isOpening,
  canNavigate,
  onPress,
  isClosing,
  onClose,
  styles,
}: {
  worktree: Worktree;
  isOpening: boolean;
  canNavigate: boolean;
  onPress: () => void;
  isClosing: boolean;
  /** Absent for Paseo's own worktrees, whose folder archiving would delete. */
  onClose?: () => void;
  styles: Styles;
}) {
  const [confirmingClose, setConfirmingClose] = useState(false);
  const name = worktree.branch ?? `detached at ${worktree.head?.slice(0, SHORT_HEAD_LENGTH) ?? "unknown"}`;
  const action = worktree.isCurrent
    ? "This workspace"
    : isOpening
      ? "Opening…"
      : worktree.workspaceId
        ? "Go to"
        : "Open";
  const disabled = worktree.isCurrent || isOpening || !canNavigate;
  const tags = [worktree.tool, worktree.locked ? "locked" : null].filter(Boolean).join(" · ");
  return (
    <View style={styles.rowContainer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${worktree.path}${tags ? `, ${tags}` : ""}, ${action}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={styles.row}
      >
        <View style={styles.rowText}>
          <Text style={styles.branch} numberOfLines={1}>
            {name}
            {tags ? <Text style={styles.muted}> · {tags}</Text> : null}
          </Text>
          <Text style={styles.muted} numberOfLines={1} ellipsizeMode="head">
            {worktree.path}
          </Text>
        </View>
        <Text style={disabled ? styles.muted : styles.action}>{action}</Text>
      </Pressable>
      {onClose ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            confirmingClose ? `Confirm closing ${name}; the folder is kept` : `Close the workspace for ${name}`
          }
          disabled={isClosing}
          onPress={() => (confirmingClose ? onClose() : setConfirmingClose(true))}
          style={styles.closeButton}
        >
          <Text style={confirmingClose ? styles.danger : styles.muted}>
            {isClosing ? "Closing…" : confirmingClose ? "Confirm close" : "Close"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ArchivedLeftovers({
  leftovers,
  isCleaning,
  onClean,
  results,
  error,
  deletingId,
  onDeleteBranch,
  deletion,
  deletionError,
  styles,
}: {
  leftovers: ArchivedLeftover[];
  isCleaning: boolean;
  onClean: () => void;
  /** The outcome of the last clean-up, kept on screen so items git refused to remove are explained. */
  results: LeftoverCleanup[] | null;
  error: string | null;
  /** The archived workspace whose branch is being force-deleted. */
  deletingId: string | null;
  onDeleteBranch: (leftoverId: string) => void;
  /** The outcome of the last force-delete. */
  deletion: LeftoverCleanup | null;
  deletionError: string | null;
  styles: Styles;
}) {
  const [confirming, setConfirming] = useState(false);
  const cleaned = results?.filter((result) => result.error === null).length ?? 0;
  // A kept item stops being explained once it is gone, for example after its branch was force-deleted.
  const remaining = new Set(leftovers.map((leftover) => leftover.workspaceId));
  const kept = [...(results ?? []), ...(deletion ? [deletion] : [])].filter(
    (result) => result.error !== null && remaining.has(result.workspaceId),
  );
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Text style={[styles.groupTitle, styles.groupHeaderTitle]} accessibilityRole="header">
          Archived workspaces · {leftovers.length}
        </Text>
        {leftovers.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              confirming
                ? `Confirm deleting the folders and merged branches of ${countLabel(leftovers.length, "archived workspace")}`
                : "Clean up archived workspaces"
            }
            disabled={isCleaning}
            onPress={() => {
              if (confirming) {
                setConfirming(false);
                onClean();
              } else {
                setConfirming(true);
              }
            }}
          >
            <Text style={confirming ? styles.danger : styles.action}>
              {isCleaning ? "Cleaning up…" : confirming ? "Confirm clean up" : "Clean up"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.muted}>
        Paseo worktrees whose workspace was archived but whose folder or branch is still here; a leftover folder is also listed above. Clean up deletes the
        folders and the branches. A folder with uncommitted changes, or a branch with commits that are not merged or
        pushed, is kept. Delete branch removes a kept branch that no worktree uses, along with any commits that are on
        no other branch.
      </Text>
      {error ? <Text style={styles.error}>Could not clean up: {error}</Text> : null}
      {results && results.length > 0 ? (
        <Text style={styles.muted}>Cleaned up {countLabel(cleaned, "archived workspace")}.</Text>
      ) : null}
      {deletionError ? <Text style={styles.error}>Could not delete the branch: {deletionError}</Text> : null}
      {deletion?.deletedBranch ? <Text style={styles.muted}>Deleted branch {deletion.deletedBranch}.</Text> : null}
      {kept.map((result) => (
        <Text key={result.workspaceId} style={styles.error}>
          {result.name}: {result.error}
        </Text>
      ))}
      {leftovers.length > 0 ? (
        <View style={styles.section}>
          {leftovers.map((leftover) => (
            <LeftoverRow
              key={leftover.path}
              leftover={leftover}
              isDeleting={deletingId === leftover.workspaceId}
              // A leftover folder still holds the branch, so Clean up has to remove it first.
              onDeleteBranch={
                leftover.branch && !leftover.folderExists ? () => onDeleteBranch(leftover.workspaceId) : undefined
              }
              styles={styles}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function LeftoverRow({
  leftover,
  isDeleting,
  onDeleteBranch,
  styles,
}: {
  leftover: ArchivedLeftover;
  isDeleting: boolean;
  onDeleteBranch?: () => void;
  styles: Styles;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const items = [leftover.folderExists ? "folder" : null, leftover.branch ? `branch ${leftover.branch}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={styles.rowContainer}>
      <View style={styles.row} accessible accessibilityLabel={`${leftover.name}, ${items}`}>
        <View style={styles.rowText}>
          <Text style={styles.branch} numberOfLines={1}>
            {leftover.name}
            <Text style={styles.muted}> · {items}</Text>
          </Text>
          <Text style={styles.muted} numberOfLines={1} ellipsizeMode="head">
            {leftover.path}
          </Text>
        </View>
      </View>
      {onDeleteBranch ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            confirmingDelete
              ? `Confirm deleting branch ${leftover.branch}, including commits that are on no other branch`
              : `Delete branch ${leftover.branch}`
          }
          disabled={isDeleting}
          onPress={() => (confirmingDelete ? onDeleteBranch() : setConfirmingDelete(true))}
          style={styles.closeButton}
        >
          <Text style={confirmingDelete ? styles.danger : styles.muted}>
            {isDeleting ? "Deleting…" : confirmingDelete ? "Confirm delete" : "Delete branch"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

type Styles = ReturnType<typeof makeStyles>;

function makeStyles(theme: Theme, compact: boolean) {
  const { colors } = theme;
  return {
    scroll: { flex: 1, backgroundColor: colors.surface0 },
    screen: { padding: compact ? 16 : 24, gap: compact ? 12 : 16, backgroundColor: colors.surface0 },
    summary: { color: colors.foreground, fontSize: compact ? 17 : 19, fontWeight: "600" as const },
    group: { gap: 6 },
    groupTitle: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "600" as const },
    groupHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: 12 },
    groupHeaderTitle: { flex: 1 },
    section: {
      padding: compact ? 4 : 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    rowContainer: { flexDirection: "row" as const, alignItems: "center" as const },
    closeButton: { paddingVertical: 10, paddingHorizontal: compact ? 8 : 12 },
    danger: { color: colors.statusDanger, fontSize: 13, fontWeight: "600" as const },
    row: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: compact ? 8 : 12,
    },
    rowText: { flex: 1, gap: 2 },
    branch: { color: colors.foreground, fontSize: 14, fontWeight: "500" as const },
    action: { color: colors.accent, fontSize: 14, fontWeight: "600" as const },
    muted: { color: colors.foregroundMuted, fontSize: 13 },
    error: { color: colors.statusDanger, fontSize: 14 },
  };
}
