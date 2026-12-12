"use client";

import { useState, useTransition } from "react";
import { setLayout } from "@/app/actions/settings";
import type { Layout } from "@/lib/types";
import { Icon, type IconName } from "./icons";

const options: { key: Layout; label: string; icon: IconName }[] = [
  { key: "list", label: "List", icon: "list" },
  { key: "grid", label: "Grid", icon: "grid" },
];

/** The list's view switch; the choice is saved on the account, like the theme. */
export function LayoutToggle({ value }: { value: Layout }) {
  const [chosen, setChosen] = useState<Layout>(value);
  const [pending, start] = useTransition();

  function choose(layout: Layout) {
    document.documentElement.dataset.layout = layout;
    setChosen(layout);
    start(async () => {
      await setLayout(layout);
    });
  }

  return (
    <div
      className="flex items-center rounded-full bg-surface-lowest p-1 shadow-rest"
      role="group"
      aria-label="Card layout"
    >
      {options.map((option) => {
        const active = chosen === option.key;
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => choose(option.key)}
            aria-label={`${option.label} view`}
            aria-pressed={active}
            disabled={pending}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-label-md font-semibold transition-all active:scale-95 ${
              active
                ? "bg-primary-fixed text-on-primary-fixed"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={option.icon} className="h-4 w-4" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
