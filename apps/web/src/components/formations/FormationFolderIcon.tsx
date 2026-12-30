"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface FormationFolderIconProps {
  inactive?: boolean;
  className?: string;
}

/**
 * Icône dossier 3D en couches inspirée d'un gestionnaire de dossiers moderne.
 * S'adapte automatiquement à la couleur de thème de l'organisation (`--primary`)
 * ainsi qu'aux modes clair et sombre.
 */
export function FormationFolderIcon({ inactive = false, className }: FormationFolderIconProps) {
  const uid = useId().replace(/:/g, "");
  const backShadowId = `${uid}-back-shadow`;
  const frontShadeId = `${uid}-front-shade`;
  const frontGlossId = `${uid}-front-gloss`;
  const paperId = `${uid}-paper`;

  return (
    <svg
      viewBox="0 0 132 104"
      fill="none"
      aria-hidden="true"
      className={cn(
        "w-[116px] h-[92px] select-none transition-transform duration-300 group-hover:scale-[1.03]",
        inactive && "opacity-60 grayscale-[0.45]",
        className
      )}
    >
      <defs>
        <linearGradient id={backShadowId} x1="66" y1="6" x2="66" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.30" />
        </linearGradient>
        <linearGradient id={frontShadeId} x1="66" y1="28" x2="66" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.36" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id={frontGlossId} x1="66" y1="29" x2="66" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={paperId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E5E7EB" />
        </linearGradient>
      </defs>

      {/* Ombre portée douce */}
      <ellipse cx="66" cy="96.5" rx="48" ry="4.5" fill="#000000" fillOpacity="0.14" />

      {/* Arrière du dossier avec onglet */}
      <path
        d="M14 18C14 12.4772 18.4772 8 24 8H45.2C48.7 8 51.9 9.8 53.7 12.8L56.1 16.8C57.2 18.6 59.2 19.7 61.3 19.7H108C113.523 19.7 118 24.1772 118 29.7V80C118 86.0751 113.075 91 107 91H25C18.9249 91 14 86.0751 14 80V18Z"
        fill="var(--primary)"
      />
      <path
        d="M14 18C14 12.4772 18.4772 8 24 8H45.2C48.7 8 51.9 9.8 53.7 12.8L56.1 16.8C57.2 18.6 59.2 19.7 61.3 19.7H108C113.523 19.7 118 24.1772 118 29.7V80C118 86.0751 113.075 91 107 91H25C18.9249 91 14 86.0751 14 80V18Z"
        fill={`url(#${backShadowId})`}
      />

      {/* Feuillets dépassant à l'intérieur */}
      <g className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
        {/* Feuillet gauche incliné */}
        <g transform="rotate(-7 42 42)">
          <rect x="26" y="21" width="46" height="44" rx="5" fill={`url(#${paperId})`} fillOpacity="0.92" />
          <rect x="33" y="29" width="24" height="3.2" rx="1.6" fill="#CBD5E1" />
          <rect x="33" y="36" width="16" height="2.8" rx="1.4" fill="#CBD5E1" fillOpacity="0.7" />
        </g>

        {/* Feuillet droit incliné */}
        <g transform="rotate(6 88 42)">
          <rect x="60" y="21" width="46" height="44" rx="5" fill={`url(#${paperId})`} fillOpacity="0.96" />
          <rect x="68" y="29" width="26" height="3.2" rx="1.6" fill="#CBD5E1" />
          <rect x="68" y="36" width="18" height="2.8" rx="1.4" fill="#CBD5E1" fillOpacity="0.75" />
        </g>

        {/* Feuillet central droit */}
        <rect x="40" y="18" width="52" height="46" rx="5" fill={`url(#${paperId})`} />
        <rect x="48" y="26" width="22" height="3.4" rx="1.7" fill="#94A3B8" fillOpacity="0.5" />
        <rect x="48" y="33" width="34" height="2.8" rx="1.4" fill="#CBD5E1" />
      </g>

      {/* Poche avant du dossier */}
      <path
        d="M11 40.5C11 33.5964 16.5964 28 23.5 28H108.5C115.404 28 121 33.5964 121 40.5V79.5C121 86.9558 114.956 93 107.5 93H24.5C17.0442 93 11 86.9558 11 79.5V40.5Z"
        fill="var(--primary)"
      />
      <path
        d="M11 40.5C11 33.5964 16.5964 28 23.5 28H108.5C115.404 28 121 33.5964 121 40.5V79.5C121 86.9558 114.956 93 107.5 93H24.5C17.0442 93 11 86.9558 11 79.5V40.5Z"
        fill={`url(#${frontShadeId})`}
      />
      {/* Reflet supérieur de la poche avant */}
      <path
        d="M23.5 29H108.5C114.851 29 120 34.1487 120 40.5V46H12V40.5C12 34.1487 17.1487 29 23.5 29Z"
        fill={`url(#${frontGlossId})`}
      />
      <path
        d="M23.5 28.75H108.5C114.989 28.75 120.25 34.0107 120.25 40.5"
        stroke="#FFFFFF"
        strokeOpacity="0.4"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
