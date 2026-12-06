# Diagnóstico do plugin Gestão de Pagamentos

Esta versão registra eventos no Console do navegador e no terminal do Strapi.

## Console do navegador (F12 > Console)

Filtre por `[GestaoPagamentos]`. Os eventos incluem:
- carregamento do módulo administrativo;
- registro do plugin, menu e carregamento da rota;
- montagem/desmontagem do componente React;
- erros globais, promises rejeitadas e erros de renderização React;
- início, resposta, duração e falhas das chamadas à API (sem registrar dados pessoais enviados no formulário).

Se a tela ficar branca, copie desde a primeira mensagem `[GestaoPagamentos]` até o erro vermelho seguinte.

## Terminal do Strapi

Procure por `[GestaoPagamentos]`. A API registra início, sucesso/falha e duração para listagem, criação e teste de conexão. Não registra CPF, e-mail, telefone, endereço, credenciais ou payload completo do Banco Inter.

## Ícones

Todos os ícones usados pelo plugin são SVG locais. Não há importação nem dependência de `@strapi/icons`.
