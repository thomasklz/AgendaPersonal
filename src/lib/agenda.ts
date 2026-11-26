import { requireSupabase } from './supabase'

export type AgendaPriority = 'low' | 'medium' | 'high'
export type AgendaStatus = 'pending' | 'in_progress' | 'completed'
export type ThemePreference = 'light' | 'dark'

export interface UserPreferences {
  user_id: string
  theme: ThemePreference
  created_at: string
  updated_at: string
}

export interface AgendaItem {
  id: string
  user_id: string
  title: string
  description: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  completed: boolean
  category: string
  priority: AgendaPriority
  status: AgendaStatus
  created_at: string
  updated_at: string
}

export interface AgendaInput {
  title: string
  description?: string
  starts_at: string
  ends_at?: string | null
  all_day?: boolean
  completed?: boolean
  category?: string
  priority?: AgendaPriority
  status?: AgendaStatus
}

export type AgendaPatch = Partial<AgendaInput>

export async function listAgendaItems(): Promise<AgendaItem[]> {
  const { data, error } = await requireSupabase()
    .from('agenda_items')
    .select('*')
    .order('starts_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as AgendaItem[]
}

export async function createAgendaItem(input: AgendaInput): Promise<AgendaItem> {
  const { data: authData, error: authError } = await requireSupabase().auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Inicia sesión para guardar actividades.')

  const status = input.status ?? (input.completed ? 'completed' : 'pending')
  const { data, error } = await requireSupabase()
    .from('agenda_items')
    .insert({
      user_id: authData.user.id,
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      starts_at: input.starts_at,
      ends_at: input.ends_at ?? null,
      all_day: input.all_day ?? false,
      completed: status === 'completed',
      category: input.category?.trim() || 'Personal',
      priority: input.priority ?? 'medium',
      status,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as AgendaItem
}

export async function updateAgendaItem(id: string, patch: AgendaPatch): Promise<AgendaItem> {
  const normalized: AgendaPatch = { ...patch }
  if (normalized.title !== undefined) normalized.title = normalized.title.trim()
  if (normalized.description !== undefined) normalized.description = normalized.description.trim()
  if (normalized.category !== undefined) normalized.category = normalized.category.trim() || 'Personal'
  if (normalized.status !== undefined) normalized.completed = normalized.status === 'completed'
  else if (normalized.completed !== undefined) normalized.status = normalized.completed ? 'completed' : 'pending'

  const { data, error } = await requireSupabase()
    .from('agenda_items')
    .update(normalized)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as AgendaItem
}

export async function deleteAgendaItem(id: string): Promise<void> {
  const { error } = await requireSupabase().from('agenda_items').delete().eq('id', id)
  if (error) throw error
}

export async function getUserPreferences(): Promise<UserPreferences | null> {
  const { data, error } = await requireSupabase()
    .from('user_preferences')
    .select('user_id, theme, created_at, updated_at')
    .maybeSingle()
  if (error) throw error
  return data as UserPreferences | null
}

export async function saveUserPreferences(theme: ThemePreference): Promise<UserPreferences> {
  const client = requireSupabase()
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Inicia sesión para guardar preferencias.')

  const { data, error } = await client
    .from('user_preferences')
    .upsert({ user_id: authData.user.id, theme }, { onConflict: 'user_id' })
    .select('user_id, theme, created_at, updated_at')
    .single()
  if (error) throw error
  return data as UserPreferences
}
