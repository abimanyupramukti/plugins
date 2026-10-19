import { type PluginWorkspacePanelProps, usePaseo, useRpc, useSettings, useWorkspace } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  appearance,
  codeLineHeight,
  DEFAULT_CODE_FONT_SIZE,
  DEFAULT_MONO_FONT_STACK,
} from "../shared/appearance";
import { type ChangedFile, type ChangeScope, type ChangeSection, workspaceChanges } from "../shared/changes";
import { type DiffLine, type ReviewComment, sendReview } from "../shared/review";
import { DARK_SYNTAX_COLORS, LIGHT_SYNTAX_COLORS } from "../shared/syntax-colors";

const REFRESH_INTERVAL_MS = 5_000;
const AGENT_PAGE_SIZE = 200;
const CONTEXT_LINES = 3;
const DEFAULT_REVIEW_TEXT = "Please address these review comments.";
const SCOPES: readonly { scope: ChangeScope; label: string }[] = [
  { scope: "all", label: "All changes" },
  { scope: "latest", label: "Latest turn" },
];
/** Narrows "All changes" to one of its sections. */
const FILTERS: readonly { filter: SectionFilter; label: string }[] = [
  { filter: "all", label: "All" },
  { filter: "committed", label: "Committed" },
  { filter: "uncommitted", label: "Uncommitted" },
];
const STATUS_LABELS: Record<string, string> = {
  A: "Added",
  C: "Copied",
  D: "Deleted",
  M: "Modified",
  R: "Renamed",
  T: "Type changed",
};
/** The Diff tab's row tints: additions at 15% and deletions at 10% of their status colour. */
const ADDITION_TINT = 0.15;
const DELETION_TINT = 0.1;
const FILE_HEADER_HEIGHT = 30;
const HOVER_TINT = 0.12;
const SEARCH_TINT = 0.4;
/** How far above the current match the panel scrolls to, so the lines just before it stay visible. */
const REVEAL_OFFSET = 80;
/**
 * Marks code text the way Paseo marks its own code views. With a custom interface font, Paseo forces that font on
 * every element without `data-pmono`, which would override the Code font. React Native Web renders `dataSet` as
 * `data-*` attributes; native platforms ignore it.
 */
const CODE_SURFACE = { dataSet: { pmono: "" } } as object;

type Theme = PluginWorkspacePanelProps["theme"];
type SectionId = ChangeSection["id"];
type SectionFilter = "all" | "committed" | "uncommitted";
/** A comment and the diff it was left on, which decides the review mode it is sent with. */
interface Draft {
  section: SectionId;
  comment: ReviewComment;
}
type Drafts = Record<ChangeScope, Draft[]>;

/** A rendered patch row; diff lines carry their numbers and the hunk they belong to. */
type PatchRow =
  | { kind: "meta"; text: string }
  | { kind: "hunk"; text: string }
  | { kind: "line"; line: DiffLine; hunkHeader: string; hunkLines: DiffLine[]; indexInHunk: number };
type LineRow = Extract<PatchRow, { kind: "line" }>;
/** One search hit: an occurrence on a diff row, or a file whose path matches when `row` is null. */
interface SearchMatch {
  section: SectionId;
  file: string;
  row: number | null;
  occurrence: number;
}

export function ChangesPanel({ theme, layout, workspaceId }: PluginWorkspacePanelProps) {
  const cwd = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const [scope, setScope] = useState<ChangeScope>("all");
  const [filter, setFilter] = useState<SectionFilter>("all");
  const [drafts, setDrafts] = useState<Drafts>({ all: [], latest: [] });
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const needle = search.trim().toLowerCase();
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const fetchChanges = useRpc(workspaceChanges);
  const settings = useSettings(appearance);
  const codeFont = settings.status === "ready" ? settings.values : null;
  const fontFamily = codeFont?.codeFontFamily ?? "";
  const fontSize = codeFont?.codeFontSize ?? DEFAULT_CODE_FONT_SIZE;
  const styles = useMemo(
    () => makeStyles(theme, layout.compact, { fontFamily, fontSize }),
    [theme, layout.compact, fontFamily, fontSize],
  );
  const query = useQuery({
    queryKey: ["workspace-changes", cwd, scope],
    queryFn: () => fetchChanges({ cwd: cwd ?? "", scope }),
    enabled: cwd !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const scopeDrafts = drafts[scope];
  const updateScopeDrafts = (update: (current: Draft[]) => Draft[]) =>
    setDrafts((current) => ({ ...current, [scope]: update(current[scope]) }));
  const sections = useMemo(
    () => query.data?.sections.filter((section) => scope !== "all" || filter === "all" || section.id === filter) ?? [],
    [query.data, scope, filter],
  );
  const allFiles = sections.flatMap((section) => section.files);
  const matchingSections = useMemo(
    () => sections.map((section) => ({ ...section, files: section.files.filter((file) => fileMatches(file, needle)) })),
    [sections, needle],
  );
  const matchingFiles = matchingSections.flatMap((section) => section.files);
  const matches = useMemo(() => findMatches(matchingSections, needle), [matchingSections, needle]);
  const current = matches.length > 0 ? Math.min(activeIndex, matches.length - 1) : -1;
  const activeMatch = current === -1 ? null : matches[current];
  const changeSearch = (text: string) => {
    setSearch(text);
    setActiveIndex(0);
  };
  const step = (delta: number) =>
    setActiveIndex(matches.length === 0 ? 0 : (current + delta + matches.length) % matches.length);
  const reveal = useCallback((node: View) => {
    const content = contentRef.current;
    if (content) {
      node.measureLayout(content, (_x, y) =>
        scrollRef.current?.scrollTo({ y: Math.max(0, y - REVEAL_OFFSET), animated: true }),
      );
    }
  }, []);

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <View style={styles.selectors}>
          <View style={styles.segments} accessibilityRole="tablist">
            {SCOPES.map((option) => {
              const selected = option.scope === scope;
              const count = drafts[option.scope].length;
              return (
                <Pressable
                  key={option.scope}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setScope(option.scope);
                    setActiveIndex(0);
                  }}
                  style={[styles.segment, selected ? styles.segmentSelected : null]}
                >
                  <Text style={selected ? styles.segmentTextSelected : styles.segmentText}>
                    {option.label}
                    {count > 0 ? ` · ${count}` : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {scope === "all" ? (
            <View style={styles.segments} accessibilityRole="tablist">
              {FILTERS.map((option) => {
                const selected = option.filter === filter;
                return (
                  <Pressable
                    key={option.filter}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setFilter(option.filter);
                      setActiveIndex(0);
                    }}
                    style={[styles.segment, selected ? styles.filterSelected : null]}
                  >
                    <Text style={selected ? styles.filterTextSelected : styles.segmentText}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
        <View style={styles.searchRow}>
          <TextInput
            value={search}
            onChangeText={changeSearch}
            // Enter moves to the next match. On web the key handler takes Enter, so Shift+Enter can go back, and
            // Escape clears; native keyboards only submit.
            onSubmitEditing={Platform.OS === "web" ? undefined : () => step(1)}
            onKeyPress={(event) => {
              const { key, shiftKey } = event.nativeEvent as { key: string; shiftKey?: boolean };
              if (Platform.OS === "web" && key === "Enter") {
                event.preventDefault();
                step(shiftKey ? -1 : 1);
              } else if (key === "Escape") {
                changeSearch("");
              }
            }}
            blurOnSubmit={false}
            returnKeyType="search"
            placeholder="Search files and changes"
            placeholderTextColor={theme.colors.foregroundMuted}
            accessibilityLabel="Search files and changes"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, styles.searchInput]}
          />
          {needle ? (
            <>
              <Text {...CODE_SURFACE} style={styles.matchCount} accessibilityLiveRegion="polite">
                {matches.length === 0 ? "No results" : `${current + 1} of ${matches.length}`}
              </Text>
              {[
                { delta: -1, glyph: "↑", label: "Previous match" },
                { delta: 1, glyph: "↓", label: "Next match" },
              ].map((option) => (
                <Pressable
                  key={option.delta}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  disabled={matches.length === 0}
                  onPress={() => step(option.delta)}
                  style={[styles.stepButton, matches.length === 0 ? styles.sendButtonDisabled : null]}
                >
                  <Text style={styles.stepGlyph}>{option.glyph}</Text>
                </Pressable>
              ))}
            </>
          ) : null}
          {search ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => changeSearch("")}>
              <Text style={styles.secondaryAction}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
        {query.data ? (
          <Text style={styles.muted} numberOfLines={1}>
            {query.data.description} · {summaryLine(allFiles)}
            {needle ? ` · ${matchingFiles.length} matching` : ""}
          </Text>
        ) : null}
      </View>
      <ScrollView ref={scrollRef} style={styles.scroll}>
        <View ref={contentRef}>
          {query.isPending ? (
            <Text style={[styles.muted, styles.notice]}>Loading changes…</Text>
          ) : query.isError ? (
            <Text style={[styles.error, styles.notice]}>Could not load changes: {String(query.error)}</Text>
          ) : allFiles.length === 0 ? (
            <Text style={[styles.muted, styles.notice]}>No changes</Text>
          ) : matchingFiles.length === 0 ? (
            <Text style={[styles.muted, styles.notice]}>No files match “{search.trim()}”</Text>
          ) : (
            matchingSections.map((section) =>
              section.files.length === 0 ? null : (
                <View key={section.id}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    {section.title} · {summaryLine(section.files)}
                  </Text>
                  {section.files.map((file) => (
                    <FileSection
                      key={fileKey(file)}
                      file={file}
                      needle={needle}
                      activeMatch={
                        activeMatch?.section === section.id && activeMatch.file === fileKey(file) ? activeMatch : null
                      }
                      onReveal={reveal}
                      comments={scopeDrafts
                        .filter((draft) => draft.section === section.id && draft.comment.filePath === file.path)
                        .map((draft) => draft.comment)}
                      onSave={(comment) =>
                        updateScopeDrafts((current) => [
                          ...current.filter((other) => !sameDraft(other, section.id, comment)),
                          { section: section.id, comment },
                        ])
                      }
                      onRemove={(comment) =>
                        updateScopeDrafts((current) =>
                          current.filter((other) => !sameDraft(other, section.id, comment)),
                        )
                      }
                      styles={styles}
                      theme={theme}
                    />
                  ))}
                </View>
              ),
            )
          )}
        </View>
      </ScrollView>
      {scopeDrafts.length > 0 && cwd !== null && query.data ? (
        <SendBar
          workspaceId={workspaceId}
          cwd={cwd}
          baseRef={query.data.baseRef}
          drafts={scopeDrafts}
          onSent={() => updateScopeDrafts(() => [])}
          styles={styles}
          theme={theme}
        />
      ) : null}
    </View>
  );
}

function FileSection({
  file,
  needle,
  activeMatch,
  onReveal,
  comments,
  onSave,
  onRemove,
  styles,
  theme,
}: {
  file: ChangedFile;
  /** The lowercased search text; its matches are marked in the code. */
  needle: string;
  /** The current search match when it is in this file; the file opens and scrolls it into view. */
  activeMatch: SearchMatch | null;
  onReveal: (node: View) => void;
  comments: ReviewComment[];
  onSave: (comment: ReviewComment) => void;
  onRemove: (comment: ReviewComment) => void;
  styles: Styles;
  theme: Theme;
}) {
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState<{ row: number; draft: string } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const syntax = useMemo(() => syntaxColorsFor(theme), [theme]);
  const rows = useMemo(() => parsePatch(file.patch), [file.patch]);
  const status = STATUS_LABELS[file.status] ?? file.status;
  const { name, directory } = splitPath(file.path);
  const activeRef = useRef<View>(null);
  const activeKey = activeMatch ? `${activeMatch.row}:${activeMatch.occurrence}` : null;

  useEffect(() => {
    if (activeKey !== null) {
      setExpanded(true);
    }
  }, [activeKey]);
  // Runs again once the file has opened, when the active row has rendered.
  useEffect(() => {
    if (activeKey !== null && activeRef.current) {
      onReveal(activeRef.current);
    }
  }, [activeKey, expanded, onReveal]);

  const commentFor = (row: LineRow) => comments.find((comment) => sameLine(comment, toComment(file.path, row, "")));
  const startEditing = (index: number, row: LineRow) => setEditing({ row: index, draft: commentFor(row)?.body ?? "" });
  const save = (row: LineRow, body: string) => {
    if (body.trim()) {
      onSave(toComment(file.path, row, body.trim()));
    }
    setEditing(null);
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${file.path}, ${status}, ${countsLabel(file)}${comments.length > 0 ? `, ${comments.length} comments` : ""}`}
        onPress={() => setExpanded((value) => !value)}
        ref={activeMatch?.row === null ? activeRef : undefined}
        style={[styles.fileHeader, activeMatch?.row === null ? styles.activeFileHeader : null]}
      >
        <Text style={styles.chevron}>{expanded ? "▾" : "▸"}</Text>
        <Text style={styles.fileName} numberOfLines={1}>
          {renderMarked(name, needle, styles)}
          {file.oldPath ? <Text style={styles.directory}> ← {renderMarked(file.oldPath, needle, styles)}</Text> : null}
        </Text>
        <Text style={styles.directory} numberOfLines={1} ellipsizeMode="head">
          {renderMarked(directory, needle, styles)}
        </Text>
        <View style={styles.headerSpacer} />
        {comments.length > 0 ? <Text style={styles.commentCount}>💬 {comments.length}</Text> : null}
        {file.additions === null ? (
          <Text style={styles.directory}>binary</Text>
        ) : (
          <Text {...CODE_SURFACE} style={styles.counts}>
            <Text style={styles.added}>+{file.additions}</Text> <Text style={styles.removed}>-{file.deletions}</Text>
          </Text>
        )}
        <Text {...CODE_SURFACE} style={[styles.statusBadge, { color: statusColor(file.status, theme) }]}>{file.status}</Text>
      </Pressable>
      {expanded ? (
        <ScrollView horizontal style={styles.body} contentContainerStyle={styles.bodyContent}>
          <View style={styles.bodyColumn}>
            {rows.map((row, index) => {
              if (row.kind !== "line") {
                return row.kind === "hunk" ? (
                  <Text key={index} {...CODE_SURFACE} style={styles.hunk} numberOfLines={1}>
                    {row.text}
                  </Text>
                ) : null;
              }
              const comment = commentFor(row);
              const isEditing = editing?.row === index;
              const isActiveRow = activeMatch?.row === index;
              return (
                <View key={index} ref={isActiveRow ? activeRef : undefined}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Comment on line ${lineNumber(row.line)}`}
                    onPress={() => startEditing(index, row)}
                    onHoverIn={() => setHovered(index)}
                    onHoverOut={() => setHovered((current) => (current === index ? null : current))}
                    style={[
                      styles.lineRow,
                      lineBackground(row.line, styles),
                      hovered === index ? styles.hoveredRow : null,
                    ]}
                  >
                    <View {...CODE_SURFACE} style={styles.gutter}>
                      {hovered === index ? (
                        <View style={styles.addCommentButton}>
                          <Text style={styles.addCommentGlyph}>+</Text>
                        </View>
                      ) : (
                        <Text style={[styles.gutterText, { color: lineNumberColor(row.line, theme) }]}>
                          {lineNumber(row.line)}
                        </Text>
                      )}
                    </View>
                    <Text {...CODE_SURFACE} style={styles.code}>
                      {markMatches(file.highlights?.[index] ?? [[row.line.content, null]], needle).map(
                        ([text, style, match], tokenIndex) => (
                          <Text
                            key={tokenIndex}
                            style={[
                              tokenColor(style, syntax),
                              match === null
                                ? null
                                : isActiveRow && match === activeMatch.occurrence
                                  ? styles.activeSearchMatch
                                  : styles.searchMatch,
                            ]}
                          >
                            {text}
                          </Text>
                        ),
                      )}
                      {row.line.content ? null : " "}
                    </Text>
                  </Pressable>
                  {isEditing ? (
                    <View style={styles.commentBox}>
                      <TextInput
                        autoFocus
                        multiline
                        value={editing.draft}
                        onChangeText={(draft) => setEditing({ row: index, draft })}
                        placeholder="Leave a comment for the agent"
                        placeholderTextColor={theme.colors.foregroundMuted}
                        style={styles.input}
                      />
                      <View style={styles.commentActions}>
                        <Pressable accessibilityRole="button" onPress={() => setEditing(null)}>
                          <Text style={styles.secondaryAction}>Cancel</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" onPress={() => save(row, editing.draft)}>
                          <Text style={styles.action}>Save comment</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : comment ? (
                    <View style={styles.commentBox}>
                      <Text style={styles.commentText}>{comment.body}</Text>
                      <View style={styles.commentActions}>
                        <Pressable accessibilityRole="button" onPress={() => onRemove(comment)}>
                          <Text style={styles.secondaryAction}>Delete</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" onPress={() => startEditing(index, row)}>
                          <Text style={styles.action}>Edit</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
            {file.additions === null ? <Text style={[styles.muted, styles.notice]}>Binary file</Text> : null}
            {file.truncated ? <Text style={[styles.muted, styles.notice]}>Diff truncated</Text> : null}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

function SendBar({
  workspaceId,
  cwd,
  baseRef,
  drafts,
  onSent,
  styles,
  theme,
}: {
  workspaceId: string;
  cwd: string;
  baseRef: string | null;
  drafts: Draft[];
  onSent: () => void;
  styles: Styles;
  theme: Theme;
}) {
  const paseo = usePaseo();
  const toast = useToast();
  const send = useRpc(sendReview);
  const [chosenAgentId, setChosenAgentId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const agents = useQuery({
    queryKey: ["workspace-agents", workspaceId],
    queryFn: async () => {
      const { entries } = await paseo.agents.list({ page: { limit: AGENT_PAGE_SIZE } });
      return entries
        .map(({ agent }) => agent)
        .filter((agent) => agent.workspaceId === workspaceId && !agent.archivedAt)
        .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    },
  });
  const agentId = chosenAgentId ?? agents.data?.[0]?.id ?? null;
  const mutation = useMutation({
    mutationFn: (target: string) =>
      send({ agentId: target, text: message.trim() || DEFAULT_REVIEW_TEXT, cwd, reviews: toReviews(drafts, baseRef) }),
    onSuccess: ({ queued }) => {
      toast.show(queued ? "Review queued until the agent's turn ends" : "Review sent", { variant: "success" });
      setMessage("");
      onSent();
    },
  });

  return (
    <View style={styles.sendBar}>
      <ScrollView horizontal contentContainerStyle={styles.agentChips}>
        {(agents.data ?? []).map((agent) => {
          const selected = agent.id === agentId;
          return (
            <Pressable
              key={agent.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setChosenAgentId(agent.id)}
              style={[styles.chip, selected ? styles.chipSelected : null]}
            >
              <Text style={selected ? styles.chipTextSelected : styles.chipText} numberOfLines={1}>
                {agent.title ?? `${agent.provider} agent`}
                {agent.status === "running" ? " · running" : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.sendRow}>
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder={DEFAULT_REVIEW_TEXT}
          placeholderTextColor={theme.colors.foregroundMuted}
          style={[styles.input, styles.messageInput]}
        />
        <Pressable
          accessibilityRole="button"
          disabled={agentId === null || mutation.isPending}
          onPress={() => agentId && mutation.mutate(agentId)}
          style={[styles.sendButton, agentId === null || mutation.isPending ? styles.sendButtonDisabled : null]}
        >
          <Text style={styles.sendButtonText}>
            {mutation.isPending ? "Sending…" : `Send ${drafts.length} comment${drafts.length === 1 ? "" : "s"}`}
          </Text>
        </Pressable>
      </View>
      {agents.data?.length === 0 ? <Text style={styles.muted}>No agents in this workspace to send to.</Text> : null}
      {mutation.isError ? <Text style={styles.error}>Could not send: {String(mutation.error)}</Text> : null}
    </View>
  );
}

/** Committed comments are reviewed against the base; uncommitted and turn comments as working changes. */
function toReviews(drafts: Draft[], baseRef: string | null) {
  const committed = drafts.filter((draft) => draft.section === "committed").map((draft) => draft.comment);
  const working = drafts.filter((draft) => draft.section !== "committed").map((draft) => draft.comment);
  return [
    ...(committed.length > 0 ? [{ mode: "base" as const, baseRef, comments: committed }] : []),
    ...(working.length > 0 ? [{ mode: "uncommitted" as const, baseRef: null, comments: working }] : []),
  ];
}

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** A file matches when its path, old path or any diff line contains the lowercased search text. */
function fileMatches(file: ChangedFile, needle: string): boolean {
  return (
    !needle ||
    pathMatches(file, needle) ||
    parsePatch(file.patch).some((row) => row.kind === "line" && row.line.content.toLowerCase().includes(needle))
  );
}

function pathMatches(file: ChangedFile, needle: string): boolean {
  return file.path.toLowerCase().includes(needle) || (file.oldPath?.toLowerCase().includes(needle) ?? false);
}

/** Where the search text occurs in a line, without overlaps, as `[start, end]` offsets. */
function matchRanges(text: string, needle: string): [number, number][] {
  const line = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (let at = needle ? line.indexOf(needle) : -1; at !== -1; at = line.indexOf(needle, at + needle.length)) {
    ranges.push([at, at + needle.length]);
  }
  return ranges;
}

/** Every search hit in reading order: each matching file's path first, then each occurrence in its diff. */
function findMatches(sections: ChangeSection[], needle: string): SearchMatch[] {
  if (!needle) {
    return [];
  }
  return sections.flatMap((section) =>
    section.files.flatMap((file) => {
      const key = fileKey(file);
      const header = pathMatches(file, needle) ? [{ section: section.id, file: key, row: null, occurrence: 0 }] : [];
      const lineMatches = parsePatch(file.patch).flatMap((row, index) =>
        row.kind === "line"
          ? matchRanges(row.line.content, needle).map((_range, occurrence) => ({
              section: section.id,
              file: key,
              row: index,
              occurrence,
            }))
          : [],
      );
      return [...header, ...lineMatches];
    }),
  );
}

/**
 * Splits syntax tokens at the search text's matches, which may span tokens. Each piece carries the index of the
 * match it is part of, or null outside a match.
 */
function markMatches(
  tokens: [string, string | null][],
  needle: string,
): [text: string, style: string | null, match: number | null][] {
  const ranges = matchRanges(tokens.map(([text]) => text).join(""), needle);
  if (ranges.length === 0) {
    return tokens.map(([text, style]) => [text, style, null]);
  }
  const pieces: [string, string | null, number | null][] = [];
  let offset = 0;
  for (const [text, style] of tokens) {
    const end = offset + text.length;
    // Cut the token at every match boundary that falls inside it.
    const cuts = [...new Set([offset, ...ranges.flat().filter((cut) => cut > offset && cut < end), end])];
    for (let index = 0; index < cuts.length - 1; index++) {
      const [from, to] = [cuts[index], cuts[index + 1]];
      const match = ranges.findIndex(([start, stop]) => from >= start && to <= stop);
      pieces.push([text.slice(from - offset, to - offset), style, match === -1 ? null : match]);
    }
    offset = end;
  }
  return pieces;
}

/** Numbers each line from its hunk header; lines before the first hunk are file metadata. */
function parsePatch(patch: string[]): PatchRow[] {
  const rows: PatchRow[] = [];
  let hunkHeader: string | null = null;
  let hunkLines: DiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;
  for (const text of patch) {
    const header = HUNK_HEADER.exec(text);
    if (header) {
      hunkHeader = text;
      hunkLines = [];
      oldLine = Number(header[1]);
      newLine = Number(header[2]);
      rows.push({ kind: "hunk", text });
      continue;
    }
    if (hunkHeader === null || text.startsWith("\\")) {
      rows.push({ kind: "meta", text });
      continue;
    }
    const type: DiffLine["type"] = text.startsWith("+") ? "add" : text.startsWith("-") ? "remove" : "context";
    const line: DiffLine = {
      type,
      content: text.slice(1),
      oldLineNumber: type === "add" ? null : oldLine++,
      newLineNumber: type === "remove" ? null : newLine++,
    };
    hunkLines.push(line);
    rows.push({ kind: "line", line, hunkHeader, hunkLines, indexInHunk: hunkLines.length - 1 });
  }
  return rows;
}

/** Plain text with the search text's matches marked, for file names and directories. */
function renderMarked(text: string, needle: string, styles: Styles) {
  return markMatches([[text, null]], needle).map(([piece, , match], index) => (
    <Text key={index} style={match === null ? null : styles.searchMatch}>
      {piece}
    </Text>
  ));
}

function fileKey(file: ChangedFile): string {
  return `${file.oldPath ?? ""}→${file.path}`;
}

function toComment(filePath: string, row: LineRow, body: string): ReviewComment {
  const isRemoval = row.line.type === "remove";
  return {
    filePath,
    side: isRemoval ? "old" : "new",
    lineNumber: lineNumber(row.line) ?? 0,
    body,
    context: {
      hunkHeader: row.hunkHeader,
      targetLine: row.line,
      lines: row.hunkLines.slice(Math.max(0, row.indexInHunk - CONTEXT_LINES), row.indexInHunk + CONTEXT_LINES + 1),
    },
  };
}

function lineNumber(line: DiffLine): number | null {
  return line.type === "remove" ? line.oldLineNumber : line.newLineNumber;
}

function sameLine(a: ReviewComment, b: ReviewComment): boolean {
  return a.filePath === b.filePath && a.side === b.side && a.lineNumber === b.lineNumber;
}

function sameDraft(draft: Draft, section: SectionId, comment: ReviewComment): boolean {
  return draft.section === section && sameLine(draft.comment, comment);
}

function splitPath(path: string): { name: string; directory: string } {
  const slash = path.lastIndexOf("/");
  return slash === -1
    ? { name: path, directory: "" }
    : { name: path.slice(slash + 1), directory: path.slice(0, slash) };
}

function lineBackground(line: DiffLine, styles: Styles) {
  return line.type === "add" ? styles.additionRow : line.type === "remove" ? styles.deletionRow : null;
}

function lineNumberColor(line: DiffLine, theme: Theme): string {
  const { colors } = theme;
  return line.type === "add"
    ? colors.statusSuccess
    : line.type === "remove"
      ? colors.statusDanger
      : colors.foregroundMuted;
}

function statusColor(status: string, theme: Theme): string {
  const { colors } = theme;
  return status === "A" ? colors.statusSuccess : status === "D" ? colors.statusDanger : colors.foregroundMuted;
}

/** Compound styles such as "heading meta" take the colour of their first role. */
function tokenColor(style: string | null, syntax: Record<string, string>) {
  const color = style ? syntax[style.split(" ")[0]] : undefined;
  return color ? { color } : null;
}

/** Picks Paseo's dark or light syntax palette from the panel background's brightness. */
function syntaxColorsFor(theme: Theme): Record<string, string> {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(theme.colors.surface0);
  if (!hex) {
    return DARK_SYNTAX_COLORS;
  }
  const [red, green, blue] = hex.slice(1).map((channel) => parseInt(channel, 16));
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.5 ? LIGHT_SYNTAX_COLORS : DARK_SYNTAX_COLORS;
}

/** Appends an alpha channel to a `#rgb` or `#rrggbb` colour; other formats get no tint. */
function withAlpha(color: string, alpha: number): string {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color);
  const hex = short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : color;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    return "transparent";
  }
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

function summaryLine(files: ChangedFile[]): string {
  const additions = files.reduce((sum, file) => sum + (file.additions ?? 0), 0);
  const deletions = files.reduce((sum, file) => sum + (file.deletions ?? 0), 0);
  return `${files.length} file${files.length === 1 ? "" : "s"} +${additions} -${deletions}`;
}

function countsLabel(file: ChangedFile): string {
  return file.additions === null ? "binary" : `${file.additions} added, ${file.deletions} removed`;
}

type Styles = ReturnType<typeof makeStyles>;

/** The plugin's Code font and Code size settings; an empty family falls back like Paseo's does. */
function makeStyles(theme: Theme, compact: boolean, codeFont: { fontFamily: string; fontSize: number }) {
  const { colors } = theme;
  // Web takes a CSS font list; iOS and Android take one family name, so they use the list's first entry.
  const family = Platform.OS === "web" ? codeFont.fontFamily.trim() : firstFontFamily(codeFont.fontFamily);
  const mono = family || Platform.select({ ios: "Menlo", android: "monospace", default: DEFAULT_MONO_FONT_STACK });
  const codeSize = codeFont.fontSize;
  const codeLine = codeLineHeight(codeSize);
  const horizontalPadding = compact ? 12 : 16;
  return {
    root: { flex: 1, backgroundColor: colors.surface0 },
    scroll: { flex: 1 },
    toolbar: {
      gap: 8,
      paddingHorizontal: horizontalPadding,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 10 },
    searchInput: { flex: 1, minHeight: 32, paddingVertical: 6 },
    searchMatch: { backgroundColor: withAlpha(colors.statusWarning, SEARCH_TINT), borderRadius: 2 },
    activeSearchMatch: {
      backgroundColor: colors.statusWarning,
      color: colors.surface0,
      borderRadius: 2,
    },
    activeFileHeader: { backgroundColor: withAlpha(colors.statusWarning, SEARCH_TINT) },
    matchCount: { minWidth: 64, textAlign: "right" as const, color: colors.foregroundMuted, fontSize: 12 },
    stepButton: {
      width: 26,
      height: 26,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    stepGlyph: { color: colors.foreground, fontSize: 13 },
    notice: { paddingHorizontal: horizontalPadding, paddingVertical: 10 },
    selectors: { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 8 },
    segments: {
      flexDirection: "row" as const,
      alignSelf: "flex-start" as const,
      padding: 2,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    segment: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 6 },
    segmentSelected: { backgroundColor: colors.accent },
    filterSelected: { backgroundColor: colors.surface0, borderWidth: 1, borderColor: colors.border },
    filterTextSelected: { color: colors.foreground, fontSize: 12, fontWeight: "600" as const },
    segmentText: { color: colors.foregroundMuted, fontSize: 12, fontWeight: "500" as const },
    segmentTextSelected: { color: colors.accentForeground, fontSize: 12, fontWeight: "600" as const },
    sectionTitle: {
      paddingHorizontal: horizontalPadding,
      paddingTop: 14,
      paddingBottom: 6,
      color: colors.foregroundMuted,
      fontSize: 11,
      fontWeight: "600" as const,
      textTransform: "uppercase" as const,
      letterSpacing: 0.4,
    },
    fileHeader: {
      height: FILE_HEADER_HEIGHT,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 6,
      paddingHorizontal: horizontalPadding,
      backgroundColor: colors.surface0,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
      marginTop: -1,
    },
    chevron: { color: colors.foregroundMuted, fontSize: 11, width: 10 },
    fileName: { flexShrink: 0, maxWidth: "60%" as const, color: colors.foreground, fontSize: 13 },
    directory: { flexShrink: 1, color: colors.foregroundMuted, fontSize: 12 },
    headerSpacer: { flex: 1 },
    commentCount: { color: colors.accent, fontSize: 12 },
    counts: { fontSize: 12, fontFamily: mono },
    added: { color: colors.statusSuccess, fontSize: 12, fontFamily: mono },
    removed: { color: colors.statusDanger, fontSize: 12, fontFamily: mono },
    statusBadge: {
      width: 14,
      textAlign: "center" as const,
      fontSize: 12,
      fontWeight: "600" as const,
      fontFamily: mono,
    },
    body: { backgroundColor: colors.surface0, borderBottomWidth: 1, borderBottomColor: colors.border },
    bodyContent: { minWidth: "100%" as const },
    bodyColumn: { flexGrow: 1, paddingVertical: 4 },
    hunk: {
      fontFamily: mono,
      fontSize: codeSize,
      lineHeight: codeLine,
      paddingHorizontal: horizontalPadding,
      color: colors.foregroundMuted,
      backgroundColor: colors.surface1,
    },
    lineRow: { flexDirection: "row" as const, alignItems: "flex-start" as const },
    additionRow: { backgroundColor: withAlpha(colors.statusSuccess, ADDITION_TINT) },
    deletionRow: { backgroundColor: withAlpha(colors.statusDanger, DELETION_TINT) },
    gutter: {
      width: 48,
      height: codeLine,
      paddingRight: 10,
      alignItems: "flex-end" as const,
      justifyContent: "center" as const,
    },
    gutterText: { textAlign: "right" as const, fontFamily: mono, fontSize: codeSize, lineHeight: codeLine },
    hoveredRow: { backgroundColor: withAlpha(colors.accent, HOVER_TINT) },
    addCommentButton: {
      width: 18,
      height: 18,
      borderRadius: 4,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: colors.accent,
    },
    addCommentGlyph: { color: colors.accentForeground, fontSize: 14, lineHeight: 16, fontWeight: "700" as const },
    code: {
      paddingRight: horizontalPadding,
      color: colors.foreground,
      fontFamily: mono,
      fontSize: codeSize,
      lineHeight: codeLine,
    },
    commentBox: {
      gap: 8,
      marginVertical: 6,
      marginLeft: 48,
      marginRight: horizontalPadding,
      maxWidth: 640,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface1,
    },
    commentText: { color: colors.foreground, fontSize: 13 },
    commentActions: { flexDirection: "row" as const, justifyContent: "flex-end" as const, gap: 16 },
    input: {
      minHeight: 36,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface0,
      color: colors.foreground,
      fontSize: 13,
    },
    action: { color: colors.accent, fontSize: 13, fontWeight: "600" as const },
    secondaryAction: { color: colors.foregroundMuted, fontSize: 13 },
    sendBar: {
      gap: 8,
      padding: horizontalPadding,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface1,
    },
    agentChips: { gap: 6 },
    chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
    chipText: { color: colors.foregroundMuted, fontSize: 12, maxWidth: 220 },
    chipTextSelected: { color: colors.accentForeground, fontSize: 12, fontWeight: "600" as const, maxWidth: 220 },
    sendRow: { flexDirection: compact ? ("column" as const) : ("row" as const), gap: 8 },
    messageInput: { flex: compact ? undefined : 1 },
    sendButton: {
      justifyContent: "center" as const,
      alignItems: "center" as const,
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 6,
      backgroundColor: colors.accent,
    },
    sendButtonDisabled: { opacity: 0.5 },
    sendButtonText: { color: colors.accentForeground, fontSize: 13, fontWeight: "600" as const },
    muted: { color: colors.foregroundMuted, fontSize: 13 },
    error: { color: colors.statusDanger, fontSize: 14 },
  };
}

function firstFontFamily(fontList: string): string {
  return (fontList.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
}
