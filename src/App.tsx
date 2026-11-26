import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  listAgendaItems,
  createAgendaItem,
  updateAgendaItem,
  deleteAgendaItem,
  getUserPreferences,
  saveUserPreferences,
  type AgendaItem,
  type AgendaInput,
  type ThemePreference,
} from './lib/agenda'
import { supabase, isConfigured, signIn, signUp, signOut } from './lib/supabase'

const today = () => new Date()
const dateKey = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const fromKey = (key: string) => new Date(`${key}T12:00:00`)
const addDays = (date: Date, count: number) => {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + count)
  return copy
}
const dateTimeValue = (iso: string) => {
  const value = new Date(iso)
  return `${dateKey(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
}
const dayLabel = (date: Date) => new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
const shortWeekday = (date: Date) => new Intl.DateTimeFormat('es-EC', { weekday: 'short' }).format(date).replace('.', '')
const monthLabel = (date: Date) => new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric' }).format(date)
const timeLabel = (item: AgendaItem) => item.all_day ? 'Todo el día' : new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.starts_at))
const itemDay = (item: AgendaItem) => dateKey(new Date(item.starts_at))
const fullDateLabel = (item: AgendaItem) => new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(item.starts_at))
const dueTime = (item: AgendaItem) => item.all_day
  ? new Date(`${itemDay(item)}T23:59:59.999`).getTime()
  : new Date(item.ends_at ?? item.starts_at).getTime()
const statusLabel = (status: AgendaItem['status']) => ({ pending: 'Pendiente', in_progress: 'En curso', completed: 'Completada' })[status]
const priorityLabel = (priority: AgendaItem['priority']) => ({ low: 'Baja', medium: 'Media', high: 'Alta' })[priority]

function describeError(cause: unknown, fallback: string): string {
  if (typeof cause === 'object' && cause !== null) {
    const error = cause as { code?: unknown; message?: unknown }
    if (error.code === 'PGRST205') return 'Faltan tablas de la agenda en Supabase. Ejecuta supabase/schema.sql en el SQL Editor de tu proyecto y vuelve a intentarlo.'
    if (typeof error.message === 'string' && error.message.trim()) return error.message
  }
  return fallback
}

type FormValues = {
  title: string
  description: string
  category: string
  priority: 'low' | 'medium' | 'high'
  status: 'pending' | 'in_progress' | 'completed'
  date: string
  startTime: string
  endTime: string
  allDay: boolean
}

function initialForm(selectedDate: string, item?: AgendaItem): FormValues {
  if (item) {
    return {
      title: item.title,
      description: item.description ?? '',
      category: item.category,
      priority: item.priority,
      status: item.status,
      date: dateKey(new Date(item.starts_at)),
      startTime: item.all_day ? '09:00' : dateTimeValue(item.starts_at).slice(11),
      endTime: item.ends_at ? dateTimeValue(item.ends_at).slice(11) : '',
      allDay: item.all_day,
    }
  }
  return { title: '', description: '', category: 'Personal', priority: 'medium', status: 'pending', date: selectedDate, startTime: '09:00', endTime: '', allDay: false }
}

function EntryDialog({ selectedDate, item, onClose, onSaved }: {
  selectedDate: string
  item?: AgendaItem
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [form, setForm] = useState(() => initialForm(selectedDate, item))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setForm(current => ({ ...current, [key]: value }))

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function save(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!form.title.trim()) return setError('Escribe un título para guardar la actividad.')
    if (form.title.trim().length > 120) return setError('El título no puede superar 120 caracteres.')
    if (!form.category.trim()) return setError('Escribe una categoría.')
    if (form.category.trim().length > 40) return setError('La categoría no puede superar 40 caracteres.')
    if (form.description.trim().length > 2000) return setError('Las notas no pueden superar 2000 caracteres.')
    if (!form.date) return setError('Elige una fecha.')
    const start = new Date(`${form.date}T${form.allDay ? '00:00' : form.startTime}:00`)
    const end = form.allDay || !form.endTime ? null : new Date(`${form.date}T${form.endTime}:00`)
    if (Number.isNaN(start.getTime()) || (end && Number.isNaN(end.getTime()))) return setError('Revisa la fecha y la hora.')
    if (end && end <= start) return setError('La hora de fin debe ser posterior a la de inicio.')
    const input: AgendaInput = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      priority: form.priority,
      status: form.status,
      starts_at: start.toISOString(),
      ends_at: end?.toISOString() ?? null,
      all_day: form.allDay,
      completed: form.status === 'completed',
    }
    setBusy(true)
    try {
      if (item) await updateAgendaItem(item.id, input)
      else await createAgendaItem(input)
      await onSaved()
      onClose()
    } catch (cause) {
      setError(describeError(cause, 'No se pudo guardar la actividad.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <div className="modal-header">
          <div><p className="muted">Tu agenda</p><h2 id="entry-title">{item ? 'Editar actividad' : 'Nueva actividad'}</h2></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <form onSubmit={save}>
          <label className="field">Título<input autoFocus maxLength={120} required value={form.title} onChange={event => set('title', event.target.value)} placeholder="¿Qué tienes previsto?" /></label>
          <div className="form-grid">
            <label className="field">Categoría<input list="category-options" maxLength={40} required value={form.category} onChange={event => set('category', event.target.value)} placeholder="Personal" /></label>
            <datalist id="category-options"><option value="Personal" /><option value="Trabajo" /><option value="Salud" /><option value="Estudios" /><option value="Hogar" /></datalist>
            <label className="field">Prioridad<select value={form.priority} onChange={event => set('priority', event.target.value as FormValues['priority'])}><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select></label>
          </div>
          <label className="field">Estado<select value={form.status} onChange={event => set('status', event.target.value as FormValues['status'])}><option value="pending">Pendiente</option><option value="in_progress">En curso</option><option value="completed">Completada</option></select></label>
          <div className="form-grid">
            <label className="field">Fecha<input type="date" required value={form.date} onChange={event => set('date', event.target.value)} /></label>
            <label className="field checkbox-field"><input type="checkbox" checked={form.allDay} onChange={event => set('allDay', event.target.checked)} /> Todo el día</label>
          </div>
          {!form.allDay && <div className="form-grid">
            <label className="field">Inicio<input type="time" required value={form.startTime} onChange={event => set('startTime', event.target.value)} /></label>
            <label className="field">Fin (opcional)<input type="time" value={form.endTime} onChange={event => set('endTime', event.target.value)} /></label>
          </div>}
          <label className="field">Notas (opcional)<textarea rows={4} maxLength={2000} value={form.description} onChange={event => set('description', event.target.value)} placeholder="Detalles que quieras recordar" /></label>
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Guardando…' : item ? 'Guardar cambios' : 'Crear actividad'}</button></div>
        </form>
      </section>
    </div>
  )
}

function AuthPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (mode === 'up') {
        const result = await signUp(email.trim(), password)
        if (result.session) onSignedIn()
        else setMessage('Revisa tu correo para confirmar la cuenta y luego inicia sesión.')
      } else {
        await signIn(email.trim(), password)
        onSignedIn()
      }
    } catch (cause) {
      setError(describeError(cause, 'No se pudo acceder a la cuenta.'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-page">
    <div className="auth-intro"><div className="brand-mark" aria-hidden="true">◷</div><p>Mi agenda</p><h1>Haz espacio para lo que importa.</h1><span>Un lugar claro para organizar tus días, sin distracciones.</span></div>
    <section className="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title">{mode === 'in' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}</h2>
      <p className="muted">{mode === 'in' ? 'Entra para ver tus actividades.' : 'Tu agenda es privada y solo tú puedes verla.'}</p>
      <form onSubmit={submit}>
        <label className="field">Correo electrónico<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="nombre@ejemplo.com" /></label>
        <label className="field">Contraseña<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={event => setPassword(event.target.value)} placeholder="Mínimo 6 caracteres" /></label>
        {error && <p className="notice error" role="alert">{error}</p>}
        {message && <p className="notice" role="status">{message}</p>}
        <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Espera…' : mode === 'in' ? 'Iniciar sesión' : 'Crear cuenta'}</button>
      </form>
      <p className="auth-switch">{mode === 'in' ? '¿Aún no tienes cuenta?' : '¿Ya tienes cuenta?'} <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(''); setMessage('') }}>{mode === 'in' ? 'Regístrate' : 'Inicia sesión'}</button></p>
    </section>
  </main>
}

function ActivityRow({ item, busy, onToggle, onEdit, onDelete }: {
  item: AgendaItem
  busy: boolean
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return <article className={`agenda-item ${item.completed ? 'completed' : ''}`}>
    <div className="item-time">{timeLabel(item)}{item.ends_at && !item.all_day && <small>hasta {new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit' }).format(new Date(item.ends_at))}</small>}</div>
    <div className="item-body">
      <h3>{item.title}</h3>
      {item.description && <p>{item.description}</p>}
      <div className="item-meta"><span className="category-badge">{item.category}</span><span className={`priority-badge ${item.priority}`}>Prioridad {priorityLabel(item.priority).toLowerCase()}</span><span className={`status ${item.status === 'completed' ? 'done' : ''}`}>{statusLabel(item.status)}</span></div>
    </div>
    <div className="item-actions"><button type="button" disabled={busy} onClick={onToggle}>{item.completed ? 'Reabrir' : 'Completar'}</button><button type="button" onClick={onEdit}>Editar</button><button type="button" className="danger-text" disabled={busy} onClick={onDelete}>Eliminar</button></div>
  </article>
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const currentUserId = useRef<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [items, setItems] = useState<AgendaItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => dateKey(today()))
  const [view, setView] = useState<'day' | 'month' | 'history' | 'stats'>('day')
  const [theme, setTheme] = useState<ThemePreference>('light')
  const [themeBusy, setThemeBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'low' | 'medium' | 'high'>('all')
  const [now, setNow] = useState(() => Date.now())
  const [editing, setEditing] = useState<AgendaItem | null | 'new'>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return }
    let active = true
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      currentUserId.current = data.session?.user.id ?? null
      setUser(data.session?.user ?? null)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (currentUserId.current !== (session?.user.id ?? null)) setItems([])
      currentUserId.current = session?.user.id ?? null
      setUser(session?.user ?? null)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  async function refresh() {
    if (!user) return
    const requestedUserId = user.id
    setLoading(true)
    setError('')
    try {
      const fetched = await listAgendaItems()
      if (currentUserId.current === requestedUserId) setItems(fetched)
    } catch (cause) {
      if (currentUserId.current === requestedUserId) setError(describeError(cause, 'No se pudo cargar la agenda.'))
    } finally {
      if (currentUserId.current === requestedUserId) setLoading(false)
    }
  }

  useEffect(() => { if (user) void refresh() }, [user?.id])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    setTheme('light')
    if (!user) return
    const requestedUserId = user.id
    getUserPreferences().then(preferences => {
      if (currentUserId.current === requestedUserId) setTheme(preferences?.theme ?? 'light')
    }).catch(cause => {
      if (currentUserId.current === requestedUserId) setError(describeError(cause, 'No se pudo cargar la preferencia de tema.'))
    })
  }, [user?.id])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const selected = fromKey(selectedDate)
  const weekStart = addDays(selected, -((selected.getDay() + 6) % 7))
  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const categories = useMemo(() => [...new Set(items.map(item => item.category))].sort((a, b) => a.localeCompare(b, 'es')), [items])
  useEffect(() => { if (categoryFilter !== 'all' && !categories.includes(categoryFilter)) setCategoryFilter('all') }, [categories, categoryFilter])
  const filteredItems = useMemo(() => items
    .filter(item => filter === 'all' || item.status === filter)
    .filter(item => categoryFilter === 'all' || item.category === categoryFilter)
    .filter(item => priorityFilter === 'all' || item.priority === priorityFilter)
    .filter(item => `${item.title} ${item.description ?? ''} ${item.category}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at)), [items, filter, categoryFilter, priorityFilter, query])
  const visible = filteredItems.filter(item => itemDay(item) === selectedDate)
  const history = filteredItems.filter(item => dueTime(item) < now).reverse()
  const upcoming = filteredItems.filter(item => !item.completed && new Date(item.starts_at).getTime() >= now).slice(0, 5)
  const overdue = filteredItems.filter(item => !item.completed && dueTime(item) < now).reverse().slice(0, 5)
  const dayCount = (key: string) => filteredItems.filter(item => itemDay(item) === key).length
  const pendingCount = items.filter(item => itemDay(item) === selectedDate && !item.completed).length
  const monthFirst = new Date(selected.getFullYear(), selected.getMonth(), 1, 12)
  const monthGridStart = addDays(monthFirst, -((monthFirst.getDay() + 6) % 7))
  const monthDays = Array.from({ length: 42 }, (_, index) => addDays(monthGridStart, index))
  const hasActiveFilters = Boolean(query.trim() || filter !== 'all' || categoryFilter !== 'all' || priorityFilter !== 'all')
  const statsTotal = filteredItems.length
  const statsCompleted = filteredItems.filter(item => item.completed).length
  const statsOverdue = filteredItems.filter(item => !item.completed && dueTime(item) < now).length
  const statsRate = statsTotal ? Math.round((statsCompleted / statsTotal) * 100) : 0
  const recentStart = now - 7 * 24 * 60 * 60 * 1000
  const statsRecent = filteredItems.filter(item => {
    const start = new Date(item.starts_at).getTime()
    return start >= recentStart && start <= now && item.completed
  }).length

  function goToDay(key: string) { setSelectedDate(key); setView('day') }

  async function changeTheme() {
    const next: ThemePreference = theme === 'light' ? 'dark' : 'light'
    setThemeBusy(true)
    setError('')
    try {
      const saved = await saveUserPreferences(next)
      if (currentUserId.current === user?.id) setTheme(saved.theme)
    } catch (cause) {
      setError(describeError(cause, 'No se pudo guardar el tema.'))
    } finally {
      setThemeBusy(false)
    }
  }

  function exportCsv() {
    const escape = (value: string) => {
      const safe = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value
      return `"${safe.replaceAll('"', '""')}"`
    }
    const rows = [
      ['Título', 'Notas', 'Inicio', 'Fin', 'Todo el día', 'Categoría', 'Prioridad', 'Estado'],
      ...filteredItems.map(item => [item.title, item.description, item.starts_at, item.ends_at ?? '', item.all_day ? 'Sí' : 'No', item.category, priorityLabel(item.priority), statusLabel(item.status)]),
    ]
    const csv = '\uFEFF' + rows.map(row => row.map(value => escape(value)).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `agenda-${dateKey(today())}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }

  async function toggleComplete(item: AgendaItem) {
    setBusyId(item.id)
    setError('')
    try { await updateAgendaItem(item.id, { completed: !item.completed, status: item.completed ? 'pending' : 'completed' }); await refresh() }
    catch (cause) { setError(describeError(cause, 'No se pudo actualizar la actividad.')) }
    finally { setBusyId(null) }
  }

  async function remove(item: AgendaItem) {
    if (!window.confirm(`¿Eliminar “${item.title}”? Esta acción no se puede deshacer.`)) return
    setBusyId(item.id)
    setError('')
    try { await deleteAgendaItem(item.id); await refresh() }
    catch (cause) { setError(describeError(cause, 'No se pudo eliminar la actividad.')) }
    finally { setBusyId(null) }
  }

  if (!isConfigured) return <main className="setup-page"><div className="setup-card"><div className="brand-mark">◷</div><h1>Conecta tu agenda</h1><p>Configura <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> en <code>.env</code>, ejecuta el esquema SQL y reinicia Vite.</p><p>Consulta el README para completar la configuración.</p></div></main>
  if (authLoading) return <main className="loading-page" role="status">Cargando tu agenda…</main>
  if (!user) return <AuthPage onSignedIn={() => {}} />

  const row = (item: AgendaItem) => <ActivityRow key={item.id} item={item} busy={busyId === item.id} onToggle={() => void toggleComplete(item)} onEdit={() => setEditing(item)} onDelete={() => void remove(item)} />
  const reportRow = (item: AgendaItem) => <button className="report-row" type="button" key={item.id} onClick={() => goToDay(itemDay(item))}><span>{fullDateLabel(item)}</span><strong>{item.title}</strong><small>{timeLabel(item)} · {statusLabel(item.status)}</small></button>

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">◷</span><span>Mi agenda</span></div>
      <nav className="sidebar-nav" aria-label="Navegación principal">
        <button className={view === 'day' ? 'nav-current' : ''} aria-current={view === 'day' ? 'page' : undefined} type="button" onClick={() => { setSelectedDate(dateKey(today())); setView('day') }}><span aria-hidden="true">▦</span> Mi día</button>
        <button className={view === 'month' ? 'nav-current' : ''} aria-current={view === 'month' ? 'page' : undefined} type="button" onClick={() => setView('month')}><span aria-hidden="true">▦</span> Calendario</button>
        <button className={view === 'history' ? 'nav-current' : ''} aria-current={view === 'history' ? 'page' : undefined} type="button" onClick={() => setView('history')}><span aria-hidden="true">◷</span> Historial</button>
        <button className={view === 'stats' ? 'nav-current' : ''} aria-current={view === 'stats' ? 'page' : undefined} type="button" onClick={() => setView('stats')}><span aria-hidden="true">◫</span> Estadísticas</button>
      </nav>
      <div className="sidebar-footer"><p>Tu espacio, a tu ritmo.</p><span title={user.email}>{user.email}</span><button type="button" onClick={() => void signOut()}>Cerrar sesión</button></div>
    </aside>

    <main className="main">
      <header className="topbar"><span>{monthLabel(selected)}</span><div className="topbar-actions"><button className="btn btn-ghost theme-toggle" type="button" disabled={themeBusy} onClick={() => void changeTheme()} aria-label={theme === 'light' ? 'Activar tema oscuro' : 'Activar tema claro'}>{theme === 'light' ? '◐ Tema oscuro' : '◑ Tema claro'}</button><button className="btn btn-ghost" type="button" onClick={() => { setSelectedDate(dateKey(today())); setView('day') }}>Hoy</button><button className="btn btn-primary" type="button" onClick={() => setEditing('new')}>+ Nueva actividad</button></div></header>
      <div className="content-wrap">
        <div className="page-heading"><div><p className="muted">Organiza tu tiempo</p><h1>{view === 'day' ? dayLabel(selected) : view === 'month' ? `Calendario de ${monthLabel(selected)}` : view === 'history' ? 'Historial' : 'Tu productividad'}</h1><p>{view === 'day' ? pendingCount === 0 ? 'No tienes actividades pendientes para este día.' : `${pendingCount} ${pendingCount === 1 ? 'actividad pendiente' : 'actividades pendientes'}` : view === 'month' ? 'Explora el mes y elige un día para ver sus actividades.' : view === 'history' ? 'Revisa tus actividades anteriores y retoma las pendientes.' : 'Un resumen de tus actividades según los filtros aplicados.'}</p></div>{(view === 'day' || view === 'month') && <div className="date-controls"><button type="button" aria-label={view === 'day' ? 'Semana anterior' : 'Mes anterior'} onClick={() => setSelectedDate(dateKey(view === 'day' ? addDays(selected, -7) : new Date(selected.getFullYear(), selected.getMonth() - 1, 1, 12)))}>‹</button><button type="button" aria-label={view === 'day' ? 'Semana siguiente' : 'Mes siguiente'} onClick={() => setSelectedDate(dateKey(view === 'day' ? addDays(selected, 7) : new Date(selected.getFullYear(), selected.getMonth() + 1, 1, 12)))}>›</button></div>}</div>
        <div className="view-tabs" role="group" aria-label="Vista de agenda"><button className={`view-tab ${view === 'day' ? 'active' : ''}`} type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}>Día</button><button className={`view-tab ${view === 'month' ? 'active' : ''}`} type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Mes</button><button className={`view-tab ${view === 'history' ? 'active' : ''}`} type="button" aria-pressed={view === 'history'} onClick={() => setView('history')}>Historial</button><button className={`view-tab ${view === 'stats' ? 'active' : ''}`} type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>Estadísticas</button></div>
        {view === 'day' && <section className="week-strip" aria-label="Semana seleccionada">{week.map(date => { const key = dateKey(date); return <button type="button" key={key} className={`day-chip ${key === selectedDate ? 'selected' : ''} ${key === dateKey(today()) ? 'today' : ''}`} aria-pressed={key === selectedDate} onClick={() => setSelectedDate(key)}><span>{shortWeekday(date)}</span><strong>{date.getDate()}</strong><i aria-label={`${dayCount(key)} actividades`} className={dayCount(key) ? 'has-items' : ''} /></button> })}</section>}
        <div className="toolbar"><div className="toolbar-heading"><h2>{view === 'day' ? 'Actividades' : view === 'month' ? 'Buscar en la agenda' : view === 'history' ? 'Actividades anteriores' : 'Resumen'}</h2><span>{view === 'day' ? visible.length : view === 'history' ? history.length : filteredItems.length}</span></div><div className="toolbar-controls filter-row"><label className="search-field"><span className="sr-only">Buscar actividades</span><input type="search" placeholder="Buscar actividades" value={query} onChange={event => setQuery(event.target.value)} /></label><label className="sr-only" htmlFor="status-filter">Filtrar por estado</label><select id="status-filter" aria-label="Estado" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">Todos los estados</option><option value="pending">Pendientes</option><option value="in_progress">En curso</option><option value="completed">Completadas</option></select><label className="sr-only" htmlFor="category-filter">Filtrar por categoría</label><select id="category-filter" aria-label="Categoría" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}><option value="all">Todas las categorías</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</select><label className="sr-only" htmlFor="priority-filter">Filtrar por prioridad</label><select id="priority-filter" aria-label="Prioridad" value={priorityFilter} onChange={event => setPriorityFilter(event.target.value as typeof priorityFilter)}><option value="all">Todas las prioridades</option><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select><button className="btn btn-ghost" type="button" onClick={exportCsv}>Exportar CSV</button></div></div>
        {error && <p className="notice error" role="alert">{error} <button type="button" onClick={() => void refresh()}>Reintentar</button></p>}
        {loading ? <div className="empty-state" role="status">Cargando actividades…</div> : <>
          {view === 'day' && <>
            {visible.length ? <section className="agenda-list" aria-label="Actividades del día">{visible.map(row)}</section> : <div className="empty-state"><div className="empty-symbol" aria-hidden="true">◌</div><h3>{hasActiveFilters ? 'No hay resultados' : 'Un día por escribir'}</h3><p>{hasActiveFilters ? 'Prueba con otra búsqueda o filtro.' : 'Añade una actividad para empezar a organizarlo.'}</p>{!hasActiveFilters && <button className="btn btn-primary" type="button" onClick={() => setEditing('new')}>Crear actividad</button>}</div>}
            <div className="report-section"><h2>Próximas actividades</h2><div className="report-list">{upcoming.length ? upcoming.map(reportRow) : <p className="muted">No hay actividades próximas.</p>}</div></div>
            <div className="report-section"><h2>Actividades vencidas</h2><div className="report-list">{overdue.length ? overdue.map(reportRow) : <p className="muted">No hay actividades vencidas.</p>}</div></div>
          </>}
          {view === 'month' && <section aria-label={`Calendario de ${monthLabel(selected)}`}><div className="calendar-header"><h2>{monthLabel(selected)}</h2><span>{filteredItems.filter(item => { const date = new Date(item.starts_at); return date.getMonth() === selected.getMonth() && date.getFullYear() === selected.getFullYear() }).length} actividades</span></div><div className="calendar-grid">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(label => <div className="calendar-weekday" key={label}>{label}</div>)}{monthDays.map(date => { const key = dateKey(date); const dayItems = filteredItems.filter(item => itemDay(item) === key); return <button type="button" key={key} className={`calendar-day ${date.getMonth() !== selected.getMonth() ? 'outside' : ''} ${key === selectedDate ? 'selected' : ''} ${key === dateKey(today()) ? 'today' : ''}`} aria-label={`${dayLabel(date)}: ${dayItems.length} actividades`} onClick={() => goToDay(key)}><strong>{date.getDate()}</strong>{dayItems.length > 0 && <span className="calendar-count">{dayItems.length}</span>}<span className="calendar-entries">{dayItems.slice(0, 2).map(item => <small key={item.id}>{item.title}</small>)}</span></button> })}</div></section>}
          {view === 'history' && <section className="agenda-list" aria-label="Historial de actividades">{history.length ? history.map(row) : <div className="empty-state"><h3>{hasActiveFilters ? 'No hay resultados' : 'Aún no hay historial'}</h3><p>{hasActiveFilters ? 'Prueba con otra búsqueda o filtro.' : 'Las actividades de fechas anteriores aparecerán aquí.'}</p></div>}</section>}
          {view === 'stats' && <section aria-label="Estadísticas de productividad"><div className="summary-grid"><div className="summary-stat"><strong>{statsTotal}</strong><span>Actividades</span></div><div className="summary-stat"><strong>{statsCompleted}</strong><span>Completadas</span></div><div className="summary-stat"><strong>{statsRate}%</strong><span>Tasa de finalización</span></div><div className="summary-stat"><strong>{statsOverdue}</strong><span>Vencidas</span></div><div className="summary-stat"><strong>{statsRecent}</strong><span>Completadas con fecha en los últimos 7 días</span></div></div><p className="muted">Las cifras incluyen solo las actividades que coinciden con los filtros. Se calculan a partir de datos de Supabase.</p></section>}
        </>}
      </div>
    </main>
    {editing && <EntryDialog key={editing === 'new' ? `new-${selectedDate}` : editing.id} selectedDate={selectedDate} item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
  </div>
}
