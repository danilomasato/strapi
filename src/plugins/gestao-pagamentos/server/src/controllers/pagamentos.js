'use strict';
const { errors } = require('@strapi/utils');
const { ValidationError, NotFoundError } = errors;
const UID = 'plugin::gestao-pagamentos.cobranca';

function diagnostic(strapi, level, event, details = {}) {
  try {
    const logger = strapi && strapi.log;
    const message = `[GestaoPagamentos] ${event} ${JSON.stringify(details)}`;
    if (logger && typeof logger[level] === 'function') logger[level](message);
    else if (logger && typeof logger.info === 'function') logger.info(message);
  } catch (_) { /* logging must never interrupt payment operations */ }
}

async function traced(strapi, action, fn) {
  const startedAt = Date.now();
  diagnostic(strapi, 'info', `API ${action}: início`);
  try {
    const result = await fn();
    diagnostic(strapi, 'info', `API ${action}: sucesso`, { durationMs: Date.now() - startedAt });
    return result;
  } catch (error) {
    diagnostic(strapi, 'error', `API ${action}: falha`, { durationMs: Date.now() - startedAt, message: error && error.message, stack: error && error.stack });
    throw error;
  }
}

const cleanDigits = (value) => String(value || '').replace(/\D/g, '');
const toMoney = (value) => {
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number) || number <= 0) throw new ValidationError('Informe um valor maior que zero.');
  return Number(number.toFixed(2));
};
const toISODate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) throw new ValidationError('Informe uma data de vencimento válida.');
  return value;
};
const normalizeStatus = (status) => ({ RECEBIDO: 'PAGO', A_RECEBER: 'PENDENTE', ATRASADO: 'VENCIDO', EM_PROCESSAMENTO: 'EM_PROCESSAMENTO', FALHA_EMISSAO: 'FALHA_EMISSAO', CANCELADO: 'CANCELADO' }[status] || status || 'PENDENTE');

async function syncCharge(ctx, strapi) {
  const id = ctx.params.id;
  const inter = strapi.plugin('gestao-pagamentos').service('inter');
  const remote = await inter.getCharge(id);
  const c = remote.cobranca || remote;
  const b = remote.boleto || {};
  const p = remote.pix || {};
  const existing = await strapi.documents(UID).findFirst({ filters: { codigoSolicitacao: id } });
  if (!existing) throw new NotFoundError('Cobrança não encontrada no histórico local.');
  const updated = await strapi.documents(UID).update({ documentId: existing.documentId, data: {
    situacao: normalizeStatus(c.situacao), origemRecebimento: c.origemRecebimento || null,
    linhaDigitavel: b.linhaDigitavel || null, codigoBarras: b.codigoBarras || null,
    pixCopiaECola: p.pixCopiaECola || null, txid: p.txid || null,
    dataSituacao: c.dataSituacao ? new Date(c.dataSituacao).toISOString() : null,
    payloadInter: remote
  } });
  return { data: updated, inter: remote };
}

module.exports = ({ strapi }) => ({
  async list(ctx) {
    return traced(strapi, 'GET /cobrancas', async () => {
    const { page = 1, pageSize = 20, search = '', situacao = '' } = ctx.query;
    const filters = {};
    if (situacao) filters.situacao = situacao;
    if (search) filters.$or = [{ pessoaPagadora: { $containsi: search } }, { documentoPagador: { $contains: cleanDigits(search) } }, { seuNumero: { $containsi: search } }];
    const result = await strapi.documents(UID).findMany({ filters, sort: 'createdAt:desc', pagination: { page: Math.max(1, Number(page)), pageSize: Math.min(100, Math.max(1, Number(pageSize))) } });
    const total = await strapi.documents(UID).count({ filters });
    diagnostic(strapi, 'info', 'Lista de cobranças consultada', { count: result.length, total });
    return { data: result, meta: { pagination: { page: Number(page), pageSize: Number(pageSize), total, pageCount: Math.ceil(total / Number(pageSize)) } } };
    });
  },
  async payerHistory(ctx) {
    return traced(strapi, 'GET /pagadores/:documento/cobrancas', async () => {
      const documento = cleanDigits(ctx.params.documento);
      if (![11, 14].includes(documento.length)) throw new ValidationError('CPF ou CNPJ do locatário inválido.');
      const filters = { documentoPagador: documento };
      const total = await strapi.documents(UID).count({ filters });
      const pageSize = 100;
      const pages = Math.ceil(total / pageSize);
      const data = [];
      for (let page = 1; page <= pages; page += 1) {
        const batch = await strapi.documents(UID).findMany({
          filters,
          sort: 'dataVencimento:desc',
          pagination: { page, pageSize }
        });
        data.push(...batch);
      }
      return { data, meta: { total } };
    });
  },
  async findOne(ctx) {
    return traced(strapi, 'GET /cobrancas/:id', async () => {
      const record = await strapi.documents(UID).findFirst({ filters: { codigoSolicitacao: ctx.params.id } });
      if (!record) throw new NotFoundError('Cobrança não encontrada.');
      return { data: record };
    });
  },
  async update(ctx) {
    return traced(strapi, 'PUT /cobrancas/:id', async () => {
      const record = await strapi.documents(UID).findFirst({ filters: { codigoSolicitacao: ctx.params.id } });
      if (!record) throw new NotFoundError('Cobrança não encontrada.');
      const body = ctx.request.body || {};
      const data = {};
      ['pessoaPagadora', 'emailPagador', 'telefonePagador', 'seuNumero', 'observacao'].forEach((key) => {
        if (Object.prototype.hasOwnProperty.call(body, key)) data[key] = body[key] === '' ? null : body[key];
      });
      if (Object.prototype.hasOwnProperty.call(body, 'documentoPagador')) {
        const documento = cleanDigits(body.documentoPagador);
        if (![11, 14].includes(documento.length)) throw new ValidationError('Informe um CPF ou CNPJ válido.');
        data.documentoPagador = documento;
      }
      if (!Object.keys(data).length) throw new ValidationError('Nenhum campo permitido foi informado para atualização.');
      const updated = await strapi.documents(UID).update({ documentId: record.documentId, data });
      diagnostic(strapi, 'info', 'Dados cadastrais internos da cobrança atualizados', { codigoSolicitacao: ctx.params.id, fields: Object.keys(data) });
      return { data: updated, notice: 'Dados internos atualizados. A cobrança no Banco Inter não foi alterada.' };
    });
  },
  async create(ctx) {
    return traced(strapi, 'POST /cobrancas', async () => {
    const body = ctx.request.body || {};
    const nome = String(body.pessoaPagadora || '').trim();
    const documento = cleanDigits(body.documentoPagador);
    if (!nome) throw new ValidationError('Informe o nome do locatário.');
    if (![11, 14].includes(documento.length)) throw new ValidationError('Informe um CPF ou CNPJ válido.');
    const valor = toMoney(body.valorNominal);
    const vencimento = toISODate(body.dataVencimento);
    const seuNumero = String(body.seuNumero || `TSA-${Date.now()}`).slice(0, 15);
    const locatário = {
      cpfCnpj: documento,
      tipoPessoa: documento.length === 11 ? 'FISICA' : 'JURIDICA',
      nome,
      ...(body.emailPagador ? { email: body.emailPagador } : {}),
      ...(body.telefonePagador ? { telefone: cleanDigits(body.telefonePagador) } : {}),
      ...(body.endereco && body.endereco.logradouro ? { endereco: { logradouro: String(body.endereco.logradouro).slice(0, 100), numero: String(body.endereco.numero || 'S/N').slice(0, 10), ...(body.endereco.complemento ? { complemento: String(body.endereco.complemento).slice(0, 30) } : {}), bairro: String(body.endereco.bairro || '').slice(0, 60), cidade: String(body.endereco.cidade || '').slice(0, 60), uf: String(body.endereco.uf || '').slice(0, 2).toUpperCase(), cep: cleanDigits(body.endereco.cep) } } : {})
    };
    const payload = {
      seuNumero,
      valorNominal: valor,
      dataVencimento: vencimento,
      numDiasAgenda: Number(body.numDiasAgenda || 60),
      locatário,
      formasRecebimento: Array.isArray(body.formasRecebimento) && body.formasRecebimento.length ? body.formasRecebimento : ['BOLETO', 'PIX'],
      ...(body.mensagem ? { mensagem: String(body.mensagem).slice(0, 100) } : {})
    };
    const inter = strapi.plugin('gestao-pagamentos').service('inter');
    diagnostic(strapi, 'info', 'Enviando solicitação de cobrança ao Banco Inter', { seuNumero, valorNominal: valor, formasRecebimento: payload.formasRecebimento });
    const response = await inter.createCharge(payload);
    const codigoSolicitacao = response.codigoSolicitacao || response.codigoSolicitacaoCobranca;
    if (!codigoSolicitacao) throw new Error('O Banco Inter não retornou o código da solicitação. Confira o painel do Inter antes de tentar emitir novamente.');
    const record = await strapi.documents(UID).create({ data: {
      codigoSolicitacao, seuNumero, pessoaPagadora: nome, documentoPagador: documento,
      emailPagador: body.emailPagador || null, telefonePagador: body.telefonePagador || null,
      valorNominal: valor, dataVencimento: vencimento, situacao: 'EM_PROCESSAMENTO',
      observacao: body.mensagem || null, payloadInter: payload
    } });
    diagnostic(strapi, 'info', 'Cobrança salva no histórico local', { documentId: record.documentId, codigoSolicitacao });
    return { data: record, inter: response };
    });
  },
  async sync(ctx) { return syncCharge(ctx, strapi); },
  async cancel(ctx) {
    const id = ctx.params.id;
    const inter = strapi.plugin('gestao-pagamentos').service('inter');
    const response = await inter.cancelCharge(id, ctx.request.body?.motivo);
    const existing = await strapi.documents(UID).findFirst({ filters: { codigoSolicitacao: id } });
    if (existing) await strapi.documents(UID).update({ documentId: existing.documentId, data: { situacao: 'CANCELAMENTO_SOLICITADO' } });
    return { data: response };
  },
  async pdf(ctx) {
    const inter = strapi.plugin('gestao-pagamentos').service('inter');
    const pdf = await inter.getPdf(ctx.params.id);
    ctx.type = 'application/pdf';
    ctx.set('Content-Disposition', `inline; filename="boleto-${ctx.params.id}.pdf"`);
    ctx.body = Buffer.from(pdf);
  },
  async summary() {
    const inter = strapi.plugin('gestao-pagamentos').service('inter');
    return { data: await inter.getSummary() };
  },
  async testConnection() {
    return traced(strapi, 'GET /conexao', async () => {
      const inter = strapi.plugin('gestao-pagamentos').service('inter');
      const result = await inter.testConnection();
      diagnostic(strapi, 'info', 'Teste de conexão com Banco Inter concluído', { connected: Boolean(result && result.connected) });
      return result;
    });
  },
  async webhook(ctx) {
    const inter = strapi.plugin('gestao-pagamentos').service('inter');
    if (!inter.verifyWebhookSecret(ctx.get('x-tsa-webhook-secret'))) ctx.throw(401, 'Webhook não autorizado.');
    const payload = ctx.request.body || {};
    const id = payload.codigoSolicitacao;
    if (!id) ctx.throw(400, 'codigoSolicitacao ausente.');
    const existing = await strapi.documents(UID).findFirst({ filters: { codigoSolicitacao: id } });
    if (!existing) return { received: true, matched: false };
    await strapi.documents(UID).update({ documentId: existing.documentId, data: {
      situacao: normalizeStatus(payload.situacao), origemRecebimento: payload.origemRecebimento || null,
      linhaDigitavel: payload.linhaDigitavel || null, codigoBarras: payload.codigoBarras || null,
      pixCopiaECola: payload.pixCopiaECola || null, txid: payload.txid || null,
      dataSituacao: payload.dataHoraSituacao ? new Date(payload.dataHoraSituacao).toISOString() : null,
      payloadInter: payload
    } });
    return { received: true, matched: true };
  }
});
