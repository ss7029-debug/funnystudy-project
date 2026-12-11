import Link from "next/link";

export const policies = [
  { href: "/terms", label: "Terms of Use" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/notification-terms", label: "Notification Terms" },
  { href: "/sms-terms", label: "SMS Terms" },
];

export function PolicyLinks({ participant, current }: { participant?: boolean; current?: string } = {}) {
  return (
    <span className="inline-flex flex-wrap gap-x-4 gap-y-1">
      {policies.map(({ href, label }) => (
        <Link key={href} href={participant ? `${href}?view=participant` : href}
          aria-current={current === label ? "page" : undefined}
          className="underline underline-offset-4 aria-[current=page]:font-bold aria-[current=page]:decoration-2">
          {label}
        </Link>
      ))}
    </span>
  );
}
