"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { BrandLogo } from "@/components/BrandLogo";

interface PageProps {
  params: Promise<{ path: string }>;
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export default function AuthPage({ params }: PageProps) {
  const { path } = use(params);
  const router = useRouter();

  const isSignUp = path === "sign-up";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(null);

  async function handleSocialSignIn(provider: "google" | "github") {
    setOauthLoading(provider);
    setError(null);
    try {
      const res = await authClient.signIn.social({
        provider,
        callbackURL: "/impact",
      });
      if (res?.error) {
        setError(res.error.message || `Failed to sign in with ${provider}.`);
        setOauthLoading(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Connection to ${provider} failed.`);
      setOauthLoading(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (isSignUp) {
        if (password.length < 8) {
          setError("Password must be at least 8 characters long.");
          setIsSubmitting(false);
          return;
        }

        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.split("@")[0] || "User",
        });

        if (res?.error) {
          setError(res.error.message || "Failed to create account. Please try again.");
          setIsSubmitting(false);
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });

        if (res?.error) {
          setError(res.error.message || "Invalid email or password. Please try again.");
          setIsSubmitting(false);
          return;
        }
      }

      router.push("/impact");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected authentication error occurred.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-140px)] w-full items-center justify-center py-6">
      <div className="w-full max-w-[400px] rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
        {/* Card Header */}
        <div className="flex flex-col items-center space-y-3 text-center">
          <BrandLogo className="h-10 w-10 shadow-xs" />
          <div className="space-y-1">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--ink)]">
              {isSignUp ? "Create an Account" : "Welcome Back"}
            </h1>
            <p className="text-[13px] text-[var(--muted)]">
              Sync your impact and completed actions across devices.
            </p>
          </div>
        </div>

        {/* OAuth Buttons */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={oauthLoading !== null || isSubmitting}
            onClick={() => void handleSocialSignIn("google")}
            className="wv-pressable flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] text-[14px] font-medium text-[var(--ink)] hover:border-[var(--ink)]/25 disabled:opacity-50"
          >
            {oauthLoading === "google" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--muted)]" aria-hidden="true" />
            ) : (
              <GoogleIcon className="h-4 w-4" />
            )}
            <span>{isSignUp ? "Sign up with Google" : "Continue with Google"}</span>
          </button>

          <button
            type="button"
            disabled={oauthLoading !== null || isSubmitting}
            onClick={() => void handleSocialSignIn("github")}
            className="wv-pressable flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--canvas)] text-[14px] font-medium text-[var(--ink)] hover:border-[var(--ink)]/25 disabled:opacity-50"
          >
            {oauthLoading === "github" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--muted)]" aria-hidden="true" />
            ) : (
              <GitHubIcon className="h-4 w-4 text-[var(--ink)]" />
            )}
            <span>{isSignUp ? "Sign up with GitHub" : "Continue with GitHub"}</span>
          </button>
        </div>

        {/* Divider */}
        <div className="relative my-5 flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--border)]" />
          </div>
          <span className="font-mono-tabular relative bg-[var(--surface)] px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
            Or with email
          </span>
        </div>

        {/* Error Alert Box */}
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3 text-[13px] text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {isSignUp && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name"
                className="block text-[12px] font-medium text-[var(--muted)]"
              >
                Your Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-hidden"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-[12px] font-medium text-[var(--muted)]"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-hidden"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-[12px] font-medium text-[var(--muted)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete={isSignUp ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? "At least 8 characters" : "Your password"}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] pl-3.5 pr-10 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent)] focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--muted)] hover:text-[var(--ink)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Primary CTA Button */}
          <button
            type="submit"
            disabled={isSubmitting || oauthLoading !== null}
            className="wv-pressable mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[14px] font-semibold text-[var(--on-primary)] hover:opacity-95 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isSignUp ? "Creating account..." : "Signing in..."}</span>
              </>
            ) : (
              <span>{isSignUp ? "Create Account" : "Sign In"}</span>
            )}
          </button>
        </form>

        {/* Footer Links */}
        <div className="mt-5 space-y-3 text-center">
          <p className="text-[13px] text-[var(--muted)]">
            {isSignUp ? (
              <>
                Already have an account?{" "}
                <Link
                  href="/auth/sign-in"
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  Sign in
                </Link>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <Link
                  href="/auth/sign-up"
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  Sign up
                </Link>
              </>
            )}
          </p>

          <div>
            <Link
              href="/"
              className="font-mono-tabular inline-flex items-center gap-1 text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
            >
              Continue as guest →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
