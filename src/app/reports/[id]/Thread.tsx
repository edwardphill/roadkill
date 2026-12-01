"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { NameField, useAuth } from "@/components/Auth";
import { fmtAgo, fmtDate, speciesLabel } from "@/lib/format";
import { isDemo } from "@/lib/supabase";
import { addComment, checkComment, COMMENT_MAX, flagComment, listComments, removeComment } from "@/lib/store";
import type { Comment, Report } from "@/lib/types";

// Forum-style thread under each report, the same way the Anglers Club forum
// works: the report is the first post, replies follow oldest first, plain text,
// type a name once. Anyone can flag a post; three flags hide it.
export function Thread({ report }: { report: Report }) {
  const { name, user, ensureSession } = useAuth();
  const [posts, setPosts] = useState<Comment[] | null>(null);
  const [body, setBody] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [flagged, setFlagged] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    listComments(report.id)
      .then(setPosts)
      .catch((e: Error) => setError(e.message));
  }, [report.id]);
  useEffect(load, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const problem = checkComment(body);
    if (problem) return setError(problem);
    setPending(true);
    try {
      const who = name || nameInput;
      const uid = await ensureSession(who);
      await addComment(report.id, body, who.trim(), uid);
      setBody("");
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function flag(id: string) {
    if (!user) return setError("Add a name (post a reply first) before flagging.");
    if (!confirm("Flag this post as spam or abuse?")) return;
    try {
      const hidden = await flagComment(id);
      setFlagged((f) => ({ ...f, [id]: hidden ? "Flagged and hidden" : "Flagged" }));
      if (hidden) load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!confirm("Remove your post?")) return;
    try {
      await removeComment(id);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const mine = (c: Comment) => (isDemo ? true : !!user && c.authorId === user.id);

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">
        Discussion{posts && posts.length > 0 ? ` (${posts.length})` : ""}
      </h2>
      <ol className="space-y-3">
        <Post author={report.reporterHandle ?? "Someone"} when={report.createdAt} tag="Reported it">
          {report.notes ?? `Spotted a ${speciesLabel(report.species).toLowerCase()} here.`}
        </Post>
        {posts?.map((c) => (
          <Post key={c.id} author={c.authorName} when={c.createdAt}>
            {c.body}
            <span className="mt-2 flex gap-4 text-xs text-zinc-500">
              {mine(c) ? (
                <button type="button" className="underline" onClick={() => remove(c.id)}>
                  Remove
                </button>
              ) : (
                !isDemo &&
                (flagged[c.id] ? (
                  <span>{flagged[c.id]}</span>
                ) : (
                  <button type="button" className="underline" onClick={() => flag(c.id)}>
                    Flag
                  </button>
                ))
              )}
            </span>
          </Post>
        ))}
      </ol>

      <form onSubmit={submit} className="space-y-2">
        <textarea
          className="w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700"
          rows={3}
          maxLength={COMMENT_MAX}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Reply: still there? which side of the road? on my way…"
        />
        <NameField value={nameInput} onChange={setNameInput} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={pending || !body.trim()} className="rounded-xl bg-zinc-900 px-5 py-3 font-semibold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-black">
          {pending ? "Posting…" : "Post reply"}
        </button>
      </form>
    </section>
  );
}

function Post({ author, when, tag, children }: { author: string; when: Date; tag?: string; children: React.ReactNode }) {
  return (
    <li className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      <p className="mb-1 flex items-baseline gap-2 text-sm">
        <b>{author}</b>
        {tag && <span className="rounded bg-orange-100 px-1.5 text-xs text-orange-800 dark:bg-orange-950 dark:text-orange-200">{tag}</span>}
        <time className="ml-auto text-xs text-zinc-500" dateTime={when.toISOString()} title={fmtDate(when)}>
          {fmtAgo(when)}
        </time>
      </p>
      <div className="whitespace-pre-wrap break-words">{children}</div>
    </li>
  );
}
