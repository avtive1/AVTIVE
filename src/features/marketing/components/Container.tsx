import type { ReactNode } from "react";

interface ContainerProps {
  children: ReactNode;
}

export function Container({ children }: ContainerProps) {
  return (
    <div className="m-auto max-w-[1600px] px-4 lg:px-[7%] 2xl:px-0">
      {children}
    </div>
  );
}
