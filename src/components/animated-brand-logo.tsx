"use client";

import { BrandLogo } from "@/components/brand-logo";

type LogoSize = "sm" | "md" | "lg" | "hero" | "splash";

/**
 * Premium brand entrance for authentication surfaces.
 * Plays once on mount; respects prefers-reduced-motion via CSS.
 */
export function AnimatedBrandLogo({
  size = "hero",
  className = "",
}: {
  size?: LogoSize;
  className?: string;
}) {
  return (
    <div className={`rt-logo-stage ${className}`.trim()} aria-label="Rustenburg Today">
      <div className="rt-logo-glow" aria-hidden="true" />
      <div className="rt-logo-sweep" aria-hidden="true" />
      <div className="rt-logo-mark">
        <BrandLogo size={size} priority decorative />
      </div>
    </div>
  );
}
