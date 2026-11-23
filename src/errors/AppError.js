/**
 * Exceções customizadas da aplicação.
 *
 * Toda exceção "esperada" (erro do cliente / regra de negócio) estende AppError
 * e carrega o status HTTP, o código de erro (campo `error` da resposta) e a
 * mensagem que PODE ser mostrada ao usuário. O Global Exception Handler
 * (src/middlewares/errorHandler.js) converte qualquer AppError em JSON padronizado.
 *
 * Qualquer outro erro (TypeError, falha de banco, etc.) NÃO é um AppError e,
 * portanto, vira um 500 genérico — sem vazar detalhes internos.
 */
export class AppError extends Error {
  constructor({ status, code, message, details = [] }) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// ---------- Erros genéricos do cliente (4xx) ----------

export class ValidationError extends AppError {
  constructor(details) {
    super({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Os dados fornecidos são inválidos.',
      details,
    });
  }
}

export class RouteNotFoundError extends AppError {
  constructor(method, path) {
    super({
      status: 404,
      code: 'ROUTE_NOT_FOUND',
      message: `Rota não encontrada: ${method} ${path}`,
    });
  }
}

// ---------- Exceções de regra de negócio (Parte 3) ----------

/** 404 – o recurso procurado não existe. */
export class UserNotFoundError extends AppError {
  constructor(id) {
    super({
      status: 404,
      code: 'USER_NOT_FOUND',
      message: `Usuário com id '${id}' não foi encontrado.`,
    });
  }
}

/** 409 Conflict – já existe um usuário com este e-mail. */
export class UserAlreadyExistsError extends AppError {
  constructor(email) {
    super({
      status: 409,
      code: 'USER_ALREADY_EXISTS',
      message: 'Já existe um usuário cadastrado com este e-mail.',
      details: [{ field: 'email', message: `O e-mail '${email}' já está em uso.` }],
    });
  }
}

/** 422 Unprocessable Entity – a requisição é válida, mas viola uma regra de negócio. */
export class InsufficientFundsError extends AppError {
  constructor(saldo, valor) {
    super({
      status: 422,
      code: 'INSUFFICIENT_FUNDS',
      message: 'Saldo insuficiente para realizar a operação.',
      details: [
        {
          field: 'valor',
          message: `Saldo atual: ${saldo.toFixed(2)}. Valor solicitado: ${valor.toFixed(2)}.`,
        },
      ],
    });
  }
}
