'use strict';
module.exports = {
  admin: {
    type: 'admin',
    routes: [
      { method: 'GET', path: '/cobrancas', handler: 'pagamentos.list' },
      { method: 'GET', path: '/cobrancas/:id', handler: 'pagamentos.findOne' },
      { method: 'PUT', path: '/cobrancas/:id', handler: 'pagamentos.update' },
      { method: 'POST', path: '/cobrancas', handler: 'pagamentos.create' },
      { method: 'POST', path: '/cobrancas/:id/sincronizar', handler: 'pagamentos.sync' },
      { method: 'POST', path: '/cobrancas/:id/cancelar', handler: 'pagamentos.cancel' },
      { method: 'GET', path: '/cobrancas/:id/pdf', handler: 'pagamentos.pdf' },
      { method: 'GET', path: '/sumario', handler: 'pagamentos.summary' },
      { method: 'GET', path: '/conexao', handler: 'pagamentos.testConnection' }
    ]
  },
  'content-api': {
    type: 'content-api',
    prefix: '/gestao-pagamentos',
    routes: [{ method: 'POST', path: '/webhook/inter', handler: 'pagamentos.webhook', config: { auth: false } }]
  }
};
