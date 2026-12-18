// Cliente da API - Node.js + Express + MySQL
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/';

const getToken = () => localStorage.getItem('token');

function clearSession() {
  ['isLoggedIn', 'token', 'usuario', 'nome'].forEach((k) => localStorage.removeItem(k));
}

async function request(endpoint, method = 'GET', data = null) {
  const options = { method, headers: { 'Content-Type': 'application/json' } };
  const token = getToken();
  if (token) options.headers.Authorization = 'Bearer ' + token;
  if (data && (method === 'POST' || method === 'PUT')) options.body = JSON.stringify(data);

  const response = await fetch(API_BASE_URL + endpoint, options);
  const result = await response.json();

  if (!response.ok) {
    if (response.status === 401 && !endpoint.includes('auth/login')) {
      clearSession();
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
      throw new Error(result.message || 'Sessão expirada.');
    }
    throw new Error(result.message || 'Erro na requisição');
  }
  return result;
}

function saveSession(result, fallbackUser) {
  if (result.token) {
    localStorage.setItem('token', result.token);
    localStorage.setItem('usuario', result.data.usuario || fallbackUser);
    localStorage.setItem('nome', result.data.nome || fallbackUser);
    localStorage.setItem('isLoggedIn', 'true');
  }
}

const API = {
  async login(usuario, senha) {
    const result = await request('auth/login', 'POST', { usuario, senha });
    saveSession(result, usuario);
    return result;
  },
  async register(nome, usuario, senha, email) {
    const result = await request('auth/register', 'POST', { nome, usuario, senha, email });
    saveSession(result, usuario);
    return result;
  },
  logout: async () => clearSession(),

  getNotebooks: (disponiveis = false) => request('notebooks' + (disponiveis ? '?disponiveis=true' : '')),
  createNotebook: (data) => request('notebooks', 'POST', data),
  updateNotebook: (id, data) => request(`notebooks/${id}`, 'PUT', data),
  deleteNotebook: (id) => request(`notebooks/${id}`, 'DELETE'),

  getTeachers: () => request('teachers'),
  createTeacher: (data) => request('teachers', 'POST', data),
  importTeachers: (data) => request('teachers/import', 'POST', data),
  updateTeacher: (id, data) => request(`teachers/${id}`, 'PUT', data),
  deleteTeacher: (id) => request(`teachers/${id}`, 'DELETE'),

  getLoans: () => request('loans'),
  createLoan: (data) => request('loans', 'POST', data),
  registerReturn: ({ id, ...campos }) => request(`loans/${id}/return`, 'POST', campos),
  deleteLoan: (id) => request(`loans/${id}`, 'DELETE'),
  // Termo de Responsabilidade: a rota exige o token, então busca o HTML aqui
  async getLoanTermHtml(id) {
    const token = getToken();
    const response = await fetch(`${API_BASE_URL}loans?action=termo&id=${id}`, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!response.ok) {
      let message = 'Não foi possível gerar o termo.';
      try { message = (await response.json()).message || message; } catch { /* resposta sem JSON */ }
      throw new Error(message);
    }
    return response.text();
  },

  getReturns: () => request('returns'),
  deleteReturn: (id) => request(`returns/${id}`, 'DELETE'),

  getItems: (disponiveis = false) => request('items' + (disponiveis ? '?disponiveis=true' : '')),
  createItem: (data) => request('items', 'POST', data),
  updateItem: (id, data) => request(`items/${id}`, 'PUT', data),
  deleteItem: (id) => request(`items/${id}`, 'DELETE'),

  getItemLoans: () => request('item-loans'),
  createItemLoan: (data) => request('item-loans', 'POST', data),
  returnItemLoan: ({ id, ...campos }) => request(`item-loans/${id}/return`, 'POST', campos),
  deleteItemLoan: (id) => request(`item-loans/${id}`, 'DELETE'),

  getDashboard: () => request('reports?tipo=dashboard'),

  limpezaTeste: () => request('limpeza-teste', 'POST', { confirm: true }),
};

export default API;
