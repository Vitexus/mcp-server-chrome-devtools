import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {isClassified} from '../src/annotate.mjs';
import {createTools} from '../node_modules/chrome-devtools-mcp/out/Default/gen/src/tools/tools.js';

delete process.env.CHROME_DEVTOOLS_READ_ONLY;
const tools = createTools({});

test('every upstream tool is classified and fully annotated', () => {
  for (const {name, description, annotations: a, schema} of tools) {
    assert.ok(isClassified(name), `${name} is not classified in src/annotate.mjs`);
    assert.ok(description, name);
    assert.ok(a.title && a.title !== name, name);
    for (const hint of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) {
      assert.equal(typeof a[hint], 'boolean', `${name}.${hint}`);
    }
    assert.ok(!(a.readOnlyHint && a.destructiveHint), name);
    for (const [param, type] of Object.entries(schema)) {
      assert.ok(type.description, `${name}.${param} has no description`);
    }
  }
});

test('annotations agree with tool names', () => {
  for (const {name, annotations: a} of tools) {
    if (/^(get|list|search)_/.test(name)) assert.ok(a.readOnlyHint, name);
    if (/delete|remove|uninstall/.test(name)) assert.ok(a.destructiveHint, name);
  }
});

test('read-only mode has no way to interact with a page', () => {
  process.env.CHROME_DEVTOOLS_READ_ONLY = 'true';
  const names = createTools({}).map(t => t.name);
  delete process.env.CHROME_DEVTOOLS_READ_ONLY;
  for (const name of ['click', 'fill', 'fill_form', 'press_key', 'type_text', 'upload_file',
    'evaluate_script', 'set_logpoints', 'handle_dialog', 'install_extension', 'emulate']) {
    assert.ok(!names.includes(name), name);
  }
  assert.ok(names.includes('navigate_page') && names.includes('take_snapshot'));
});

test('server.json matches the code', () => {
  const server = JSON.parse(readFileSync(new URL('../server.json', import.meta.url)));
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const variables = server.packages[0].environmentVariables.map(v => v.name);
  assert.deepEqual(variables, ['CHROME_DEVTOOLS_READ_ONLY']);
  for (const name of variables) assert.ok(readme.includes(name), name);
  const names = tools.map(t => t.name);
  const ext = server._meta['io.modelcontextprotocol.registry/publisher-provided']['cz.vitexsoftware.mcp'];
  for (const tool of ext.tools) assert.ok(names.includes(tool.name), tool.name);
});
