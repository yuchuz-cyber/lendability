import Link from "next/link";
export const Mark = () => (
  <span className="mark" aria-hidden="true">
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 7.5l3 3 6-7" /></svg>
  </span>
);
export const Brand = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="brandlink"><Mark /><b>Lendability</b></Link>
);
