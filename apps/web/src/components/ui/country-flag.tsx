import React from "react";

export type CountryIso =
  | "CM"
  | "CI"
  | "SN"
  | "GA"
  | "CG"
  | "CD"
  | "BJ"
  | "TG"
  | "ML"
  | "BF"
  | "MA"
  | "FR";

interface CountryFlagProps {
  iso: CountryIso;
  className?: string;
}

/** Drapeaux SVG vectoriels (affichage identique sur Windows, macOS, Linux et mobile). */
export function CountryFlag({ iso, className = "" }: CountryFlagProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 21 15"
      className={`w-5 h-[14px] rounded-[3px] ring-1 ring-black/10 flex-shrink-0 ${className}`}
    >
      {iso === "CM" && (
        <>
          <rect width="7" height="15" x="0" y="0" fill="#007A5E" />
          <rect width="7" height="15" x="7" y="0" fill="#CE1126" />
          <rect width="7" height="15" x="14" y="0" fill="#FCD116" />
          <polygon
            points="10.5,5 11.15,7 13.2,7 11.55,8.2 12.15,10.2 10.5,9 8.85,10.2 9.45,8.2 7.8,7 9.85,7"
            fill="#FCD116"
          />
        </>
      )}

      {iso === "CI" && (
        <>
          <rect width="7" height="15" x="0" y="0" fill="#F77F00" />
          <rect width="7" height="15" x="7" y="0" fill="#FFFFFF" />
          <rect width="7" height="15" x="14" y="0" fill="#009E60" />
        </>
      )}

      {iso === "SN" && (
        <>
          <rect width="7" height="15" x="0" y="0" fill="#00853F" />
          <rect width="7" height="15" x="7" y="0" fill="#FDEF42" />
          <rect width="7" height="15" x="14" y="0" fill="#E31B23" />
          <polygon
            points="10.5,5 11.15,7 13.2,7 11.55,8.2 12.15,10.2 10.5,9 8.85,10.2 9.45,8.2 7.8,7 9.85,7"
            fill="#00853F"
          />
        </>
      )}

      {iso === "GA" && (
        <>
          <rect width="21" height="5" x="0" y="0" fill="#009E60" />
          <rect width="21" height="5" x="0" y="5" fill="#FCD116" />
          <rect width="21" height="5" x="0" y="10" fill="#3A75C4" />
        </>
      )}

      {iso === "CG" && (
        <>
          <rect width="21" height="15" fill="#FBDE4A" />
          <polygon points="0,0 14,0 0,15" fill="#009543" />
          <polygon points="21,0 21,15 7,15" fill="#DC241F" />
        </>
      )}

      {iso === "CD" && (
        <>
          <rect width="21" height="15" fill="#007FFF" />
          <polygon points="0,12 18,0 21,0 21,3 3,15 0,15" fill="#F7D618" />
          <polygon points="0,13.2 19.2,0 21,0 21,1.8 1.8,15 0,15" fill="#CE1021" />
          <polygon
            points="4.2,1.6 4.75,3.3 6.5,3.3 5.1,4.3 5.65,6 4.2,5 2.75,6 3.3,4.3 1.9,3.3 3.65,3.3"
            fill="#F7D618"
          />
        </>
      )}

      {iso === "BJ" && (
        <>
          <rect width="8.4" height="15" x="0" y="0" fill="#008751" />
          <rect width="12.6" height="7.5" x="8.4" y="0" fill="#FCD116" />
          <rect width="12.6" height="7.5" x="8.4" y="7.5" fill="#E8112D" />
        </>
      )}

      {iso === "TG" && (
        <>
          <rect width="21" height="3" x="0" y="0" fill="#006A4E" />
          <rect width="21" height="3" x="0" y="3" fill="#FFCE00" />
          <rect width="21" height="3" x="0" y="6" fill="#006A4E" />
          <rect width="21" height="3" x="0" y="9" fill="#FFCE00" />
          <rect width="21" height="3" x="0" y="12" fill="#006A4E" />
          <rect width="9" height="9" x="0" y="0" fill="#D21034" />
          <polygon
            points="4.5,2.2 5.05,3.9 6.8,3.9 5.4,4.9 5.95,6.6 4.5,5.6 3.05,6.6 3.6,4.9 2.2,3.9 3.95,3.9"
            fill="#FFFFFF"
          />
        </>
      )}

      {iso === "ML" && (
        <>
          <rect width="7" height="15" x="0" y="0" fill="#14B53A" />
          <rect width="7" height="15" x="7" y="0" fill="#FCD116" />
          <rect width="7" height="15" x="14" y="0" fill="#CE1126" />
        </>
      )}

      {iso === "BF" && (
        <>
          <rect width="21" height="7.5" x="0" y="0" fill="#EF2B2D" />
          <rect width="21" height="7.5" x="0" y="7.5" fill="#009E49" />
          <polygon
            points="10.5,4.9 11.15,6.8 13.1,6.8 11.5,8 12.1,9.9 10.5,8.7 8.9,9.9 9.5,8 7.9,6.8 9.85,6.8"
            fill="#FCD116"
          />
        </>
      )}

      {iso === "MA" && (
        <>
          <rect width="21" height="15" fill="#C1272D" />
          <polygon
            points="10.5,4.5 12.2,9.7 7.8,6.5 13.2,6.5 8.8,9.7"
            fill="none"
            stroke="#006233"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </>
      )}

      {iso === "FR" && (
        <>
          <rect width="7" height="15" x="0" y="0" fill="#002395" />
          <rect width="7" height="15" x="7" y="0" fill="#FFFFFF" />
          <rect width="7" height="15" x="14" y="0" fill="#ED2939" />
        </>
      )}
    </svg>
  );
}
