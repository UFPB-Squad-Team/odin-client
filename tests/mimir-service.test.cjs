const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const compiled = ts.transpileModule(fs.readFileSync('src/core/mimir-service.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
function service(fetch) {
  const api = {};
  vm.runInNewContext(compiled, { exports: api, process: { env: { NEXT_PUBLIC_NLP_API_URL: 'http://mimir.test/v1/chat' } }, fetch });
  return api;
}
const reply = { resposta: 'Resposta', conversa_id: 'c7e03556-b8b4-4a09-a263-e80c3a29b952', component: 'text', payload: [], colunas: [], rotulos: [], colecoes_consultadas: [], fonte: 'dados', confianca: 'alta' };

test('first turn omits conversation ID and later turns send only their own server ID', async () => {
  const calls = [];
  const api = service(async (url, options) => { calls.push({ url, ...options }); return { ok: true, json: async () => reply }; });
  const response = await api.sendMessage('Quantos municípios tem Sergipe?');
  assert.equal(response.conversa_id, reply.conversa_id);
  assert.deepEqual(JSON.parse(calls[0].body), { mensagem: 'Quantos municípios tem Sergipe?' });
  const controller = new AbortController();
  await api.sendMessage('E na Bahia?', ['municipios'], true, controller.signal, response.conversa_id);
  assert.deepEqual(JSON.parse(calls[1].body), { mensagem: 'E na Bahia?', conversa_id: reply.conversa_id, colecoes: ['municipios'], ignorar_cache: true });
  assert.equal(calls[1].signal, controller.signal);
  await api.sendMessage('Outra conversa');
  assert.equal(Object.hasOwn(JSON.parse(calls[2].body), 'conversa_id'), false);
  assert.equal(Object.hasOwn(JSON.parse(calls[1].body), 'historico'), false);
});

test('HTTP 404 and 409 remain distinguishable from network failures', async () => {
  for (const status of [404, 409]) {
    const api = service(async () => ({ ok: false, status, json: async () => ({ detail: 'Conversa indisponível' }) }));
    await assert.rejects(api.sendMessage('Pergunta'), error => error instanceof api.MimirApiError && error.status === status);
  }
});

test('does not accept malformed server IDs but supports older responses without an ID', async () => {
  const api = service(async () => ({ ok: true, json: async () => ({ ...reply, conversa_id: {} }) }));
  await assert.rejects(api.sendMessage('Pergunta'), /identificador de conversa/);
  const compatible = service(async () => ({ ok: true, json: async () => ({ ...reply, conversa_id: undefined }) }));
  assert.equal((await compatible.sendMessage('Pergunta')).conversa_id, undefined);
});
