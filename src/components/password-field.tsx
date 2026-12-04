"use client";

import { useState } from "react";
import { control } from "@/components/ui/forms";

export function PasswordField({
  label,
  name = "password",
  autoComplete = "current-password",
  required = true,
  showLabel = "Show",
  hideLabel = "Hide",
}: {
  label: string;
  name?: string;
  autoComplete?: string;
  required?: boolean;
  showLabel?: string;
  hideLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block text-sm font-semibold text-[#1A2333]">
      {label}
      <div className="rt-password mt-1">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          className={`${control} rt-auth-input pr-16`}
        />
        <button
          type="button"
          className="rt-password-toggle"
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? hideLabel : showLabel}
        </button>
      </div>
    </label>
  );
}
