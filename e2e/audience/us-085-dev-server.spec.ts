// The phone suite's relay (`wrangler dev`, see playwright.config.ts) must outlive a client that gives up mid-request.
// Browsers do this all the time: back/forward interrupting a load, a page closing while a request is in flight.
// wrangler 4.124.0 treated the resulting "Network connection lost." inside its ProxyWorker as fatal and exited,
// which took down every later test in the run (CI: bare "[WebServer] ✘ [ERROR]", then ECONNREFUSED).
import { connect } from 'node:net';
import { expect, test } from '@playwright/test';
import { CLASS_CODE } from './helpers.ts';

/** Send a POST whose body never finishes, let the relay start forwarding it, then drop the connection. */
async function abandonMidBody(path: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const socket = connect(8787, '127.0.0.1', () => {
      socket.write(
        `POST ${path} HTTP/1.1\r\nHost: localhost:8787\r\nContent-Type: application/json\r\nContent-Length: 100000\r\n\r\n{"text":"`,
      );
      setTimeout(() => {
        socket.destroy();
        resolve();
      }, 300);
    });
    socket.on('error', reject);
  });
}

test.describe.configure({ mode: 'serial' });

// @covers US-085-AC3
test('US-085-AC3: the relay dev server keeps serving after a client abandons a request mid-flight', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(200);
  for (let i = 0; i < 3; i += 1) await abandonMidBody(`/api/public/items/${CLASS_CODE}/submissions`);
  // The crash was asynchronous (the proxy reports the lost connection, then the CLI exits), so keep checking for a while.
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    expect((await request.get('/api/health')).status(), `health check ${i + 1} after the abandoned requests`).toBe(200);
  }
});
