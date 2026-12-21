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
    accentClass: "text-rose-500 bg-rose-50",
    subtitle: "NFC & Tap",
  },
  {
    id: "smart-notes",
    label: "Smart Notes",
    href: "/dashboard/notes",
    icon: FileText,
    accentClass: "text-sky-600 bg-sky-50",
    subtitle: "Meeting AI",
  },
  {
    id: "card-scanner",
    label: "Card Scanner",
    href: "/dashboard/scanner",
    icon: CreditCard,
    accentClass: "text-amber-600 bg-amber-50",
    subtitle: "OCR Scan",
  },
  {
    id: "chatbot",
    label: "Chatbot",
    href: "/dashboard/assistant",
    icon: MessageSquare,
    accentClass: "text-emerald-600 bg-emerald-50",
    subtitle: "Avtive AI",
  },
  {
    id: "auto-reminder",
    label: "Auto-Reminder",
    href: "/dashboard/reminders",
    icon: BellRing,
    accentClass: "text-violet-600 bg-violet-50",
    subtitle: "Scheduled",
  },
  {
    id: "linked-accounts",
    label: "Linked Accounts",
    href: "/dashboard/linked-accounts",
    icon: Link2,
    accentClass: "text-pink-600 bg-pink-50",
    subtitle: "OAuth",
  },
];

/**
 * Interactive 6-tile dashboard feature grid matching Avtive.pdf Page 10.
 * Every tile links directly to its implemented Individual User module.
 */
export function FeatureGrid() {
  return (
    <section aria-label="Workspace feature tiles">
      <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-4 xl:gap-x-[22px] xl:gap-y-[25px]">
        {DASHBOARD_TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.id}
              href={tile.href}
              className="group flex h-full min-h-[132px] min-w-0 flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-3 py-5 text-center shadow-2xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-sm sm:px-4 sm:py-6 xl:min-h-[158px]"
            >
              <span
                className={`mb-3 flex size-12 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${tile.accentClass}`}
              >
                <Icon className="size-6" />
              </span>
              <p className="max-w-full truncate text-sm font-medium text-gray-900 group-hover:text-[#335CFF]">
                {tile.label}
              </p>
              {tile.subtitle ? (
                <span className="mt-1 max-w-full truncate text-[11px] text-gray-400">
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
