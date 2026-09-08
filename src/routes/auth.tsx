import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Mail, Lock, ArrowRight } from "lucide-react";
import logoAsset from "@/assets/mutex-logo.jpeg.asset.json";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Mutex" },
      { name: "description", content: "Create your Mutex account or sign in to manage cloned voices." },
      { property: "og:title", content: "Sign in — Mutex" },
      { property: "og:description", content: "Create your Mutex account or sign in to manage cloned voices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const navigate = useNavigate();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem("mutex_user", JSON.stringify({ email, createdAt: Date.now() }));
    navigate({ to: "/dashboard" });
  };

  return (
    <main className="min-h-screen w-full">
      <header className="relative z-30 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={logoAsset.url} alt="Mutex" className="h-10 w-10 rounded-xl object-cover mix-blend-screen" />
          <span className="font-display text-xl font-semibold tracking-tight">Mutex</span>
        </Link>
      </header>
      <section className="mx-auto grid max-w-md px-6 pb-24 pt-12">
        <div className="glass rounded-3xl p-8">
          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{mode === "signup" ? "Create account" : "Welcome back"}</div>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
            {mode === "signup" ? "Join Mutex" : "Sign in to Mutex"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signup" ? "After signup you'll activate your plan with crypto." : "Pick up where you left off."}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Email</span>
              <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/5 focus-within:ring-cyan-glow">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" placeholder="you@domain.com" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-muted-foreground">Password</span>
              <div className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/5 focus-within:ring-cyan-glow">
                <Lock className="h-4 w-4 text-muted-foreground" />
                <input required type="password" placeholder="••••••••" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </div>
            </label>
            <button type="submit" className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary to-accent px-6 py-3 text-sm font-semibold text-background shadow-[var(--shadow-glow-cyan)] hover:opacity-90">
              {mode === "signup" ? "Create account" : "Sign in"} <ArrowRight className="h-4 w-4" />
            </button>
          </form>
          <div className="mt-6 text-center text-xs text-muted-foreground">
            {mode === "signup" ? "Already have an account? " : "New to Mutex? "}
            <button onClick={() => setMode(mode === "signup" ? "signin" : "signup")} className="text-cyan-glow hover:underline">
              {mode === "signup" ? "Sign in" : "Create one"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
