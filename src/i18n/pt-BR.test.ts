// @vitest-environment jsdom
import i18next from "i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "./en.json";
import ptBR from "./pt-BR.json";
import { hiddenSelectionTexts } from "../lib/selectionVisibility";

vi.mock("../lib/tauri", () => ({
  getSettings: vi.fn().mockResolvedValue(null),
}));

function ensureMemoryLocalStorage() {
  if (typeof globalThis.localStorage?.getItem === "function") return;
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(obj: Record<string, unknown>, prefix = "", out = new Map<string, string>()): Map<string, string> {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (isRecord(value)) {
      flatten(value, full, out);
    } else {
      out.set(full, String(value));
    }
  }
  return out;
}

function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{\s*([\w.]+)/g)].map((m) => m[1]))].sort();
}

describe("pt-BR locale", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("matches every key and interpolation placeholder in en.json with non-empty values", () => {
    const enEntries = flatten(en);
    const ptEntries = flatten(ptBR);

    const missing = [...enEntries.keys()].filter((k) => !ptEntries.has(k));
    const extra = [...ptEntries.keys()].filter((k) => !enEntries.has(k));
    expect(missing).toEqual([]);
    expect(extra).toEqual([]);

    for (const [key, enValue] of enEntries) {
      const ptValue = ptEntries.get(key) ?? "";
      expect(ptValue.trim().length, `${key} should be non-empty`).toBeGreaterThan(0);
      expect(placeholders(ptValue), `${key} placeholders should match en.json`).toEqual(
        placeholders(enValue),
      );
    }
  });

  it("detects Portuguese system locales as pt-BR without swallowing unrelated primary tags", async () => {
    ensureMemoryLocalStorage();
    const { detectLanguage, i18nReady } = await import("./index");
    await i18nReady;

    const setLanguages = (languages: string[]) => {
      Object.defineProperty(window.navigator, "languages", {
        configurable: true,
        value: languages,
      });
    };

    setLanguages(["pt-BR", "en-US"]);
    expect(detectLanguage()).toBe("pt-BR");

    setLanguages(["pt", "en-US"]);
    expect(detectLanguage()).toBe("pt-BR");

    setLanguages(["pt-PT"]);
    expect(detectLanguage()).toBe("pt-BR");

    setLanguages(["pts-XX", "en-US"]);
    expect(detectLanguage()).toBe("en");
  });

  it("formats hidden selection copy in pt-BR without naming a collapse reason", async () => {
    const instance = i18next.createInstance();
    await instance.init({
      lng: "pt-BR",
      resources: { "pt-BR": { translation: ptBR } },
      interpolation: { escapeValue: false },
    });

    const texts = hiddenSelectionTexts(instance.t.bind(instance), 4, 2);
    expect(texts.toolbarNote).toBe("(2 não exibidas)");
    expect(texts.deleteConfirm).toContain("4 skills selecionadas");
    expect(texts.deleteConfirm).toContain("2 não exibidas");
    expect(`${texts.toolbarNote} ${texts.deleteConfirm}`).not.toMatch(/recolhid|collapsed/i);
  });
});
