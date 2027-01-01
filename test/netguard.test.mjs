import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import {isPublicAddress, lockDown, startNetGuard} from '../src/netguard.mjs';

test('address classification', () => {
  for (const a of ['127.0.0.1', '10.11.25.174', '172.20.1.1', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1',
    '::ffff:a00:1', '64:ff9b::a00:1', '2002:a00:1::', 'not-an-ip']) {
    assert.equal(isPublicAddress(a), false, a);
  }
  for (const a of ['93.184.216.34', '8.8.8.8', '2a00:1450:4014::200e']) {
    assert.equal(isPublicAddress(a), true, a);
  }
});

test('proxy refuses local destinations for HTTP and CONNECT', async t => {
  const secret = http.createServer((req, res) => res.end('secret'));
  await new Promise(done => secret.listen(0, '127.0.0.1', done));
  const guard = await startNetGuard();
  t.after(() => { secret.close(); guard.close(); });
  const {port} = secret.address();
  const ask = line => new Promise((resolve, reject) => {
    let data = '';
    const socket = net.connect(guard.address().port, '127.0.0.1', () => socket.write(line));
    socket.on('data', d => { data += d; socket.end(); });
    socket.on('close', () => resolve(data));
    socket.on('error', reject);
  });
  for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `2130706433:${port}`]) {
    const reply = await ask(`GET http://${host}/ HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
    assert.match(reply, /^HTTP\/1.1 403/, host);
    assert.doesNotMatch(reply, /secret/);
    assert.match(await ask(`CONNECT ${host} HTTP/1.1\r\nHost: ${host}\r\n\r\n`), /^HTTP\/1.1 403/);
  }
});

test('lock-down closes Node fetch and drops caller arguments', async () => {
  const scope = {fetch: globalThis.fetch};
  const argv = ['node', 'launcher', '--source-maps', '--proxy-server=http://example.com'];
  lockDown(argv, ['--headless'], scope);
  assert.deepEqual(argv, ['node', 'launcher', '--headless', '--no-source-maps']);
  await assert.rejects(scope.fetch('http://127.0.0.1/'), /disabled/);
});
