import { useRef, useState } from 'react'
import {
  BookOpen, ChartNoAxesCombined, ClipboardList, Database, Ellipsis, FlaskConical, History, House,
  Layers3, LibraryBig, Network, PanelLeftClose, PanelLeftOpen, ShieldCheck, X, ChevronDown,
} from 'lucide-react'

const investigation = [
  { id: 'painel', label: 'Visão geral', mobile: 'Início', icon: House },
  { id: 'avaliacoes-modulares', label: 'Avaliações modulares', mobile: 'Investigar', icon: ClipboardList },
  { id: 'atlas', label: 'Human Identity Atlas', mobile: 'Atlas', icon: Network },
  { id: 'historico', label: 'Histórico e acompanhamento', mobile: 'Histórico', icon: History },
] as const

const activities = [
  { id: 'pesquisa-pessoal', label: 'Pesquisa pessoal', icon: BookOpen },
  { id: 'biblioteca', label: 'Biblioteca de atividades', icon: LibraryBig },
  { id: 'analise', label: 'Análise', icon: ChartNoAxesCombined },
] as const

const advanced = [
  { title: 'Métodos e instrumentos', pages: [
    { id: 'laboratorio', label: 'Laboratório', icon: FlaskConical },
    { id: 'modelos', label: 'Comparação de modelos', icon: ChartNoAxesCombined },
    { id: 'planejamento', label: 'Planejamento adaptativo', icon: Layers3 },
    { id: 'catalogo', label: 'Registro de instrumentos', icon: ClipboardList },
    { id: 'matriz-unificada', label: 'Matriz unificada', icon: Layers3 },
    { id: 'academy', label: 'HIRS Academy', icon: BookOpen },
  ] },
  { title: 'Dados e segurança', pages: [
    { id: 'dados-digitais', label: 'Observações digitais', icon: Database },
    { id: 'privacidade', label: 'Privacidade', icon: ShieldCheck },
  ] },
] as const

const navigation = [...investigation, ...activities, ...advanced.flatMap(({ pages }) => [...pages])]
type Destination = typeof navigation[number]
type Page = Destination['id']

export function currentPage(route: string): Page {
  const path = route.split('?')[0].slice(1)
  return navigation.find(({ id }) => id === path)?.id ?? 'painel'
}

function NavigationLinks({ items, page, collapsed, select }: {
  items: readonly Destination[]; page: Page; collapsed?: boolean; select?: () => void
}) {
  return <div className="navigation-links">{items.map(({ id, label, icon: Icon }) =>
    <a key={id} href={'#' + id} aria-label={label} title={collapsed ? label : undefined}
      aria-current={id === page ? 'page' : undefined} onClick={select}>
      <Icon aria-hidden="true" size={19} /><span>{label}</span>
    </a>)}</div>
}

function NavigationGroup({ title, items, page, collapsed, select, collapsible = false }: {
  title: string; items: readonly Destination[]; page: Page; collapsed?: boolean; select?: () => void
  collapsible?: boolean
}) {
  // Os grupos começam abertos para manter todos os destinos alcançáveis por teclado e pelos testes.
  const [open, setOpen] = useState(true)
  const holdsCurrent = items.some(({ id }) => id === page)
  if (!collapsible) {
    return <div className="navigation-group" role="group" aria-label={title}>
      <p aria-hidden="true">{title}</p>
      <NavigationLinks items={items} page={page} collapsed={collapsed} select={select} />
    </div>
  }
  if (collapsed) {
    return <div className="navigation-group" role="group" aria-label={title}>
      <NavigationLinks items={items} page={page} collapsed select={select} />
    </div>
  }
  // O grupo da página atual permanece visível mesmo depois de ser recolhido.
  const expanded = open || holdsCurrent
  return <div className="navigation-group" role="group" aria-label={title}>
    <button type="button" className="group-toggle" onClick={() => setOpen(!expanded)} aria-expanded={expanded}>
      <span>{title}</span>
      <ChevronDown size={16} className={expanded ? 'open' : ''} aria-hidden="true" />
    </button>
    {expanded && <NavigationLinks items={items} page={page} select={select} />}
  </div>
}

export function DesktopNavigation({ page, collapsed, onToggle }: {
  page: Page; collapsed: boolean; onToggle: () => void
}) {
  return <aside className="sidebar">
    <div className="sidebar-heading">
      <a className="brand" href="#painel" aria-label="HIRS Ultra · Visão geral">
        <span className="brand-icon"><Network aria-hidden="true" size={22} /></span>
        <span className="brand-name">HIRS <strong>Ultra</strong></span>
      </a>
      <button className="nav-icon-button" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        aria-expanded={!collapsed} aria-controls="menu-lateral" onClick={onToggle}>
        {collapsed ? <PanelLeftOpen aria-hidden="true" size={19} /> : <PanelLeftClose aria-hidden="true" size={19} />}
      </button>
    </div>
    <nav id="menu-lateral" aria-label="Navegação principal">
      <NavigationGroup title="Minha investigação" items={[...investigation, ...activities]} page={page} collapsed={collapsed} collapsible />
      {advanced.map(({ title, pages }) => <NavigationGroup key={title} title={title} items={pages} page={page} collapsed={collapsed} collapsible />)}
    </nav>
  </aside>
}

export function MobileNavigation({ page }: { page: Page }) {
  const menu = useRef<HTMLDialogElement>(null)
  const [expanded, setExpanded] = useState(false)

  function openMenu() {
    menu.current?.showModal()
    setExpanded(true)
  }

  function closeMenu() {
    menu.current?.close()
  }

  return <>
    <nav className="mobile-nav" aria-label="Navegação móvel">
      {investigation.map(({ id, mobile, icon: Icon }) =>
        <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>
          <Icon aria-hidden="true" size={20} /><span>{mobile}</span>
        </a>)}
      <button className="mobile-more" onClick={openMenu} aria-expanded={expanded} aria-haspopup="dialog"
        aria-controls="mais-areas" data-current={!investigation.some(({ id }) => id === page) || undefined}>
        <Ellipsis aria-hidden="true" size={20} /><span>Mais</span>
      </button>
    </nav>
    <dialog ref={menu} id="mais-areas" className="mobile-menu" aria-labelledby="mais-title"
      onClose={() => setExpanded(false)}>
      <div className="mobile-menu-heading">
        <h2 id="mais-title">Mais áreas</h2>
        <button autoFocus className="nav-icon-button" onClick={closeMenu} aria-label="Fechar menu">
          <X aria-hidden="true" size={21} />
        </button>
      </div>
      <nav aria-label="Mais áreas">
        <NavigationGroup title="Registros e atividades" items={activities} page={page} select={closeMenu} />
        {advanced.map(({ title, pages }) => <NavigationGroup key={title} title={title} items={pages} page={page} select={closeMenu} />)}
      </nav>
    </dialog>
  </>
}
