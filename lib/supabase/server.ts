import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

/**
 * Server-side Supabase client bound to the request's auth cookies.
 * Respects RLS as the calling user; use this for all normal reads/writes
 * from Route Handlers and Server Components.
 */
export async function createClient() {
  // Next 15+ : cookies() est asynchrone (docs/roadmap.md item 91).
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component with no response to write to;
            // safe to ignore as long as proxy.ts also refreshes the session.
          }
        },
      },
    }
  );
}
