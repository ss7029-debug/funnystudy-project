import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "@heroicons/react/24/solid";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="progress-back">
      <ArrowLeftIcon width={18} height={18} aria-hidden="true" />
      <span>{children}</span>
    </Link>
  );
}
