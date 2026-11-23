import { randomUUID } from 'node:crypto';

/**
 * "Banco de dados" em memória, para manter o projeto sem dependências externas.
 * Em um projeto real, esta classe seria trocada por Prisma/TypeORM/SQL —
 * o restante da aplicação (serviço, rotas, handler de erros) não mudaria.
 */
export class UsuarioRepository {
  #usuarios = new Map();

  create({ nome, email, idade, saldoInicial = 0 }) {
    const usuario = {
      id: randomUUID(),
      nome,
      email,
      idade,
      saldo: saldoInicial,
      criadoEm: new Date().toISOString(),
    };
    this.#usuarios.set(usuario.id, usuario);
    return usuario;
  }

  findAll() {
    return [...this.#usuarios.values()];
  }

  findById(id) {
    return this.#usuarios.get(id) ?? null;
  }

  findByEmail(email) {
    return this.findAll().find((u) => u.email === email) ?? null;
  }

  update(usuario) {
    this.#usuarios.set(usuario.id, usuario);
    return usuario;
  }
}
