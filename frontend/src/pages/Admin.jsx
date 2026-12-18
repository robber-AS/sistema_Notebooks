import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../api';
import ConfirmModal from '../components/ConfirmModal';
import ThemeToggle from '../components/ThemeToggle';
import LimpezaTesteModal from '../components/LimpezaTesteModal';
import { BarsIcon, DashboardIcon, FileIcon, LaptopIcon, LogoutIcon, MenuIcon, PackageIcon, ReturnIcon, UserIcon, UsersIcon } from '../components/Icons';
import Dashboard from '../sections/Dashboard';
import Notebooks from '../sections/Notebooks';
import Teachers from '../sections/Teachers';
import Loans from '../sections/Loans';
import Returns from '../sections/Returns';
import Reports from '../sections/Reports';
import Items from '../sections/Items';
import ItemLoans from '../sections/ItemLoans';

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', title: 'Dashboard', Icon: DashboardIcon },
  { id: 'notebooks', label: 'Notebooks', title: 'Gerenciar Notebooks', Icon: LaptopIcon },
  { id: 'teachers', label: 'Professores', title: 'Gerenciar Professores', Icon: UsersIcon },
  { id: 'loans', label: 'Empréstimos', title: 'Gerenciar Empréstimos', Icon: FileIcon },
  { id: 'items', label: 'Itens', title: 'Itens para Empréstimo', Icon: PackageIcon },
  { id: 'itemLoans', label: 'Emp. de Itens', title: 'Empréstimo de Itens', Icon: FileIcon },
  { id: 'returns', label: 'Devoluções', title: 'Devoluções', Icon: ReturnIcon },
  { id: 'reports', label: 'Relatórios', title: 'Relatórios', Icon: BarsIcon },
];

export default function Admin() {
  const navigate = useNavigate();
  const [section, setSection] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [store, setStore] = useState({ notebooks: [], teachers: [], loans: [], returns: [], items: [], itemLoans: [], dashboard: null });
  const [confirm, setConfirm] = useState(null);
  const [limpezaOpen, setLimpezaOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [notebooks, teachers, loans, returns, dashboard, items, itemLoans] = await Promise.all([
        API.getNotebooks(),
        API.getTeachers(),
        API.getLoans(),
        API.getReturns(),
        API.getDashboard(),
        API.getItems(),
        API.getItemLoans(),
      ]);
      setStore({
        notebooks: notebooks.data,
        teachers: teachers.data,
        loans: loans.data,
        returns: returns.data,
        dashboard: dashboard.data,
        items: items.data,
        itemLoans: itemLoans.data,
      });
    } catch (error) {
      alert('❌ Erro ao atualizar dados: ' + error.message);
    }
  }, []);

  // Recarrega ao entrar e a cada troca de seção (mesmo comportamento da versão original)
  useEffect(() => {
    refresh();
  }, [section, refresh]);

  const handleLogout = async () => {
    await API.logout();
    navigate('/login');
  };

  const askDelete = (message, action, successMsg) =>
    setConfirm({
      message,
      onConfirm: async () => {
        try {
          await action();
          alert('✅ ' + successMsg);
          await refresh();
        } catch (error) {
          alert('❌ ' + error.message);
        }
      },
    });

  const current = SECTIONS.find((s) => s.id === section);
  const props = { store, refresh, askDelete };

  return (
    <div className="app-container">
      <aside className={'sidebar' + (sidebarOpen ? ' active' : '')}>
        <div className="sidebar-header">
          <LaptopIcon size={40} stroke="var(--primary)" />
          <h2>ROBTEC</h2>
        </div>

        <nav className="sidebar-nav">
          {SECTIONS.map(({ id, label, Icon }) => (
            <a
              key={id}
              href="#"
              className={'nav-item' + (section === id ? ' active' : '')}
              onClick={(e) => {
                e.preventDefault();
                setSection(id);
                setSidebarOpen(false);
              }}
            >
              <Icon />
              <span>{label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="btn-logout" onClick={handleLogout}>
            <LogoutIcon />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={() => setSidebarOpen((o) => !o)}>
              <MenuIcon />
            </button>
            <h1>{current.title}</h1>
          </div>
          <div className="header-right">
            <ThemeToggle />
            <button className="btn btn-danger" onClick={() => setLimpezaOpen(true)} title="Limpar dados de teste">
              Limpeza de Teste
            </button>
            <span className="user-info">
              <UserIcon />
              <span>{localStorage.getItem('usuario') || 'admin'}</span>
            </span>
          </div>
        </header>

        {section === 'dashboard' && <Dashboard {...props} />}
        {section === 'notebooks' && <Notebooks {...props} />}
        {section === 'teachers' && <Teachers {...props} />}
        {section === 'loans' && <Loans {...props} />}
        {section === 'items' && <Items {...props} />}
        {section === 'itemLoans' && <ItemLoans {...props} />}
        {section === 'returns' && <Returns {...props} />}
        {section === 'reports' && <Reports {...props} />}
      </main>

      <ConfirmModal confirm={confirm} onClose={() => setConfirm(null)} />
      <LimpezaTesteModal
        open={limpezaOpen}
        onClose={() => setLimpezaOpen(false)}
        onFinished={() => refresh()}
      />
    </div>
  );
}
