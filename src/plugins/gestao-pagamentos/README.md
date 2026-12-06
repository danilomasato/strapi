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
- O formulário envia nome, CPF/CNPJ, e-mail, telefone, valor, vencimento e identificador. O endereço do pagador pode ser enviado no objeto `endereco` ao ampliar o formulário conforme exigência da conta/contrato.
- Nunca faça testes de emissão em produção com dados reais sem validar o ambiente Sandbox e as regras do Banco Inter.

## Endpoints administrativos (autenticados pelo Strapi)

- `GET /gestao-pagamentos/cobrancas`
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
