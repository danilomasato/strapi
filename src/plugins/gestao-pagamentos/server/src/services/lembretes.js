'use strict';

const UID = 'plugin::gestao-pagamentos.cobranca';
const TZ = 'America/Sao_Paulo';
const REMINDERS = [
  { key: 'antes_5_dias', offset: 5, label: '5 dias antes do vencimento' },
  { key: 'antes_1_dia', offset: 1, label: '1 dia antes do vencimento' },
  { key: 'no_vencimento', offset: 0, label: 'no dia do vencimento' },
  { key: 'apos_1_dia', offset: -1, label: '1 dia após o vencimento' },
  { key: 'apos_5_dias', offset: -5, label: '5 dias após o vencimento' },
];

const normalizeStatus = (status) => ({
  RECEBIDO: 'PAGO', A_RECEBER: 'PENDENTE', ATRASADO: 'VENCIDO',
  EM_PROCESSAMENTO: 'EM_PROCESSAMENTO', FALHA_EMISSAO: 'FALHA_EMISSAO',
  CANCELADO: 'CANCELADO',
}[status] || status || 'PENDENTE');

const dateOnly = (value) => {
  if (!value) return null;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};
const dayNumber = (value) => {
  const date = dateOnly(value);
  if (!date) return NaN;
  const [year, month, day] = date.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
};
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatDate = (value) => {
  const normalized = dateOnly(value);
  if (!normalized) return '—';
  const [year, month, day] = normalized.split('-');
  return `${day}/${month}/${year}`;
};

async function sendDueReminders(strapi, options = {}) {
  const today = options.now || new Date();
  const todayKey = options.today || new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(today);
  const todayNumber = dayNumber(todayKey);
  const endpoint = process.env.PAGAMENTOS_EMAIL_ENDPOINT;
  const token = process.env.PAGAMENTOS_EMAIL_TOKEN;
  if (!endpoint || !token) {
    throw new Error('Configure PAGAMENTOS_EMAIL_ENDPOINT e PAGAMENTOS_EMAIL_TOKEN no .env do Strapi.');
  }

  const sendEmail = async (message, charge, reminder) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': `${charge.codigoSolicitacao}:${reminder.key}`,
        },
        body: JSON.stringify({
          tipo: 'lembrete_pagamento',
          idempotencyKey: `${charge.codigoSolicitacao}:${reminder.key}`,
          destinatario: charge.emailPagador,
          pagador: charge.pessoaPagadora,
          identificador: charge.seuNumero || charge.codigoSolicitacao,
          valor: Number(charge.valorNominal || 0),
          vencimento: dateOnly(charge.dataVencimento),
          linhaDigitavel: charge.linhaDigitavel || '',
          codigoBarras: charge.codigoBarras || '',
          pixCopiaECola: charge.pixCopiaECola || '',
          etapa: reminder.key,
          descricaoEtapa: reminder.label,
          dias: reminder.offset,
        }),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) {
        throw new Error(result.message || `Endpoint PHP retornou HTTP ${response.status}.`);
      }
      return result;
    } finally {
      clearTimeout(timeout);
    }
  };

  const candidates = [];
  let page = 1;
  while (true) {
    const batch = await strapi.documents(UID).findMany({
      filters: {
        emailPagador: { $notNull: true },
        situacao: { $in: ['PENDENTE', 'VENCIDO', 'EM_PROCESSAMENTO'] },
      },
      sort: 'dataVencimento:asc',
      pagination: { page, pageSize: 100 },
    });
    candidates.push(...batch);
    if (batch.length < 100) break;
    page += 1;
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const candidate of candidates) {
    if (!candidate.emailPagador || !candidate.dataVencimento || !candidate.codigoSolicitacao) { skipped += 1; continue; }
    try {
      // Confirma o status diretamente no Inter antes de enviar. Se a consulta falhar,
      // não envia o lembrete para evitar cobrar alguém que já pagou.
      const inter = strapi.plugin('gestao-pagamentos').service('inter');
      const remote = await inter.getCharge(candidate.codigoSolicitacao);
      const chargeData = remote.cobranca || remote;
      if (!chargeData || !chargeData.situacao) throw new Error('Consulta ao Banco Inter não retornou a situação da cobrança; lembrete não enviado por segurança.');
      const status = normalizeStatus(chargeData.situacao);
      const boleto = remote.boleto || {};
      const pix = remote.pix || {};
      const updated = await strapi.documents(UID).update({
        documentId: candidate.documentId,
        data: {
          situacao: status,
          origemRecebimento: chargeData.origemRecebimento || candidate.origemRecebimento || null,
          dataSituacao: chargeData.dataSituacao ? new Date(chargeData.dataSituacao).toISOString() : candidate.dataSituacao || null,
          linhaDigitavel: boleto.linhaDigitavel || candidate.linhaDigitavel || null,
          codigoBarras: boleto.codigoBarras || candidate.codigoBarras || null,
          pixCopiaECola: pix.pixCopiaECola || candidate.pixCopiaECola || null,
          txid: pix.txid || candidate.txid || null,
          payloadInter: remote,
        },
      });
      if (!['PENDENTE', 'VENCIDO'].includes(status)) { skipped += 1; continue; }

      const difference = dayNumber(updated.dataVencimento) - todayNumber;
      const reminder = REMINDERS.find((item) => item.offset === difference);
      if (!reminder) { skipped += 1; continue; }
      const sentLog = updated.lembretesEnviados && typeof updated.lembretesEnviados === 'object' ? updated.lembretesEnviados : {};
      if (sentLog[reminder.key]) { skipped += 1; continue; }

      await sendEmail(null, updated, reminder);

      await strapi.documents(UID).update({
        documentId: updated.documentId,
        data: {
          lembretesEnviados: {
            ...sentLog,
            [reminder.key]: { sentAt: new Date().toISOString(), email: updated.emailPagador, status: 'ENVIADO' },
          },
        },
      });
      sent += 1;
      strapi.log.info(`[GestaoPagamentos] Lembrete ${reminder.key} enviado para ${updated.emailPagador} (cobrança ${updated.codigoSolicitacao}).`);
    } catch (error) {
      failed += 1;
      strapi.log.error(`[GestaoPagamentos] Falha ao processar lembrete da cobrança ${candidate.codigoSolicitacao}: ${error.message}`);
    }
  }

  return { candidates: candidates.length, sent, skipped, failed, date: todayKey, timezone: TZ };
}

module.exports = { sendDueReminders, REMINDERS };
