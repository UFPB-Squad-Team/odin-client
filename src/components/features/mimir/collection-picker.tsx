"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { COLECOES_DISPONIVEIS } from "@/core/mimir-service";
import styles from "./mimir.module.css";

export function CollectionPicker({ selected, disabled, onToggle }: {
  selected: string[];
  disabled: boolean;
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 252, maxHeight: 280 });
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const height = window.visualViewport?.height ?? window.innerHeight;
      const width = window.visualViewport?.width ?? window.innerWidth;
      const panelWidth = Math.min(252, width - 24);
      const above = Math.max(0, rect.top - 20);
      const below = Math.max(0, height - rect.bottom - 20);
      const showAbove = above >= Math.min(270, below);
      const maxHeight = Math.min(280, showAbove ? above : below);
      const actualHeight = Math.min(panel.current?.scrollHeight ?? 270, maxHeight);
      setPosition({ left: Math.max(12, Math.min(rect.left, width - panelWidth - 12)),
        top: showAbove ? rect.top - 8 - actualHeight : rect.bottom + 8, width: panelWidth, maxHeight });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); anchor.current?.focus(); }
    };
    place();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open]);

  return <div className={styles.basePicker} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button type="button" ref={anchor} disabled={disabled} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      <SlidersHorizontal size={15} /><span>{selected.length ? `${selected.length} base(s)` : "Todas as bases"}</span><ChevronDown size={12} />
    </button>
    {open && <div ref={panel} id={id} className={styles.baseOptions} style={position} role="group" aria-label="Bases para esta consulta">
      <p>Bases para esta consulta</p>
      {COLECOES_DISPONIVEIS.map(base => <label key={base.id}><input type="checkbox" checked={selected.includes(base.id)} onChange={() => onToggle(base.id)} /><span>{base.label}</span></label>)}
    </div>}
  </div>;
}
