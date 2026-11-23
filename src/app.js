import express from 'express';
import { UsuarioRepository } from './repositories/usuario.repository.js';
import { UsuarioService } from './services/usuario.service.js';
import { criarUsuariosRouter } from './routes/usuarios.routes.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

/**
 * Monta a aplicação Express. Separada do `listen` para poder ser testada.
 * @param {{ repository?: UsuarioRepository }} [deps]
 */
export const createApp = ({ repository = new UsuarioRepository() } = {}) => {
  const app = express();
  const usuarioService = new UsuarioService(repository);

  app.disable('x-powered-by'); // não anuncia a tecnologia do servidor
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/usuarios', criarUsuariosRouter(usuarioService));

  // Rota auxiliar só para DEMONSTRAR o 500 no Postman. Desligada em produção.
  if (process.env.NODE_ENV !== 'production') {
    app.get('/debug/erro', () => {
      throw new Error(
        "SQLITE_ERROR: no such table: usuarios (SELECT * FROM usuarios) em C:\\app\\src\\db\\conexao.js:42",
      );
    });
  }

  // A ORDEM IMPORTA: 404 depois de todas as rotas, handler de erros por último.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
