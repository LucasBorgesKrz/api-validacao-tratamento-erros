# API com Validação de Dados e Tratamento Global de Erros

API REST em **Node.js + Express 5 + Zod** que valida a entrada, trata todos os erros em um único lugar (Global Exception Handler) e responde **sempre** no mesmo formato JSON quando algo dá errado.

## Como rodar

Requer Node.js 20+.

```bash
npm install
npm start          # http://localhost:3000
npm test           # 16 testes automatizados (node:test, sem dependências extras)
```

Variáveis opcionais: `PORT` (padrão `3000`) e `NODE_ENV=production` (desliga a rota de demonstração `/debug/erro`).

## Rotas

| Método | Rota                    | Descrição                                   | Respostas                      |
| ------ | ----------------------- | ------------------------------------------- | ------------------------------ |
| POST   | `/usuarios`             | Cria usuário (valida o corpo)               | 201, 400, 409                  |
| GET    | `/usuarios`             | Lista usuários                              | 200                            |
| GET    | `/usuarios/:id`         | Busca usuário por id (UUID)                 | 200, 400, 404                  |
| POST   | `/usuarios/:id/saques`  | Saca um valor do saldo                      | 200, 400, 404, 422             |
| GET    | `/health`               | Verifica se a API está no ar                | 200                            |
| GET    | `/debug/erro`           | **Só para demonstração**: força um erro 500 | 500 (inexistente em produção)  |

O arquivo [`api.http`](api.http) tem todas as requisições prontas (VS Code REST Client / Insomnia / Postman).

### Regras de validação de `POST /usuarios` (Zod)

| Campo          | Regra                                                          |
| -------------- | -------------------------------------------------------------- |
| `nome`         | obrigatório, texto, 2–100 caracteres (espaços nas pontas removidos) |
| `email`        | obrigatório, formato de e-mail válido (convertido para minúsculas)  |
| `idade`        | obrigatório, número **inteiro maior que 0** (máx. 150)         |
| `saldoInicial` | opcional, número ≥ 0 (padrão 0)                                |

Campos extras enviados no corpo são descartados (ex.: ninguém consegue forjar `id` ou `saldo`).

## Padrão de resposta de erro

**Toda** resposta de erro tem exatamente estes campos:

```json
{
  "status": 400,
  "error": "VALIDATION_ERROR",
  "message": "Os dados fornecidos são inválidos.",
  "details": [
    { "field": "email", "message": "O formato do e-mail está incorreto." }
  ],
  "timestamp": "2026-11-22T10:00:00.000Z"
}
```

`details` é sempre um array (vazio quando não há detalhes por campo), para o frontend nunca precisar checar se ele existe.

### Catálogo de erros

| HTTP | `error`                 | Quando acontece                                              | Origem            |
| ---- | ----------------------- | ------------------------------------------------------------ | ----------------- |
| 400  | `VALIDATION_ERROR`      | Corpo ou parâmetro inválido (e-mail, idade, id não-UUID...)  | Parte 1/2         |
| 400  | `INVALID_JSON`          | JSON com erro de sintaxe                                     | Parte 2           |
| 404  | `ROUTE_NOT_FOUND`       | Rota/método inexistente                                      | Parte 2           |
| 413  | `PAYLOAD_TOO_LARGE`     | Corpo maior que 100 KB                                       | Parte 2           |
| 500  | `INTERNAL_SERVER_ERROR` | Qualquer erro inesperado (mensagem genérica)                 | Parte 2           |
| 404  | `USER_NOT_FOUND`        | Usuário não existe                                           | Parte 3 (negócio) |
| 409  | `USER_ALREADY_EXISTS`   | E-mail já cadastrado                                         | Parte 3 (negócio) |
| 422  | `INSUFFICIENT_FUNDS`    | Saque maior que o saldo                                      | Parte 3 (negócio) |

## Arquitetura (onde cada parte está)

```
src/
├── app.js                       # monta o Express; registra 404 e handler de erros POR ÚLTIMO
├── server.js                    # sobe o servidor (listen)
├── routes/usuarios.routes.js    # arquivo de rotas
├── schemas/usuario.schema.js    # schemas Zod (Parte 1)
├── middlewares/
│   ├── validate.js              # valida e barra a requisição antes do serviço/banco (Parte 1)
│   └── errorHandler.js          # Global Exception Handler + handler de 404 (Partes 2 e 3)
├── errors/AppError.js           # exceções customizadas (Parte 3)
├── services/usuario.service.js  # regras de negócio: lança as exceções customizadas
├── repositories/usuario.repository.js  # "banco" em memória
└── utils/logger.js              # log interno dos erros 500 (bônus)
test/api.test.js                 # testes de todas as partes
```

Fluxo de uma requisição: `rota → validate (Zod) → serviço (regras de negócio) → repositório`. Qualquer erro lançado em qualquer etapa cai no `errorHandler`, que decide status e corpo da resposta.

- **Parte 1:** a validação é um middleware que roda *antes* do serviço. Se falhar, o repositório nunca é chamado (há um teste que prova isso).
- **Parte 2:** `errorHandler` captura erros de sintaxe no JSON (400), rotas inexistentes (404) e erros internos (500). O servidor continua no ar depois de cada um (teste confirma).
- **Parte 3:** `UserAlreadyExistsError` (409), `InsufficientFundsError` (422) e `UserNotFoundError` (404) são lançadas no serviço; o handler as converte pelo status que elas mesmas carregam, mantendo o padrão JSON.
- **Bônus:** todo erro 500 é registrado com `console.error` (JSON com timestamp, método, URL e **stack trace**) apenas no servidor.

## Reflexão (Parte 4)

### Por que expor o *stack trace* ao usuário final é uma falha de segurança gravíssima?

O stack trace é um mapa interno da aplicação, e quem o recebe ganha de graça o que um atacante normalmente levaria muito tempo para descobrir:

- **Estrutura de pastas e do servidor:** caminhos como `C:\app\src\db\conexao.js:42` revelam o sistema operacional, a organização do projeto e onde ficam os arquivos.
- **Bibliotecas e versões:** frames como `node_modules/express/...` ou `node_modules/mysql2/...` mostram quais dependências são usadas. Com isso o atacante procura vulnerabilidades *conhecidas* (CVEs) exatamente daquelas versões.
- **Detalhes do banco de dados:** mensagens como `no such table: usuarios (SELECT * FROM usuarios WHERE ...)` entregam nomes de tabelas, colunas e a forma da consulta — material valioso para montar um SQL Injection.
- **Lógica e pontos fracos:** o rastro mostra o caminho do código até a falha, permitindo provocar erros de propósito para descobrir o que o sistema faz e onde ele quebra.
- **Segredos:** às vezes a mensagem de erro inclui strings de conexão, usuário do banco ou valores de configuração.

Por isso o servidor deve **registrar o detalhe internamente** (log, que só a equipe de infraestrutura acessa) e devolver ao cliente apenas uma mensagem genérica (`"Erro interno no servidor. Tente novamente mais tarde."`, status 500). É exatamente o que este projeto faz: o teste `erro interno -> 500 genérico, SEM vazar stack/SQL/caminhos` verifica que nada disso aparece na resposta, e que o stack trace foi para o log.

### Como um padrão consistente de erros ajuda o frontend?

Quando todo erro tem o mesmo formato (`status`, `error`, `message`, `details`, `timestamp`), o frontend pode tratar falhas **de forma automatizada, sem "achismo"**:

- **Um único tratador de erros:** um interceptor (Axios/fetch) lê `error` e decide o que fazer — `VALIDATION_ERROR` mostra mensagens nos campos, `USER_ALREADY_EXISTS` sugere "fazer login", `INTERNAL_SERVER_ERROR` mostra um aviso genérico, e assim por diante. Sem precisar adivinhar o formato de cada rota.
- **Erros por campo:** `details[].field` permite pintar de vermelho exatamente o input errado e exibir a mensagem dele, sem *parsear* texto livre.
- **Código estável vs. texto:** o frontend decide a lógica pelo código (`error`), que é um contrato estável; a `message` pode mudar de redação (ou idioma) sem quebrar nada.
- **Previsibilidade:** como `details` é sempre um array e os campos sempre existem, não há `undefined` inesperado nem `try/catch` defensivo em cada tela. Menos bugs, menos retrabalho entre os times e documentação simples (o catálogo de erros acima).
- **Códigos HTTP corretos** (400, 404, 409, 422, 500) deixam claro de quem é a culpa — do cliente (4xx, corrigir e reenviar) ou do servidor (5xx, tentar de novo depois) —, e o frontend pode, por exemplo, repetir automaticamente apenas nos 5xx.

Em resumo: a API passa a ter um **contrato previsível**, tanto para o que dá certo quanto para o que dá errado.
