/**
 * Log interno (bônus): usado pelo handler global sempre que ocorre um erro 500.
 * O stack trace vai para o console do SERVIDOR (para a equipe de infraestrutura
 * investigar) e nunca para a resposta HTTP.
 */
export const logger = {
  error(message, err, context = {}) {
    console.error(
      JSON.stringify({
        level: 'error',
        timestamp: new Date().toISOString(),
        message,
        ...context,
        errorName: err?.name,
        errorMessage: err?.message,
        stack: err?.stack,
      }),
    );
  },
};
