# Mimir — assistente de investigação do Odin

O Mimir é a interface de perguntas sobre dados territoriais do Odin. Seu público inclui pessoas que pesquisam educação, população e condições territoriais. A tela fica em `/mimir`; o botão circular do Observatório abre essa rota.

## Capacidades desta versão

- Consultar escolas, municípios, bairros e setores censitários pelo serviço NLP existente.
- Selecionar uma ou várias bases; nenhuma seleção significa deixar a escolha com o serviço.
- Receber texto e tabelas, ordenar resultados, copiar respostas, baixar tabelas em CSV e exportar conversas em Markdown. A exportação da conversa inclui dados tabulares em JSON para preservar as colunas originais.
- Criar, reabrir, buscar, renomear e excluir conversas. A busca abrange títulos e mensagens e ignora acentos e maiúsculas. O histórico é organizado em Hoje, Ontem e Anteriores, por última atividade.
- Preservar rascunho, filtros e a opção de consultar novamente por conversa. O título inicial vem dos primeiros 64 caracteres da primeira pergunta; títulos manuais aceitam até 100 caracteres.
- Cancelar uma consulta e repetir consultas que falharam ou foram interrompidas, sem duplicar a pergunta. Uma conversa aceita uma consulta por vez; consultas de conversas diferentes são independentes.

**Histórico salvo não é memória contextual da IA.** A API recebe cada pergunta isoladamente. Para continuidade, inclua explicitamente o município, indicador e demais dados relevantes na próxima pergunta. O serviço não recebe automaticamente as mensagens anteriores.

## Fluxos e estados

A entrada apresenta o símbolo do Mimir, um compositor e quatro sugestões. Cada sugestão preenche o rascunho e seleciona sua base, sem enviar. A primeira edição cria uma conversa para preservar também o rascunho. O primeiro envio gera o título. “Nova conversa” cria imediatamente um registro vazio; se a conversa ativa já estiver vazia, ela é reutilizada.

Ao enviar, a pergunta é salva antes da chamada HTTP. A resposta pertence ao identificador da conversa de origem, mesmo que outra conversa esteja aberta. Excluir uma conversa cancela sua requisição e não permite que uma resposta tardia a recrie. Recarregar durante uma consulta preserva a pergunta e oferece nova tentativa.

“Consultar novamente” envia `ignorar_cache: true`, solicitando ao serviço que não reutilize uma resposta anterior. Os metadados de origem, bases e confiança só aparecem quando recebidos. A interface não afirma que o servidor está online nem preenche alta confiança por padrão.

A rolagem acompanha mensagens quando a pessoa está próxima do final. Ao ler mensagens anteriores, novas atualizações oferecem “Ir para o final”. Erros de rede e respostas inválidas apresentam nova tentativa. Falhas de cópia são informadas junto ao botão.

## Identidade visual e acessibilidade

A direção “Odin com presença” usa os tokens globais de fundo, painel, texto, borda e ciano; o tema acompanha o Odin, inclusive a preferência do sistema. A tipografia é Geist. O símbolo circular do Mimir é compartilhado com seu botão de acesso; a marca Odin utiliza o arquivo de logo existente.

Referências fornecidas pelo usuário: composição central e entrada do Replit, leitura e organização lateral do Pi e hierarquia de navegação do Contra. A síntese preserva a paleta do Odin, sem reproduzir as cores ou fontes dessas referências. Não foi utilizada pesquisa no Refero.

As órbitas estáticas da entrada são o detalhe de identidade. Transições de 180–220 ms ficam restritas a elementos de interface. `prefers-reduced-motion` elimina animações e transições. A resposta surge completa: não há simulação de streaming.

A sidebar é recolhível no desktop e modal no celular, com Escape e controle nativo de foco. Diálogos de renomeação e exclusão também são modais. Tabelas têm cabeçalhos ordenáveis por teclado e região de rolagem própria. A tela respeita a escala de fonte do Odin. Enter envia; Shift+Enter cria uma linha; composição de texto não dispara envio.

Os dois efeitos sonoros são gerados localmente via Web Audio, sem downloads: criação de conversa e conclusão de resposta. Começam desligados, dependem de ativação explícita e podem ser silenciados no cabeçalho. A preferência é salva; não há música contínua. Falhas de suporte a áudio não impedem o uso do chat.

## Arquitetura e persistência

- `src/components/features/mimir/mimir-chat.tsx`: composição da tela, mensagens, tabela, navegação e diálogos.
- `mimir.module.css`: estilos locais; não injeta resets globais nem redefine tokens do Odin.
- `use-mimir.ts`: estado único das conversas, ciclo das requisições, persistência e áudio.
- `mimir-icon.tsx`: símbolo compartilhado.
- `src/core/mimir-history.ts`: tipos, leitura validada, migração, atualização por identificador, busca e CSV.
- `src/core/mimir-service.ts`: fronteira HTTP, sem dependência do shell ou dos módulos de domínio.

O envelope salvo em `localStorage` usa a chave `odin-mimir-history-v2`, com `version: 2`, `chats`, `activeChatId` e `sound`. Cada conversa tem identificador, título, mensagens, bases selecionadas, rascunho, preferência de cache e datas completas. Mensagens preservam texto, resposta estruturada e parâmetros necessários à repetição da consulta.

A chave antiga `odin-mimir-chats` é lida apenas quando a chave nova não existe. A migração preserva tabelas e metadados e mantém a chave antiga intacta como cópia de segurança. A leitura ocorre antes de qualquer gravação. Dados inválidos ou versões desconhecidas bloqueiam a sobrescrita naquela sessão e geram aviso; o conteúdo original fica intacto. Não há exclusão automática para liberar espaço. Quando uma gravação falha por falta de espaço, “Tentar salvar” repete a gravação do estado em memória.

**Os dados ficam somente neste navegador e nesta origem.** Não há conta, sincronização entre dispositivos ou backup remoto. Limpar os dados do site remove o histórico; exporte conversas importantes antes. Abas simultâneas não são mescladas: evite editar o mesmo histórico em várias abas, pois a última gravação prevalece.

O CSV usa UTF-8 com BOM e separador ponto e vírgula, preserva aspas e quebras de linha e neutraliza células que poderiam ser interpretadas como fórmulas. A ordenação exibida é usada no download.

## Configuração e contrato HTTP

Defina `NEXT_PUBLIC_NLP_API_URL` com o endpoint completo do serviço Mimir antes de iniciar ou compilar o frontend. A variável é pública e não deve conter credenciais. Ausência de configuração não impede abrir a tela ou consultar o histórico; o envio falha com possibilidade de nova tentativa.

A função `sendMessage(message, colecoes?, ignorarCache?, signal?)` mantém compatibilidade com chamadas anteriores. `AbortSignal` é uma opção local de cancelamento, sem mudança no corpo enviado:

```json
{
  "mensagem": "Qual é a população de João Pessoa?",
  "colecoes": ["municipios"],
  "ignorar_cache": true
}
```

Os campos opcionais são omitidos quando não utilizados. Resposta esperada:

```json
{
  "resposta": "Dados encontrados...",
  "colecoes_consultadas": ["municipios"],
  "component": "table",
  "payload": [{ "municipio": "João Pessoa", "populacao": 833932 }],
  "colunas": ["municipio", "populacao"],
  "rotulos": ["Município", "População"],
  "fonte": "rag",
  "confianca": "media"
}
```

O exemplo é ilustrativo, não uma fonte estatística. `component` aceita `text` ou `table`; fontes conhecidas são `rag`, `cache`, `fallback`; confiança pode ser `alta`, `media`, `baixa`. A fronteira valida o texto e o formato de tabelas e listas recebidas. Os valores de confiança e origem não são inferidos pelo frontend.

## Validação e evolução

Execute `node --test tests/mimir-history.test.cjs tests/mimir-content.test.cjs`, `npm run type-check`, `npm run lint` e `npm run build`. Os testes usam o executor nativo do Node e o TypeScript já instalado, sem adicionar bibliotecas.

Verifique no navegador: temas claro/escuro; criação, recarga e exclusão; rascunhos; busca com acentos; troca de chat durante consulta; cancelamento e repetição; tabelas e downloads; armazenamento indisponível; navegação por teclado; celular; fonte ampliada; movimento reduzido e preferência de som.

Evoluções futuras, fora desta entrega:

1. Memória contextual no backend: definir sessões, envio de contexto, limites e expiração antes de alterar o contrato.
2. Ações reais no Observatório: links ou comandos com identificadores territoriais validados, usando contratos públicos do shell.
3. Investigações e análises salvas com sincronização autenticada e estratégia de conflitos entre dispositivos e abas.

Não apresentar botões de funcionalidades futuras como se estivessem operacionais. Não registrar perguntas e respostas em telemetria por padrão.

### Apresentação de respostas e contenção do layout

O frontend renderiza tabelas estruturadas sempre que há `payload`, mesmo se o serviço marcar a resposta como `text`. Tabelas Markdown no texto também recebem ordenação e exportação. Contextos compactos identificados por seções como `# SETORES` ou `=== RESUMOS ===` são organizados em tabelas ou blocos de leitura, sem inferir valores ausentes. Trechos truncados ou não reconhecidos continuam visíveis como texto. A resposta original permanece intacta no histórico e na exportação Markdown.

Títulos se aplicam somente à própria linha; parágrafos extensos mantêm o mesmo tamanho e peso de fonte. A rolagem automática atua apenas no painel de mensagens. Tabelas rolam horizontalmente dentro de sua região, sem ampliar a página. O foco realça todo o compositor, e o seletor de bases ajusta posição e altura ao espaço disponível, fechando com Escape ou ao sair dele.