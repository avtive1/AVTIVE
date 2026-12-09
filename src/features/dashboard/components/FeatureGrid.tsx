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
  icon: LucideIcon;
  accentClass: string;
};

const DASHBOARD_TILES: FeatureTile[] = [
  {
    id: "effortless-sharing",
    label: "Effortless Sharing",
    icon: Share2,
    accentClass: "text-rose-500 bg-rose-50",
  },
  {
    id: "smart-notes",
    label: "Smart Notes",
    icon: FileText,
    accentClass: "text-sky-600 bg-sky-50",
  },
  {
    id: "card-scanner",
    label: "Card Scanner",
    icon: CreditCard,
    accentClass: "text-amber-600 bg-amber-50",
  },
  {
    id: "chatbot",
    label: "Chatbot",
    icon: MessageSquare,
    accentClass: "text-emerald-600 bg-emerald-50",
  },
  {
    id: "auto-reminder",
    label: "Auto-Reminder",
    icon: BellRing,
    accentClass: "text-violet-600 bg-violet-50",
  },
  {
    id: "linked-accounts",
    label: "Linked Accounts",
    icon: Link2,
    accentClass: "text-pink-600 bg-pink-50",
  },
];

/**
 * Non-interactive preview tiles mirroring Avtive.pdf Page 10 layout without claiming functionality.
 */
export function FeatureGrid() {
  return (
    <section aria-label="Workspace feature tiles">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {DASHBOARD_TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.id}
              aria-disabled="true"
              className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-4 py-6 text-center opacity-80"
            >
              <span
                className={`mb-2.5 flex size-9 items-center justify-center rounded-lg ${tile.accentClass}`}
              >
                <Icon className="size-4" />
              </span>
              <p className="text-sm font-medium text-gray-800">{tile.label}</p>
              <span className="mt-1.5 rounded bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                Not enabled
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
