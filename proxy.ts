import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { withWwwVariants } from '@/lib/chat/installGuide';
import { hasSecondFactor, needsSecondFactor, secondFactorGate } from '@/lib/auth/secondFactor';

/**
 * Checks whether /embed/[chatbotId] may load at all (`is_public`), and
 * what parent sites are allowed to iframe it (`allowed_origins`). A direct
 * REST fetch with the service-role key, not the full supabase-js client —
 * it's one cheap lookup on every embed request, no need for the
 * client's extra surface. RLS would block this entirely for an anonymous
 * caller anyway (no session here), same reason /api/public-chat uses the
 * admin client.
 */
async function checkEmbedAccess(
  chatbotId: string
): Promise<{ ok: true; allowedOrigins: string[] } | { ok: false }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { ok: false };

  const res = await fetch(
    `${url}/rest/v1/chatbots?id=eq.${encodeURIComponent(chatbotId)}&select=is_public,allowed_origins`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  ).catch(() => null);
  if (!res?.ok) return { ok: false };

  const rows = await res.json().catch(() => null);
  const chatbot = Array.isArray(rows) ? rows[0] : null;
  if (!chatbot || !chatbot.is_public) return { ok: false };

  return { ok: true, allowedOrigins: chatbot.allowed_origins ?? [] };
}

// Refreshes the Supabase auth session on every request and redirects
// unauthenticated users away from the dashboard. Ancien middleware.ts : Next 16
// renomme la convention en « proxy », qui tourne sur le runtime Node.js
// (docs/roadmap.md item 91). Rien ici ne dépendait du runtime Edge.
export async function proxy(request: NextRequest) {
  // Serveur MCP (item 97) : authentifié par clé d'API, sans session ni cookie à
  // rafraîchir. Évite un appel à Supabase Auth à chaque requête d'outil.
  if (request.nextUrl.pathname === '/api/mcp' || request.nextUrl.pathname.startsWith('/api/v1/')) return NextResponse.next();
  // Route de santé (roadmap V2 P6.16) : publique, sans session ; Supabase Auth lent ne doit pas fausser sa réponse.
  if (request.nextUrl.pathname === '/api/health' || request.nextUrl.pathname === '/etat') return NextResponse.next();

  // /embed/[chatbotId]: gate on is_public, and set the CSP frame-ancestors
  // header that's the actual browser-enforced restriction on which sites
  // may iframe this page (see the long comment in
  // app/api/public-chat/route.ts — an Origin/Referer check on the chat API
  // itself can't see who framed the *page*, only who called the API).
  // Short-circuits before the auth/session logic below — irrelevant here,
  // this route has no session to refresh.
  const embedMatch = request.nextUrl.pathname.match(/^\/embed\/([^/]+)$/);
  if (embedMatch) {
    const access = await checkEmbedAccess(embedMatch[1]);
    if (!access.ok) {
      return new NextResponse("Ce chatbot n'est pas disponible.", { status: 404 });
    }
    const response = NextResponse.next({ request });
    if (access.allowedOrigins.length > 0) {
      response.headers.set(
        'Content-Security-Policy',
        `frame-ancestors 'self' ${withWwwVariants(access.allowedOrigins).join(' ')}`
      );
    }
    return response;
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute = request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/signup') ||
    request.nextUrl.pathname.startsWith('/auth');

  if (!user && request.nextUrl.pathname.startsWith('/dashboard')) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // Double authentification (roadmap V2 P6.27) : le jeton vient d'être validé par getUser, seul son niveau est lu.
  const gate = secondFactorGate(request.nextUrl.pathname);
  if (gate !== 'pass' && hasSecondFactor(user)) {
    const { data } = await supabase.auth.getSession();
    if (needsSecondFactor(user, data.session?.access_token)) {
      if (gate === 'refuse') {
        return NextResponse.json({ error: 'Saisissez votre code de double authentification pour continuer.' }, { status: 403 });
      }
      const url = request.nextUrl.clone();
      url.pathname = '/verification';
      url.search = '';
      url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
      return NextResponse.redirect(url);
    }
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
