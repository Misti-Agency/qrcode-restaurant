const requiredEnvs = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

console.log("=== MISTI AGENCY PRODUCTION READINESS CHECK ===");
let ok = true;
for (const k of requiredEnvs) {
  if (!process.env[k]) {
    console.log(`[WARN] Missing env var in current shell: ${k}`);
    ok = false;
  } else {
    console.log(`[PASS] ${k} is configured`);
  }
}

if (!process.env.GATEWAY_ENCRYPTION_SECRET) {
  console.log(
    "[NOTE] Set GATEWAY_ENCRYPTION_SECRET (32+ random chars) in Vercel Production Env for dedicated AES-256-GCM vault encryption."
  );
} else {
  console.log("[PASS] GATEWAY_ENCRYPTION_SECRET is configured");
}

console.log(
  ok
    ? "Core environment variables look good!"
    : "Ensure all required Supabase variables are added in Vercel Project Settings -> Environment Variables."
);
