import { createApp } from './app.js';
import { logger } from './utils/logger.js';

const PORT = Number(process.env.PORT) || 3000;

// Promises rejeitadas fora do ciclo de uma requisição: registra, não derruba o processo.
process.on('unhandledRejection', (reason) => {
  logger.error('unhandledRejection', reason instanceof Error ? reason : new Error(String(reason)));
});

createApp().listen(PORT, () => {
  console.log(`API rodando em http://localhost:${PORT}`);
});
