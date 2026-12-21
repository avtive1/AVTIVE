"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

function subscribeViewport(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

function getViewportWidth() {
  return window.innerWidth;
}

function getServerViewportWidth() {
  return 0;
}

const CARDS_DATA = [
  {
    id: 1,
    type: "digital" as const,
    title: "Smart Digital Business Card",
    features: [
      {
        icon: "/features/digital/QRcode.svg",
        text: "Instant sharing via QR code, NFC, and link",
      },
      {
        icon: "/features/digital/customize.svg",
        text: "Customizable profile with branding options",
      },
      {
        icon: "/features/digital/contacts.svg",
        text: "Auto-update ensures contacts always have your latest info",
      },
    ],
  },
  {
    id: 2,
    type: "ai-notes" as const,
    title: "AI Smart Notes and Auto-Reminders",
    features: [
      {
        icon: "/features/ai/note.svg",
        text: "Auto-record & note key details",
      },
      {
        icon: "/features/ai/followup.svg",
        text: "Smart follow-up reminders",
      },
    ],
  },
  {
    id: 3,
    type: "sharing-control" as const,
    title: "Effortless Sharing and Control",
    subtitle: "Enable/disable details anytime for privacy",
    switches: [
      { key: "profileInfo" as const, label: "Profile Information" },
      { key: "contactDetails" as const, label: "Contact Details" },
      { key: "portfolioLinks" as const, label: "Portfolio and Links" },
      { key: "presentation" as const, label: "Presentation" },
    ],
  },
  {
    id: 4,
    type: "ai-networking" as const,
    title: "AI Networking",
    subtitle:
      "Connect smarter with AI-driven contact management, instant follow-ups, and intelligent chat assistance.",
    animation: {
      src: "/features/gIdeas.svg",
      width: 45,
      height: 35,
      text: "Generating Ideas",
    },
  },
  {
    id: 5,
    type: "card-scanner" as const,
    title: "Card Scanner",
    subtitle: "Allow users to scan any traditional business card",
  },
];

export function BusinessCards() {
  const [switches, setSwitches] = useState({
    profileInfo: true,
    contactDetails: false,
    portfolioLinks: true,
    presentation: true,
  });
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoScrolling, setIsAutoScrolling] = useState(true);

  const windowWidth = useSyncExternalStore(
    subscribeViewport,
    getViewportWidth,
    getServerViewportWidth
  );

  const toggleSwitch = (key: keyof typeof switches) => {
    setSwitches((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getCardsPerView = () => {
    if (windowWidth === 0) return 2;
    if (windowWidth >= 1900) return 5;
    if (windowWidth >= 1536) return 4;
    if (windowWidth >= 1280) return 4;
    if (windowWidth >= 1024) return 3;
    return 2;
  };

  const getTransformPercentage = () => {
    return currentSlide * (100 / getCardsPerView());
  };

  const goToNext = () => {
    setCurrentSlide((prev) => (prev + 1) % CARDS_DATA.length);
    setIsAutoScrolling(false);
    setTimeout(() => setIsAutoScrolling(true), 5000);
  };

  const goToPrev = () => {
    setCurrentSlide(
      (prev) => (prev - 1 + CARDS_DATA.length) % CARDS_DATA.length
    );
    setIsAutoScrolling(false);
    setTimeout(() => setIsAutoScrolling(true), 5000);
  };

  useEffect(() => {
    if (!isAutoScrolling) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % CARDS_DATA.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [isAutoScrolling]);

  const cardSizeStyle = {
    width: "320px",
    height: "360px",
    minWidth: "320px",
    maxWidth: "320px",
    minHeight: "360px",
    maxHeight: "360px",
  };

  const renderCard = (cardData: (typeof CARDS_DATA)[number]) => {
    switch (cardData.type) {
      case "digital":
        return (
          <Card
            className="flex flex-col rounded-[24px] border-2 border-[#EBEBEB] bg-[#F7F7F7]"
            style={cardSizeStyle}
          >
            <CardHeader>
              <CardTitle className="text-[24px] leading-tight font-bold">
                {cardData.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="-mt-3 flex-1 space-y-3">
              {cardData.features.map((feature, idx) => (
                <div
                  key={idx}
                  className="flex items-center space-x-4 rounded-xl bg-white px-5 py-3"
                >
                  <Image
                    src={feature.icon}
                    width={28}
                    height={28}
                    alt=""
                    priority
                  />
                  <p className="text-[15px] leading-tight">{feature.text}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        );

      case "ai-notes":
        return (
          <Card
            className="flex flex-col rounded-[24px] border-2 border-[#EBEBEB] bg-[#F7F7F7]"
            style={cardSizeStyle}
          >
            <CardHeader>
              <div className="relative mb-4 h-[80px] w-full">
                <Image
                  src="/features/ai/audio.svg"
                  fill
                  alt="AI audio waveform"
                  className="object-cover"
                  priority
                />
              </div>
              <CardTitle className="text-[20px] leading-tight font-bold">
                {cardData.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="-mt-2 flex-1 space-y-3">
              {cardData.features.map((feature, idx) => (
                <div
                  key={idx}
                  className="flex items-center space-x-4 rounded-xl bg-white px-5 py-3"
                >
                  <Image
                    src={feature.icon}
                    width={28}
                    height={28}
                    alt=""
                    priority
                  />
                  <p className="text-[15px] leading-tight">{feature.text}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        );

      case "sharing-control":
        return (
          <Card
            className="flex flex-col rounded-[24px] border-2 border-[#EBEBEB] bg-[#F7F7F7]"
            style={cardSizeStyle}
          >
            <CardHeader>
              <CardTitle className="text-[20px] leading-tight font-bold">
                {cardData.title}
              </CardTitle>
              <p className="text-[15px] text-black">{cardData.subtitle}</p>
            </CardHeader>
            <CardContent className="-mt-3 flex-1 space-y-2">
              {cardData.switches.map((switchItem) => (
                <div
                  key={switchItem.key}
                  className="flex items-center justify-between rounded-lg bg-white px-5 py-3"
                >
                  <span className="text-[15px]">{switchItem.label}</span>
                  <Switch
                    aria-label={switchItem.label}
                    checked={switches[switchItem.key]}
                    onCheckedChange={() => toggleSwitch(switchItem.key)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        );

      case "ai-networking":
        return (
          <Card
            className="relative flex flex-col rounded-[24px] border-2 border-[#EBEBEB] bg-[#F7F7F7]"
            style={cardSizeStyle}
          >
            <CardHeader className="pb-4">
              <CardTitle className="text-[20px] leading-tight font-bold">
                {cardData.title}
              </CardTitle>
              <p className="text-[15px] leading-tight text-black">
                {cardData.subtitle}
              </p>
            </CardHeader>
            <CardContent className="flex-1">
              <div className="mb-20 w-full space-y-3">
                <div className="h-12 rounded-lg bg-white px-5 py-3" />
                <div className="h-10 rounded-lg bg-white px-5 py-3" />
                <div className="h-8 rounded-lg bg-white px-5 py-3 opacity-70" />
                <div className="h-4 rounded-lg bg-white px-5 py-3 opacity-50" />
              </div>
            </CardContent>
            <div className="absolute top-[58%] left-1/2 -translate-x-1/2">
              <div className="flex justify-center">
                <motion.div
                  animate={{ scale: [1, 1.3, 1] }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <Image
                    src={cardData.animation.src}
                    width={45}
                    height={35}
                    alt="AI generating ideas"
                    priority
                  />
                </motion.div>
              </div>
              <p className="mt-2 text-center text-[12px]">
                {cardData.animation.text}
              </p>
            </div>
          </Card>
        );

      case "card-scanner":
        return (
          <Card
            className="flex flex-col rounded-[24px] border-2 border-[#EBEBEB] bg-[#F7F7F7]"
            style={cardSizeStyle}
          >
            <CardHeader>
              <CardTitle className="text-[24px] leading-tight font-bold">
                {cardData.title}
              </CardTitle>
              <p className="text-[15px] text-black">{cardData.subtitle}</p>
            </CardHeader>
            <CardContent className="mt-4 flex flex-1 items-center justify-center">
              <div className="flex w-4/5 justify-center rounded-tl-3xl rounded-tr-3xl bg-white">
                <Image
                  src="/card-section.svg"
                  width={250}
                  height={200}
                  alt="Card scanner preview"
                  priority
                />
              </div>
            </CardContent>
          </Card>
        );
    }
  };

  const extendedCards = [...CARDS_DATA, ...CARDS_DATA, ...CARDS_DATA];

  return (
    <div className="mx-auto mt-[30px] w-[95%] px-4 py-8 select-none md:mt-[97px]">
      {/* Mobile Vertical Stack */}
      <div className="block md:hidden">
        <div className="flex flex-col items-center gap-6">
          {CARDS_DATA.map((cardData) => (
            <div key={cardData.id} style={{ width: "320px" }}>
              {renderCard(cardData)}
            </div>
          ))}
        </div>
      </div>

      {/* Desktop Animated Carousel */}
      <div className="relative hidden md:block">
        <div className="absolute -bottom-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
          <Button
            type="button"
            aria-label="Previous feature card"
            onClick={goToPrev}
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-lg border-2 border-[#EBEBEB] bg-[#F7F7F7] transition-all duration-200 hover:scale-110 hover:bg-gray-50"
          >
            <ChevronLeft className="size-7 text-black" />
          </Button>

          <Button
            type="button"
            aria-label="Next feature card"
            onClick={goToNext}
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-lg border-2 border-[#EBEBEB] bg-[#F7F7F7] transition-all duration-200 hover:scale-110 hover:bg-gray-50"
          >
            <ChevronRight className="size-7 text-black" />
          </Button>
        </div>

        <div className="pointer-events-none absolute top-0 left-0 z-10 h-full w-20 bg-gradient-to-r from-white to-transparent" />
        <div className="pointer-events-none absolute top-0 right-0 z-10 h-full w-20 bg-gradient-to-l from-white to-transparent" />

        <div className="relative overflow-hidden">
          <div
            className="flex transition-transform duration-500 ease-in-out"
            style={{
              transform: `translateX(-${getTransformPercentage()}%)`,
            }}
          >
            {extendedCards.map((cardData, index) => (
              <div
                key={`${cardData.id}-${Math.floor(index / CARDS_DATA.length)}`}
                className="shrink-0 px-2"
                style={{ width: "340px", minWidth: "340px", maxWidth: "340px" }}
              >
                {renderCard(cardData)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
