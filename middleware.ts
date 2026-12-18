import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const protectedPath = request.nextUrl.pathname.startsWith("/app");
  if (!url || !key) {
    if (protectedPath) return NextResponse.redirect(new URL("/login?setup=1", request.url));
    if (process.env.NEXT_PUBLIC_APP_ENV !== "production") response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (protectedPath && !user) {
    const to = new URL("/login", request.url);
    to.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(to);
  }
  if (process.env.NEXT_PUBLIC_APP_ENV !== "production") response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|engine/|.*\\.(?:png|jpg|svg|ico|mjs|js)$).*)"] };
