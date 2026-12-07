'use strict';

module.exports = {
  schema: {
    kind: 'collectionType',
    collectionName: 'gp_cobrancas',
    info: {
      singularName: 'cobranca',
      pluralName: 'cobrancas',
      displayName: 'Cobrança',
      description: 'Cobranças emitidas pelo plugin Gestão de Pagamentos',
    },
    options: { draftAndPublish: false },
    attributes: {
      codigoSolicitacao: { type: 'string', unique: true },
      seuNumero: { type: 'string' },
      pessoaPagadora: { type: 'string', required: true },
      documentoPagador: { type: 'string' },
      emailPagador: { type: 'email' },
      telefonePagador: { type: 'string' },
      valorNominal: { type: 'decimal', required: true },
      dataVencimento: { type: 'date', required: true },
      situacao: { type: 'string', default: 'EM_PROCESSAMENTO' },
      origemRecebimento: { type: 'string' },
      linhaDigitavel: { type: 'string' },
      codigoBarras: { type: 'string' },
      pixCopiaECola: { type: 'text' },
      txid: { type: 'string' },
      pdfUrl: { type: 'string' },
      observacao: { type: 'text' },
      payloadInter: { type: 'json' },
      dataSituacao: { type: 'datetime' },
      lembretesEnviados: { type: 'json' },
    },
  },
};
