import React from "react";

interface GradientHeadingProps {
  heading: string;
  isUppercase?: boolean;
  styles?: string;
  as?: "h1" | "h2";
}

export function GradientHeading({
  heading,
  isUppercase = true,
  styles = "",
  as = "h2",
}: GradientHeadingProps) {
  const Tag = as;
  return (
    <Tag
      className={`m-auto bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text font-extrabold leading-none text-transparent ${styles}`}
    >
      {isUppercase ? heading.toUpperCase() : heading}
    </Tag>
  );
}
