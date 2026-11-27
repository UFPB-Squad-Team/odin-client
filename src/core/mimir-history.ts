import type { MimirResponse } from "./mimir-service";

export interface MimirMessage {
  id: string;
  role: "user" | "mimir";
  content: string;
  createdAt: number;
  response?: Partial<MimirResponse>;
  status?: "complete" | "error" | "cancelled" | "interrupted";
  error?: "expired" | "busy";
  retry?: { text: string; collections: string[]; ignoreCache: boolean };
}

export interface MimirConversation {
  id: string;
  /** Server context identifier; scoped to this local conversation only. */
  conversaId?: string;
  title: string;
  messages: MimirMessage[];
  selectedColecoes: string[];
  draft: string;
  ignoreCache: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MimirHistory {
  version: 2;
  chats: MimirConversation[];
  activeChatId: string | null;
  sound: boolean;
}

export const HISTORY_KEY = "odin-mimir-history-v2";
export const LEGACY_KEY = "odin-mimir-chats";
export const emptyHistory = (): MimirHistory => ({ version: 2, chats: [], activeChatId: null, sound: false });
export const newConversation = (): MimirConversation => ({
  id: crypto.randomUUID(), title: "Nova conversa", messages: [], selectedColecoes: [],
  draft: "", ignoreCache: false, createdAt: Date.now(), updatedAt: Date.now(),
});

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === "string");
const timestamp = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 8.64e15;

/** Throws rather than silently replacing damaged history. Legacy data remains untouched. */
export function decodeHistory(raw: string, legacy = false): MimirHistory {
  const data: unknown = JSON.parse(raw);
  if (!legacy && (!record(data) || data.version !== 2)) throw new Error("Versão de histórico inválida");
  const rows = legacy ? data : (data as Record<string, unknown>).chats;
  if (!Array.isArray(rows)) throw new Error("Histórico inválido");
  const ids = new Set<string>();
  const chats = rows.map((chat): MimirConversation => {
    if (!record(chat) || typeof chat.id !== "string" || ids.has(chat.id) || typeof chat.title !== "string" ||
      !Array.isArray(chat.messages) || !strings(chat.selectedColecoes) || !timestamp(chat.createdAt) || !timestamp(chat.updatedAt)) {
      throw new Error("Conversa inválida");
    }
    ids.add(chat.id);
    const messageIds = new Set<string>();
    const messages = chat.messages.map((msg, index): MimirMessage => {
      if (!record(msg) || !["user", "mimir"].includes(String(msg.role)) || typeof msg.content !== "string") throw new Error("Mensagem inválida");
      if (!legacy && (typeof msg.id !== "string" || messageIds.has(msg.id) || !timestamp(msg.createdAt))) throw new Error("Mensagem inválida");
      if (!legacy) messageIds.add(String(msg.id));
      const response = legacy && msg.role === "mimir" ? {
        resposta: msg.content, component: msg.component, payload: msg.payload, colunas: msg.colunas,
        rotulos: msg.rotulos, colecoes_consultadas: msg.colecoes,
        fonte: msg.fonte_backend ?? msg.fonte, confianca: msg.confianca_backend ?? msg.confianca,
      } : msg.response;
      if (response !== undefined && !record(response)) throw new Error("Resposta inválida");
      if (record(response) && ((response.payload !== undefined && (!Array.isArray(response.payload) || !response.payload.every(record))) ||
        ["colunas", "rotulos", "colecoes_consultadas"].some(key => response[key] !== undefined && !strings(response[key])))) throw new Error("Tabela inválida");
      if (msg.retry !== undefined && (!record(msg.retry) || typeof msg.retry.text !== "string" || !strings(msg.retry.collections) || typeof msg.retry.ignoreCache !== "boolean")) throw new Error("Consulta inválida");
      return {
        id: legacy ? `${chat.id}-${index}` : String(msg.id), role: msg.role as MimirMessage["role"],
        content: msg.content, createdAt: typeof msg.createdAt === "number" ? msg.createdAt : Number(chat.createdAt),
        response: response as Partial<MimirResponse> | undefined,
        status: ["complete", "error", "cancelled", "interrupted"].includes(String(msg.status)) ? msg.status as MimirMessage["status"] : "complete",
        error: msg.error === "expired" || msg.error === "busy" ? msg.error : undefined,
        retry: msg.retry as MimirMessage["retry"],
      };
    });
    return {
      id: chat.id, title: chat.title, messages, selectedColecoes: chat.selectedColecoes,
      conversaId: !legacy && typeof chat.conversaId === "string" && chat.conversaId.trim() ? chat.conversaId : undefined,
      draft: typeof chat.draft === "string" ? chat.draft : "", ignoreCache: chat.ignoreCache === true,
      createdAt: chat.createdAt, updatedAt: chat.updatedAt
    };
  });
  const active = !legacy && record(data) && typeof data.activeChatId === "string" ? data.activeChatId : chats[0]?.id;
  return {
    version: 2, chats, activeChatId: chats.some(c => c.id === active) ? active! : chats[0]?.id ?? null,
    sound: !legacy && record(data) && data.sound === true
  };
}

export function updateConversation(history: MimirHistory, id: string, update: (chat: MimirConversation) => MimirConversation): MimirHistory {
  return { ...history, chats: history.chats.map(chat => chat.id === id ? update(chat) : chat) };
}

export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

export function tableCsv(columns: string[], labels: string[], rows: Record<string, unknown>[]) {
  const cell = (value: unknown) => {
    let text = value == null ? "" : String(value);
    // Prevent spreadsheet formulas when opening public data exports.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + [columns.map((c, i) => labels[i] || c), ...rows.map(row => columns.map(c => row[c]))]
    .map(row => row.map(cell).join(";")).join("\r\n");
}
