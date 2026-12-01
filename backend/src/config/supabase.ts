import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// Admin client (service role) — backend only, NEVER sent to mobile
export const supabaseAdmin = createClient(
  env.SUPABASE_URL!,
  env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);
