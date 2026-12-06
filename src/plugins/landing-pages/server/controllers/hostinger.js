'use strict';

const crypto = require('crypto');
const HOSTINGER_BASE_URL = 'https://developers.hostinger.com/api/hosting/v1';
const LANDING_PAGE_UID = 'api::landing-page.landing-page';

const getConfig = () => ({
  token: process.env.HOSTINGER_API_TOKEN,
  username: process.env.HOSTINGER_ACCOUNT_USERNAME || 'u956524612',
  domain: process.env.HOSTINGER_WEBSITE_DOMAIN || 'tudosobreap.com.br',
});

const validateSubdomain = (value) => {
  if (typeof value !== 'string') return '';
  const subdomain = value.trim().toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain) ? subdomain : '';
};

const requestHostinger = async ({ method, subdomain, body }) => {
  const { token, username, domain } = getConfig();
  if (!token) {
    const error = new Error('A variável HOSTINGER_API_TOKEN não está configurada no servidor.');
    error.status = 500;
    throw error;
  }

  const path = `${HOSTINGER_BASE_URL}/accounts/${encodeURIComponent(username)}/websites/${encodeURIComponent(domain)}/subdomains${subdomain ? `/${encodeURIComponent(subdomain)}` : ''}`;
  const response = await fetch(path, {
    method,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const responseText = await response.text();
  let responseBody = null;
  if (responseText) {
    try { responseBody = JSON.parse(responseText); } catch { responseBody = { message: responseText }; }
  }
  if (!response.ok) {
    const details = responseBody?.message || responseBody?.error || (responseBody ? JSON.stringify(responseBody) : '');
    const error = new Error(details || `A Hostinger retornou HTTP ${response.status}.`);
    error.status = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw error;
  }
  return responseBody;
};

const requestHostingerSsl = async ({ method = 'POST', subdomain }) => {
  const { token, username, domain } = getConfig();
  if (!token) {
    const error = new Error('A variável HOSTINGER_API_TOKEN não está configurada no servidor.');
    error.status = 500;
    throw error;
  }

  // A API oficial recebe o domínio protegido no próprio caminho da URL.
  // Não usa /ssl/setup?domain=..., que não corresponde à rota documentada.
  const fullDomain = `${subdomain}.${domain}`;
  const action = method === 'GET' ? 'status' : 'setup';
  const url = `${HOSTINGER_BASE_URL}/accounts/${encodeURIComponent(username)}/websites/${encodeURIComponent(fullDomain)}/ssl/${action}`;
  const response = await fetch(url, {
    method,
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });

  const responseText = await response.text();
  let responseBody = null;
  if (responseText) {
    try { responseBody = JSON.parse(responseText); } catch { responseBody = { message: responseText }; }
  }
  if (!response.ok) {
    const details = responseBody?.message || responseBody?.error || (responseBody ? JSON.stringify(responseBody) : '');
    const error = new Error(details || `A Hostinger retornou HTTP ${response.status} ao ${method === 'GET' ? 'consultar' : 'solicitar'} o SSL.`);
    error.status = response.status;
    throw error;
  }
  return responseBody;
};

// A instalação do certificado é assíncrona. Consultamos o status e só fazemos
// nova solicitação quando a Hostinger ainda não iniciou ou informou falha.
const sslRetryTimers = new Map();
const scheduleSslRetries = ({ strapi, subdomain }) => {
  const domainKey = `${subdomain}.${getConfig().domain}`;
  if (sslRetryTimers.has(domainKey)) return;

  const delays = [60 * 1000, 3 * 60 * 1000, 5 * 60 * 1000];
  const timers = [];
  delays.forEach((delay, index) => {
    const timer = setTimeout(async () => {
      try {
        let status;
        try {
          status = await requestHostingerSsl({ method: 'GET', subdomain });
        } catch (statusError) {
          strapi.log.warn(`Não foi possível consultar o SSL de ${domainKey}: ${statusError.message}`);
        }

        const sslStatus = String(status?.status || status?.data?.status || '').toLowerCase();
        if (sslStatus === 'active') {
          strapi.log.info(`SSL ativo para ${domainKey}.`);
          sslRetryTimers.delete(domainKey);
          timers.forEach((pendingTimer) => clearTimeout(pendingTimer));
          return;
        }

        if (sslStatus === 'installing' || sslStatus === 'waiting_for_retry') {
          strapi.log.info(`SSL de ${domainKey} ainda está em processamento (${sslStatus}).`);
          return;
        }

        // Se não existe instalação ou a tentativa falhou, tenta novamente após
        // a janela de propagação do DNS. A Hostinger pode limitar novas tentativas.
        const result = await requestHostingerSsl({ method: 'POST', subdomain });
        strapi.log.info(`Solicitação de SSL reenviada para ${domainKey} (tentativa ${index + 2}).`);
        if (result) strapi.log.debug(`Resposta SSL Hostinger (${domainKey}): ${JSON.stringify(result)}`);
      } catch (error) {
        strapi.log.warn(`Tentativa ${index + 2} de SSL para ${domainKey} não concluída: ${error.message}`);
      } finally {
        if (index === delays.length - 1) sslRetryTimers.delete(domainKey);
      }
    }, delay);
    if (typeof timer.unref === 'function') timer.unref();
    timers.push(timer);
  });
  sslRetryTimers.set(domainKey, timers);
};

const getDocumentId = (ctx) => String(ctx.params.documentId || '').trim();

module.exports = ({ strapi }) => ({
  // CRUD administrativo: usa os serviços internos do Strapi e a sessão do painel,
  // sem depender da autenticação da Content API (/api/landing-pages).
  async findLandingPages(ctx) {
    try {
      const query = {
        sort: { updatedAt: 'desc' },
        populate: {
          imagemTopo: true,
          logo: true,
          imagensGaleria: true,
          cardsConteudo1: { populate: { imagem: true } },
        },
      };
      // No Strapi 5, findMany sem status retorna somente documentos publicados.
      // A listagem do plugin precisa exibir também os rascunhos.
      const [drafts, published] = await Promise.all([
        strapi.documents(LANDING_PAGE_UID).findMany({ ...query, status: 'draft' }),
        strapi.documents(LANDING_PAGE_UID).findMany({ ...query, status: 'published' }),
      ]);
      // Para editar, prioriza os campos do rascunho, pois ele pode conter
      // alterações mais recentes que ainda não foram publicadas. O publishedAt
      // é preservado a partir da versão publicada para manter o status correto.
      const draftsByDocument = new Map();
      (drafts || []).forEach((item) => {
        const key = item.documentId || String(item.id);
        draftsByDocument.set(key, item);
      });
      const publishedByDocument = new Map();
      (published || []).forEach((item) => {
        const key = item.documentId || String(item.id);
        publishedByDocument.set(key, item);
      });
      const keys = new Set([...draftsByDocument.keys(), ...publishedByDocument.keys()]);
      const data = [...keys].map((key) => {
        const draft = draftsByDocument.get(key);
        const live = publishedByDocument.get(key);
        if (draft && live) return { ...draft, publishedAt: live.publishedAt };
        return draft || live;
      }).sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
      ctx.body = { data };
    } catch (error) {
      strapi.log.error(`Falha ao listar landing pages: ${error.message}`);
      ctx.status = 500;
      ctx.body = { error: 'Não foi possível listar as landing pages.' };
    }
  },

  async createLandingPage(ctx) {
    const requestBody = ctx.request.body || {};
    const data = requestBody.data;
    const status = requestBody.status === 'published' ? 'published' : 'draft';
    if (!data || typeof data !== 'object' || Array.isArray(data)) return ctx.badRequest('Os dados da landing page não foram informados.');
    try {
      const created = await strapi.documents(LANDING_PAGE_UID).create({
        status,
        data,
        populate: {
          imagemTopo: true,
          logo: true,
          imagensGaleria: true,
          cardsConteudo1: { populate: { imagem: true } },
        },
      });
      ctx.status = 201;
      ctx.body = { data: created };
    } catch (error) {
      strapi.log.error(`Falha ao criar landing page: ${error.message}`);
      ctx.status = error.status || 400;
      ctx.body = { error: error.message || 'Não foi possível criar a landing page.' };
    }
  },

  async duplicateLandingPage(ctx) {
    const documentId = getDocumentId(ctx);
    if (!documentId) return ctx.badRequest('O identificador da landing page é obrigatório.');

    try {
      const populate = {
        imagemTopo: true,
        logo: true,
        imagensGaleria: true,
        cardsConteudo1: { populate: { imagem: true } },
        cardsConteudo2: { populate: { imagem: true } },
      };

      // Copia a versão de rascunho quando existir, pois ela pode conter as
      // alterações mais recentes. Caso contrário, usa a versão publicada.
      const [drafts, published, allDrafts, allPublished] = await Promise.all([
        strapi.documents(LANDING_PAGE_UID).findOne({ documentId, status: 'draft', populate }),
        strapi.documents(LANDING_PAGE_UID).findOne({ documentId, status: 'published', populate }),
        strapi.documents(LANDING_PAGE_UID).findMany({ status: 'draft', fields: ['documentId', 'subdominio'] }),
        strapi.documents(LANDING_PAGE_UID).findMany({ status: 'published', fields: ['documentId', 'subdominio'] }),
      ]);
      const source = drafts || published;
      if (!source) return ctx.notFound('A landing page que você deseja duplicar não foi encontrada.');

      // Considera rascunhos e publicações ao reservar o novo UID. Um sufixo
      // aleatório evita colisões com cópias antigas e com UIDs gerados a partir
      // do nome do empreendimento pelo próprio Strapi.
      const usedSubdomains = new Set([...(allDrafts || []), ...(allPublished || [])]
        .map((item) => String(item.subdominio || '').trim().toLowerCase())
        .filter(Boolean));
      const base = String(source.subdominio || source.nomeEmpreendimento || 'landing-page')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 44) || 'landing-page';
      let subdominio = '';
      do {
        const token = crypto.randomBytes(3).toString('hex');
        subdominio = `${base}-copia-${token}`.slice(0, 63).replace(/-+$/g, '');
      } while (usedSubdomains.has(subdominio));

      const mediaId = (value) => {
        if (value == null) return null;
        if (typeof value === 'number') return value;
        if (Array.isArray(value)) return value.map(mediaId).filter(Boolean);
        if (value.id != null) return value.id;
        if (value.data != null) return mediaId(value.data);
        return null;
      };
      const copyCards = (cards) => (Array.isArray(cards) ? cards : []).map((card) => ({
        titulo: card.titulo ?? '',
        descricao: card.descricao ?? '',
        preco: card.preco ?? null,
        imagem: mediaId(card.imagem),
      }));

      // Mantém todos os campos editoriais, inclusive campos que não aparecem
      // no formulário atual. Relações de mídia e componentes são recriadas
      // sem IDs internos para que a cópia seja independente da original.
      const data = { ...source };
      [
        'id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'locale',
        'createdBy', 'updatedBy', 'localizations',
      ].forEach((key) => delete data[key]);
      data.nomeEmpreendimento = `${source.nomeEmpreendimento || 'Landing Page'} (cópia)`;
      data.subdominio = subdominio;
      data.imagemTopo = mediaId(source.imagemTopo);
      data.logo = mediaId(source.logo);
      data.imagensGaleria = mediaId(source.imagensGaleria) || [];
      if (source.cardsConteudo1 != null) data.cardsConteudo1 = copyCards(source.cardsConteudo1);
      if (source.cardsConteudo2 != null) data.cardsConteudo2 = copyCards(source.cardsConteudo2);

      const created = await strapi.documents(LANDING_PAGE_UID).create({
        status: 'draft',
        data,
        populate,
      });

      ctx.status = 201;
      ctx.body = {
        data: created,
        message: 'Cópia criada como rascunho. O subdomínio não foi criado na Hostinger.',
      };
    } catch (error) {
      strapi.log.error(`Falha ao duplicar landing page ${documentId}: ${error.message}`);
      ctx.status = error.status || 400;
      ctx.body = { error: error.message || 'Não foi possível duplicar a landing page.', details: error.details || null };
    }
  },

  async updateLandingPage(ctx) {
    const documentId = getDocumentId(ctx);
    const requestBody = ctx.request.body || {};
    const data = requestBody.data;
    const status = requestBody.status === 'published' ? 'published' : 'draft';
    if (!documentId) return ctx.badRequest('O identificador da landing page é obrigatório.');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return ctx.badRequest('Os dados da landing page não foram informados.');
    try {
      const populate = {
        imagemTopo: true,
        logo: true,
        imagensGaleria: true,
        cardsConteudo1: { populate: { imagem: true } },
      };

      // O botão Publicar envia data vazio após salvar o rascunho. Nesse caso,
      // publicar explicitamente o documento existente é mais seguro do que
      // chamar update({ status: 'published', data: {} }).
      let updated;
      if (status === 'published' && Object.keys(data).length === 0) {
        const result = await strapi.documents(LANDING_PAGE_UID).publish({ documentId });
        updated = Array.isArray(result) ? result[0] : result;
      } else if (status === 'published') {
        await strapi.documents(LANDING_PAGE_UID).update({ documentId, status: 'draft', data });
        const result = await strapi.documents(LANDING_PAGE_UID).publish({ documentId });
        updated = Array.isArray(result) ? result[0] : result;
      } else {
        updated = await strapi.documents(LANDING_PAGE_UID).update({
          documentId,
          status: 'draft',
          data,
          populate,
        });
      }
      ctx.body = { data: updated };
    } catch (error) {
      strapi.log.error(`Falha ao atualizar landing page ${documentId}: ${error.message}`);
      ctx.status = error.status || 400;
      ctx.body = { error: error.message || 'Não foi possível atualizar a landing page.', details: error.details || null };
    }
  },

  async deleteLandingPage(ctx) {
    const documentId = getDocumentId(ctx);
    if (!documentId) return ctx.badRequest('O identificador da landing page é obrigatório.');
    try {
      const deleted = await strapi.documents(LANDING_PAGE_UID).delete({ documentId });
      ctx.body = { data: deleted };
    } catch (error) {
      strapi.log.error(`Falha ao excluir landing page ${documentId}: ${error.message}`);
      ctx.status = error.status || 400;
      ctx.body = { error: error.message || 'Não foi possível excluir a landing page.' };
    }
  },

  async createSubdomain(ctx) {
    const subdomain = validateSubdomain(ctx.request.body?.subdomain);
    if (!subdomain) return ctx.badRequest('Informe um prefixo de subdomínio válido (letras minúsculas, números e hífen).');
    try {
      await requestHostinger({ method: 'POST', body: { subdomain, directory: subdomain, is_using_public_directory: true } });
      ctx.body = { success: true, subdomain };
    } catch (error) {
      strapi.log.error(`Falha ao criar subdomínio na Hostinger: ${error.message}`);
      ctx.status = error.status || 502;
      ctx.body = { error: error.message || 'Não foi possível criar o subdomínio na Hostinger.' };
    }
  },

  async setupSubdomainSsl(ctx) {
    const subdomain = validateSubdomain(ctx.params.subdomain);
    if (!subdomain) return ctx.badRequest('O prefixo do subdomínio informado é inválido.');
    const domain = `${subdomain}.${getConfig().domain}`;
    try {
      const result = await requestHostingerSsl({ method: 'POST', subdomain });
      scheduleSslRetries({ strapi, subdomain });
      ctx.body = {
        success: true,
        subdomain,
        domain,
        ssl: { status: result?.status || result?.data?.status || 'requested', details: result, retryScheduled: true },
        message: 'Solicitação de SSL enviada à Hostinger. A emissão é assíncrona e será acompanhada automaticamente.',
      };
    } catch (error) {
      // SSL não deve desfazer a publicação nem impedir a troca do subdomínio.
      strapi.log.warn(`Solicitação inicial de SSL para ${domain} não concluída: ${error.message}`);
      scheduleSslRetries({ strapi, subdomain });
      ctx.body = {
        success: true,
        subdomain,
        domain,
        ssl: { status: 'pending', retryScheduled: true, message: error.message },
        message: 'O subdomínio foi configurado. A solicitação de SSL será repetida automaticamente.',
      };
    }
  },

  async getSubdomainSslStatus(ctx) {
    const subdomain = validateSubdomain(ctx.params.subdomain);
    if (!subdomain) return ctx.badRequest('O prefixo do subdomínio informado é inválido.');
    try {
      const status = await requestHostingerSsl({ method: 'GET', subdomain });
      ctx.body = { success: true, subdomain, domain: `${subdomain}.${getConfig().domain}`, ssl: status };
    } catch (error) {
      strapi.log.warn(`Falha ao consultar SSL de ${subdomain}.${getConfig().domain}: ${error.message}`);
      ctx.status = error.status === 401 ? 401 : 502;
      ctx.body = { error: 'Não foi possível consultar o status do SSL pela API da Hostinger.', details: error.message };
    }
  },

  async deleteSubdomain(ctx) {
    const subdomain = validateSubdomain(ctx.params.subdomain);
    if (!subdomain) return ctx.badRequest('O prefixo do subdomínio informado é inválido.');
    try {
      await requestHostinger({ method: 'DELETE', subdomain });
      ctx.body = { success: true, subdomain };
    } catch (error) {
      strapi.log.error(`Falha ao excluir subdomínio na Hostinger: ${error.message}`);
      ctx.status = error.status || 502;
      ctx.body = { error: error.message || 'Não foi possível excluir o subdomínio na Hostinger.' };
    }
  },
});
