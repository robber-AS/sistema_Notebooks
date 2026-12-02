import { CheckIcon, ClockIcon, LaptopIcon, PackageIcon, UsersIcon } from '../components/Icons';
import { formatDate } from '../utils/format';

export default function Dashboard({ store }) {
  const d = store.dashboard;
  const recentes = d?.recentes || [];
  const badge = (s) => (s === 'Devolvido' ? 'returned' : s === 'Atrasado' ? 'overdue' : 'pending');

  const cards = [
    { cls: 'notebooks', Icon: LaptopIcon, value: d?.total_notebooks, label: 'Total de Notebooks' },
    { cls: 'teachers', Icon: UsersIcon, value: d?.total_professores, label: 'Professores Cadastrados' },
    { cls: 'available', Icon: CheckIcon, value: d?.notebooks_disponiveis, label: 'Disponíveis' },
    { cls: 'loaned', Icon: ClockIcon, value: d?.notebooks_emprestados, label: 'Notebooks Emprestados' },
    { cls: 'notebooks', Icon: PackageIcon, value: d?.total_itens, label: 'Total de Itens' },
    { cls: 'available', Icon: CheckIcon, value: d?.itens_disponiveis, label: 'Itens Disponíveis' },
    { cls: 'loaned', Icon: ClockIcon, value: d?.itens_emprestados, label: 'Itens Emprestados' },
    { cls: 'overdue', Icon: ClockIcon, value: d?.total_atrasados, label: 'Devoluções Atrasadas' },
  ];

  return (
    <section className="content-section active">
      <div className="stats-grid">
        {cards.map(({ cls, Icon, value, label }) => (
          <div className="stat-card" key={cls}>
            <div className={'stat-icon ' + cls}>
              <Icon size={30} />
            </div>
            <div className="stat-info">
              <h3 className={'stat-value ' + cls}>{value ?? 0}</h3>
              <p>{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="recent-loans">
        <h2>Empréstimos Recentes</h2>
        <div className="loans-table">
          {recentes.length === 0 ? (
            <p className="empty-state">Nenhum empréstimo registrado</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Item</th>
                  <th>Professor</th>
                  <th>Data Saída</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentes.map((loan, i) => (
                  <tr key={loan.id ?? i}>
                    <td>{loan.tipo || 'Notebook'}</td>
                    <td>{loan.notebook_nome || 'N/A'}</td>
                    <td>{loan.professor_nome || 'N/A'}</td>
                    <td>{formatDate(loan.data_saida)}</td>
                    <td>
                      <span className={'badge badge-small badge-' + badge(loan.status)}>{loan.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
