"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const links = [
  { href: "/desk", label: "Desk" },
  { href: "/desk/candidates", label: "Candidates" },
  { href: "/desk/eva", label: "Eva" },
  { href: "/desk/team", label: "Team" },
  { href: "/board", label: "Sample board" },
  { href: "/listings", label: "Harbor" },
  { href: "/desk/settings", label: "Settings" },
];

export function DeskNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-0.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {links.map((link) => {
        const active =
          link.href === "/desk"
            ? pathname === "/desk"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm whitespace-nowrap",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
