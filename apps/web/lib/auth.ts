import 'server-only';
import { createClient } from '@/lib/supabase/server';

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) throw new Error('not_authenticated');
  if (!adminEmails().includes(user.email.toLowerCase())) {
    throw new Error('not_admin');
  }
  return user;
}
