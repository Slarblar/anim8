'use client';

import { useMemo, useState } from 'react';
import {
  adminAlertError,
  adminAlertSuccess,
  adminBody,
  adminBtnGhost,
  adminBtnPrimary,
  adminCard,
  adminSectionTitle,
} from '@/components/admin/admin-ui';
import { SELECTED_WORK_LIMIT, pieceCaption, pieceStill, type WorkPiece } from '@/lib/work-bank';

export function AdminSelectedWork({ pieces, initialIds }: { pieces: WorkPiece[]; initialIds: string[] }) {
  const [ids, setIds] = useState(initialIds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const byId = useMemo(() => new Map(pieces.map((piece) => [piece.id, piece])), [pieces]);
  const chosen = ids.flatMap((id) => {
    const piece = byId.get(id);
    return piece ? [piece] : [];
  });
  const available = pieces.filter((piece) => pieceStill(piece) && !ids.includes(piece.id));

  const move = (index: number, direction: -1 | 1) => {
    setIds((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item!);
      return next;
    });
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/work/selected', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      const data = (await res.json()) as { ids?: string[]; error?: string };
      if (!res.ok || !data.ids) throw new Error(data.error || 'Could not save Selected work.');
      setIds(data.ids);
      setNotice(data.ids.length ? 'Selected work saved. The homepage uses this order.' : 'Selected work cleared. The homepage keeps its current four projects.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Selected work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 border-t border-white/10 pt-8">
      <div>
        <h2 className={adminSectionTitle}>Selected work</h2>
        <p className={`${adminBody} mt-2 max-w-2xl`}>
          Choose up to four pieces from the work bank. They replace the homepage Selected work row, in this order.
          Leave the list empty and the homepage keeps its current four projects.
        </p>
      </div>
      {error ? <p className={adminAlertError}>{error}</p> : null}
      {notice ? <p className={adminAlertSuccess}>{notice}</p> : null}
      {chosen.length ? (
        <ul className="grid gap-3">
          {chosen.map((piece, index) => {
            const src = pieceStill(piece);
            return (
              <li key={piece.id} className={`${adminCard} grid grid-cols-[4.5rem_1fr] items-center gap-4`}>
                <div className="aspect-[4/3] overflow-hidden rounded-md bg-white/[0.03]">
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <strong className="block text-sm text-white">{piece.title}</strong>
                    <p className="mt-1 text-xs text-text-muted">{pieceCaption(piece) || 'No client or year'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={adminBtnGhost} disabled={index === 0} onClick={() => move(index, -1)}>
                      Move up
                    </button>
                    <button type="button" className={adminBtnGhost} disabled={index === chosen.length - 1} onClick={() => move(index, 1)}>
                      Move down
                    </button>
                    <button type="button" className={adminBtnGhost} onClick={() => setIds((current) => current.filter((id) => id !== piece.id))}>
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={adminBody}>No pieces selected.</p>
      )}
      {available.length && ids.length < SELECTED_WORK_LIMIT ? (
        <div>
          <h3 className="mb-3 text-sm font-black uppercase tracking-tight text-white">Add from the work bank</h3>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {available.map((piece) => {
              const src = pieceStill(piece);
              return (
                <li key={piece.id} className={`${adminCard} flex items-center gap-3`}>
                  <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md bg-white/[0.03]">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate text-sm text-white">{piece.title}</strong>
                    <p className="truncate text-xs text-text-muted">{pieceCaption(piece)}</p>
                  </div>
                  <button
                    type="button"
                    className={adminBtnGhost}
                    onClick={() => setIds((current) => (current.includes(piece.id) || current.length >= SELECTED_WORK_LIMIT ? current : [...current, piece.id]))}
                  >
                    Add
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <button type="button" className={adminBtnPrimary} disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save selected work'}
      </button>
    </section>
  );
}
