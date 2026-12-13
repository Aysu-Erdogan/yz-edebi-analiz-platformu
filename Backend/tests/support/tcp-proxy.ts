import net from 'node:net';

/**
 * Test için küçük TCP vekili. Veritabanını durdurmadan üç arızayı taklit eder:
 * bağlantıların kopması ("bağlantıları kes"), ulaşılamaz olması ("durdur" ve aynı portta "yeniden başlat")
 * ve bağlantının açık kalıp hiç yanıt gelmemesi ("sustur").
 */
export function createTcpProxy(target: { host: string; port: number }) {
  const sockets = new Set<net.Socket>();
  const pipes = new Set<[net.Socket, net.Socket]>();
  let server: net.Server | undefined;
  let port = 0;
  let muted = false;

  const handle = (client: net.Socket) => {
    sockets.add(client);
    client.on('error', () => client.destroy());
    client.on('close', () => sockets.delete(client));
    if (muted) return; // bağlantıyı kabul et ama hiç yanıt verme

    const upstream = net.connect(target.port, target.host);
    sockets.add(upstream);
    upstream.on('error', () => upstream.destroy());
    upstream.on('close', () => sockets.delete(upstream));
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());
    pipes.add([client, upstream]);
    client.pipe(upstream);
    upstream.pipe(client);
  };

  const dropConnections = () => {
    for (const socket of sockets) socket.destroy();
    pipes.clear();
  };

  return {
    get port() {
      return port;
    },
    /** İlk çağrıda boş bir port seçer, sonrakilerde aynı portu yeniden kullanır. */
    async start(): Promise<void> {
      muted = false;
      const listening = net.createServer(handle);
      await new Promise<void>((resolve, reject) => {
        listening.once('error', reject);
        listening.listen(port, '127.0.0.1', resolve);
      });
      port = (listening.address() as net.AddressInfo).port;
      server = listening;
    },
    dropConnections,
    /** Bağlantılar açık kalır ama veri iki yöne de akmaz: veritabanı donmuş gibi. */
    mute(): void {
      muted = true;
      for (const [client, upstream] of pipes) {
        client.unpipe(upstream);
        upstream.unpipe(client);
      }
      pipes.clear();
    },
    /** Açık bağlantıları keser ve yeni bağlantıları reddeder (veritabanı kapalıymış gibi). */
    async stop(): Promise<void> {
      dropConnections();
      const closing = server;
      server = undefined;
      if (closing) await new Promise<void>((resolve) => closing.close(() => resolve()));
    },
  };
}
