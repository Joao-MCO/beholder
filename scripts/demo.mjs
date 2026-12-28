// Sobe a aplicação com dados sintéticos e banco em memória.
import { createServer } from 'vite';

process.env.BEHOLDER_DEMO = '1';
const server = await createServer();
await server.listen();
server.printUrls();
