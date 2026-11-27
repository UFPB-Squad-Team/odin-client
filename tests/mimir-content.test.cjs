const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const api = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/core/mimir-content.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: api });
const { parseMimirContent, responseTable } = api;

test('a heading applies only to its line, never an entire response', () => {
  const blocks = parseMimirContent('# SETORES\nTexto extenso sem formatação.\nOutro parágrafo.');
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].text, 'SETORES');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[1].text, 'Texto extenso sem formatação.\nOutro parágrafo.');
});

test('renders Markdown tables returned as text, preserving escaped pipes and formatting', () => {
  const blocks = parseMimirContent('Veja os dados:\n\n| Município | População |\n| :--- | ---: |\n| João Pessoa | 833932 |\n| Bairro \\| Centro | **12** |\n\nFonte: IBGE.');
  const table = blocks.find(b => b.type === 'table').table;
  assert.equal(table.rows[1].column_0, 'Bairro | Centro');
  assert.equal(table.rows[1].column_1, '**12**');
  assert.equal(blocks[blocks.length - 1].text, 'Fonte: IBGE.');
});

test('renders the compact sectors shown in the screenshot without inventing or dropping values', () => {
  const blocks = parseMimirContent('# SETORES\n[1] 250750705001007 | Ar:Mangabeira | Mun:João Pessoa | Pop:599 | Analf:6.7% | Fonte:IBGE Censo Demográfico 2022\n[2] 240580105000032 | Ar:João Câmara | Mun:João Câmara | Pop:389 | Agua:42.3%\n[3] trecho incompleto | Pop:12 | Analf...');
  const table = blocks.find(b => b.type === 'table').table;
  assert.equal(table.rows.length, 2);
  assert.equal(table.rows[0].Registro, '250750705001007');
  assert.equal(table.rows[0].Pop, '599');
  assert.equal(table.rows[1].Agua, '42.3%');
  assert.equal(table.labels[0], 'Código do setor');
  assert.ok(blocks.some(b => b.type === 'paragraph' && b.text.includes('trecho incompleto')));
});

test('formats raw state summaries into headings and lists while keeping their actual values', () => {
  const blocks = parseMimirContent('=== RESUMOS ===\n[1] ## Resumo do Estado: Sergipe (SE) ### Demografia - População total: 2.210.004 - Total de municípios: 75 ### Indicadores Sociais - Água rede geral: 59.3%\n[2] ## Resumo do Estado: Paraíba (PB) ### Demografia - População total: 3.974.687');
  assert.equal(blocks[1].text, 'Resumo do Estado: Sergipe (SE)');
  assert.ok(blocks.some(b => b.type === 'list' && b.items.includes('População total: 2.210.004')));
  assert.ok(blocks.some(b => b.type === 'list' && b.items.includes('Água rede geral: 59.3%')));
});

test('fenced Markdown remains code and ordinary pipe-separated prose is not guessed into a table', () => {
  const text = '# SETORES\n```text\n[1] ## exemplo ### literal\n| A | B |\n| --- | --- |\n| 1 | 2 |\n```\nTexto | com | separadores';
  const blocks = parseMimirContent(text);
  assert.equal(blocks[1].type, 'code');
  assert.ok(blocks[1].text.includes('[1] ## exemplo ### literal'));
  assert.equal(blocks.filter(b => b.type === 'table').length, 0);
});

test('structured payloads render even when the backend sends component text', () => {
  const table = responseTable({ component: 'text', payload: [{ codigo: '000123', populacao: 599 }], colunas: ['codigo', 'populacao'], rotulos: ['Código'] });
  assert.equal(table.labels[1], 'populacao');
  assert.equal(table.rows[0].codigo, '000123');
  assert.equal(responseTable({ component: 'table', payload: [] }), undefined);
});
