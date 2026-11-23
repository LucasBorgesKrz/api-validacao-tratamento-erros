import {
  InsufficientFundsError,
  UserAlreadyExistsError,
  UserNotFoundError,
} from '../errors/AppError.js';

/**
 * Regras de negócio. Aqui lançamos as exceções customizadas (Parte 3);
 * quem as converte em resposta HTTP é o Global Exception Handler.
 */
export class UsuarioService {
  constructor(repository) {
    this.repository = repository;
  }

  criar(dados) {
    if (this.repository.findByEmail(dados.email)) {
      throw new UserAlreadyExistsError(dados.email);
    }
    return this.repository.create(dados);
  }

  listar() {
    return this.repository.findAll();
  }

  buscarPorId(id) {
    const usuario = this.repository.findById(id);
    if (!usuario) throw new UserNotFoundError(id);
    return usuario;
  }

  sacar(id, valor) {
    const usuario = this.buscarPorId(id);
    if (usuario.saldo < valor) {
      throw new InsufficientFundsError(usuario.saldo, valor);
    }
    return this.repository.update({ ...usuario, saldo: usuario.saldo - valor });
  }
}
