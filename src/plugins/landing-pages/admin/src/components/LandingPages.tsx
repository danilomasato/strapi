import React, { useEffect, useState } from 'react';
import { useFetchClient, useNotification } from '@strapi/strapi/admin';
import './LandingPages.css';

const cleanProps = (props: any, omit: string[] = []) => {
  const result: any = {};
  Object.keys(props).forEach((key) => {
    if (['padding','paddingLeft','paddingRight','paddingBottom','paddingTop','marginBottom','background','borderColor','borderWidth','hasRadius','variant','textColor','fontWeight','startIcon','loading','size','gap','justifyContent','alignItems','wrap','flex','col','min','step'].includes(key) || omit.includes(key)) return;
    result[key] = props[key];
  });
  return result;
};
const Box = ({ children, ...p }: any) => <div className={`lp-box ${p.hasRadius ? 'lp-radius' : ''}`} {...cleanProps(p)}>{children}</div>;
const Flex = ({ children, ...p }: any) => <div className="lp-flex" style={{ justifyContent: p.justifyContent, alignItems: p.alignItems, gap: p.gap, flexWrap: p.wrap ? 'wrap' : undefined }} {...cleanProps(p)}>{children}</div>;
const Button = ({ children, variant, startIcon, loading, ...p }: any) => <button className={`lp-button lp-${variant || 'primary'}`} disabled={p.disabled || loading} {...cleanProps(p)}>{loading ? 'Salvando… ' : ''}{startIcon ? <span aria-hidden="true">＋ </span> : null}{children}</button>;
const Typography = ({ children, variant, textColor, ...p }: any) => { const Tag = variant === 'alpha' ? 'h1' : variant === 'delta' ? 'h3' : variant === 'pi' ? 'small' : 'p'; return <Tag className={`lp-text ${textColor ? 'lp-muted' : ''}`} {...cleanProps(p)}>{children}</Tag>; };
const TextInput = (p: any) => <input className="lp-input" {...p} />;
const Textarea = (p: any) => <textarea className="lp-input lp-textarea" {...p} />;
const NumberInput = TextInput;
const Divider = (p: any) => <hr className="lp-divider" />;
const Main = ({children}: any) => <main className="lp-main">{children}</main>;
const HeaderLayout = ({title, subtitle, primaryAction}: any) => <header className="lp-header"><div><h1>{title}</h1><p>{subtitle}</p></div>{primaryAction}</header>;
const Field = { Root: ({children}: any) => <label className="lp-field">{children}</label>, Label: ({children}: any) => <span className="lp-label">{children}</span>, Hint: ({children}: any) => <small className="lp-hint">{children}</small> };
const Grid = { Root: ({children}: any) => <div className="lp-grid">{children}</div>, Item: ({children, col}: any) => <div className={`lp-col lp-col-${col || 6}`}>{children}</div> };
const SingleSelect = ({children, value, onChange}: any) => <select className="lp-input" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>;
const SingleSelectOption = ({children, value}: any) => <option value={value}>{children}</option>;
const Plus = () => null; const Trash = () => null; const Refresh = () => null; const Check = () => null;

type MediaValue = number | '';
type CardData = {
  id?: number;
  titulo: string;
  descricao: string;
  preco: string;
  imagem: MediaValue;
};
type LandingPageData = {
  documentId?: string;
  id?: number;
  nomeEmpreendimento: string;
  subdominio: string;
  tipoTemplate: 'template-1' | 'template-2';
  subTituloTopo: string;
  tituloTopo: string;
  descricaoTopo: string;
  telefoneContato: string;
  endereco: string;
  imagemTopo: MediaValue;
  tituloConteudo1: string;
  cardsConteudo1: CardData[];
  imagensGaleria: number[];
  infraestruturaSubtitulo: string;
  infraestruturaTitulo: string;
  infraestruturaDescricao: string;
  infraPiscina: boolean;
  infraAcademia: boolean;
  infraSalaoFestas: boolean;
  infraChurrasqueira: boolean;
  infraPlayground: boolean;
  infraSalaoJogos: boolean;
  infraCoworking: boolean;
  infraPetPlace: boolean;
  infraJardim: boolean;
  infraPortaria24h: boolean;
  publishedAt?: string | null;
};

const emptyCard = (): CardData => ({ titulo: '', descricao: '', preco: '', imagem: '' });
const emptyPage = (): LandingPageData => ({
  nomeEmpreendimento: '',
  subdominio: '',
  tipoTemplate: 'template-1',
  subTituloTopo: '',
  tituloTopo: '',
  descricaoTopo: '',
  telefoneContato: '',
  endereco: '',
  imagemTopo: '',
  tituloConteudo1: '',
  cardsConteudo1: [],
  imagensGaleria: [],
  infraestruturaSubtitulo: '',
  infraestruturaTitulo: '',
  infraestruturaDescricao: '',
  infraPiscina: false,
  infraAcademia: false,
  infraSalaoFestas: false,
  infraChurrasqueira: false,
  infraPlayground: false,
  infraSalaoJogos: false,
  infraCoworking: false,
  infraPetPlace: false,
  infraJardim: false,
  infraPortaria24h: false,
});

const API = '/landing-pages/records';

const LandingPages = () => {
  const { get, post, put, del } = useFetchClient();
  const toggleNotification = useNotification();
  const [items, setItems] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'form'>('list');
  const [listSearch, setListSearch] = useState('');
  const [selected, setSelected] = useState<string>('');
  const [form, setForm] = useState<LandingPageData>(emptyPage());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [mediaUrls, setMediaUrls] = useState<Record<number, string>>({});
  const [successModal, setSuccessModal] = useState<{ title: string; message: string } | null>(null);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [expandedCardIndex, setExpandedCardIndex] = useState<number | null>(0);
  const [activeFormTab, setActiveFormTab] = useState<'general' | 'content' | 'gallery' | 'infrastructure'>('general');

  const update = <K extends keyof LandingPageData>(key: K, value: LandingPageData[K]) =>
    setForm((old) => ({ ...old, [key]: value }));

  const loadItems = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await get(API);
      const data = response.data?.data ?? [];
      setItems(data);
    } catch (e: any) {
      setError('Não foi possível carregar a coleção. Confira se a coleção api::landing-page.landing-page está instalada e se o usuário tem acesso ao painel administrativo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadItems(); }, []);

  // Resolve existing Strapi media IDs to URLs so the editor shows real previews.
  useEffect(() => {
    const ids = new Set<number>();
    if (form.imagemTopo !== '') ids.add(Number(form.imagemTopo));
    form.imagensGaleria.forEach((id) => { if (id) ids.add(Number(id)); });
    form.cardsConteudo1.forEach((card) => {
      if (card.imagem !== '') ids.add(Number(card.imagem));
    });
    ids.forEach(async (id) => {
      if (!id || mediaUrls[id]) return;
      try {
        const response = await get(`/upload/files/${id}`);
        const media = response.data?.data ?? response.data;
        if (media?.url) {
          const url = /^https?:\/\//i.test(media.url)
            ? media.url
            : `${window.location.origin}${media.url.startsWith('/') ? '' : '/'}${media.url}`;
          setMediaUrls((old) => ({ ...old, [id]: url }));
        }
      } catch {
        // Keep the file field usable if the media preview cannot be resolved.
      }
    });
  }, [form.imagemTopo, form.imagensGaleria, form.cardsConteudo1, get, mediaUrls]);

  const normalizeCard = (card: any): CardData => ({
    id: card.id,
    titulo: card.titulo ?? '',
    descricao: card.descricao ?? '',
    preco: card.preco == null ? '' : String(card.preco),
    imagem: card.imagem?.id ?? card.imagem ?? '',
  });

  const editItem = (item: any) => {
    const a = item.attributes ?? item;
    const mediaId = (v: any) => v?.data?.id ?? v?.id ?? (typeof v === 'number' ? v : '');
    setSelected(item.documentId ?? String(item.id));
    const loadedCards = (a.cardsConteudo1?.data ?? a.cardsConteudo1 ?? []).map(normalizeCard);
    setExpandedCardIndex(loadedCards.length ? 0 : null);
    setForm({
      documentId: item.documentId,
      id: item.id,
      nomeEmpreendimento: a.nomeEmpreendimento ?? '',
      subdominio: a.subdominio ?? '',
      tipoTemplate: a.tipoTemplate ?? 'template-1',
      subTituloTopo: a.subTituloTopo ?? '',
      tituloTopo: a.tituloTopo ?? '',
      descricaoTopo: a.descricaoTopo ?? '',
      telefoneContato: a.telefoneContato ?? '',
      endereco: a.endereco ?? '',
      imagemTopo: mediaId(a.imagemTopo),
      tituloConteudo1: a.tituloConteudo1 ?? '',
      cardsConteudo1: loadedCards,
      imagensGaleria: (a.imagensGaleria?.data ?? a.imagensGaleria ?? []).map((m: any) => typeof m === 'number' ? m : m.id).filter(Boolean),
      infraestruturaSubtitulo: a.infraestruturaSubtitulo ?? '',
      infraestruturaTitulo: a.infraestruturaTitulo ?? '',
      infraestruturaDescricao: a.infraestruturaDescricao ?? '',
      infraPiscina: Boolean(a.infraPiscina),
      infraAcademia: Boolean(a.infraAcademia),
      infraSalaoFestas: Boolean(a.infraSalaoFestas),
      infraChurrasqueira: Boolean(a.infraChurrasqueira),
      infraPlayground: Boolean(a.infraPlayground),
      infraSalaoJogos: Boolean(a.infraSalaoJogos),
      infraCoworking: Boolean(a.infraCoworking),
      infraPetPlace: Boolean(a.infraPetPlace),
      infraJardim: Boolean(a.infraJardim),
      infraPortaria24h: Boolean(a.infraPortaria24h),
      publishedAt: a.publishedAt ?? null,
    });
    setError('');
    setFolderId(null);
    setActiveFormTab('general');
    setView('form');
  };

  const newItem = () => { setSelected(''); setForm(emptyPage()); setExpandedCardIndex(null); setActiveFormTab('general'); setError(''); setFolderId(null); setView('form'); };

  const updateCard = (section: 'cardsConteudo1', index: number, key: keyof CardData, value: any) => {
    setForm((old) => {
      const cards = [...old[section]];
      cards[index] = { ...cards[index], [key]: value };
      return { ...old, [section]: cards };
    });
  };

  const moveCard = (section: 'cardsConteudo1', index: number, direction: -1 | 1) => {
    setForm((old) => {
      const cards = [...old[section]];
      const target = index + direction;
      if (target < 0 || target >= cards.length) return old;
      [cards[index], cards[target]] = [cards[target], cards[index]];
      return { ...old, [section]: cards };
    });
  };

  const save = async (publish: boolean) => {
    if (!String(form.nomeEmpreendimento ?? '').trim() || !String(form.subdominio ?? '').trim()) {
      setError('Preencha Nome do empreendimento e Subdomínio antes de salvar.');
      return;
    }
    setSaving(true);
    setError('');
    const wasAlreadyPublished = Boolean(form.publishedAt);
    // Não reenviar IDs internos dos componentes: o Strapi pode devolver IDs
    // da versão publicada, que não pertencem ao rascunho que está sendo editado.
    // Sem esses IDs, o Strapi recria os componentes vinculados a esta landing page.
    const cardPayload = (cards: CardData[]) => cards.map((c) => ({
      titulo: c.titulo,
      descricao: c.descricao,
      preco: c.preco === '' ? null : Number(c.preco),
      imagem: c.imagem === '' ? null : Number(c.imagem),
    }));
    const data: any = {
      nomeEmpreendimento: form.nomeEmpreendimento,
      subdominio: form.subdominio,
      tipoTemplate: form.tipoTemplate,
      subTituloTopo: form.subTituloTopo,
      tituloTopo: form.tituloTopo,
      descricaoTopo: form.descricaoTopo,
      telefoneContato: form.telefoneContato,
      endereco: form.endereco,
      imagemTopo: form.imagemTopo === '' ? null : Number(form.imagemTopo),
      tituloConteudo1: form.tituloConteudo1,
      cardsConteudo1: cardPayload(form.cardsConteudo1),
      imagensGaleria: form.imagensGaleria.map(Number),
      infraestruturaSubtitulo: form.infraestruturaSubtitulo,
      infraestruturaTitulo: form.infraestruturaTitulo,
      infraestruturaDescricao: form.infraestruturaDescricao,
      infraPiscina: form.infraPiscina,
      infraAcademia: form.infraAcademia,
      infraSalaoFestas: form.infraSalaoFestas,
      infraChurrasqueira: form.infraChurrasqueira,
      infraPlayground: form.infraPlayground,
      infraSalaoJogos: form.infraSalaoJogos,
      infraCoworking: form.infraCoworking,
      infraPetPlace: form.infraPetPlace,
      infraJardim: form.infraJardim,
      infraPortaria24h: form.infraPortaria24h,
    };
    // Primeiro persiste as alterações como rascunho. Assim, uma falha na API da Hostinger
    // não descarta as alterações feitas nos cards, imagens ou descrições.
    let createdSubdomain = false;
    const selectedItem = selected ? items.find((entry) => (entry.documentId ?? String(entry.id)) === selected) : null;
    const oldRecord = selectedItem?.attributes ?? selectedItem ?? {};
    const oldSubdomain = String(oldRecord.subdominio ?? '');
    const newSubdomain = String(form.subdominio ?? '').trim().toLowerCase();
    let savedDocumentId = selected;
    let savedItem: any = null;

    try {
      let response;
      // Enviar os dados e a intenção de publicação na mesma chamada evita a
      // sequência salvar-rascunho/publicar-vazio, que podia deixar o documento
      // em estado Modified no Strapi.
      if (selected) {
        response = await put(`${API}/${encodeURIComponent(selected)}`, {
          data,
          status: publish ? 'published' : 'draft',
        });
      } else {
        response = await post(API, {
          data,
          status: publish ? 'published' : 'draft',
        });
      }
      savedItem = response.data?.data;
      savedDocumentId = savedItem?.documentId ?? (savedItem?.id != null ? String(savedItem.id) : selected);
      if (!savedDocumentId) throw new Error('O Strapi não retornou o identificador da landing page salva.');

      if (publish) {
        // O conteúdo já foi publicado pelo endpoint administrativo. Agora
        // configura o subdomínio, sem executar uma segunda publicação vazia.
        try {
          const hostingerResponse = await post('/landing-pages/hostinger/subdomains', {
            subdomain: newSubdomain,
            directory: newSubdomain,
            is_using_public_directory: true,
          });
          if (hostingerResponse.data?.error) throw new Error(hostingerResponse.data.error);
          createdSubdomain = true;
        } catch (hostingerError: any) {
          const hostingerMessage = String(hostingerError?.response?.data?.error || hostingerError?.response?.data?.message || hostingerError?.message || '');
          // Um subdomínio que já existe pode ser reutilizado.
          if (!/subdomain.*already hosted|already hosted.*subdomain/i.test(hostingerMessage)) {
            throw new Error(`A landing page foi publicada, mas a configuração do subdomínio falhou: ${hostingerMessage}`);
          }
        }

        // Solicita o SSL explicitamente também quando o subdomínio já existia.
        // Isso cobre especialmente a renomeação de uma landing page.
        try {
          const sslResponse = await post(`/landing-pages/hostinger/subdomains/${encodeURIComponent(newSubdomain)}/ssl/setup`);
          const sslData = sslResponse.data?.ssl;
          if (sslData?.status === 'pending') {
            toggleNotification({ type: 'warning', message: `Subdomínio configurado. A Hostinger continuará tentando emitir o SSL para ${newSubdomain}.tudosobreap.com.br automaticamente.` });
          }
        } catch (sslError: any) {
          // Não bloqueia a publicação: o subdomínio já está configurado e o SSL
          // pode ser emitido automaticamente pela Hostinger após o DNS propagar.
          const sslMessage = sslError?.response?.data?.error || sslError?.message || '';
          toggleNotification({ type: 'warning', message: `Landing page publicada, mas não foi possível iniciar o SSL automaticamente: ${sslMessage}` });
        }
      }

      if (oldSubdomain && oldSubdomain.toLowerCase() !== newSubdomain) {
        try {
          await del(`/landing-pages/hostinger/subdomains/${encodeURIComponent(oldSubdomain)}`);
        } catch {
          toggleNotification({ type: 'warning', message: `Landing page salva, mas não foi possível excluir o subdomínio antigo (${oldSubdomain}) na Hostinger.` });
        }
      }

      if (savedItem) {
        setSelected(savedItem.documentId ?? String(savedItem.id));
        setForm((old) => ({ ...old, documentId: savedItem.documentId, id: savedItem.id, publishedAt: savedItem.publishedAt ?? (publish ? new Date().toISOString() : null) }));
      }
      const successMessage = publish
        ? wasAlreadyPublished
          ? { title: 'Editado e republicado com sucesso!', message: 'Todas as alterações, incluindo os cards e as imagens, foram salvas e publicadas novamente.' }
          : { title: 'Publicado com sucesso!', message: 'As alterações foram salvas na coleção e a landing page foi publicada.' }
        : { title: 'Salvo com sucesso!', message: 'O rascunho foi salvo na coleção. O subdomínio será configurado somente quando você publicar.' };
      await loadItems();
      setView('list');
      setSuccessModal(successMessage);
      toggleNotification({ type: 'success', message: successMessage.title });
    } catch (e: any) {
      // Não excluir o subdomínio recém-criado por causa de uma falha posterior
      // na interface/listagem. A landing page já pode estar publicada no Strapi.
      const message = e?.response?.data?.error || e?.response?.data?.message || e?.message || 'Erro desconhecido.';
      setError(`Não foi possível concluir a publicação: ${message}`);
      // Atualiza a listagem para refletir o rascunho persistido, caso a falha tenha ocorrido após salvar.
      await loadItems();
      toggleNotification({ type: 'warning', message: 'A publicação não foi concluída. Confira a mensagem; as alterações podem ter sido salvas como rascunho.' });
    } finally {
      setSaving(false);
    }
  };

  const ensureLandingFolder = async () => {
    if (folderId) return folderId;
    const rawFolderName = String(form.nomeEmpreendimento ?? '').trim();
    if (!rawFolderName) {
      throw new Error('Preencha primeiro o Nome do empreendimento para que as imagens sejam salvas na pasta correta.');
    }
    const folderName = rawFolderName.replace(/[\\/:*?"<>|]/g, '-').slice(0, 100);
    const response = await get(`/upload/folders?filters[name][$eq]=${encodeURIComponent(folderName)}&pagination[pageSize]=100`);
    const existing = response.data?.data?.find((folder: any) => folder.name === folderName);
    if (existing?.id) { setFolderId(existing.id); return existing.id; }
    const created = await post('/upload/folders', { name: folderName });
    const id = created.data?.data?.id ?? created.data?.id;
    if (!id) throw new Error('Não foi possível criar a pasta de mídia da landing page.');
    setFolderId(id);
    return id;
  };

  const uploadImage = async (file: File, onChange: (value: MediaValue) => void) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Selecione um arquivo de imagem.'); return; }
    setUploading(true); setError('');
    try {
      const folder = await ensureLandingFolder();
      const body = new FormData();
      body.append('files', file);
      body.append('fileInfo', JSON.stringify({ name: file.name, folder }));
      const response = await post('/upload', body);
      const uploaded = Array.isArray(response.data) ? response.data[0] : response.data?.data?.[0];
      if (!uploaded?.id) throw new Error('O Strapi não retornou o arquivo enviado.');
      if (uploaded.url) {
        const url = /^https?:\/\//i.test(uploaded.url) ? uploaded.url : `${window.location.origin}${uploaded.url.startsWith('/') ? '' : '/'}${uploaded.url}`;
        setMediaUrls((old) => ({ ...old, [uploaded.id]: url }));
      }
      onChange(uploaded.id);
      toggleNotification({ type: 'success', message: `Imagem enviada para a pasta ${form.nomeEmpreendimento}.` });
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || e?.message || 'Não foi possível enviar a imagem. Verifique as permissões de mídia do painel.');
    } finally { setUploading(false); }
  };

  const mediaField = (label: string, value: MediaValue, onChange: (value: MediaValue) => void, hint: string) => (
    <Field.Root>
      <Field.Label>{label}</Field.Label>
      <input className="lp-input" type="file" accept="image/*" disabled={uploading || !String(form.nomeEmpreendimento ?? '').trim()} onChange={(e: any) => { const file = e.target.files?.[0]; if (file) uploadImage(file, onChange); e.target.value = ''; }} />
      {value !== '' && mediaUrls[Number(value)] && <div className="lp-media-preview"><img src={mediaUrls[Number(value)]} alt={label} /><span>Imagem atual</span></div>}
      {value !== '' && <Field.Hint>{mediaUrls[Number(value)] ? `Arquivo associado (ID ${value}). Selecione outro arquivo para substituir.` : `Arquivo associado (ID ${value}); carregando prévia…`}</Field.Hint>}
      <Field.Hint>{hint}</Field.Hint>
    </Field.Root>
  );

  const renderCards = (section: 'cardsConteudo1', title: string) => (
    <Box background="neutral0" borderColor="neutral200" borderWidth="1px" hasRadius padding={5} marginBottom={4}>
      <Flex justifyContent="space-between" alignItems="center" marginBottom={4}>
        <Typography variant="delta">{title}</Typography>
        <Button startIcon={<Plus />} onClick={() => { const nextIndex = form[section].length; update(section, [...form[section], emptyCard()]); setExpandedCardIndex(nextIndex); }} variant="secondary">Adicionar card</Button>
      </Flex>
      {form[section].length === 0 && <Typography textColor="neutral600">Nenhum card adicionado.</Typography>}
      {form[section].map((card, index) => {
        const collapsible = form[section].length > 1;
        const expanded = !collapsible || expandedCardIndex === index;
        const cardTitle = String(card.titulo || '').trim() || `Card ${index + 1}`;
        const cardActions = (
          <Flex gap={2}>
            <Button size="S" variant="tertiary" disabled={index === 0} onClick={(e: any) => { e.stopPropagation(); moveCard(section, index, -1); if (expandedCardIndex === index) setExpandedCardIndex(index - 1); else if (expandedCardIndex === index - 1) setExpandedCardIndex(index); }}>↑</Button>
            <Button size="S" variant="tertiary" disabled={index === form[section].length - 1} onClick={(e: any) => { e.stopPropagation(); moveCard(section, index, 1); if (expandedCardIndex === index) setExpandedCardIndex(index + 1); else if (expandedCardIndex === index + 1) setExpandedCardIndex(index); }}>↓</Button>
            <Button size="S" variant="danger-light" startIcon={<Trash />} onClick={(e: any) => { e.stopPropagation(); update(section, form[section].filter((_, i) => i !== index)); setExpandedCardIndex((current) => current === index ? (form[section].length > 1 ? Math.max(0, index - 1) : null) : current !== null && current > index ? current - 1 : current); }}>Remover</Button>
          </Flex>
        );
        return (
          <div className={`lp-card-accordion ${expanded ? 'is-expanded' : ''}`} key={`${section}-${card.id ?? index}`}>
            {collapsible ? (
              <div className="lp-card-accordion-header">
                <button type="button" className="lp-card-accordion-trigger" aria-expanded={expanded} onClick={() => setExpandedCardIndex(expanded ? null : index)}>
                  <span className={`lp-card-accordion-chevron ${expanded ? 'is-open' : ''}`}>⌄</span>
                  <span className="lp-card-accordion-title">{cardTitle}</span>
                  <span className="lp-card-accordion-number">{`Item ${index + 1}`}</span>
                </button>
                <div className="lp-card-accordion-actions">{cardActions}</div>
              </div>
            ) : (
              <div className="lp-card-accordion-single-header">
                <strong>{cardTitle}</strong>
                <div className="lp-card-accordion-actions">{cardActions}</div>
              </div>
            )}
            {expanded && (
              <div className="lp-card-accordion-content">
                <Grid.Root gap={4}>
                  <Grid.Item col={6}><Field.Root><Field.Label>Título</Field.Label><TextInput value={card.titulo} onChange={(e: any) => updateCard(section, index, 'titulo', e.target.value)} /></Field.Root></Grid.Item>
                  <Grid.Item col={6}>{mediaField('Imagem do card', card.imagem, (v) => updateCard(section, index, 'imagem', v), 'Envie a imagem deste card.')}</Grid.Item>
                  <Grid.Item col={8}><Field.Root><Field.Label>Descrição</Field.Label><Textarea value={card.descricao} onChange={(e: any) => updateCard(section, index, 'descricao', e.target.value)} /></Field.Root></Grid.Item>
                  <Grid.Item col={4}><Field.Root><Field.Label>Preço</Field.Label><TextInput type="number" min={0} step="0.01" value={card.preco} onChange={(e: any) => updateCard(section, index, 'preco', e.target.value)} placeholder="0,00" /></Field.Root></Grid.Item>
                </Grid.Root>
              </div>
            )}
          </div>
        );
      })}
    </Box>
  );

  const duplicateItem = async (item: any) => {
    const a = item.attributes ?? item;
    const id = item.documentId ?? String(item.id);
    const name = a.nomeEmpreendimento || a.subdominio || 'esta landing page';
    setOpenActionMenu(null);
    if (!window.confirm(`Deseja duplicar "${name}"? Será criada uma cópia independente como rascunho. A página original continuará publicada e nenhum subdomínio será criado na Hostinger até você publicar a cópia.`)) return;

    setLoading(true);
    setError('');
    try {
      await post(`${API}/${encodeURIComponent(id)}/duplicate`, {});
      await loadItems();
      toggleNotification({
        type: 'success',
        message: 'Cópia criada como rascunho. Abra a cópia, altere o Tipo de template para Template 2 e publique quando estiver pronta.',
      });
    } catch (e: any) {
      const message = e?.response?.data?.error || e?.response?.data?.message || e?.message || 'Erro desconhecido.';
      setError(`Não foi possível duplicar a landing page: ${message}`);
      toggleNotification({ type: 'warning', message: `Falha ao duplicar a landing page: ${message}` });
    } finally {
      setLoading(false);
    }
  };

  const deleteItem = async (item: any) => {
    const a = item.attributes ?? item;
    const id = item.documentId ?? String(item.id);
    const subdomain = String(a.subdominio ?? '').trim();
    const name = a.nomeEmpreendimento || subdomain || 'esta landing page';
    if (!window.confirm(`Deseja excluir "${name}"? Essa ação também tentará excluir o subdomínio ${subdomain ? `${subdomain}.tudosobreap.com.br` : 'associado'} na Hostinger.`)) return;
    setLoading(true);
    setError('');
    try {
      // Exclua primeiro o documento do Strapi. Uma falha na Hostinger não deve
      // impedir a remoção da landing page da coleção e da listagem.
      await del(`${API}/${encodeURIComponent(id)}`);
      setItems((current) => current.filter((entry) => {
        const entryId = entry.documentId ?? String(entry.id);
        return String(entryId) !== String(id);
      }));

      let hostingerWarning = '';
      if (subdomain) {
        try {
          await del(`/landing-pages/hostinger/subdomains/${encodeURIComponent(subdomain)}`);
        } catch (hostingerError: any) {
          const status = hostingerError?.response?.status;
          const message = hostingerError?.response?.data?.error || hostingerError?.response?.data?.message || hostingerError?.message || '';
          // O registro já foi excluído. Informe separadamente se a limpeza do
          // subdomínio falhou, sem restaurar nem manter a landing page na lista.
          hostingerWarning = status === 404
            ? ' A landing page foi excluída, mas o subdomínio não foi encontrado na Hostinger.'
            : ` A landing page foi excluída, mas não foi possível remover o subdomínio na Hostinger${message ? `: ${message}` : '.'}`;
        }
      }

      toggleNotification({
        type: hostingerWarning ? 'warning' : 'success',
        message: hostingerWarning ? `Landing page excluída.${hostingerWarning}` : 'Landing page excluída com sucesso.',
      });
      await loadItems();
    } catch (e: any) {
      const message = e?.response?.data?.error || e?.response?.data?.message || e?.message || 'Erro desconhecido.';
      setError(`Não foi possível excluir a landing page: ${message}`);
      toggleNotification({ type: 'warning', message: `Falha ao excluir a landing page: ${message}` });
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const a = item.attributes ?? item;
    const q = listSearch.trim().toLowerCase();
    return !q || [a.nomeEmpreendimento, a.subdominio, a.tipoTemplate].some((v) => String(v ?? '').toLowerCase().includes(q));
  });

  const visualizeItem = (item: any) => {
    const a = item.attributes ?? item;
    const subdomain = String(a.subdominio ?? '').trim().toLowerCase();
    if (!subdomain) {
      toggleNotification({ type: 'warning', message: 'Esta landing page ainda não possui subdomínio configurado.' });
      return;
    }
    const url = `https://${subdomain}.tudosobreap.com.br/`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (view === 'list') {
    const publishedCount = items.filter((item) => Boolean((item.attributes ?? item).publishedAt)).length;
    const draftCount = Math.max(0, items.length - publishedCount);
    const formatUpdatedAt = (value: any) => {
      if (!value) return 'Data não disponível';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return 'Data não disponível';
      return date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
    };
    const getCoverUrl = (value: any) => {
      const media = value?.data ?? value;
      const url = media?.url;
      if (!url) return '';
      return /^https?:\/\//i.test(url) ? url : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
    };
    return (
      <Main>
        {successModal && (
          <div className="lp-modal-backdrop" role="presentation">
            <div className="lp-success-modal" role="dialog" aria-modal="true" aria-labelledby="lp-success-title">
              <div className="lp-success-icon" aria-hidden="true">✓</div>
              <h2 id="lp-success-title">{successModal.title}</h2>
              <p>{successModal.message}</p>
              <button className="lp-button lp-primary" onClick={() => setSuccessModal(null)}>Entendi</button>
            </div>
          </div>
        )}
        <section className="lp-dashboard">
          <div className="lp-dashboard-topline"><div className="lp-breadcrumb"><span>Painel</span><span className="lp-breadcrumb-chevron">›</span><strong>Landing Pages</strong></div><div className="lp-admin-label"><span className="lp-admin-avatar">AD</span><span>Administrador</span><span className="lp-admin-chevron">⌄</span></div></div>
          <div className="lp-dashboard-heading"><div><h1>Landing Pages</h1><p>Gerencie suas páginas de campanha de forma simples e eficiente.</p></div><button className="lp-new-button" onClick={newItem}><span aria-hidden="true">＋</span> Nova Landing Page</button></div>
          <div className="lp-stats-grid">
            <div className="lp-stat-card lp-stat-purple"><span className="lp-stat-icon" aria-hidden="true">▣</span><div><strong>{items.length}</strong><span>Landing Pages</span></div><span className="lp-stat-wave" /></div>
            <div className="lp-stat-card lp-stat-green"><span className="lp-stat-icon" aria-hidden="true">✓</span><div><strong>{publishedCount}</strong><span>Publicadas</span></div><span className="lp-stat-wave" /></div>
            <div className="lp-stat-card lp-stat-orange"><span className="lp-stat-icon" aria-hidden="true">◷</span><div><strong>{draftCount}</strong><span>Rascunhos</span></div><span className="lp-stat-wave" /></div>
          </div>
          <div className="lp-search-row"><label className="lp-search-box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input value={listSearch} onChange={(e: any) => setListSearch(e.target.value)} placeholder="Buscar por empreendimento..." aria-label="Buscar por empreendimento" /></label><button className="lp-refresh-button" onClick={loadItems} disabled={loading} title="Atualizar listagem" aria-label="Atualizar listagem">{loading ? 'Atualizando…' : '↻'}</button></div>
          {error && <div className="lp-list-error">{error}</div>}
          {loading ? <div className="lp-empty">Carregando landing pages…</div> : filteredItems.length === 0 ? (
            <div className="lp-empty lp-dashboard-empty"><div className="lp-empty-icon">▤</div><h3>{listSearch ? 'Nenhum resultado encontrado' : 'Nenhuma landing page cadastrada'}</h3><p>{listSearch ? 'Tente buscar por outro nome ou subdomínio.' : 'Crie sua primeira landing page para começar.'}</p>{!listSearch && <Button onClick={newItem}>＋ Criar landing page</Button>}</div>
          ) : (
            <div className="lp-record-list">
              {filteredItems.map((item) => {
                const a = item.attributes ?? item;
                const id = item.documentId ?? String(item.id);
                const published = Boolean(a.publishedAt);
                const coverUrl = getCoverUrl(a.imagemTopo);
                return <article className="lp-record-card" key={id}>
                  <div className="lp-record-identity"><div className="lp-record-thumb">{coverUrl ? <img src={coverUrl} alt={`Imagem de ${a.nomeEmpreendimento || 'landing page'}`} /> : <span aria-hidden="true">▧</span>}</div><div className="lp-record-name"><strong>{a.nomeEmpreendimento || 'Sem nome'}</strong><span>{a.subdominio || 'Subdomínio não definido'}</span></div></div>
                  <div className="lp-record-status"><span className={`lp-status-pill ${published ? 'is-published' : 'is-draft'}`}><i />{published ? 'Publicado' : 'Rascunho'}</span><span className="lp-updated-label">Atualizado em:</span><time>{formatUpdatedAt(a.updatedAt)}</time></div>
                  <div className="lp-record-actions"><button className="lp-view-button" onClick={() => visualizeItem(item)} disabled={!a.subdominio}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Visualizar</button><button className="lp-edit-button" onClick={() => editItem(item)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>Editar</button><div className="lp-more-wrap"><button className="lp-more-button" onClick={() => setOpenActionMenu(openActionMenu === id ? null : id)} aria-label={`Mais ações para ${a.nomeEmpreendimento || 'landing page'}`} aria-expanded={openActionMenu === id}>⋮</button>{openActionMenu === id && <><button className="lp-menu-dismiss" aria-label="Fechar menu" onClick={() => setOpenActionMenu(null)} /><div className="lp-action-menu"><button className="lp-duplicate-action" onClick={() => duplicateItem(item)}>Duplicar landing page</button><button onClick={() => { setOpenActionMenu(null); deleteItem(item); }}>Excluir landing page</button></div></>}</div></div>
                </article>;
              })}
            </div>
          )}
          <div className="lp-list-footer lp-dashboard-footer">{filteredItems.length} {filteredItems.length === 1 ? 'landing page' : 'landing pages'}{listSearch ? ' encontradas' : ' cadastradas'}</div>
        </section>
      </Main>
    );
  }

  const selectedAmenities = ([
    ['infraPiscina', 'Piscina'], ['infraAcademia', 'Academia'], ['infraSalaoFestas', 'Salão de festas'],
    ['infraChurrasqueira', 'Churrasqueira'], ['infraPlayground', 'Playground'], ['infraSalaoJogos', 'Salão de jogos'],
    ['infraCoworking', 'Coworking'], ['infraPetPlace', 'Pet place'], ['infraJardim', 'Jardim'], ['infraPortaria24h', 'Portaria 24h'],
  ] as const).filter(([key]) => Boolean(form[key])).map(([, label]) => label);
  const heroPreviewUrl = form.imagemTopo !== '' ? mediaUrls[Number(form.imagemTopo)] : '';
  const previewTitle = form.tituloTopo || 'Seu título aqui';
  const previewSubtitle = form.subTituloTopo || 'Seu subtítulo aqui';
  const openPreview = () => {
    const current = items.find((item) => (item.documentId ?? String(item.id)) === selected);
    if (current) visualizeItem(current);
    else toggleNotification({ type: 'info', message: 'Salve e publique a landing page para visualizar o endereço definitivo.' });
  };

  return (
    <Main>
      <div className="lp-create-page">
        <div className="lp-create-topline">
          <div className="lp-create-breadcrumb"><span>Painel</span><b>›</b><span onClick={() => { setView('list'); setError(''); }}>Landing Pages</span><b>›</b><strong>{selected ? 'Editar Landing Page' : 'Nova Landing Page'}</strong></div>
          <div className="lp-admin-label"><span className="lp-admin-avatar">AD</span><span>Administrador</span><span className="lp-admin-chevron">⌄</span></div>
        </div>
        <div className="lp-create-heading">
          <div className="lp-create-title-wrap"><button className="lp-back-circle" onClick={() => { setView('list'); setError(''); }} aria-label="Voltar">←</button><div><h1>{selected ? 'Editar Landing Page' : 'Nova Landing Page'}</h1><p>Crie uma página exclusiva para seu empreendimento</p></div></div>
          <div className="lp-create-heading-actions"><button className="lp-create-cancel" onClick={() => { setView('list'); setError(''); }}>× <span>Cancelar</span></button><button className="lp-create-save" disabled={saving} onClick={() => save(false)}><span>▣</span> Salvar Página</button></div>
        </div>
        {error && <div className="lp-create-error">{error}</div>}
        {uploading && <div className="lp-create-info">Enviando imagem para a pasta da landing page…</div>}
        <div className="lp-create-layout">
          <section className="lp-create-editor">
            <nav className="lp-create-tabs" aria-label="Seções da landing page">
              <button className={activeFormTab === 'general' ? 'is-active' : ''} onClick={() => setActiveFormTab('general')}><span>▣</span> Informações Gerais</button>
              <button className={activeFormTab === 'content' ? 'is-active' : ''} onClick={() => setActiveFormTab('content')}><span>▧</span> Conteúdo</button>
              <button className={activeFormTab === 'gallery' ? 'is-active' : ''} onClick={() => setActiveFormTab('gallery')}><span>▦</span> Galeria</button>
              <button className={activeFormTab === 'infrastructure' ? 'is-active' : ''} onClick={() => setActiveFormTab('infrastructure')}><span>☆</span> Infraestrutura</button>
            </nav>
            <div className="lp-create-tab-content">
              {activeFormTab === 'general' && <>
                <div className="lp-create-section-title"><span>▦</span><h2>Identificação</h2></div>
                <Grid.Root gap={4} marginBottom={5}>
                  <Grid.Item col={6}><Field.Root><Field.Label>Nome do Empreendimento *</Field.Label><TextInput value={form.nomeEmpreendimento} onChange={(e: any) => update('nomeEmpreendimento', e.target.value)} placeholder="Ex: Residencial Vista Verde" /></Field.Root></Grid.Item>
                  <Grid.Item col={6}><Field.Root><Field.Label>Subdomínio *</Field.Label><div className="lp-domain-input"><span>https://</span><TextInput value={form.subdominio} onChange={(e: any) => update('subdominio', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="ex: vista-verde" /><span>.tudosobreap.com.br</span></div></Field.Root></Grid.Item>
                  <Grid.Item col={6}><Field.Root><Field.Label>Tipo de template *</Field.Label><SingleSelect value={form.tipoTemplate} onChange={(v: any) => update('tipoTemplate', v)}><SingleSelectOption value="template-1">Template 1</SingleSelectOption><SingleSelectOption value="template-2">Template 2</SingleSelectOption></SingleSelect></Field.Root></Grid.Item>
                  <Grid.Item col={6}><Field.Root><Field.Label>Telefone de contato</Field.Label><TextInput value={form.telefoneContato} onChange={(e: any) => update('telefoneContato', e.target.value)} placeholder="(11) 00000-0000" /></Field.Root></Grid.Item>
                  <Grid.Item col={12}><Field.Root><Field.Label>Endereço</Field.Label><TextInput value={form.endereco} onChange={(e: any) => update('endereco', e.target.value)} placeholder="Rua, número, bairro, cidade - UF" /><Field.Hint>Será utilizado para localizar o empreendimento no mapa do site.</Field.Hint></Field.Root></Grid.Item>
                </Grid.Root>
                <div className="lp-create-section-title"><span>▧</span><div><h2>Imagem de Topo</h2><p>Escolha uma imagem de destaque para sua landing page.</p></div></div>
                <div className="lp-create-upload-layout"><div className="lp-create-upload-box"><div>▱</div><strong>Selecione a imagem de destaque</strong><span>Envie uma imagem para o banner principal</span>{mediaField('Imagem de Topo', form.imagemTopo, (v) => update('imagemTopo', v), 'Formatos de imagem aceitos: JPG, PNG ou WebP.')}</div>{heroPreviewUrl ? <img className="lp-create-upload-preview" src={heroPreviewUrl} alt="Prévia da imagem de topo" /> : <div className="lp-create-upload-placeholder">A prévia da imagem aparecerá aqui</div>}</div>
                <div className="lp-create-section-title"><span>✎</span><h2>Título e Descrição</h2></div>
                <Grid.Root gap={4}>
                  <Grid.Item col={6}><Field.Root><Field.Label>Título do Topo</Field.Label><TextInput value={form.tituloTopo} onChange={(e: any) => update('tituloTopo', e.target.value)} placeholder="Ex: Viva o melhor da vida" /></Field.Root></Grid.Item>
                  <Grid.Item col={6}><Field.Root><Field.Label>Subtítulo do Topo</Field.Label><TextInput value={form.subTituloTopo} onChange={(e: any) => update('subTituloTopo', e.target.value)} placeholder="Ex: Conforto, lazer e sofisticação" /></Field.Root></Grid.Item>
                  <Grid.Item col={12}><Field.Root><Field.Label>Descrição do Topo</Field.Label><Textarea value={form.descricaoTopo} onChange={(e: any) => update('descricaoTopo', e.target.value)} placeholder="Conte um pouco sobre seu empreendimento..." /></Field.Root></Grid.Item>
                </Grid.Root>
              </>}
              {activeFormTab === 'content' && <>
                <div className="lp-create-section-title"><span>▤</span><div><h2>Conteúdo da Página</h2><p>Organize os textos e cards que apresentam o empreendimento.</p></div></div>
                <Field.Root><Field.Label>Título da seção</Field.Label><TextInput value={form.tituloConteudo1} onChange={(e: any) => update('tituloConteudo1', e.target.value)} placeholder="Ex: Conheça o empreendimento" /></Field.Root>
                {renderCards('cardsConteudo1', 'Cards do Conteúdo')}
              </>}
              {activeFormTab === 'gallery' && <>
                <div className="lp-create-section-title"><span>▦</span><div><h2>Galeria de Imagens</h2><p>Adicione e organize as imagens que serão exibidas na galeria.</p></div></div>
                <div className="lp-create-gallery-toolbar"><div><strong>{form.imagensGaleria.length} {form.imagensGaleria.length === 1 ? 'imagem adicionada' : 'imagens adicionadas'}</strong><p>A ordem abaixo será mantida na página publicada.</p></div><Button startIcon={<Plus />} variant="secondary" onClick={() => update('imagensGaleria', [...form.imagensGaleria, 0])}>Adicionar imagem</Button></div>
                {form.imagensGaleria.length === 0 && <div className="lp-create-empty"><span>▧</span><strong>Nenhuma imagem adicionada</strong><p>Comece adicionando imagens à galeria do empreendimento.</p></div>}
                {form.imagensGaleria.map((id, index) => <div className="lp-create-gallery-item" key={`gallery-${index}`}><div className="lp-create-gallery-number">{index + 1}</div><div className="lp-create-gallery-thumb">{id && mediaUrls[Number(id)] ? <img src={mediaUrls[Number(id)]} alt={`Miniatura da imagem ${index + 1}`} /> : <span aria-label="Prévia indisponível">▧</span>}</div><div className="lp-create-gallery-field"><Field.Root><Field.Label>Imagem {index + 1}</Field.Label><input className="lp-input" type="file" accept="image/*" disabled={uploading} onChange={(e: any) => { const file = e.target.files?.[0]; if (file) uploadImage(file, (v) => update('imagensGaleria', form.imagensGaleria.map((old, i) => i === index ? Number(v) : old))); e.target.value = ''; }} />{id ? <small className="lp-hint">Imagem enviada (ID interno {id}).</small> : <small className="lp-hint">Selecione uma imagem para visualizar a miniatura.</small>}</Field.Root></div><div className="lp-create-gallery-actions"><Button variant="tertiary" disabled={index === 0} onClick={() => { const next = [...form.imagensGaleria]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; update('imagensGaleria', next); }}>↑</Button><Button variant="tertiary" disabled={index === form.imagensGaleria.length - 1} onClick={() => { const next = [...form.imagensGaleria]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; update('imagensGaleria', next); }}>↓</Button><Button variant="danger-light" onClick={() => update('imagensGaleria', form.imagensGaleria.filter((_, i) => i !== index))}>Remover</Button></div></div>)}
              </>}
              {activeFormTab === 'infrastructure' && <>
                <div className="lp-create-section-title"><span>☆</span><div><h2>Infraestrutura e Lazer</h2><p>Informe os diferenciais disponíveis no empreendimento.</p></div></div>
                <Grid.Root gap={4}>
                  <Grid.Item col={6}><Field.Root><Field.Label>Subtítulo</Field.Label><TextInput value={form.infraestruturaSubtitulo} onChange={(e: any) => update('infraestruturaSubtitulo', e.target.value)} placeholder="Ex.: Infraestrutura completa" /></Field.Root></Grid.Item>
                  <Grid.Item col={6}><Field.Root><Field.Label>Título</Field.Label><TextInput value={form.infraestruturaTitulo} onChange={(e: any) => update('infraestruturaTitulo', e.target.value)} /></Field.Root></Grid.Item>
                  <Grid.Item col={12}><Field.Root><Field.Label>Descrição</Field.Label><Textarea value={form.infraestruturaDescricao} onChange={(e: any) => update('infraestruturaDescricao', e.target.value)} /></Field.Root></Grid.Item>
                </Grid.Root>
                <div className="lp-create-amenities-heading">Selecione os itens de infraestrutura disponíveis no empreendimento</div>
                <div className="lp-infra-grid">{([
                  ['infraPiscina', 'Piscina adulto e infantil'], ['infraAcademia', 'Academia'], ['infraSalaoFestas', 'Salão de festas'], ['infraChurrasqueira', 'Churrasqueira'], ['infraPlayground', 'Playground'], ['infraSalaoJogos', 'Salão de jogos'], ['infraCoworking', 'Coworking'], ['infraPetPlace', 'Pet place'], ['infraJardim', 'Jardim e áreas verdes'], ['infraPortaria24h', 'Portaria 24 horas'],
                ] as const).map(([key, label]) => <label className="lp-infra-checkbox" key={key}><input type="checkbox" checked={Boolean(form[key])} onChange={(e) => update(key, e.target.checked)} /><span>{label}</span></label>)}</div>
              </>}
            </div>
          </section>
          <aside className="lp-create-summary">
            <div className="lp-create-summary-title"><span>◉</span><h2>Resumo da Página</h2></div>
            <div className="lp-create-live-preview">
              {heroPreviewUrl ? <img src={heroPreviewUrl} alt="Imagem do empreendimento" /> : <div className="lp-create-preview-placeholder">A imagem do empreendimento aparecerá aqui</div>}
              <div className="lp-create-preview-overlay"><strong>{previewTitle}</strong><span>{previewSubtitle}</span></div>
            </div>
            <div className="lp-create-preview-amenities">{selectedAmenities.length ? selectedAmenities.slice(0, 3).map((label) => <span key={label}>✦ {label}</span>) : <span>✦ Adicione itens de infraestrutura</span>}</div>
            <div className="lp-create-domain-summary"><span>◎</span><div><small>Subdomínio</small><strong>{form.subdominio ? `https://${form.subdominio}.tudosobreap.com.br` : 'https://seuempreendimento.tudosobreap.com.br'}</strong></div></div>
            <div className="lp-create-publish-summary"><span className={`lp-create-status-dot ${form.publishedAt ? 'is-published' : ''}`}></span><div><strong>Status da Página</strong><small>{form.publishedAt ? 'Esta página está publicada.' : 'A página será publicada quando você selecionar Publicar.'}</small></div><span className={`lp-create-status-label ${form.publishedAt ? 'is-published' : ''}`}>{form.publishedAt ? 'Publicada' : 'Rascunho'}</span></div>
            <div className="lp-create-summary-note">ⓘ Após salvar, você poderá continuar editando o conteúdo e publicar quando estiver tudo pronto.</div>
          </aside>
        </div>
        <div className="lp-create-bottom-bar"><button className="lp-create-preview-button" onClick={openPreview}>◉ <span>Visualizar</span></button><div className="lp-create-bottom-actions"><button className="lp-create-draft-button" disabled={saving} onClick={() => save(false)}>Salvar rascunho</button><button className="lp-create-publish-button" disabled={saving} onClick={() => save(true)}>{saving ? 'Salvando…' : '▣ Salvar e Publicar'}</button></div></div>
      </div>
    </Main>
  );
};

export default LandingPages;
