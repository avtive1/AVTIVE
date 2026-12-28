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
import { ComingSoonBadge } from "@/components/ui/coming-soon-badge";
import { V1_FEATURE_STATUS, type V1FeatureKey } from "../v1-features";

const TILE_ICONS: Record<V1FeatureKey, LucideIcon> = {
  effortlessSharing: Share2,
  smartNotes: FileText,
  cardScanner: CreditCard,
  chatbot: MessageSquare,
  autoReminder: BellRing,
  linkedAccounts: Link2,
};

const DASHBOARD_TILE_ORDER: V1FeatureKey[] = [
  "effortlessSharing",
  "smartNotes",
  "cardScanner",
  "chatbot",
  "autoReminder",
  "linkedAccounts",
];

/**
 * Interactive 6-tile dashboard feature grid driven by `V1_FEATURE_STATUS`.
 * Active V1 modules link normally; paused/unconfigured modules are visibly
 * marked Coming Soon and completely non-interactive (mouse & keyboard).
 */
export function FeatureGrid() {
  return (
    <section aria-label="Workspace feature tiles">
      <div className="grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 xl:gap-5">
        {DASHBOARD_TILE_ORDER.map((featureKey) => {
          const tile = V1_FEATURE_STATUS[featureKey];
          const Icon = TILE_ICONS[featureKey];
          const comingSoon = tile.status === "coming_soon";

          if (comingSoon) {
            return (
              <div
                key={tile.key}
                role="group"
                aria-disabled="true"
                aria-label={`${tile.label} — Coming Soon`}
                title={tile.reason ?? "Coming soon in a future update"}
                className="relative flex h-full min-h-[144px] min-w-0 cursor-not-allowed flex-col items-center justify-center rounded-[14px] border border-[#E6EAF0] bg-[#F9FAFB] px-4 py-6 text-center opacity-80 select-none xl:min-h-[172px]"
              >
                <span className="mb-3.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <p className="max-w-full truncate text-sm font-medium leading-5 text-gray-500">
                  {tile.label}
                </p>
                <ComingSoonBadge className="mt-2" />
              </div>
            );
          }

          return (
            <Link
              key={tile.key}
              href={tile.href}
              className="group flex h-full min-h-[144px] min-w-0 flex-col items-center justify-center rounded-[14px] border border-[#E6EAF0] bg-white px-4 py-6 text-center shadow-[0_1px_3px_rgba(16,24,40,0.04)] transition-colors hover:border-[#335CFF]/35 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#335CFF]/20 xl:min-h-[172px]"
            >
              <span className="mb-3.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#335CFF]">
                <Icon className="size-5" />
              </span>
              <p className="max-w-full truncate text-sm font-medium leading-5 text-[#1F2937] group-hover:text-[#335CFF]">
                {tile.label}
              </p>
              <span className="mt-1 max-w-full truncate text-[11px] leading-4 text-[#98A2B3]">
                {tile.subtitle}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
