'use strict';
const contentTypes = require('./src/content-types');
const controllers = require('./src/controllers');
const routes = require('./src/routes');
const services = require('./src/services');
const config = require('./src/config');
module.exports = () => ({ contentTypes, controllers, routes, services, config });
