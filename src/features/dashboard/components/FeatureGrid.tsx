import Link from "next/link";
import {
  BellRing,
  CreditCard,
  FileText,
  Link2,
  MessageSquare,
  Share2,
  type LucideIcon,
} from "lucide-react";

type FeatureTile = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  accentClass: string;
  subtitle?: string;
};

const DASHBOARD_TILES: FeatureTile[] = [
  {
    id: "effortless-sharing",
    label: "Effortless Sharing",
    href: "/dashboard/nfc",
    icon: Share2,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "NFC & Tap",
  },
  {
    id: "smart-notes",
    label: "Smart Notes",
    href: "/dashboard/notes",
    icon: FileText,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "Meeting Notes",
  },
  {
    id: "card-scanner",
    label: "Card Scanner",
    href: "/dashboard/scanner",
    icon: CreditCard,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "OCR Scan",
  },
  {
    id: "chatbot",
    label: "Chatbot",
    href: "/dashboard/assistant",
    icon: MessageSquare,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "Assistant",
  },
  {
    id: "auto-reminder",
    label: "Auto-Reminder",
    href: "/dashboard/reminders",
    icon: BellRing,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "Scheduled",
  },
  {
    id: "linked-accounts",
    label: "Linked Accounts",
    href: "/dashboard/linked-accounts",
    icon: Link2,
    accentClass: "text-[#335CFF] bg-[#EEF2FF]",
    subtitle: "Connected",
  },
];

/**
 * Interactive 6-tile dashboard feature grid matching Avtive.pdf Page 10.
 * Every tile links directly to its implemented Individual User module.
 */
export function FeatureGrid() {
  return (
    <section aria-label="Workspace feature tiles">
      <div className="grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 xl:gap-5">
        {DASHBOARD_TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.id}
              href={tile.href}
              className="group flex h-full min-h-[144px] min-w-0 flex-col items-center justify-center rounded-[14px] border border-[#E6EAF0] bg-white px-4 py-6 text-center shadow-[0_1px_3px_rgba(16,24,40,0.04)] transition-colors hover:border-[#335CFF]/35 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#335CFF]/20 xl:min-h-[172px]"
            >
              <span
                className={`mb-3.5 flex size-11 shrink-0 items-center justify-center rounded-xl ${tile.accentClass}`}
              >
                <Icon className="size-5" />
              </span>
              <p className="max-w-full truncate text-sm font-medium leading-5 text-[#1F2937] group-hover:text-[#335CFF]">
                {tile.label}
              </p>
              {tile.subtitle ? (
                <span className="mt-1 max-w-full truncate text-[11px] leading-4 text-[#98A2B3]">
                  {tile.subtitle}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
