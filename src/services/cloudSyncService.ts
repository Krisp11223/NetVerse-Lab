import type { NetworkProject } from '../types';

export type CloudSyncProviderId = 'none' | 'supabase';

export interface CloudSyncStatus {
  connected: boolean;
  provider: CloudSyncProviderId;
  mode: 'local-only' | 'cloud-ready';
  label: string;
  notice: string;
  supabaseUrl?: string;
}

export interface CloudSyncOperationResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export const SUPABASE_RLS_SCHEMA_SQL = `-- Optional NetVerse Lab Cloud Sync Table with Row-Level Security
create table if not exists public.network_projects (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.network_projects enable row level security;

create policy "Users can view own projects"
  on public.network_projects for select
  using (auth.uid() = user_id);

create policy "Users can insert own projects"
  on public.network_projects for insert
  with check (auth.uid() = user_id);

create policy "Users can update own projects"
  on public.network_projects for update
  using (auth.uid() = user_id);

create policy "Users can delete own projects"
  on public.network_projects for delete
  using (auth.uid() = user_id);`;

function readSupabaseConfig(): { url: string; anonKey: string } | null {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
    const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
    if (!url || !anonKey) return null;
    if (!url.startsWith('https://') && !url.startsWith('http://')) return null;
    return { url, anonKey };
  } catch {
    return null;
  }
}

export interface CloudSyncService {
  getStatus: (accessToken?: string) => CloudSyncStatus;
  pushProject: (
    project: NetworkProject,
    options?: { accessToken?: string; userId?: string },
  ) => Promise<CloudSyncOperationResult>;
  pullProjects: (options?: {
    accessToken?: string;
  }) => Promise<CloudSyncOperationResult<NetworkProject[]>>;
}

export const cloudSyncService: CloudSyncService = {
  getStatus(accessToken?: string) {
    const config = readSupabaseConfig();
    if (!config) {
      return {
        connected: false,
        provider: 'none',
        mode: 'local-only',
        label: 'Local IndexedDB · Cloud Not Configured',
        notice:
          'Topologies are persisted locally in browser IndexedDB. Optional cloud synchronization requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY plus an authenticated user session.',
      };
    }

    if (!accessToken?.trim()) {
      return {
        connected: false,
        provider: 'supabase',
        mode: 'cloud-ready',
        label: 'Supabase Configured · Auth Token Required',
        notice:
          'Supabase environment variables detected. Provide a valid authenticated user JWT Bearer token in memory to push or pull RLS-protected projects.',
        supabaseUrl: config.url,
      };
    }

    return {
      connected: true,
      provider: 'supabase',
      mode: 'cloud-ready',
      label: 'Supabase RLS Sync Ready',
      notice:
        'Connected to Supabase PostgREST with row-level security Bearer token. Local IndexedDB remains available offline.',
      supabaseUrl: config.url,
    };
  },

  async pushProject(project, options) {
    const config = readSupabaseConfig();
    if (!config) {
      return {
        ok: false,
        error:
          'Cloud synchronization is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY unset). Your project remains saved locally in IndexedDB.',
      };
    }
    const token = options?.accessToken?.trim();
    if (!token) {
      return {
        ok: false,
        error:
          'Authenticated Supabase user JWT Bearer token is required to write to RLS-protected cloud storage.',
      };
    }

    try {
      const response = await fetch(`${config.url}/rest/v1/network_projects`, {
        method: 'POST',
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          id: project.metadata.id,
          ...(options?.userId ? { user_id: options.userId } : {}),
          name: project.metadata.name,
          payload: project,
          updated_at: project.metadata.updatedAt,
        }),
      });

      if (!response.ok) {
        const msg = await response.text().catch(() => response.statusText);
        return {
          ok: false,
          error: `Cloud push rejected (${response.status}): ${msg || response.statusText}`,
        };
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error during Supabase cloud push.',
      };
    }
  },

  async pullProjects(options) {
    const config = readSupabaseConfig();
    if (!config) {
      return {
        ok: false,
        error:
          'Cloud synchronization is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY unset). Use local IndexedDB or Import JSON.',
      };
    }
    const token = options?.accessToken?.trim();
    if (!token) {
      return {
        ok: false,
        error:
          'Authenticated Supabase user JWT Bearer token is required to read RLS-protected cloud projects.',
      };
    }

    try {
      const response = await fetch(
        `${config.url}/rest/v1/network_projects?select=payload&order=updated_at.desc`,
        {
          method: 'GET',
          headers: {
            apikey: config.anonKey,
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        const msg = await response.text().catch(() => response.statusText);
        return {
          ok: false,
          error: `Cloud pull failed (${response.status}): ${msg || response.statusText}`,
        };
      }

      const rows = (await response.json()) as Array<{ payload?: NetworkProject }>;
      const projects = rows
        .map((row) => row.payload)
        .filter((p): p is NetworkProject => Boolean(p?.metadata?.id && Array.isArray(p.devices)));

      return { ok: true, data: projects };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error during Supabase cloud pull.',
      };
    }
  },
};
