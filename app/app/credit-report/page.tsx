import Link from "next/link";
import { CreditReportUpload } from "@/components/CreditReportUpload";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Credit report" };

export default async function Page() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <div className="stack" style={{ paddingTop: 20 }}>
      <div><h1>Upload your credit report</h1>
        <p className="lede">Lendability never pulls your credit. Upload a copy you already have. Your Social Security number, date of birth and account numbers are blacked out on your device before anything is uploaded, and you approve every page first. <Link href="/help/credit-report">How this works</Link></p></div>
      <CreditReportUpload userId={user!.id} />
    </div>
  );
}
