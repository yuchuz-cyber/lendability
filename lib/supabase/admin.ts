import { createClient } from "@supabase/supabase-js";
// Service role: skips row-level security. Only the Stripe webhook uses it, after
// the signature check. Never import this from a page or a component.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
