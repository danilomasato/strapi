import React from 'react';

/** Ícone SVG do menu Gestão de Pagamentos (Strapi Admin). */
const PaymentIcon = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    <rect x="3" y="5" width="18" height="14" rx="2.2" />
    <path d="M3 9h18M7 15h3" />
    <path d="M16.5 12.5v4M14.5 14.5h4" />
  </svg>
);

export default PaymentIcon;
