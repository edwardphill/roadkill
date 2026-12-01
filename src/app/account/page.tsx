"use client";

import { useState, type FormEvent } from "react";
import { cleanName, NAME_MAX, useAuth } from "@/components/Auth";
import { isDemo } from "@/lib/supabase";

export default function AccountPage() {
  const { name, setName, ready, user, googleEmail, signInWithGoogle, signOut } = useAuth();
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const value = draft ?? name;

  function save(e: FormEvent) {
    e.preventDefault();
    if (!cleanName(value)) return;
    setName(value);
    setDraft(null);
    setSaved(true);
  }

  if (!ready) return <p className="text-zinc-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Your name</h1>
        <p className="text-sm text-zinc-500">
          No password. Your name is saved on this phone and shows on your reports, claims and replies.
        </p>
      </div>

      <form onSubmit={save} className="space-y-2">
        <input
          className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700"
          value={value}
          onChange={(e) => {
            setDraft(e.target.value);
            setSaved(false);
          }}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          placeholder="Your name"
        />
        <button className="rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white">Save name</button>
        {saved && <span className="ml-3 text-sm text-green-700">Saved</span>}
      </form>

      <section className="space-y-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">Google (optional)</h2>
        {isDemo ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Google sign-in isn&apos;t switched on yet. This site is in test mode: reports save on this phone only until the site
            owner connects the database. Your name still works in the meantime.
          </p>
        ) : googleEmail ? (
          <>
            <p className="text-sm">
              Signed in with Google as <b>{googleEmail}</b>, so your name and reports follow you to other devices.
            </p>
            <button onClick={signOut} className="rounded-xl border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Only needed if you want your name on another phone or computer. Everything works without it.
            </p>
            <button onClick={signInWithGoogle} className="rounded-xl border border-zinc-300 px-4 py-3 font-semibold dark:border-zinc-700">
              Sign in with Google
            </button>
            {user?.is_anonymous && (
              <p className="text-xs text-zinc-500">Reports you made on this phone stay under the name you used here.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
