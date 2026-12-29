"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";

function subscribeViewport(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

function getClientViewportWidth() {
  return window.innerWidth;
}

function getServerViewportWidth() {
  return 0;
}

export function ScrollAnimation() {
  const [animationProgress, setAnimationProgress] = useState(0);
  const viewportWidth = useSyncExternalStore(
    subscribeViewport,
    getClientViewportWidth,
    getServerViewportWidth
  );
  const isClient = viewportWidth > 0;
  const isMobile = viewportWidth > 0 && viewportWidth < 640;
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isClient) return;

    const handleScroll = () => {
      if (!sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const windowHeight = window.innerHeight;
      const windowWidth = window.innerWidth;
      const sectionTop = rect.top;
      const sectionHeight = rect.height;

      let start = windowHeight * 0.2;
      let end = windowHeight * 0.8;
      if (windowWidth >= 768 && windowWidth <= 1279) {
        start = windowHeight * 0.2;
        end = windowHeight * 1.1;
      } else if (windowWidth >= 1279 && windowWidth <= 1695) {
        start = windowHeight * 0.25;
        end = windowHeight * 1.0;
      } else if (windowWidth >= 1696) {
        start = windowHeight * 0.3;
        end = windowHeight * 1.0;
      }

      let progress = 0;
      if (sectionTop <= start && sectionTop >= -sectionHeight + end) {
        const total = start - (-sectionHeight + end);
        const current = start - sectionTop;
        progress = Math.max(0, Math.min(1, current / total));
      } else if (sectionTop < -sectionHeight + end) {
        progress = 1;
      }

      setAnimationProgress(progress);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isClient]);

  const getHandPositions = () => {
    if (!isClient) return { leftHandX: -20, rightHandX: 60 };
    const width = viewportWidth;
    if (width >= 300 && width <= 400) {
      return {
        leftHandX: -40 + animationProgress * 30,
        rightHandX: 80 - animationProgress * 70,
      };
    }
    if (width > 400 && width <= 768) {
      return {
        leftHandX: -30 + animationProgress * 26,
        rightHandX: 70 - animationProgress * 65,
      };
    }
    if (width > 768 && width <= 1279) {
      return {
        leftHandX: -20 + animationProgress * 18,
        rightHandX: 60 - animationProgress * 40,
      };
    }
    if (width > 1279 && width <= 1365) {
      return {
        leftHandX: -20 + animationProgress * 20,
        rightHandX: 60 - animationProgress * 35,
      };
    }
    if (width > 1365 && width <= 1439) {
      return {
        leftHandX: -20 + animationProgress * 24,
        rightHandX: 60 - animationProgress * 45,
      };
    }
    if (width > 1439 && width <= 1499) {
      return {
        leftHandX: -20 + animationProgress * 23,
        rightHandX: 60 - animationProgress * 46,
      };
    }
    if (width > 1499 && width <= 1600) {
      return {
        leftHandX: -20 + animationProgress * 23,
        rightHandX: 60 - animationProgress * 56,
      };
    }
    if (width > 1600 && width <= 1695) {
      return {
        leftHandX: -20 + animationProgress * 24,
        rightHandX: 60 - animationProgress * 58,
      };
    }
    return {
      leftHandX: -20 + animationProgress * 25,
      rightHandX: 60 - animationProgress * 60,
    };
  };

  const { leftHandX, rightHandX } = getHandPositions();

  if (!isClient) {
    return (
      <section className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-white">
        <div className="mx-auto w-full max-w-[2000px] pt-40">
          <div className="relative mx-auto h-[280px] max-w-[2000px] overflow-hidden sm:h-[520px] md:h-[790px]">
            <div className="absolute top-1/2 left-1/2 z-0 h-[250px] w-[250px] -translate-x-1/2 -translate-y-1/2 sm:h-[400px] sm:w-[400px]">
              <Image src="/launching/diamond.svg" alt="Avtive diamond" fill loading="lazy" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      className="relative flex h-[50vh] items-center justify-center overflow-x-hidden bg-white sm:min-h-screen"
    >
      <div className="mx-auto w-full max-w-[2000px]">
        {!isMobile ? (
          /* Desktop / Tablet (>= 640px) */
          <div className="relative mx-auto h-[520px] max-w-[2000px] overflow-hidden md:h-[790px]">
            <div className="absolute top-1/2 left-1/2 z-0 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2">
              <Image src="/launching/diamond.svg" alt="Avtive diamond" fill loading="lazy" />
            </div>
            <div
              className="absolute top-10 right-0 z-10 h-[300px] w-[460px] md:top-60 md:h-[360px] md:w-[770px] lg:w-[700px] xl:h-[400px] xl:w-[900px]"
              style={{
                transform: `translateX(${rightHandX}%)`,
                transition: "transform 0.3s ease-out",
                transformOrigin: "right top",
              }}
            >
              <Image
                src="/launching/righthand.png"
                alt="Right hand sharing digital business card"
                fill
                loading="lazy"
                sizes="(max-width: 768px) 460px, (max-width: 1280px) 770px, 900px"
              />
            </div>
            <div
              className="absolute bottom-0 z-10 h-[300px] w-[460px] md:bottom-17 md:h-[360px] md:w-[770px] lg:w-[700px] xl:w-[830px] 2xl:bottom-4 2xl:h-[430px] 2xl:w-[950px]"
              style={{
                left: "0",
                width: "140%",
                transform: `translateX(${leftHandX}%)`,
                transition: "transform 0.3s ease-out",
                transformOrigin: "left bottom",
              }}
            >
              <div className="relative h-full w-full">
                <Image
                  src="/launching/lefthand.png"
                  alt="Left hand sharing digital business card"
                  fill
                  loading="lazy"
                  sizes="(max-width: 768px) 460px, (max-width: 1280px) 770px, 950px"
                  className="scale-110 object-contain object-left-bottom"
                />
              </div>
            </div>
          </div>
        ) : (
          /* Mobile (< 640px) */
          <div className="relative h-[300px] w-full overflow-hidden">
            <div className="absolute top-1/2 left-1/2 z-0 h-[250px] w-[250px] -translate-x-1/2 -translate-y-1/2">
              <Image src="/launching/diamond.svg" alt="Avtive diamond" fill loading="lazy" />
            </div>
            <div
              className="absolute bottom-8 left-0 z-10 h-[130px]"
              style={{
                left: "0",
                width: "120%",
                transform: `translateX(${leftHandX}%)`,
                transition: "transform 0.3s ease-out",
                transformOrigin: "left bottom",
              }}
            >
              <div className="relative h-full w-full">
                <Image
                  src="/launching/lefthand.png"
                  alt="Left hand sharing digital business card"
                  fill
                  loading="lazy"
                  sizes="320px"
                  className="scale-120 object-contain object-left-bottom"
                />
              </div>
            </div>
            <div
              className="absolute top-18 right-0 z-10 h-[130px] w-[250px]"
              style={{
                transform: `translateX(${rightHandX}%)`,
                transition: "transform 0.3s ease-out",
                transformOrigin: "right top",
              }}
            >
              <Image
                src="/launching/smallrighthand.png"
                alt="Right hand sharing digital business card"
                fill
                loading="lazy"
                sizes="250px"
                className="object-contain"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
