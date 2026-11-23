import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { UsuarioRepository } from '../src/repositories/usuario.repository.js';

let server;
let baseUrl;
let repository;

const startServer = async (repo) => {
  repository = repo;
  server = createApp({ repository }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
};

const request = async (method, path, { body, raw, headers } = {}) => {
  const res = await fetch(baseUrl + path, {
    method,
    headers: { ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, body: await res.json(), headers: res.headers };
};

const usuarioValido = { nome: 'Maria Silva', email: 'maria@exemplo.com', idade: 30 };

/** Todo erro da API deve seguir exatamente este contrato. */
const assertPadraoDeErro = (res, { status, error }) => {
  assert.equal(res.status, status);
  assert.deepEqual(Object.keys(res.body).sort(), ['details', 'error', 'message', 'status', 'timestamp']);
  assert.equal(res.body.status, status);
  assert.equal(res.body.error, error);
  assert.equal(typeof res.body.message, 'string');
  assert.ok(Array.isArray(res.body.details));
  assert.ok(!Number.isNaN(Date.parse(res.body.timestamp)));
};

describe('API de usuários', () => {
  beforeEach(() => startServer(new UsuarioRepository()));
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  describe('Parte 1 – validação de entrada', () => {
    it('cria usuário válido (201) e normaliza e-mail/nome', async () => {
      const res = await request('POST', '/usuarios', {
        body: { nome: '  Maria Silva ', email: 'MARIA@Exemplo.com', idade: 30 },
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.email, 'maria@exemplo.com');
      assert.equal(res.body.nome, 'Maria Silva');
      assert.match(res.headers.get('location'), /^\/usuarios\/.+/);
    });

    it('rejeita e-mail inválido, idade <= 0 e campos ausentes (400) com details por campo', async () => {
      const res = await request('POST', '/usuarios', { body: { email: 'nao-e-email', idade: 0 } });
      assertPadraoDeErro(res, { status: 400, error: 'VALIDATION_ERROR' });
      const campos = Object.fromEntries(res.body.details.map((d) => [d.field, d.message]));
      assert.equal(campos.nome, 'Campo obrigatório.');
      assert.equal(campos.email, 'O formato do e-mail está incorreto.');
      assert.equal(campos.idade, 'A idade deve ser maior que 0.');
    });

    it('rejeita idade negativa, decimal e em formato texto', async () => {
      for (const idade of [-5, 20.5, '30']) {
        const res = await request('POST', '/usuarios', { body: { ...usuarioValido, idade } });
        assertPadraoDeErro(res, { status: 400, error: 'VALIDATION_ERROR' });
        assert.equal(res.body.details[0].field, 'idade');
      }
    });

    it('rejeita corpo ausente ou que não é objeto', async () => {
      const semCorpo = await request('POST', '/usuarios');
      assertPadraoDeErro(semCorpo, { status: 400, error: 'VALIDATION_ERROR' });
      const array = await request('POST', '/usuarios', { body: [] });
      assertPadraoDeErro(array, { status: 400, error: 'VALIDATION_ERROR' });
    });

    it('barra a requisição ANTES de chegar ao banco', async () => {
      const create = mock.method(repository, 'create');
      const findByEmail = mock.method(repository, 'findByEmail');
      await request('POST', '/usuarios', { body: { nome: 'x', email: 'ruim', idade: -1 } });
      assert.equal(create.mock.callCount(), 0);
      assert.equal(findByEmail.mock.callCount(), 0);
    });

    it('ignora campos extras (não vazam para o banco)', async () => {
      const res = await request('POST', '/usuarios', { body: { ...usuarioValido, id: 'forjado', saldo: 999999 } });
      assert.equal(res.status, 201);
      assert.notEqual(res.body.id, 'forjado');
      assert.equal(res.body.saldo, 0);
    });

    it('valida o id da rota (UUID)', async () => {
      const res = await request('GET', '/usuarios/abc');
      assertPadraoDeErro(res, { status: 400, error: 'VALIDATION_ERROR' });
      assert.equal(res.body.details[0].field, 'id');
    });
  });

  describe('Parte 2 – tratamento global', () => {
    it('JSON com erro de sintaxe -> 400 INVALID_JSON', async () => {
      const res = await request('POST', '/usuarios', { raw: '{ "nome": "Maria", ' });
      assertPadraoDeErro(res, { status: 400, error: 'INVALID_JSON' });
    });

    it('rota inexistente -> 404 ROUTE_NOT_FOUND', async () => {
      const res = await request('GET', '/rota-que-nao-existe');
      assertPadraoDeErro(res, { status: 404, error: 'ROUTE_NOT_FOUND' });
    });

    it('método não suportado em rota existente também cai no 404 padronizado', async () => {
      const res = await request('DELETE', '/usuarios');
      assertPadraoDeErro(res, { status: 404, error: 'ROUTE_NOT_FOUND' });
    });

    it('corpo grande demais -> 413 PAYLOAD_TOO_LARGE', async () => {
      const res = await request('POST', '/usuarios', { body: { nome: 'a'.repeat(200_000) } });
      assertPadraoDeErro(res, { status: 413, error: 'PAYLOAD_TOO_LARGE' });
    });

    it('erro interno -> 500 genérico, SEM vazar stack/SQL/caminhos, e a API segue de pé', async () => {
      const log = mock.method(console, 'error', () => {});
      mock.method(repository, 'findByEmail', () => {
        throw new Error('SQLITE_ERROR: tabela usuarios não respondeu ao SELECT * FROM usuarios');
      });

      const res = await request('POST', '/usuarios', { body: usuarioValido });
      assertPadraoDeErro(res, { status: 500, error: 'INTERNAL_SERVER_ERROR' });
      assert.equal(res.body.message, 'Erro interno no servidor. Tente novamente mais tarde.');

      const texto = JSON.stringify(res.body);
      assert.doesNotMatch(texto, /SQLITE|SELECT|usuarios não|stack|\.js|node_modules/i);

      // Bônus: o erro 500 foi logado no servidor, com o stack trace.
      assert.equal(log.mock.callCount(), 1);
      const registro = JSON.parse(log.mock.calls[0].arguments[0]);
      assert.equal(registro.level, 'error');
      assert.match(registro.errorMessage, /SQLITE_ERROR/);
      assert.match(registro.stack, /Error/);
      assert.equal(registro.url, '/usuarios');

      mock.restoreAll();
      const health = await request('GET', '/health');
      assert.equal(health.status, 200);
    });
  });

  describe('Parte 3 – exceções customizadas de regra de negócio', () => {
    it('e-mail duplicado -> 409 USER_ALREADY_EXISTS', async () => {
      await request('POST', '/usuarios', { body: usuarioValido });
      const res = await request('POST', '/usuarios', { body: { ...usuarioValido, nome: 'Outra Maria', email: 'MARIA@exemplo.com' } });
      assertPadraoDeErro(res, { status: 409, error: 'USER_ALREADY_EXISTS' });
      assert.equal(res.body.details[0].field, 'email');
    });

    it('usuário inexistente -> 404 USER_NOT_FOUND', async () => {
      const res = await request('GET', `/usuarios/${randomUUID()}`);
      assertPadraoDeErro(res, { status: 404, error: 'USER_NOT_FOUND' });
    });

    it('saque com saldo insuficiente -> 422 INSUFFICIENT_FUNDS; saque válido -> 200', async () => {
      const criado = await request('POST', '/usuarios', { body: { ...usuarioValido, saldoInicial: 100 } });
      const id = criado.body.id;

      const ok = await request('POST', `/usuarios/${id}/saques`, { body: { valor: 40 } });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.saldo, 60);

      const res = await request('POST', `/usuarios/${id}/saques`, { body: { valor: 500 } });
      assertPadraoDeErro(res, { status: 422, error: 'INSUFFICIENT_FUNDS' });
      assert.equal(res.body.details[0].field, 'valor');

      const depois = await request('GET', `/usuarios/${id}`);
      assert.equal(depois.body.saldo, 60); // saldo intacto após a falha
    });

    it('valor de saque inválido -> 400 (validação, não regra de negócio)', async () => {
      const criado = await request('POST', '/usuarios', { body: usuarioValido });
      const res = await request('POST', `/usuarios/${criado.body.id}/saques`, { body: { valor: -10 } });
      assertPadraoDeErro(res, { status: 400, error: 'VALIDATION_ERROR' });
    });
  });
});
