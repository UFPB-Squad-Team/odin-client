"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowUp, ArrowUpRight, Building2, Check, ChevronDown, Copy, Download, MapPin, Menu, MessageSquare, MoreHorizontal, PanelLeftClose, Plus, Search, SlidersHorizontal, Square, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { COLECOES_DISPONIVEIS } from "@/core/mimir-service";
import { normalizeSearch, tableCsv } from "@/core/mimir-history";
import type { MimirConversation, MimirMessage } from "@/core/mimir-history";
import { parseMimirContent, responseTable } from "@/core/mimir-content";
import type { MimirTable } from "@/core/mimir-content";
import { CollectionPicker } from "./collection-picker";
import { MimirIcon } from "./mimir-icon";
import { useMimir } from "./use-mimir";
import styles from "./mimir.module.css";

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function InlineText({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith("`") ? <code key={i}>{part.slice(1, -1)}</code> : part)}</>;
}

function ResponseText({ content, plain = false }: { content: string; plain?: boolean }) {
  const blocks = useMemo(() => parseMimirContent(content), [content]);
  if (plain) return <div className={styles.prose}><p>{content}</p></div>;
  return <div className={styles.prose}>{blocks.map((block, i) => {
    if (block.type === "code") return <pre key={i}><code>{block.text}</code></pre>;
    if (block.type === "heading") return <h3 key={i}><InlineText text={block.text} /></h3>;
    if (block.type === "table") return <ResultTable key={i} table={block.table} />;
    if (block.type === "list") {
      const List = block.ordered ? "ol" : "ul";
      return <List key={i}>{block.items.map((item, j) => <li key={j}><InlineText text={item} /></li>)}</List>;
    }
    return <p key={i}><InlineText text={block.text} /></p>;
  })}</div>;
}

function ResultTable({ table }: { table: MimirTable }) {
  const [sort, setSort] = useState<{ key: string; direction: number } | null>(null);
  const { rows, columns, labels } = table;
  if (!columns.length) return null;
  const sorted = [...rows].sort((a, b) => {
    if (!sort) return 0;
    const left = a[sort.key], right = b[sort.key];
    if (left == null) return right == null ? 0 : 1;
    if (right == null) return -1;
    return sort.direction * (typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), "pt-BR", { numeric: true }));
  });
  return <div className={styles.result}>
    <div className={styles.resultHeader}><span>{rows.length.toLocaleString("pt-BR")} registros</span><button onClick={() => download("mimir-dados.csv", tableCsv(columns, labels, sorted), "text/csv;charset=utf-8")}><Download size={14} /> Exportar CSV</button></div>
    <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Tabela de resultados, role horizontalmente para ver todas as colunas">
      <table><caption className="sr-only">Dados retornados pelo Mimir</caption><thead><tr>{columns.map((column, i) => <th key={column} aria-sort={sort?.key === column ? sort.direction === 1 ? "ascending" : "descending" : "none"}><button onClick={() => setSort({ key: column, direction: sort?.key === column ? -sort.direction : 1 })}>{labels[i] || column}<ChevronDown size={13} style={{ transform: sort?.key === column && sort.direction === -1 ? "rotate(180deg)" : undefined }} /></button></th>)}</tr></thead>
        <tbody>{sorted.map((row, index) => <tr key={index}>{columns.map(column => <td key={column}>{row[column] == null ? "—" : typeof row[column] === "number" ? row[column].toLocaleString("pt-BR") : <InlineText text={String(row[column])} />}</td>)}</tr>)}</tbody></table>
    </div>
  </div>;
}

function Message({ message, busy, onRetry }: { message: MimirMessage; busy: boolean; onRetry: () => void }) {
  const [copyState, setCopyState] = useState("");
  const user = message.role === "user";
  const response = message.response;
  const table = responseTable(response);
  const source = response?.fonte ? ({ dados: "Consulta às bases", rag: "Síntese com evidências", conversa: "Histórico da conversa", cache: "Resposta reutilizada", fallback: "Resposta alternativa" }[response.fonte] ?? "") : "";
  const confidence = response?.confianca ? ({ alta: "Alta confiança", media: "Confiança média", baixa: "Baixa confiança" }[response.confianca] ?? "") : "";
  return <article className={`${styles.message} ${user ? styles.userMessage : ""}`} aria-label={user ? "Sua pergunta" : "Resposta do Mimir"}>
    {!user && <div className={styles.messageAuthor}><MimirIcon size={22} /><strong>Mimir</strong><span>ODIN</span></div>}
    <div className={user ? styles.userContent : styles.responseContent}><ResponseText content={message.content} plain={user} />{!user && table && <ResultTable table={table} />}</div>
    {!user && <>
      {(source || confidence || response?.colecoes_consultadas?.length) && <div className={styles.metadata}>{source && <span>{source}</span>}{response?.colecoes_consultadas?.map(base => <span key={base}>{COLECOES_DISPONIVEIS.find(c => c.id === base)?.label ?? base}</span>)}{confidence && <span data-confidence={response?.confianca}>{confidence}</span>}</div>}
      <div className={styles.messageActions}><button onClick={async () => { try { await navigator.clipboard.writeText(message.content); setCopyState("Copiado"); } catch { setCopyState("Não foi possível copiar"); } }}>{copyState === "Copiado" ? <Check size={14} /> : <Copy size={14} />}{copyState || "Copiar resposta"}</button><time dateTime={new Date(message.createdAt).toISOString()}>{new Date(message.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</time></div><span role="status" className="sr-only">{copyState}</span>
    </>}
    {user && message.status !== "complete" && !busy && message.retry && <div className={styles.requestError} role="status"><span>{message.status === "cancelled" ? "Consulta cancelada." : message.error === "expired" ? "O contexto desta conversa expirou ou não existe mais. Seu histórico local foi preservado. Tente novamente para iniciar um novo contexto." : message.error === "busy" ? "Há uma mensagem em andamento nesta conversa. Aguarde antes de tentar novamente." : message.status === "error" ? "Não foi possível consultar o Mimir. Tente novamente em instantes." : "A consulta foi interrompida antes de terminar."}</span><button onClick={onRetry}>{message.error === "expired" ? "Iniciar novo contexto" : "Tentar novamente"}</button></div>}
  </article>;
}

function dateGroup(timestamp: number) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  return timestamp >= +today ? "Hoje" : timestamp >= +yesterday ? "Ontem" : "Anteriores";
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className={styles.dialog} onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.dialogHeading}><h2>{title}</h2><button aria-label="Fechar diálogo" onClick={onClose}><X size={20} /></button></div>{children}
  </dialog>;
}

const suggestions = [
  { base: "escolas", label: "Explorar escolas", text: "Quais escolas de João Pessoa têm dados de IDEB disponíveis?", icon: Building2 },
  { base: "municipios", label: "Conhecer municípios", text: "Qual é a população dos municípios da Paraíba?", icon: MapPin },
  { base: "bairros", label: "Investigar bairros", text: "Liste os bairros de João Pessoa e seus dados disponíveis.", icon: Search },
  { base: "setores", label: "Entender o território", text: "Quais dados estão disponíveis para os setores censitários de João Pessoa?", icon: SlidersHorizontal },
];

export function MimirChat() {
  const mimir = useMimir();
  const { history, ready, pending } = mimir;
  const chat = history.chats.find(c => c.id === history.activeChatId);
  const busy = !!chat && pending.includes(chat.id);
  const empty = !chat?.messages.length;
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ kind: "rename" | "delete"; chat: MimirConversation } | null>(null);
  const [title, setTitle] = useState("");
  const [newMessages, setNewMessages] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const mobilePanel = useRef<HTMLDialogElement>(null);
  const nearBottom = useRef(true);

  useEffect(() => {
    if (mobileOpen) mobilePanel.current?.showModal(); else mobilePanel.current?.close();
  }, [mobileOpen]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 769px)");
    const close = () => { if (query.matches) setMobileOpen(false); };
    query.addEventListener("change", close);
    return () => query.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    nearBottom.current = true; setNewMessages(false);
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "instant" }));
  }, [chat?.id]);
  useEffect(() => {
    if (nearBottom.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    else setNewMessages(true);
  }, [chat?.messages.length, busy]);
  useEffect(() => {
    if (!composer.current) return;
    composer.current.style.height = "auto";
    composer.current.style.height = `${Math.min(composer.current.scrollHeight, 180)}px`;
  }, [chat?.draft]);

  const editChat = (update: (current: MimirConversation) => MimirConversation) => {
    if (!ready) return;
    const id = chat?.id ?? mimir.create(); mimir.patch(id, update);
  };
  const newChat = () => { mimir.create(); setMobileOpen(false); composer.current?.focus(); };
  const exportChat = () => {
    if (!chat) return;
    const fence = String.fromCharCode(96).repeat(3);
    download("mimir-conversa.md", `# ${chat.title}\n\n` + chat.messages.map(msg => `## ${msg.role === "user" ? "Você" : "Mimir"}\n\n${msg.content}\n\n` + (msg.response?.payload?.length ? `Dados da tabela:\n\n${fence}json\n${JSON.stringify(msg.response.payload, null, 2)}\n${fence}\n\n` : "")).join(""), "text/markdown;charset=utf-8");
  };
  const filtered = [...history.chats].sort((a, b) => b.updatedAt - a.updatedAt).filter(c => normalizeSearch(c.title + " " + c.messages.map(m => m.content).join(" ")).includes(normalizeSearch(search)));
  const sidebar = <>
    <div className={styles.brand}><Link href="/" aria-label="Página inicial do Odin"><Image src="/odin-logo.png" unoptimized alt="" width={36} height={36} /><strong>ODIN<span>Observatório de dados</span></strong></Link><button className={styles.iconButton} aria-label="Recolher histórico" onClick={() => { setSidebarOpen(false); setMobileOpen(false); }}><PanelLeftClose size={18} /></button></div>
    <button className={styles.newChat} onClick={newChat} disabled={!ready}><Plus size={17} /> Nova conversa <span>↗</span></button>
    <label className={styles.search}><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar conversas" aria-label="Buscar conversas" />{search && <button aria-label="Limpar busca" onClick={() => setSearch("")}><X size={14} /></button>}</label>
    <nav aria-label="Histórico de conversas" className={styles.history}>
      {!ready ? <p className={styles.historyHint}>Carregando histórico…</p> : !filtered.length ? <p className={styles.historyHint}>{search ? "Nenhuma conversa encontrada." : "Suas investigações começam aqui. Crie uma conversa para explorar os dados."}</p> : ["Hoje", "Ontem", "Anteriores"].map(group => {
        const entries = filtered.filter(c => dateGroup(c.updatedAt) === group);
        return entries.length ? <section key={group}><h2>{group}</h2>{entries.map(c => <div className={`${styles.chatRow} ${chat?.id === c.id ? styles.selected : ""}`} key={c.id}>
          <button aria-current={chat?.id === c.id ? "page" : undefined} onClick={() => { mimir.select(c.id); setMobileOpen(false); }}><MessageSquare size={15} /><span>{c.title}</span>{pending.includes(c.id) && <span className={styles.pendingDot} aria-label="Consultando" />}</button>
          <details className={styles.chatMenu}><summary aria-label={`Opções de ${c.title}`}><MoreHorizontal size={16} /></summary><div><button onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); setTitle(c.title); setModal({ kind: "rename", chat: c }); }}>Renomear</button><button onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); setModal({ kind: "delete", chat: c }); }}>Excluir</button></div></details>
        </div>)}</section> : null;
      })}
    </nav>
    <div className={styles.sidebarFooter}><div><span className={styles.localDot} /><span>Histórico neste navegador</span></div><p>Suas conversas ficam salvas neste dispositivo.</p><Link href="/observatorio"><ArrowLeft size={15} /> Explorar Observatório <ArrowUpRight size={15} /></Link></div>
  </>;
  const composerElement = <div className={styles.composerWrap}>
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); void mimir.submit(); }}>
      <textarea ref={composer} aria-label="Sua pergunta para o Mimir" placeholder="Pergunte, explore, conecte os dados…" rows={2} disabled={!ready} value={chat?.draft ?? ""} onChange={event => editChat(c => ({ ...c, draft: event.target.value }))} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy) void mimir.submit(); } }} />
      <div className={styles.composerToolbar}><CollectionPicker selected={chat?.selectedColecoes ?? []} disabled={!ready} onToggle={id => editChat(c => ({ ...c, selectedColecoes: c.selectedColecoes.includes(id) ? c.selectedColecoes.filter(value => value !== id) : [...c.selectedColecoes, id] }))} />
        <label className={styles.cacheToggle} title="Faz uma nova consulta sem reutilizar uma resposta anterior"><input type="checkbox" checked={chat?.ignoreCache ?? false} onChange={event => editChat(c => ({ ...c, ignoreCache: event.target.checked }))} /><span>Consultar novamente</span></label>
        {busy ? <button type="button" className={styles.send} aria-label="Cancelar consulta" onClick={() => chat && mimir.cancel(chat.id)}><Square size={17} fill="currentColor" /></button> : <button className={styles.send} aria-label="Enviar pergunta" disabled={!ready || !chat?.draft.trim()}><ArrowUp size={21} /></button>}
      </div>
    </form><p className={styles.composerNote}>Mimir pode cometer erros. Confira as informações nas bases de origem.</p>
  </div>;

  return <div className={styles.root}>
    {sidebarOpen && <aside className={styles.sidebar}>{sidebar}</aside>}
    <dialog ref={mobilePanel} className={styles.mobileSidebar} onCancel={() => setMobileOpen(false)} onClick={event => { if (event.target === event.currentTarget) setMobileOpen(false); }}><div>{sidebar}</div></dialog>
    <main id="conteudo-principal" className={styles.main}>
      <header className={styles.header}><div className={styles.headerIdentity}><button className={`${styles.iconButton} ${styles.mobileMenu}`} aria-label="Abrir histórico" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>{!sidebarOpen && <button className={`${styles.iconButton} ${styles.desktopMenu}`} aria-label="Abrir histórico" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>}<MimirIcon size={27} /><div><strong>Mimir <span>/ ODIN</span></strong><p>{empty ? "Seu ponto de partida para os dados" : chat?.title}</p></div></div><div className={styles.headerActions}>{!empty && <button className={styles.iconButton} onClick={exportChat} aria-label="Exportar conversa em Markdown" title="Exportar conversa"><ArrowDownToLine size={18} /></button>}<button className={styles.iconButton} onClick={mimir.toggleSound} disabled={!ready} aria-pressed={history.sound} aria-label={history.sound ? "Desativar efeitos sonoros" : "Ativar efeitos sonoros"} title={history.sound ? "Sons ativados" : "Sons desativados"}>{history.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button><ThemeToggle /></div></header>
      {mimir.storageWarning && <div role="alert" className={styles.storageWarning}>{mimir.storageWarning}{!mimir.storageBlocked && <button onClick={mimir.retrySave}>Tentar salvar</button>}</div>}
      {empty ? <div className={styles.welcome}>
        <div className={styles.welcomeContent}><div className={styles.orbit}><span /><span /><MimirIcon size={66} /></div><p className={styles.eyebrow}>INTELIGÊNCIA TERRITORIAL · ODIN</p><h1>O que vamos<br /><span>investigar hoje?</span></h1><p className={styles.welcomeDescription}>Um novo olhar para os dados do Nordeste.<br />Explore territórios, faça perguntas e encontre conexões.</p>
          {composerElement}
          <div className={styles.suggestions}>{suggestions.map(suggestion => <button key={suggestion.base} disabled={!ready} onClick={() => { editChat(c => ({ ...c, draft: suggestion.text, selectedColecoes: [suggestion.base] })); composer.current?.focus(); }}><suggestion.icon size={18} /><span>{suggestion.label}</span><ArrowUpRight size={15} /></button>)}</div>
          <p className={styles.welcomeFoot}>Escolas <span>·</span> Municípios <span>·</span> Bairros <span>·</span> Setores censitários</p>
        </div><span className={styles.canvasCoordinate} aria-hidden="true">DADOS QUE APROXIMAM. CONHECIMENTO QUE TRANSFORMA.</span>
      </div> : <>
        <div className={styles.messages} ref={scroller} onScroll={() => { const el = scroller.current; nearBottom.current = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 100; if (nearBottom.current) setNewMessages(false); }}><div className={styles.messageColumn}>
          <p className={styles.conversationDate}>{new Date(chat!.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}</p>
          {chat!.messages.map(message => <Message key={message.id} message={message} busy={busy} onRetry={() => void mimir.submit(chat!.id, message.id)} />)}
          {busy && <div className={styles.loading} role="status"><MimirIcon size={22} /><span>Consultando as bases<span className={styles.loadingDots}>…</span></span></div>}<div ref={bottom} />
        </div></div>
        {newMessages && <button className={styles.jump} onClick={() => { nearBottom.current = true; scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "instant" }); setNewMessages(false); }}><ArrowDown size={15} /> Ir para o final</button>}
        {composerElement}
      </>}
    </main>
    {modal && <Modal title={modal.kind === "rename" ? "Renomear conversa" : "Excluir conversa?"} onClose={() => setModal(null)}>{modal.kind === "rename" ? <form onSubmit={event => { event.preventDefault(); if (title.trim()) { mimir.patch(modal.chat.id, c => ({ ...c, title: title.trim() })); setModal(null); } }}><label className={styles.renameLabel}>Título<input autoFocus maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></label><div className={styles.dialogButtons}><button type="button" onClick={() => setModal(null)}>Cancelar</button><button className={styles.confirm} disabled={!title.trim()}>Salvar título</button></div></form> : <><p>A conversa “{modal.chat.title}” será removida deste navegador. Essa ação não pode ser desfeita.</p><div className={styles.dialogButtons}><button autoFocus onClick={() => setModal(null)}>Cancelar</button><button className={styles.danger} onClick={() => { mimir.remove(modal.chat.id); setModal(null); }}><Trash2 size={15} /> Excluir conversa</button></div></>}</Modal>}
  </div>;
}
