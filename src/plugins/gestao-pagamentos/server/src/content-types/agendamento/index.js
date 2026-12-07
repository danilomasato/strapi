'use strict';
module.exports = {
  schema: {
    kind: 'collectionType', collectionName: 'gp_agendamentos',
    info: { singularName: 'agendamento', pluralName: 'agendamentos', displayName: 'Agendamento de cobrança', description: 'Programação recorrente de cobranças por locatário' },
    options: { draftAndPublish: false },
    attributes: {
      nome: { type: 'string', required: true }, pessoaPagadora: { type: 'string', required: true }, documentoPagador: { type: 'string', required: true },
      emailPagador: { type: 'email' }, telefonePagador: { type: 'string' }, valorNominal: { type: 'decimal', required: true },
      diaVencimento: { type: 'integer', required: true, min: 1, max: 31 }, proximaExecucao: { type: 'date', required: true },
      frequencia: { type: 'enumeration', enum: ['SEMANAL','QUINZENAL','MENSAL','TRIMESTRAL','SEMESTRAL','ANUAL'], default: 'MENSAL' },
      dataFim: { type: 'date' }, status: { type: 'enumeration', enum: ['ATIVO','PAUSADO','ENCERRADO'], default: 'ATIVO' },
      formasRecebimento: { type: 'json', default: ['BOLETO','PIX'] }, mensagem: { type: 'text' },
      ultimoProcessamento: { type: 'datetime' }, ultimaCobranca: { type: 'string' }, endereco: { type: 'json' }, historico: { type: 'json', default: [] }
    }
  }
};
