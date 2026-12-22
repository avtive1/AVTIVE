"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildMarketingToAppHref } from "../marketing-links";
import { AccessPopup } from "./AccessPopup";
import { GradientHeading } from "./GradientHeading";
import { HowIndividualWorks } from "./HowIndividualWorks";
import { HowTeamWorks } from "./HowTeamWorks";

interface HowItWorksProps {
  currentHost?: string;
}

export function HowItWorks({ currentHost = "" }: HowItWorksProps) {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<"individual" | "team">("individual");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const registerHref = buildMarketingToAppHref("/register", {
    accountType: activeTab === "team" ? "team" : "self",
    source: `marketing_howitworks_${activeTab}`,
    incomingParams: searchParams,
    currentHost,
  });

  return (
    <section id="howitworks" className="scroll-mt-20 md:mt-6">
      <div className="flex flex-col items-center">
        <GradientHeading
          heading="HOW IT WORKS"
          styles="max-w-[710px] text-center text-[30px] md:text-[50px]"
        />
        <p className="px-2 text-center text-lg font-medium text-graphite md:text-xl">
          Create your digital business card, customize it, and share it
          instantly by NFC or QR
        </p>
        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            setActiveTab(val === "team" ? "team" : "individual")
          }
          className="mt-[37px] w-full items-center"
        >
          <TabsList className="h-[49px] max-w-[calc(100vw-24px)]">
            <TabsTrigger className="h-[38px] w-[136px] sm:w-[159px]" value="individual">
              Individual
            </TabsTrigger>
            <TabsTrigger className="h-[38px] w-[136px] sm:w-[159px]" value="team">
              Team
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="individual"
            className="mt-5 w-full max-w-[1650px] px-6 md:mt-10 md:px-10 lg:px-20"
          >
            <HowIndividualWorks />
          </TabsContent>
          <TabsContent value="team" className="mt-5 w-full md:mt-10">
            <HowTeamWorks />
          </TabsContent>
        </Tabs>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-3 px-4 lg:mt-8">
        <Link
          href={registerHref}
          className="inline-flex h-12 items-center justify-center rounded-md bg-[#335CFF] px-6 text-base font-medium text-white transition-colors hover:bg-[#294EE0]"
        >
          {activeTab === "team"
            ? "Create Team Account"
            : "Create Your Free Digital Card"}
        </Link>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex h-12 cursor-pointer items-center justify-center rounded-md bg-[#EB5757] px-6 py-2 text-base font-medium text-white transition-colors hover:bg-[#d86862]"
        >
          Join the Digital Business Card Waitlist
        </button>
      </div>

      <AccessPopup
        isOpen={isModalOpen}
        handleModalClose={() => setIsModalOpen(false)}
        registerHref={registerHref}
        consentSource="marketing_howitworks_waitlist"
      />
    </section>
  );
}
