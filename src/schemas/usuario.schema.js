import { z } from 'zod';

// Mensagem diferente para "não enviado" e "tipo errado".
const obrigatorioOu = (mensagemTipo) => (issue) =>
  issue.input === undefined ? 'Campo obrigatório.' : mensagemTipo;

export const criarUsuarioSchema = z.object(
  {
    nome: z
      .string({ error: obrigatorioOu('O nome deve ser um texto.') })
      .trim()
      .min(2, 'O nome deve ter pelo menos 2 caracteres.')
      .max(100, 'O nome deve ter no máximo 100 caracteres.'),

    email: z
      .string({ error: obrigatorioOu('O e-mail deve ser um texto.') })
      .trim()
      .toLowerCase()
      .pipe(z.email('O formato do e-mail está incorreto.')),

    idade: z
      .number({ error: obrigatorioOu('A idade deve ser um número.') })
      .int('A idade deve ser um número inteiro.')
      .positive('A idade deve ser maior que 0.')
      .max(150, 'A idade deve ser no máximo 150.'),

    saldoInicial: z
      .number({ error: 'O saldo inicial deve ser um número.' })
      .nonnegative('O saldo inicial não pode ser negativo.')
      .optional(),
  },
  {
    error: (issue) =>
      issue.input === undefined
        ? 'O corpo da requisição é obrigatório (envie um JSON com Content-Type: application/json).'
        : 'O corpo da requisição deve ser um objeto JSON.',
  },
);

export const idParamSchema = z.object({
  id: z.uuid({ error: 'O id deve ser um UUID válido.' }),
});

export const sacarSchema = z.object(
  {
    valor: z
      .number({ error: obrigatorioOu('O valor deve ser um número.') })
      .positive('O valor deve ser maior que 0.'),
  },
  {
    error: (issue) =>
      issue.input === undefined
        ? 'O corpo da requisição é obrigatório (envie um JSON com Content-Type: application/json).'
        : 'O corpo da requisição deve ser um objeto JSON.',
  },
);
