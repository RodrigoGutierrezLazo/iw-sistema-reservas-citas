import { Building2, CalendarDays, Eye, EyeOff, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import validator from 'validator';
import { useAuth } from '../context/AuthContext.jsx';
import { useFormValidation } from '../hooks/useFormValidation.js';
import { api } from '../services/api.js';
import { notifyError, notifySuccess } from '../utils/alerts.js';
import { ROLE_LABELS } from '../utils/formatters.js';

function getLandingRoute(role, permissions = []) {
  if (permissions.includes('dashboard:read')) return '/dashboard';
  if (role === 'cliente') return '/reservar';
  return '/agenda';
}

export default function LoginPage() {
  const { login, authenticated, user, permissions } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const { liveError, validateAndFocus } = useFormValidation(formRef);

  const [tenants, setTenants] = useState([]);
  const [demoPassword, setDemoPassword] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    document.title = 'Iniciar sesión | AgendaSaaS';
    if (authenticated && user) {
      navigate(getLandingRoute(user.role, permissions), { replace: true });
    }
  }, [authenticated, user, permissions, navigate]);

  useEffect(() => {
    api
      .get('/auth/demo-tenants')
      .then((res) => {
        const list = res.data || [];
        setTenants(list);
        setDemoPassword(res.demoPassword || '');
        if (list.length) setOrganizationSlug((current) => current || list[0].slug);
      })
      .catch(() => {
        // El acceso por identificador de organización sigue disponible.
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validateAndFocus()) return;
    if (!validator.isEmail(email.trim())) {
      setServerError('Ingresa un correo electrónico con formato válido.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await login({
        organizationSlug: organizationSlug.trim(),
        email: email.trim(),
        password,
      });
      notifySuccess(`Bienvenido a ${data.organization.name}`);
      navigate(getLandingRoute(data.user.role, data.permissions), { replace: true });
    } catch (err) {
      setServerError(err.message || 'No se pudo iniciar sesión');
      notifyError(err.message || 'Credenciales incorrectas');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoAccount = (slug, demoEmail) => {
    setOrganizationSlug(slug);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setServerError('');
    if (formRef.current) {
      formRef.current.querySelectorAll('input, select').forEach((el) => {
        el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        el.setAttribute('aria-invalid', 'false');
        const errId = el.dataset?.error;
        const errEl = errId ? document.getElementById(errId) : null;
        if (errEl) errEl.hidden = true;
      });
    }
  };

  return (
    <div className="login-shell">
      <section className="login-editorial" aria-label="Presentación de la plataforma SaaS">
        <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
          <div className="brand-mark">
            <div className="brand-emblem" aria-hidden="true">
              <CalendarDays size={20} />
            </div>
            <div>
              <div className="brand-title">AgendaSaaS</div>
              <div className="brand-sub">Ingeniería Web · Grupo G0208</div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 'var(--space-md)' }}>
            <span className="page-eyebrow">Plataforma Multiinquilino · Stack MERN + RBAC</span>
            <h1 style={{ fontSize: 'clamp(1.8rem, 3vw, 2.55rem)', maxWidth: '18ch' }}>
              Programación precisa sin conflictos de horario.
            </h1>
            <p style={{ color: 'var(--ink-secondary)', fontSize: 'var(--text-base)' }}>
              Cada organización opera en su propio espacio aislado (<code className="mono">tenantId</code>) con
              control de acceso por roles, agenda interactiva, disponibilidad calculada en tiempo real y
              trazabilidad completa.
            </p>
          </div>

          {tenants.length > 0 && (
            <div className="demo-tenants-grid">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <Sparkles size={16} aria-hidden="true" style={{ color: 'var(--accent-primary)' }} />
                <h2 style={{ fontSize: 'var(--text-base)' }}>
                  Acceso rápido demo (contraseña: <code className="mono">{demoPassword}</code>)
                </h2>
              </div>

              {tenants.map((org) => (
                <div key={org.slug} className="demo-org-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Building2 size={16} aria-hidden="true" style={{ color: 'var(--accent-primary)' }} />
                      <strong style={{ fontSize: 'var(--text-sm)' }}>{org.name}</strong>
                    </div>
                    <span className="uuid-chip">{org.slug}</span>
                  </div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                    {org.industry} · {org.timezone} · {org.currency}
                  </span>
                  <div className="demo-role-pills">
                    {org.demoAccounts.map((account) => (
                      <button
                        key={account.email}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => fillDemoAccount(org.slug, account.email)}
                      >
                        {ROLE_LABELS[account.role] || account.role}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <footer style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-md)', fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} aria-hidden="true" />
            Sesión en cookie HttpOnly + JWT
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Lock size={14} aria-hidden="true" />
            Aislamiento en repositorio por tenantId
          </span>
        </footer>
      </section>

      <main className="login-form-panel">
        <div className="login-card">
          <div style={{ display: 'grid', gap: 'var(--space-xs)' }}>
            <h2>Iniciar sesión</h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)' }}>
              Indica tu organización e ingresa tus credenciales para acceder a tu espacio aislado.
            </p>
          </div>

          <form ref={formRef} className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="login-org" className="field-label">
                Organización <span aria-hidden="true">*</span>
              </label>
              {tenants.length > 0 ? (
                <select
                  id="login-org"
                  name="organizationSlug"
                  className="field-control"
                  value={organizationSlug}
                  onChange={(e) => setOrganizationSlug(e.target.value)}
                  required
                  data-error="login-org-error"
                >
                  {tenants.map((org) => (
                    <option key={org.slug} value={org.slug}>{org.name} ({org.industry})</option>
                  ))}
                </select>
              ) : (
                <input
                  id="login-org"
                  name="organizationSlug"
                  className="field-control"
                  value={organizationSlug}
                  onChange={(e) => setOrganizationSlug(e.target.value)}
                  required
                  autoCapitalize="none"
                  spellCheck="false"
                  placeholder="Identificador de la organización"
                  data-error="login-org-error"
                />
              )}
              <div id="login-org-error" className="field-error" hidden>
                Indica una organización válida.
              </div>
            </div>

            <div className="field">
              <label htmlFor="login-email" className="field-label">
                Correo electrónico <span aria-hidden="true">*</span>
              </label>
              <span id="login-email-hint" className="field-hint">
                Formato: nombre@organizacion.pe
              </span>
              <input
                id="login-email"
                name="email"
                type="email"
                className="field-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck="false"
                enterKeyHint="next"
                aria-describedby="login-email-hint"
                data-error="login-email-error"
                placeholder="nombre@organizacion.pe"
              />
              <div id="login-email-error" className="field-error" hidden>
                Ingresa un correo electrónico válido.
              </div>
            </div>

            <div className="field">
              <label htmlFor="login-password" className="field-label">
                Contraseña <span aria-hidden="true">*</span>
              </label>
              <span id="login-pass-hint" className="field-hint">
                Mínimo 8 caracteres. Puedes pegar desde tu gestor de contraseñas.
              </span>
              <div className="password-wrap">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="field-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  aria-describedby="login-pass-hint"
                  data-error="login-password-error"
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              <div id="login-password-error" className="field-error" hidden>
                Ingresa tu contraseña para continuar.
              </div>
            </div>

            {serverError ? (
              <div
                role="alert"
                className="surface-panel"
                style={{
                  padding: 'var(--space-sm) var(--space-md)',
                  backgroundColor: 'var(--danger-bg)',
                  borderColor: 'var(--danger-border)',
                  color: 'var(--danger-ink)',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                }}
              >
                {serverError}
              </div>
            ) : null}

            <div aria-live="polite" className="visually-hidden">
              {liveError}
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Verificando acceso...' : 'Entrar a la organización'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
