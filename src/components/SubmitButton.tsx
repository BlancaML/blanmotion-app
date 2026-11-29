"use client";

// A form button that dims itself while the server is working.

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function SubmitButton({
  children,
  className = "",
  title,
  pendingLabel,
  confirm,
  name,
  value,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  pendingLabel?: ReactNode;
  /** If set, asks "Are you sure?" with this text first (used for deletes). */
  confirm?: string;
  /** Optional: lets one form have several buttons that send different values. */
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      title={title}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={`transition disabled:cursor-wait disabled:opacity-60 ${className}`}
    >
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
