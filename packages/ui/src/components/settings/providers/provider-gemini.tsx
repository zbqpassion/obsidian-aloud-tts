import React from "react";
import {
  GeminiVoice,
  TTSErrorInfo,
  TTSPluginSettingsStore,
  isVerbatimGeminiTTSModel,
  listGeminiVoices,
} from "open-tts";
import { observer } from "mobx-react-lite";
import { ApiKeyComponent } from "../api-key-component";
import { OptionSelect } from "../option-select";
import { OptionSelectSetting, TextareaSetting } from "../setting-components";

export function GeminiSettings({ store }: { store: TTSPluginSettingsStore }) {
  return (
    <>
      <GeminiApiKeyComponent store={store} />
      <GeminiModelComponent store={store} />
      <GeminiVoiceComponent store={store} />
      <GeminiTTSInstructionsComponent store={store} />
    </>
  );
}

const GeminiApiKeyComponent: React.FC<{
  store: TTSPluginSettingsStore;
}> = observer(({ store }) => {
  return (
    <ApiKeyComponent
      store={store}
      provider="gemini"
      fieldName="gemini_apiKey"
      displayName="Gemini API key"
      helpUrl="https://aistudio.google.com/apikey"
      showValidation={true}
    />
  );
});

const DEFAULT_GEMINI_MODELS = [
  {
    label: "Gemini 3.8 Flash Text-to-Speech",
    value: "gemini-3.8-flash-tts",
  },
  {
    label: "Gemini 3.8 Flash-Lite Text-to-Speech",
    value: "gemini-3.8-flash-lite-tts",
  },
  {
    label: "Gemini 2.5 Flash Preview Text-to-Speech (retiring)",
    value: "gemini-2.5-flash-preview-tts",
  },
  {
    label: "Gemini 2.5 Pro Preview Text-to-Speech (retiring)",
    value: "gemini-2.5-pro-preview-tts",
  },
] as const;

/** Prebuilt voices shared by every Gemini TTS model, with their style. */
const GEMINI_VOICE_STYLES: readonly (readonly [string, string])[] = [
  ["Zephyr", "Bright"],
  ["Puck", "Upbeat"],
  ["Charon", "Informative"],
  ["Kore", "Firm"],
  ["Fenrir", "Excitable"],
  ["Leda", "Youthful"],
  ["Orus", "Firm"],
  ["Aoede", "Breezy"],
  ["Callirrhoe", "Easy-going"],
  ["Autonoe", "Bright"],
  ["Enceladus", "Breathy"],
  ["Iapetus", "Clear"],
  ["Umbriel", "Easy-going"],
  ["Algieba", "Smooth"],
  ["Despina", "Smooth"],
  ["Erinome", "Clear"],
  ["Algenib", "Gravelly"],
  ["Rasalgethi", "Informative"],
  ["Laomedeia", "Upbeat"],
  ["Achernar", "Soft"],
  ["Alnilam", "Firm"],
  ["Schedar", "Even"],
  ["Gacrux", "Mature"],
  ["Pulcherrima", "Forward"],
  ["Achird", "Friendly"],
  ["Zubenelgenubi", "Casual"],
  ["Vindemiatrix", "Gentle"],
  ["Sadachbia", "Lively"],
  ["Sadaltager", "Knowledgeable"],
  ["Sulafat", "Warm"],
];

const DEFAULT_GEMINI_VOICES = GEMINI_VOICE_STYLES.map(([name, style]) => ({
  label: `${name} — ${style}`,
  value: name,
}));

const STUDIO_VOICE_IDS = new Set(
  GEMINI_VOICE_STYLES.map(([name]) => name.toLowerCase()),
);

/** Language select value for the studio voices, which speak any language. */
const STUDIO_LANGUAGE = "studio";

/** Voice library requests, shared across settings renders, keyed by API key. */
const voiceLibraryCache = new Map<string, Promise<GeminiVoice[]>>();

function loadVoiceLibrary(apiKey: string): Promise<GeminiVoice[]> {
  const cached = voiceLibraryCache.get(apiKey);
  if (cached) {
    return cached;
  }
  const request = listGeminiVoices(apiKey);
  voiceLibraryCache.set(apiKey, request);
  request.catch(() => voiceLibraryCache.delete(apiKey));
  return request;
}

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function extendedVoiceLabel(voice: GeminiVoice): string {
  return voice.gender
    ? `${voice.displayName} — ${capitalize(voice.gender)}`
    : voice.displayName;
}

function extendedVoiceDescription(voice: GeminiVoice): string {
  return [voice.persona, voice.description].filter(Boolean).join(". ");
}

function errorText(error: unknown): string {
  if (error instanceof TTSErrorInfo) {
    return error.ttsJsonMessage() ?? error.message;
  }
  return error instanceof Error ? error.message : String(error);
}

const GeminiModelComponent: React.FC<{
  store: TTSPluginSettingsStore;
}> = observer(({ store }) => {
  return (
    <OptionSelectSetting
      name="Model"
      description="The Gemini TTS model to use. The 2.5 preview models are being retired by Google."
      store={store}
      provider="gemini"
      fieldName="gemini_ttsModel"
      options={DEFAULT_GEMINI_MODELS}
    />
  );
});

const GeminiVoiceComponent: React.FC<{
  store: TTSPluginSettingsStore;
}> = observer(({ store }) => {
  const apiKey = store.settings.gemini_apiKey;
  const voice = store.settings.gemini_ttsVoice;
  const supportsLibrary = isVerbatimGeminiTTSModel(
    store.settings.gemini_ttsModel,
  );
  const [library, setLibrary] = React.useState<GeminiVoice[]>();
  const [loadError, setLoadError] = React.useState<string>();
  const [chosenLanguage, setChosenLanguage] = React.useState<string>();

  React.useEffect(() => {
    setLibrary(undefined);
    setLoadError(undefined);
    if (!supportsLibrary || !apiKey) {
      return;
    }
    let cancelled = false;
    loadVoiceLibrary(apiKey).then(
      (voices) => {
        if (!cancelled) {
          setLibrary(voices.filter((v) => !STUDIO_VOICE_IDS.has(v.id)));
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          setLoadError(errorText(error));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [supportsLibrary, apiKey]);

  const extendedVoice = library?.find((v) => v.id === voice);
  const isStudioVoice = DEFAULT_GEMINI_VOICES.some((v) => v.value === voice);

  // Fall back to a studio voice when the selected voice cannot be used. Keep
  // an extended voice while the library loads or when it failed to load, so
  // opening settings offline does not change the saved voice.
  React.useEffect(() => {
    if (isStudioVoice || extendedVoice) {
      return;
    }
    if (supportsLibrary && (library === undefined || !apiKey)) {
      return;
    }
    store.updateModelSpecificSettings("gemini", {
      gemini_ttsVoice: DEFAULT_GEMINI_VOICES[0].value,
    });
  }, [voice, isStudioVoice, extendedVoice, supportsLibrary, library, apiKey]);

  const languages = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of library ?? []) {
      counts.set(v.languageCode, (counts.get(v.languageCode) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([code, count]) => ({ code, count, name: languageName(code) }))
      .sort(
        (a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code),
      );
  }, [library]);

  const language =
    chosenLanguage ?? extendedVoice?.languageCode ?? STUDIO_LANGUAGE;

  const voiceOptions = React.useMemo(() => {
    if (language === STUDIO_LANGUAGE || !library) {
      return DEFAULT_GEMINI_VOICES;
    }
    return library
      .filter((v) => v.languageCode === language)
      .map((v) => ({ label: extendedVoiceLabel(v), value: v.id }));
  }, [language, library]);

  const onLanguageChange = React.useCallback(
    (code: string) => {
      setChosenLanguage(code);
      const first =
        code === STUDIO_LANGUAGE
          ? DEFAULT_GEMINI_VOICES[0].value
          : library?.find((v) => v.languageCode === code)?.id;
      if (first) {
        store.updateModelSpecificSettings("gemini", {
          gemini_ttsVoice: first,
        });
      }
    },
    [library, store],
  );

  let languageDescription =
    "Studio voices speak any language. Extended voices are made for one language and need a Gemini 3.8 model.";
  if (!apiKey) {
    languageDescription =
      "Enter an API key to load the extended voice library.";
  } else if (loadError) {
    languageDescription = `Could not load the extended voice library: ${loadError}. Studio voices are still available.`;
  } else if (!library) {
    languageDescription = "Loading the Gemini voice library.";
  }

  return (
    <>
      {supportsLibrary && (
        <div className="setting-item">
          <div className="setting-item-info">
            <div className="setting-item-name">Voice Language</div>
            <div className="setting-item-description">
              {languageDescription}
            </div>
          </div>
          <div className="setting-item-control">
            <OptionSelect
              options={[
                {
                  label: "Studio voices (any language)",
                  value: STUDIO_LANGUAGE,
                },
                ...languages.map((l) => ({
                  label: `${l.name} — ${l.code} (${l.count})`,
                  value: l.code,
                })),
              ]}
              value={language}
              onChange={onLanguageChange}
            />
          </div>
        </div>
      )}
      <OptionSelectSetting
        name="Voice"
        description={
          (extendedVoice && extendedVoiceDescription(extendedVoice)) ||
          "The voice option to use."
        }
        store={store}
        provider="gemini"
        fieldName="gemini_ttsVoice"
        options={voiceOptions}
      />
    </>
  );
});

const GeminiTTSInstructionsComponent: React.FC<{
  store: TTSPluginSettingsStore;
}> = observer(({ store }) => {
  return (
    <TextareaSetting
      name="Voice Instructions"
      description="Optional instructions to customize the tone and style of the voice."
      store={store}
      provider="gemini"
      fieldName="gemini_ttsInstructions"
      placeholder="Example: Speak in a whisper"
      rows={3}
    />
  );
});
