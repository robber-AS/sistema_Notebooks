import { Link } from 'react-router-dom';
import { ArrowRightIcon, LaptopIcon } from '../components/Icons';
import ThemeToggle from '../components/ThemeToggle';
import '../home.css';

export default function Home() {
  return (
    <div className="home-page">
      <ThemeToggle floating />
      <div className="container">
        <div className="header">
          <h1>Projetos Acadêmicos</h1>
          <p>Técnico em Administração</p>
        </div>

        <div className="cards">
          <Link to="/login" className="card">
            <div className="card-icon notebook">
              <LaptopIcon size={40} stroke="white" />
            </div>
            <h2>Sistema de Empréstimo</h2>
            <p>Gerenciamento de notebooks para professores da instituição.</p>
            <ul className="card-features">
              <li>Login administrativo seguro</li>
              <li>Cadastro de notebooks e professores</li>
              <li>Controle de empréstimos e devoluções</li>
              <li>Dashboard com estatísticas</li>
            </ul>
            <span className="card-btn">
              Acessar Sistema
              <ArrowRightIcon />
            </span>
          </Link>
        </div>

        <div className="footer">
          <p>Desenvolvido para a disciplina de Técnico em Administração</p>
        </div>
      </div>
    </div>
  );
}
