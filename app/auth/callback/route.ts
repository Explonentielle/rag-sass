import { createClient } from '@/lib/supabase/server';
import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';

// Handles Supabase's email confirmation / magic link / invite / password reset redirect, and the Google sign-in return.
// Deux formes de lien : `code` (lien par défaut de Supabase, à ouvrir dans le navigateur qui a fait la demande) et
// `token_hash` (modèles d'email de docs/deployment.md, valables sur n'importe quel appareil : email ouvert sur le téléphone).
const EMAIL_OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');

  // Google consent refused or expired link: back to login with a message, not a dashboard that bounces silently.
  if (searchParams.get('error')) {
    return NextResponse.redirect(`${origin}/login?error=callback`);
  }

  const supabase = await createClient();
  if (tokenHash && EMAIL_OTP_TYPES.includes(type as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
    if (error) return NextResponse.redirect(`${origin}/login?error=${type === 'recovery' ? 'reset' : 'callback'}`);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(`${origin}/login?error=${type === 'recovery' ? 'reset' : 'callback'}`);
  }

  // An invited account (docs/roadmap.md item 13) has no password yet — only
  // this one-time session from the invite email — so it must land on
  // set-password first, or the person could never log back in afterwards.
  if (type === 'invite') {
    return NextResponse.redirect(`${origin}/set-password`);
  }
  // Mot de passe oublié : la session vient du lien de l'email, le nouveau mot de passe se choisit tout de suite.
  if (type === 'recovery') {
    return NextResponse.redirect(`${origin}/set-password?mode=reset`);
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
