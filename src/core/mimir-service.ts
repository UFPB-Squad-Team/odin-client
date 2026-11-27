const MIMIR_API_URL = process.env.NEXT_PUBLIC_NLP_API_URL as string;


export interface MimirRequest {
  mensagem: string;
  colecoes?: string[];
  ignorar_cache?: boolean;
  conversa_id?: string;
}

export class MimirApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "MimirApiError";
  }
}

export interface MimirResponse {
  resposta: string;
  conversa_id?: string;
  request_id?: string;
  colecoes_consultadas: string[];
  component: "text" | "table";
  payload: Record<string, unknown>[];
  colunas: string[];
  rotulos: string[];
  /** Fonte da resposta: 'dados' | 'rag' | 'conversa' | 'cache' | 'fallback' */
  fonte: string;
  /** Nível de confiança: 'alta' | 'media' | 'baixa' */
  confianca: string;
}

export const COLECOES_DISPONIVEIS = [
  { id: "escolas", label: "Escolas", icon: "🏫" },
  { id: "municipios", label: "Municípios", icon: "🏙️" },
  { id: "bairros", label: "Bairros", icon: "🏘️" },
  { id: "setores", label: "Setores", icon: "📊" },
] as const;

export async function sendMessage(
  message: string,
  colecoes?: string[],
  ignorarCache: boolean = false,
  signal?: AbortSignal,
  conversaId?: string
): Promise<MimirResponse> {
  if (!MIMIR_API_URL) throw new Error("O serviço do Mimir ainda não foi configurado.");
  const body: MimirRequest = { mensagem: message };
  if (conversaId) body.conversa_id = conversaId;
  if (colecoes && colecoes.length > 0) {
    body.colecoes = colecoes;
  }
  if (ignorarCache) {
    body.ignorar_cache = true;
  }

  const res = await fetch(MIMIR_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    // Tenta extrair mensagem de erro do corpo
    let detail = `Erro ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // ignora
    }
    throw new MimirApiError(typeof detail === "string" ? detail : `Erro ${res.status}`, res.status);
  }

  const data: MimirResponse = await res.json();
  if (!data || typeof data.resposta !== "string") throw new Error("O serviço retornou uma resposta inválida.");
  if (data.conversa_id !== undefined && (typeof data.conversa_id !== "string" || !data.conversa_id.trim())) {
    throw new Error("O serviço retornou um identificador de conversa inválido.");
  }
  for (const value of [data.colunas, data.rotulos, data.colecoes_consultadas]) {
    if (value !== undefined && (!Array.isArray(value) || !value.every(item => typeof item === "string"))) {
      throw new Error("O serviço retornou metadados inválidos.");
    }
  }
  if (data.payload !== undefined && (!Array.isArray(data.payload) || !data.payload.every(row => row !== null && typeof row === "object" && !Array.isArray(row)))) {
    throw new Error("O serviço retornou uma tabela inválida.");
  }
  return data;
}
