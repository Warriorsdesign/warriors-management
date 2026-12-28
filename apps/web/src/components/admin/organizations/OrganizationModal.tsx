"use client";

import React, { useMemo, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import { apiFetch, ApiClientError } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import {
  useLiveValidation,
  validateContact,
  validateEmail,
  validateMinLength,
  validateRequired,
} from "@/lib/validation/liveField";
import { Building2, Mail, Phone, MapPin, Key, Loader2 } from "lucide-react";
import useSWR from "swr";

const ORG_MODAL_OPTIONAL = ["email", "phone", "address"] as const;

interface OrganizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (adminInfo?: { matricule: string; password: string }) => void;
  initialData?: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
}

export function OrganizationModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
}: OrganizationModalProps) {
  const showToast = useUIStore((state) => state.showToast);
  const isEditing = Boolean(initialData);

  const [name, setName] = useState(initialData?.name || "");
  const [email, setEmail] = useState(initialData?.email || "");
  const [phone, setPhone] = useState(initialData?.phone || "");
  const [address, setAddress] = useState(initialData?.address || "");
  const [plan, setPlan] = useState(""); // id du forfait, choisi dans la liste

  const [adminFirstName, setAdminFirstName] = useState("");
  const [adminLastName, setAdminLastName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminMatricule, setAdminMatricule] = useState("");
  const [isMatriculeManual, setIsMatriculeManual] = useState(false);

  const formValues = useMemo(
    () => ({
      name,
      email,
      phone,
      address,
      plan,
      adminFirstName,
      adminLastName,
      adminEmail,
      adminMatricule,
      adminPassword,
    }),
    [name, email, phone, address, plan, adminFirstName, adminLastName, adminEmail, adminMatricule, adminPassword]
  );

  const formRules = useMemo(
    () => ({
      name: (v: string) => validateRequired(v, "Le nom de l'organisation est requis."),
      email: (v: string) => validateEmail(v, { required: false }),
      phone: (v: string) => validateContact(v, { required: false }),
      address: () => "",
      plan: (v: string) => (isEditing ? "" : validateRequired(v, "Veuillez sélectionner une formule.")),
      adminFirstName: (v: string) => (isEditing ? "" : validateRequired(v, "Le prénom est requis.")),
      adminLastName: (v: string) => (isEditing ? "" : validateRequired(v, "Le nom est requis.")),
      adminEmail: (v: string) => (isEditing ? "" : validateEmail(v)),
      adminMatricule: (v: string) => (isEditing ? "" : validateRequired(v, "Le matricule est requis.")),
      adminPassword: (v: string) =>
        isEditing
          ? ""
          : validateMinLength(v, 8, {
              requiredMessage: "Le mot de passe initial est requis.",
              minMessage: "8 caractères minimum.",
            }),
    }),
    [isEditing]
  );
  const validation = useLiveValidation(formValues, formRules, { optionalFields: ORG_MODAL_OPTIONAL });

  // Auto-fill matricule
  React.useEffect(() => {
    if (!isEditing && !isMatriculeManual && name.trim().length > 0) {
      const letters = name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z]/g, "")
        .toUpperCase();
      const code = (letters + "XXXX").slice(0, 4);
      const now = new Date();
      const yymm = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
      setAdminMatricule(`${code}${yymm}001`);
    } else if (!isEditing && !isMatriculeManual && name.trim().length === 0) {
      setAdminMatricule("");
    }
  }, [name, isEditing, isMatriculeManual]);

  // Load plans dynamically
  const { data: plansData } = useSWR<{ id: string; name: string }[]>('/api/admin/plans');
  const availablePlans = plansData || [];

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;
    setIsLoading(true);
    setErrorMsg("");

    try {
      if (isEditing && initialData) {
        await apiFetch(`/api/admin/organizations/${initialData.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name, email, phone, address }),
        });
        showToast("Organisation mise à jour avec succès.", "success");
      } else {
        const payload: {
          name: string;
          email: string;
          phone: string;
          address: string;
          plan: string;
          initialAdmin?: {
            matricule: string;
            firstName: string;
            lastName: string;
            email: string;
            password: string;
          };
        } = {
          name,
          email,
          phone,
          address,
          plan,
        };

        if (!isEditing && adminEmail && adminPassword) {
          payload.initialAdmin = {
            matricule: adminMatricule,
            firstName: adminFirstName,
            lastName: adminLastName,
            email: adminEmail,
            password: adminPassword,
          };
        }

        await apiFetch("/api/admin/organizations", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      if (!isEditing && adminEmail && adminPassword) {
        onSuccess({ matricule: adminMatricule, password: adminPassword });
      } else {
        showToast("Organisation mise à jour avec succès.", "success");
        onSuccess();
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Une erreur est survenue."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Modifier l'Organisation" : "Créer une Nouvelle Organisation"}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate data-live-form="true">
        {errorMsg && (
          <div className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg">
            {errorMsg}
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-semibold text-foreground">
            Nom de l’organisation *
          </label>
          <div className="relative">
            <Building2 className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                validation.markDirty("name");
              }}
              {...validation.inputProps("name")}
              placeholder="Ex: Institut Africain de Technologie"
              className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <FieldError message={validation.getError("name")} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Email de contact</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  validation.markDirty("email");
                }}
                {...validation.inputProps("email")}
                placeholder="contact@iat.com"
                className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <FieldError message={validation.getError("email")} />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Téléphone</label>
            <div className="relative">
              <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  validation.markDirty("phone");
                }}
                {...validation.inputProps("phone")}
                placeholder="+237 6XX XXX XXX"
                className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <FieldError message={validation.getError("phone")} />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-foreground">Adresse géographique</label>
          <div className="relative">
            <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                validation.markDirty("address");
              }}
              {...validation.inputProps("address")}
              placeholder="Douala, Bonamoussadi"
              className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {!isEditing && (
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Formule d’Abonnement *</label>
            <select
              value={plan}
              onChange={(e) => {
                setPlan(e.target.value);
                validation.markChanged("plan");
              }}
              {...validation.inputProps("plan")}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:border-primary"
              required
            >
              <option value="" disabled>Sélectionner une formule</option>
              {availablePlans.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <FieldError message={validation.getError("plan")} />
          </div>
        )}

        {!isEditing && (
          <div className="pt-2 border-t border-border">
            <h4 className="text-sm font-semibold text-foreground mb-3">Compte Administrateur (Obligatoire)</h4>
            <div className="space-y-3 p-3.5 rounded-xl bg-secondary/40 border border-border animate-in fade-in">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Prénom *"
                    value={adminFirstName}
                    onChange={(e) => {
                      setAdminFirstName(e.target.value);
                      validation.markDirty("adminFirstName");
                    }}
                    {...validation.inputProps("adminFirstName")}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                  <FieldError message={validation.getError("adminFirstName")} />
                </div>
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Nom *"
                    value={adminLastName}
                    onChange={(e) => {
                      setAdminLastName(e.target.value);
                      validation.markDirty("adminLastName");
                    }}
                    {...validation.inputProps("adminLastName")}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                  <FieldError message={validation.getError("adminLastName")} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="email"
                    required
                    placeholder="Email de connexion *"
                    value={adminEmail}
                    onChange={(e) => {
                      setAdminEmail(e.target.value);
                      validation.markDirty("adminEmail");
                    }}
                    {...validation.inputProps("adminEmail")}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                  <FieldError message={validation.getError("adminEmail")} />
                </div>
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Matricule *"
                    value={adminMatricule}
                    onChange={(e) => {
                      setAdminMatricule(e.target.value);
                      setIsMatriculeManual(true);
                      validation.markDirty("adminMatricule");
                    }}
                    {...validation.inputProps("adminMatricule")}
                    className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground focus:outline-none focus:border-primary"
                  />
                  <FieldError message={validation.getError("adminMatricule")} />
                </div>
              </div>

              <div>
                <PasswordInput
                  required
                  autoComplete="new-password"
                  leftIcon={<Key className="w-3.5 h-3.5" />}
                  placeholder="Mot de passe initial *"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    validation.markDirty("adminPassword");
                  }}
                  onBlur={() => validation.markTouched("adminPassword")}
                  validationState={validation.getState("adminPassword")}
                  className="py-1.5 text-xs rounded-lg"
                />
                <FieldError message={validation.getError("adminPassword")} />
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary transition-colors"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-2"
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isEditing ? "Enregistrer les modifications" : "Créer l'organisation"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
