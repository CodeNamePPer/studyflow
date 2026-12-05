"use client";

import { useId } from "react";

interface StudyFlowLogoProps {
  /** Pixel dimensions (square). Defaults to 28. */
  size?: number;
  className?: string;
}

/**
 * Apple-inspired tactile "Notepen" app icon for StudyFlow.
 * Built with pure precision vector geometry: continuous squircle paper pad,
 * sunlit highlighter header band, ruled note lines, and a machined diagonal
 * graphite stylus casting a soft directional shadow onto the page.
 */
export function StudyFlowLogo({ size = 28, className = "" }: StudyFlowLogoProps) {
  const uid = useId().replace(/:/g, "");
  const ids = {
    clip: `sf-clip-${uid}`,
    paper: `sf-paper-${uid}`,
    header: `sf-header-${uid}`,
    headerShade: `sf-hshade-${uid}`,
    barrel: `sf-barrel-${uid}`,
    collar: `sf-collar-${uid}`,
    nib: `sf-nib-${uid}`,
    rim: `sf-rim-${uid}`,
    penShadow: `sf-pshadow-${uid}`,
  };

  // Continuous-corner Apple-style squircle on 64×64 artboard
  const squircle =
    "M 18 1.5 H 46 C 56.6 1.5 62.5 7.4 62.5 18 V 46 C 62.5 56.6 56.6 62.5 46 62.5 H 18 C 7.4 62.5 1.5 56.6 1.5 46 V 18 C 1.5 7.4 7.4 1.5 18 1.5 Z";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
      style={{
        filter: "drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.14)) drop-shadow(0 3px 6px rgb(0 0 0 / 0.08))",
      }}
    >
      <defs>
        <clipPath id={ids.clip}>
          <path d={squircle} />
        </clipPath>

        {/* Tactile warm paper base */}
        <linearGradient id={ids.paper} x1="32" y1="1.5" x2="32" y2="62.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#F8F7F3" />
          <stop offset="100%" stopColor="#ECEAE2" />
        </linearGradient>

        {/* Sunlit StudyFlow Highlighter Yellow header band */}
        <linearGradient id={ids.header} x1="32" y1="1.5" x2="32" y2="19.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE15C" />
          <stop offset="52%" stopColor="#F5CC2E" />
          <stop offset="100%" stopColor="#E4B216" />
        </linearGradient>

        {/* Subtle shadow cast beneath the yellow header band */}
        <linearGradient id={ids.headerShade} x1="32" y1="19" x2="32" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D1E22" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#1D1E22" stopOpacity="0" />
        </linearGradient>

        {/* Cylindrical anodized graphite pen barrel */}
        <linearGradient id={ids.barrel} x1="-5" y1="0" x2="5" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#464A58" />
          <stop offset="32%" stopColor="#262933" />
          <stop offset="76%" stopColor="#181A21" />
          <stop offset="100%" stopColor="#2C2F3A" />
        </linearGradient>

        {/* Warm gold metallic accent ring on pen */}
        <linearGradient id={ids.collar} x1="-5" y1="0" x2="5" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0A6" />
          <stop offset="45%" stopColor="#F5CC2E" />
          <stop offset="100%" stopColor="#B8880B" />
        </linearGradient>

        {/* Machined brushed-titanium tapered cone */}
        <linearGradient id={ids.nib} x1="-4.5" y1="0" x2="4.5" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F7F6F2" />
          <stop offset="42%" stopColor="#D5D3CB" />
          <stop offset="100%" stopColor="#8E8D87" />
        </linearGradient>

        {/* Top-edge specular inner glass rim */}
        <linearGradient id={ids.rim} x1="32" y1="1.5" x2="32" y2="62.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
          <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#1D1E22" stopOpacity="0.14" />
        </linearGradient>

        {/* Soft realistic directional shadow cast by the pen onto the paper */}
        <filter id={ids.penShadow} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.9" />
          <feOffset dx="1.8" dy="3.2" result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.24" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g clipPath={`url(#${ids.clip})`}>
        {/* Paper body */}
        <rect x="1.5" y="1.5" width="61" height="61" fill={`url(#${ids.paper})`} />

        {/* Yellow highlighter top notepad binding */}
        <rect x="1.5" y="1.5" width="61" height="17.5" fill={`url(#${ids.header})`} />
        <rect x="1.5" y="19" width="61" height="4" fill={`url(#${ids.headerShade})`} />
        {/* Delicate perforated notepad tear rule */}
        <line x1="6" y1="19" x2="58" y2="19" stroke="#C5930B" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 2.2" />

        {/* Crisp horizontal notebook rules */}
        <line x1="10" y1="31.5" x2="54" y2="31.5" stroke="#E0DDD4" strokeWidth="1.2" />
        <line x1="10" y1="42" x2="54" y2="42" stroke="#E0DDD4" strokeWidth="1.2" />
        <line x1="10" y1="52.5" x2="54" y2="52.5" stroke="#E0DDD4" strokeWidth="1.2" />

        {/* Highlighted key note line (signature StudyFlow mark) */}
        <rect x="10.5" y="24.2" width="23.5" height="5.6" rx="2.4" fill="#F5CC2E" fillOpacity="0.46" />
        <rect x="12.5" y="25.9" width="18.5" height="2.4" rx="1.2" fill="#23252E" fillOpacity="0.82" />

        {/* Secondary written note lines */}
        <rect x="12.5" y="36.4" width="14.5" height="2.4" rx="1.2" fill="#7D808A" fillOpacity="0.6" />
        <rect x="12.5" y="46.9" width="16.5" height="2.4" rx="1.2" fill="#23252E" fillOpacity="0.72" />

        {/* Hero diagonal stylus pen resting across the pad */}
        <g filter={`url(#${ids.penShadow})`}>
          <g transform="translate(42.5, 36.2) rotate(45)">
            {/* Rounded top end-cap */}
            <rect x="-4.6" y="-17.5" width="9.2" height="6.5" rx="4.2" fill={`url(#${ids.barrel})`} />
            {/* Main cylindrical body */}
            <rect x="-4.6" y="-11.5" width="9.2" height="19.2" rx="1" fill={`url(#${ids.barrel})`} />
            {/* Gold metallic accent ring */}
            <rect x="-4.6" y="-12.2" width="9.2" height="2.4" fill={`url(#${ids.collar})`} />
            {/* Subtle specular highlight along sunlit edge of barrel */}
            <rect x="-3.1" y="-14.5" width="1.45" height="21" rx="0.7" fill="#FFFFFF" fillOpacity="0.22" />
            {/* Machined metallic cone */}
            <path d="M -4.6 7.7 H 4.6 L 1.45 14.8 H -1.45 Z" fill={`url(#${ids.nib})`} />
            {/* Fine cone specular glint */}
            <path d="M -3.1 7.7 L -2.1 7.7 L -0.7 14.5 L -1.2 14.5 Z" fill="#FFFFFF" fillOpacity="0.45" />
            {/* Precision dark ink tip */}
            <path d="M -1.45 14.6 H 1.45 L 0 18.2 Z" fill="#171920" />
          </g>
        </g>
      </g>

      {/* Crisp Apple-style outer border + inner top specular rim */}
      <path d={squircle} stroke={`url(#${ids.rim})`} strokeWidth="1.2" />
      <path d={squircle} stroke="#1D1E22" strokeOpacity="0.1" strokeWidth="0.9" />
    </svg>
  );
}
