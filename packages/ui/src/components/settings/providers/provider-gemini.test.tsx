import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { TTSPluginSettingsStore } from "open-tts";
import { GeminiSettings } from "./provider-gemini";
import { createTestSettingsStore } from "../../test-utils";

const libraryPage = {
  voices: [
    {
      id: "achernar",
      display_name: "Achernar",
      language_code: "en-US",
      gender: "female",
    },
    {
      id: "zh-cn-concierge-1",
      display_name: "Concierge 1",
      language_code: "zh-CN",
      gender: "male",
      persona: "Concierge & EA",
      description: "Hotel concierge. Speaks Mandarin.",
    },
    {
      id: "zh-cn-techagent-1",
      display_name: "Tech Advisor 1",
      language_code: "zh-CN",
      gender: "female",
      persona: "Tech Advisor",
    },
  ],
};

async function geminiStore(
  model: string,
  apiKey: string,
): Promise<TTSPluginSettingsStore> {
  const store = await createTestSettingsStore();
  await store.updateModelSpecificSettings("gemini", {
    gemini_ttsModel: model,
    gemini_apiKey: apiKey,
    gemini_ttsVoice: "Zephyr",
  });
  return store;
}

function selectWithOption(text: string): HTMLSelectElement {
  const option = screen.getByRole("option", { name: text });
  return option.closest("select") as HTMLSelectElement;
}

describe("GeminiSettings voice library", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists extended voices by language for 3.8 models", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(libraryPage)));
    const store = await geminiStore("gemini-3.8-flash-tts", "key-38");

    render(<GeminiSettings store={store} />);
    const chinese = await screen.findByRole("option", {
      name: "Chinese (China) — zh-CN (2)",
    });
    expect(fetchMock.mock.calls[0][0]).toContain("/v1beta/voices?page_size=");
    // The studio voice in the library is not listed as a language of its own.
    expect(screen.queryByRole("option", { name: /en-US/ })).toBeNull();

    await act(async () => {
      fireEvent.change(chinese.closest("select") as HTMLSelectElement, {
        target: { value: "zh-CN" },
      });
    });

    expect(store.settings.gemini_ttsVoice).toBe("zh-cn-concierge-1");
    expect(
      screen.getByRole("option", {
        name: "Concierge 1 — Male",
      }),
    ).toBeDefined();
    expect(
      screen.getByText("Concierge & EA. Hotel concierge. Speaks Mandarin."),
    ).toBeDefined();
    expect(
      screen.queryByRole("option", { name: "Zephyr — Bright" }),
    ).toBeNull();
  });

  it("does not offer the voice library for 2.5 models", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const store = await geminiStore("gemini-2.5-pro-preview-tts", "key-25");

    render(<GeminiSettings store={store} />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Voice Language")).toBeNull();
    expect(selectWithOption("Sulafat — Warm").value).toBe("Zephyr");
  });

  it("keeps studio voices when the library fails to load", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: "Permission denied",
            status: "PERMISSION_DENIED",
          },
        }),
        { status: 403 },
      ),
    );
    const store = await geminiStore("gemini-3.8-flash-lite-tts", "key-bad");

    render(<GeminiSettings store={store} />);

    expect(
      await screen.findByText(
        "Could not load the extended voice library: Permission denied. Studio voices are still available.",
      ),
    ).toBeDefined();
    expect(store.settings.gemini_ttsVoice).toBe("Zephyr");
  });
});
