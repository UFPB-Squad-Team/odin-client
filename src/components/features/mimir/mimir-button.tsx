"use client";

import Link from "next/link";
import { MimirIcon } from "./mimir-icon";

export function MimirButton() {
  return <Link href="/mimir" aria-label="Pergunte ao Mimir - Assistente IA do ODIN" className="group fixed bottom-6 right-6 z-50 flex size-14 items-center justify-center rounded-full border border-cyan-600/30 bg-white text-cyan-600 shadow-lg transition duration-200 hover:scale-105 hover:shadow-cyan-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transform-none dark:border-cyan-400/30 dark:bg-zinc-900 dark:text-cyan-400">
    <MimirIcon size={30} />
    <span className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">Pergunte ao Mimir</span>
  </Link>;
}
