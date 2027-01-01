// Starts upstream chrome-devtools-mcp with server-safe settings.
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {isReadOnlyMode} from './annotate.mjs';
import {lockDown, startNetGuard} from './netguard.mjs';

// Only the host administrator may open the internal network: a marker file,
// not an environment variable that an MCP client could set for itself.
const ALLOW_PRIVATE = '/etc/mcp-server-chrome-devtools/allow-private-network';

// Private scratch directory per process: profile, screenshots, traces, uploads.
const scratch = mkdtempSync(path.join(os.tmpdir(), 'mcp-chrome-'));
process.on('exit', () => {
  try { rmSync(scratch, {recursive: true, force: true}); } catch {}
});
process.env.TMPDIR = scratch;
process.env.HOME = scratch;
process.env.XDG_CONFIG_HOME = path.join(scratch, 'config');
process.env.XDG_CACHE_HOME = path.join(scratch, 'cache');
process.env.CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS = '1';
process.env.CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS = '1';
process.env.CHROME_DEVTOOLS_MCP_NO_CONFIG_DISCOVERY = '1';

const args = ['--headless', '--isolated', '--no-usage-statistics', '--no-performance-crux',
  '--no-file-navigations', '--redact-network-headers',
  '--executable-path=/usr/bin/chromium'];
if (isReadOnlyMode()) args.push('--no-javascript-evaluation');
if (!existsSync(ALLOW_PRIVATE)) {
  const guard = await startNetGuard();
  args.push(`--proxy-server=http://127.0.0.1:${guard.address().port}`,
    '--chrome-arg=--proxy-bypass-list=<-loopback>',
    '--chrome-arg=--force-webrtc-ip-handling-policy=disable_non_proxied_udp');
  lockDown(process.argv, args);
} else {
  process.argv.splice(2, 0, ...args);
}

await import('../node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js');
