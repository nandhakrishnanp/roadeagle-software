import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function SectionHeading({
  eyebrow,
  title,
  children,
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
  align?: "center" | "left";
}) {
  const centered = align === "center";
  return (
    <Reveal
      className={cn(
        "flex flex-col gap-4",
        centered ? "items-center text-center" : "items-start text-left",
      )}
    >
      <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        <span className="size-2 bg-[#d7e94b]" />
        {eyebrow}
      </span>
      <h2 className="font-display max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance uppercase sm:text-5xl">
        {title}
      </h2>
      {children && (
        <p className="max-w-2xl text-base text-muted-foreground text-pretty sm:text-lg">
          {children}
        </p>
      )}
    </Reveal>
  );
}
