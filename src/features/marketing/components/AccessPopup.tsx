"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import confetti from "canvas-confetti";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GradientHeading } from "./GradientHeading";
import { SuccessModal } from "./SuccessModal";

interface AccessPopupProps {
  handleModalClose: () => void;
  isOpen: boolean;
  registerHref: string;
  consentSource?: string;
}

const ROLE_OPTIONS = [
  "Student",
  "Freelance/Self Employeed",
  "Employee",
  "Business Owner / Founder",
  "Other",
] as const;

export function AccessPopup({
  handleModalClose,
  isOpen,
  registerHref,
  consentSource = "marketing_waitlist_modal",
}: AccessPopupProps) {
  const [isSuccess, setIsSuccess] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    role: "",
    website: "", // honeypot anti-spam trap (hidden from real users)
  });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [errors, setErrors] = useState({
    name: "",
    email: "",
    phone: "",
    role: "",
  });

  const triggerConfetti = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
    });

    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ["#EB5757", "#FFD700", "#00CED1"],
      });
    }, 200);

    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ["#EB5757", "#FFD700", "#00CED1"],
      });
    }, 400);
  };

  const validatePhoneNumber = (phone: string): boolean => {
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10 || cleanPhone.length > 15) return false;
    const phoneRegex = /^[\+]?[1-9][\d]{0,15}$|^[\+]?[(]?[\d\s\-\(\)]{10,}$/;
    return phoneRegex.test(phone.trim());
  };

  const validateClientForm = () => {
    const nextErrors = { name: "", email: "", phone: "", role: "" };

    if (!formData.name.trim()) {
      nextErrors.name = "Name is required";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      nextErrors.email = "Email is required";
    } else if (!emailRegex.test(formData.email.trim())) {
      nextErrors.email = "Please enter a valid email address";
    }

    if (!formData.phone.trim()) {
      nextErrors.phone = "Phone number is required";
    } else if (!validatePhoneNumber(formData.phone)) {
      nextErrors.phone = "Please enter a valid phone number";
    }

    if (!formData.role) {
      nextErrors.role = "Role is required";
    }

    setErrors(nextErrors);
    return !Object.values(nextErrors).some(Boolean);
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    const filteredValue =
      name === "phone" ? value.replace(/[^0-9\s\-\(\)\+]/g, "") : value;

    setFormData((prev) => ({ ...prev, [name]: filteredValue }));
    if (name in errors && errors[name as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (formError) setFormError("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!validateClientForm()) return;

    setLoading(true);
    try {
      const searchParams =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();

      const res = await fetch("/api/marketing/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          role: formData.role,
          website: formData.website,
          consentSource,
          utmSource: searchParams.get("utm_source") || undefined,
          utmMedium: searchParams.get("utm_medium") || undefined,
          utmCampaign: searchParams.get("utm_campaign") || undefined,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        fieldErrors?: Partial<typeof errors>;
      };

      if (!res.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setErrors((prev) => ({ ...prev, ...payload.fieldErrors }));
        }
        setFormError(
          payload.error ||
            "We couldn't save your waitlist request right now. Please try again."
        );
        return;
      }

      setFormData({ name: "", email: "", phone: "", role: "", website: "" });
      triggerConfetti();
      setTimeout(() => setIsSuccess(true), 100);
    } catch {
      setFormError(
        "Unable to reach the waitlist service right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSuccessClose = () => {
    setIsSuccess(false);
    handleModalClose();
  };

  return (
    <>
      <Dialog
        open={isOpen && !isSuccess}
        onOpenChange={(open) => {
          if (!open) handleModalClose();
        }}
      >
        <DialogContent className="w-[95%] rounded-2xl bg-white px-4 py-8 md:w-[60%] md:max-w-[600px] md:px-14 md:py-10">
          <DialogTitle className="sr-only">
            Early Access Waitlist Form
          </DialogTitle>
          <div className="flex flex-col items-center">
            <div className="relative h-[60px] w-[160px] shrink-0 md:h-[60px] md:w-[180px]">
              <Image src="/full_logo.svg" alt="Avtive Logo" fill priority />
            </div>
            <GradientHeading
              heading="EARLY ACCESS!"
              styles="mt-2 max-w-[520px] py-2 text-center text-[30px] md:mt-5 md:text-[42px]"
            />
            <p className="text-center text-sm text-graphite md:text-base">
              Join the Waitlist Today! Be among the first to experience Avtive
              with priority access &amp; exclusive perks.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {formError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            {/* Hidden honeypot field to block automated spam bots */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="waitlist-website">Website</label>
              <input
                id="waitlist-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={formData.website}
                onChange={handleChange}
              />
            </div>

            <div>
              <Input
                type="text"
                placeholder="Your Name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`rounded-md border-gray-300 px-4 py-5 ${
                  errors.name ? "border-red-500 focus:border-red-500" : ""
                }`}
                required
              />
              {errors.name ? (
                <p className="mt-1 ml-1 text-xs text-red-500">{errors.name}</p>
              ) : null}
            </div>

            <div>
              <Input
                type="email"
                placeholder="Email Address"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className={`rounded-md border-gray-300 px-4 py-5 ${
                  errors.email ? "border-red-500 focus:border-red-500" : ""
                }`}
                required
              />
              {errors.email ? (
                <p className="mt-1 ml-1 text-xs text-red-500">{errors.email}</p>
              ) : null}
            </div>

            <div>
              <Input
                type="tel"
                placeholder="Phone Number"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                className={`rounded-md border-gray-300 px-4 py-5 ${
                  errors.phone ? "border-red-500 focus:border-red-500" : ""
                }`}
                required
              />
              {errors.phone ? (
                <p className="mt-1 ml-1 text-xs text-red-500">{errors.phone}</p>
              ) : null}
            </div>

            <div>
              <div className="relative">
                <select
                  name="role"
                  aria-label="Role"
                  value={formData.role}
                  onChange={handleChange}
                  className={`h-[45px] w-full appearance-none rounded-md border border-gray-300 bg-white px-4 pr-12 text-base md:text-sm ${
                    formData.role ? "text-black" : "text-muted-foreground"
                  } ${
                    errors.role ? "border-red-500 focus:border-red-500" : ""
                  }`}
                  required
                >
                  <option value="" disabled>
                    Role
                  </option>
                  {ROLE_OPTIONS.map((roleOption) => (
                    <option
                      key={roleOption}
                      value={roleOption}
                      style={{ color: "#000" }}
                    >
                      {roleOption}
                    </option>
                  ))}
                </select>
                <svg
                  className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-black"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 10.94l3.71-3.71a.75.75 0 1 1 1.06 1.06l-4.24 4.25a.75.75 0 0 1-1.06 0L5.21 8.29a.75.75 0 0 1 .02-1.08Z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              {errors.role ? (
                <p className="mt-1 ml-1 text-xs text-red-500">{errors.role}</p>
              ) : null}
            </div>

            <div className="flex w-full flex-col items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="mt-3 inline-flex h-12 cursor-pointer items-center justify-center rounded-md bg-[#EB5757] px-6 py-2 text-base font-medium text-white transition-colors hover:bg-[#d86862] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Submitting..." : "Request Early Access"}
              </button>
              <p className="text-center text-xs text-graphite">
                Joining the waitlist does not create a login account.{" "}
                <Link
                  href={registerHref}
                  onClick={handleModalClose}
                  className="font-semibold text-deepblue underline underline-offset-2"
                >
                  Create an Avtive account instead
                </Link>
              </p>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <SuccessModal
        open={isSuccess}
        onOpenChange={(open) => {
          if (!open) handleSuccessClose();
        }}
        registerHref={registerHref}
      />
    </>
  );
}
