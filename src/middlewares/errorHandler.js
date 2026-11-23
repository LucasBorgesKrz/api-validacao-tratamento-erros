import { AppError, RouteNotFoundError } from '../errors/AppError.js';
import { logger } from '../utils/logger.js';

/** Middleware de rota 404: roda quando nenhuma rota casou. */
export const notFoundHandler = (req, _res, next) => {
  next(new RouteNotFoundError(req.method, req.originalUrl));
};

/** Monta o corpo padrão de erro — TODA resposta de erro da API usa este formato. */
const buildErrorBody = ({ status, code, message, details = [] }) => ({
  status,
  error: code,
  message,
  details,
  timestamp: new Date().toISOString(),
});

/**
 * Converte erros conhecidos que NÃO são AppError (ex.: do body-parser do Express)
 * no formato padrão. Retorna null se o erro for desconhecido.
 */
const normalizeKnownError = (err) => {
  // JSON malformado no corpo da requisição.
  if (err.type === 'entity.parse.failed') {
    return {
      status: 400,
      code: 'INVALID_JSON',
      message: 'O corpo da requisição não é um JSON válido.',
    };
  }
  // Corpo maior que o limite configurado.
  if (err.type === 'entity.too.large') {
    return {
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'O corpo da requisição excede o tamanho máximo permitido.',
    };
  }
  // Charset/encoding não suportado no corpo.
  if (err.type === 'charset.unsupported' || err.type === 'encoding.unsupported') {
    return {
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Codificação do corpo da requisição não suportada.',
    };
  }
  return null;
};

/**
 * GLOBAL EXCEPTION HANDLER.
 * Middleware de erro do Express (4 parâmetros). Registrado por último.
 *
 * - AppError (validação, regras de negócio)  -> status/código do próprio erro
 * - Erros do body-parser (JSON inválido...)  -> 400/413/415 padronizados
 * - Qualquer outra coisa                     -> 500 genérico + log interno
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  // Se a resposta já começou a ser enviada, delega ao handler padrão do Express.
  if (res.headersSent) {
    return next(err);
  }

  let payload;

  if (err instanceof AppError) {
    payload = { status: err.status, code: err.code, message: err.message, details: err.details };
  } else {
    payload = normalizeKnownError(err);
  }

  if (!payload) {
    // Erro inesperado: registra TUDO no servidor, devolve SÓ o genérico ao cliente.
    logger.error('Erro interno não tratado', err, {
      method: req.method,
      url: req.originalUrl,
    });
    payload = {
      status: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno no servidor. Tente novamente mais tarde.',
    };
  }

  res.status(payload.status).json(buildErrorBody(payload));
};
