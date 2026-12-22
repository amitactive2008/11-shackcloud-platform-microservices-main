// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// ShackCloud Platform UI - one page per microservice, all through the api-gateway.
import React, { useCallback, useEffect, useState } from 'react';
import { api, setToken } from './api.js';

const inr = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const day = (d) => (d ? String(d).slice(0, 10) : '-');

const PAGES = [
  ['overview', 'Platform'], ['quotes', 'Quotes'], ['engagements', 'Engagements'], ['provisioning', 'Provisioning'],
  ['resources', 'Resources'], ['billing', 'Billing'], ['notifications', 'Notifications'],
];

// Load data from the gateway, refresh every few seconds, and remember the last error.
function useLoad(path, every = 4000) {
  const [state, setState] = useState({ data: null, error: null });
  const load = useCallback(() => api.get(path)
    .then((data) => setState({ data, error: null }))
    .catch((e) => setState((s) => ({ data: s.data, error: e }))), [path]);
  useEffect(() => { load(); const t = setInterval(load, every); return () => clearInterval(t); }, [load, every]);
  return [state.data, state.error, load];
}

function Problem({ error }) {
  if (!error) return null;
  return <p className="warn">{error.status === 503 ? '⚠ ' : ''}{error.message}</p>;
}

function Badge({ s }) { return <span className={`badge b-${String(s).toLowerCase()}`}>{s}</span>; }

function Login({ onLogin }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ username: 'neha', password: 'shack123' });
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/auth/users').then(setUsers).catch(setError); }, []);
  const submit = (e) => {
    e.preventDefault();
    api.post('/auth/login', form).then((r) => { setToken(r.token); onLogin(r.user); }).catch(setError);
  };
  return (
    <div className="login card">
      <p className="eyebrow">ShackCloud Platform</p>
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>Username<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
        <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <button>Sign in</button>
      </form>
      <Problem error={error} />
      <p className="muted">Demo accounts (password <b className="mono">shack123</b>) - each role may change different things:</p>
      <div className="users">
        {users.map((u) => (
          <button key={u.username} className="chip" onClick={() => setForm({ username: u.username, password: 'shack123' })}>
            <b>{u.username}</b> · {u.role}
          </button>
        ))}
      </div>
    </div>
  );
}

function Overview() {
  const [h, error] = useLoad('/health', 3000);
  return (
    <>
      <div className="hero">
        <p className="eyebrow">Microservices · event-driven</p>
        <h1>ShackCloud Platform</h1>
        <p>Win a quote and watch the rest happen on its own: the deal becomes an engagement and a client, the client gets provisioning quota
          and a billing account, every server that is built lands in the inventory and on the invoice, and people get emails - all through RabbitMQ events.</p>
      </div>
      <div className="flow mono">quote.won → engagement.created → (provisioning job) → resource.provisioned → invoice.issued</div>
      <Problem error={error} />
      {h && (
        <>
          <p><b>{h.up} / {h.total}</b> services healthy · platform <Badge s={h.status} /></p>
          <div className="grid">
            {h.services.map((s) => (
              <div key={s.service} className={`svc s-${String(s.status).toLowerCase()}`}>
                <b>{s.service}</b>
                <span><Badge s={s.status} /> <small>{s.ms} ms</small></span>
                <small className="mono">{s.url}</small>
                {s.detail && Object.entries(s.detail).filter(([k]) => !['service', 'status'].includes(k))
                  .map(([k, v]) => <small key={k}>{k}: {String(v)}</small>)}
                {s.error && <small>{s.error}</small>}
              </div>
            ))}
            <div className="svc"><b>provisioning-worker</b><span className="muted">no HTTP port</span><small>see "workers" on provisioning-service</small></div>
          </div>
        </>
      )}
    </>
  );
}

function Quotes({ user, toast }) {
  const [rows, error, reload] = useLoad('/quotes');
  const move = (q, status) => api.post(`/quotes/${q.number}/status`, { status, approvedBy: 'Sales Head' })
    .then(() => { toast(`${q.number} → ${status}${status === 'WON' ? ' · quote.won published' : ''}`); reload(); })
    .catch((e) => toast(e.message, true));
  const canWrite = ['sales', 'admin'].includes(user.role);
  return (
    <div className="card">
      <h2>Quotes <small className="muted">quote-service · Node.js · PostgreSQL</small></h2>
      <Problem error={error} />
      {!canWrite && <p className="muted">Only sales (neha) or admin can change quotes.</p>}
      <table><thead><tr><th>Number</th><th>Prospect</th><th>Opportunity</th><th>Owner</th><th className="r">Total</th><th>Status</th><th /></tr></thead>
        <tbody>{(rows || []).map((q) => (
          <tr key={q.number}><td className="mono">{q.number}</td><td>{q.prospect}</td><td>{q.opportunity}</td><td>{q.sales_owner}</td>
            <td className="r">{inr(q.total)}</td><td><Badge s={q.status} /></td>
            <td className="actions">{canWrite && q.status === 'DRAFT' && <button onClick={() => move(q, 'SENT')}>Send</button>}
              {canWrite && q.status === 'SENT' && <><button className="good" onClick={() => move(q, 'WON')}>Won</button>
                <button className="bad" onClick={() => move(q, 'LOST')}>Lost</button></>}</td></tr>))}
        </tbody></table>
    </div>
  );
}

function Engagements() {
  const [rows, error] = useLoad('/engagements');
  const [clients] = useLoad('/engagements/clients');
  return (
    <>
      <div className="card">
        <h2>Engagements <small className="muted">engagement-service · Java Spring Boot · MySQL</small></h2>
        <Problem error={error} />
        <table><thead><tr><th>ID</th><th>Client</th><th>Title</th><th className="r">Monthly</th><th>From quote</th><th>Started</th><th>Status</th></tr></thead>
          <tbody>{(rows || []).map((e) => (
            <tr key={e.id}><td className="mono">{e.id}</td><td>{e.clientCode} · {e.clientName}</td><td>{e.title}</td>
              <td className="r">{inr(e.monthlyValue)}</td><td className="mono">{e.quoteNumber || '-'}</td><td>{day(e.startedOn)}</td><td><Badge s={e.status} /></td></tr>))}
          </tbody></table>
      </div>
      <div className="card">
        <h2>Clients</h2>
        <table><thead><tr><th>Code</th><th>Name</th><th>Contact</th><th>Email</th><th>Industry</th><th className="r">Engagements</th></tr></thead>
          <tbody>{(clients || []).map((c) => (
            <tr key={c.code}><td className="mono">{c.code}</td><td>{c.name}</td><td>{c.contactName}</td><td>{c.email}</td><td>{c.industry}</td><td className="r">{c.engagements}</td></tr>))}
          </tbody></table>
      </div>
    </>
  );
}

function Provisioning({ user, toast }) {
  const [jobs, error, reload] = useLoad('/provisioning/jobs', 2000);
  const [meta] = useLoad('/provisioning/meta', 10000);
  const [queue] = useLoad('/provisioning/queue', 2000);
  const [quotas] = useLoad('/provisioning/quotas', 4000);
  const [form, setForm] = useState({ client_code: 'CL-001', job_type: 'VM', environment: 'qa', count: 2, size: 'medium', os: 'Ubuntu 24.04', namespace: 'payments', cpu_cores: 4, memory_gb: 8, engine: 'PostgreSQL 16', backups: true });
  const canWrite = ['ops', 'admin'].includes(user.role);
  const submit = () => {
    const params = form.job_type === 'VM' ? { count: Number(form.count), size: form.size, os: form.os }
      : form.job_type === 'K8S_NAMESPACE' ? { namespace: form.namespace, cpu_cores: Number(form.cpu_cores), memory_gb: Number(form.memory_gb) }
        : { engine: form.engine, size: form.size, backups: form.backups };
    api.post('/provisioning/jobs', { client_code: form.client_code, job_type: form.job_type, environment: form.environment, params })
      .then((r) => { toast(`${r.number} queued on RabbitMQ (provisioning.jobs)`); reload(); })
      .catch((e) => toast(e.message, true));
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <>
      <div className="kpis">
        <div className="kpi small"><span>Waiting in queue</span><b>{queue ? queue.waiting : '-'}</b></div>
        <div className="kpi small"><span>Workers connected</span><b>{queue ? queue.workers : '-'}</b></div>
        <div className="kpi small"><span>Running</span><b>{(jobs || []).filter((j) => j.status === 'RUNNING').length}</b></div>
      </div>
      {canWrite && meta && (
        <div className="card">
          <h2>New provisioning job</h2>
          <div className="formrow">
            <label>Client<select value={form.client_code} onChange={set('client_code')}>{meta.clients.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></label>
            <label>Type<select value={form.job_type} onChange={set('job_type')}><option value="VM">Virtual machines</option><option value="K8S_NAMESPACE">Kubernetes namespace</option><option value="DATABASE">Managed database</option></select></label>
            <label>Environment<select value={form.environment} onChange={set('environment')}>{meta.environments.map((e) => <option key={e}>{e}</option>)}</select></label>
            {form.job_type === 'VM' && <><label>Count<input type="number" min="1" max="5" value={form.count} onChange={set('count')} /></label>
              <label>Size<select value={form.size} onChange={set('size')}><option>small</option><option>medium</option><option>large</option></select></label>
              <label>OS<select value={form.os} onChange={set('os')}><option>Ubuntu 24.04</option><option>RHEL 9</option><option>Windows Server 2022</option></select></label></>}
            {form.job_type === 'K8S_NAMESPACE' && <><label>Namespace<input value={form.namespace} onChange={set('namespace')} /></label>
              <label>CPU cores<input type="number" value={form.cpu_cores} onChange={set('cpu_cores')} /></label>
              <label>Memory GB<input type="number" value={form.memory_gb} onChange={set('memory_gb')} /></label></>}
            {form.job_type === 'DATABASE' && <><label>Engine<select value={form.engine} onChange={set('engine')}><option>PostgreSQL 16</option><option>MySQL 8</option></select></label>
              <label>Size<select value={form.size} onChange={set('size')}><option>small</option><option>medium</option><option>large</option></select></label>
              <label className="check"><input type="checkbox" checked={form.backups} onChange={set('backups')} /> Backups</label></>}
            <button onClick={submit}>Submit job</button>
          </div>
        </div>
      )}
      {!canWrite && <p className="muted">Only ops (ravi) or admin can submit jobs.</p>}
      <div className="card">
        <h2>Jobs <small className="muted">provisioning-service · Python FastAPI · PostgreSQL → RabbitMQ work queue → provisioning-worker</small></h2>
        <Problem error={error} />
        <table><thead><tr><th>Job</th><th>Client</th><th>Type</th><th>Env</th><th>vCPU</th><th>Progress</th><th>Worker</th><th>Status</th></tr></thead>
          <tbody>{(jobs || []).map((j) => (
            <tr key={j.number} title={j.error || ''}><td className="mono">{j.number}</td><td>{j.client_code} · {j.client_name}</td><td>{j.job_type}</td><td>{j.environment}</td>
              <td>{j.vcpu}</td><td><progress max={j.steps_total} value={j.steps_done} /> {j.steps_done}/{j.steps_total}</td><td className="mono">{j.worker || '-'}</td>
              <td><Badge s={j.status} />{j.error && <div className="err">{j.error}</div>}</td></tr>))}
          </tbody></table>
      </div>
      <div className="card">
        <h2>vCPU quotas</h2>
        <table><thead><tr><th>Client</th><th className="r">Used</th><th className="r">Quota</th><th /></tr></thead>
          <tbody>{(quotas || []).map((q) => (
            <tr key={q.code}><td>{q.code} · {q.name}</td><td className="r">{q.vcpu_used}</td><td className="r">{q.vcpu_quota}</td>
              <td><progress max={q.vcpu_quota} value={q.vcpu_used} /></td></tr>))}
          </tbody></table>
      </div>
    </>
  );
}

function Resources() {
  const [rows, error] = useLoad('/resources');
  const [summary] = useLoad('/resources/summary');
  return (
    <>
      <div className="kpis">{(summary || []).map((s) => (
        <div key={s.clientCode} className="kpi small"><span>{s.clientCode}</span><b>{s.resources}</b><small>{s.vcpu} vCPU · {s.prod} in prod</small></div>))}
      </div>
      <div className="card">
        <h2>Inventory <small className="muted">resource-service · .NET 8 · MongoDB</small></h2>
        <Problem error={error} />
        <table><thead><tr><th>Name</th><th>Type</th><th>Client</th><th>Env</th><th>vCPU</th><th>Details</th><th>Criticality</th><th>Since</th></tr></thead>
          <tbody>{(rows || []).map((r) => (
            <tr key={r.name}><td className="mono">{r.name}</td><td>{r.type}</td><td>{r.clientCode} · {r.clientName}</td><td>{r.environment}</td><td>{r.vcpu}</td>
              <td className="mono small">{Object.entries(r.details || {}).map(([k, v]) => `${k}=${v}`).join(' ')}</td>
              <td><Badge s={r.criticality} /></td><td>{day(r.provisionedAt)}</td></tr>))}
          </tbody></table>
      </div>
    </>
  );
}

function Billing({ user, toast }) {
  const [rows, error, reload] = useLoad('/billing/invoices');
  const [open, setOpen] = useState(null);
  const canWrite = ['finance', 'admin'].includes(user.role);
  const show = (n) => api.get(`/billing/invoices/${n}`).then(setOpen).catch((e) => toast(e.message, true));
  const act = (n, action) => api.post(`/billing/invoices/${n}/${action}`, action === 'pay' ? { reference: `NEFT-${Date.now() % 1000000}` } : {})
    .then(() => { toast(`${n} ${action === 'pay' ? 'paid' : 'issued · invoice.issued published'}`); reload(); show(n); })
    .catch((e) => toast(e.message, true));
  return (
    <>
      <div className="card">
        <h2>Invoices <small className="muted">billing-service · Python FastAPI · PostgreSQL</small></h2>
        <Problem error={error} />
        {!canWrite && <p className="muted">Only finance (anita) or admin can issue or mark invoices paid.</p>}
        <table><thead><tr><th>Number</th><th>Client</th><th>Period</th><th className="r">Subtotal</th><th className="r">GST 18%</th><th className="r">Total</th><th>Due</th><th>Status</th></tr></thead>
          <tbody>{(rows || []).map((i) => (
            <tr key={i.number} onClick={() => show(i.number)}><td className="mono">{i.number}</td><td>{i.client_code} · {i.client_name}</td><td>{i.period}</td>
              <td className="r">{inr(i.subtotal)}</td><td className="r">{inr(i.gst)}</td><td className="r"><b>{inr(i.total)}</b></td><td>{day(i.due_on)}</td><td><Badge s={i.status} /></td></tr>))}
          </tbody></table>
      </div>
      {open && (
        <div className="card">
          <h2>{open.number} · {open.client_name} <Badge s={open.status} /></h2>
          <table><tbody>{open.lines.map((l, k) => <tr key={k}><td>{l.description}</td><td className="r">{inr(l.amount)}</td></tr>)}</tbody></table>
          <p className="r">Total incl. GST: <b>{inr(open.total)}</b></p>
          {canWrite && <div className="actions">
            {open.status === 'DRAFT' && <button onClick={() => act(open.number, 'issue')}>Issue invoice</button>}
            {open.status === 'ISSUED' && <button className="good" onClick={() => act(open.number, 'pay')}>Mark paid</button>}
          </div>}
        </div>
      )}
    </>
  );
}

function Notifications() {
  const [rows, error] = useLoad('/notifications', 2000);
  return (
    <div className="card">
      <h2>Event feed <small className="muted">notification-service · Go · emails to Mailpit (http://localhost:8025)</small></h2>
      <Problem error={error} />
      <table><thead><tr><th>Received</th><th>Event</th><th>From</th><th>Email to</th><th>Subject</th><th>Email</th></tr></thead>
        <tbody>{(rows || []).map((n) => (
          <tr key={n.eventId}><td>{String(n.receivedAt).slice(11, 19)}</td><td className="mono">{n.type}</td><td>{n.source}</td><td>{n.emailTo || '-'}</td><td>{n.subject || '-'}</td><td><Badge s={n.email} /></td></tr>))}
        </tbody></table>
      {rows && rows.length === 0 && <p className="muted">No events yet. Win a quote to start the chain.</p>}
    </div>
  );
}

export default function App({ footer }) {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('overview');
  const [msg, setMsg] = useState(null);
  const toast = (text, bad = false) => { setMsg({ text, bad }); setTimeout(() => setMsg(null), 4000); };
  useEffect(() => { api.get('/auth/me').then(setUser).catch(() => setToken(null)); }, []);
  const logout = () => api.post('/auth/logout').finally(() => { setToken(null); setUser(null); });

  if (!user) return <><div className="top"><div className="brand">ShackCloud<span>Platform</span></div></div><div className="wrap"><Login onLogin={setUser} /></div><footer>{footer}</footer></>;
  const props = { user, toast };
  return (
    <>
      <div className="top">
        <div className="brand">ShackCloud<span>Platform</span></div>
        <nav>{PAGES.map(([id, label]) => <a key={id} className={page === id ? 'on' : ''} onClick={() => setPage(id)}>{label}</a>)}</nav>
        <div className="who">{user.name} · <b>{user.role}</b> <button className="link light" onClick={logout}>Sign out</button></div>
      </div>
      <div className="wrap">
        {page === 'overview' && <Overview />}
        {page === 'quotes' && <Quotes {...props} />}
        {page === 'engagements' && <Engagements />}
        {page === 'provisioning' && <Provisioning {...props} />}
        {page === 'resources' && <Resources />}
        {page === 'billing' && <Billing {...props} />}
        {page === 'notifications' && <Notifications />}
      </div>
      {msg && <div className={`toast ${msg.bad ? 'bad' : ''}`}>{msg.text}</div>}
      <footer>{footer}</footer>
    </>
  );
}
