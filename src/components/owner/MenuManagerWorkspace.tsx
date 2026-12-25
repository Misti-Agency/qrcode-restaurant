/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderPlus,
  ImagePlus,
  Languages,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type {
  DietaryType,
  MenuAddOnItem,
  MenuCategoryItem,
  MenuDishItem,
} from "@/types/menu";

interface MenuManagerWorkspaceProps {
  currencySymbol: string;
  categories: MenuCategoryItem[];
  dishes: MenuDishItem[];
  addOns: MenuAddOnItem[];
}

interface DraftVariant {
  id?: string;
  name: string;
  price: string;
  isDefault: boolean;
  isAvailable: boolean;
}

type MenuTab = "dishes" | "categories" | "addons";
type PricingMode = "single" | "half_full" | "custom";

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
  const [activeTab, setActiveTab] = useState<MenuTab>("dishes");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filters
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [togglingDishId, setTogglingDishId] = useState<string | null>(null);

  // Dish Form state (Clean 1-box input + 1-tap Half & Full)
  const [showDishForm, setShowDishForm] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishCategoryId, setDishCategoryId] = useState<string>(categories[0]?.id || "");
  const [dishName, setDishName] = useState("");
  const [dishDesc, setDishDesc] = useState("");
  const [dishDietary, setDishDietary] = useState<DietaryType>("veg");
  const [dishImageUrl, setDishImageUrl] = useState("");
  const [dishAvailable, setDishAvailable] = useState(true);

  // Portion / Quantity Pricing Mode
  const [pricingMode, setPricingMode] = useState<PricingMode>("single");
  const [singlePrice, setSinglePrice] = useState("");
  const [halfPrice, setHalfPrice] = useState("");
  const [fullPrice, setFullPrice] = useState("");
  const [halfVariantId, setHalfVariantId] = useState<string | undefined>(undefined);
  const [fullVariantId, setFullVariantId] = useState<string | undefined>(undefined);
  const [customVariants, setCustomVariants] = useState<DraftVariant[]>([]);
  const [dishAddOnIds, setDishAddOnIds] = useState<string[]>([]);

  // Optional translation fine-tune on edit
  const [showManualFix, setShowManualFix] = useState(false);
  const [manualNameGu, setManualNameGu] = useState("");
  const [manualNameHi, setManualNameHi] = useState("");

  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingDish, setSavingDish] = useState(false);

  // Category Form state (1 single Name box)
  const [catName, setCatName] = useState("");
  const [catSortOrder, setCatSortOrder] = useState("0");
  const [savingCat, setSavingCat] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatSort, setEditCatSort] = useState("0");

  // Add-on Form state (1 single Name box)
  const [addonName, setAddonName] = useState("");
  const [addonPrice, setAddonPrice] = useState("");
  const [savingAddon, setSavingAddon] = useState(false);

  function openNewDishForm() {
    setNotice(null);
    setEditingDishId(null);
    setDishCategoryId(
      selectedCategoryFilter !== "all"
        ? selectedCategoryFilter
        : categories[0]?.id || ""
    );
    setDishName("");
    setDishDesc("");
    setDishDietary("veg");
    setDishImageUrl("");
    setDishAvailable(true);
    setPricingMode("single");
    setSinglePrice("");
    setHalfPrice("");
    setFullPrice("");
    setHalfVariantId(undefined);
    setFullVariantId(undefined);
    setCustomVariants([]);
    setDishAddOnIds([]);
    setShowManualFix(false);
    setManualNameGu("");
    setManualNameHi("");
    setShowDishForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEditDishForm(dish: MenuDishItem) {
    setNotice(null);
    setEditingDishId(dish.id);
    setDishCategoryId(dish.category_id);
    setDishName(dish.name_en);
    setDishDesc(dish.description_en || "");
    setDishDietary(dish.dietary_type);
    setDishImageUrl(dish.image_url || "");
    setDishAvailable(dish.is_available);
    setDishAddOnIds(dish.addOnIds);
    setShowManualFix(false);
    setManualNameGu(dish.name_gu || "");
    setManualNameHi(dish.name_hi || "");

    const halfVar = dish.variants.find(
      (v) => v.name_en.trim().toLowerCase() === "half"
    );
    const fullVar = dish.variants.find(
      (v) => v.name_en.trim().toLowerCase() === "full"
    );

    if (dish.variants.length === 0) {
      setPricingMode("single");
      setSinglePrice(String(dish.base_price));
      setHalfPrice("");
      setFullPrice("");
      setHalfVariantId(undefined);
      setFullVariantId(undefined);
      setCustomVariants([]);
    } else if (dish.variants.length === 2 && halfVar && fullVar) {
      setPricingMode("half_full");
      setHalfPrice(String(halfVar.price));
      setFullPrice(String(fullVar.price));
      setHalfVariantId(halfVar.id);
      setFullVariantId(fullVar.id);
      setSinglePrice(String(dish.base_price));
      setCustomVariants([]);
    } else {
      setPricingMode("custom");
      setSinglePrice(String(dish.base_price));
      setHalfPrice("");
      setFullPrice("");
      setHalfVariantId(undefined);
      setFullVariantId(undefined);
      setCustomVariants(
        dish.variants.map((v) => ({
          id: v.id,
          name: v.name_en,
          price: String(v.price),
          isDefault: v.is_default,
          isAvailable: v.is_available,
        }))
      );
    }

    setShowDishForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  function addCustomSizeRow() {
    setCustomVariants((prev) => [
      ...prev,
      {
        name: prev.length === 0 ? "Small" : prev.length === 1 ? "Medium" : "Large",
        price: "",
        isDefault: prev.length === 0,
        isAvailable: true,
      },
    ]);
  }

  function updateCustomVariant(
    idx: number,
    field: keyof DraftVariant,
    value: string | boolean
  ) {
    setCustomVariants((prev) =>
      prev.map((v, i) => {
        if (field === "isDefault" && value === true) {
          return { ...v, isDefault: i === idx };
        }
        return i === idx ? { ...v, [field]: value } : v;
      })
    );
  }

  function removeCustomVariant(idx: number) {
    setCustomVariants((prev) => prev.filter((_, i) => i !== idx));
  }

  function toggleDishAddOn(id: string) {
    setDishAddOnIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSaveDish(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSavingDish(true);

    let variantsPayload: Array<{
      id?: string;
      name: string;
      price: number;
      isDefault: boolean;
      isAvailable: boolean;
    }> = [];
    let basePriceNumber = 0;

    if (pricingMode === "single") {
      basePriceNumber = Number(singlePrice);
      if (!Number.isFinite(basePriceNumber) || basePriceNumber < 0) {
        setNotice({ type: "err", text: "Please enter a valid price." });
        setSavingDish(false);
        return;
      }
    } else if (pricingMode === "half_full") {
      const h = Number(halfPrice);
      const f = Number(fullPrice);
      if (!Number.isFinite(h) || h < 0 || !Number.isFinite(f) || f < 0) {
        setNotice({ type: "err", text: "Please enter valid Half and Full prices." });
        setSavingDish(false);
        return;
      }
      basePriceNumber = Math.min(h, f);
      variantsPayload = [
        { id: halfVariantId, name: "Half", price: h, isDefault: true, isAvailable: true },
        { id: fullVariantId, name: "Full", price: f, isDefault: false, isAvailable: true },
      ];
    } else {
      const cleaned = customVariants.filter((v) => v.name.trim() !== "");
      if (cleaned.length === 0) {
        setNotice({ type: "err", text: "Please add at least one size or switch to Single Price." });
        setSavingDish(false);
        return;
      }
      variantsPayload = cleaned.map((v, idx) => ({
        id: v.id,
        name: v.name.trim(),
        price: Number(v.price) || 0,
        isDefault: v.isDefault || idx === 0,
        isAvailable: v.isAvailable,
      }));
      basePriceNumber = Math.min(...variantsPayload.map((v) => v.price));
    }

    const payload = {
      id: editingDishId || undefined,
      categoryId: dishCategoryId,
      name: dishName,
      description: dishDesc || null,
      basePrice: basePriceNumber,
      dietaryType: dishDietary,
      imageUrl: dishImageUrl || null,
      isAvailable: dishAvailable,
      variants: variantsPayload,
      addOnIds: dishAddOnIds,
      useManualTranslations: showManualFix,
      manualNameGu: showManualFix ? manualNameGu || null : null,
      manualNameHi: showManualFix ? manualNameHi || null : null,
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
            ? "Dish updated & auto-translated for EN / GU / HI customers!"
            : "Dish added & auto-translated for EN / GU / HI customers!",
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
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to update stock." });
      } else {
        router.refresh();
      }
    } finally {
      setTogglingDishId(null);
    }
  }

  async function handleDeleteDish(dish: MenuDishItem) {
    if (!window.confirm(`Delete "${dish.name_en}" from your menu?`)) return;
    setNotice(null);
    const res = await fetch("/api/owner/menu/items", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: dish.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not delete dish." });
    } else {
      setNotice({ type: "ok", text: `"${dish.name_en}" removed from menu.` });
      router.refresh();
    }
  }

  // Category CRUD (1 box -> auto-translates)
  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSavingCat(true);
    try {
      const res = await fetch("/api/owner/menu/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName,
          sortOrder: Number(catSortOrder) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to add category." });
      } else {
        setNotice({
          type: "ok",
          text: `Category "${catName}" added & auto-translated! Now go to Dishes tab to add items & photos.`,
        });
        setCatName("");
        setCatSortOrder(String((categories.length + 1) * 10));
        router.refresh();
      }
    } finally {
      setSavingCat(false);
    }
  }

  async function handleSaveCategoryEdit(e: React.FormEvent, id: string) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/owner/menu/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name: editCatName,
        sortOrder: Number(editCatSort) || 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not update category." });
    } else {
      setNotice({ type: "ok", text: "Category updated & auto-translated!" });
      setEditingCatId(null);
      router.refresh();
    }
  }

  async function toggleCategoryActive(cat: MenuCategoryItem) {
    const res = await fetch("/api/owner/menu/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id, isActive: !cat.is_active }),
    });
    if (res.ok) router.refresh();
  }

  async function handleDeleteCategory(cat: MenuCategoryItem) {
    const count = dishes.filter((d) => d.category_id === cat.id).length;
    const warn =
      count > 0
        ? `Delete category "${cat.name_en}" AND its ${count} dishes inside it?`
        : `Delete category "${cat.name_en}"?`;
    if (!window.confirm(warn)) return;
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

  // Add-on CRUD (1 box -> auto-translates)
  async function handleCreateAddon(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSavingAddon(true);
    try {
      const res = await fetch("/api/owner/menu/addons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addonName,
          price: Number(addonPrice) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create add-on." });
      } else {
        setNotice({ type: "ok", text: `Add-on "${addonName}" created & auto-translated!` });
        setAddonName("");
        setAddonPrice("");
        router.refresh();
      }
    } finally {
      setSavingAddon(false);
    }
  }

  async function toggleAddonAvailable(addon: MenuAddOnItem) {
    const res = await fetch("/api/owner/menu/addons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: addon.id, isAvailable: !addon.is_available }),
    });
    if (res.ok) router.refresh();
  }

  async function handleDeleteAddon(addon: MenuAddOnItem) {
    if (!window.confirm(`Delete add-on "${addon.name_en}"?`)) return;
    const res = await fetch("/api/owner/menu/addons", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: addon.id }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `Add-on "${addon.name_en}" deleted.` });
      router.refresh();
    }
  }

  const categoryNameMap = new Map(categories.map((c) => [c.id, c.name_en]));

  const filteredDishes = dishes.filter((d) => {
    if (selectedCategoryFilter !== "all" && d.category_id !== selectedCategoryFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        d.name_en.toLowerCase().includes(q) ||
        (d.name_gu && d.name_gu.toLowerCase().includes(q)) ||
        (d.name_hi && d.name_hi.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const inStockCount = dishes.filter((d) => d.is_available).length;
  const outOfStockCount = dishes.length - inStockCount;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Auto-Translation Info Banner */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <Languages className="h-4 w-4 shrink-0 text-blue-600" />
        <p>
          <strong>Auto-Language Ready:</strong> Type menu names in any language
          you prefer (English, Gujarati, or Hindi). Misti Orders automatically
          prepares all 3 languages so customers can switch language when they
          scan the table QR.
        </p>
      </div>

      {/* Menu Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Categories</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{categories.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Dishes</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{dishes.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">In Stock / Out</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {inStockCount}
            <span className="text-sm font-semibold text-red-500"> / {outOfStockCount}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Add-ons (Extras)</p>
          <p className="mt-1 text-2xl font-bold text-orange-600">{addOns.length}</p>
        </div>
      </div>

      {/* Menu Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            {
              key: "dishes" as const,
              label: `Dishes (${dishes.length})`,
              icon: <Utensils className="h-4 w-4" />,
            },
            {
              key: "categories" as const,
              label: `Categories (${categories.length})`,
              icon: <Layers className="h-4 w-4" />,
            },
            {
              key: "addons" as const,
              label: `Add-ons (${addOns.length})`,
              icon: <Sparkles className="h-4 w-4" />,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === tab.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "dishes" && categories.length > 0 && (
          <button
            type="button"
            onClick={openNewDishForm}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" />
            Add New Dish &amp; Photo
          </button>
        )}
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

      {/* ==================================================================== */}
      {/* TAB 1: DISHES                                                        */}
      {/* ==================================================================== */}
      {activeTab === "dishes" && (
        <div className="space-y-5">
          {categories.length === 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
              <p className="text-base font-bold text-amber-900">
                Step 1: Create your first Menu Category first!
              </p>
              <p className="mt-1 text-sm text-amber-800">
                Once you add a category (e.g., Starters, Pizza, Coffee), you can
                add dishes with Photos and Half / Full prices here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("categories")}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
              >
                <FolderPlus className="h-4 w-4" />
                Go to Categories Tab
              </button>
            </div>
          )}

          {/* Add / Edit Dish Form */}
          {showDishForm && categories.length > 0 && (
            <form
              onSubmit={handleSaveDish}
              className="rounded-2xl border-2 border-orange-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {editingDishId ? "Edit Dish" : "Add New Dish"}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowDishForm(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {/* Dish Photo Upload — Right at Top so it's easy to find */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center gap-4">
                    {dishImageUrl ? (
                      <img
                        src={dishImageUrl}
                        alt="Dish preview"
                        className="h-24 w-24 rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-slate-400">
                        <ImagePlus className="h-7 w-7" />
                      </div>
                    )}
                    <div className="flex-1 space-y-2">
                      <p className="text-sm font-bold text-slate-900">
                        Dish Photo (Optional — Add now or anytime later)
                      </p>
                      <p className="text-xs text-slate-500">
                        Supports JPG, PNG, WebP up to 2 MB.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                          <ImagePlus className="h-4 w-4" />
                          {uploadingImage
                            ? "Uploading..."
                            : dishImageUrl
                              ? "Change Photo"
                              : "Upload Dish Photo"}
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
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Category *
                  </label>
                  <select
                    required
                    value={dishCategoryId}
                    onChange={(e) => setDishCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Food Type *
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-2">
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

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Dish Name * (Type in English, Gujarati, or Hindi — auto-translates)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishName}
                    onChange={(e) => setDishName(e.target.value)}
                    placeholder="e.g., Paneer Tikka Masala"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Short Description (Optional — auto-translates)
                  </label>
                  <input
                    type="text"
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="e.g., Spicy grilled paneer cubes in rich tomato gravy"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {/* Quantity / Portion Pricing Mode */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-bold text-slate-900">
                    Quantity &amp; Pricing *
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {[
                      { key: "single" as const, label: "Single Price" },
                      { key: "half_full" as const, label: "Half & Full" },
                      { key: "custom" as const, label: "Custom Sizes" },
                    ].map((mode) => (
                      <button
                        key={mode.key}
                        type="button"
                        onClick={() => {
                          setPricingMode(mode.key);
                          if (mode.key === "custom" && customVariants.length === 0) {
                            addCustomSizeRow();
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                          pricingMode === mode.key
                            ? "border-orange-600 bg-orange-50 text-orange-800"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {pricingMode === "single" && (
                    <div className="mt-4 max-w-xs">
                      <label className="block text-xs font-semibold text-slate-700">
                        Price ({currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        required
                        value={singlePrice}
                        onChange={(e) => setSinglePrice(e.target.value)}
                        placeholder="e.g., 180"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  )}

                  {pricingMode === "half_full" && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Half Quantity Price ({currencySymbol}) *
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          required
                          value={halfPrice}
                          onChange={(e) => setHalfPrice(e.target.value)}
                          placeholder="e.g., 140"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Full Quantity Price ({currencySymbol}) *
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          required
                          value={fullPrice}
                          onChange={(e) => setFullPrice(e.target.value)}
                          placeholder="e.g., 240"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {pricingMode === "custom" && (
                    <div className="mt-4 space-y-2.5">
                      {customVariants.map((v, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 items-center gap-2 rounded-xl bg-slate-50 p-2.5"
                        >
                          <input
                            type="text"
                            required
                            value={v.name}
                            onChange={(e) =>
                              updateCustomVariant(idx, "name", e.target.value)
                            }
                            placeholder="Size (e.g., Small, 250g)"
                            className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                          />
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            required
                            value={v.price}
                            onChange={(e) =>
                              updateCustomVariant(idx, "price", e.target.value)
                            }
                            placeholder={`Price (${currencySymbol})`}
                            className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                          />
                          <label className="col-span-3 flex items-center gap-1 text-[11px] font-medium text-slate-700">
                            <input
                              type="radio"
                              name="defaultVariant"
                              checked={v.isDefault}
                              onChange={() =>
                                updateCustomVariant(idx, "isDefault", true)
                              }
                            />
                            Default
                          </label>
                          <button
                            type="button"
                            onClick={() => removeCustomVariant(idx)}
                            className="col-span-1 flex justify-end text-red-600 hover:text-red-800"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={addCustomSizeRow}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Another Size
                      </button>
                    </div>
                  )}
                </div>

                {/* Add-ons Picker */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-bold text-slate-900">
                    Available Add-ons / Extras (Optional)
                  </p>
                  {addOns.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-500">
                      No add-ons created yet. You can add extras like Extra Cheese in the Add-ons tab.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {addOns.map((a) => {
                        const checked = dishAddOnIds.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => toggleDishAddOn(a.id)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              checked
                                ? "border-orange-600 bg-orange-50 text-orange-800"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {checked ? "✓ " : "+ "}
                            {a.name_en} ({currencySymbol}
                            {Number(a.price).toFixed(0)})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Optional Translation Tweak on Edit */}
                {editingDishId && (
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => setShowManualFix((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <Languages className="h-4 w-4" />
                      {showManualFix
                        ? "Use Automatic Translation Instead"
                        : "Fine-tune Auto-Translated Gujarati / Hindi Name (Optional)"}
                    </button>
                    {showManualFix && (
                      <div className="mt-2.5 grid gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Gujarati Name
                          </label>
                          <input
                            type="text"
                            value={manualNameGu}
                            onChange={(e) => setManualNameGu(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Hindi Name
                          </label>
                          <input
                            type="text"
                            value={manualNameHi}
                            onChange={(e) => setManualNameHi(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <label className="sm:col-span-2 flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={dishAvailable}
                    onChange={(e) => setDishAvailable(e.target.checked)}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Dish is currently In Stock (Available for customers)
                </label>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={savingDish || uploadingImage}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  {savingDish
                    ? "Saving & Translating..."
                    : editingDishId
                      ? "Save Dish Changes"
                      : "Save Dish to Menu"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDishForm(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          {categories.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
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
                  placeholder="Search dish..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-orange-500"
                />
              </div>
            </div>
          )}

          {/* Dish Cards */}
          {filteredDishes.length === 0 && categories.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No dishes added yet. Tap <strong>+ Add New Dish &amp; Photo</strong> above to add your first item!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredDishes.map((dish) => (
                <div
                  key={dish.id}
                  className={`flex gap-3.5 rounded-2xl border bg-white p-4 transition ${
                    dish.is_available
                      ? "border-slate-200"
                      : "border-red-200 bg-red-50/30 opacity-85"
                  }`}
                >
                  {dish.image_url ? (
                    <img
                      src={dish.image_url}
                      alt={dish.name_en}
                      className="h-24 w-24 shrink-0 rounded-xl border border-slate-200 object-cover"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditDishForm(dish)}
                      title="Click to add photo"
                      className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[10px] font-semibold text-slate-500 hover:border-orange-400 hover:text-orange-600"
                    >
                      <ImagePlus className="h-5 w-5" />
                      Add Photo
                    </button>
                  )}

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <DietaryBadge type={dish.dietary_type} />
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {categoryNameMap.get(dish.category_id) || "Menu"}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                        {dish.name_en}
                      </h3>
                      {(dish.name_gu || dish.name_hi) && (
                        <p className="truncate text-[11px] text-slate-500">
                          Auto: {[dish.name_gu, dish.name_hi].filter(Boolean).join(" • ")}
                        </p>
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
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={togglingDishId === dish.id}
                        onClick={() => handleQuickStockToggle(dish)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          dish.is_available
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-red-100 text-red-700 hover:bg-red-200"
                        }`}
                      >
                        {dish.is_available ? "● In Stock" : "○ Out of Stock"}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditDishForm(dish)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: CATEGORIES (Single Box + Auto-Translate)                      */}
      {/* ==================================================================== */}
      {activeTab === "categories" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-bold text-slate-900">
              Add New Menu Category
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Type in English, Gujarati, or Hindi — it will automatically
              translate for all customers when they scan the QR.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g., Starters, Punjabi, Cold Coffee"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Display Order
                </label>
                <input
                  type="number"
                  min={0}
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingCat}
              className="mt-4 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {savingCat ? "Adding & Translating..." : "Add Category"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              Your Categories ({categories.length})
            </h3>
            {categories.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No categories yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {categories.map((cat) => (
                  <div key={cat.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                            #{cat.sort_order}
                          </span>
                          <p className="font-semibold text-slate-900">{cat.name_en}</p>
                          <span className="text-xs text-slate-500">
                            ({dishes.filter((d) => d.category_id === cat.id).length} dishes)
                          </span>
                        </div>
                        {(cat.name_gu || cat.name_hi) && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Auto: {[cat.name_gu, cat.name_hi].filter(Boolean).join(" • ")}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCategoryActive(cat)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                            cat.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {cat.is_active ? "Visible" : "Hidden"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditCatName(cat.name_en);
                            setEditCatSort(String(cat.sort_order));
                          }}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {editingCatId === cat.id && (
                      <form
                        onSubmit={(e) => handleSaveCategoryEdit(e, cat.id)}
                        className="mt-3 grid gap-2.5 rounded-xl bg-slate-50 p-3 sm:grid-cols-3"
                      >
                        <input
                          type="text"
                          required
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          placeholder="Category Name"
                          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="number"
                          value={editCatSort}
                          onChange={(e) => setEditCatSort(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <div className="sm:col-span-3 flex gap-2">
                          <button
                            type="submit"
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: ADD-ONS (Single Box + Auto-Translate)                         */}
      {/* ==================================================================== */}
      {activeTab === "addons" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateAddon}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-base font-bold text-slate-900">
              Add Reusable Extra / Add-on
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Create once (e.g., Extra Cheese +₹40, Butter +₹20) and attach to any dish.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Add-on Name * (Any language — auto-translates)
                </label>
                <input
                  type="text"
                  required
                  value={addonName}
                  onChange={(e) => setAddonName(e.target.value)}
                  placeholder="e.g., Extra Cheese"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Price ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  required
                  value={addonPrice}
                  onChange={(e) => setAddonPrice(e.target.value)}
                  placeholder="40"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingAddon}
              className="mt-4 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {savingAddon ? "Saving & Translating..." : "Add Extra"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              All Add-ons ({addOns.length})
            </h3>
            {addOns.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No add-ons added yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {addOns.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {a.name_en} &bull;{" "}
                        <span className="text-orange-600">
                          +{currencySymbol}
                          {Number(a.price).toFixed(2)}
                        </span>
                      </p>
                      {(a.name_gu || a.name_hi) && (
                        <p className="text-[11px] text-slate-500">
                          Auto: {[a.name_gu, a.name_hi].filter(Boolean).join(" • ")}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => toggleAddonAvailable(a)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                          a.is_available
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {a.is_available ? "Available" : "Out of Stock"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddon(a)}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
