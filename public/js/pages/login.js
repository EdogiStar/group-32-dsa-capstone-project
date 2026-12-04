import { login, signup } from '../api.js';
import { saveSession } from '../session.js';

const form = document.querySelector('#auth-form');
const mode = document.querySelector('#mode');
const roleField = document.querySelector('#role-field');
const password = document.querySelector('#password');
const submit = document.querySelector('#submit');
const status = document.querySelector('#status');
const error = document.querySelector('#error');


mode.addEventListener('change', () => {
  const creating = mode.value === 'signup';
  roleField.hidden = !creating;
  password.autocomplete = creating ? 'new-password' : 'current-password';
  submit.textContent = creating ? 'Create account' : 'Sign in';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  status.textContent = 'Please wait…';
  submit.disabled = true;
  const fields = new FormData(form);
  try {
    const operation = mode.value === 'signup' ? signup : login;
    const result = await operation({
      email: fields.get('email'),
      password: fields.get('password'),
      ...(mode.value === 'signup' ? { role: fields.get('role') } : {}),
    });
    saveSession(result);
    status.textContent = 'Signed in successfully.';
    location.href = result.user.role === 'organizer' ? '/organizer.html' : '/tickets.html';
  } catch (requestError) {
    status.textContent = '';
    error.textContent = requestError.message;
  } finally {
    submit.disabled = false;
  }
});
