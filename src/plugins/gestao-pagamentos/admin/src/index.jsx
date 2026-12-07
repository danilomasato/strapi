import React from 'react';
import styles from './styles.css?inline';

// Injeta os estilos no bundle JavaScript do plugin.
// Assim, o painel de produção não depende de um arquivo CSS separado ser publicado.
if (typeof document !== 'undefined') {
  const styleId = 'gestao-pagamentos-admin-styles';
  let styleElement = document.getElementById(styleId);
  if (!styleElement) {
    styleElement = document.createElement('style');
    styleElement.id = styleId;
    document.head.appendChild(styleElement);
  }
  styleElement.textContent = styles;
}

import PaymentIcon from './components/PaymentIcon/index.jsx';

// Ícones SVG locais. Os logs de diagnóstico foram preservados.
const diagnostic = (...args) => console.info('[GestaoPagamentos]', ...args);
const diagnosticError = (...args) => console.error('[GestaoPagamentos]', ...args);
const Icon = ({ name, size = 18 }) => {
  const paths = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M5 20h14"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    card: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></>,
    user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.7-3.3 3-5 7-5s6.3 1.7 7 5"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    check: <><path d="m5 12 4 4L19 6"/></>,
    alert: <><path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v5m0 3h.01"/></>,
    receipt: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z"/><path d="M8 8h8M8 12h8M8 16h4"/></>,
  };
  return <svg className="gp-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.card}</svg>;
};

 diagnostic('Módulo admin carregado', { timestamp: new Date().toISOString(), icons: 'SVG local; sem @strapi/icons' });
const API = '/admin/gestao-pagamentos';
const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (v) => v ? new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR') : '—';
const daysLate = (dueDate) => {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate}T00:00:00`);
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.max(0, Math.floor((today - due) / 86400000));
};
const csvCell = (value) => {
  const safe = String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/^([=+@-])/,'\u200B$1');
  return `\"${safe.replace(/\"/g, '\"\"')}\"`;
};
const createReceiptPdf = (charge, payer, simulated) => {
  // Recibo interno com layout editorial. Não representa comprovante bancário oficial.
  const ascii = (value) => String(value ?? '—').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '');
  const esc = (value) => ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const fit = (value, max = 68) => {
    const text = ascii(value || '—');
    return text.length > max ? `${text.slice(0, max - 3)}...` : text;
  };
  const fmtDateTime = (value) => {
    if (!value) return 'Nao informada no registro';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString('pt-BR');
  };
  const id = charge.seuNumero || charge.codigoSolicitacao || charge.documentId || '—';
  const payerName = payer?.pessoaPagadora || charge.pessoaPagadora || '—';
  const payerDoc = payer?.documentoPagador || charge.documentoPagador || '—';
  const paidAt = charge.dataSituacao || charge.dataPagamento || charge.dataRecebimento;
  const receiptCode = `TSA-${String(id).replace(/[^a-zA-Z0-9]/g, '').slice(-16) || 'PAGAMENTO'}`;
  const ops = [];
  const color = (r, g, b) => `${r} ${g} ${b}`;
  const rect = (x, y, w, h, fill, stroke = null, lineWidth = 1) => {
    if (fill) ops.push(`${color(...fill)} rg`);
    if (stroke) { ops.push(`${color(...stroke)} RG`, `${lineWidth} w`); }
    ops.push(`${x} ${y} ${w} ${h} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  };
  const line = (x1, y1, x2, y2, stroke = [0.87, 0.90, 0.93], width = 1) => {
    ops.push(`${color(...stroke)} RG`, `${width} w`, `${x1} ${y1} m ${x2} ${y2} l S`);
  };
  const text = (value, x, y, size = 9, bold = false, fill = [0.16, 0.21, 0.28]) => {
    ops.push(`${color(...fill)} rg`, `BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${esc(value)}) Tj ET`);
  };
  const labelValue = (label, value, x, y, max = 38) => {
    text(label.toUpperCase(), x, y, 7, true, [0.48, 0.54, 0.61]);
    text(fit(value, max), x, y - 16, 9, true, [0.13, 0.18, 0.25]);
  };

  // Fundo e cabeçalho institucional
  rect(0, 682, 595, 160, [0.08, 0.14, 0.23]);
  rect(38, 792, 34, 26, [0.20, 0.55, 0.78]);
  text('TSA', 44, 800, 12, true, [1, 1, 1]);
  text('TSA IMOVEIS', 82, 805, 13, true, [1, 1, 1]);
  text('GESTAO DE RECEBIMENTOS', 82, 790, 7, true, [0.70, 0.79, 0.87]);
  text(simulated ? 'COMPROVANTE DE PAGAMENTO' : 'RECIBO DE PAGAMENTO', 38, 748, 18, true, [1, 1, 1]);
  text('Registro de recebimento', 38, 729, 9, false, [0.79, 0.84, 0.89]);
  rect(440, 733, 117, 25, [0.10, 0.39, 0.29]);
  text('PAGAMENTO CONFIRMADO', 449, 742, 7, true, [0.88, 1, 0.94]);
  text(`DOCUMENTO ${receiptCode}`, 38, 700, 8, true, [0.79, 0.84, 0.89]);

  // Valor em destaque
  rect(38, 585, 519, 76, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94]);
  text('VALOR RECEBIDO', 56, 638, 8, true, [0.43, 0.49, 0.56]);
  text(money(charge.valorNominal), 56, 608, 24, true, [0.08, 0.34, 0.27]);
  text(`Forma de recebimento: ${fit(charge.origemRecebimento || 'Nao informada', 30)}`, 365, 617, 8, true, [0.25, 0.32, 0.40]);
  text(`Data de confirmacao: ${fit(fmtDateTime(paidAt), 30)}`, 365, 601, 7, false, [0.43, 0.49, 0.56]);

  // Locatário
  text('DADOS DO LOCATÁRIO', 38, 553, 9, true, [0.08, 0.14, 0.23]);
  line(38, 542, 557, 542);
  labelValue('Nome / razao social', payerName, 38, 524, 64);
  labelValue('CPF / CNPJ', payerDoc, 330, 524, 32);

  // Cobrança
  text('IDENTIFICACAO DA COBRANCA', 38, 475, 9, true, [0.08, 0.14, 0.23]);
  line(38, 464, 557, 464);
  labelValue('Identificador / mensalidade', id, 38, 446, 40);
  labelValue('Vencimento', date(charge.dataVencimento), 330, 446, 25);
  labelValue('Descricao', charge.mensagem || 'Mensalidade', 38, 403, 64);
  labelValue('Situacao registrada', statusLabel(charge.situacao), 330, 403, 25);

  // Confirmação / rastreabilidade
  rect(38, 270, 519, 82, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94]);
  text('REGISTRO DE RECEBIMENTO', 56, 332, 8, true, [0.08, 0.14, 0.23]);
  text('Este recibo documenta o pagamento conforme os dados registrados no sistema.', 56, 313, 8, false, [0.29, 0.35, 0.42]);
  text(`Identificador da cobranca: ${fit(charge.codigoSolicitacao || id, 52)}`, 56, 295, 8, false, [0.29, 0.35, 0.42]);
  text(`Documento gerado em: ${new Date().toLocaleString('pt-BR')}`, 56, 280, 7, false, [0.48, 0.54, 0.61]);

  // Rodapé de transparência
  line(38, 239, 557, 239, [0.84, 0.88, 0.91]);
  text('INFORMACOES IMPORTANTES', 38, 220, 8, true, [0.08, 0.14, 0.23]);
  const disclaimer = simulated
    ? 'SIMULACAO: dados ficticios para demonstracao. Nao houve transacao bancaria real.'
    : 'Recibo interno emitido pela TSA Imoveis com base no status registrado no sistema.';
  const disclaimer2 = simulated
    ? 'Este documento nao possui validade bancaria e nao confirma liquidacao financeira.'
    : 'Nao substitui o comprovante oficial ou extrato emitido pela instituicao financeira.';
  text(disclaimer, 38, 202, 8, false, [0.36, 0.42, 0.49]);
  text(disclaimer2, 38, 188, 8, false, [0.36, 0.42, 0.49]);
  text('TSA IMOVEIS  |  Documento para fins de controle e conciliacao', 38, 55, 7, true, [0.48, 0.54, 0.61]);
  text('Obrigado pela confianca.', 38, 40, 8, false, [0.48, 0.54, 0.61]);

  if (simulated) {
    ops.push('q', '0.91 0.92 0.94 rg', 'BT /F2 42 Tf 0.707 0.707 -0.707 0.707 100 300 Tm (SIMULACAO) Tj ET', 'Q');
  }
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n% TSA Payment Receipt\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
};
const statusLabel = (s) => ({ PAGO:'Pago', PENDENTE:'Pendente', VENCIDO:'Vencido', EM_PROCESSAMENTO:'Em processamento', FALHA_EMISSAO:'Falha na emissão', CANCELADO:'Cancelado', CANCELAMENTO_SOLICITADO:'Cancelamento solicitado' }[s] || s || '—');
const PAGAMENTOS_MOCK = [
  { documentId:'mock-001', codigoSolicitacao:'MOCK-TSA-001', seuNumero:'TSA-2026-001', pessoaPagadora:'Mariana Oliveira Santos', documentoPagador:'123.456.789-01', valorNominal:1850.00, dataVencimento:'2026-12-10', situacao:'PAGO', origemRecebimento:'PIX' },
  { documentId:'mock-002', codigoSolicitacao:'MOCK-TSA-002', seuNumero:'TSA-2026-002', pessoaPagadora:'Carlos Eduardo Ferreira', documentoPagador:'234.567.890-12', valorNominal:2450.00, dataVencimento:'2026-12-08', situacao:'PENDENTE', origemRecebimento:'BOLETO' },
  { documentId:'mock-003', codigoSolicitacao:'MOCK-TSA-003', seuNumero:'TSA-2026-003', pessoaPagadora:'Patrícia Almeida Costa', documentoPagador:'345.678.901-23', valorNominal:980.50, dataVencimento:'2026-11-28', situacao:'VENCIDO', origemRecebimento:'BOLETO' },
  { documentId:'mock-004', codigoSolicitacao:'MOCK-TSA-004', seuNumero:'TSA-2026-004', pessoaPagadora:'Roberto Mendes Lima', documentoPagador:'456.789.012-34', valorNominal:3200.00, dataVencimento:'2026-12-15', situacao:'EM_PROCESSAMENTO', origemRecebimento:'PIX' },
  { documentId:'mock-005', codigoSolicitacao:'MOCK-TSA-005', seuNumero:'TSA-2026-005', pessoaPagadora:'Fernanda Ribeiro Souza', documentoPagador:'567.890.123-45', valorNominal:1250.00, dataVencimento:'2026-12-05', situacao:'PAGO', origemRecebimento:'BOLETO' },
  { documentId:'mock-006', codigoSolicitacao:'MOCK-TSA-006', seuNumero:'TSA-2026-006', pessoaPagadora:'Condomínio Jardim das Flores', documentoPagador:'12.345.678/0001-90', valorNominal:4875.90, dataVencimento:'2026-12-20', situacao:'PENDENTE', origemRecebimento:'BOLETO' },
  { documentId:'mock-007', codigoSolicitacao:'MOCK-TSA-007', seuNumero:'TSA-2026-007', pessoaPagadora:'André Luiz Carvalho', documentoPagador:'678.901.234-56', valorNominal:750.00, dataVencimento:'2026-11-30', situacao:'CANCELADO', origemRecebimento:'—' },
  { documentId:'mock-008', codigoSolicitacao:'MOCK-TSA-008', seuNumero:'TSA-2026-008', pessoaPagadora:'Juliana Martins Rocha', documentoPagador:'789.012.345-67', valorNominal:2100.00, dataVencimento:'2026-12-12', situacao:'FALHA_EMISSAO', origemRecebimento:'—' },
  { documentId:'mock-009', codigoSolicitacao:'MOCK-TSA-009', seuNumero:'TSA-2026-009', pessoaPagadora:'Imobiliária Horizonte Ltda.', documentoPagador:'23.456.789/0001-01', valorNominal:5600.00, dataVencimento:'2026-12-18', situacao:'PAGO', origemRecebimento:'PIX' },
  { documentId:'mock-010', codigoSolicitacao:'MOCK-TSA-010', seuNumero:'TSA-2026-010', pessoaPagadora:'Marcelo Augusto Nunes', documentoPagador:'890.123.456-78', valorNominal:1390.75, dataVencimento:'2026-12-06', situacao:'PENDENTE', origemRecebimento:'BOLETO' },
];
const AGENDAMENTOS_MOCK = [
  { documentId:'schedule-mock-001', nome:'Aluguel - apartamento', pessoaPagadora:'Mariana Oliveira Santos', documentoPagador:'123.456.789-01', emailPagador:'mariana@email.com', telefonePagador:'(11) 99999-1001', valorNominal:1850, proximaExecucao:'2026-12-10', diaVencimento:10, frequencia:'MENSAL', status:'ATIVO', formasRecebimento:['BOLETO','PIX'] },
  { documentId:'schedule-mock-002', nome:'Aluguel - sala comercial', pessoaPagadora:'Carlos Eduardo Ferreira', documentoPagador:'234.567.890-12', emailPagador:'carlos@email.com', telefonePagador:'(11) 99999-1002', valorNominal:2450, proximaExecucao:'2026-12-15', diaVencimento:15, frequencia:'MENSAL', status:'ATIVO', formasRecebimento:['BOLETO','PIX'] },
  { documentId:'schedule-mock-003', nome:'Condomínio', pessoaPagadora:'Condomínio Jardim das Flores', documentoPagador:'12.345.678/0001-90', emailPagador:'financeiro@jardim.com', telefonePagador:'(11) 3333-1003', valorNominal:4875.90, proximaExecucao:'2026-12-20', diaVencimento:20, frequencia:'MENSAL', status:'PAUSADO', formasRecebimento:['BOLETO'] },
  { documentId:'schedule-mock-004', nome:'Serviço de manutenção', pessoaPagadora:'Roberto Mendes Lima', documentoPagador:'456.789.012-34', emailPagador:'roberto@email.com', telefonePagador:'(11) 99999-1004', valorNominal:650, proximaExecucao:'2026-12-12', diaVencimento:12, frequencia:'TRIMESTRAL', status:'ATIVO', formasRecebimento:['PIX'] },
  { documentId:'schedule-mock-005', nome:'Contrato anual', pessoaPagadora:'Imobiliária Horizonte Ltda.', documentoPagador:'23.456.789/0001-01', emailPagador:'contato@horizonte.com', telefonePagador:'(11) 3333-1005', valorNominal:5600, proximaExecucao:'2027-01-05', diaVencimento:5, frequencia:'ANUAL', status:'ENCERRADO', formasRecebimento:['BOLETO','PIX'] },
];
const emptyForm = () => ({ pessoaPagadora:'', documentoPagador:'', emailPagador:'', telefonePagador:'', valorNominal:'', dataVencimento:'', seuNumero:'', mensagem:'', logradouro:'', numero:'', complemento:'', bairro:'', cidade:'', uf:'', cep:'', formasRecebimento:['BOLETO','PIX'] });

function Field({ label, hint, required, children, className = '' }) {
  return <label className={`gp-field ${className}`}><span className="gp-label">{label}{required ? <b> *</b> : null}</span>{children}{hint ? <small>{hint}</small> : null}</label>;
}
function PaymentsApp() {
  diagnostic('PaymentsApp render iniciado');
  React.useEffect(() => {
    diagnostic('PaymentsApp montado', { apiBase: API, timestamp: new Date().toISOString() });
    const onWindowError = (event) => diagnosticError('Erro global do navegador', { message:event.message, filename:event.filename, lineno:event.lineno, colno:event.colno, error:event.error?.stack || String(event.error || '') });
    const onUnhandledRejection = (event) => diagnosticError('Promise rejeitada sem tratamento', event.reason?.stack || event.reason);
    window.addEventListener('error', onWindowError); window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => { diagnostic('PaymentsApp desmontado'); window.removeEventListener('error', onWindowError); window.removeEventListener('unhandledrejection', onUnhandledRejection); };
  }, []);
  const pagamentosMock = new URLSearchParams(window.location.search).has('pagamentosMock');
  const [items,setItems]=React.useState([]), [loading,setLoading]=React.useState(true), [error,setError]=React.useState(''), [notice,setNotice]=React.useState(''), [search,setSearch]=React.useState(''), [filter,setFilter]=React.useState(''), [creating,setCreating]=React.useState(false), [busy,setBusy]=React.useState(false), [form,setForm]=React.useState(emptyForm), [detail,setDetail]=React.useState(null), [payerDetail,setPayerDetail]=React.useState(null), [detailEditing,setDetailEditing]=React.useState(false), [detailForm,setDetailForm]=React.useState({}), [showSchedules,setShowSchedules]=React.useState(false), [schedules,setSchedules]=React.useState(()=>pagamentosMock?AGENDAMENTOS_MOCK:[]), [scheduleForm,setScheduleForm]=React.useState({nome:'',pessoaPagadora:'',documentoPagador:'',emailPagador:'',telefonePagador:'',valorNominal:'',proximaExecucao:'',diaVencimento:'10',frequencia:'MENSAL',dataFim:'',mensagem:'',formasRecebimento:['BOLETO','PIX']}), [scheduleCreating,setScheduleCreating]=React.useState(false), [scheduleBusy,setScheduleBusy]=React.useState(false), [scheduleEditingId,setScheduleEditingId]=React.useState(null);
  const api = async (path, options={}) => {
    const method=options.method||'GET', startedAt=Date.now(); diagnostic('Requisição iniciada',{method,path}); let response;
    try { response=await fetch(`${API}${path}`,{credentials:'include',headers:{'Content-Type':'application/json',...(options.headers||{})},...options}); }
    catch(networkError){diagnosticError('Falha de rede na API',{method,path,durationMs:Date.now()-startedAt,message:networkError?.message,stack:networkError?.stack});throw networkError;}
    diagnostic('Resposta da API',{method,path,status:response.status,ok:response.ok,durationMs:Date.now()-startedAt,contentType:response.headers.get('content-type')});
    const type=response.headers.get('content-type')||'';
    if(!response.ok){const body=type.includes('json')?await response.json():await response.text();diagnosticError('API retornou erro',{method,path,status:response.status,message:body?.error?.message||body?.message||body?.mensagem||(typeof body==='string'?body.slice(0,300):'Resposta sem mensagem')});throw new Error(body?.error?.message||body?.message||body?.mensagem||`Erro HTTP ${response.status}`);}
    if(type.includes('application/pdf'))return response.blob(); return type.includes('json')?response.json():null;
  };
  const load=React.useCallback(async()=>{setLoading(true);setError('');diagnostic('Carregamento de cobranças iniciado',{search,filter,pagamentosMock});try{if(pagamentosMock){const term=search.trim().toLocaleLowerCase('pt-BR');const filtered=PAGAMENTOS_MOCK.filter(item=>(!filter||item.situacao===filter)&&(!term||[item.pessoaPagadora,item.documentoPagador,item.seuNumero,item.codigoSolicitacao].some(value=>String(value||'').toLocaleLowerCase('pt-BR').includes(term))));setItems(filtered);diagnostic('Lista fictícia carregada',{count:filtered.length});return;}const qs=new URLSearchParams({page:'1',pageSize:'100',...(search?{search}:{}),...(filter?{situacao:filter}:{})});const result=await api(`/cobrancas?${qs}`);diagnostic('Cobranças carregadas',{count:(result.data||[]).length,pagination:result.meta?.pagination||null});setItems(result.data||[]);}catch(e){diagnosticError('Falha ao carregar cobranças',{message:e.message,stack:e.stack});setError(e.message);}finally{setLoading(false);diagnostic('Carregamento de cobranças finalizado');}},[search,filter,pagamentosMock]);
  React.useEffect(()=>{diagnostic('Efeito inicial: solicitando cobranças');load();},[load]);
  const setField=(key,value)=>setForm(old=>({...old,[key]:value}));
  const toggleMethod=(method)=>setField('formasRecebimento',form.formasRecebimento.includes(method)?form.formasRecebimento.filter(x=>x!==method):[...form.formasRecebimento,method]);
  const create=async(event)=>{event.preventDefault();if(pagamentosMock){setNotice('Modo de demonstração: a emissão de cobranças está desativada.');return;}diagnostic('Envio de nova cobrança iniciado');setBusy(true);setError('');setNotice('');try{await api('/cobrancas',{method:'POST',body:JSON.stringify({...form,endereco:{logradouro:form.logradouro,numero:form.numero,complemento:form.complemento,bairro:form.bairro,cidade:form.cidade,uf:form.uf,cep:form.cep}})});setNotice('Solicitação enviada ao Banco Inter. A cobrança aparecerá como Em processamento até a confirmação do banco.');setCreating(false);setForm(emptyForm());await load();}catch(e){diagnosticError('Falha ao criar cobrança',{message:e.message,stack:e.stack});setError(e.message);}finally{setBusy(false);diagnostic('Envio de nova cobrança finalizado');}};
  const action=async(id,kind)=>{if(pagamentosMock){setNotice('Modo de demonstração: ações bancárias estão desativadas para dados fictícios.');return;}diagnostic('Ação da cobrança solicitada',{id,kind});setError('');setNotice('');try{if(kind==='cancel'){if(!window.confirm('Deseja solicitar o cancelamento desta cobrança no Banco Inter?'))return;await api(`/cobrancas/${encodeURIComponent(id)}/cancelar`,{method:'POST',body:JSON.stringify({motivo:'Cancelamento solicitado pelo painel TSA'})});setNotice('Solicitação de cancelamento enviada ao Banco Inter. O status será confirmado pelo Banco Inter.');if(detail?.codigoSolicitacao===id)setDetail(old=>({...old,situacao:'CANCELAMENTO_SOLICITADO'}));await load();}else if(kind==='pdf'){const blob=await api(`/cobrancas/${encodeURIComponent(id)}/pdf`);const url=URL.createObjectURL(blob);window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),60000);}else{const result=await api(`/cobrancas/${encodeURIComponent(id)}/sincronizar`,{method:'POST'});if(result?.data&&detail?.codigoSolicitacao===id){setDetail(result.data);setDetailForm({...result.data});}setNotice('Cobrança atualizada com os dados do Banco Inter.');await load();}}catch(e){diagnosticError('Falha em ação da cobrança',{id,kind,message:e.message,stack:e.stack});setError(e.message);}};
  const openDetails=async(item)=>{setError('');setNotice('');setDetailEditing(false);if(pagamentosMock){setDetail(item);setDetailForm({...item});return;}try{const result=await api(`/cobrancas/${encodeURIComponent(item.codigoSolicitacao)}`);const record=result.data||item;setDetail(record);setDetailForm({...record});}catch(e){setError(e.message);}};
  const openPayerHistory=async(item)=>{
    setError('');setNotice('');setLoading(true);
    try {
      let history;
      if(pagamentosMock){
        history=[
          {...item,documentId:`${item.documentId}-hist-0`,seuNumero:`${item.seuNumero||item.codigoSolicitacao}-2026-12`,dataVencimento:'2026-12-10',situacao:item.situacao==='PAGO'?'PENDENTE':item.situacao,valorNominal:item.valorNominal},
          {...item,documentId:`${item.documentId}-hist-1`,seuNumero:`${item.seuNumero||item.codigoSolicitacao}-2026-11`,dataVencimento:'2026-11-10',situacao:'PAGO',valorNominal:item.valorNominal},
          {...item,documentId:`${item.documentId}-hist-2`,seuNumero:`${item.seuNumero||item.codigoSolicitacao}-2026-10`,dataVencimento:'2026-10-10',situacao:'PAGO',valorNominal:item.valorNominal},
          {...item,documentId:`${item.documentId}-hist-3`,seuNumero:`${item.seuNumero||item.codigoSolicitacao}-2026-09`,dataVencimento:'2026-09-10',situacao:'VENCIDO',valorNominal:item.valorNominal},
        ];
      } else {
        const result=await api(`/pagadores/${encodeURIComponent(item.documentoPagador)}/cobrancas`);
        history=result.data||[];
      }
      setPayerDetail({pessoaPagadora:item.pessoaPagadora,documentoPagador:item.documentoPagador,items:history});
      setDetail(null);setCreating(false);
    } catch(e) { setError(`Não foi possível carregar o histórico do locatário: ${e.message}`); }
    finally { setLoading(false); }
  };
  const viewPaymentReceipt = (charge) => {
    if (charge?.situacao !== 'PAGO') return;
    const blob = createReceiptPdf(charge, payerDetail, pagamentosMock);
    const url = URL.createObjectURL(blob);
    const opened = window.open(url, '_blank');
    if (!opened) {
      const link = document.createElement('a'); link.href = url;
      link.download = `recibo-${charge.seuNumero || charge.documentId || 'pagamento'}.pdf`;
      document.body.appendChild(link); link.click(); link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const startNewBoleto=(item)=>{
    setForm({
      ...emptyForm(),
      pessoaPagadora:item.pessoaPagadora||'',
      documentoPagador:item.documentoPagador||'',
      emailPagador:item.emailPagador||'',
      telefonePagador:item.telefonePagador||'',
      valorNominal:String(item.valorNominal??''),
      dataVencimento:'',
      seuNumero:'',
      mensagem:`Nova cobrança referente a ${item.seuNumero||item.codigoSolicitacao||'mensalidade anterior'}.`,
      logradouro:item.endereco?.logradouro||item.logradouro||'',
      numero:item.endereco?.numero||item.numero||'',
      complemento:item.endereco?.complemento||item.complemento||'',
      bairro:item.endereco?.bairro||item.bairro||'',
      cidade:item.endereco?.cidade||item.cidade||'',
      uf:item.endereco?.uf||item.uf||'',
      cep:item.endereco?.cep||item.cep||'',
      formasRecebimento:['BOLETO']
    });
    setPayerDetail(null);setDetail(null);setShowSchedules(false);setCreating(true);setError('');setNotice(pagamentosMock?'Modo demonstração: o formulário foi preenchido com dados fictícios. A emissão real está desativada.':'Confira os dados, informe um novo vencimento e confirme a emissão do novo boleto.');
  };
  const saveDetails=async(event)=>{event.preventDefault();if(!detail)return;setBusy(true);setError('');setNotice('');try{if(pagamentosMock){setItems(old=>old.map(item=>item.documentId===detail.documentId?{...item,...detailForm}:item));setDetail({...detail,...detailForm});setNotice('Dados fictícios atualizados nesta demonstração.');}else{const result=await api(`/cobrancas/${encodeURIComponent(detail.codigoSolicitacao)}`,{method:'PUT',body:JSON.stringify({pessoaPagadora:detailForm.pessoaPagadora,documentoPagador:detailForm.documentoPagador,emailPagador:detailForm.emailPagador,telefonePagador:detailForm.telefonePagador,seuNumero:detailForm.seuNumero,observacao:detailForm.observacao})});setDetail(result.data||{...detail,...detailForm});setNotice('Dados internos atualizados. Alterações de valor e vencimento não foram enviadas ao Banco Inter.');await load();}setDetailEditing(false);}catch(e){setError(e.message);}finally{setBusy(false);}};
  const detailField=(key,label)=><Field label={label}>{detailEditing&&(pagamentosMock||['pessoaPagadora','documentoPagador','emailPagador','telefonePagador','seuNumero'].includes(key))?<input className="gp-input" value={detailForm[key]??''} onChange={e=>setDetailForm(old=>({...old,[key]:e.target.value}))}/>:<div className="gp-detail-value">{detail?.[key]||'—'}</div>}</Field>;
  const loadSchedules=async()=>{if(pagamentosMock){return;}try{const r=await api('/agendamentos');setSchedules(r.data||[]);}catch(e){setError(`Não foi possível carregar os agendamentos: ${e.message}`);}};
  const saveSchedule=async(event)=>{event.preventDefault();setScheduleBusy(true);setError('');setNotice('');try{if(pagamentosMock){const record={...scheduleForm,valorNominal:Number(scheduleForm.valorNominal),diaVencimento:Number(scheduleForm.diaVencimento||10),status:scheduleEditingId?(schedules.find(x=>x.documentId===scheduleEditingId)?.status||'ATIVO'):'ATIVO',documentId:scheduleEditingId||`schedule-mock-${Date.now()}`};setSchedules(old=>scheduleEditingId?old.map(x=>x.documentId===scheduleEditingId?record:x):[record,...old]);setNotice(scheduleEditingId?'Agendamento fictício atualizado.':'Agendamento fictício criado. Nenhuma cobrança será emitida.');}else{await api(scheduleEditingId?`/agendamentos/${scheduleEditingId}`:'/agendamentos',{method:scheduleEditingId?'PUT':'POST',body:JSON.stringify(scheduleForm)});setNotice(scheduleEditingId?'Agendamento atualizado.':'Agendamento criado. As cobranças serão emitidas automaticamente conforme a programação.');await loadSchedules();}setScheduleCreating(false);setScheduleEditingId(null);setScheduleForm({nome:'',pessoaPagadora:'',documentoPagador:'',emailPagador:'',telefonePagador:'',valorNominal:'',proximaExecucao:'',diaVencimento:'10',frequencia:'MENSAL',dataFim:'',mensagem:'',formasRecebimento:['BOLETO','PIX']});}catch(e){setError(e.message);}finally{setScheduleBusy(false);}};
  const scheduleAction=async(item,action)=>{try{if(action==='edit'){setScheduleForm({nome:item.nome||'',pessoaPagadora:item.pessoaPagadora||'',documentoPagador:item.documentoPagador||'',emailPagador:item.emailPagador||'',telefonePagador:item.telefonePagador||'',valorNominal:String(item.valorNominal||''),proximaExecucao:item.proximaExecucao||'',diaVencimento:String(item.diaVencimento||10),frequencia:item.frequencia||'MENSAL',dataFim:item.dataFim||'',mensagem:item.mensagem||'',formasRecebimento:item.formasRecebimento||['BOLETO','PIX']});setScheduleEditingId(item.documentId);setScheduleCreating(true);return;}if(action==='close'){if(!window.confirm(`Encerrar o agendamento de ${item.pessoaPagadora}? O histórico será preservado e nenhuma nova cobrança será gerada.`))return;if(pagamentosMock){setSchedules(old=>old.map(x=>x.documentId===item.documentId?{...x,status:'ENCERRADO'}:x));}else{await api(`/agendamentos/${item.documentId}`,{method:'PUT',body:JSON.stringify({status:'ENCERRADO'})});}}else if(pagamentosMock){setSchedules(old=>old.map(x=>x.documentId===item.documentId?{...x,status:action}:x));}else{await api(`/agendamentos/${item.documentId}`,{method:'PUT',body:JSON.stringify({status:action})});}if(!pagamentosMock)await loadSchedules();setNotice(pagamentosMock?'Dados fictícios atualizados nesta demonstração.':'Agendamento atualizado.');}catch(e){setError(e.message);}};
  const processSchedules=async()=>{setScheduleBusy(true);try{const r=await api('/agendamentos/processar',{method:'POST',body:'{}'});setNotice(`Processamento concluído: ${r.data?.processed||0} agendamento(s) verificado(s).`);await loadSchedules();await load();}catch(e){setError(e.message);}finally{setScheduleBusy(false);}};
  React.useEffect(()=>{if(showSchedules)loadSchedules();},[showSchedules]);
  const connect=async()=>{if(pagamentosMock){setNotice('Modo de demonstração ativo. Nenhuma conexão com o Banco Inter foi realizada.');return;}diagnostic('Teste de conexão com Banco Inter iniciado');try{const r=await api('/conexao');diagnostic('Resultado do teste de conexão',r);setNotice(r.connected?'Conexão com o Banco Inter estabelecida.':'Não foi possível validar a conexão.');}catch(e){diagnosticError('Falha no teste de conexão',{message:e.message,stack:e.stack});setError(e.message);}};
  const paidItems=items.filter(x=>x.situacao==='PAGO');
  const pendingItems=items.filter(x=>['PENDENTE','EM_PROCESSAMENTO'].includes(x.situacao));
  const overdueItems=items.filter(x=>x.situacao==='VENCIDO');
  const paid=paidItems.length, pending=pendingItems.length, overdue=overdueItems.length;
  const sumAmount=(list)=>list.reduce((total,item)=>total+Number(item.valorNominal||0),0);
  const paidAmount=sumAmount(paidItems), pendingAmount=sumAmount(pendingItems), overdueAmount=sumAmount(overdueItems);
  const aging={upTo30:overdueItems.filter(x=>daysLate(x.dataVencimento)<=30).length,from31to60:overdueItems.filter(x=>daysLate(x.dataVencimento)>30&&daysLate(x.dataVencimento)<=60).length,over60:overdueItems.filter(x=>daysLate(x.dataVencimento)>60).length};
  const exportCsv=()=>{
    const rows=[['Locatário','CPF/CNPJ','Identificador','Codigo Banco','Valor','Vencimento','Status','Forma de recebimento','Data da situacao'],...items.map(x=>[x.pessoaPagadora,x.documentoPagador,x.seuNumero,x.codigoSolicitacao,Number(x.valorNominal||0).toFixed(2).replace('.',','),x.dataVencimento,statusLabel(x.situacao),x.origemRecebimento,x.dataSituacao])];
    const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`relatorio-cobrancas-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
    setNotice(`Relatório exportado com ${items.length} cobrança(s), respeitando a busca e o filtro atuais.`);
  };
  const sendReminder=(item)=>{
    const phone=String(item.telefonePagador||'').replace(/\D/g,'');
    if(phone.length<10){setError('Este locatário não possui telefone válido cadastrado para contato.');return;}
    const due= date(item.dataVencimento);
    const message=`Olá, ${item.pessoaPagadora||'tudo bem'}! Identificamos que a cobrança ${item.seuNumero||item.codigoSolicitacao||''}, no valor de ${money(item.valorNominal)}, com vencimento em ${due}, ainda consta como ${item.situacao==='VENCIDO'?'em atraso':'em aberto'} em nosso sistema. Caso já tenha realizado o pagamento, por favor desconsidere e nos encaminhe o comprovante para conferência. Obrigado!`;
    window.open(`https://wa.me/${phone.startsWith('55')?phone:`55${phone}`}?text=${encodeURIComponent(message)}`,'_blank','noopener,noreferrer');
  };
  const input=(key,placeholder,props={})=><input className="gp-input" name={key} value={form[key]} onChange={e=>setField(key,e.target.value)} placeholder={placeholder} {...props}/>;
  return <main className="gp-page">
    <header className="gp-header"><div className="gp-brand"><div className="gp-brand-icon"><PaymentIcon width="27" height="27"/></div><div><span className="gp-eyebrow">PAINEL FINANCEIRO</span><h1>Gestão de Pagamentos</h1><p>Emita, consulte e acompanhe cobranças pelo Banco Inter.</p></div></div><div className="gp-header-actions"><button className="gp-btn gp-btn-outline" onClick={connect}><Icon name="check"/> {pagamentosMock?'Conexão desativada':'Testar conexão'}</button><button className="gp-btn gp-btn-outline" onClick={()=>{setShowSchedules(v=>!v);setScheduleCreating(false);setDetail(null);setPayerDetail(null);setCreating(false);setError('');}}><Icon name="calendar"/> {showSchedules?'Ver cobranças':'Agendamentos'}</button><button className="gp-btn gp-btn-primary" onClick={()=>{setCreating(v=>!v);setShowSchedules(false);setPayerDetail(null);setError('');}}><Icon name="plus"/> Nova cobrança</button></div></header>
    <section className="gp-content">
      {pagamentosMock?<div className="gp-mock-banner"><span className="gp-mock-dot"/><div><strong>Modo de demonstração ativo</strong><small>Esta lista contém pagamentos fictícios. Nenhuma operação será enviada ao Banco Inter.</small></div><code>?pagamentosMock</code></div>:null}
      {!pagamentosMock?<div className="gp-email-reminder-banner"><span className="gp-email-reminder-icon"><Icon name="calendar" size={18}/></span><div><strong>Lembretes automáticos por e-mail ativos</strong><small>Envio diário às 09:10: 5 dias antes, 1 dia antes, no vencimento e 1 e 5 dias após o vencimento. O sistema consulta o Banco Inter antes de enviar e não envia para cobranças pagas ou canceladas.</small></div></div>:null}
      {error?<div className="gp-alert gp-alert-error"><Icon name="alert"/><span>{error}</span><button onClick={()=>setError('')} aria-label="Fechar"><Icon name="close"/></button></div>:null}
      {notice?<div className="gp-alert gp-alert-success"><Icon name="check"/><span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Fechar"><Icon name="close"/></button></div>:null}
      {showSchedules?<section className="gp-panel gp-list-panel gp-schedules-panel"><div className="gp-list-heading"><div><span className="gp-eyebrow">RECORRÊNCIA DE COBRANÇAS</span><h2>Agendamentos por locatário</h2><p>Programe cobranças recorrentes e acompanhe as próximas emissões.</p></div><div className="gp-header-actions">{scheduleCreating?<button className="gp-btn gp-btn-outline gp-back-button" type="button" onClick={()=>{setScheduleCreating(false);setScheduleEditingId(null);setError('');setNotice('');}}><Icon name="arrow-left" size={16}/> Voltar para a lista de agendamentos</button>:null}<button className="gp-btn gp-btn-outline" onClick={processSchedules} disabled={scheduleBusy||pagamentosMock}>Processar vencidas</button>{!scheduleCreating?<button className="gp-btn gp-btn-primary" onClick={()=>{setScheduleEditingId(null);setScheduleForm({nome:'',pessoaPagadora:'',documentoPagador:'',emailPagador:'',telefonePagador:'',valorNominal:'',proximaExecucao:'',diaVencimento:'10',frequencia:'MENSAL',dataFim:'',mensagem:'',formasRecebimento:['BOLETO','PIX']});setScheduleCreating(true);}}><Icon name="plus"/> Novo agendamento</button>:null}</div></div>
        {pagamentosMock?<div className="gp-mock-banner"><span className="gp-mock-dot"/><div><strong>Agendamentos fictícios</strong><small>Você pode criar, editar, pausar e excluir registros de demonstração. Nenhuma cobrança será emitida.</small></div></div>:null}
        {scheduleCreating?<><form className="gp-schedule-form" onSubmit={saveSchedule}><div className="gp-form-section"><div className="gp-section-title"><span><Icon name="calendar"/></span><div><h3>{scheduleEditingId?'Editar programação':'Nova programação'}</h3><p>Os dados do locatário serão reutilizados em cada cobrança.</p></div></div><div className="gp-grid gp-grid-2">
          <Field label="Nome do agendamento">{<input className="gp-input" value={scheduleForm.nome} onChange={e=>setScheduleForm(v=>({...v,nome:e.target.value}))} placeholder="Ex.: Aluguel - sala comercial"/>}</Field>
          <Field label="Locatário" required><input className="gp-input" required value={scheduleForm.pessoaPagadora} onChange={e=>setScheduleForm(v=>({...v,pessoaPagadora:e.target.value}))} placeholder="Nome completo / Razão social"/></Field>
          <Field label="CPF / CNPJ" required><input className="gp-input" required value={scheduleForm.documentoPagador} onChange={e=>setScheduleForm(v=>({...v,documentoPagador:e.target.value}))} placeholder="Documento do locatário"/></Field>
          <Field label="E-mail" hint="Necessário para receber os lembretes automáticos de vencimento."><input className="gp-input" type="email" value={scheduleForm.emailPagador} onChange={e=>setScheduleForm(v=>({...v,emailPagador:e.target.value}))}/></Field>
          <Field label="Telefone"><input className="gp-input" value={scheduleForm.telefonePagador} onChange={e=>setScheduleForm(v=>({...v,telefonePagador:e.target.value}))}/></Field>
          <Field label="Valor por cobrança (R$)" required><input className="gp-input" required type="number" min="0.01" step="0.01" value={scheduleForm.valorNominal} onChange={e=>setScheduleForm(v=>({...v,valorNominal:e.target.value}))}/></Field>
          <Field label="Primeiro vencimento" required><input className="gp-input" required type="date" value={scheduleForm.proximaExecucao} onChange={e=>setScheduleForm(v=>({...v,proximaExecucao:e.target.value,diaVencimento:e.target.value.slice(-2)||v.diaVencimento}))}/></Field>
          <Field label="Frequência"><select className="gp-input" value={scheduleForm.frequencia} onChange={e=>setScheduleForm(v=>({...v,frequencia:e.target.value}))}><option value="SEMANAL">Semanal</option><option value="QUINZENAL">Quinzenal</option><option value="MENSAL">Mensal</option><option value="TRIMESTRAL">Trimestral</option><option value="SEMESTRAL">Semestral</option><option value="ANUAL">Anual</option></select></Field>
          <Field label="Dia do vencimento"><input className="gp-input" type="number" min="1" max="31" value={scheduleForm.diaVencimento} onChange={e=>setScheduleForm(v=>({...v,diaVencimento:e.target.value}))}/></Field>
          <Field label="Encerrar em (opcional)"><input className="gp-input" type="date" min={scheduleForm.proximaExecucao||undefined} value={scheduleForm.dataFim} onChange={e=>setScheduleForm(v=>({...v,dataFim:e.target.value}))}/></Field>
          <Field label="Descrição da cobrança"><input className="gp-input" value={scheduleForm.mensagem} onChange={e=>setScheduleForm(v=>({...v,mensagem:e.target.value}))} placeholder="Ex.: Mensalidade referente ao imóvel"/></Field>
        </div></div><div className="gp-form-footer"><span>O sistema processa os agendamentos ativos diariamente às 09:00 (horário de Brasília).</span><div><button className="gp-btn gp-btn-outline" type="button" onClick={()=>{setScheduleCreating(false);setScheduleEditingId(null);}}>Cancelar</button><button className="gp-btn gp-btn-primary" type="submit" disabled={scheduleBusy}>{scheduleBusy?'Salvando...':scheduleEditingId?'Salvar alterações':'Salvar agendamento'}</button></div></div></form></>:null}
        {!scheduleCreating?<><div className="gp-table-wrap"><table className="gp-table"><thead><tr><th>Locatário</th><th>Valor</th><th>Frequência</th><th>Próxima cobrança</th><th>Status</th><th>Ações</th></tr></thead><tbody>{schedules.map(x=><tr key={x.documentId}><td><strong>{x.pessoaPagadora}</strong><small>{x.nome||x.documentoPagador}</small></td><td className="gp-value">{money(x.valorNominal)}</td><td>{({SEMANAL:'Semanal',QUINZENAL:'Quinzenal',MENSAL:'Mensal',TRIMESTRAL:'Trimestral',SEMESTRAL:'Semestral',ANUAL:'Anual'})[x.frequencia]||x.frequencia}</td><td>{date(x.proximaExecucao)}</td><td><span className={`gp-status ${x.status==='ATIVO'?'gp-status-paid':x.status==='ENCERRADO'?'gp-status-muted':'gp-status-pending'}`}>{({ATIVO:'Ativo',PAUSADO:'Pausado',ENCERRADO:'Encerrado'})[x.status]||x.status}</span></td><td><div className="gp-row-actions"><button className="gp-small-btn" onClick={()=>scheduleAction(x,'edit')}>Editar</button>{x.status!=='ENCERRADO'?<button className="gp-small-btn" onClick={()=>scheduleAction(x,x.status==='ATIVO'?'PAUSADO':'ATIVO')}>{x.status==='ATIVO'?'Pausar':'Ativar'}</button>:null}{x.status!=='ENCERRADO'?<button className="gp-small-btn gp-small-danger" onClick={()=>scheduleAction(x,'close')}>Encerrar</button>:<span className="gp-detail-value">Encerrado</span>}</div></td></tr>)}</tbody></table>{schedules.length===0?<div className="gp-empty"><h3>Nenhum agendamento cadastrado</h3><p>Crie uma programação para automatizar cobranças recorrentes.</p></div>:null}</div><div className="gp-list-footer">As cobranças emitidas aparecem normalmente na lista de pagamentos e no histórico do locatário.</div></>:null}
      </section>:null}
      {!showSchedules?<>
      {!payerDetail?<><div className="gp-stats"><article className="gp-stat"><span className="gp-stat-icon gp-stat-purple"><Icon name="receipt" size={20}/></span><div><small>COBRANÇAS LISTADAS</small><strong>{items.length}</strong><em>Registros encontrados</em></div></article><article className="gp-stat"><span className="gp-stat-icon gp-stat-green"><Icon name="check" size={20}/></span><div><small>RECEBIDO</small><strong>{money(paidAmount)}</strong><em>{paid} cobrança(s) confirmada(s)</em></div></article><article className="gp-stat"><span className="gp-stat-icon gp-stat-blue"><Icon name="calendar" size={20}/></span><div><small>EM ABERTO</small><strong>{money(pendingAmount)}</strong><em>{pending} cobrança(s) pendente(s)</em></div></article><article className="gp-stat"><span className="gp-stat-icon gp-stat-orange"><Icon name="alert" size={20}/></span><div><small>INADIMPLÊNCIA</small><strong>{money(overdueAmount)}</strong><em>{overdue} cobrança(s) vencida(s)</em></div></article></div><section className="gp-aging"><div><strong>Faixa de atraso</strong><small>Distribuição das cobranças marcadas como vencidas</small></div><span>Até 30 dias <b>{aging.upTo30}</b></span><span>31 a 60 dias <b>{aging.from31to60}</b></span><span>Mais de 60 dias <b>{aging.over60}</b></span></section></>:null}
      {!showSchedules&&payerDetail?<section className="gp-panel gp-list-panel gp-detail-panel">
        <div className="gp-list-heading"><div><span className="gp-eyebrow">HISTÓRICO FINANCEIRO</span><h2>{payerDetail.pessoaPagadora}</h2><p>CPF / CNPJ: {payerDetail.documentoPagador} · {payerDetail.items.length} cobrança(s) no histórico</p></div><div className="gp-header-actions"><button className="gp-btn gp-btn-outline" type="button" onClick={()=>{const rows=[['Locatário','CPF/CNPJ','Identificador','Valor','Vencimento','Status','Recebimento'],...payerDetail.items.map(x=>[x.pessoaPagadora,x.documentoPagador,x.seuNumero,x.valorNominal,x.dataVencimento,statusLabel(x.situacao),x.origemRecebimento])];const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download=`historico-${String(payerDetail.documentoPagador||'locatário').replace(/\D/g,'')}.csv`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice('Histórico do locatário exportado em CSV.');}}><Icon name="download"/>Exportar histórico</button><button className="gp-btn gp-btn-outline gp-back-button" type="button" onClick={()=>setPayerDetail(null)}><Icon name="arrow-left" size={16}/> Voltar para a lista de locatários</button></div></div>
        <div className="gp-stats"><article className="gp-stat"><span className="gp-stat-icon gp-stat-green"><Icon name="check"/></span><div><small>RECEBIDO</small><strong>{money(sumAmount(payerDetail.items.filter(x=>x.situacao==='PAGO')))}</strong><em>{payerDetail.items.filter(x=>x.situacao==='PAGO').length} mensalidade(s) confirmada(s)</em></div></article><article className="gp-stat"><span className="gp-stat-icon gp-stat-blue"><Icon name="calendar"/></span><div><small>EM ABERTO</small><strong>{money(sumAmount(payerDetail.items.filter(x=>['PENDENTE','EM_PROCESSAMENTO'].includes(x.situacao))))}</strong><em>{payerDetail.items.filter(x=>['PENDENTE','EM_PROCESSAMENTO'].includes(x.situacao)).length} aguardando pagamento</em></div></article><article className="gp-stat"><span className="gp-stat-icon gp-stat-orange"><Icon name="alert"/></span><div><small>VENCIDO</small><strong>{money(sumAmount(payerDetail.items.filter(x=>x.situacao==='VENCIDO')))}</strong><em>{payerDetail.items.filter(x=>x.situacao==='VENCIDO').length} precisam de atenção</em></div></article></div>
        {pagamentosMock?<div className="gp-mock-banner"><span className="gp-mock-dot"/><div><strong>Histórico fictício</strong><small>Os lançamentos exibidos são apenas demonstração e não representam pagamentos reais.</small></div></div>:null}
        <div className="gp-table-wrap"><table className="gp-table"><thead><tr><th>Mensalidade / Identificador</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Recebimento</th><th>Ações</th></tr></thead><tbody>{payerDetail.items.slice().sort((a,b)=>String(b.dataVencimento||'').localeCompare(String(a.dataVencimento||''))).map(x=><tr key={x.documentId}><td><strong>{x.seuNumero||x.codigoSolicitacao||'Cobrança'}</strong><small>{x.mensagem||'Mensalidade'}</small></td><td>{date(x.dataVencimento)}</td><td className="gp-value">{money(x.valorNominal)}</td><td><span className={`gp-status gp-status-${x.situacao==='PAGO'?'paid':x.situacao==='VENCIDO'?'danger':x.situacao==='EM_PROCESSAMENTO'?'progress':x.situacao==='CANCELADO'?'muted':'pending'}`}>{statusLabel(x.situacao)}</span></td><td>{x.origemRecebimento||'—'}</td><td><div className="gp-row-actions">{x.situacao==='PAGO'?<button className="gp-small-btn" type="button" onClick={()=>viewPaymentReceipt(x)} title="Visualizar recibo PDF desta mensalidade paga"><Icon name="download" size={15}/> Visualizar PDF</button>:['PENDENTE','VENCIDO'].includes(x.situacao)?<><button className="gp-small-btn" type="button" onClick={()=>sendReminder(x)} title="Abrir WhatsApp com lembrete pronto">Lembrar</button><button className="gp-small-btn" type="button" onClick={()=>startNewBoleto(x)} title="Criar uma nova cobrança com os dados desta mensalidade">Gerar novo boleto</button></>:<span>—</span>}</div></td></tr>)}</tbody></table>{payerDetail.items.length===0?<div className="gp-empty"><h3>Nenhuma mensalidade encontrada</h3><p>Não há cobranças registradas para este locatário.</p></div>:null}</div>
      </section>:null}
      {!showSchedules&&!payerDetail&&detail?<section className="gp-panel gp-form-panel gp-detail-panel">
        <div className="gp-panel-heading"><div><span className="gp-eyebrow">CONSULTA DE COBRANÇA</span><h2>Detalhes do pagamento</h2><p>{detail.codigoSolicitacao||detail.seuNumero||'Pagamento selecionado'} · {pagamentosMock?'Registro fictício':'Registro real'}</p></div><div className="gp-header-actions"><button className="gp-btn gp-btn-outline gp-back-button" type="button" onClick={()=>{setDetail(null);setDetailEditing(false);setDetailForm({});setError('');setNotice('');}}><Icon name="arrow-left" size={16}/> Voltar para a lista de pagamentos</button></div></div>
        <div className="gp-detail-status"><span className={`gp-status gp-status-${detail.situacao==='PAGO'?'paid':detail.situacao==='VENCIDO'||detail.situacao==='FALHA_EMISSAO'?'danger':detail.situacao==='EM_PROCESSAMENTO'?'progress':detail.situacao==='CANCELADO'?'muted':'pending'}`}>{statusLabel(detail.situacao)}</span><strong>{money(detail.valorNominal)}</strong><small>Valor nominal da cobrança</small></div>
        <form onSubmit={saveDetails}>
          <div className="gp-form-section"><div className="gp-section-title"><span><Icon name="user"/></span><div><h3>Dados do locatário</h3><p>Informações cadastrais registradas no sistema.</p></div></div><div className="gp-grid gp-grid-2">{detailField('pessoaPagadora','Nome / Razão social')}{detailField('documentoPagador','CPF / CNPJ')}{detailField('emailPagador','E-mail')}{detailField('telefonePagador','Telefone')}</div></div>
          <div className="gp-form-section"><div className="gp-section-title"><span><Icon name="card"/></span><div><h3>Dados da cobrança</h3><p>Dados financeiros e identificadores.</p></div></div><div className="gp-grid gp-grid-3">{detailField('seuNumero','Identificador interno')}{detailField('dataVencimento','Vencimento')}{detailField('origemRecebimento','Forma de recebimento')}</div><div className="gp-grid gp-grid-2"><Field label="Valor nominal"><div className="gp-detail-value">{money(detail.valorNominal)}</div></Field><Field label="Código da solicitação"><div className="gp-detail-value">{detail.codigoSolicitacao||'—'}</div></Field></div>
          {detail.linhaDigitavel?<Field label="Linha digitável"><div className="gp-detail-value gp-detail-code">{detail.linhaDigitavel}</div></Field>:null}{detail.pixCopiaECola?<Field label="Pix copia e cola"><div className="gp-detail-value gp-detail-code">{detail.pixCopiaECola}</div></Field>:null}<Field label="Observações">{detailEditing?<textarea className="gp-input gp-textarea" value={detailForm.observacao||''} onChange={e=>setDetailForm(old=>({...old,observacao:e.target.value}))}/>:<div className="gp-detail-value">{detail.observacao||'—'}</div>}</Field></div>
          <div className="gp-detail-note">{pagamentosMock?'Modo demonstração: as alterações são temporárias e não são enviadas ao banco.':'A edição altera somente os dados cadastrais internos. Valor e vencimento de uma cobrança emitida não são modificados no Banco Inter por esta tela.'}</div>
          <div className="gp-form-footer"><span>{detailEditing?'Revise os campos antes de salvar.':'Consulte os dados ou gerencie esta cobrança.'}</span><div>{detailEditing?<><button className="gp-btn gp-btn-outline" type="button" onClick={()=>{setDetailEditing(false);setDetailForm({...detail});}}>Descartar</button><button className="gp-btn gp-btn-primary" type="submit" disabled={busy}>{busy?'Salvando...':'Salvar alterações'}</button></>:<><button className="gp-btn gp-btn-outline" type="button" onClick={()=>{setScheduleForm(v=>({...v,pessoaPagadora:detail.pessoaPagadora||'',documentoPagador:detail.documentoPagador||'',emailPagador:detail.emailPagador||'',telefonePagador:detail.telefonePagador||'',valorNominal:String(detail.valorNominal||''),proximaExecucao:'',diaVencimento:String(detail.dataVencimento||'10').slice(-2)}));setDetail(null);setShowSchedules(true);setScheduleCreating(true);}}>Criar agendamento para este locatário</button>{!pagamentosMock&&detail.situacao!=='CANCELADO'?<button className="gp-btn gp-btn-outline" type="button" onClick={()=>action(detail.codigoSolicitacao,'pdf')}><Icon name="download" size={16}/> PDF do boleto</button>:null}{!pagamentosMock&&!['PAGO','CANCELADO'].includes(detail.situacao)?<button className="gp-btn gp-btn-outline" type="button" onClick={()=>action(detail.codigoSolicitacao,'sync')}><Icon name="refresh" size={16}/> Sincronizar banco</button>:null}{!pagamentosMock&&!['PAGO','CANCELADO','CANCELAMENTO_SOLICITADO'].includes(detail.situacao)?<button className="gp-btn gp-btn-outline gp-small-danger" type="button" onClick={()=>action(detail.codigoSolicitacao,'cancel')}>Cancelar cobrança</button>:null}<button className="gp-btn gp-btn-primary" type="button" onClick={()=>setDetailEditing(true)}>Editar dados</button></>}</div></div>
        </form></section>:null}
      {!showSchedules&&!payerDetail&&creating&&!detail?<section className="gp-panel gp-form-panel"><div className="gp-panel-heading"><div><span className="gp-eyebrow">NOVA OPERAÇÃO</span><h2>Emitir cobrança</h2><p>Preencha os dados do locatário e as informações de pagamento.</p></div><div className="gp-header-actions"><button className="gp-btn gp-btn-outline gp-back-button" type="button" onClick={()=>{setCreating(false);setError('');setNotice('');}}><Icon name="arrow-left" size={16}/> Voltar para a lista de pagamentos</button><button className="gp-icon-btn" type="button" onClick={()=>setCreating(false)} aria-label="Fechar formulário"><Icon name="close"/></button></div></div>
        <form onSubmit={create}>
          <div className="gp-form-section"><div className="gp-section-title"><span><Icon name="user"/></span><div><h3>Dados do locatário</h3><p>Identificação e contato de quem realizará o pagamento.</p></div></div><div className="gp-grid gp-grid-2">
            <Field label="Nome completo / Razão social" required>{input('pessoaPagadora','Ex.: João da Silva ou Empresa Ltda.',{required:true,autoComplete:'name'})}</Field>
            <Field label="CPF ou CNPJ" required>{input('documentoPagador','Digite o CPF ou CNPJ do locatário',{required:true})}</Field>
            <Field label="E-mail" hint="Informe para que o locatário receba os lembretes automáticos de vencimento.">{input('emailPagador','Ex.: cliente@email.com',{type:'email',autoComplete:'email'})}</Field>
            <Field label="Telefone / WhatsApp">{input('telefonePagador','Ex.: (11) 99999-9999',{type:'tel',autoComplete:'tel'})}</Field>
          </div></div>
          <div className="gp-form-section"><div className="gp-section-title"><span><Icon name="card"/></span><div><h3>Dados da cobrança</h3><p>Defina o valor, vencimento e forma de recebimento.</p></div></div><div className="gp-grid gp-grid-3">
            <Field label="Valor da cobrança (R$)" required hint="Informe o valor em reais. Ex.: 1.250,00.">{input('valorNominal','Ex.: 150,00',{required:true,inputMode:'decimal'})}</Field>
            <Field label="Data de vencimento" required>{input('dataVencimento','Selecione a data',{type:'date',required:true})}</Field>
            <Field label="Identificador interno" hint="Opcional — código para controle da sua equipe.">{input('seuNumero','Ex.: TSA-2026-001')}</Field>
          </div><Field label="Descrição / mensagem da cobrança" hint="Opcional — aparecerá como informação complementar, conforme suporte do banco."><textarea className="gp-input gp-textarea" value={form.mensagem} onChange={e=>setField('mensagem',e.target.value)} placeholder="Ex.: Referente à mensalidade de dezembro de 2026."/></Field>
            <div className="gp-methods"><div><strong>Formas de recebimento</strong><small>Selecione pelo menos uma opção.</small></div><label className="gp-check"><input type="checkbox" checked={form.formasRecebimento.includes('BOLETO')} onChange={()=>toggleMethod('BOLETO')}/><span>Boleto bancário</span></label><label className="gp-check"><input type="checkbox" checked={form.formasRecebimento.includes('PIX')} onChange={()=>toggleMethod('PIX')}/><span>Pix</span></label></div>
          </div>
          <div className="gp-form-section"><div className="gp-section-title"><span><Icon name="pin"/></span><div><h3>Endereço do locatário</h3><p>Dados de endereço para cadastro e emissão. Preencha conforme os dados do locatário.</p></div></div><div className="gp-grid gp-grid-address">
            <Field label="CEP">{input('cep','Ex.: 00000-000',{autoComplete:'postal-code'})}</Field><Field label="Logradouro">{input('logradouro','Rua, avenida, alameda...',{autoComplete:'street-address'})}</Field><Field label="Número">{input('numero','Nº')}</Field><Field label="Complemento">{input('complemento','Apto, bloco, sala...')}</Field><Field label="Bairro">{input('bairro','Nome do bairro')}</Field><Field label="Cidade">{input('cidade','Nome da cidade')}</Field><Field label="UF">{input('uf','Ex.: SP',{maxLength:2})}</Field>
          </div></div>
          <div className="gp-form-footer"><span><b>*</b> Campos obrigatórios</span><div><button className="gp-btn gp-btn-outline" type="button" onClick={()=>setCreating(false)}>Cancelar</button><button className="gp-btn gp-btn-primary" type="submit" disabled={busy||!form.formasRecebimento.length}>{busy?'Enviando...':<><Icon name="check"/> Enviar cobrança</>}</button></div></div>
        </form>
      </section>:null}
      {!showSchedules&&!payerDetail&&!detail&&!creating?<section className="gp-panel gp-list-panel"><div className="gp-list-heading"><div><span className="gp-eyebrow">CONTROLE FINANCEIRO</span><h2>Cobranças emitidas</h2><p>Consulte o andamento e gerencie as cobranças enviadas ao Banco Inter.</p></div><div className="gp-header-actions"><button className="gp-btn gp-btn-outline" onClick={exportCsv} disabled={loading||items.length===0}><Icon name="download"/>Exportar CSV</button><button className="gp-btn gp-btn-outline" onClick={load} disabled={loading}><Icon name="refresh"/>{loading?'Atualizando...':'Atualizar lista'}</button></div></div>
        <div className="gp-filters"><label className="gp-search"><Icon name="search"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por locatário ou identificador..."/></label><label className="gp-select-wrap"><span>Situação</span><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todas as situações</option><option value="PAGO">Pago</option><option value="PENDENTE">Pendente</option><option value="VENCIDO">Vencido</option><option value="EM_PROCESSAMENTO">Em processamento</option><option value="FALHA_EMISSAO">Falha na emissão</option><option value="CANCELADO">Cancelado</option></select></label></div>
        {loading?<div className="gp-empty"><div className="gp-spinner"/><h3>Carregando cobranças</h3><p>Estamos consultando as informações do Banco Inter.</p></div>:items.length===0?<div className="gp-empty"><span className="gp-empty-icon"><Icon name="receipt" size={30}/></span><h3>Nenhuma cobrança encontrada</h3><p>Quando você emitir uma cobrança, ela aparecerá nesta lista.</p><button className="gp-btn gp-btn-primary" onClick={()=>setCreating(true)}><Icon name="plus"/> Criar primeira cobrança</button></div>:<div className="gp-table-wrap"><table className="gp-table"><thead><tr><th>Locatário</th><th>Documento</th><th>Valor</th><th>Vencimento</th><th>Situação</th><th>Recebimento</th><th className="gp-actions-head">Ações</th></tr></thead><tbody>{items.map(item=><tr key={item.documentId}><td><strong>{item.pessoaPagadora||'—'}</strong><small>{item.seuNumero||item.codigoSolicitacao||'Sem identificador'}</small></td><td>{item.documentoPagador||'—'}</td><td className="gp-value">{money(item.valorNominal)}</td><td>{date(item.dataVencimento)}</td><td><span className={`gp-status gp-status-${item.situacao==='PAGO'?'paid':item.situacao==='VENCIDO'||item.situacao==='FALHA_EMISSAO'?'danger':item.situacao==='EM_PROCESSAMENTO'?'progress':item.situacao==='CANCELADO'?'muted':'pending'}`}>{statusLabel(item.situacao)}</span></td><td>{item.origemRecebimento||'—'}</td><td><div className="gp-row-actions"><button className="gp-small-btn" onClick={()=>openPayerHistory(item)} title="Ver mensalidades pagas e pendentes">Histórico</button>{['PENDENTE','VENCIDO'].includes(item.situacao)?<button className="gp-small-btn" onClick={()=>sendReminder(item)} title="Abrir WhatsApp com uma mensagem de lembrete pronta">Lembrar</button>:null}<button className="gp-small-btn" onClick={()=>openDetails(item)} title="Ver detalhes e gerenciar cobrança"><Icon name="receipt" size={15}/><span>Detalhes</span></button></div></td></tr>)}</tbody></table></div>}
        <div className="gp-list-footer">Exibindo até 100 cobranças mais recentes.</div>
      </section>:null}
      </>:null}
    </section>
  </main>;
}
class PaymentsErrorBoundary extends React.Component {
  constructor(props){super(props);this.state={hasError:false,error:null};}
  static getDerivedStateFromError(error){return{hasError:true,error};}
  componentDidCatch(error,info){diagnosticError('Erro de renderização React capturado pelo ErrorBoundary',{message:error?.message,stack:error?.stack,componentStack:info?.componentStack});}
  render(){if(this.state.hasError)return <main className="gp-page"><section className="gp-panel gp-error-boundary"><h1>Não foi possível abrir Gestão de Pagamentos</h1><p>{this.state.error?.message||'Erro desconhecido ao renderizar a página.'}</p><p>Abra o Console do navegador (F12) e procure mensagens iniciadas por [GestaoPagamentos].</p><pre>{this.state.error?.stack||''}</pre></section></main>;return this.props.children;}
}
const PaymentsPage=()=> <PaymentsErrorBoundary><PaymentsApp/></PaymentsErrorBoundary>;
export default { register(app){diagnostic('Registro do plugin iniciado');try{app.registerPlugin({id:'gestao-pagamentos',name:'Gestão de Pagamentos'});diagnostic('Plugin registrado');app.addMenuLink({to:'/plugins/gestao-pagamentos',icon:PaymentIcon,intlLabel:{id:'gestao-pagamentos.plugin.name',defaultMessage:'Gestão de Pagamentos'},Component:async()=>{diagnostic('Rota Gestão de Pagamentos solicitou carregamento do componente');return{default:PaymentsPage};},permissions:[]});diagnostic('Link do menu registrado');}catch(error){diagnosticError('Falha ao registrar plugin/menu',{message:error?.message,stack:error?.stack});throw error;}},bootstrap(){diagnostic('Bootstrap do admin do plugin executado');},registerTrads({locales}){diagnostic('Registro de traduções',{locales});return Promise.resolve([]);}};
