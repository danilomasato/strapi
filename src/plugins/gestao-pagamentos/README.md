# Gestão de Pagamentos — Strapi 5 + Banco Inter

Plugin local independente para o Strapi 5. Inclui painel administrativo, histórico local de cobranças, emissão pela API Cobrança Boleto com Pix V3 do Banco Inter, consulta/sincronização, download PDF, cancelamento via rota administrativa e endpoint de webhook.

## Instalação

1. Extraia a pasta `gestao-pagamentos` em `src/plugins/gestao-pagamentos`.
2. Ative em `config/plugins.ts`:

```ts
export default ({ env }) => ({
  'gestao-pagamentos': {
    enabled: true,
    resolve: './src/plugins/gestao-pagamentos',
  },
});
```

3. Configure as variáveis de ambiente descritas abaixo.
4. Reinicie o Strapi e reconstrua o painel administrativo (`npm run build` ou `yarn build`).

## Variáveis de ambiente

```dotenv
INTER_CLIENT_ID=seu_client_id
INTER_CLIENT_SECRET=seu_client_secret
INTER_CERT_PATH=./certs/inter.crt
INTER_KEY_PATH=./certs/inter.key
# Opcional, caso o Inter forneça CA específica:
# INTER_CA_PATH=./certs/ca.crt
# Opcional: base de cobrança V3 (sandbox ou produção conforme documentação/contrato do Inter)
INTER_API_BASE_URL=https://cdpj.partners.bancointer.com.br/cobranca/v3
INTER_OAUTH_URL=https://cdpj.partners.bancointer.com.br/oauth/v2/token
INTER_OAUTH_SCOPE=boleto-cobranca.read boleto-cobranca.write
# Opcional quando sua integração exige identificar a conta:
INTER_CONTA_CORRENTE=
# Segredo definido por você para validar callbacks recebidos pelo endpoint público:
INTER_WEBHOOK_SECRET=gere-um-segredo-longo-e-aleatorio
```

Também é possível fornecer `INTER_CERT_PEM` e `INTER_KEY_PEM` em vez de caminhos. Os certificados e chaves nunca são enviados ao navegador nem persistidos na tabela de cobranças.

## Webhook

Cadastre no Inter a URL pública `https://SEU-DOMINIO/api/gestao-pagamentos/webhook/inter` e configure o header `x-tsa-webhook-secret` com o mesmo valor de `INTER_WEBHOOK_SECRET`, se o cadastro de webhook do seu contrato permitir headers customizados. Caso a API do Inter não permita esse header, implemente a validação de autenticidade exigida pelo contrato do Inter antes de expor o endpoint; não deixe o endpoint sem validação em produção.

## Observações importantes

- A integração usa Cobrança V3, não a antiga API Boleto V2. A V3 processa a emissão de forma assíncrona: primeiro retorna `codigoSolicitacao`; a cobrança é completada por consulta posterior ou callback.
- A V3 aceita boleto e Pix na mesma cobrança (`formasRecebimento`).
- O certificado mTLS, Client ID, Client Secret e escopos precisam ser habilitados na integração da conta PJ do Banco Inter. A emissão real depende de habilitação/contrato e homologação no Inter.
- O formulário envia nome, CPF/CNPJ, e-mail, telefone, valor, vencimento e identificador. O endereço do locatário pode ser enviado no objeto `endereco` ao ampliar o formulário conforme exigência da conta/contrato.
- Nunca faça testes de emissão em produção com dados reais sem validar o ambiente Sandbox e as regras do Banco Inter.

## Endpoints administrativos (autenticados pelo Strapi)

- `GET /gestao-pagamentos/cobrancas`
- `GET /gestao-pagamentos/pagadores/:documento/cobrancas` (histórico completo do locatário, sem depender dos filtros da listagem)
- `POST /gestao-pagamentos/cobrancas`
- `POST /gestao-pagamentos/cobrancas/:id/sincronizar`
- `POST /gestao-pagamentos/cobrancas/:id/cancelar`
- `GET /gestao-pagamentos/cobrancas/:id/pdf`
- `GET /gestao-pagamentos/sumario`
- `GET /gestao-pagamentos/conexao`

Webhook: `POST /api/gestao-pagamentos/webhook/inter`.

## Modo de demonstração (pagamentos fictícios)

Para visualizar a interface com registros de exemplo, abra a página do plugin no painel administrativo acrescentando `?pagamentosMock` à URL. Exemplo: `/admin/plugins/gestao-pagamentos?pagamentosMock`.

Nesse modo, o painel carrega uma lista local de pagamentos fictícios, com diferentes situações, valores e vencimentos. A busca e o filtro por situação funcionam sobre essa lista. As operações de emissão, sincronização, cancelamento, PDF e teste de conexão não executam chamadas ao Banco Inter enquanto o parâmetro estiver presente. Remova `?pagamentosMock` da URL para voltar ao carregamento normal pela API.

## Detalhes e edição de cobranças

Na listagem, use **Detalhes** para abrir a ficha individual de uma cobrança. A tela consulta os dados completos do histórico local e permite editar os campos cadastrais internos autorizados.

- Com `?pagamentosMock`, os dados fictícios podem ser editados apenas em memória no navegador; nenhuma alteração é enviada ao Banco Inter ou persistida no Strapi.
- Em modo real, a ficha é carregada por `GET /admin/gestao-pagamentos/cobrancas/:id`.
- A atualização cadastral usa `PUT /admin/gestao-pagamentos/cobrancas/:id` e persiste somente nome, CPF/CNPJ, e-mail, telefone, identificador interno e observação no histórico local.
- Valor e vencimento aparecem como consulta e não são alterados pela tela. Alterar uma cobrança já emitida diretamente no Banco Inter depende de operação disponibilizada pelo banco; este plugin não simula essa operação.

## Agendamentos recorrentes por locatário

O plugin também registra programações independentes por locatário. Acesse **Agendamentos** no cabeçalho do painel e cadastre locatário, CPF/CNPJ, valor, primeiro vencimento, frequência e data final opcional. Na ficha de uma cobrança existente há também a ação **Criar agendamento para este locatário**, que pré-preenche os dados conhecidos.

- Frequências: semanal, quinzenal, mensal, trimestral, semestral e anual.
- Cada programação possui status ativo, pausado ou encerrado, próxima execução e histórico dos códigos de cobrança emitidos.
- O processamento automático está registrado para todos os dias às 09:00, fuso `America/Sao_Paulo`, usando o serviço cron do Strapi.
- A rota administrativa `POST /admin/gestao-pagamentos/agendamentos/processar` permite executar manualmente a verificação de agendamentos vencidos.
- A emissão de cada parcela é enviada ao Banco Inter e só avança a próxima data após o banco retornar um código de solicitação e o registro local da cobrança ser criado.
- Se a emissão falhar, o agendamento permanece na mesma data para permitir nova tentativa após corrigir a causa. Verifique os logs `[GestaoPagamentos]` antes de reprocessar.
- A nova collection `gp_agendamentos` é criada pelo Strapi ao iniciar/buildar o plugin; mantenha backup do banco antes de publicar alterações de schema.

O cron executa no servidor do Strapi. Em instalações com múltiplas instâncias, configure apenas uma instância como responsável pelo cron ou use um mecanismo externo com lock distribuído para impedir execuções concorrentes.

## Lembretes automáticos por e-mail

O plugin envia e-mails automáticos para o endereço cadastrado no locatário por meio do endpoint PHP independente `dispatch-pagamentos.php`, hospedado na Hostinger. O PHP utiliza PHPMailer e a mesma configuração `email-config.php` já usada pelo `dispatch-landpage.php`; o arquivo original das landing pages não precisa ser alterado. O Strapi não utiliza `@strapi/plugin-email`, Nodemailer nem SMTP próprio para estes lembretes. A rotina é executada diariamente às **09:10 (America/Sao_Paulo)**.

A régua padrão é:

- 5 dias antes do vencimento;
- 1 dia antes do vencimento;
- no dia do vencimento;
- 1 dia após o vencimento;
- 5 dias após o vencimento.

Cada etapa é registrada no campo `lembretesEnviados` da cobrança para evitar o reenvio diário do mesmo aviso. Antes de enviar, a rotina consulta a cobrança diretamente no Banco Inter e atualiza o status local. Se a consulta bancária falhar ou não retornar uma situação válida, o e-mail não é enviado. Cobranças pagas, canceladas ou sem e-mail cadastrado não recebem lembretes. O registro de envio é persistido somente após o provider confirmar o envio.

**Configuração obrigatória:**

1. Envie `dispatch-pagamentos.php` para a mesma pasta da Hostinger onde estão `dispatch-landpage.php`, `vendor/autoload.php` e `email-config.php`.
2. Crie nessa pasta `pagamentos-config.php` com o conteúdo abaixo, usando um token aleatório forte:

```php
<?php
return [
    'api_token' => 'COLOQUE_AQUI_O_MESMO_TOKEN_DO_STRAPI',
];
```

3. No `.env` do Strapi, configure:

```env
PAGAMENTOS_EMAIL_ENDPOINT=https://tudosobreap.com.br/dispatch-pagamentos.php
PAGAMENTOS_EMAIL_TOKEN=COLOQUE_AQUI_O_MESMO_TOKEN_DO_PHP
```

O token deve ser idêntico nos dois lados e nunca deve ser colocado no frontend. O endpoint aceita somente POST autenticado por `Authorization: Bearer`. O arquivo PHP de pagamentos é separado do `dispatch-landpage.php`, utiliza o mesmo PHPMailer e `email-config.php`, envia ao e-mail do locatário e possui registro de idempotência em `pagamentos-mail-log/`. Garanta permissão de escrita para o PHP nesse diretório; proteja-o contra acesso HTTP direto (o script grava somente arquivos `.json` e `.lock`, mas a pasta deve ser bloqueada por regra do servidor). Não altere nem substitua o arquivo atual de landing pages.

O cron executa às 09:10 (America/Sao_Paulo). Cada etapa é registrada no campo `lembretesEnviados` da cobrança para evitar reenvio. Antes de enviar, a rotina consulta a cobrança diretamente no Banco Inter; se a consulta falhar ou não retornar situação válida, o e-mail não é enviado. Cobranças pagas/canceladas ou sem e-mail não recebem lembretes. O registro Strapi é persistido somente após o endpoint PHP confirmar o envio.

O campo `lembretesEnviados` é persistido na collection `gp_cobrancas`; faça backup do banco antes da atualização de schema. Em ambientes com múltiplas instâncias Strapi, mantenha apenas uma instância executando o cron ou configure lock distribuído para evitar envios duplicados.

## Regras operacionais da interface

- A lista principal mantém somente as ações de consulta **Histórico** e **Detalhes**. Sincronização bancária, PDF do boleto e solicitação de cancelamento ficam na ficha individual da cobrança.
- A sincronização consulta o Banco Inter e atualiza o status e os dados de recebimento no histórico local. A solicitação de cancelamento não significa cancelamento confirmado; o status deve ser confirmado por sincronização ou callback do banco.
- O histórico do locatário é consultado pelo CPF/CNPJ e não depende dos filtros ou dos primeiros 100 registros carregados na listagem.
- Agendamentos encerrados são preservados como histórico em vez de excluídos definitivamente. Ao criar um agendamento a partir de uma cobrança, a primeira data de execução deve ser escolhida explicitamente para evitar emitir uma segunda cobrança na mesma data.
- Na edição do agendamento, os campos de locatário, documento e formas de recebimento também são persistidos e validados.

## Relatórios e acompanhamento de inadimplência

- A tela principal apresenta os totais financeiros das cobranças listadas: valores recebidos, em aberto e vencidos. Os valores respeitam a busca e o filtro selecionados e refletem os registros carregados na tela (até 100 cobranças mais recentes).
- A faixa de atraso distribui as cobranças com status `VENCIDO` em até 30 dias, de 31 a 60 dias e mais de 60 dias. A classificação considera a data de vencimento e o relógio local do navegador; o status continua sendo o status recebido do Banco Inter.
- **Exportar CSV** gera uma planilha das cobranças atualmente listadas, respeitando a busca e o filtro. O histórico individual do locatário também pode ser exportado separadamente.
- Nas cobranças pendentes ou vencidas, **Lembrar** abre o WhatsApp com uma mensagem sugerida e os dados da cobrança. O envio é manual: o operador pode revisar e editar o texto antes de enviar. O sistema não dispara mensagens automaticamente.
- Esses recursos são relatórios e apoio operacional. Não efetuam baixa manual, não confirmam pagamentos, não aplicam multa/juros no Banco Inter e não executam repasses.
