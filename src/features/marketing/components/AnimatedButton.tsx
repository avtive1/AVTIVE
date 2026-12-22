"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

interface AnimatedButtonProps {
  children: ReactNode;
  onClick: () => void;
  className?: string;
}

export function AnimatedButton({
  children,
  onClick,
  className = "",
}: AnimatedButtonProps) {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.06, backgroundColor: "#15363B" }}
      whileTap={{ scale: 0.96 }}
      className={`relative cursor-pointer overflow-hidden rounded-[12px] bg-[#15363B] px-4 py-2.5 text-xs font-bold text-white focus:outline-none md:text-sm lg:text-base ${className}`}
      onClick={onClick}
      transition={{ type: "spring", stiffness: 300 }}
    >
      <motion.div
        className="absolute inset-0 border-2 border-[#15363B]"
        initial={{
          opacity: 0,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
        }}
        whileHover={{
          opacity: 1,
          x: 0,
          y: 0,
          width: "100%",
          height: "100%",
        }}
        transition={{
          opacity: { duration: 0.3 },
          width: { duration: 0.8, ease: "easeInOut" },
          height: { duration: 0.8, ease: "easeInOut" },
        }}
      />
      <span className="relative z-10">{children}</span>
    </motion.button>
  );
}
