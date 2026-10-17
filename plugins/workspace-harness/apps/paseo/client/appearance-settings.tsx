import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { SettingsInput, SettingsSection } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import {
  appearance,
  DEFAULT_MONO_FONT_STACK,
  MAX_CODE_FONT_SIZE,
  MIN_CODE_FONT_SIZE,
  parseCodeFontSize,
} from "../shared/appearance";

const SAVE_DELAY_MS = 600;

interface Draft {
  font?: string;
  size?: string;
}

/** Settings → Plugins → Workspace harness: the same Code font and Code size fields as Paseo's Fonts section. */
export function AppearanceSettings({ theme }: PluginSurfaceProps) {
  const settings = useSettings(appearance);
  const [draft, setDraft] = useState<Draft>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => clearTimer(timer), []);

  if (settings.status === "loading") {
    return null;
  }
  if (settings.status !== "ready") {
    return <Text style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>;
  }

  const { values, revision } = settings;
  const draftSize = draft.size === undefined ? values.codeFontSize : parseCodeFontSize(draft.size);
  const sizeError =
    draftSize === null ? `Enter a whole number from ${MIN_CODE_FONT_SIZE} to ${MAX_CODE_FONT_SIZE}` : null;

  // Paseo saves a field when you finish editing it; plugin inputs have no blur event, so save after a pause.
  const edit = (change: Draft) => {
    const next = { ...draft, ...change };
    setDraft(next);
    clearTimer(timer);
    const size = next.size === undefined ? values.codeFontSize : parseCodeFontSize(next.size);
    if (size === null) {
      return;
    }
    const codeFontFamily = next.font === undefined ? values.codeFontFamily : next.font.trim();
    timer.current = setTimeout(() => {
      void settings.save({ codeFontFamily, codeFontSize: size }, revision);
    }, SAVE_DELAY_MS);
  };

  return (
    <SettingsSection title="Fonts">
      <SettingsInput
        label="Code font"
        hint="Used in Turn changes diffs. Set it to Paseo's Code font. Leave empty for the system default"
        initialValue={values.codeFontFamily}
        placeholder={DEFAULT_MONO_FONT_STACK}
        onChangeText={(font) => edit({ font })}
      />
      <SettingsInput
        label="Code size"
        hint="Used in Turn changes diffs. Set it to Paseo's Code size"
        error={sizeError ?? settings.saveError}
        initialValue={String(values.codeFontSize)}
        onChangeText={(size) => edit({ size })}
      />
    </SettingsSection>
  );
}

function clearTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current !== null) {
    clearTimeout(timer.current);
    timer.current = null;
  }
}
