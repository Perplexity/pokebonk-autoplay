import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Mirror } from '../../src/sandbox/mirror.ts';

// A stand-in site on 127.0.0.1: the second build of a game whose first build is already on disk.
const SITE: Record<string, string> = {
  '/': '<script type="module" src="/assets/main-AAAAAAAA-b2.js"></script>',
  '/assets/main-AAAAAAAA-b2.js': 'const v={"data/pokemon.json":`h2`};import"./chunk-BBBBBBBB-b1.js";',
  '/assets/chunk-BBBBBBBB-b1.js': 'served again',
  '/data/pokemon.json': '{"build":2}',
  '/version.json': '{"version":"2"}',
};

test('a mirror run fetches again the page, the fixed-name files and the versioned data files, and keeps hashed chunks', async () => {
  const asked: string[] = [];
  const server = createServer((req, res) => {
    asked.push(req.url!);
    const body = SITE[req.url!.split('?')[0]];
    if (body === undefined) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': req.url === '/' ? 'text/html' : 'text/plain' }).end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'mirror-crawl-'));
  try {
    mkdirSync(join(dir, 'assets')); mkdirSync(join(dir, 'data'));
    writeFileSync(join(dir, 'version.json'), '{"version":"1"}');
    writeFileSync(join(dir, 'data', 'pokemon.json'), '{"build":1}');
    writeFileSync(join(dir, 'assets', 'chunk-BBBBBBBB-b1.js'), 'kept from build 1');
    const mirror = new Mirror({ dir, upstream: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, fillMisses: true });
    await mirror.crawl({ deep: false, concurrency: 1 });
    assert.equal(readFileSync(join(dir, 'version.json'), 'utf8'), '{"version":"2"}');
    assert.equal(readFileSync(join(dir, 'data', 'pokemon.json'), 'utf8'), '{"build":2}');
    assert.equal(readFileSync(join(dir, 'assets', 'chunk-BBBBBBBB-b1.js'), 'utf8'), 'kept from build 1');
    assert.ok(asked.includes('/data/pokemon.json?v=h2'));
    assert.ok(!asked.includes('/assets/chunk-BBBBBBBB-b1.js'));
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
