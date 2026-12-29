import { createServer } from 'vite';

process.env.BEHOLDER_DEMO = '1';
const server = await createServer();
await server.listen();
server.printUrls();
