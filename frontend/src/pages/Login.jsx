import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../api';
import { LaptopIcon } from '../components/Icons';
import ThemeToggle from '../components/ThemeToggle';

export default function Login() {
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await API.login(usuario, senha);
      navigate('/admin');
    } catch (error) {
      alert('Erro: ' + error.message);
    }
  };

  return (
    <div className="login-container">
      <ThemeToggle floating />
      <div className="login-card">
        <div className="logo">
          <LaptopIcon size={60} stroke="var(--primary)" />
        </div>
        <h1>Sistema de Empréstimo</h1>
        <p className="subtitle">Acesse sua conta</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="username">Usuário</label>
            <input id="username" type="text" placeholder="Digite seu usuário" required value={usuario} onChange={(e) => setUsuario(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="password">Senha</label>
            <input id="password" type="password" placeholder="Digite sua senha" required value={senha} onChange={(e) => setSenha(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block">Entrar</button>
        </form>

        <p className="login-link">
          Não tem conta? <Link to="/register">Cadastre-se</Link>
        </p>
      </div>
    </div>
  );
}
