"use client";

import { useState } from "react";
import { CheckCircle2, Star } from "lucide-react";

type PublicRecommendationFormProps = {
  token: string;
  recipientName: string;
  relationship: string;
  position: string;
  requestMessage?: string | null;
  defaultRecommenderName?: string | null;
};

export function PublicRecommendationForm({
  token,
  recipientName,
  relationship,
  position,
  requestMessage,
  defaultRecommenderName,
}: PublicRecommendationFormProps) {
  const [recommenderName, setRecommenderName] = useState(
    defaultRecommenderName ?? ""
  );
  const [recommenderPosition, setRecommenderPosition] = useState("");
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/public/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          recommenderName: recommenderName.trim(),
          recommenderPosition: recommenderPosition.trim(),
          rating,
          content: content.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not submit your recommendation.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Network error while submitting your recommendation.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <h2 className="mt-3 text-lg font-semibold text-gray-900">
          Recommendation Submitted
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Thank you for endorsing {recipientName}. Your recommendation is now
          pending their review before appearing on their public Avtive card.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-950">
        <p className="font-semibold">
          {recipientName} asked for your recommendation
        </p>
        <p className="mt-0.5 text-blue-900/80">
          Context: {relationship} · {position}
        </p>
        {requestMessage ? (
          <p className="mt-2 italic text-blue-950">&ldquo;{requestMessage}&rdquo;</p>
        ) : null}
      </div>

      <div>
        <label className="text-xs font-medium text-gray-700">
          Your Full Name *
        </label>
        <input
          type="text"
          required
          value={recommenderName}
          onChange={(e) => setRecommenderName(e.target.value)}
          placeholder="Your full name"
          className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
        />
      </div>

      <div>
        <label className="text-xs font-medium text-gray-700">
          Your Role / Title *
        </label>
        <input
          type="text"
          required
          value={recommenderPosition}
          onChange={(e) => setRecommenderPosition(e.target.value)}
          placeholder="e.g. VP of Product at Acme"
          className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
        />
      </div>

      <div>
        <span className="text-xs font-medium text-gray-700">
          Star Rating *
        </span>
        <div className="mt-1.5 flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              aria-label={`${star} star${star > 1 ? "s" : ""}`}
              onClick={() => setRating(star)}
              className="rounded-md p-1 transition-transform hover:scale-110"
            >
              <Star
                className={`size-6 ${
                  star <= rating
                    ? "fill-amber-400 text-amber-400"
                    : "text-gray-300"
                }`}
              />
            </button>
          ))}
          <span className="ml-1 text-xs font-medium text-gray-600">
            {rating} / 5
          </span>
        </div>
      </div>

      <div>
        <label className="text-xs font-medium text-gray-700">
          Your Recommendation *
        </label>
        <textarea
          rows={5}
          required
          minLength={20}
          maxLength={2000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`Share what it was like working with ${recipientName}...`}
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-gray-800 focus:border-[#335CFF] focus:outline-none"
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#335CFF] text-sm font-semibold text-white hover:bg-[#294EE0] disabled:opacity-50"
      >
        {submitting ? "Submitting..." : "Submit Recommendation"}
      </button>
    </form>
  );
}
