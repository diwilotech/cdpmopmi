const form = document.querySelector('#login-form');
const emailInput = document.querySelector('#email');
const passwordInput = document.querySelector('#password');
const confirmInput = document.querySelector('#confirm-password');
const businessSelect = document.querySelector('#business');
const notice = document.querySelector('#notice');
const formTitle = document.querySelector('#form-title');
const formCopy = document.querySelector('#form-copy');
const submitButton = document.querySelector('#submit-button');
const inviteToken = new URLSearchParams(location.hash.slice(1)).get('invite');
let inviteMode = false;
let loginCredentials = null;
let turnstileWidget;

function resetTurnstile() {
  if (turnstileWidget !== undefined && window.turnstile) window.turnstile.reset(turnstileWidget);
}

function turnstileToken() {
  return turnstileWidget !== undefined && window.turnstile
    ? window.turnstile.getResponse(turnstileWidget)
    : '';
}

async function loadTurnstile() {
  if (window.turnstile) return;
  await new Promise((resolve, reject) => {
    window.onTurnstileLoad = resolve;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';
    script.async = true;
    script.onerror = () => reject(new Error('No se pudo cargar la verificación de seguridad.'));
    document.head.appendChild(script);
  });
}

async function initialize() {
  const response = await fetch('/api/public/config');
  const config = await response.json();
  if (!response.ok) throw new Error(config.error || 'No se pudo cargar la configuración de acceso.');
  if (!config.turnstileSiteKey) throw new Error('Falta configurar la verificación de seguridad.');
  await loadTurnstile();
  turnstileWidget = window.turnstile.render(document.querySelector('[data-turnstile]'), {
    sitekey: config.turnstileSiteKey,
    language: 'es',
    theme: 'light',
  });
  if (inviteToken) await loadInvite();
}

function showNotice(message, error = true) {
  notice.textContent = message;
  notice.hidden = !message;
  notice.setAttribute('role', error ? 'alert' : 'status');
}

async function request(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-app': '1' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}

function showBusinessPicker(businesses) {
  loginCredentials = { email: emailInput.value, password: passwordInput.value };
  businessSelect.replaceChildren(...businesses.map((business) => {
    const option = document.createElement('option');
    option.value = business.id;
    option.textContent = business.name;
    return option;
  }));
  document.querySelector('#business-label').hidden = false;
  formTitle.textContent = 'Elige un negocio';
  formCopy.textContent = 'Tu cuenta tiene acceso a varios negocios.';
  submitButton.textContent = 'Continuar';
  resetTurnstile();
}

async function loadInvite() {
  inviteMode = true;
  try {
    const response = await fetch(`/api/auth/invite?token=${encodeURIComponent(inviteToken)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Este link ya no es válido. Pide uno nuevo.');
    emailInput.value = data.email;
    emailInput.readOnly = true;
    formTitle.textContent = data.reset ? 'Crea una nueva contraseña' : 'Crea tu contraseña';
    formCopy.textContent = 'Elige una contraseña segura para ingresar a PMO PMI.';
    document.querySelector('#form-eyebrow').textContent = data.reset ? 'RESTABLECER ACCESO' : 'ACTIVAR CUENTA';
    passwordInput.placeholder = 'Contraseña nueva';
    passwordInput.autocomplete = 'new-password';
    confirmInput.required = true;
    document.querySelector('#confirm-label').hidden = false;
    submitButton.textContent = 'Guardar contraseña';
    document.querySelector('#login-help').hidden = true;
  } catch (error) {
    showNotice(error.message);
    resetTurnstile();
    form.querySelectorAll('input, button').forEach((input) => { input.disabled = true; });
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showNotice('');
  submitButton.disabled = true;
  try {
    if (inviteMode) {
      if (passwordInput.value !== confirmInput.value) throw new Error('Las contraseñas no coinciden.');
      await request('/api/auth/invite', {
        token: inviteToken,
        password: passwordInput.value,
        turnstile: turnstileToken(),
      });
      location.replace('/');
      return;
    }
    if (loginCredentials) {
      const data = await request('/api/auth/login', {
        ...loginCredentials,
        business_id: businessSelect.value,
        turnstile: turnstileToken(),
      });
      if (data.businesses) return showBusinessPicker(data.businesses);
      location.replace('/');
      return;
    }
    const data = await request('/api/auth/login', {
      email: emailInput.value,
      password: passwordInput.value,
      turnstile: turnstileToken(),
    });
    if (data.businesses) return showBusinessPicker(data.businesses);
    location.replace('/');
  } catch (error) {
    showNotice(error.message);
    resetTurnstile();
  } finally {
    submitButton.disabled = false;
  }
});

initialize().catch((error) => showNotice(error.message));
