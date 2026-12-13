"use client";

import { EllipsisVertical, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type Props = { id: string; host: string; scanned: string; row?: boolean };

export function DeleteReport({ id, host, scanned, row }: Props) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!trigger.current?.parentElement?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function confirmDelete() {
    setOpen(false);
    setError("");
    trigger.current?.focus();
    dialog.current?.showModal();
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/audit/${id}`, {
        method: "DELETE",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok || (await response.json()).success !== true) {
        setError(response.status === 401 ? "Sign in again to delete this report." : "Could not delete this report. Refresh and try again.");
        return;
      }
      // Load fresh dashboard data even if Next prefetched it before deletion.
      window.location.replace("/dashboard");
    } catch {
      setError("Could not confirm deletion. Refresh the dashboard before trying again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className={row ? "dash-delete" : "report-menu"}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <button ref={trigger} type="button" className="delete-trigger"
          aria-label={row ? `Delete report for ${host}, scanned ${scanned}` : "Report actions"}
          aria-haspopup={row ? undefined : "menu"}
          aria-expanded={row ? undefined : open}
          onClick={row ? confirmDelete : () => setOpen(!open)}
        >
          {row ? <Trash2 size={18} aria-hidden /> : <EllipsisVertical aria-hidden />}
        </button>
        {open && (
          <div className="menu-panel" role="menu" aria-label="Report actions">
            <button type="button" role="menuitem" className="menu-item menu-item-danger" onClick={confirmDelete}>
              <Trash2 size={16} aria-hidden /> Delete report
            </button>
          </div>
        )}
      </div>
      <dialog ref={dialog} className="delete-dialog" aria-labelledby={label} aria-describedby={label + "-warning"}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <h2 id={label}>Delete the report for {host} scanned {scanned}?</h2>
        <p id={label + "-warning"}>This also permanently deletes the stored evidence for this report.</p>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn on-dark" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="btn on-ink" disabled={pending} onClick={remove}>
            {pending ? "Deleting…" : "Delete report"}
          </button>
        </div>
      </dialog>
    </>
  );
}
