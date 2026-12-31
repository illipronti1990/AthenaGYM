import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { QueueService } from '../queue/queue.service';
import { RedisCacheService } from './redis-cache.service';

const sockets = new Set<Socket>();

/** Answers just enough of the Redis protocol for ioredis to consider the connection ready. */
function fakeRedis(): Server {
  return createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      for (const command of chunk.toString().split(/(?=\*\d+\r\n)/)) {
        if (/ping/i.test(command)) socket.write('+PONG\r\n');
        else if (/info/i.test(command)) socket.write('$19\r\nredis_version:7.0.0\r\n');
        else socket.write('+OK\r\n');
      }
    });
  });
}

const listen = (server: Server, port: number) =>
  new Promise<number>((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)),
  );
const close = (server: Server) =>
  new Promise((resolve) => {
    server.close(resolve);
    for (const socket of sockets) socket.destroy();
    sockets.clear();
  });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Redis comes back after a failed first connection', () => {
  let server: Server;
  let url: string;
  let port: number;

  beforeEach(async () => {
    const probe = fakeRedis();
    port = await listen(probe, 0);
    await close(probe);
    url = `redis://127.0.0.1:${port}`;
    server = fakeRedis();
  });
  afterEach(() => close(server));

  it('cache reconnects after the waiting period', async () => {
    const cache = new RedisCacheService({ get: () => url } as never);
    await wait(500);
    expect((await cache.ping()).ok).toBe(false);

    await listen(server, port);
    expect((await cache.ping()).ok).toBe(false);
    (cache as unknown as { retryAt: number }).retryAt = 0;
    expect((await cache.ping()).ok).toBe(true);
    await cache.onModuleDestroy();
  });

  it('queues reconnect after the waiting period', async () => {
    const queue = new QueueService({ get: () => url } as never);
    const inner = queue as unknown as {
      disabled: boolean;
      retryAt: number;
      whenReady(): Promise<void>;
      connection: { disconnect(): void } | null;
    };
    await inner.whenReady();
    expect(inner.disabled).toBe(true);

    await listen(server, port);
    inner.retryAt = 0;
    await inner.whenReady();
    expect(inner.disabled).toBe(false);
    inner.connection?.disconnect();
  });
});
