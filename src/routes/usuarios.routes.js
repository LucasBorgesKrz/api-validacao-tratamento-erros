import { Router } from 'express';
import { validate } from '../middlewares/validate.js';
import { criarUsuarioSchema, idParamSchema, sacarSchema } from '../schemas/usuario.schema.js';

/**
 * Rotas de /usuarios.
 * A validação roda ANTES do handler: se os dados forem inválidos, o serviço
 * (e portanto o banco) nunca é chamado.
 *
 * Observação: o Express 5 captura erros lançados em handlers (inclusive async)
 * e os encaminha ao middleware de erro, então não precisamos de try/catch aqui.
 */
export const criarUsuariosRouter = (usuarioService) => {
  const router = Router();

  // POST /usuarios — cria usuário
  router.post('/', validate(criarUsuarioSchema), (req, res) => {
    const usuario = usuarioService.criar(req.body);
    res.status(201).location(`/usuarios/${usuario.id}`).json(usuario);
  });

  // GET /usuarios — lista usuários
  router.get('/', (_req, res) => {
    res.json(usuarioService.listar());
  });

  // GET /usuarios/:id — busca um usuário
  router.get('/:id', validate(idParamSchema, 'params'), (req, res) => {
    res.json(usuarioService.buscarPorId(req.params.id));
  });

  // POST /usuarios/:id/saques — saca um valor (422 se saldo insuficiente)
  router.post(
    '/:id/saques',
    validate(idParamSchema, 'params'),
    validate(sacarSchema),
    (req, res) => {
      res.json(usuarioService.sacar(req.params.id, req.body.valor));
    },
  );

  return router;
};
