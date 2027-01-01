// Route upstream tool definitions through src/annotate.mjs. Fails loudly when
// upstream changes, so an update cannot silently ship without annotations.
import {readFileSync, writeFileSync} from 'node:fs';

const base = new URL('../node_modules/chrome-devtools-mcp/out/Default/gen/src/', import.meta.url);

function patch(file, search, replacement, expected) {
  const url = new URL(file, base);
  const text = readFileSync(url, 'utf8');
  if (text.includes('/* mcprack */')) return;
  const parts = text.split(search);
  if (parts.length - 1 !== expected) {
    throw new Error(`${file}: expected ${expected}x "${search}", found ${parts.length - 1}`);
  }
  writeFileSync(url, parts.join(replacement));
}

patch('tools/tools.js', 'return tools;\n', 'return annotateTools(tools); /* mcprack */\n', 1);
const tools = new URL('tools/tools.js', base);
const text = readFileSync(tools, 'utf8');
if (!text.includes('import {annotateTools}')) {
  writeFileSync(tools, `import {annotateTools} from '../../../../../../../src/annotate.mjs';\n${text}`);
}
patch('index.js', 'annotations: tool.annotations,',
  'title: tool.annotations.title, /* mcprack */ annotations: tool.annotations,', 2);
