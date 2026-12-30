export type QrTemplateId = "classic" | "dark_gold" | "minimal" | "warm_cafe";
export type QrCenterMode = "name" | "logo" | "none";

export interface QrDesignConfig {
  template: QrTemplateId;
  centerMode: QrCenterMode;
  centerText: string;
  logoUrl: string | null;
}

export const DEFAULT_QR_DESIGN: QrDesignConfig = {
  template: "classic",
  centerMode: "name",
  centerText: "",
  logoUrl: null,
};

export const QR_TEMPLATES: Array<{
  id: QrTemplateId;
  name: string;
  desc: string;
  previewBg: string;
  previewAccent: string;
}> = [
  {
    id: "classic",
    name: "Classic Branded",
    desc: "Your cafe brand color header with clean white body",
    previewBg: "bg-white border-slate-200",
    previewAccent: "bg-orange-600",
  },
  {
    id: "dark_gold",
    name: "Dark Luxury Gold",
    desc: "Premium matte black card with rich gold accents",
    previewBg: "bg-slate-900 border-amber-500/60",
    previewAccent: "bg-amber-500",
  },
  {
    id: "minimal",
    name: "Minimal Clean",
    desc: "Modern white card with bold dark typography",
    previewBg: "bg-slate-50 border-slate-300",
    previewAccent: "bg-slate-900",
  },
  {
    id: "warm_cafe",
    name: "Warm Cafe Standee",
    desc: "Soft cream background with espresso brown border",
    previewBg: "bg-amber-50 border-amber-300",
    previewAccent: "bg-amber-900",
  },
];

export function normalizeQrDesign(raw: unknown): QrDesignConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_QR_DESIGN };
  const obj = raw as Record<string, unknown>;
  const validTemplates: QrTemplateId[] = ["classic", "dark_gold", "minimal", "warm_cafe"];
  const validModes: QrCenterMode[] = ["name", "logo", "none"];

  return {
    template: validTemplates.includes(obj.template as QrTemplateId)
      ? (obj.template as QrTemplateId)
      : "classic",
    centerMode: validModes.includes(obj.centerMode as QrCenterMode)
      ? (obj.centerMode as QrCenterMode)
      : "name",
    centerText: typeof obj.centerText === "string" ? obj.centerText.slice(0, 28) : "",
    logoUrl:
      typeof obj.logoUrl === "string" && /^https?:\/\//i.test(obj.logoUrl)
        ? obj.logoUrl
        : null,
  };
}
