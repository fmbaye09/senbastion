import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function Fold({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <details className="fold">
      <summary>
        <span>{title}</span>
        {aside !== undefined && <span className="fold-aside">{aside}</span>}
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
