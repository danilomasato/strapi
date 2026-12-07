'use strict';
const { errors } = require('@strapi/utils');
const { ValidationError, NotFoundError } = errors;
const UID = 'plugin::gestao-pagamentos.agendamento';
const COBRANCA_UID = 'plugin::gestao-pagamentos.cobranca';
const digits = (v) => String(v || '').replace(/\D/g, '');
const iso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null;
const money = (v) => { const n = Number(String(v).replace(',', '.')); if (!Number.isFinite(n) || n <= 0) throw new ValidationError('Informe um valor maior que zero.'); return Number(n.toFixed(2)); };
const nextDate = (date, freq, day) => {
  const d = new Date(`${date}T12:00:00Z`);
  if (freq === 'SEMANAL' || freq === 'QUINZENAL') d.setUTCDate(d.getUTCDate() + (freq === 'SEMANAL' ? 7 : 14));
  else {
    const months = { MENSAL: 1, TRIMESTRAL: 3, SEMESTRAL: 6, ANUAL: 12 }[freq];
    const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, 12));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
    target.setUTCDate(Math.min(Number(day) || d.getUTCDate(), last));
    return target.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
};
module.exports = ({ strapi }) => ({
  async list(ctx) {
    const { search = '', status = '' } = ctx.query; const filters = {};
    if (status) filters.status = status;
    if (search) filters.$or = [{ pessoaPagadora: { $containsi: search } }, { documentoPagador: { $contains: digits(search) } }, { nome: { $containsi: search } }];
    const data = await strapi.documents(UID).findMany({ filters, sort: 'proximaExecucao:asc', pagination: { page: 1, pageSize: 200 } });
    return { data };
  },
  async create(ctx) {
    const b = ctx.request.body || {}; const doc = digits(b.documentoPagador);
    if (!String(b.pessoaPagadora || '').trim()) throw new ValidationError('Informe o locatário.');
    if (![11,14].includes(doc.length)) throw new ValidationError('Informe um CPF ou CNPJ válido.');
    if (!iso(b.proximaExecucao)) throw new ValidationError('Informe a data da primeira cobrança.');
    if (b.dataFim && (!iso(b.dataFim) || b.dataFim < b.proximaExecucao)) throw new ValidationError('A data final deve ser igual ou posterior à primeira cobrança.');
    const freq = ['SEMANAL','QUINZENAL','MENSAL','TRIMESTRAL','SEMESTRAL','ANUAL'].includes(b.frequencia) ? b.frequencia : 'MENSAL';
    const dia = Math.min(31, Math.max(1, Number(b.diaVencimento || b.proximaExecucao.slice(-2))));
    const data = await strapi.documents(UID).create({ data: {
      nome: String(b.nome || `Cobranças de ${b.pessoaPagadora}`).slice(0,120), pessoaPagadora: String(b.pessoaPagadora).trim(), documentoPagador: doc,
      emailPagador: b.emailPagador || null, telefonePagador: b.telefonePagador || null, valorNominal: money(b.valorNominal), diaVencimento: dia,
      proximaExecucao: b.proximaExecucao, frequencia: freq, dataFim: b.dataFim || null, status: 'ATIVO',
      formasRecebimento: Array.isArray(b.formasRecebimento) && b.formasRecebimento.length ? b.formasRecebimento : ['BOLETO','PIX'],
      mensagem: b.mensagem || null, endereco: b.endereco || null, historico: []
    }});
    return { data };
  },
  async update(ctx) {
    const record = await strapi.documents(UID).findOne({ documentId: ctx.params.id });
    if (!record) throw new NotFoundError('Agendamento não encontrado.');
    const b = ctx.request.body || {}; const data = {};
    if (['ATIVO','PAUSADO','ENCERRADO'].includes(b.status)) data.status = b.status;
    ['nome','emailPagador','telefonePagador','mensagem'].forEach(k => { if (Object.prototype.hasOwnProperty.call(b,k)) data[k] = b[k] || null; });
    if (Object.prototype.hasOwnProperty.call(b,'pessoaPagadora')) {
      const nome = String(b.pessoaPagadora || '').trim();
      if (!nome) throw new ValidationError('Informe o nome do locatário.');
      data.pessoaPagadora = nome;
    }
    if (Object.prototype.hasOwnProperty.call(b,'documentoPagador')) {
      const documento = digits(b.documentoPagador);
      if (![11,14].includes(documento.length)) throw new ValidationError('Informe um CPF ou CNPJ válido.');
      data.documentoPagador = documento;
    }
    if (Object.prototype.hasOwnProperty.call(b,'formasRecebimento')) {
      const formas = Array.isArray(b.formasRecebimento) ? b.formasRecebimento.filter(x => ['BOLETO','PIX'].includes(x)) : [];
      if (!formas.length) throw new ValidationError('Selecione ao menos uma forma de recebimento.');
      data.formasRecebimento = formas;
    }
    if (Object.prototype.hasOwnProperty.call(b,'endereco')) data.endereco = b.endereco || null;
    if (Object.prototype.hasOwnProperty.call(b,'valorNominal')) data.valorNominal = money(b.valorNominal);
    if (Object.prototype.hasOwnProperty.call(b,'diaVencimento')) data.diaVencimento = Math.min(31,Math.max(1,Number(b.diaVencimento)));
    if (Object.prototype.hasOwnProperty.call(b,'dataFim')) data.dataFim = b.dataFim || null;
    if (Object.prototype.hasOwnProperty.call(b,'proximaExecucao') && iso(b.proximaExecucao)) data.proximaExecucao = b.proximaExecucao;
    if (Object.prototype.hasOwnProperty.call(b,'frequencia') && ['SEMANAL','QUINZENAL','MENSAL','TRIMESTRAL','SEMESTRAL','ANUAL'].includes(b.frequencia)) data.frequencia = b.frequencia;
    const updated = await strapi.documents(UID).update({ documentId: record.documentId, data }); return { data: updated };
  },
  async remove(ctx) {
    const record = await strapi.documents(UID).findOne({ documentId: ctx.params.id });
    if (!record) throw new NotFoundError('Agendamento não encontrado.');
    await strapi.documents(UID).delete({ documentId: record.documentId }); return { success: true };
  },
  async processDue(ctx) { return { data: await processDueSchedules(strapi) }; }
});

async function processDueSchedules(strapi) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const due = await strapi.documents(UID).findMany({ filters: { status: 'ATIVO', proximaExecucao: { $lte: today } }, pagination: { page: 1, pageSize: 100 } });
  const results = [];
  for (const s of due) {
    try {
      const vencimento = s.proximaExecucao;
      if (s.dataFim && vencimento > s.dataFim) { await strapi.documents(UID).update({ documentId:s.documentId, data:{ status:'ENCERRADO' } }); continue; }
      const seuNumero = `TSA-${String(s.documentId).replace(/[^a-zA-Z0-9]/g,'').slice(-8)}-${Date.now().toString().slice(-5)}`.slice(0,15);
      const documento = digits(s.documentoPagador);
      const payload = { seuNumero, valorNominal:Number(s.valorNominal), dataVencimento:vencimento, numDiasAgenda:60,
        pagador:{ cpfCnpj:documento, tipoPessoa:documento.length===11?'FISICA':'JURIDICA', nome:s.pessoaPagadora,
          ...(s.emailPagador?{email:s.emailPagador}:{}), ...(s.telefonePagador?{telefone:digits(s.telefonePagador)}:{}), ...(s.endereco?.logradouro?{endereco:s.endereco}:{}) },
        formasRecebimento:Array.isArray(s.formasRecebimento)&&s.formasRecebimento.length?s.formasRecebimento:['BOLETO','PIX'],
        ...(s.mensagem?{mensagem:String(s.mensagem).slice(0,100)}:{}) };
      const inter = strapi.plugin('gestao-pagamentos').service('inter');
      const remote = await inter.createCharge(payload); const codigo = remote.codigoSolicitacao || remote.codigoSolicitacaoCobranca;
      if (!codigo) throw new Error('Banco Inter não retornou o código da solicitação.');
      await strapi.documents(COBRANCA_UID).create({ data:{ codigoSolicitacao:codigo, seuNumero, pessoaPagadora:s.pessoaPagadora, documentoPagador:documento,
        emailPagador:s.emailPagador||null, telefonePagador:s.telefonePagador||null, valorNominal:Number(s.valorNominal), dataVencimento:vencimento,
        situacao:'EM_PROCESSAMENTO', observacao:s.mensagem||`Gerada pelo agendamento ${s.nome}`, payloadInter:payload } });
      const next = nextDate(vencimento,s.frequencia,s.diaVencimento); const history = Array.isArray(s.historico)?s.historico:[];
      const stillActive = !s.dataFim || next <= s.dataFim;
      await strapi.documents(UID).update({ documentId:s.documentId, data:{ proximaExecucao:next, ultimoProcessamento:new Date().toISOString(), ultimaCobranca:codigo,
        status:stillActive?'ATIVO':'ENCERRADO', historico:[...history,{ data:vencimento,codigoSolicitacao:codigo,seuNumero,status:'EM_PROCESSAMENTO' }].slice(-100) } });
      results.push({ id:s.documentId, success:true, codigoSolicitacao:codigo });
    } catch (error) {
      strapi.log.error(`[GestaoPagamentos] Falha no agendamento ${s.documentId}: ${error.message}`);
      results.push({ id:s.documentId, success:false, error:error.message });
    }
  }
  return { processed:results.length, results };
}
module.exports.processDueSchedules = processDueSchedules;
