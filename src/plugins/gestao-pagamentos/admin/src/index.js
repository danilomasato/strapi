import React from 'react';
import { Button, Typography, Box, Flex, TextInput, Select, Option, Checkbox } from '@strapi/design-system';
import { Plus, Refresh, Download } from '@strapi/icons';
import PaymentIcon from './components/PaymentIcon';

const API = '/admin/gestao-pagamentos';
const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (v) => v ? new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR') : '—';

function PaymentsApp() {
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [form, setForm] = React.useState({ pessoaPagadora:'', documentoPagador:'', emailPagador:'', telefonePagador:'', valorNominal:'', dataVencimento:'', seuNumero:'', mensagem:'', logradouro:'', numero:'', complemento:'', bairro:'', cidade:'', uf:'', cep:'', formasRecebimento:['BOLETO','PIX'] });

  const api = async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, { credentials:'include', headers:{ 'Content-Type':'application/json', ...(options.headers || {}) }, ...options });
    const type = response.headers.get('content-type') || '';
    if (!response.ok) {
      const body = type.includes('json') ? await response.json() : await response.text();
      throw new Error(body?.error?.message || body?.message || body?.mensagem || `Erro HTTP ${response.status}`);
    }
    if (type.includes('application/pdf')) return response.blob();
    return type.includes('json') ? response.json() : null;
  };
  const load = React.useCallback(async () => {
    setLoading(true); setError('');
    try {
      const qs = new URLSearchParams({ page:'1', pageSize:'100', ...(search ? {search} : {}), ...(filter ? {situacao:filter} : {}) });
      const result = await api(`/cobrancas?${qs}`);
      setItems(result.data || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [search, filter]);
  React.useEffect(() => { load(); }, [load]);
  const setField = (key, value) => setForm((old) => ({...old, [key]:value}));
  const toggleMethod = (method) => setField('formasRecebimento', form.formasRecebimento.includes(method) ? form.formasRecebimento.filter(x=>x!==method) : [...form.formasRecebimento,method]);
  const create = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api('/cobrancas', { method:'POST', body:JSON.stringify({...form, endereco:{logradouro:form.logradouro,numero:form.numero,complemento:form.complemento,bairro:form.bairro,cidade:form.cidade,uf:form.uf,cep:form.cep}}) });
      setNotice('Solicitação enviada ao Banco Inter. A cobrança aparecerá como Em processamento até a confirmação do banco.');
      setCreating(false); setForm({ pessoaPagadora:'', documentoPagador:'', emailPagador:'', telefonePagador:'', valorNominal:'', dataVencimento:'', seuNumero:'', mensagem:'', logradouro:'', numero:'', complemento:'', bairro:'', cidade:'', uf:'', cep:'', formasRecebimento:['BOLETO','PIX'] });
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const action = async (id, kind) => {
    setError(''); setNotice('');
    try {
      if (kind === 'cancel') {
        if (!window.confirm('Deseja solicitar o cancelamento desta cobrança no Banco Inter?')) return;
        await api(`/cobrancas/${encodeURIComponent(id)}/cancelar`, {method:'POST', body:JSON.stringify({motivo:'Cancelamento solicitado pelo painel TSA'})});
        setNotice('Solicitação de cancelamento enviada ao Banco Inter.'); await load();
      } else if (kind === 'pdf') {
        const blob = await api(`/cobrancas/${encodeURIComponent(id)}/pdf`);
        const url = URL.createObjectURL(blob); window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(()=>URL.revokeObjectURL(url), 60000);
      } else {
        await api(`/cobrancas/${encodeURIComponent(id)}/sincronizar`, {method:'POST'});
        setNotice('Cobrança atualizada com os dados do Banco Inter.'); await load();
      }
    } catch(e) { setError(e.message); }
  };
  const connect = async () => { try { const r=await api('/conexao'); setNotice(r.connected ? 'Conexão com o Banco Inter estabelecida.' : 'Não foi possível validar a conexão.'); } catch(e) { setError(e.message); } };
  const statusLabel = (s) => ({PAGO:'Pago',PENDENTE:'Pendente',VENCIDO:'Vencido',EM_PROCESSAMENTO:'Em processamento',FALHA_EMISSAO:'Falha na emissão',CANCELADO:'Cancelado',CANCELAMENTO_SOLICITADO:'Cancelamento solicitado'}[s] || s || '—');
  const statusColor = (s) => s==='PAGO'?'success':s==='VENCIDO'||s==='FALHA_EMISSAO'?'danger':s==='EM_PROCESSAMENTO'?'warning':'neutral';

  return <Box padding={6}>
    <Flex justifyContent="space-between" alignItems="center" marginBottom={5}><Box><Typography variant="alpha">Gestão de Pagamentos</Typography><Typography textColor="neutral600">Emita e acompanhe cobranças pelo Banco Inter.</Typography></Box><Flex gap={2}><Button variant="secondary" startIcon={<CreditCard/>} onClick={connect}>Testar conexão</Button><Button startIcon={<Plus/>} onClick={()=>setCreating(v=>!v)}>Nova cobrança</Button></Flex></Flex>
      {error ? <Box padding={3} background="danger100" hasRadius><Typography textColor="danger700">{error}</Typography></Box> : null}
      {notice ? <Box padding={3} background="success100" hasRadius><Typography textColor="success700">{notice}</Typography></Box> : null}
      {creating ? <Box padding={5} background="neutral0" hasRadius shadow="tableShadow" marginBottom={4}>
        <Typography variant="beta">Emitir nova cobrança</Typography>
        <form onSubmit={create}><Flex direction="column" gap={4} alignItems="stretch" marginTop={4}>
          <Flex gap={4} alignItems="flex-start"><Box flex="1"><TextInput label="Nome do pagador *" name="pessoaPagadora" value={form.pessoaPagadora} onChange={e=>setField('pessoaPagadora',e.target.value)} required /></Box><Box flex="1"><TextInput label="CPF/CNPJ *" name="documentoPagador" value={form.documentoPagador} onChange={e=>setField('documentoPagador',e.target.value)} required /></Box></Flex>
          <Flex gap={4} alignItems="flex-start"><Box flex="1"><TextInput label="E-mail" name="emailPagador" type="email" value={form.emailPagador} onChange={e=>setField('emailPagador',e.target.value)} /></Box><Box flex="1"><TextInput label="Telefone" name="telefonePagador" value={form.telefonePagador} onChange={e=>setField('telefonePagador',e.target.value)} /></Box></Flex>
          <Flex gap={4} alignItems="flex-start"><Box flex="1"><TextInput label="Valor (R$) *" name="valorNominal" value={form.valorNominal} onChange={e=>setField('valorNominal',e.target.value)} placeholder="150,00" required /></Box><Box flex="1"><TextInput label="Vencimento *" name="dataVencimento" type="date" value={form.dataVencimento} onChange={e=>setField('dataVencimento',e.target.value)} required /></Box><Box flex="1"><TextInput label="Identificador interno" name="seuNumero" value={form.seuNumero} onChange={e=>setField('seuNumero',e.target.value)} /></Box></Flex>
          <Typography variant="delta">Endereço do pagador</Typography>
          <Flex gap={4} alignItems="flex-start"><Box flex="2"><TextInput label="Logradouro" value={form.logradouro} onChange={e=>setField('logradouro',e.target.value)} /></Box><Box flex="1"><TextInput label="Número" value={form.numero} onChange={e=>setField('numero',e.target.value)} /></Box><Box flex="1"><TextInput label="Complemento" value={form.complemento} onChange={e=>setField('complemento',e.target.value)} /></Box></Flex>
          <Flex gap={4} alignItems="flex-start"><Box flex="1"><TextInput label="Bairro" value={form.bairro} onChange={e=>setField('bairro',e.target.value)} /></Box><Box flex="1"><TextInput label="Cidade" value={form.cidade} onChange={e=>setField('cidade',e.target.value)} /></Box><Box width="100px"><TextInput label="UF" value={form.uf} onChange={e=>setField('uf',e.target.value)} /></Box><Box flex="1"><TextInput label="CEP" value={form.cep} onChange={e=>setField('cep',e.target.value)} /></Box></Flex>
          <TextInput label="Descrição / mensagem" name="mensagem" value={form.mensagem} onChange={e=>setField('mensagem',e.target.value)} />
          <Flex gap={5}><Checkbox checked={form.formasRecebimento.includes('BOLETO')} onCheckedChange={()=>toggleMethod('BOLETO')}>Boleto</Checkbox><Checkbox checked={form.formasRecebimento.includes('PIX')} onCheckedChange={()=>toggleMethod('PIX')}>Pix</Checkbox></Flex>
          <Flex justifyContent="flex-end" gap={2}><Button variant="tertiary" type="button" onClick={()=>setCreating(false)}>Cancelar</Button><Button type="submit" loading={busy} disabled={busy || !form.formasRecebimento.length}>Enviar cobrança</Button></Flex>
        </Flex></form>
      </Box> : null}
      <Flex gap={3} alignItems="flex-end" marginBottom={4}><Box flex="1"><TextInput label="Buscar pagador ou identificador" value={search} onChange={e=>setSearch(e.target.value)} /></Box><Box width="240px"><Select label="Situação" value={filter} onChange={setFilter}><Option value="">Todas as situações</Option><Option value="PAGO">Pago</Option><Option value="PENDENTE">Pendente</Option><Option value="VENCIDO">Vencido</Option><Option value="EM_PROCESSAMENTO">Em processamento</Option><Option value="FALHA_EMISSAO">Falha na emissão</Option></Select></Box><Button variant="secondary" startIcon={<Refresh/>} onClick={load}>Atualizar</Button></Flex>
      <Box background="neutral0" hasRadius shadow="tableShadow" padding={4}>
        <Flex justifyContent="space-between" marginBottom={3}><Typography variant="beta">Cobranças emitidas</Typography><Typography textColor="neutral600">{items.length} registro(s)</Typography></Flex>
        {loading ? <Typography>Carregando cobranças...</Typography> : items.length===0 ? <Box padding={6}><Typography textAlign="center" textColor="neutral600">Nenhuma cobrança encontrada.</Typography></Box> : <Box style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}><thead><tr>{['Pagador','Documento','Valor','Vencimento','Situação','Pagamento','Ações'].map(x=><th key={x} style={{textAlign:'left',padding:'13px 10px',borderBottom:'1px solid #eaeaef',whiteSpace:'nowrap'}}>{x}</th>)}</tr></thead><tbody>{items.map(item=><tr key={item.documentId}>{[<strong>{item.pessoaPagadora}</strong>,item.documentoPagador||'—',money(item.valorNominal),date(item.dataVencimento),<span style={{padding:'4px 8px',borderRadius:12,background:statusColor(item.situacao)==='success'?'#eafbe7':statusColor(item.situacao)==='danger'?'#fce9e9':'#f0f0f5'}}>{statusLabel(item.situacao)}</span>,item.origemRecebimento||'—'].map((v,i)=><td key={i} style={{padding:'13px 10px',borderBottom:'1px solid #f0f0f2',whiteSpace:'nowrap'}}>{v}</td>)}<td style={{padding:'13px 10px',borderBottom:'1px solid #f0f0f2',whiteSpace:'nowrap'}}><Flex gap={2}><Button size="S" variant="secondary" onClick={()=>action(item.codigoSolicitacao,'sync')} startIcon={<Refresh/>}>Sincronizar</Button><Button size="S" variant="tertiary" onClick={()=>action(item.codigoSolicitacao,'pdf')} startIcon={<Download/>}>PDF</Button>{!['PAGO','CANCELADO','CANCELAMENTO_SOLICITADO'].includes(item.situacao) ? <Button size="S" variant="danger-light" onClick={()=>action(item.codigoSolicitacao,'cancel')}>Cancelar</Button> : null}</Flex></td></tr>)}</tbody></table></Box>}
      </Box>
  </Box>;
}

export default { register(app) { app.registerPlugin({ id: 'gestao-pagamentos', name: 'Gestão de Pagamentos' }); app.addMenuLink({ to:'/plugins/gestao-pagamentos', icon:PaymentIcon, intlLabel:{id:'gestao-pagamentos.plugin.name',defaultMessage:'Gestão de Pagamentos'}, Component:async()=>({default:PaymentsApp}), permissions:[] }); }, bootstrap() {}, registerTrads({locales}) { return Promise.resolve([]); } };
