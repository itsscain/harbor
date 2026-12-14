import Link from "next/link";
import { Wordmark } from "@/components/brand/Logo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-seafog px-6 py-12">
      <div className="animate-enter w-full max-w-sm sm:max-w-[440px]">
        <Link href="/" className="mx-auto mb-8 flex min-h-11 w-fit items-center justify-center px-3" aria-label="Harbor home">
          <Wordmark />
        </Link>
        <div className="rounded-3xl border border-harbor-100 bg-white p-8 shadow-card sm:p-10">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-harbor sm:text-[28px]">
            Welcome back
          </h1>
          <p className="mt-1.5 text-[15px] text-muted">
            Sign in to manage your household.
          </p>
          <LoginForm next={next} />
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          New here?{" "}
          <Link href="/#waitlist" className="inline-flex min-h-11 items-center font-semibold text-water underline underline-offset-2">
            Join the Founding Family waitlist
          </Link>
        </p>
      </div>
    </main>
  );
}
