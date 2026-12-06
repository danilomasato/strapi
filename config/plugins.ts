export default ({env}) => ({
  email: {
    config: {
      provider: 'nodemailer',
      providerOptions: {
        host: env('smtp.gmail.com'),
        port: env.int('SMTP_PORT', 587),
        secure: false, // Use `true` for port 465
        auth: {
          user: env('process.env.GMAIL_ADRESS'),
          pass: env('process.env.GMAIL_PASSWORD'),
        },
      },
      settings: {
        defaultFrom: env('process.env.GMAIL_ADRESS'),
        defaultReplyTo: env('process.env.GMAIL_ADRESS'),
      },
    },
  },
  "sortable-entries": {
    enabled: true,
  },
  'broker-admin': {
    enabled: true,
    resolve: './src/plugins/broker-admin',
  },
  'landing-pages': {
    enabled: true,
    resolve: './src/plugins/landing-pages',
  },
  'anuncios-admin': {
    enabled: true,
    resolve: './src/plugins/anuncios-admin',
  },
  'gestao-pagamentos': {
    enabled: true,
    resolve: './src/plugins/gestao-pagamentos',
  },
});
