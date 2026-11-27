const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
const compiled = ts.transpileModule(fs.readFileSync('src/core/mimir-history.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(compiled, { exports: exportsObject, crypto: require('node:crypto').webcrypto, Date, Set });
const { decodeHistory, emptyHistory, newConversation, updateConversation, normalizeSearch, tableCsv } = exportsObject;
const roundTrip = value => JSON.parse(JSON.stringify(value));

test('migrates legacy tables, metadata and selected bases without changing the original data', () => {
  const legacy = [{ id: 'old', title: 'João Pessoa', createdAt: 1000, updatedAt: 2000, selectedColecoes: ['escolas'], messages: [{ id: 1, role: 'mimir', content: 'Dados', component: 'table', payload: [{ cidade: 'João Pessoa' }], colunas: ['cidade'], rotulos: ['Cidade'], fonte_backend: 'cache', confianca_backend: 'baixa' }] }];
  const raw = JSON.stringify(legacy);
  const history = decodeHistory(raw, true);
  assert.equal(history.activeChatId, 'old');
  assert.equal(history.chats[0].messages[0].response.fonte, 'cache');
  assert.equal(history.chats[0].messages[0].response.confianca, 'baixa');
  assert.equal(history.chats[0].messages[0].response.payload[0].cidade, 'João Pessoa');
  assert.equal(JSON.stringify(legacy), raw);
  assert.deepEqual(roundTrip(decodeHistory(JSON.stringify(history))), roundTrip(history));
});

test('rejects broken, unsupported, duplicate and malformed histories instead of silently discarding them', () => {
  for (const raw of ['{broken', '{}', '{"version":3,"chats":[]}', '{"version":2,"chats":[{}]}']) assert.throws(() => decodeHistory(raw));
  const chat = newConversation();
  assert.throws(() => decodeHistory(JSON.stringify({ version: 2, chats: [chat, chat] })));
  chat.messages = [{ id: 'x', role: 'mimir', content: 'x', createdAt: 1, response: { payload: 'invalid' } }];
  assert.throws(() => decodeHistory(JSON.stringify({ version: 2, chats: [chat] })));
});

test('updates the origin chat independently of which conversation is currently selected', () => {
  const first = newConversation(), second = newConversation();
  const initial = { ...emptyHistory(), chats: [first, second], activeChatId: second.id };
  const updated = updateConversation(initial, first.id, chat => ({ ...chat, messages: [{ id: 'answer', role: 'mimir', content: 'Resposta', createdAt: 100 }] }));
  assert.equal(updated.activeChatId, second.id);
  assert.equal(updated.chats[0].messages.length, 1);
  assert.equal(updated.chats[1].messages.length, 0);
  assert.equal(initial.chats[0].messages.length, 0);
  assert.equal(updateConversation({ ...updated, chats: [second] }, first.id, () => first).chats.length, 1);
});

test('round trips draft, sound, query retry parameters and chooses an existing active chat', () => {
  const chat = newConversation();
  chat.conversaId = 'c7e03556-b8b4-4a09-a263-e80c3a29b952';
  chat.draft = 'Rascunho'; chat.ignoreCache = true;
  chat.messages = [{ id: 'q', role: 'user', content: 'Pergunta', createdAt: 1, status: 'interrupted', retry: { text: 'Pergunta', collections: ['bairros'], ignoreCache: true } }];
  const history = decodeHistory(JSON.stringify({ version: 2, chats: [chat], activeChatId: 'deleted', sound: true }));
  assert.equal(history.activeChatId, chat.id);
  assert.equal(history.sound, true);
  assert.equal(history.chats[0].draft, 'Rascunho');
  assert.equal(history.chats[0].conversaId, chat.conversaId);
  assert.deepEqual(roundTrip(history.chats[0].messages[0].retry), { text: 'Pergunta', collections: ['bairros'], ignoreCache: true });
});

test('server context is isolated per chat and absent from old or new conversations', () => {
  const first = newConversation(), second = newConversation();
  first.conversaId = 'c7e03556-b8b4-4a09-a263-e80c3a29b952';
  const stored = decodeHistory(JSON.stringify({ ...emptyHistory(), chats: [first, second], activeChatId: second.id }));
  assert.equal(stored.chats[0].conversaId, first.conversaId);
  assert.equal(stored.chats[1].conversaId, undefined);
  first.messages = [{ id: 'expired', role: 'user', content: 'Pergunta', createdAt: 1, status: 'error', error: 'expired' }];
  const reset = updateConversation({ ...stored, chats: [first, second] }, first.id, chat => ({ ...chat, conversaId: undefined }));
  const reloaded = decodeHistory(JSON.stringify(reset));
  assert.equal(reloaded.chats[0].conversaId, undefined);
  assert.equal(reloaded.chats[0].messages[0].error, 'expired');
  assert.equal(reloaded.chats[0].messages[0].content, 'Pergunta');
});

test('search handles accents and CSV escapes quotes, line breaks, separators and formulas', () => {
  assert.equal(normalizeSearch('MUNICÍPIOS de João'), 'municipios de joao');
  const csv = tableCsv(['nome', 'valor'], ['Nome', 'Valor'], [{ nome: 'João; "Centro"\nPB', valor: '=HYPERLINK("x")' }]);
  assert.ok(csv.startsWith('\uFEFF"Nome";"Valor"\r\n'));
  assert.ok(csv.includes('"João; ""Centro""\nPB"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""x"")"'));
});
