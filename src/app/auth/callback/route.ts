import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

/** Email sign-in links land here with a one-time code; swap it for a session cookie. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const redirect = request.nextUrl.clone();
  redirect.search = "";

  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      redirect.pathname = "/";
      return NextResponse.redirect(redirect);
    }
  }

  redirect.pathname = "/login";
  redirect.searchParams.set("error", "link");
  return NextResponse.redirect(redirect);
}
