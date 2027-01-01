// Forward proxy for the browser that refuses private and local destinations.
// The name is resolved here and the connection is made to the checked address,
// so redirects, subresources and DNS rebinding are covered as well.
import dns from 'node:dns';
import http from 'node:http';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
  ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) {
  blocked.addSubnet(address, prefix, 'ipv4');
}
// Only global unicast IPv6 is allowed; 2002::/16 (6to4) can embed private IPv4.
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) return globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
  return false;
}

async function resolvePublic(host) {
  const addresses = await dns.promises.lookup(host.replace(/^\[|\]$/g, ''), {all: true});
  if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) {
    throw new Error('blocked');
  }
  return addresses[0].address;
}

const DENIED = 'Blocked by mcp-server-chrome-devtools: private or unresolvable address.\n';

export function startNetGuard() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url);
      if (url.protocol !== 'http:') throw new Error('blocked');
      const address = await resolvePublic(url.hostname);
      const upstream = http.request({host: address, port: url.port || 80,
        method: req.method, path: url.pathname + url.search, headers: req.headers});
      upstream.on('response', r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      upstream.on('error', () => res.destroy());
      req.pipe(upstream);
    } catch {
      res.writeHead(403, {'content-type': 'text/plain'}).end(DENIED);
    }
  });
  server.on('connect', async (req, client, head) => {
    client.on('error', () => client.destroy());
    try {
      const url = new URL(`http://${req.url}`);
      const address = await resolvePublic(url.hostname);
      const upstream = net.connect(Number(url.port || 80), address, () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      });
      upstream.on('error', () => client.destroy());
      client.on('close', () => upstream.destroy());
    } catch {
      client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    }
  });
  server.on('clientError', (_error, socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.unref(); resolve(server); });
  });
}

// The proxy only filters the browser. Upstream also calls fetch() from Node
// (DevTools resource loading such as source maps), so that path is closed and
// caller arguments, which could loosen the browser settings, are dropped.
export function lockDown(argv, enforced, scope = globalThis) {
  scope.fetch = () => Promise.reject(new Error('Network access outside the browser is disabled.'));
  const ignored = argv.splice(2, Infinity, ...enforced, '--no-source-maps');
  if (ignored.length) console.error(`Ignoring ${ignored.length} argument(s) while the network guard is active.`);
}
