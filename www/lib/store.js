import { cloneDefaultConfig } from "./defaultConfig.js";

const KEYS = {
  config: "cotizador.config.v1",
  quotes: "cotizador.quotes.v1",
  draft: "cotizador.draft.v1"
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(KEYS.config);
    if (!raw) return cloneDefaultConfig();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return cloneDefaultConfig();
    return parsed;
  } catch {
    return cloneDefaultConfig();
  }
}

export function saveConfig(config) {
  localStorage.setItem(KEYS.config, JSON.stringify(config));
}

export function loadQuotes() {
  try {
    const raw = localStorage.getItem(KEYS.quotes);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuotes(quotes) {
  localStorage.setItem(KEYS.quotes, JSON.stringify(quotes));
}

export function loadDraft() {
  try {
    const raw = localStorage.getItem(KEYS.draft);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft) {
  localStorage.setItem(KEYS.draft, JSON.stringify(draft));
}

export function clearDraft() {
  localStorage.removeItem(KEYS.draft);
}

