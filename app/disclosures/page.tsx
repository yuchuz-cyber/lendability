import { notFound } from "next/navigation";
import { MdPage } from "@/components/MdPage";
import { legalPage } from "@/lib/content";

const page = legalPage("disclosures");
export const metadata = { title: page?.title };
export default function Page() {
  if (!page) notFound();
  return <MdPage html={page.html} />;
}
