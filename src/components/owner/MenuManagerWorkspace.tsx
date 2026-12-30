/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Flame,
  Globe,
  ImagePlus,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { BulkMenuImportPanel } from "@/components/owner/BulkMenuImportPanel";
import {
  searchWorldwideCategories,
  searchWorldwideDishes,
  searchWorldwideExtras,
} from "@/lib/catalog/worldwideMenu";
import {
  DISH_TASTE_TAGS,
  TASTE_TAG_LABELS,
  type DietaryType,
  type MenuAddOnItem,
  type MenuCategoryItem,
  type MenuDishItem,
} from "@/types/menu";

interface MenuManagerWorkspaceProps {
  currencySymbol: string;
  categories: MenuCategoryItem[];
  dishes: MenuDishItem[];
  addOns: MenuAddOnItem[];
}

type QuantityUnitType =
  | "half"
  | "full"
  | "regular"
  | "ml"
  | "l"
  | "g"
  | "kg"
  | "pcs"
  | "small"
  | "medium"
  | "large"
  | "custom";

interface PricingRow {
  id?: string;
  unitType: QuantityUnitType;
  amount: string;
  price: string;
  isDefault: boolean;
  isAvailable: boolean;
}

const QUANTITY_UNIT_OPTIONS: Array<{
  value: QuantityUnitType;
  label: string;
  needsAmount: boolean;
  placeholder?: string;
}> = [
  { value: "half", label: "Half", needsAmount: false },
  { value: "full", label: "Full", needsAmount: false },
  { value: "regular", label: "Regular / Single", needsAmount: false },
  { value: "ml", label: "ml (Milliliter)", needsAmount: true, placeholder: "e.g., 250" },
  { value: "l", label: "Liter (L)", needsAmount: true, placeholder: "e.g., 1" },
  { value: "g", label: "Gram (g)", needsAmount: true, placeholder: "e.g., 250" },
  { value: "kg", label: "Kilogram (kg)", needsAmount: true, placeholder: "e.g., 1" },
  { value: "pcs", label: "Pieces (pcs)", needsAmount: true, placeholder: "e.g., 6" },
  { value: "small", label: "Small", needsAmount: false },
  { value: "medium", label: "Medium", needsAmount: false },
  { value: "large", label: "Large", needsAmount: false },
  { value: "custom", label: "Custom Name", needsAmount: true, placeholder: "e.g., Family Pack" },
];

const UNIT_META = Object.fromEntries(
  QUANTITY_UNIT_OPTIONS.map((o) => [o.value, o])
) as Record<QuantityUnitType, (typeof QUANTITY_UNIT_OPTIONS)[number]>;

function formatPricingRowLabel(row: PricingRow): string {
  const amt = row.amount.trim();
  switch (row.unitType) {
    case "half":
      return "Half";
    case "full":
      return "Full";
    case "regular":
      return "Regular";
    case "small":
      return "Small";
    case "medium":
      return "Medium";
    case "large":
      return "Large";
    case "ml":
      return amt ? `${amt} ml` : "";
    case "l":
      return amt ? `${amt} L` : "";
    case "g":
      return amt ? `${amt} g` : "";
    case "kg":
      return amt ? `${amt} kg` : "";
    case "pcs":
      return amt ? `${amt} pcs` : "";
    case "custom":
      return amt;
  }
}

function parseLabelToUnitAndAmount(rawLabel: string): {
  unitType: QuantityUnitType;
  amount: string;
} {
  const label = rawLabel.trim();
  const lower = label.toLowerCase();
  if (lower === "half") return { unitType: "half", amount: "" };
  if (lower === "full") return { unitType: "full", amount: "" };
  if (lower === "regular") return { unitType: "regular", amount: "" };
  if (lower === "small") return { unitType: "small", amount: "" };
  if (lower === "medium") return { unitType: "medium", amount: "" };
  if (lower === "large") return { unitType: "large", amount: "" };

  const mlMatch = label.match(/^(\d+(?:\.\d+)?)\s*ml$/i);
  if (mlMatch) return { unitType: "ml", amount: mlMatch[1] };

  const lMatch = label.match(/^(\d+(?:\.\d+)?)\s*(?:l|ltr|liter|litre)s?$/i);
  if (lMatch) return { unitType: "l", amount: lMatch[1] };

  const gMatch = label.match(/^(\d+(?:\.\d+)?)\s*(?:g|gm|gram)s?$/i);
  if (gMatch) return { unitType: "g", amount: gMatch[1] };

  const kgMatch = label.match(/^(\d+(?:\.\d+)?)\s*kg$/i);
  if (kgMatch) return { unitType: "kg", amount: kgMatch[1] };

  const pcsMatch = label.match(/^(\d+(?:\.\d+)?)\s*(?:pc|pcs|piece|pieces)$/i);
  if (pcsMatch) return { unitType: "pcs", amount: pcsMatch[1] };

  return { unitType: "custom", amount: label };
}

function getSmartNextUnit(rows: PricingRow[]): QuantityUnitType {
  const last = rows[rows.length - 1]?.unitType;
  const used = new Set(rows.map((r) => r.unitType));

  if (last === "half" && !used.has("full")) return "full";
  if (last === "full" && !used.has("half")) return "half";
  if (last === "small" && !used.has("medium")) return "medium";
  if (last === "medium" && !used.has("large")) return "large";
  if (last === "ml" || last === "l" || last === "g" || last === "kg" || last === "pcs") {
    return last;
  }
  return !used.has("full") ? "full" : "custom";
}

function createInitialPricingRows(): PricingRow[] {
  return [
    {
      unitType: "full",
      amount: "",
      price: "",
      isDefault: true,
      isAvailable: true,
    },
  ];
}

function DietaryBadge({ type }: { type: DietaryType }) {
  if (type === "veg") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-600" />
        VEG
      </span>
    );
  }
  if (type === "egg") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-600 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        EGG
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-600 bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
      <span className="h-2 w-2 rounded-full bg-red-600" />
      NON-VEG
    </span>
  );
}

export function MenuManagerWorkspace({
  currencySymbol,
  categories,
  dishes,
  addOns,
}: MenuManagerWorkspaceProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [localAddOns, setLocalAddOns] = useState<MenuAddOnItem[]>(addOns);

  // Live Menu filters
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [togglingDishId, setTogglingDishId] = useState<string | null>(null);
  const [showManageDrawer, setShowManageDrawer] = useState(false);

  // Step-by-Step Dish Form State
  const [showDishForm, setShowDishForm] = useState(dishes.length === 0);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);

  const [categoryInput, setCategoryInput] = useState(categories[0]?.name_en || "");
  const [showCatDropdown, setShowCatDropdown] = useState(false);
  const [dishName, setDishName] = useState("");
  const [showDishDropdown, setShowDishDropdown] = useState(false);
  const [dishDesc, setDishDesc] = useState("");
  const [dishDietary, setDishDietary] = useState<DietaryType>("veg");
  const [dishTasteTags, setDishTasteTags] = useState<string[]>([]);
  const [dishImageUrl, setDishImageUrl] = useState("");
  const [dishAvailable, setDishAvailable] = useState(true);

  // Unified Quantity & Pricing Rows (Half, Full, ml, Liter, Gram, Kg, pcs, Custom)
  const [pricingRows, setPricingRows] = useState<PricingRow[]>(createInitialPricingRows);

  // Extras / Add-ons
  const [allowAddons, setAllowAddons] = useState(true);
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>(
    addOns.filter((a) => a.auto_attach).map((a) => a.id)
  );
  const [extraNameInput, setExtraNameInput] = useState("");
  const [showExtraDropdown, setShowExtraDropdown] = useState(false);
  const [extraPortionInput, setExtraPortionInput] = useState("");
  const [extraPriceInput, setExtraPriceInput] = useState("");
  const [addingExtra, setAddingExtra] = useState(false);

  // Customer Instructions
  const [allowInstructions, setAllowInstructions] = useState(true);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingDish, setSavingDish] = useState(false);

  const activeAddOns = localAddOns.length >= addOns.length ? localAddOns : addOns;

  const existingCatNames = categories.map((c) => c.name_en);
  const categorySuggestions = searchWorldwideCategories(categoryInput, existingCatNames);
  const dishSuggestions = searchWorldwideDishes(dishName, categoryInput);
  const extraSuggestions = searchWorldwideExtras(extraNameInput);

  function resetFormForNewDish() {
    setNotice(null);
    setEditingDishId(null);
    const filterCat = categories.find((c) => c.id === selectedCategoryFilter);
    setCategoryInput(filterCat?.name_en || categories[0]?.name_en || "");
    setDishName("");
    setDishDesc("");
    setDishDietary("veg");
    setDishTasteTags([]);
    setDishImageUrl("");
    setDishAvailable(true);
    setPricingRows(createInitialPricingRows());
    setAllowAddons(true);
    setSelectedAddOnIds(activeAddOns.filter((a) => a.auto_attach).map((a) => a.id));
    setAllowInstructions(true);
    setShowDishForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEditDishForm(dish: MenuDishItem) {
    setNotice(null);
    setEditingDishId(dish.id);
    const cat = categories.find((c) => c.id === dish.category_id);
    setCategoryInput(cat?.name_en || "");
    setDishName(dish.name_en);
    setDishDesc(dish.description_en || "");
    setDishDietary(dish.dietary_type);
    setDishTasteTags(dish.taste_tags || []);
    setDishImageUrl(dish.image_url || "");
    setDishAvailable(dish.is_available);
    setAllowAddons(dish.allow_addons);
    setSelectedAddOnIds(dish.addOnIds);
    setAllowInstructions(dish.allow_instructions);

    if (dish.variants.length > 0) {
      setPricingRows(
        dish.variants.map((v, idx) => {
          const parsed = parseLabelToUnitAndAmount(v.name_en);
          return {
            id: v.id,
            unitType: parsed.unitType,
            amount: parsed.amount,
            price: String(v.price),
            isDefault: v.is_default || idx === 0,
            isAvailable: v.is_available,
          };
        })
      );
    } else if (dish.portion_label) {
      const parsed = parseLabelToUnitAndAmount(dish.portion_label);
      setPricingRows([
        {
          unitType: parsed.unitType,
          amount: parsed.amount,
          price: String(dish.base_price),
          isDefault: true,
          isAvailable: true,
        },
      ]);
    } else {
      setPricingRows([
        {
          unitType: "regular",
          amount: "",
          price: String(dish.base_price),
          isDefault: true,
          isAvailable: true,
        },
      ]);
    }

    setShowDishForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addPricingRow() {
    setPricingRows((prev) => [
      ...prev,
      {
        unitType: getSmartNextUnit(prev),
        amount: "",
        price: "",
        isDefault: prev.length === 0,
        isAvailable: true,
      },
    ]);
  }

  function updatePricingRow(
    idx: number,
    patch: Partial<PricingRow>
  ) {
    setPricingRows((prev) =>
      prev.map((row, i) => {
        if (patch.isDefault === true) {
          return { ...row, isDefault: i === idx };
        }
        return i === idx ? { ...row, ...patch } : row;
      })
    );
  }

  function removePricingRow(idx: number) {
    setPricingRows((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== idx);
      if (!next.some((r) => r.isDefault) && next.length > 0) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  }

  function toggleTasteTag(tagValue: string) {
    setDishTasteTags((prev) =>
      prev.includes(tagValue)
        ? prev.filter((t) => t !== tagValue)
        : [...prev, tagValue]
    );
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: "err", text: "Photo must be smaller than 2 MB." });
      return;
    }

    setNotice(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/owner/menu/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Image upload failed." });
      } else {
        setDishImageUrl(data.url);
        setNotice({ type: "ok", text: "Photo uploaded! Tap Save Dish below to keep it." });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while uploading image." });
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  async function handleQuickAddExtra() {
    if (!extraNameInput.trim()) {
      setNotice({ type: "err", text: "Please type or pick an Extra item name first." });
      return;
    }
    const priceNum = Number(extraPriceInput);
    if (!Number.isFinite(priceNum) || priceNum < 0 || extraPriceInput.trim() === "") {
      setNotice({ type: "err", text: "Please enter a valid price for the extra item (e.g., 40)." });
      return;
    }

    setNotice(null);
    setAddingExtra(true);
    try {
      const res = await fetch("/api/owner/menu/addons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: extraNameInput.trim(),
          portionLabel: extraPortionInput.trim() || null,
          price: priceNum,
          autoAttach: true,
          applyToExistingDishes: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.addOn) {
        setNotice({ type: "err", text: data.error || "Could not add extra." });
      } else {
        const created: MenuAddOnItem = {
          id: data.addOn.id,
          name_en: data.addOn.name_en,
          name_gu: data.addOn.name_gu,
          name_hi: data.addOn.name_hi,
          portion_label: data.addOn.portion_label ?? null,
          price: Number(data.addOn.price) || 0,
          is_available: true,
          auto_attach: true,
        };
        setLocalAddOns((prev) => [...prev, created]);
        setSelectedAddOnIds((prev) => [...prev, created.id]);
        setExtraNameInput("");
        setExtraPortionInput("");
        setExtraPriceInput("");
        setShowExtraDropdown(false);
        setNotice({
          type: "ok",
          text: `"${created.name_en}" saved! It will automatically appear on this dish and all future dishes.`,
        });
        router.refresh();
      }
    } finally {
      setAddingExtra(false);
    }
  }

  function toggleDishAddOn(id: string) {
    setSelectedAddOnIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSaveDish(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    if (!categoryInput.trim()) {
      setNotice({ type: "err", text: "Please select or type a Category in Step 1." });
      return;
    }

    const builtVariants: Array<{
      id?: string;
      name: string;
      price: number;
      isDefault: boolean;
      isAvailable: boolean;
    }> = [];

    for (let i = 0; i < pricingRows.length; i++) {
      const row = pricingRows[i];
      const meta = UNIT_META[row.unitType];
      const label = formatPricingRowLabel(row);

      if (meta.needsAmount && !label) {
        setNotice({
          type: "err",
          text: `Please enter a value for "${meta.label}" in Quantity Row ${i + 1}.`,
        });
        return;
      }

      const priceNum = Number(row.price);
      if (row.price.trim() === "" || !Number.isFinite(priceNum) || priceNum < 0) {
        setNotice({
          type: "err",
          text: `Please enter a valid price in Quantity Row ${i + 1}.`,
        });
        return;
      }

      builtVariants.push({
        id: row.id,
        name: label,
        price: priceNum,
        isDefault: row.isDefault || i === 0,
        isAvailable: row.isAvailable,
      });
    }

    if (builtVariants.length === 0) {
      setNotice({ type: "err", text: "Please add at least one quantity and price." });
      return;
    }

    setSavingDish(true);

    const basePriceNumber = Math.min(...builtVariants.map((v) => v.price));
    const matchedExistingCat = categories.find(
      (c) => c.name_en.trim().toLowerCase() === categoryInput.trim().toLowerCase()
    );

    const payload = {
      id: editingDishId || undefined,
      categoryId: matchedExistingCat?.id || null,
      categoryName: categoryInput.trim(),
      name: dishName.trim(),
      description: dishDesc.trim() || null,
      portionLabel: null,
      tasteTags: dishTasteTags,
      basePrice: basePriceNumber,
      dietaryType: dishDietary,
      imageUrl: dishImageUrl || null,
      isAvailable: dishAvailable,
      allowAddons,
      allowInstructions,
      variants: builtVariants,
      addOnIds: allowAddons ? selectedAddOnIds : [],
    };

    try {
      const res = await fetch("/api/owner/menu/items", {
        method: editingDishId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save dish." });
      } else {
        setNotice({
          type: "ok",
          text: editingDishId
            ? `"${dishName}" updated successfully!`
            : `"${dishName}" saved to menu! Tap + Add New Dish for your next item.`,
        });
        setShowDishForm(false);
        setEditingDishId(null);
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving dish." });
    } finally {
      setSavingDish(false);
    }
  }

  async function handleQuickStockToggle(dish: MenuDishItem) {
    setTogglingDishId(dish.id);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/menu/items", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: dish.id,
          quickToggleAvailable: true,
          isAvailable: !dish.is_available,
        }),
      });
      if (res.ok) {
        router.refresh();
      } else {
        const data = await res.json();
        setNotice({ type: "err", text: data.error || "Could not update availability." });
      }
    } finally {
      setTogglingDishId(null);
    }
  }

  async function handleDeleteDish(dish: MenuDishItem) {
    if (!window.confirm(`Delete "${dish.name_en}" from your menu?`)) return;
    const res = await fetch("/api/owner/menu/items", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: dish.id }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `"${dish.name_en}" deleted.` });
      router.refresh();
    }
  }

  async function handleDeleteAddon(addon: MenuAddOnItem) {
    if (!window.confirm(`Delete extra "${addon.name_en}" from all dishes?`)) return;
    const res = await fetch("/api/owner/menu/addons", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: addon.id }),
    });
    if (res.ok) {
      setLocalAddOns((prev) => prev.filter((a) => a.id !== addon.id));
      setSelectedAddOnIds((prev) => prev.filter((id) => id !== addon.id));
      setNotice({ type: "ok", text: `Extra "${addon.name_en}" deleted.` });
      router.refresh();
    }
  }

  async function handleToggleCategoryVisible(cat: MenuCategoryItem) {
    const res = await fetch("/api/owner/menu/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id, isActive: !cat.is_active }),
    });
    if (res.ok) router.refresh();
  }

  async function handleDeleteCategory(cat: MenuCategoryItem) {
    const count = dishes.filter((d) => d.category_id === cat.id).length;
    const msg =
      count > 0
        ? `Delete category "${cat.name_en}" AND its ${count} dishes?`
        : `Delete category "${cat.name_en}"?`;
    if (!window.confirm(msg)) return;
    const res = await fetch("/api/owner/menu/categories", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `Category "${cat.name_en}" deleted.` });
      router.refresh();
    }
  }

  const categoryNameMap = new Map(categories.map((c) => [c.id, c.name_en]));
  const addOnMap = new Map(activeAddOns.map((a) => [a.id, a]));
  const usedTags = Array.from(new Set(dishes.flatMap((d) => d.taste_tags || [])));

  const filteredDishes = dishes.filter((d) => {
    if (selectedCategoryFilter !== "all" && d.category_id !== selectedCategoryFilter) {
      return false;
    }
    if (selectedTagFilter !== "all" && !(d.taste_tags || []).includes(selectedTagFilter)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const tagMatch = (d.taste_tags || []).some((t) => {
        const label = (TASTE_TAG_LABELS[t] || t).toLowerCase();
        return t.includes(q) || label.includes(q);
      });
      return d.name_en.toLowerCase().includes(q) || tagMatch;
    }
    return true;
  });

  const inStockCount = dishes.filter((d) => d.is_available).length;
  const outOfStockCount = dishes.length - inStockCount;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500">Dishes: </span>
            <strong className="text-slate-900">{dishes.length}</strong>
          </div>
          <div>
            <span className="text-slate-500">Available: </span>
            <strong className="text-emerald-700">{inStockCount}</strong>
          </div>
          <div>
            <span className="text-slate-500">Out of Stock: </span>
            <strong className="text-red-600">{outOfStockCount}</strong>
          </div>
          <div>
            <span className="text-slate-500">Categories: </span>
            <strong className="text-slate-900">{categories.length}</strong>
          </div>
          <div>
            <span className="text-slate-500">Saved Extras: </span>
            <strong className="text-orange-600">{activeAddOns.length}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowBulkImport((v) => !v);
              setShowDishForm(false);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk Excel Upload
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBulkImport(false);
              resetFormForNewDish();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" />
            Add New Dish
          </button>
        </div>
      </div>

      {/* Global Info Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <Globe className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          <strong>Worldwide Smart Menu:</strong> Pick a Category, choose or type
          any dish, tag its taste (<strong>Hot, Cold, Spicy, Sweet</strong>), set
          quantities in <strong>Half, Full, ml, Liter, Gram, Kg, or pcs</strong>,
          and switch stock ON/OFF anytime in 1 tap.
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {showBulkImport && (
        <BulkMenuImportPanel
          currencySymbol={currencySymbol}
          existingDishCount={dishes.length}
          onClose={() => setShowBulkImport(false)}
        />
      )}

      {/* ==================================================================== */}
      {/* ALL-IN-ONE STEP-BY-STEP ADD / EDIT DISH FORM                         */}
      {/* ==================================================================== */}
      {showDishForm && (
        <form
          onSubmit={handleSaveDish}
          className="space-y-5 rounded-2xl border-2 border-orange-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingDishId ? "Edit Dish" : "Add New Dish (Step by Step)"}
              </h2>
              <p className="text-xs text-slate-500">
                All-in-one form — Category, Dish, Taste Tags, Quantity &amp; Pricing, Photo &amp; Extras.
              </p>
            </div>
            {dishes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDishForm(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* STEP 1 & STEP 2: CATEGORY FIRST -> MATCHING DISH NAME */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* STEP 1: CATEGORY */}
            <div className="relative">
              <label className="block text-sm font-bold text-slate-800">
                1. Select Category * (Or type your own)
              </label>
              <div className="relative mt-1.5">
                <input
                  type="text"
                  required
                  value={categoryInput}
                  onFocus={() => setShowCatDropdown(true)}
                  onBlur={() => setTimeout(() => setShowCatDropdown(false), 180)}
                  onChange={(e) => {
                    setCategoryInput(e.target.value);
                    setShowCatDropdown(true);
                  }}
                  placeholder="Pick e.g. Soups, Pizza, Burgers, Noodles..."
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-9 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
                {categoryInput && (
                  <button
                    type="button"
                    aria-label="Clear category"
                    onClick={() => {
                      setCategoryInput("");
                      setShowCatDropdown(true);
                    }}
                    className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {showCatDropdown && categorySuggestions.length > 0 && (
                <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                  <div className="sticky top-0 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500">
                    All Worldwide Categories ({categorySuggestions.length})
                  </div>
                  {categorySuggestions.map((catName) => {
                    const isExisting = existingCatNames.some(
                      (n) => n.toLowerCase() === catName.toLowerCase()
                    );
                    const isCurrent =
                      catName.toLowerCase() === categoryInput.trim().toLowerCase();
                    return (
                      <button
                        key={catName}
                        type="button"
                        onMouseDown={() => {
                          setCategoryInput(catName);
                          if (!editingDishId) {
                            setDishName("");
                          }
                          setShowCatDropdown(false);
                        }}
                        className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-sm hover:bg-orange-50 ${
                          isCurrent ? "bg-orange-50/70 font-bold text-orange-800" : ""
                        }`}
                      >
                        <span className="text-slate-900">{catName}</span>
                        {isExisting && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Your Cafe
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* FOOD TYPE */}
            <div>
              <label className="block text-sm font-bold text-slate-800">
                Food Type *
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(
                  [
                    { v: "veg", label: "Veg", active: "border-emerald-600 bg-emerald-50 text-emerald-800" },
                    { v: "non_veg", label: "Non-Veg", active: "border-red-600 bg-red-50 text-red-800" },
                    { v: "egg", label: "Egg", active: "border-amber-600 bg-amber-50 text-amber-800" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setDishDietary(opt.v)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                      dishDietary === opt.v
                        ? opt.active
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* STEP 2: DISH NAME */}
            <div className="relative sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800">
                2. Dish Name *{" "}
                <span className="font-normal text-slate-500">
                  {categoryInput.trim()
                    ? `(Showing ${categoryInput.trim()} dishes — or type any dish name)`
                    : "(Type e.g. nudools, panir, pizza, burger...)"}
                </span>
              </label>
              <div className="relative mt-1.5">
                <input
                  type="text"
                  required
                  value={dishName}
                  onFocus={() => setShowDishDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDishDropdown(false), 180)}
                  onChange={(e) => {
                    setDishName(e.target.value);
                    setShowDishDropdown(true);
                  }}
                  placeholder={
                    categoryInput.trim()
                      ? `Tap to pick a ${categoryInput.trim()} dish, or type custom name...`
                      : "Type e.g. nudools, paneer tikka, margherita pizza..."
                  }
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-9 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
                {dishName && (
                  <button
                    type="button"
                    aria-label="Clear dish name"
                    onClick={() => {
                      setDishName("");
                      setShowDishDropdown(true);
                    }}
                    className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {showDishDropdown && dishSuggestions.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                  <div className="sticky top-0 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500">
                    {dishName.trim()
                      ? `Matching Dishes (${dishSuggestions.length}) — tapping syncs Category & Food Type`
                      : categoryInput.trim()
                        ? `Popular ${categoryInput.trim()} Dishes`
                        : "Popular Worldwide Dishes"}
                  </div>
                  {dishSuggestions.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onMouseDown={() => {
                        setDishName(item.name);
                        setDishDietary(item.dietary);
                        setCategoryInput(item.category);
                        setShowDishDropdown(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm hover:bg-orange-50"
                    >
                      <span className="font-semibold text-slate-900">{item.name}</span>
                      <span className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{item.category}</span>
                        <DietaryBadge type={item.dietary} />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Description */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Short Description (Optional)
              </label>
              <input
                type="text"
                value={dishDesc}
                onChange={(e) => setDishDesc(e.target.value)}
                placeholder="e.g., Freshly cooked with house spices"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* STEP 3: TASTE & SERVING STYLE TAGS */}
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-600" />
              <p className="text-sm font-bold text-slate-900">
                3. Dish Taste &amp; Serving Style (Optional — tap all that apply)
              </p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Helps customers instantly filter when they search for &ldquo;Hot&rdquo;,
              &ldquo;Cold&rdquo;, &ldquo;Spicy&rdquo;, or &ldquo;Sweet&rdquo; on the QR menu.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DISH_TASTE_TAGS.map((tag) => {
                const selected = dishTasteTags.includes(tag.value);
                return (
                  <button
                    key={tag.value}
                    type="button"
                    onClick={() => toggleTasteTag(tag.value)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? "border-orange-600 bg-orange-600 text-white shadow-2xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-orange-300 hover:bg-orange-50"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 4: UNIFIED SINGLE QUANTITY & PRICING BUILDER */}
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  4. Quantity &amp; Pricing *
                </p>
                <p className="text-xs text-slate-500">
                  Select Half, Full, ml, Liter, Gram, Kg, or Pieces and enter its
                  price. Tap <strong>+ Add Quantity</strong> to add more sizes
                  (e.g., Half &amp; Full, or 200 ml &amp; 500 ml).
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {pricingRows.map((row, idx) => {
                const meta = UNIT_META[row.unitType];
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    {/* Quantity / Unit Type Selector */}
                    <div
                      className={
                        meta.needsAmount
                          ? "col-span-12 sm:col-span-4"
                          : "col-span-12 sm:col-span-6"
                      }
                    >
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Quantity / Unit *
                      </label>
                      <select
                        value={row.unitType}
                        onChange={(e) => {
                          const nextType = e.target.value as QuantityUnitType;
                          updatePricingRow(idx, {
                            unitType: nextType,
                            amount: UNIT_META[nextType].needsAmount ? row.amount : "",
                          });
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-orange-500"
                      >
                        {QUANTITY_UNIT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Numeric / Custom Value Box (only shown when ml / L / g / kg / pcs / custom) */}
                    {meta.needsAmount && (
                      <div className="col-span-6 sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {row.unitType === "custom" ? "Label *" : `How many ${row.unitType}? *`}
                        </label>
                        <input
                          type={row.unitType === "custom" ? "text" : "number"}
                          step={row.unitType === "custom" ? undefined : "any"}
                          min={row.unitType === "custom" ? undefined : 0}
                          required
                          value={row.amount}
                          onChange={(e) =>
                            updatePricingRow(idx, { amount: e.target.value })
                          }
                          placeholder={meta.placeholder}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500"
                        />
                      </div>
                    )}

                    {/* Price Input */}
                    <div
                      className={
                        meta.needsAmount
                          ? "col-span-6 sm:col-span-3"
                          : "col-span-9 sm:col-span-4"
                      }
                    >
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Price ({currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        required
                        value={row.price}
                        onChange={(e) =>
                          updatePricingRow(idx, { price: e.target.value })
                        }
                        placeholder="e.g., 150"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-orange-500"
                      />
                    </div>

                    {/* Default Radio + Remove Button */}
                    <div className="col-span-12 flex items-center justify-between gap-2 pb-1 sm:col-span-2 sm:justify-end">
                      {pricingRows.length > 1 && (
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-600">
                          <input
                            type="radio"
                            name="defaultPricingRow"
                            checked={row.isDefault}
                            onChange={() =>
                              updatePricingRow(idx, { isDefault: true })
                            }
                            className="accent-orange-600"
                          />
                          Default
                        </label>
                      )}
                      {pricingRows.length > 1 && (
                        <button
                          type="button"
                          aria-label="Remove quantity row"
                          onClick={() => removePricingRow(idx)}
                          className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addPricingRow}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-800 hover:bg-orange-100"
            >
              <Plus className="h-4 w-4" />
              Add Another Quantity / Price
            </button>
          </div>

          {/* STEP 5: DISH PHOTO */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center gap-4">
              {dishImageUrl ? (
                <img
                  src={dishImageUrl}
                  alt="Dish preview"
                  className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-slate-400">
                  <ImagePlus className="h-6 w-6" />
                </div>
              )}
              <div className="flex-1 space-y-1.5">
                <p className="text-sm font-bold text-slate-900">
                  5. Dish Photo (Optional — add now or later)
                </p>
                <p className="text-xs text-slate-500">JPG, PNG, WebP up to 2 MB.</p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                    <ImagePlus className="h-4 w-4" />
                    {uploadingImage
                      ? "Uploading..."
                      : dishImageUrl
                        ? "Change Photo"
                        : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {dishImageUrl && (
                    <button
                      type="button"
                      onClick={() => setDishImageUrl("")}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* STEP 6: EXTRAS / ADD-ONS */}
          <div className="rounded-xl border border-slate-200 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={allowAddons}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAllowAddons(next);
                  if (next && selectedAddOnIds.length === 0) {
                    setSelectedAddOnIds(
                      activeAddOns.filter((a) => a.auto_attach).map((a) => a.id)
                    );
                  }
                }}
                className="mt-1 h-4 w-4 accent-orange-600"
              />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  6. Allow Extra Items / Add-ons on this dish (Optional)
                </p>
                <p className="text-xs text-slate-500">
                  Checked = customers can add extras (e.g. Extra Onion 50g — ₹40).
                  Uncheck if this dish should have NO extras. Saved extras
                  automatically carry to every new dish.
                </p>
              </div>
            </label>

            {allowAddons && (
              <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                {activeAddOns.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600">
                      Tap to turn extras ON/OFF for this dish:
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {activeAddOns.map((a) => {
                        const checked = selectedAddOnIds.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => toggleDishAddOn(a.id)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              checked
                                ? "border-orange-600 bg-orange-50 text-orange-800"
                                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                            }`}
                          >
                            {checked ? "✓ " : "+ "}
                            {a.name_en}
                            {a.portion_label ? ` (${a.portion_label})` : ""} —{" "}
                            {currencySymbol}
                            {Number(a.price).toFixed(0)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Sparkles className="h-3.5 w-3.5 text-orange-600" />
                    Quick Add New Extra (Auto-saves for all future dishes too!)
                  </div>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-12">
                    <div className="relative sm:col-span-5">
                      <input
                        type="text"
                        value={extraNameInput}
                        onFocus={() => setShowExtraDropdown(true)}
                        onBlur={() =>
                          setTimeout(() => setShowExtraDropdown(false), 180)
                        }
                        onChange={(e) => {
                          setExtraNameInput(e.target.value);
                          setShowExtraDropdown(true);
                        }}
                        placeholder="Pick or type e.g. Extra Onion, Extra Cheese"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      {showExtraDropdown && extraSuggestions.length > 0 && (
                        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                          {extraSuggestions.map((ex) => (
                            <button
                              key={ex.name}
                              type="button"
                              onMouseDown={() => {
                                setExtraNameInput(ex.name);
                                setExtraPortionInput(ex.defaultPortion);
                                setShowExtraDropdown(false);
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-orange-50"
                            >
                              <span className="font-semibold text-slate-800">
                                {ex.name}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {ex.defaultPortion}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={extraPortionInput}
                        onChange={(e) => setExtraPortionInput(e.target.value)}
                        placeholder="Grams/Qty (opt, e.g. 50g)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={extraPriceInput}
                        onChange={(e) => setExtraPriceInput(e.target.value)}
                        placeholder={`Price (${currencySymbol})`}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        disabled={addingExtra}
                        onClick={handleQuickAddExtra}
                        className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {addingExtra ? "Adding..." : "+ Save Extra"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* STEP 7: CUSTOMER NOTES & AVAILABILITY */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5">
              <input
                type="checkbox"
                checked={allowInstructions}
                onChange={(e) => setAllowInstructions(e.target.checked)}
                className="mt-1 h-4 w-4 accent-orange-600"
              />
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <MessageSquareText className="h-4 w-4 text-orange-600" />
                  Customer Cooking Note on QR Menu
                </p>
                <p className="text-xs text-slate-500">
                  Customers can type custom requests (e.g., &ldquo;Less spicy, no onion&rdquo;).
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5">
              <input
                type="checkbox"
                checked={dishAvailable}
                onChange={(e) => setDishAvailable(e.target.checked)}
                className="mt-1 h-4 w-4 accent-orange-600"
              />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Available / In Stock Right Now
                </p>
                <p className="text-xs text-slate-500">
                  You can switch it ON or OFF anytime from the dish card below.
                </p>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={savingDish || uploadingImage}
              className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {savingDish
                ? "Saving Dish..."
                : editingDishId
                  ? "Save Dish Changes"
                  : "Save Dish to Menu"}
            </button>
            {dishes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDishForm(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {/* ==================================================================== */}
      {/* LIVE MENU LIST                                                       */}
      {/* ==================================================================== */}
      {dishes.length > 0 && (
        <section className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    selectedCategoryFilter === "all"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  All ({dishes.length})
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategoryFilter(c.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      selectedCategoryFilter === c.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {c.name_en} ({dishes.filter((d) => d.category_id === c.id).length})
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dish or taste (e.g. hot, spicy)..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {usedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                <span className="text-[11px] font-semibold text-slate-500">
                  Filter by Taste:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTagFilter("all")}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    selectedTagFilter === "all"
                      ? "bg-orange-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  All Tastes
                </button>
                {usedTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTagFilter(t)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      selectedTagFilter === t
                        ? "bg-orange-600 text-white"
                        : "bg-orange-50 text-orange-800 hover:bg-orange-100"
                    }`}
                  >
                    {TASTE_TAG_LABELS[t] || t}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredDishes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No dishes match your search or filter.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredDishes.map((dish) => (
                <div
                  key={dish.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 transition ${
                    dish.is_available
                      ? "border-slate-200"
                      : "border-red-200 bg-red-50/40"
                  }`}
                >
                  <div className="flex gap-3.5">
                    {dish.image_url ? (
                      <img
                        src={dish.image_url}
                        alt={dish.name_en}
                        className={`h-24 w-24 shrink-0 rounded-xl border border-slate-200 object-cover ${
                          dish.is_available ? "" : "grayscale opacity-65"
                        }`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => openEditDishForm(dish)}
                        className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[10px] font-semibold text-slate-500 hover:border-orange-400 hover:text-orange-600"
                      >
                        <ImagePlus className="h-5 w-5" />
                        Add Photo
                      </button>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <DietaryBadge type={dish.dietary_type} />
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {categoryNameMap.get(dish.category_id) || "Menu"}
                        </span>
                      </div>

                      <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                        {dish.name_en}
                      </h3>

                      {dish.taste_tags && dish.taste_tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {dish.taste_tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200"
                            >
                              {TASTE_TAG_LABELS[t] || t}
                            </span>
                          ))}
                        </div>
                      )}

                      {dish.variants.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {dish.variants.map((v) => (
                            <span
                              key={v.id}
                              className="rounded-lg bg-orange-50 px-2 py-0.5 text-xs font-bold text-orange-700"
                            >
                              {v.name_en}: {currencySymbol}
                              {Number(v.price).toFixed(0)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-sm font-bold text-orange-600">
                          {currencySymbol}
                          {Number(dish.base_price).toFixed(2)}
                        </p>
                      )}

                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                        <span>
                          {dish.allow_addons
                            ? `Extras ON (${dish.addOnIds.filter((id) => addOnMap.has(id)).length})`
                            : "No Extras"}
                        </span>
                        <span>&bull;</span>
                        <span>
                          {dish.allow_instructions ? "Customer Note ON" : "Note OFF"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Sliding ON/OFF Stock Switch + Edit/Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={dish.is_available}
                      disabled={togglingDishId === dish.id}
                      onClick={() => handleQuickStockToggle(dish)}
                      className="inline-flex items-center gap-2.5 rounded-xl px-1 py-1 text-left transition disabled:opacity-60"
                    >
                      <span
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          dish.is_available ? "bg-emerald-500" : "bg-red-400"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            dish.is_available ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          dish.is_available ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {togglingDishId === dish.id
                          ? "Updating..."
                          : dish.is_available
                            ? "Available (In Stock)"
                            : "Out of Stock (OFF)"}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditDishForm(dish)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit / Photo
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteDish(dish)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MANAGE CATEGORIES & SAVED EXTRAS */}
      {(categories.length > 0 || activeAddOns.length > 0) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={() => setShowManageDrawer((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-800">
              <Settings2 className="h-4 w-4 text-slate-600" />
              Manage Saved Categories ({categories.length}) &amp; Saved Extras (
              {activeAddOns.length})
            </span>
            {showManageDrawer ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>

          {showManageDrawer && (
            <div className="mt-4 grid gap-6 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Saved Categories
                </h4>
                <div className="mt-2 divide-y divide-slate-100">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <p className="font-semibold text-slate-900">{cat.name_en}</p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryVisible(cat)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                            cat.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {cat.is_active ? "Visible" : "Hidden"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Saved Extras / Add-ons
                </h4>
                {activeAddOns.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No extras saved yet. Add one inside Step 6 of the dish form.
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-slate-100">
                    {activeAddOns.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <p className="font-semibold text-slate-900">
                          {a.name_en}
                          {a.portion_label ? ` (${a.portion_label})` : ""} —{" "}
                          <span className="text-orange-600">
                            +{currencySymbol}
                            {Number(a.price).toFixed(0)}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDeleteAddon(a)}
                          className="rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
