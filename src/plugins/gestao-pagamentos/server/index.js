'use strict';
const contentTypes = require('./src/content-types');
const controllers = require('./src/controllers');
const routes = require('./src/routes');
const services = require('./src/services');
const config = require('./src/config');
module.exports = () => ({
  contentTypes, controllers, routes, services, config,
  register() {},
  bootstrap({ strapi }) {
    if (strapi.cron && typeof strapi.cron.add === 'function') {
      // Strapi 5 espera um objeto indexado pelo nome do job.
      // Enviar { task, options } diretamente faz o Strapi interpretar
      // "options" como outro job e dispara: no function found.
      strapi.cron.add({
        'gestao-pagamentos-processamento-diario': {
          task: async () => {
            try {
              const result = await require('./src/controllers/agendamentos').processDueSchedules(strapi);
              strapi.log.info(`[GestaoPagamentos] Rotina diária de agendamentos concluída: ${result.processed} processado(s).`);
            } catch (error) {
              strapi.log.error(`[GestaoPagamentos] Erro na rotina diária de agendamentos: ${error.message}`);
            }
          },
          options: { rule: '0 9 * * *', tz: 'America/Sao_Paulo' }
        }
      });
      strapi.cron.add({
        'gestao-pagamentos-lembretes-email': {
          task: async () => {
            try {
              const result = await require('./src/services/lembretes').sendDueReminders(strapi);
              strapi.log.info(`[GestaoPagamentos] Rotina de e-mails concluída: ${result.sent} enviado(s), ${result.skipped} ignorado(s), ${result.failed} falha(s).`);
            } catch (error) {
              strapi.log.error(`[GestaoPagamentos] Erro na rotina de e-mails: ${error.message}`);
            }
          },
          options: { rule: '10 9 * * *', tz: 'America/Sao_Paulo' }
        }
      });
      strapi.log.info('[GestaoPagamentos] Rotina automática de agendamentos registrada para 09:00 e lembretes por e-mail para 09:10 (America/Sao_Paulo).');
    } else {
      strapi.log.warn('[GestaoPagamentos] Serviço cron indisponível; use POST /agendamentos/processar ou configure um cron externo.');
    }
  }
});
