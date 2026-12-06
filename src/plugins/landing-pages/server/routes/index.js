'use strict';

module.exports = {
  admin: {
    type: 'admin',
    routes: [
      { method: 'GET', path: '/records', handler: 'hostinger.findLandingPages', config: { policies: [] } },
      { method: 'POST', path: '/records', handler: 'hostinger.createLandingPage', config: { policies: [] } },
      { method: 'POST', path: '/records/:documentId/duplicate', handler: 'hostinger.duplicateLandingPage', config: { policies: [] } },
      { method: 'PUT', path: '/records/:documentId', handler: 'hostinger.updateLandingPage', config: { policies: [] } },
      { method: 'DELETE', path: '/records/:documentId', handler: 'hostinger.deleteLandingPage', config: { policies: [] } },
      { method: 'POST', path: '/hostinger/subdomains', handler: 'hostinger.createSubdomain', config: { policies: [] } },
      { method: 'POST', path: '/hostinger/subdomains/:subdomain/ssl/setup', handler: 'hostinger.setupSubdomainSsl', config: { policies: [] } },
      { method: 'GET', path: '/hostinger/subdomains/:subdomain/ssl', handler: 'hostinger.getSubdomainSslStatus', config: { policies: [] } },
      { method: 'DELETE', path: '/hostinger/subdomains/:subdomain', handler: 'hostinger.deleteSubdomain', config: { policies: [] } },
    ],
  },
};
