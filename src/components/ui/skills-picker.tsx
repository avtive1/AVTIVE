"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { Pencil, Plus, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ExtractedSkillItem } from "@/features/onboarding/onboarding.types";
import {
  searchSuggestedSkills,
  SKILL_CATEGORIES,
  type SkillCategory,
} from "@/lib/validation/skills-catalog";

type SkillsPickerProps = {
  skills: ExtractedSkillItem[];
  onChange: (next: ExtractedSkillItem[]) => void;
  maxSkills?: number;
  maxFeatured?: number;
  allowInlineEdit?: boolean;
  inputId?: string;
  compact?: boolean;
};

/**
 * Reusable searchable, categorized Skills Picker with custom skill entry,
 * duplicate prevention, optional inline editing, and featured skill toggling.
 * Preserves the existing `ExtractedSkillItem[]` JSON data format.
 */
export function SkillsPicker({
  skills,
  onChange,
  maxSkills = 20,
  maxFeatured = 5,
  allowInlineEdit = false,
  inputId = "skills-picker-input",
  compact = false,
}: SkillsPickerProps) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    SkillCategory | "All"
  >("All");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [error, setError] = useState("");

  const featuredCount = skills.filter((s) => s.featured).length;
  const selectedNames = useMemo(() => skills.map((s) => s.name), [skills]);

  const suggestions = useMemo(
    () =>
      searchSuggestedSkills(query, selectedCategory, selectedNames).slice(
        0,
        compact ? 10 : 16
      ),
    [query, selectedCategory, selectedNames, compact]
  );

  const addSkillName = (rawName: string) => {
    const clean = rawName.trim();
    setError("");
    if (!clean) return;
    if (clean.length > 50) {
      setError("Each skill must be 50 characters or fewer.");
      return;
    }
    if (skills.length >= maxSkills) {
      setError(`You can add up to ${maxSkills} skills.`);
      return;
    }
    if (skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      setError(`"${clean}" is already in your skills list.`);
      return;
    }

    onChange([
      ...skills,
      {
        id: `skill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        featured: featuredCount < maxFeatured,
      },
    ]);
    setQuery("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkillName(query);
    }
  };

  const handleToggleFeatured = (skillId: string) => {
    setError("");
    const target = skills.find((s) => s.id === skillId);
    if (!target) return;
    if (!target.featured && featuredCount >= maxFeatured) {
      setError(`You can feature up to ${maxFeatured} skills on your card.`);
      return;
    }
    onChange(
      skills.map((s) =>
        s.id === skillId ? { ...s, featured: !s.featured } : s
      )
    );
  };

  const handleRemove = (skillId: string) => {
    setError("");
    onChange(skills.filter((s) => s.id !== skillId));
    if (editingId === skillId) {
      setEditingId(null);
      setEditingValue("");
    }
  };

  const handleSaveEdit = (skillId: string) => {
    const clean = editingValue.trim();
    setError("");
    if (!clean) {
      setError("Skill name cannot be empty.");
      return;
    }
    if (
      skills.some(
        (s) => s.id !== skillId && s.name.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setError(`"${clean}" is already in your skills list.`);
      return;
    }
    onChange(
      skills.map((s) => (s.id === skillId ? { ...s, name: clean } : s))
    );
    setEditingId(null);
    setEditingValue("");
  };

  return (
    <div className="space-y-3">
      {/* Search + Custom Add Row */}
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
          <Input
            id={inputId}
            type="text"
            maxLength={50}
            value={query}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setError("");
              setShowSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search suggested skills or type a custom skill..."
            className="h-10 rounded-xl border-gray-200 bg-white pl-9 text-sm"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={!query.trim() || skills.length >= maxSkills}
          onClick={() => addSkillName(query)}
          className="h-10 shrink-0 rounded-xl border-gray-200 px-3.5 text-xs font-medium"
        >
          <Plus className="size-3.5" />
          <span>Add</span>
        </Button>
      </div>

      {/* Category Filter Pills + Suggested Skills Catalogue */}
      <div className="space-y-2 rounded-xl border border-gray-200/80 bg-[#F9FAFB] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-gray-700">
            Suggested Skills
          </span>
          <button
            type="button"
            onClick={() => setShowSuggestions((v) => !v)}
            className="text-[11px] font-medium text-[#335CFF] hover:underline"
          >
            {showSuggestions ? "Hide catalogue" : "Browse categories"}
          </button>
        </div>

        {showSuggestions || query.trim().length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(["All", ...SKILL_CATEGORIES] as const).map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-[#335CFF] text-white"
                        : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {suggestions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((item) => (
                  <button
                    key={`${item.category}:${item.name}`}
                    type="button"
                    disabled={skills.length >= maxSkills}
                    onClick={() => addSkillName(item.name)}
                    className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 transition-colors hover:border-[#335CFF] hover:bg-blue-50/50 hover:text-[#335CFF] disabled:opacity-50"
                  >
                    <Plus className="size-3 text-gray-400" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                No matching catalogue suggestions — press{" "}
                <strong>Add</strong> to save{" "}
                <span className="font-medium text-gray-800">
                  &ldquo;{query.trim()}&rdquo;
                </span>{" "}
                as a custom skill.
              </p>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-gray-500">
            Click &ldquo;Browse categories&rdquo; or start typing to pick from
            12 professional categories or add any custom skill.
          </p>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}

      {/* Selected Skills Chips */}
      {skills.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-200 bg-white px-3 py-2.5 text-xs text-gray-500">
          No skills added yet. Choose suggestions above or enter your own.
        </p>
      ) : (
        <div className="space-y-1.5">
          <p className="text-[11px] text-gray-500">
            Star up to {maxFeatured} featured skills to highlight on your
            digital card ({featuredCount}/{maxFeatured} featured).
          </p>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) =>
              allowInlineEdit && editingId === skill.id ? (
                <div
                  key={skill.id}
                  className="inline-flex items-center gap-1 rounded-full border border-[#335CFF] bg-blue-50/40 px-2 py-0.5"
                >
                  <input
                    type="text"
                    maxLength={50}
                    aria-label="Edit skill name"
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveEdit(skill.id);
                      } else if (e.key === "Escape") {
                        setEditingId(null);
                      }
                    }}
                    className="w-28 bg-transparent text-xs text-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(skill.id)}
                    className="text-[11px] font-semibold text-[#335CFF] hover:underline"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel skill edit"
                    onClick={() => setEditingId(null)}
                    className="text-gray-400 hover:text-gray-700"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : (
                <span
                  key={skill.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                    skill.featured
                      ? "border-blue-200 bg-blue-50 text-[#335CFF]"
                      : "border-gray-200 bg-gray-50 text-gray-700"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={
                      skill.featured
                        ? `Unfeature ${skill.name}`
                        : `Feature ${skill.name}`
                    }
                    onClick={() => handleToggleFeatured(skill.id)}
                    className={
                      skill.featured
                        ? "text-[#335CFF]"
                        : "text-gray-400 hover:text-[#335CFF]"
                    }
                  >
                    <Star
                      className={`size-3 ${skill.featured ? "fill-current" : ""}`}
                    />
                  </button>
                  <span>{skill.name}</span>
                  {allowInlineEdit ? (
                    <button
                      type="button"
                      aria-label={`Edit skill ${skill.name}`}
                      onClick={() => {
                        setEditingId(skill.id);
                        setEditingValue(skill.name);
                        setError("");
                      }}
                      className="text-gray-400 hover:text-[#335CFF]"
                    >
                      <Pencil className="size-3" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Remove skill ${skill.name}`}
                    onClick={() => handleRemove(skill.id)}
                    className="text-gray-400 hover:text-red-600"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
