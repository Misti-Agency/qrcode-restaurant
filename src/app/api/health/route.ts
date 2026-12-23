import { NextResponse } from "next/server";

export async function GET() {
  const hasSupabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasSupabaseAnon = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const hasSessionSecret = Boolean(process.env.SESSION_SIGNING_SECRET);

  return NextResponse.json({
    app: "Misti Orders",
    status: "ok",
    phase: 0,
    env: {
      supabaseUrl: hasSupabaseUrl,
      supabaseAnonKey: hasSupabaseAnon,
      serviceRoleKey: hasServiceRole,
      sessionSecret: hasSessionSecret,
    },
    timestamp: new Date().toISOString(),
  });
}