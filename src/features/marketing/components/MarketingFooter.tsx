"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { buildMarketingToAppHref } from "../marketing-links";

interface MarketingFooterProps {
  currentHost?: string;
  homeHref?: string;
}

export function MarketingFooter({
  currentHost = "",
  homeHref = "/",
}: MarketingFooterProps) {
  const searchParams = useSearchParams();
  const anchorPrefix = homeHref === "/" ? "" : homeHref;
  const registerHref = buildMarketingToAppHref("/register", {
    source: "marketing_footer",
    incomingParams: searchParams,
    currentHost,
  });
  const loginHref = buildMarketingToAppHref("/login", {
    source: "marketing_footer",
    incomingParams: searchParams,
    currentHost,
  });

  return (
    <footer className="bg-[#F8FBFF] py-12">
      <div className="m-auto max-w-[1800px] px-4 lg:px-[7%] 2xl:px-[7%]">
        <div className="mb-8 grid w-full grid-cols-1 gap-14 lg:grid-cols-8">
          {/* Logo */}
          <div className="col-span-1 flex items-start justify-center md:col-span-1 lg:col-span-2 lg:justify-start">
            <Image
              src="/footer-logo.svg"
              alt="Avtive"
              width={200}
              height={200}
              loading="eager"
              sizes="(max-width: 600px) 100vw, 50vw"
            />
          </div>

          {/* Navigation Links */}
          <div className="col-span-1 flex flex-col gap-4 text-center md:col-span-1 lg:col-span-2 lg:text-left">
            <Link href={`${anchorPrefix}#howitworks`}>
              <span className="text-lg font-medium text-gray-900 hover:text-deepblue">
                How it works
              </span>
            </Link>
            <Link href={`${anchorPrefix}#feature`}>
              <span className="text-lg font-medium text-gray-900 hover:text-deepblue">
                Features
              </span>
            </Link>
            <Link href={`${anchorPrefix}#faqs`}>
              <span className="text-lg font-medium text-gray-900 hover:text-deepblue">
                Frequently Asked
              </span>
            </Link>
            <Link href="/beta-access">
              <span className="text-lg font-medium text-gray-900 hover:text-deepblue">
                Beta Access
              </span>
            </Link>
            <Link href={registerHref}>
              <span className="text-lg font-medium text-[#335CFF] hover:underline">
                Create Account
              </span>
            </Link>
            <Link href={loginHref}>
              <span className="text-lg font-medium text-gray-900 hover:text-deepblue">
                Login
              </span>
            </Link>
          </div>

          {/* Mobile App Section */}
          <div className="order-1 col-span-1 flex flex-col gap-4 px-2 text-center md:col-span-1 lg:order-2 lg:col-span-2 lg:text-left">
            <h2 className="text-lg leading-none font-medium">
              Mobile App Coming Soon!
            </h2>
            <p className="mx-auto max-w-[550px] text-graphite">
              Join the Waitlist Today! Be among the first to experience Avtive
              with priority access &amp; exclusive perks.
            </p>
            <div className="flex justify-center gap-[15px] lg:justify-start">
              <Link
                href="/beta-access"
                className="relative h-[47px] w-[120px] md:w-[144px]"
              >
                <motion.div
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.98 }}
                  className="relative h-full w-full"
                >
                  <Image
                    src="/social/googleplay.svg"
                    alt="Google Play Store"
                    fill
                    loading="eager"
                  />
                </motion.div>
              </Link>
              <Link
                href="/beta-access"
                className="relative h-[47px] w-[120px] md:w-[144px]"
              >
                <motion.div
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.98 }}
                  className="relative h-full w-full"
                >
                  <Image src="/social/appstore.svg" alt="App Store" fill loading="eager" />
                </motion.div>
              </Link>
            </div>
          </div>

          {/* Contact Section */}
          <div className="order-2 col-span-1 flex flex-col gap-2 text-center md:col-span-1 lg:order-1 lg:col-span-2 lg:text-left">
            <div className="mx-auto max-w-[282px] lg:mx-0">
              <h2 className="mb-2 text-lg font-medium">Get in touch</h2>

              <a
                href="https://wa.me/923125175041"
                target="_blank"
                rel="noopener noreferrer"
              >
                <motion.div
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.98 }}
                  className="mb-2 flex w-full cursor-pointer items-center justify-between gap-5 rounded-md bg-[#104A64] p-3 text-white"
                >
                  <div>
                    <p className="text-left text-base font-medium">
                      Have Questions?
                    </p>
                    <p className="text-left text-sm">Chat with us</p>
                  </div>
                  <Image
                    src="/whatsapp.svg"
                    alt="WhatsApp"
                    width={30}
                    height={30}
                    loading="eager"
                  />
                </motion.div>
              </a>

              <a href="tel:+923125175041">
                <motion.div
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.98 }}
                  className="mb-2 cursor-pointer rounded-md bg-[#DDDDDD] p-3 text-black"
                >
                  <p className="text-left text-base font-medium">Call us:</p>
                  <p className="text-left text-base">+92 312 5175041</p>
                </motion.div>
              </a>

              <a href="mailto:info@avtive.app">
                <motion.div
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.98 }}
                  className="mb-2 cursor-pointer rounded-md bg-[#DDDDDD] p-3 text-black"
                >
                  <p className="text-left text-base font-medium">Email us:</p>
                  <p className="text-left text-base">info@avtive.app</p>
                </motion.div>
              </a>

              <div className="mt-4 flex justify-center gap-3 lg:justify-start">
                {[
                  {
                    href: "https://www.facebook.com/avtiveapp/",
                    src: "/social/facebook.svg",
                    alt: "Facebook",
                  },
                  {
                    href: "https://www.instagram.com/avtive.app/",
                    src: "/social/instagram.svg",
                    alt: "Instagram",
                  },
                  {
                    href: "https://www.linkedin.com/company/avtive/?viewAsMember=true",
                    src: "/social/linkedin.svg",
                    alt: "LinkedIn",
                  },
                ].map(({ href, src, alt }) => (
                  <Link
                    key={alt}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-transform duration-300 hover:scale-110"
                  >
                    <Image src={src} alt={alt} width={40} height={40} loading="eager" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-gray-200 pt-8 text-center">
          <p className="text-sm text-[#0B0B09]">
            &copy; 2026 Avtive (Private) Limited. All Rights Reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
