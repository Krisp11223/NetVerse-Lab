export interface AuthConfigurationStatus {
  provider: 'supabase' | 'none';
  configured: boolean;
  missingVariables: string[];
  summary: string;
}

export function getAuthConfigurationStatus(): AuthConfigurationStatus {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  const missingVariables: string[] = [];
  if (!supabaseUrl) missingVariables.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey) missingVariables.push('VITE_SUPABASE_ANON_KEY');

  if (missingVariables.length === 0) {
    return {
      provider: 'supabase',
      configured: true,
      missingVariables: [],
      summary: 'Supabase authentication is configured.',
    };
  }

  return {
    provider: 'none',
    configured: false,
    missingVariables,
    summary:
      'Authentication backend is not configured. Account sign-in, registration, and password recovery require Supabase environment variables.',
  };
}
