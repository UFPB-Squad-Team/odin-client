# Mimir — assistente de investigação do Odin

O Mimir é a interface de perguntas sobre dados territoriais do Odin. Seu público inclui pessoas que pesquisam educação, população e condições territoriais. A tela fica em `/mimir`; o botão circular do Observatório abre essa rota.

## Capacidades desta versão

- Consultar escolas, municípios, bairros e setores censitários pelo serviço NLP existente.
- Selecionar uma ou várias bases; nenhuma seleção significa deixar a escolha com o serviço.
- Receber texto e tabelas, ordenar resultados, copiar respostas, baixar tabelas em CSV e exportar conversas em Markdown. A exportação da conversa inclui dados tabulares em JSON para preservar as colunas originais.
- Criar, reabrir, buscar, renomear e excluir conversas. A busca abrange títulos e mensagens e ignora acentos e maiúsculas. O histórico é organizado em Hoje, Ontem e Anteriores, por última atividade.
- Preservar rascunho, filtros e a opção de consultar novamente por conversa. O título inicial vem dos primeiros 64 caracteres da primeira pergunta; títulos manuais aceitam até 100 caracteres.
- Cancelar uma consulta e repetir consultas que falharam ou foram interrompidas, sem duplicar a pergunta. Uma conversa aceita uma consulta por vez; consultas de conversas diferentes são independentes.

**O contexto da IA é mantido pelo backend e vinculado ao chat local.** Na primeira pergunta, o frontend omite `conversa_id`; salva o identificador devolvido pela API na conversa correspondente e o reenvia nos próximos turnos, inclusive após recarregar a página. O frontend não reenvia o texto do histórico como contexto. Chats antigos sem identificador começam um contexto no próximo envio; mensagens anteriores continuam visíveis, mas não são importadas automaticamente para o servidor.

O contexto expira após 30 dias de inatividade no backend, que mantém até 200 turnos e seleciona oito turnos recentes e contexto limitado para o modelo. Em HTTP 404, o frontend preserva as mensagens locais, remove o vínculo expirado e oferece “Iniciar novo contexto”; somente essa nova tentativa envia a pergunta sem identificador. Em HTTP 409, mantém o vínculo e pede que a pessoa aguarde antes de tentar novamente, sem repetição automática. Novas conversas nunca herdam o ID de outro chat. O identificador funciona como credencial de acesso nesta API sem autenticação: não é exibido nem incluído na exportação Markdown. Uma futura integração com contas deve isolá-lo por usuário no gateway e no histórico local.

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

O envelope salvo em `localStorage` usa a chave `odin-mimir-history-v2`, com `version: 2`, `chats`, `activeChatId` e `sound`. Cada conversa tem identificador local, `conversaId` opcional para o contexto no backend, título, mensagens, bases selecionadas, rascunho, preferência de cache e datas completas. O novo campo é opcional, mantendo compatibilidade com históricos existentes sem mudar a versão do armazenamento. Mensagens preservam texto, resposta estruturada e parâmetros necessários à repetição da consulta.

A chave antiga `odin-mimir-chats` é lida apenas quando a chave nova não existe. A migração preserva tabelas e metadados e mantém a chave antiga intacta como cópia de segurança. A leitura ocorre antes de qualquer gravação. Dados inválidos ou versões desconhecidas bloqueiam a sobrescrita naquela sessão e geram aviso; o conteúdo original fica intacto. Não há exclusão automática para liberar espaço. Quando uma gravação falha por falta de espaço, “Tentar salvar” repete a gravação do estado em memória.

**A cópia local do histórico fica neste navegador e nesta origem.** Não há conta nem sincronização entre dispositivos. O backend mantém separadamente os turnos e o contexto conforme seus limites de retenção. Excluir um chat ou limpar os dados do site remove o histórico e o vínculo locais, sem solicitar exclusão da conversa no servidor; exporte conversas importantes antes. Abas simultâneas não são mescladas: evite editar o mesmo histórico em várias abas, pois a última gravação prevalece.

O CSV usa UTF-8 com BOM e separador ponto e vírgula, preserva aspas e quebras de linha e neutraliza células que poderiam ser interpretadas como fórmulas. A ordenação exibida é usada no download.

## Configuração e contrato HTTP

Defina `NEXT_PUBLIC_NLP_API_URL` com o endpoint completo do serviço Mimir antes de iniciar ou compilar o frontend. A variável é pública e não deve conter credenciais. Ausência de configuração não impede abrir a tela ou consultar o histórico; o envio falha com possibilidade de nova tentativa.

A função `sendMessage(message, colecoes?, ignorarCache?, signal?, conversaId?)` mantém compatibilidade com chamadas anteriores. `AbortSignal` é uma opção local de cancelamento. Nos turnos seguintes, o corpo inclui o ID retornado pela API:

```json
{
  "mensagem": "Qual é a população de João Pessoa?",
  "colecoes": ["municipios"],
  "ignorar_cache": true,
  "conversa_id": "c7e03556-b8b4-4a09-a263-e80c3a29b952"
}
```

Os campos opcionais são omitidos quando não utilizados. Resposta esperada:

```json
{
  "resposta": "Dados encontrados...",
  "conversa_id": "c7e03556-b8b4-4a09-a263-e80c3a29b952",
  "colecoes_consultadas": ["municipios"],
  "component": "table",
  "payload": [{ "municipio": "João Pessoa", "populacao": 833932 }],
  "colunas": ["municipio", "populacao"],
  "rotulos": ["Município", "População"],
  "fonte": "rag",
  "confianca": "media"
}
```

O exemplo é ilustrativo, não uma fonte estatística. `component` aceita `text` ou `table`; fontes conhecidas são `dados` (consulta estruturada), `rag` (síntese com evidências), `conversa` (recuperação literal do histórico), `cache` e `fallback`; confiança pode ser `alta`, `media`, `baixa`. A fronteira valida o texto, o identificador de conversa e o formato de tabelas e listas recebidas. Os valores de confiança e origem não são inferidos pelo frontend.

## Validação e evolução

Execute `node --test tests/mimir-history.test.cjs tests/mimir-content.test.cjs tests/mimir-service.test.cjs`, `npm run type-check`, `npm run lint` e `npm run build`. Os testes usam o executor nativo do Node e o TypeScript já instalado, sem adicionar bibliotecas. Verifique também continuidade após recarga, isolamento entre chats, início sem ID, recuperação de 404 e repetição após 409.

Verifique no navegador: temas claro/escuro; criação, recarga e exclusão; rascunhos; busca com acentos; troca de chat durante consulta; cancelamento e repetição; tabelas e downloads; armazenamento indisponível; navegação por teclado; celular; fonte ampliada; movimento reduzido e preferência de som.

Evoluções futuras, fora desta entrega:

1. Paginação e apresentação detalhada dos estados e evidências do novo contrato; esta atualização integra somente o vínculo de contexto e as novas fontes.
2. Ações reais no Observatório: links ou comandos com identificadores territoriais validados, usando contratos públicos do shell.
3. Investigações e análises salvas com sincronização autenticada e estratégia de conflitos entre dispositivos e abas.

Não apresentar botões de funcionalidades futuras como se estivessem operacionais. Não registrar perguntas e respostas em telemetria por padrão.

### Apresentação de respostas e contenção do layout

O frontend renderiza tabelas estruturadas sempre que há `payload`, mesmo se o serviço marcar a resposta como `text`. Tabelas Markdown no texto também recebem ordenação e exportação. Contextos compactos identificados por seções como `# SETORES` ou `=== RESUMOS ===` são organizados em tabelas ou blocos de leitura, sem inferir valores ausentes. Trechos truncados ou não reconhecidos continuam visíveis como texto. A resposta original permanece intacta no histórico e na exportação Markdown.

Títulos se aplicam somente à própria linha; parágrafos extensos mantêm o mesmo tamanho e peso de fonte. A rolagem automática atua apenas no painel de mensagens. Tabelas rolam horizontalmente dentro de sua região, sem ampliar a página. O foco realça todo o compositor, e o seletor de bases ajusta posição e altura ao espaço disponível, fechando com Escape ou ao sair dele.
