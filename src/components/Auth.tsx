"use client";

import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { isDemo, supabase } from "@/lib/supabase";

// Same idea as the Anglers Club: no sign-in wall and no password. The first time
// someone logs, claims or comments they type a name, which is saved on this
// phone. Behind the scenes that name gets a Supabase anonymous session, so the
// database still knows which device wrote what. Google is optional and only
// carries the name to other devices.

const NAME_KEY = "roadkill:name";
export const NAME_MAX = 30;

type AuthState = {
  user: User | null;
  // True once the saved name and any session have been read.
  ready: boolean;
  name: string;
  setName: (name: string) => void;
  // Makes sure there is a session to write with (anonymous if needed). Returns the user id, or null in demo mode.
  ensureSession: (name: string) => Promise<string | null>;
  googleEmail: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const nameListeners = new Set<() => void>();
function readName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}
function subscribeName(cb: () => void) {
  nameListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    nameListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function cleanName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(!supabase);
  // "" in the build-time HTML; the saved name only exists in the browser.
  const savedName = useSyncExternalStore(subscribeName, readName, () => "");
  const mounted = useSyncExternalStore(
    subscribeName,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setSessionLoaded(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const metaName = (user?.user_metadata?.name as string | undefined) ?? (user?.user_metadata?.full_name as string | undefined) ?? "";
  const name = savedName || cleanName(metaName);

  const setName = useCallback((n: string) => {
    const v = cleanName(n);
    try {
      if (v) localStorage.setItem(NAME_KEY, v);
      else localStorage.removeItem(NAME_KEY);
    } catch {}
    nameListeners.forEach((cb) => cb());
    if (v) supabase?.auth.updateUser({ data: { name: v } }).catch(() => {});
  }, []);

  const ensureSession = useCallback(
    async (n: string) => {
      const v = cleanName(n);
      if (!v) throw new Error("Add your name first.");
      if (v !== savedName) setName(v);
      if (!supabase) return null;
      const { data } = await supabase.auth.getSession();
      if (data.session) return data.session.user.id;
      const { data: anon, error } = await supabase.auth.signInAnonymously({ options: { data: { name: v } } });
      if (error) {
        throw new Error(
          /anonymous/i.test(error.message)
            ? "Saving isn't switched on yet: the site owner needs to allow anonymous sign-ins in Supabase."
            : error.message,
        );
      }
      return anon.user!.id;
    },
    [savedName, setName],
  );

  const value: AuthState = {
    user,
    ready: mounted && sessionLoaded,
    name,
    setName,
    ensureSession,
    googleEmail: user && !user.is_anonymous ? (user.email ?? null) : null,
    async signInWithGoogle() {
      if (!supabase) return;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.href },
      });
      if (error) alert(error.message);
    },
    async signOut() {
      await supabase?.auth.signOut();
      setName("");
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

const fieldClass =
  "w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700";

// "Posting as Edward · Change", or a name box the first time. Put inside any form that writes.
export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { name, ready } = useAuth();
  const [editing, setEditing] = useState(false);
  if (!ready) return null;
  if (name && !editing) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Posting as <b className="text-zinc-900 dark:text-zinc-100">{name}</b> ·{" "}
        <button
          type="button"
          className="underline"
          onClick={() => {
            onChange(name);
            setEditing(true);
          }}
        >
          Change
        </button>
      </p>
    );
  }
  return (
    <label className="block text-sm font-medium">
      Your name
      <input
        className={`${fieldClass} mt-1`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={NAME_MAX}
        autoComplete="nickname"
        placeholder="Saved on this phone, no password"
        required
      />
    </label>
  );
}

// Header link: the saved name, or a prompt to add one.
export function AccountLink() {
  const { name, ready } = useAuth();
  return (
    <Link href="/account" className="ml-auto max-w-[45%] truncate rounded-full border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700">
      {ready && name ? name : "Sign in"}
    </Link>
  );
}

export function DemoBanner() {
  if (!isDemo) return null;
  return (
    <div className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
      Test mode: reports save on this phone only until the site is connected to its database.{" "}
      <Link href="/account" className="underline">
        Details
      </Link>
    </div>
  );
}
