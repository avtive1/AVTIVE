"use client";

import { useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Clock, History, UserPlus } from "lucide-react";

type ConnectionTab = "history" | "status" | "follow-up";

const EMPTY_TAB_COPY: Record<
  ConnectionTab,
  { heading: string; description: string }
> = {
  history: {
    heading: "No connection history yet",
    description:
      "Your verified card exchanges and event connections will appear here once sharing and lead tracking are connected.",
  },
  status: {
    heading: "No connection status updates",
    description:
      "Connection status records will display here once lead management is enabled.",
  },
  "follow-up": {
    heading: "No follow-ups scheduled",
    description:
      "Follow-up tasks from shared cards will appear here when lead workflows are active.",
  },
};

function buildWeekDays(offsetWeeks: number) {
  const today = new Date();
  const center = new Date(today);
  center.setDate(today.getDate() + offsetWeeks * 7);

  const monthLabel = center.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });

  const days = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(center);
    date.setDate(center.getDate() + (index - 2));
    return {
      iso: date.toISOString().slice(0, 10),
      weekday: date.toLocaleDateString("en-US", { weekday: "short" }),
      dayNumber: String(date.getDate()).padStart(2, "0"),
      isToday: index === 2 && offsetWeeks === 0,
    };
  });

  return { monthLabel, days };
}

/**
 * Right-hand connection history panel matching Avtive.pdf Page 10 with honest empty state.
 */
export function ConnectionHistoryWidget() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(2);
  const [activeTab, setActiveTab] = useState<ConnectionTab>("history");

  const { monthLabel, days } = useMemo(
    () => buildWeekDays(weekOffset),
    [weekOffset]
  );

  const emptyState = EMPTY_TAB_COPY[activeTab];

  return (
    <section
      aria-labelledby="connection-history-heading"
      className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-gray-500" />
          <h2
            id="connection-history-heading"
            className="text-sm font-semibold text-gray-900 sm:text-base"
          >
            Connection History
          </h2>
        </div>
        <span className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-400">
          See All
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg bg-[#F9FAFB] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setWeekOffset((prev) => prev - 1)}
          aria-label="Previous week"
          className="inline-flex size-6 items-center justify-center rounded bg-white text-gray-500 shadow-2xs hover:text-gray-900"
        >
          <ChevronLeft className="size-3.5" />
        </button>
        <span className="text-xs font-medium text-gray-800">{monthLabel}</span>
        <button
          type="button"
          onClick={() => setWeekOffset((prev) => prev + 1)}
          aria-label="Next week"
          className="inline-flex size-6 items-center justify-center rounded bg-white text-gray-500 shadow-2xs hover:text-gray-900"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-1">
        {days.map((day, index) => {
          const selected = selectedDayIndex === index;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setSelectedDayIndex(index)}
              className={`flex flex-col items-center rounded-lg py-2 transition-colors ${
                selected
                  ? "bg-[#335CFF] text-white"
                  : "text-gray-700 hover:bg-gray-50"
              }`}
            >
              <span
                className={`text-[11px] ${
                  selected ? "text-blue-100" : "text-gray-400"
                }`}
              >
                {day.weekday}
              </span>
              <span className="mt-0.5 text-xs font-semibold">
                {day.dayNumber}
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tablist"
        aria-label="Connection filters"
        className="mt-4 grid grid-cols-3 border-b border-gray-200 text-xs font-medium"
      >
        {(
          [
            { id: "history", label: "History", Icon: History },
            { id: "status", label: "Status", Icon: Clock },
            { id: "follow-up", label: "Follow-up", Icon: UserPlus },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`-mb-px flex items-center justify-center gap-1 border-b-2 py-2.5 transition-colors ${
                active
                  ? "border-[#335CFF] text-gray-900"
                  : "border-transparent text-gray-400 hover:text-gray-700"
              }`}
            >
              <Icon className={`size-3.5 ${active ? "text-[#335CFF]" : ""}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-[#F9FAFB] px-5 py-10 text-center">
        <Calendar className="mb-2.5 size-6 text-gray-400" />
        <p className="text-sm font-medium text-gray-800">{emptyState.heading}</p>
        <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-gray-500">
          {emptyState.description}
        </p>
      </div>
    </section>
  );
}
