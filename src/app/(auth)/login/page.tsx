import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAuthContext, getRoleHomePath } from "@/lib/auth/guards";
import { LoginForm } from "@/components/auth/LoginForm";

interface LoginPageProps {
  searchParams: Promise<{ error?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const auth = await getCurrentAuthContext();

  if (auth && (auth.isSuperAdmin || (auth.membership && auth.membership.restaurant.status === "active"))) {
    redirect(getRoleHomePath(auth));
  }

  let initialNotice: string | null = null;
  if (params.error === "suspended") {
    initialNotice =
      "This restaurant is currently suspended. Please contact Misti Orders support.";
  } else if (params.error === "no_role") {
    initialNotice =
      "Your account is not linked to an active restaurant. Please contact your restaurant owner.";
  }

  return <LoginForm initialNotice={initialNotice} />;
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Suspense
        fallback={
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading login...
          </div>
        }
      >
        <LoginContent searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}