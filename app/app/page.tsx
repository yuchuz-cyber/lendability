import { Workspace } from "@/components/Workspace";
import { createClient } from "@/lib/supabase/server";
import { voiceEnabled } from "@/lib/voice";
import { toEnginePrograms, type ProgramRow } from "@/lib/lenders";

export default async function WorkspacePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data }, { data: programRows }] = await Promise.all([
    supabase.from("workspaces").select("state").eq("user_id", user!.id).maybeSingle(),
    supabase.from("lender_programs").select("lender, program, product, rate, rate_text, points_text, leverage_text, min_fico, min_loan, max_loan, speed_text, note, source_url, as_of, sort_order").order("sort_order")
  ]);
  // If the table is unavailable the workspace falls back to its built-in snapshot.
  const programs = toEnginePrograms(programRows as ProgramRow[] | null);
  return <Workspace userId={user!.id} initial={data?.state ?? null} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} voiceEnabled={voiceEnabled()} programs={programs} />;
}
