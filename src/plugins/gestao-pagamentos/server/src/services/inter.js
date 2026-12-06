'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');

const getConfig = () => {
  const env = process.env;
  const baseURL = (env.INTER_API_BASE_URL || 'https://cdpj.partners.bancointer.com.br/cobranca/v3').replace(/\/$/, '');
  const oauthURL = env.INTER_OAUTH_URL || 'https://cdpj.partners.bancointer.com.br/oauth/v2/token';
  const readPem = (value, fileValue) => {
    if (value) return value.replace(/\\n/g, '\n');
    if (fileValue) return fs.readFileSync(path.resolve(fileValue), 'utf8');
    return undefined;
  };
  return {
    clientId: env.INTER_CLIENT_ID,
    clientSecret: env.INTER_CLIENT_SECRET,
    baseURL,
    oauthURL,
    cert: readPem(env.INTER_CERT_PEM, env.INTER_CERT_PATH),
    key: readPem(env.INTER_KEY_PEM, env.INTER_KEY_PATH),
    ca: readPem(env.INTER_CA_PEM, env.INTER_CA_PATH),
    account: env.INTER_CONTA_CORRENTE,
    scope: env.INTER_OAUTH_SCOPE || 'boleto-cobranca.read boleto-cobranca.write',
    webhookSecret: env.INTER_WEBHOOK_SECRET
  };
};

let tokenCache = { value: null, expiresAt: 0 };
let tokenPromise = null;

const makeAgent = (cfg) => {
  if (!cfg.cert || !cfg.key) throw new Error('Certificado e chave mTLS do Banco Inter não configurados.');
  return new https.Agent({ cert: cfg.cert, key: cfg.key, ...(cfg.ca ? { ca: cfg.ca } : {}), minVersion: 'TLSv1.2' });
};

async function request(url, options = {}, agent) {
  const target = new URL(url);
  const body = options.body === undefined ? null : Buffer.from(String(options.body));
  return new Promise((resolve, reject) => {
    const req = https.request(target, {
      method: options.method || 'GET',
      headers: { ...(options.headers || {}), ...(body ? { 'Content-Length': body.length } : {}) },
      agent,
      timeout: 30000
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const type = String(res.headers['content-type'] || '');
        let data = buffer;
        if (type.includes('application/json') || type.includes('+json')) {
          try { data = JSON.parse(buffer.toString('utf8')); }
          catch { data = { message: buffer.toString('utf8') }; }
        }
        const status = Number(res.statusCode || 0);
        if (status < 200 || status >= 300) {
          const message = data && typeof data === 'object' ? (data.message || data.mensagem || data.error_description || JSON.stringify(data)) : `HTTP ${status}`;
          const error = new Error(`Banco Inter (${status}): ${message}`);
          error.status = status;
          reject(error);
          return;
        }
        resolve({ data, headers: res.headers, status });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Tempo limite excedido ao conectar ao Banco Inter.')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function getToken() {
  const cfg = getConfig();
  if (!cfg.clientId || !cfg.clientSecret) throw new Error('Configure INTER_CLIENT_ID e INTER_CLIENT_SECRET nas variáveis de ambiente.');
  if (tokenCache.value && tokenCache.expiresAt > Date.now() + 60000) return tokenCache.value;
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    const agent = makeAgent(cfg);
    const body = new URLSearchParams({ grant_type: 'client_credentials', scope: cfg.scope });
    const auth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
    const result = await request(cfg.oauthURL, { method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body }, agent);
    tokenCache = { value: result.data.access_token, expiresAt: Date.now() + (Number(result.data.expires_in || 3600) * 1000) };
    return tokenCache.value;
  })();
  try { return await tokenPromise; } finally { tokenPromise = null; }
}

async function api(method, endpoint, body, extraHeaders = {}) {
  const cfg = getConfig();
  const token = await getToken();
  const agent = makeAgent(cfg);
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json', ...extraHeaders };
  if (cfg.account) headers['x-conta-corrente'] = cfg.account;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const result = await request(`${cfg.baseURL}${endpoint}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }, agent);
  return result;
}

module.exports = {
  getConfig,
  testConnection: async () => { await getToken(); return { connected: true, baseURL: getConfig().baseURL }; },
  createCharge: async (payload) => (await api('POST', '/cobrancas', payload)).data,
  getCharge: async (id) => (await api('GET', `/cobrancas/${encodeURIComponent(id)}`)).data,
  listCharges: async (query = {}) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') params.set(key, String(value)); });
    return (await api('GET', `/cobrancas${params.size ? `?${params}` : ''}`)).data;
  },
  getPdf: async (id) => (await api('GET', `/cobrancas/${encodeURIComponent(id)}/pdf`, undefined, { Accept: 'application/pdf' })).data,
  cancelCharge: async (id, motivo) => (await api('POST', `/cobrancas/${encodeURIComponent(id)}/cancelar`, { motivoCancelamento: String(motivo || 'Cancelamento solicitado').slice(0, 50) })).data,
  getSummary: async (query = {}) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
    return (await api('GET', `/cobrancas/sumario${params.size ? `?${params}` : ''}`)).data;
  },
  getWebhookConfig: async () => (await api('GET', '/webhook')).data,
  setWebhook: async (webhookUrl) => (await api('PUT', '/webhook', { webhookUrl })).data,
  verifyWebhookSecret: (provided) => {
    const secret = getConfig().webhookSecret;
    return Boolean(secret && provided && provided === secret);
  }
};
