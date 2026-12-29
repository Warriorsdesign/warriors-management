import type { CountryIso } from "@/components/ui/country-flag";
import { validatePhoneDigits } from "./liveField";

export interface CountryPhoneConfig {
  iso: CountryIso;
  name: string;
  dial: string;
  minDigits: number;
  maxDigits: number;
  /** Regroupement des chiffres pour l'espacement national (ex: [3, 2, 2, 2] -> "699 00 00 00"). */
  groups: readonly number[];
  placeholder: string;
  /** Retire un éventuel "0" initial collé (ex: France "06 12 34 56 78" -> "6 12 34 56 78"). */
  dropLeadingZero?: boolean;
}

export const COUNTRY_PHONE_CONFIGS: readonly CountryPhoneConfig[] = [
  { iso: "CM", name: "Cameroun", dial: "237", minDigits: 9, maxDigits: 9, groups: [3, 2, 2, 2], placeholder: "699 00 00 00" },
  { iso: "CI", name: "Côte d'Ivoire", dial: "225", minDigits: 10, maxDigits: 10, groups: [2, 2, 2, 2, 2], placeholder: "07 00 00 00 00" },
  { iso: "SN", name: "Sénégal", dial: "221", minDigits: 9, maxDigits: 9, groups: [2, 3, 2, 2], placeholder: "77 000 00 00" },
  { iso: "GA", name: "Gabon", dial: "241", minDigits: 7, maxDigits: 8, groups: [2, 2, 2, 2], placeholder: "07 00 00 00" },
  { iso: "CG", name: "Congo", dial: "242", minDigits: 9, maxDigits: 9, groups: [2, 3, 2, 2], placeholder: "06 000 00 00" },
  { iso: "CD", name: "RD Congo", dial: "243", minDigits: 9, maxDigits: 9, groups: [3, 3, 3], placeholder: "810 000 000" },
  { iso: "BJ", name: "Bénin", dial: "229", minDigits: 8, maxDigits: 10, groups: [2, 2, 2, 2, 2], placeholder: "01 90 00 00 00" },
  { iso: "TG", name: "Togo", dial: "228", minDigits: 8, maxDigits: 8, groups: [2, 2, 2, 2], placeholder: "90 00 00 00" },
  { iso: "ML", name: "Mali", dial: "223", minDigits: 8, maxDigits: 8, groups: [2, 2, 2, 2], placeholder: "70 00 00 00" },
  { iso: "BF", name: "Burkina Faso", dial: "226", minDigits: 8, maxDigits: 8, groups: [2, 2, 2, 2], placeholder: "70 00 00 00" },
  { iso: "MA", name: "Maroc", dial: "212", minDigits: 9, maxDigits: 9, groups: [1, 2, 2, 2, 2], placeholder: "6 00 00 00 00", dropLeadingZero: true },
  { iso: "FR", name: "France", dial: "33", minDigits: 9, maxDigits: 9, groups: [1, 2, 2, 2, 2], placeholder: "6 00 00 00 00", dropLeadingZero: true },
];

export function getCountryPhoneConfig(dial: string): CountryPhoneConfig {
  return COUNTRY_PHONE_CONFIGS.find((c) => c.dial === dial) ?? COUNTRY_PHONE_CONFIGS[0];
}

export function normalizeLocalPhoneDigits(rawInput: string, country: CountryPhoneConfig): string {
  let digits = rawInput.replace(/\D/g, "");
  if (digits.startsWith(country.dial) && digits.length > country.maxDigits) {
    digits = digits.slice(country.dial.length);
  }
  if (country.dropLeadingZero && digits.startsWith("0") && digits.length > country.maxDigits) {
    digits = digits.slice(1);
  }
  return digits.slice(0, country.maxDigits);
}

export function formatLocalPhone(digits: string, country: CountryPhoneConfig): string {
  if (!digits) return "";
  const parts: string[] = [];
  let cursor = 0;
  for (const size of country.groups) {
    if (cursor >= digits.length) break;
    parts.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }
  if (cursor < digits.length) {
    parts.push(digits.slice(cursor));
  }
  return parts.join(" ");
}

export function validateCountryPhone(
  localDigits: string,
  fullDigits: string,
  country: CountryPhoneConfig
): string {
  if (!localDigits.trim()) {
    return "Le numéro de téléphone est requis.";
  }
  if (localDigits.length < country.minDigits || localDigits.length > country.maxDigits) {
    if (country.minDigits === country.maxDigits) {
      return `${country.maxDigits} chiffres attendus pour ${country.name}.`;
    }
    return `${country.minDigits} à ${country.maxDigits} chiffres attendus pour ${country.name}.`;
  }
  return validatePhoneDigits(fullDigits);
}
