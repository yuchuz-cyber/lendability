import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
export default function NotFound() {
  return (<><SiteHeader /><main className="wrap" style={{ paddingTop: 40 }}><h1>Page not found</h1><p className="lede">That page doesn&apos;t exist. <Link href="/">Go home</Link> or visit the <Link href="/help">help center</Link>.</p></main><SiteFooter /></>);
}
