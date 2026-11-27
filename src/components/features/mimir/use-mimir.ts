"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MimirApiError, sendMessage } from "@/core/mimir-service";
import { decodeHistory, emptyHistory, HISTORY_KEY, LEGACY_KEY, newConversation, updateConversation } from "@/core/mimir-history";
import type { MimirConversation, MimirHistory, MimirMessage } from "@/core/mimir-history";

export function useMimir() {
  const [history, setHistory] = useState<MimirHistory>(emptyHistory);
  const state = useRef(history);
  const [ready, setReady] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const blockedStorage = useRef(false);
  const [pending, setPending] = useState<string[]>([]);
  const requests = useRef(new Map<string, AbortController>());
  const audio = useRef<AudioContext | null>(null);
  const live = useRef(true);

  const commit = useCallback((update: (value: MimirHistory) => MimirHistory) => {
    state.current = update(state.current);
    setHistory(state.current);
    if (blockedStorage.current) return;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.current));
      setStorageWarning("");
    } catch {
      setStorageWarning("Não foi possível salvar neste navegador. As alterações estão apenas nesta sessão; libere espaço e tente salvar novamente.");
    }
  }, []);

  useEffect(() => {
    live.current = true;
    const activeRequests = requests.current;
    try {
      const current = localStorage.getItem(HISTORY_KEY);
      const legacy = current === null ? localStorage.getItem(LEGACY_KEY) : null;
      const loaded = current !== null ? decodeHistory(current) : legacy !== null ? decodeHistory(legacy, true) : emptyHistory();
      state.current = loaded;
      setHistory(loaded);
      // Preserve the original legacy key as a migration backup.
      if (legacy !== null) {
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(loaded)); }
        catch { setStorageWarning("Seu histórico foi aberto, mas não foi possível salvar a migração. Libere espaço e tente salvar novamente."); }
      }
    } catch {
      blockedStorage.current = true;
      setStorageWarning("O histórico salvo não pôde ser aberto. O conteúdo original foi preservado. Novas alterações ficarão apenas nesta sessão.");
    }
    setReady(true);
    return () => {
      live.current = false;
      activeRequests.forEach(controller => controller.abort());
      activeRequests.clear();
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  const play = useCallback((kind: "new" | "done", force = false) => {
    if (!force && !state.current.sound) return;
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      void context.resume().then(() => {
        if (!live.current) return;
        const start = context.currentTime;
        [kind === "new" ? 440 : 660, kind === "new" ? 660 : 880].forEach((frequency, i) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0, start + i * .07);
          gain.gain.linearRampToValueAtTime(.035, start + i * .07 + .015);
          gain.gain.exponentialRampToValueAtTime(.0001, start + i * .07 + .16);
          oscillator.connect(gain).connect(context.destination);
          oscillator.start(start + i * .07);
          oscillator.stop(start + i * .07 + .18);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        });
      }).catch(() => {});
    } catch { /* Audio support is optional. */ }
  }, []);

  const patch = useCallback((id: string, update: (chat: MimirConversation) => MimirConversation) => {
    commit(value => updateConversation(value, id, update));
  }, [commit]);

  const create = useCallback(() => {
    const existing = state.current.chats.find(chat => chat.id === state.current.activeChatId && chat.messages.length === 0);
    if (existing) return existing.id;
    const chat = newConversation();
    commit(value => ({ ...value, chats: [chat, ...value.chats], activeChatId: chat.id }));
    play("new");
    return chat.id;
  }, [commit, play]);

  const submit = useCallback(async (chatId?: string, retryId?: string) => {
    if (!ready) return;
    const id = chatId ?? state.current.activeChatId ?? create();
    if (requests.current.has(id)) return;
    const chat = state.current.chats.find(c => c.id === id);
    if (!chat) return;
    const previous = chat.messages.find(msg => msg.id === retryId);
    const query = previous?.retry ?? { text: chat.draft.trim(), collections: [...chat.selectedColecoes], ignoreCache: chat.ignoreCache };
    if (!query.text) return;
    const messageId = previous?.id ?? crypto.randomUUID();
    const controller = new AbortController();
    requests.current.set(id, controller);
    setPending(Array.from(requests.current.keys()));
    patch(id, current => ({ ...current, draft: retryId ? current.draft : "", updatedAt: Date.now(),
      title: current.messages.length === 0 && current.title === "Nova conversa" ? query.text.slice(0, 64) : current.title,
      messages: retryId ? current.messages.map(msg => msg.id === retryId ? { ...msg, status: "interrupted", error: undefined } : msg) :
        [...current.messages, { id: messageId, role: "user", content: query.text, createdAt: Date.now(), retry: query, status: "interrupted" }],
    }));
    try {
      const response = await sendMessage(query.text, query.collections, query.ignoreCache, controller.signal, chat.conversaId);
      if (controller.signal.aborted || !live.current) return;
      const reply: MimirMessage = { id: crypto.randomUUID(), role: "mimir", content: response.resposta, response, createdAt: Date.now(), status: "complete" };
      patch(id, current => ({ ...current, conversaId: response.conversa_id ?? current.conversaId,
        updatedAt: Date.now(), messages: [...current.messages.map(msg => msg.id === messageId ? { ...msg, status: "complete" as const, error: undefined } : msg), reply] }));
      if (state.current.chats.some(c => c.id === id) && document.visibilityState === "visible") play("done");
    } catch (error) {
      if (!live.current) return;
      const failure = !controller.signal.aborted && error instanceof MimirApiError ?
        error.status === 404 && chat.conversaId ? "expired" : error.status === 409 ? "busy" : undefined : undefined;
      patch(id, current => ({ ...current, conversaId: failure === "expired" ? undefined : current.conversaId,
        messages: current.messages.map(msg => msg.id === messageId ?
          { ...msg, status: controller.signal.aborted ? "cancelled" : "error", error: failure } : msg) }));
    } finally {
      if (requests.current.get(id) === controller) requests.current.delete(id);
      if (live.current) setPending(Array.from(requests.current.keys()));
    }
  }, [ready, create, patch, play]);

  return { history, ready, storageWarning, pending, create, patch, submit,
    select: (id: string) => commit(value => ({ ...value, activeChatId: id })),
    cancel: (id: string) => requests.current.get(id)?.abort(),
    remove: (id: string) => {
      requests.current.get(id)?.abort();
      commit(value => {
        const chats = value.chats.filter(chat => chat.id !== id);
        return { ...value, chats, activeChatId: value.activeChatId === id ? chats[0]?.id ?? null : value.activeChatId };
      });
    },
    toggleSound: () => {
      const enabled = !state.current.sound;
      commit(value => ({ ...value, sound: enabled }));
      if (enabled) play("new", true);
    },
    retrySave: () => commit(value => value),
    storageBlocked: blockedStorage.current,
  };
}

