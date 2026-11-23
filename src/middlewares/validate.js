import { ValidationError } from '../errors/AppError.js';

/**
 * Middleware de validação com Zod.
 *
 * Valida `req[source]` contra o schema. Se falhar, lança ValidationError e a
 * requisição NUNCA chega ao controller/serviço/banco. Se passar, substitui
 * req[source] pelos dados já limpos (trim, lowercase, campos extras removidos).
 *
 * @param {import('zod').ZodType} schema
 * @param {'body' | 'params'} source
 */
export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(new ValidationError(details));
    }

    req[source] = result.data;
    next();
  };
