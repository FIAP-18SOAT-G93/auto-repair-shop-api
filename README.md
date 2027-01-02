# Sistema Oficina Mecânica

[![CI](https://github.com/FIAP-18SOAT-G93/auto-repair-shop-api/actions/workflows/ci.yml/badge.svg)](https://github.com/FIAP-18SOAT-G93/auto-repair-shop-api/actions/workflows/ci.yml)
[![Segurança](https://github.com/FIAP-18SOAT-G93/auto-repair-shop-api/actions/workflows/security.yml/badge.svg)](https://github.com/FIAP-18SOAT-G93/auto-repair-shop-api/actions/workflows/security.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=FIAP-18SOAT-G93_auto-repair-shop-api&metric=alert_status)](https://sonarcloud.io/project/overview?id=FIAP-18SOAT-G93_auto-repair-shop-api)

Primeira versão do Sistema Integrado de Atendimento e Execução de Serviços de uma oficina mecânica. Tech Challenge da Fase 1 da pós-graduação FIAP SOAT.

## Objetivo

O projeto tem como objetivo substituir as anotações manuais e as planilhas de uma oficina mecânica por um fluxo digital da ordem de serviço, da recepção do veículo à entrega. A API cadastra clientes e veículos, abre a ordem de serviço, registra o diagnóstico com os serviços e as peças, gera o orçamento automaticamente e dá baixa no estoque. O cliente acompanha o andamento e aprova ou rejeita os orçamentos pelo aplicativo, e o gestor mantém o catálogo, repõe o estoque e acompanha o tempo médio de execução dos serviços. O domínio foi modelado com Domain-Driven Design, com foco em qualidade de software e segurança.

## Descrição da solução

A API REST é usada pela equipe da oficina e pelo cliente

| Quem      | O que faz                                                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Atendente | cadastra clientes e veículos, abre a ordem de serviço, registra a decisão do cliente sobre o orçamento e a entrega do veículo                               |
| Mecânico  | faz o diagnóstico, inclui serviços e peças (com baixa no estoque), conclui o diagnóstico, registra reparos adicionais e finaliza a ordem de serviço         |
| Gestor    | mantém o catálogo de serviços e o estoque de peças e insumos, registra entradas de estoque, vê as peças indisponíveis e acompanha o tempo médio de execução |
| Cliente   | com o CPF/CNPJ e o código de acompanhamento, acompanha as próprias ordens de serviço e aprova ou rejeita os orçamentos                                      |

O orçamento é gerado automaticamente ao fim do diagnóstico, com base nos serviços e nas peças incluídos, e o cliente é avisado. Cada ação muda o status da ordem de serviço, seguindo as regras de transição do domínio, e cada mudança fica registrada no histórico.

## Modelagem do domínio (DDD)

- [Modelagem do domínio no Miro](https://miro.com/app/board/uXjVHgZ7nnk=/) (Event Storming, agregados, contextos delimitados, subdomínios e C4)
- [Domain Storytelling](docs/ddd/domain-storytelling.pdf)
- [Event Storming](docs/ddd/event-storming.pdf)
- [Domínio e subdomínios](docs/ddd/dominio-e-subdominios.pdf)
- [Entidades e objetos de valor](docs/ddd/entidades-e-objetos-de-valor.pdf)
- [C4 — níveis 1 a 3](docs/ddd/c4.pdf)
- [Linguagem ubíqua](docs/ddd/linguagem-ubiqua.md)
- [Relação entre a modelagem e o código](docs/ddd/relacao-com-o-codigo.md)
- [Vídeo de apresentação](https://youtu.be/g6BHX-S7aUY)

## Tecnologias

| Área                  | Tecnologia                                                                          |
| --------------------- | ----------------------------------------------------------------------------------- |
| Linguagem e framework | Node.js 24, TypeScript 6 (ESM) e NestJS 12                                          |
| Banco de dados        | PostgreSQL 18 e Prisma 7                                                            |
| Autenticação          | JWT (`@nestjs/jwt` e `passport-jwt`) e senhas com bcrypt                            |
| Validação             | `class-validator` e `class-transformer` nas entradas, Zod nas variáveis de ambiente |
| Documentação da API   | Swagger (`@nestjs/swagger`)                                                         |
| Testes                | Vitest (unitários e integração) e Supertest                                         |
| Qualidade             | oxlint, Prettier e TypeScript em modo strict                                        |
| Contêineres           | Docker, Docker Compose e Kubernetes (Kustomize e kind)                              |
| CI e segurança        | GitHub Actions, SonarCloud, OWASP Dependency-Check, OWASP ZAP e `npm audit`         |

## Banco de dados: por que PostgreSQL

As regras mais importantes do domínio dependem de garantias que um banco relacional oferece:

- **Transações:** a inclusão de uma peça na ordem de serviço e a baixa no estoque acontecem juntas ou não acontecem.
- **Atualização atômica com condição:** a baixa usa `UPDATE ... SET quantity = quantity - n WHERE quantity >= n`, e o estoque nunca fica negativo, mesmo com pedidos simultâneos.
- **Travamento de linha:** as alterações na ordem de serviço usam `SELECT ... FOR UPDATE`, para que duas alterações simultâneas na mesma ordem de serviço não se percam.
- **Índice único parcial:** `UNIQUE (vehicle_id) WHERE delivered_at IS NULL` garante uma ordem de serviço aberta por veículo direto no banco.
- **Integridade:** chaves estrangeiras entre a ordem de serviço e os seus itens, orçamentos e histórico, e restrições `CHECK` nos preços e no saldo do catálogo e do estoque.

O Prisma traz as migrations versionadas e os tipos gerados a partir do schema.

## Arquitetura

### Monólito modular em camadas

Aplicação é um monólito modular, o código é dividido em módulos NestJS, um para cada contexto delimitado identificado no Event Storming. Cada módulo tem as próprias regras e tabelas, e só conversa com os outros por interfaces bem definidas. Essa separação mantém o código organizado pelo negócio, e não pela tecnologia, e permite que um módulo seja extraído para um serviço próprio no futuro, se for necessário.

| Módulo          | Contexto delimitado | Tipo de subdomínio | Responsabilidade                                                                       |
| --------------- | ------------------- | ------------------ | -------------------------------------------------------------------------------------- |
| `service-order` | Atendimento         | core               | ordem de serviço, orçamento, histórico de status, acompanhamento do cliente e métricas |
| `customer`      | Cadastro            | suporte            | clientes (CPF/CNPJ) e veículos (placa)                                                 |
| `catalog`       | Catálogo e Estoque  | suporte            | serviços e peças ou insumos, com o controle do estoque                                 |
| `auth`          | Identidade e Acesso | genérico           | usuários da equipe, login e controle de acesso por função                              |

### Camadas de cada módulo

| Camada           | Responsabilidade                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain`         | as regras de negócio, agregados, objetos de valor, eventos e erros de domínio. É TypeScript puro, sem NestJS nem Prisma, e é testado sem banco                          |
| `application`    | os casos de uso que carregam os agregados, executam os comandos do domínio, gravam o resultado e controlam a transação. Também é TypeScript puro, sem NestJS nem Prisma |
| `infrastructure` | os detalhes técnicos como repositórios com Prisma e adaptadores para os outros módulos                                                                                  |
| `presentation`   | a entrada HTTP com controllers, DTOs validados e documentação do Swagger                                                                                                |

Regras de dependência:

- O domínio não depende de nenhuma outra camada. As regras de negócio ficam nele, nunca nos controllers ou nos repositórios.
- O caso de uso depende de interfaces (os repositórios e as portas), e a infraestrutura as implementa. Trocar o banco ou o ORM não muda o domínio nem os casos de uso.
- Os módulos se integram pelos casos de uso, nunca acessando as tabelas uns dos outros. Por exemplo, a ordem de serviço consulta o cadastro pela porta `CustomerDirectory` e o estoque pela porta `PartStock`, e cada porta tem um adaptador que chama os casos de uso do outro módulo.
- Entre agregados, a referência é sempre por ID (`customerId`, `vehicleId`, `serviceId`, `partId`).
- Controllers e DTOs de um módulo não reaproveitam os de outro. A exceção é o controle de acesso do `auth` (`@Roles()`, `@Public()`, `@CurrentUser()`), que vale para todas as rotas.

### Relação com a Clean Architecture

As camadas seguem a regra de dependência da Clean Architecture: as dependências apontam sempre para dentro, e um círculo interno não sabe que os externos existem.

| Círculo da Clean Architecture | Camada no projeto                                                              |
| ----------------------------- | ------------------------------------------------------------------------------ |
| Entidades                     | `domain`                                                                       |
| Casos de uso                  | `application`                                                                  |
| Adaptadores de interface      | `presentation` (entrada HTTP) e `infrastructure` (Prisma, logger, notificação) |
| Frameworks e drivers          | NestJS, Prisma, PostgreSQL                                                     |

Como os casos de uso não têm `@Injectable()`, o NestJS não descobre as dependências deles sozinho. Elas são declaradas no `*.module.ts` de cada módulo, a composition root, com o helper `useCaseProvider`:

```ts
useCaseProvider(ApproveQuoteUseCase, [ServiceOrderRepository, UnitOfWork]);
```

O helper confere na compilação se a lista de dependências bate com o construtor do caso de uso. O módulo é o único lugar que conhece as classes concretas e liga cada porta ao seu adaptador.

### Código compartilhado (`shared`)

A pasta `src/shared` não é um contexto delimitado e não tem regras de negócio de nenhum módulo. Ela guarda a base que todos os módulos usam, organizada nas mesmas camadas:

| Camada           | O que tem                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain`         | as bases `Entity` e `AggregateRoot` (que guarda os eventos de domínio), a interface `DomainEvent`, os objetos de valor `Money` e `Quantity` e o `DomainError` com as suas categorias: validação, não encontrado, conflito e autenticação                                                                                                                                                                                     |
| `application`    | as portas `UnitOfWork`, que abre a transação dos casos de uso e guarda para depois dela o que não pode ser desfeito, como o envio de um e-mail; `NotificationGateway`, a camada anticorrupção do aviso ao cliente; e `ApplicationLogger`, que registra falhas toleradas sem prender os casos de uso ao logger do NestJS                                                                                                      |
| `infrastructure` | o `PrismaService` e o `PrismaUnitOfWork`, que propaga a transação para os repositórios com `AsyncLocalStorage`; o filtro que converte o `DomainError` em resposta HTTP (400, 404, 409 ou 401); a validação das variáveis de ambiente; o `SmtpNotificationGateway`, que envia os avisos por e-mail, e o `LoggerNotificationGateway`, usado quando não há servidor SMTP; o `NestApplicationLogger`; o helper `useCaseProvider` |

O `shared` não importa nada dos módulos, e os módulos importam do `shared`. Assim, `Money` e `Quantity` têm uma única definição para o catálogo e para a ordem de serviço, e a regra que transforma um erro de domínio em status HTTP fica num lugar só.

### Ciclo de vida da ordem de serviço

```mermaid
stateDiagram-v2
    [*] --> RECEIVED: abertura
    RECEIVED --> IN_DIAGNOSIS: início do diagnóstico
    IN_DIAGNOSIS --> AWAITING_APPROVAL: conclusão do diagnóstico (gera o orçamento)
    AWAITING_APPROVAL --> IN_EXECUTION: aprovação, ou rejeição de um reparo adicional
    AWAITING_APPROVAL --> FINISHED: rejeição do orçamento inicial
    IN_EXECUTION --> AWAITING_APPROVAL: reparo adicional (novo orçamento)
    IN_EXECUTION --> FINISHED: finalização
    FINISHED --> DELIVERED: entrega
    DELIVERED --> [*]
```

Qualquer outra transição é recusada pelo domínio. Regras principais:

- Um veículo só pode ter uma ordem de serviço aberta (não entregue), garantido no caso de uso e por um índice único parcial no banco.
- A ordem de serviço abre como "Recebida", com o CPF/CNPJ de um cliente e a placa de um veículo já cadastrados, e já pode trazer os serviços e as peças pedidos. Depois da abertura, novos itens só entram no diagnóstico ou num reparo adicional.
- O preço do serviço e da peça é congelado no item quando ele entra na ordem de serviço.
- A peça tem baixa no estoque no momento da inclusão, na mesma transação. Sem saldo, a API responde 409 e nada é gravado.
- Cada reparo adicional gera uma nova versão do orçamento, só com os itens novos. O valor a pagar é a soma dos orçamentos aprovados.
- A decisão sobre o orçamento informa a versão consultada, para que um pedido repetido ou atrasado não decida uma versão que o cliente não viu.
- A decisão também pode chegar de um sistema externo, por um webhook assinado. O mesmo evento enviado de novo não decide outra vez.
- O cliente recebe um e-mail a cada mudança de status, enviado só depois que a mudança é gravada. Uma falha no envio é registrada em log e não altera a ordem de serviço.
- A rejeição estorna as peças do orçamento rejeitado. A do orçamento inicial finaliza a ordem de serviço sem execução, e a de um reparo adicional retoma a execução.
- O tempo de execução soma os períodos em "Em execução" e não conta a espera pela aprovação de um reparo adicional.
- A listagem de ordens de serviço, da equipe e do cliente, traz primeiro as "Em execução", depois as "Aguardando aprovação", as "Em diagnóstico" e as "Recebidas", da mais antiga para a mais nova. As finalizadas e as entregues só aparecem quando o filtro de status pede por elas.

## Estrutura de pastas

```
src/
  modules/
    auth/             Identidade e Acesso: usuários, login e funções
    customer/         Cadastro: clientes e veículos
    catalog/          Catálogo e Estoque: serviços, peças e insumos
    service-order/    Atendimento: ordem de serviço, orçamento, acompanhamento e métricas
      domain/
      application/
      infrastructure/
      presentation/
      testing/        fakes usados nos testes unitários
  shared/
    domain/           Money, Quantity, Entity, AggregateRoot e erros de domínio
    application/      UnitOfWork e NotificationGateway
    infrastructure/   Prisma, validação do ambiente, filtro de erros e notificação
  health/             rotas de saúde usadas pelo Docker e pelo Kubernetes
prisma/               schema, migrations e seed
test/                 testes de integração (e2e)
k8s/
  base/               manifestos comuns a todos os ambientes
  overlays/local/     ajustes para o cluster local, com o PostgreSQL e o Mailpit dentro dele
  kind/               configuração do cluster local e o metrics-server
docs/
  ddd/                Domain Storytelling, Event Storming, subdomínios, entidades, C4, linguagem ubíqua e relação com o código
  postman/            coleção de requisições
  security/           relatório de vulnerabilidades e evidências
```

## Pré-requisitos

- Para rodar com Docker: [Docker](https://www.docker.com/get-started/) e [Docker Compose](https://docs.docker.com/compose/install/).
- Para rodar localmente: Node.js 24 e um PostgreSQL acessível (o do Docker Compose serve).
- Para rodar no Kubernetes: Docker, [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation) e [kubectl](https://kubernetes.io/docs/tasks/tools/).

## Como rodar com Docker

1. Crie o arquivo `.env` a partir do modelo `.env.example`:

   ```bash
   cp .env.example .env              # Linux/macOS
   Copy-Item .env.example .env       # Windows (PowerShell)
   ```

   Troque o `JWT_SECRET` e o `QUOTE_WEBHOOK_SECRET` por valores aleatórios diferentes, de pelo menos 32 caracteres, e, se quiser, o `DB_PASSWORD`. O comando para gerar um segredo está no próprio `.env.example`.

2. Confira se as portas `5432` (PostgreSQL), `3000` (API), `1025` e `8025` (Mailpit) estão livres.

3. Suba tudo:

   ```bash
   docker compose up --build
   ```

   O Compose sobe quatro serviços:

   | Serviço    | O que faz                                                        |
   | ---------- | ---------------------------------------------------------------- |
   | `postgres` | banco PostgreSQL 18, com os dados em um volume                   |
   | `mailpit`  | servidor de e-mail de teste, que guarda tudo e não entrega nada  |
   | `migrate`  | aplica as migrations, carrega os dados de demonstração e termina |
   | `api`      | a API, depois que o `migrate` termina com sucesso                |

4. Acesse:
   - Documentação da API (Swagger): http://localhost:3000/docs
   - Saúde da API: http://localhost:3000/health/ready
   - E-mails enviados aos clientes (Mailpit): http://localhost:8025

Para parar:

```bash
docker compose down       # remove os contêineres e mantém os dados
docker compose down -v    # remove também o volume com os dados do banco
```

## Como rodar localmente

```bash
npm install
docker compose up -d postgres mailpit   # banco e servidor de e-mail de teste
npx prisma migrate dev               # aplica as migrations
npx prisma db seed                   # carrega os dados de demonstração
npm run start:dev                    # API em modo watch
```

A API lê a conexão das variáveis de banco do `.env`.

### Variáveis de ambiente

| Variável                     | Descrição                                                                         | Padrão        |
| ---------------------------- | --------------------------------------------------------------------------------- | ------------- |
| `NODE_ENV`                   | `development`, `production` ou `test`                                             | `development` |
| `PORT`                       | porta da API                                                                      | `3000`        |
| `DB_HOST`                    | host do PostgreSQL                                                                | —             |
| `DB_PORT`                    | porta do PostgreSQL                                                               | `5432`        |
| `DB_USER`                    | usuário do banco                                                                  | —             |
| `DB_PASSWORD`                | senha do banco                                                                    | —             |
| `DB_NAME`                    | nome do banco                                                                     | —             |
| `DB_POOL_MAX`                | máximo de conexões com o banco por instância da API                               | `10`          |
| `JWT_SECRET`                 | segredo do JWT, com no mínimo 32 caracteres                                       | —             |
| `JWT_EXPIRES_IN`             | validade do token (ex.: `15m`, `1h`, `7d`)                                        | —             |
| `QUOTE_WEBHOOK_SECRET`       | segredo que assina o webhook de decisão do orçamento, com no mínimo 32 caracteres | —             |
| `CORS_ORIGINS`               | sites que podem chamar a API pelo navegador, separados por vírgula                | nenhum        |
| `TRUST_PROXY_HOPS`           | quantidade de proxies HTTP entre o cliente e a API                                | `0`           |
| `LOGIN_RATE_LIMIT`           | tentativas de login por minuto, por IP                                            | `10`          |
| `SMTP_HOST`                  | servidor de e-mail; sem ele, os avisos só vão para o log                          | —             |
| `SMTP_PORT`                  | porta do servidor de e-mail                                                       | `587`         |
| `SMTP_USER`, `SMTP_PASSWORD` | usuário e senha do servidor de e-mail, sempre juntos                              | —             |
| `MAIL_FROM`                  | remetente dos e-mails, obrigatório com o `SMTP_HOST`                              | —             |

Para enviar e-mails de verdade, é necessário rodar a API fora do Docker e trocar as variáveis `SMTP_*` pelas do provedor (Amazon SES, Gmail com senha de app ou outro). No `docker-compose.yml`, o servidor é sempre o Mailpit. Com usuário e senha, a API exige uma conexão criptografada.

As variáveis são validadas na inicialização. Se alguma estiver ausente ou inválida, a API não sobe e informa qual é.

### Saúde e desligamento

| Rota            | O que verifica                      | Se falhar                                        |
| --------------- | ----------------------------------- | ------------------------------------------------ |
| `/health/live`  | se o processo da API responde       | o contêiner deve ser reiniciado                  |
| `/health/ready` | se a API consegue consultar o banco | a instância não deve receber requisições (`503`) |

A rota `/health/live` não consulta o banco. Se consultasse, uma queda do banco faria o Kubernetes reiniciar todas as instâncias, sem resolver o problema.

Ao receber o `SIGTERM`, a API para de aceitar conexões, termina as requisições em andamento e só então fecha as conexões com o banco.

O total de conexões abertas pode chegar a `DB_POOL_MAX` multiplicado pela quantidade de instâncias, e precisa caber no `max_connections` do PostgreSQL.

## Como rodar no Kubernetes (kind)

O [kind](https://kind.sigs.k8s.io/) cria um cluster Kubernetes dentro do Docker, sem custo de nuvem. Os manifestos ficam em [`k8s/`](k8s/) e usam o Kustomize, que já vem no `kubectl`.

| Recurso                                          | Para que serve                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `Deployment` `api`                               | roda os pods da API e troca de versão sem ficar fora do ar                   |
| `Service` `api`                                  | endereço único que divide as requisições entre os pods prontos               |
| `HorizontalPodAutoscaler` `api`                  | mantém de 2 a 6 pods, com alvo de 70% de CPU e 80% de memória                |
| `PodDisruptionBudget` `api`                      | mantém ao menos 1 pod no ar durante manutenções do cluster                   |
| `ConfigMap` `api-config`, `Secret` `api-secret`  | variáveis de ambiente comuns e sensíveis; uma mudança nelas reinicia os pods |
| `Job` `migrate`                                  | aplica as migrations e carrega os dados de demonstração                      |
| `StatefulSet` `postgres`, `Deployment` `mailpit` | banco e servidor de e-mail de teste, só no cluster local                     |

1. Crie o arquivo de segredos, que fica fora do Git, e troque os valores:

   ```bash
   cp k8s/overlays/local/secret.env.example k8s/overlays/local/secret.env          # Linux/macOS
   Copy-Item k8s/overlays/local/secret.env.example k8s/overlays/local/secret.env   # Windows (PowerShell)
   ```

2. Crie o cluster e instale o metrics-server, de onde o HPA lê o consumo dos pods:

   ```bash
   kind create cluster --config k8s/kind/cluster.yaml
   kubectl apply -k k8s/kind/metrics-server
   ```

3. Construa as imagens e carregue no cluster:

   ```bash
   docker build --target runtime -t auto-repair-shop-api:local .
   docker build --target migrator -t auto-repair-shop-migrate:local .
   kind load docker-image --name auto-repair-shop auto-repair-shop-api:local auto-repair-shop-migrate:local
   ```

4. Aplique os manifestos e espere a API ficar pronta:

   ```bash
   kubectl apply -k k8s/overlays/local
   kubectl config set-context --current --namespace=auto-repair-shop
   kubectl wait --for=condition=complete job/migrate --timeout=300s
   kubectl rollout status deployment/api
   ```

   Os primeiros pods podem reiniciar algumas vezes, até o PostgreSQL aceitar conexões.

5. Acesse a documentação da API em http://localhost:8080/docs. Para ver os e-mails, rode `kubectl port-forward service/mailpit 8026:8025` e abra http://localhost:8026.

Para acompanhar:

```bash
kubectl get pods,hpa
kubectl logs -l app=api --prefix -f
```

Depois de mudar o código, repita o passo 3 e recrie os pods. O Job é apagado antes, porque o Kubernetes não deixa alterar um Job já criado:

```bash
kubectl delete job migrate
kubectl apply -k k8s/overlays/local
kubectl rollout restart deployment/api
```

Para remover tudo, inclusive os dados:

```bash
kind delete cluster --name auto-repair-shop
```

## Como testar

```bash
npm test               # testes unitários (domínio e casos de uso, sem banco)
npm run test:cov       # testes unitários com o relatório de cobertura
npm run test:e2e       # testes de integração com o PostgreSQL e o Mailpit
npm run lint           # verificação de lint com oxlint
npm run typecheck      # verificação de tipos do TypeScript
npm run format:check   # verificação de formatação com Prettier
npm run build          # compilação
```

Os testes do domínio foram escritos antes da implementação, método TDD.

**Cobertura:** o `npm run test:cov` mede as pastas `domain/`, onde ficam as regras de negócio, e `application/`, onde ficam os fluxos dos casos de uso, e falha se a cobertura ficar abaixo de 80%. O relatório fica na pasta `coverage/` e também é publicado a cada execução do CI e no [SonarCloud](https://sonarcloud.io/project/overview?id=FIAP-18SOAT-G93_auto-repair-shop-api).

**CI:** cada pull request roda o lint, a verificação de tipos, a formatação, o build, os testes unitários com cobertura, os testes de integração com um PostgreSQL e um Mailpit reais, a montagem das imagens Docker e as análises de segurança.

## Documentação da API

Com a API no ar, o Swagger fica disponível em http://localhost:3000/docs, com as rotas agrupadas por seção.

### Autenticação

**Equipe:**

1. Entre com `POST /auth/login` usando um dos usuários de demonstração.
2. Copie o `accessToken` da resposta e cole no botão **Authorize** do Swagger.

**Cliente:**

1. Abra uma ordem de serviço com o atendente (`POST /service-orders`). A resposta traz o `trackingCode` (ex.: `K7QM-4XPA`), que vai no recibo do cliente.
2. Entre com `POST /auth/customer`, informando o CPF/CNPJ do cliente e o código de acompanhamento (`trackingCode`).
3. Com o token do cliente, use as rotas da seção **Acompanhamento do cliente**.

**Sistema externo (webhook):**

Um provedor de e-mail, WhatsApp ou outro sistema avisa a decisão do cliente com `POST /webhooks/quote-decisions`:

```json
{
  "eventId": "evt_01JB2Q8Z6V",
  "serviceOrderId": "8c1f0f7e-6f0b-4b52-9f0e-0d6c2f1b7a11",
  "version": 1,
  "decision": "REJECTED",
  "reason": "Valor acima do esperado"
}
```

A rota não usa JWT. Quem envia assina cada requisição com o segredo combinado (`QUOTE_WEBHOOK_SECRET`), em dois headers:

- `X-Webhook-Timestamp`: o momento do envio, em segundos desde 1970 (Unix). A requisição vale por 5 minutos.
- `X-Webhook-Signature`: `sha256=` seguido do HMAC-SHA256, em hexadecimal, de `{timestamp}.{corpo}`, com os bytes exatos do corpo.

A resposta é `204`, inclusive quando o mesmo `eventId` chega de novo. Uma decisão recusada (`404` ou `409`) não fica registrada, e o evento pode ser reenviado.

### Usuários de demonstração

O [seed](prisma/seed.ts) cria três usuários da equipe, todos com a senha `Oficina@123`:

| Função    | E-mail                  |
| --------- | ----------------------- |
| Atendente | `atendente@oficina.com` |
| Mecânico  | `mecanico@oficina.com`  |
| Gestor    | `gestor@oficina.com`    |

Também cria seis serviços no catálogo (como troca de óleo, alinhamento e revisão de freios) e seis peças e insumos.

### Exemplos de requisição

A coleção do Postman em [`docs/postman/auto-repair-shop-api.postman_collection.json`](docs/postman/auto-repair-shop-api.postman_collection.json) tem o roteiro do ciclo completo de uma ordem de serviço: login da equipe, cadastro do cliente e do veículo, abertura, diagnóstico com baixa no estoque, aprovação pelo cliente, reparo adicional rejeitado, decisão por webhook assinado, finalização, entrega e as consultas do gestor, além dos erros esperados (peça sem saldo, versão errada do orçamento e acesso negado).

1. No Postman, use **Import** e escolha o arquivo da coleção.
2. Na aba **Variables** da coleção, deixe o `webhookSecret` igual ao `QUOTE_WEBHOOK_SECRET` do seu `.env`.
3. Com a API no ar, clique em **Run** para executar as requisições em ordem.

## Segurança

- **Cabeçalhos HTTP:** o Helmet envia os cabeçalhos de segurança (`Content-Security-Policy`, `X-Content-Type-Options` e outros) e remove o `X-Powered-By`.
- **CORS:** por padrão, nenhum outro site chama a API pelo navegador. As exceções ficam em `CORS_ORIGINS`. O Swagger não precisa de exceção, porque é servido pela própria API.
- **Limite de requisições:** cada IP pode fazer 10 tentativas por minuto em cada rota de login (equipe e cliente) e 60 chamadas por minuto no webhook. Acima disso, a resposta é `429`, com o tempo de espera em segundos no cabeçalho `Retry-After`.
- **IP do cliente:** o limite depende do IP. Atrás de um proxy HTTP, informe a quantidade de proxies em `TRUST_PROXY_HOPS`. Com um valor menor que o real, todos os clientes dividem o mesmo limite. Com um valor maior, um cliente pode inventar o próprio IP e escapar dele.
- **Imagens Docker:** as dependências são instaladas sem rodar os scripts delas (`--ignore-scripts`). A única exceção é o `@prisma/engines`, que baixa o motor das migrations. A imagem da API leva só as dependências de produção, e as duas imagens rodam com o usuário `node`, sem privilégios de root.

O [relatório de vulnerabilidades](docs/security/relatorio-vulnerabilidades.md) traz os resultados do SonarCloud, do OWASP Dependency-Check e do OWASP ZAP.

## Limitações conhecidas e evoluções

- **Notificação:** o e-mail é enviado durante a requisição, com espera limitada a poucos segundos, e não é reenviado se falhar. Uma fila com novas tentativas fica para uma próxima versão. Cliente sem e-mail cadastrado não é avisado.
- **Pagamento:** o pagamento da ordem de serviço fica para uma próxima versão.
- **Métricas:** o tempo médio é calculado em memória a partir das ordens de serviço finalizadas. A média por serviço usa a duração da ordem de serviço inteira, porque o sistema não registra o início e o fim de cada serviço.
- **Limite de requisições:** a contagem fica na memória de cada instância. Com três réplicas, o limite efetivo pode chegar a três vezes o configurado. Um limite global exigiria um armazenamento compartilhado, como o Redis.

## Licença

MIT
