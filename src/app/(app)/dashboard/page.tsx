import type { Metadata } from "next";

import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Dashboard · Litform" };

export default async function DashboardPage() {
  const session = await requireSession();

  const forms = await db.form.findMany({
    where: { ownerId: session.user.id, isTemplate: false },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      _count: { select: { responses: true } },
    },
  });

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Your forms</h1>
      <p className="mt-1.5 text-sm text-fg-muted">
        Signed in as {session.user.email}
      </p>

      {forms.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius)] border border-dashed border-border-strong px-6 py-12 text-center">
          <p className="font-medium">No forms yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-fg-muted">
            The form builder lands in the next phase. Once it does, this is where
            your drafts and published forms will live.
          </p>
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-2">
          {forms.map((form) => (
            <li
              key={form.id}
              className="flex items-center justify-between gap-4 rounded-[var(--radius)] border border-border bg-surface px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{form.title}</p>
                <p className="text-xs text-fg-muted">
                  {form.status.toLowerCase()} · {form._count.responses} response
                  {form._count.responses === 1 ? "" : "s"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
