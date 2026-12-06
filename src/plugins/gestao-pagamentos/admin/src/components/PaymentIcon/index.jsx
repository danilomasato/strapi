import React from 'react';

/** Ícone de cartão para o menu: somente contorno, sem fundo ou preenchimento. */
const PaymentIcon = ({ width = '1em', height = '1em', ...props }) => (
  <svg
    {...props}
    xmlns="http://www.w3.org/2000/svg"
    width={width}
    height={height}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ background: 'transparent', display: 'block', ...(props.style || {}) }}
    aria-hidden="true"
    focusable="false"
  >
    <rect x="3" y="5" width="18" height="14" rx="2.2" fill="none" />
    <path d="M3 9h18M7 15h3" fill="none" />
  </svg>
);

export default PaymentIcon;
