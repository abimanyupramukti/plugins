import type { PluginClientContext, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { copyText } from "@getpaseo/plugin/client/react-native";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";

const KIND = "long-user-message";
const VERSION = 1;
const MAX_LINES = 15;
const MAX_CHARACTERS = 1_200;
const PREVIEW_LINES = 6;

const longMessageSchema = z.object({ text: z.string() });

type LongMessage = z.infer<typeof longMessageSchema>;
type Theme = PluginTimelineItemProps["theme"];

/** Replaces a long user message, such as a pasted plan, with one that starts collapsed. */
export function addLongMessageCollapsing(client: PluginClientContext) {
  const removeTransformer = client.addTimelineTransformer({
    id: "collapse-long-user-message",
    query: { itemType: "user_message" },
    transform: ({ item }) =>
      isLong(item.text) ? { items: [{ type: "plugin", kind: KIND, version: VERSION, data: { text: item.text } }] } : undefined,
  });
  const removeRenderer = client.addTimelineRenderer({
    kind: KIND,
    version: VERSION,
    schema: longMessageSchema,
    Component: LongUserMessage,
  });
  return () => {
    removeTransformer();
    removeRenderer();
  };
}

function isLong(text: string): boolean {
  return text.length > MAX_CHARACTERS || text.split("\n").length > MAX_LINES;
}

function LongUserMessage({ item, theme, layout }: PluginTimelineItemProps<LongMessage>) {
  const [expanded, setExpanded] = useState(false);
  const styles = useMemo(() => makeStyles(theme, layout.compact), [theme, layout.compact]);
  const { text } = item.data;
  const lineCount = text.split("\n").length;
  return (
    <View style={styles.row}>
      <View style={styles.bubble}>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy message" onPress={() => void copyText(text)}>
            <Text style={styles.secondaryAction}>Copy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={expanded ? "Show less" : `Show all ${lineCount} lines`}
            onPress={() => setExpanded((value) => !value)}
          >
            <Text style={styles.action}>{expanded ? "Show less ▴" : `${lineCount} lines ▾`}</Text>
          </Pressable>
        </View>
        <Text style={styles.text} numberOfLines={expanded ? undefined : PREVIEW_LINES} selectable>
          {text}
        </Text>
      </View>
    </View>
  );
}

function makeStyles(theme: Theme, compact: boolean) {
  const { colors } = theme;
  return {
    row: { flexDirection: "row" as const, justifyContent: "flex-end" as const, paddingVertical: 4 },
    bubble: {
      maxWidth: compact ? ("92%" as const) : ("80%" as const),
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: colors.surface1,
      borderWidth: 1,
      borderColor: colors.border,
    },
    text: { color: colors.foreground, fontSize: 14, lineHeight: 20 },
    actions: { flexDirection: "row" as const, justifyContent: "flex-end" as const, gap: 16 },
    action: { color: colors.accent, fontSize: 13, fontWeight: "600" as const },
    secondaryAction: { color: colors.foregroundMuted, fontSize: 13 },
  };
}
