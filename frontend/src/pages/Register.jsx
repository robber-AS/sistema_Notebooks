import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../api';
import { LaptopIcon } from '../components/Icons';
import ThemeToggle from '../components/ThemeToggle';

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ nome: '', usuario: '', email: '', senha: '', confirmarSenha: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.senha !== form.confirmarSenha) return alert('As senhas não conferem.');
    if (form.senha.length < 6) return alert('A senha deve ter pelo menos 6 caracteres.');

    try {
      await API.register(form.nome.trim(), form.usuario.trim(), form.senha, form.email.trim());
      alert('Cadastro realizado com sucesso!');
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
        <p className="subtitle">Crie sua conta</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="nome">Nome Completo</label>
            <input id="nome" type="text" placeholder="Digite seu nome completo" required value={form.nome} onChange={set('nome')} />
          </div>
          <div className="form-group">
            <label htmlFor="usuario">Usuário</label>
            <input id="usuario" type="text" placeholder="Escolha um nome de usuário" required value={form.usuario} onChange={set('usuario')} />
          </div>
          <div className="form-group">
            <label htmlFor="email">Email (opcional)</label>
            <input id="email" type="email" placeholder="seu@email.com" value={form.email} onChange={set('email')} />
          </div>
          <div className="form-group">
            <label htmlFor="senha">Senha</label>
            <input id="senha" type="password" placeholder="Mínimo 6 caracteres" required minLength={6} value={form.senha} onChange={set('senha')} />
          </div>
          <div className="form-group">
            <label htmlFor="confirmarSenha">Confirmar Senha</label>
            <input id="confirmarSenha" type="password" placeholder="Digite a senha novamente" required value={form.confirmarSenha} onChange={set('confirmarSenha')} />
          </div>
          <button type="submit" className="btn btn-primary btn-block">Cadastrar</button>
        </form>

        <p className="login-link">
          Já tem conta? <Link to="/login">Faça login</Link>
        </p>
      </div>
    </div>
  );
}
