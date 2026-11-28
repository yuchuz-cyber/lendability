import { Workspace } from "@/components/Workspace";
import { createClient } from "@/lib/supabase/server";

export default async function WorkspacePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = await supabase.from("workspaces").select("state").eq("user_id", user!.id).maybeSingle();
  return <Workspace userId={user!.id} initial={data?.state ?? null} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />;
}
