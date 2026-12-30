/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Globe,
  KeyRound,
  Loader2,
  MessageSquareText,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import {
  CUSTOMER_UI_TEXT_EN,
  WORLD_LANGUAGES,
  WORLD_LANGUAGE_MAP,
  type CustomerUiKey,
} from "@/lib/i18n/worldLanguages";
import { TASTE_TAG_LABELS, type DietaryType } from "@/types/menu";
import { UpiPayFirstBox } from "@/components/customer/UpiPayFirstBox";
import { CustomerPayBillModal, type CustomerTableBillSummary } from "@/components/customer/CustomerPayBillModal";
import type { RestaurantBillingProfile, SettledBillRecord } from "@/types/billing";
import type {
  CustomerAddOn,
  CustomerCategory,
  CustomerDish,
  CustomerRestaurantInfo,
  CustomerTableInfo,
} from "@/types/customerMenu";

interface CustomerMenuExperienceProps {
  restaurant: CustomerRestaurantInfo;
  table: CustomerTableInfo;
  categories: CustomerCategory[];
  dishes: CustomerDish[];
  addOns: CustomerAddOn[];
}

interface CartItem {
  key: string;
  dishId: string;
  dishNameEn: string;
  variantId: string | null;
  variantNameEn: string | null;
  unitPrice: number;
  addOnIds: string[];
  addOnNamesEn: string[];
  addOnsTotal: number;
  instructions: string;
  quantity: number;
}

interface LiveOrderItem {
  id: string;
  item_name_snapshot: string;
  variant_name_snapshot: string | null;
  quantity: number;
  line_total: number;
  addons_snapshot: Array<{ name: string; price: number }> | null;
  item_notes: string | null;
}

interface LiveOrderRecord {
  id: string;
  order_number: number | string;
  status: string;
  subtotal: number;
  customer_notes: string | null;
  rejection_reason: string | null;
  created_at: string;
  order_items: LiveOrderItem[];
}

function DietaryDot({ type }: { type: DietaryType }) {
  const color =
    type === "veg"
      ? "border-emerald-600 text-emerald-600"
      : type === "egg"
        ? "border-amber-500 text-amber-500"
        : "border-red-600 text-red-600";
  const dot =
    type === "veg"
      ? "bg-emerald-600"
      : type === "egg"
        ? "bg-amber-500"
        : "bg-red-600";
  return (
    <span
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] bg-white ${color}`}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
    </span>
  );
}

function getBrowserLocationQuick(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => resolve(null), 4000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 3800, maximumAge: 60000 }
    );
  });
}

export function CustomerMenuExperience({
  restaurant,
  table,
  categories,
  dishes,
  addOns,
}: CustomerMenuExperienceProps) {
  const cartStorageKey = `misti_cart_${restaurant.id}_${table.id}`;
  const sessionStorageKey = `misti_session_${restaurant.id}_${table.id}`;
  const deviceStorageKey = "misti_device_id";
  const langStorageKey = `misti_lang_${restaurant.id}`;

  // Language state
  const [selectedLang, setSelectedLang] = useState<string>(
    restaurant.defaultLanguage || "en"
  );
  const [showLangModal, setShowLangModal] = useState<boolean>(true);
  const [langSearch, setLangSearch] = useState("");
  const [translating, setTranslating] = useState(false);
  const [dynamicDict, setDynamicDict] = useState<
    Record<string, Record<string, string>>
  >({});
  const inFlightLangRef = useRef<string | null>(null);
  const checkoutKeyRef = useRef<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [dietaryFilter, setDietaryFilter] = useState<"all" | DietaryType>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedTaste, setSelectedTaste] = useState<string>("all");

  // Customization Modal state
  const [activeDish, setActiveDish] = useState<CustomerDish | null>(null);
  const [pickedVariantId, setPickedVariantId] = useState<string | null>(null);
  const [pickedAddOnIds, setPickedAddOnIds] = useState<string[]>([]);
  const [cookingNote, setCookingNote] = useState("");

  // Cart & Live Order state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderNote, setOrderNote] = useState("");
  const [upiPaymentRef, setUpiPaymentRef] = useState("");
  const [showPayBillModal, setShowPayBillModal] = useState(false);
  const [tableBillSummary, setTableBillSummary] = useState<CustomerTableBillSummary | null>(null);
  const [billProfile, setBillProfile] = useState<RestaurantBillingProfile | null>(null);
  const [lastPaidReceipt, setLastPaidReceipt] = useState<SettledBillRecord | null>(null);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);

  // Session & Live Orders Tracker state
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [liveOrders, setLiveOrders] = useState<LiveOrderRecord[]>([]);
  const [showOrdersDrawer, setShowOrdersDrawer] = useState(false);
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [orderBanner, setOrderBanner] = useState<string | null>(null);

  // Mode 1 OTP Verification state
  const [otpInput, setOtpInput] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Call Waiter Modal state
  const [showWaiterModal, setShowWaiterModal] = useState(false);
  const [callingWaiter, setCallingWaiter] = useState(false);
  const [waiterNotice, setWaiterNotice] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const addOnMap = useMemo(
    () => new Map(addOns.map((a) => [a.id, a])),
    [addOns]
  );

  // Hydrate saved cart, session, deviceId & language
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(cartStorageKey);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }

      const savedSession = localStorage.getItem(sessionStorageKey);
      if (savedSession) setSessionToken(savedSession);

      let devId = localStorage.getItem(deviceStorageKey);
      if (!devId) {
        devId = `dev_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
        localStorage.setItem(deviceStorageKey, devId);
      }
      setDeviceId(devId);

      const savedLang = localStorage.getItem(langStorageKey);
      if (savedLang && WORLD_LANGUAGE_MAP.has(savedLang)) {
        setSelectedLang(savedLang);
      }
      const pickedThisVisit = sessionStorage.getItem(langStorageKey + "_picked");
      if (pickedThisVisit === "1") {
        setShowLangModal(false);
      }
    } catch {
      // ignore storage errors
    }
  }, [cartStorageKey, sessionStorageKey, langStorageKey]);

  // Persist cart & reset checkout idempotency key when cart changes
  useEffect(() => {
    checkoutKeyRef.current = null;
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, cartStorageKey]);

  // Fetch live order status for current session
  const fetchLiveOrders = useCallback(
    async (tokenOverride?: string | null, silent = true) => {
      const activeTok = tokenOverride ?? sessionToken;
      if (!activeTok) return;

      if (!silent) setRefreshingOrders(true);
      try {
        const url = `/api/public/orders/status?slug=${encodeURIComponent(
          restaurant.slug
        )}&token=${encodeURIComponent(
          table.qrToken
        )}&sessionToken=${encodeURIComponent(activeTok)}`;
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            setLiveOrders(data.orders);
          }
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (!silent) setRefreshingOrders(false);
      }
    },
    [sessionToken, restaurant.slug, table.qrToken]
  );

  // Initial load + poll every 8 seconds when customer has an active session
  useEffect(() => {
    if (!sessionToken) return;
    fetchLiveOrders(sessionToken, true);
    const id = setInterval(() => fetchLiveOrders(sessionToken, true), 8000);
    return () => clearInterval(id);
  }, [sessionToken, fetchLiveOrders]);

  // Collect translatable strings
  const allTranslatableTexts = useMemo(() => {
    const set = new Set<string>();
    Object.values(CUSTOMER_UI_TEXT_EN).forEach((s) => set.add(s));
    if (restaurant.welcomeEn) set.add(restaurant.welcomeEn);
    categories.forEach((c) => set.add(c.name_en));
    dishes.forEach((d) => {
      set.add(d.name_en);
      if (d.description_en) set.add(d.description_en);
      d.variants.forEach((v) => set.add(v.name_en));
      d.taste_tags.forEach((t) => set.add(TASTE_TAG_LABELS[t] || t));
    });
    addOns.forEach((a) => set.add(a.name_en));
    return Array.from(set);
  }, [restaurant.welcomeEn, categories, dishes, addOns]);

  // Fetch world translations on language switch
  useEffect(() => {
    if (selectedLang === "en") return;
    if (dynamicDict[selectedLang]) return;
    if (inFlightLangRef.current === selectedLang) return;

    let cancelled = false;
    inFlightLangRef.current = selectedLang;

    async function fetchWorldTranslation() {
      setTranslating(true);
      try {
        const chunkSize = 100;
        const merged: Record<string, string> = {};

        for (let i = 0; i < allTranslatableTexts.length; i += chunkSize) {
          const chunk = allTranslatableTexts.slice(i, i + chunkSize);
          const res = await fetch("/api/public/translate-menu", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetLang: selectedLang,
              texts: chunk,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            Object.assign(merged, data.translations || {});
          }
        }

        if (!cancelled) {
          setDynamicDict((prev) => ({ ...prev, [selectedLang]: merged }));
        }
      } catch {
        // fallback cleanly
      } finally {
        if (!cancelled) setTranslating(false);
        inFlightLangRef.current = null;
      }
    }

    fetchWorldTranslation();
    return () => {
      cancelled = true;
    };
  }, [selectedLang, allTranslatableTexts, dynamicDict]);

  function chooseLanguage(code: string) {
    setSelectedLang(code);
    setShowLangModal(false);
    setLangSearch("");
    try {
      localStorage.setItem(langStorageKey, code);
      sessionStorage.setItem(langStorageKey + "_picked", "1");
    } catch {
      // ignore
    }
  }

  function tUi(key: CustomerUiKey): string {
    const enVal = CUSTOMER_UI_TEXT_EN[key];
    if (selectedLang === "en") return enVal;
    return dynamicDict[selectedLang]?.[enVal] || enVal;
  }

  function tField(en: string, gu?: string | null, hi?: string | null): string {
    if (selectedLang === "en") return en;
    if (selectedLang === "gu" && gu && gu.trim()) return gu;
    if (selectedLang === "hi" && hi && hi.trim()) return hi;
    return dynamicDict[selectedLang]?.[en] || en;
  }

  function tTag(tagCode: string): string {
    const enLabel = TASTE_TAG_LABELS[tagCode] || tagCode;
    if (selectedLang === "en") return enLabel;
    return dynamicDict[selectedLang]?.[enLabel] || enLabel;
  }

  function statusLabel(status: string): { label: string; badgeClass: string } {
    switch (status) {
      case "pending_payment":
        return {
          label: tUi("statusPendingPayment"),
          badgeClass: "bg-violet-100 text-violet-900 border-violet-300",
        };
      case "pending_otp":
        return {
          label: tUi("statusPendingOtp"),
          badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
        };
      case "needs_check":
        return {
          label: tUi("statusNeedsCheck"),
          badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
        };
      case "pending_approval":
        return {
          label: tUi("statusPendingApproval"),
          badgeClass: "bg-blue-100 text-blue-900 border-blue-200",
        };
      case "approved":
        return {
          label: tUi("statusApproved"),
          badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-200",
        };
      case "preparing":
        return {
          label: tUi("statusPreparing"),
          badgeClass: "bg-orange-100 text-orange-900 border-orange-200",
        };
      case "ready":
        return {
          label: tUi("statusReady"),
          badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
        };
      case "served":
        return {
          label: tUi("statusServed"),
          badgeClass: "bg-slate-200 text-slate-800 border-slate-300",
        };
      default:
        return {
          label: tUi("statusRejected"),
          badgeClass: "bg-red-100 text-red-800 border-red-200",
        };
    }
  }

  const currentLangMeta =
    WORLD_LANGUAGE_MAP.get(selectedLang) || WORLD_LANGUAGES[0];
  const isRtl = Boolean(currentLangMeta?.rtl);
  const welcomeMessage = tField(
    restaurant.welcomeEn,
    restaurant.welcomeGu,
    restaurant.welcomeHi
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return WORLD_LANGUAGES;
    return WORLD_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [langSearch]);

  const availableTasteTags = useMemo(
    () => Array.from(new Set(dishes.flatMap((d) => d.taste_tags || []))),
    [dishes]
  );

  const filteredDishes = useMemo(() => {
    return dishes.filter((d) => {
      if (selectedCategory !== "all" && d.category_id !== selectedCategory) {
        return false;
      }
      if (dietaryFilter !== "all" && d.dietary_type !== dietaryFilter) {
        return false;
      }
      if (selectedTaste !== "all" && !(d.taste_tags || []).includes(selectedTaste)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const localizedName = tField(d.name_en, d.name_gu, d.name_hi).toLowerCase();
        const tagMatch = (d.taste_tags || []).some((t) => {
          const enTag = (TASTE_TAG_LABELS[t] || t).toLowerCase();
          const locTag = tTag(t).toLowerCase();
          return t.includes(q) || enTag.includes(q) || locTag.includes(q);
        });
        return (
          d.name_en.toLowerCase().includes(q) ||
          localizedName.includes(q) ||
          (d.description_en || "").toLowerCase().includes(q) ||
          tagMatch
        );
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dishes,
    selectedCategory,
    dietaryFilter,
    selectedTaste,
    searchQuery,
    selectedLang,
    dynamicDict,
  ]);

  const dishesByCategory = useMemo(() => {
    const groups: Array<{ category: CustomerCategory; items: CustomerDish[] }> = [];
    for (const cat of categories) {
      const items = filteredDishes.filter((d) => d.category_id === cat.id);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [categories, filteredDishes]);

  function handleDishAddClick(dish: CustomerDish) {
    if (!dish.is_available) return;

    const dishAddOns = dish.allow_addons
      ? dish.addOnIds
          .map((id) => addOnMap.get(id))
          .filter((a): a is CustomerAddOn => Boolean(a))
      : [];

    const needsModal =
      dish.variants.length > 1 ||
      dishAddOns.length > 0 ||
      (dish.allow_instructions && restaurant.orderNotesEnabled);

    if (!needsModal) {
      const singleVar = dish.variants[0] || null;
      addItemToCart({
        dish,
        variantId: singleVar?.id || null,
        variantNameEn: singleVar?.name_en || null,
        unitPrice: singleVar ? singleVar.price : dish.base_price,
        addOnIds: [],
        instructions: "",
      });
      return;
    }

    const defaultVar =
      dish.variants.find((v) => v.is_default) || dish.variants[0] || null;
    setActiveDish(dish);
    setPickedVariantId(defaultVar?.id || null);
    setPickedAddOnIds([]);
    setCookingNote("");
  }

  function addItemToCart(params: {
    dish: CustomerDish;
    variantId: string | null;
    variantNameEn: string | null;
    unitPrice: number;
    addOnIds: string[];
    instructions: string;
  }) {
    const sortedAddOns = [...params.addOnIds].sort();
    const cleanNote = params.instructions.trim();
    const key = `${params.dish.id}::${params.variantId || "base"}::${sortedAddOns.join(",")}::${cleanNote.toLowerCase()}`;

    const addOnObjects = sortedAddOns
      .map((id) => addOnMap.get(id))
      .filter((a): a is CustomerAddOn => Boolean(a));
    const addOnsTotal = addOnObjects.reduce((s, a) => s + a.price, 0);

    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          key,
          dishId: params.dish.id,
          dishNameEn: params.dish.name_en,
          variantId: params.variantId,
          variantNameEn: params.variantNameEn,
          unitPrice: params.unitPrice,
          addOnIds: sortedAddOns,
          addOnNamesEn: addOnObjects.map((a) => a.name_en),
          addOnsTotal,
          instructions: cleanNote,
          quantity: 1,
        },
      ];
    });
  }

  function handleConfirmCustomization() {
    if (!activeDish) return;
    const chosenVar =
      activeDish.variants.find((v) => v.id === pickedVariantId) ||
      activeDish.variants[0] ||
      null;

    addItemToCart({
      dish: activeDish,
      variantId: chosenVar?.id || null,
      variantNameEn: chosenVar?.name_en || null,
      unitPrice: chosenVar ? chosenVar.price : activeDish.base_price,
      addOnIds: activeDish.allow_addons ? pickedAddOnIds : [],
      instructions: activeDish.allow_instructions ? cookingNote : "",
    });
    setActiveDish(null);
  }

  function updateCartQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function getDishCountInCart(dishId: string): number {
    return cart
      .filter((c) => c.dishId === dishId)
      .reduce((sum, c) => sum + c.quantity, 0);
  }

  // PLACE REAL LIVE ORDER
  async function handlePlaceOrder() {
    if (cart.length === 0 || placingOrder) return;
    setPlacingOrder(true);
    setCartError(null);

    try {
      // Only prompt GPS in Mode 2 (Smart GPS + WiFi)
      let coords: { lat: number; lng: number } | null = null;
      if (restaurant.securityMode === "smart_risk") {
        coords = await getBrowserLocationQuick();
      }

      if (!checkoutKeyRef.current && typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        checkoutKeyRef.current = crypto.randomUUID();
      }

      const res = await fetch("/api/public/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: restaurant.slug,
          qrToken: table.qrToken,
          sessionToken,
          deviceId,
          idempotencyKey: checkoutKeyRef.current,
          customerNotes: orderNote.trim(),
          paymentReference: upiPaymentRef.trim() || null,
          customerLat: coords?.lat ?? null,
          customerLng: coords?.lng ?? null,
          items: cart.map((c) => ({
            dishId: c.dishId,
            variantId: c.variantId,
            addOnIds: c.addOnIds,
            quantity: c.quantity,
            instructions: c.instructions,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCartError(data.error || "Could not place order. Please try again.");
        return;
      }

      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        try {
          localStorage.setItem(sessionStorageKey, data.sessionToken);
        } catch {
          // ignore
        }
      }

      checkoutKeyRef.current = null;
      setCart([]);
      setOrderNote("");
      setUpiPaymentRef("");
      setShowCartDrawer(false);
      setOtpError(null);
      setOtpInput("");

      if (data.customerMessageKey === "pendingPayment") {
        setOrderBanner(tUi("orderPendingPayment"));
      } else if (data.customerMessageKey === "sentToKitchen") {
        setOrderBanner(tUi("orderPlacedKitchen"));
      } else if (data.customerMessageKey === "needsCheck") {
        setOrderBanner(tUi("orderNeedsCheck"));
      } else if (data.customerMessageKey === "otpRequired") {
        setOrderBanner(tUi("enterOtpDesc"));
      } else {
        setOrderBanner(tUi("orderPlacedCashier"));
      }

      await fetchLiveOrders(data.sessionToken || sessionToken, true);
      setShowOrdersDrawer(true);
    } catch {
      setCartError("Network error while placing order. Please try again.");
    } finally {
      setPlacingOrder(false);
    }
  }

  // VERIFY MODE 1 STAFF OTP
  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken || verifyingOtp) return;
    setVerifyingOtp(true);
    setOtpError(null);

    try {
      const res = await fetch("/api/public/orders/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: restaurant.slug,
          qrToken: table.qrToken,
          sessionToken,
          otp: otpInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpError(data.error || "Invalid OTP code.");
      } else {
        setOtpInput("");
        setOrderBanner(tUi("otpVerifiedSuccess"));
        await fetchLiveOrders(sessionToken, true);
      }
    } catch {
      setOtpError("Network error verifying OTP.");
    } finally {
      setVerifyingOtp(false);
    }
  }

  // CALL WAITER
  async function handleCallWaiter(reason: string) {
    setCallingWaiter(true);
    setWaiterNotice(null);
    try {
      const res = await fetch("/api/public/waiter-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: restaurant.slug,
          qrToken: table.qrToken,
          sessionToken,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWaiterNotice({
          type: "err",
          text: data.error || "Could not call waiter.",
        });
      } else {
        if (data.sessionToken && !sessionToken) {
          setSessionToken(data.sessionToken);
          try {
            localStorage.setItem(sessionStorageKey, data.sessionToken);
          } catch {
            // ignore
          }
        }
        setWaiterNotice({ type: "ok", text: tUi("waiterNotified") });
      }
    } catch {
      setWaiterNotice({ type: "err", text: "Network error." });
    } finally {
      setCallingWaiter(false);
    }
  }

  // Cart totals
  const totalCartItems = cart.reduce((sum, c) => sum + c.quantity, 0);
  const subtotal = cart.reduce(
    (sum, c) => sum + (c.unitPrice + c.addOnsTotal) * c.quantity,
    0
  );
  const serviceChargeAmt =
    restaurant.serviceChargePercent > 0
      ? (subtotal * restaurant.serviceChargePercent) / 100
      : 0;
  const taxAmt =
    restaurant.gstEnabled && restaurant.taxPercent > 0
      ? ((subtotal + serviceChargeAmt) * restaurant.taxPercent) / 100
      : 0;
  const estimatedGrandTotal = subtotal + serviceChargeAmt + taxAmt;

  const hasPendingOtpOrder = liveOrders.some((o) => o.status === "pending_otp");

  const fmt = (n: number) => `${restaurant.currencySymbol}${n.toFixed(0)}`;
  const fmtDec = (n: number) => `${restaurant.currencySymbol}${n.toFixed(2)}`;

  const modalSelectedVar = activeDish
    ? activeDish.variants.find((v) => v.id === pickedVariantId) ||
      activeDish.variants[0] ||
      null
    : null;
  const modalBasePrice = activeDish
    ? modalSelectedVar
      ? modalSelectedVar.price
      : activeDish.base_price
    : 0;
  const modalAddOnsPrice = pickedAddOnIds.reduce(
    (sum, id) => sum + (addOnMap.get(id)?.price || 0),
    0
  );
  const modalTotalPrice = modalBasePrice + modalAddOnsPrice;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-50 pb-28 text-slate-900"
    >
      {/* BRANDED HERO HEADER */}
      <header
        className="relative overflow-hidden px-4 pb-6 pt-5 text-white shadow-sm"
        style={{ backgroundColor: restaurant.primaryColor || "#ea580c" }}
      >
        <div className="mx-auto max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-xs font-bold backdrop-blur-xs">
              {tUi("tableLabel")} {table.tableNumber}
              {table.zone ? ` • ${table.zone}` : ""}
            </span>

            <div className="flex items-center gap-1.5">
              {restaurant.waiterCallEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setWaiterNotice(null);
                    setShowWaiterModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-black/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-black/30"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{tUi("callWaiter")}</span>
                </button>
              )}

              {liveOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    fetchLiveOrders(sessionToken, false);
                    setShowOrdersDrawer(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>
                    {tUi("myOrders")} ({liveOrders.length})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowLangModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-900 shadow-xs hover:bg-white"
              >
                <Globe className="h-3.5 w-3.5 text-orange-600" />
                <span>{currentLangMeta.nativeName}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3.5">
            {restaurant.logoUrl ? (
              <img
                src={restaurant.logoUrl}
                alt={restaurant.name}
                className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/40 bg-white object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <UtensilsCrossed className="h-7 w-7 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold tracking-tight">
                {restaurant.name}
              </h1>
              <p className="mt-0.5 text-sm leading-snug text-white/95">
                {welcomeMessage}
              </p>
            </div>
          </div>

          {translating && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[11px] font-semibold text-white">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {tUi("translatingMenu")}
            </div>
          )}
        </div>
      </header>

      {/* PENDING OTP QUICK ALERT BANNER */}
      {hasPendingOtpOrder && !showOrdersDrawer && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <KeyRound className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{tUi("enterOtpTitle")}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowOrdersDrawer(true)}
              className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white"
            >
              {tUi("verifyOtpBtn")}
            </button>
          </div>
        </div>
      )}

      {/* STICKY SEARCH & FILTERS */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-2.5 px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tUi("searchMenuPlaceholder")}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-9 text-sm outline-none focus:border-orange-500 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { k: "all", label: tUi("all") },
                { k: "veg", label: `🟢 ${tUi("veg")}` },
                { k: "non_veg", label: `🔴 ${tUi("nonVeg")}` },
                { k: "egg", label: `🟡 ${tUi("egg")}` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.k}
                type="button"
                onClick={() => setDietaryFilter(opt.k)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  dietaryFilter === opt.k
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {availableTasteTags.length > 0 && (
              <span className="mx-1 h-4 w-px shrink-0 bg-slate-200" />
            )}

            {availableTasteTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setSelectedTaste((prev) => (prev === tag ? "all" : tag))
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  selectedTaste === tag
                    ? "bg-orange-600 text-white"
                    : "border border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <Flame className="h-3 w-3" />
                {tTag(tag)}
              </button>
            ))}
          </div>

          {categories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  selectedCategory === "all"
                    ? "bg-orange-100 text-orange-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tUi("all")} ({dishes.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ${
                    selectedCategory === cat.id
                      ? "bg-orange-100 text-orange-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tField(cat.name_en, cat.name_gu, cat.name_hi)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MENU DISH LIST */}
      <main className="mx-auto max-w-2xl space-y-6 px-4 pt-5">
        {dishesByCategory.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <UtensilsCrossed className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-600">
              {tUi("noDishesFound")}
            </p>
          </div>
        ) : (
          dishesByCategory.map(({ category, items }) => (
            <section key={category.id} className="space-y-3">
              <h2 className="flex items-center justify-between text-base font-extrabold text-slate-900">
                <span>
                  {tField(category.name_en, category.name_gu, category.name_hi)}
                </span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  {items.length}
                </span>
              </h2>

              <div className="space-y-3">
                {items.map((dish) => {
                  const inCartCount = getDishCountInCart(dish.id);
                  const displayName = tField(dish.name_en, dish.name_gu, dish.name_hi);
                  const displayDesc = dish.description_en
                    ? tField(
                        dish.description_en,
                        dish.description_gu,
                        dish.description_hi
                      )
                    : null;
                  const isCustomizable =
                    dish.variants.length > 1 ||
                    (dish.allow_addons && dish.addOnIds.length > 0);

                  return (
                    <div
                      key={dish.id}
                      className={`flex gap-3.5 rounded-2xl border bg-white p-3.5 shadow-2xs transition ${
                        dish.is_available
                          ? "border-slate-200"
                          : "border-slate-200 bg-slate-100/70 opacity-65"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <DietaryDot type={dish.dietary_type} />
                            {(dish.taste_tags || []).slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200"
                              >
                                {tTag(tag)}
                              </span>
                            ))}
                          </div>

                          <h3 className="mt-1.5 text-base font-extrabold leading-tight text-slate-900">
                            {displayName}
                          </h3>

                          {displayDesc && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                              {displayDesc}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {dish.variants.length > 1 ? (
                              dish.variants.map((v) => (
                                <span
                                  key={v.id}
                                  className="rounded-lg bg-orange-50 px-2 py-0.5 text-xs font-bold text-orange-800"
                                >
                                  {tField(v.name_en, v.name_gu, v.name_hi)}:{" "}
                                  {fmt(v.price)}
                                </span>
                              ))
                            ) : (
                              <span className="text-base font-extrabold text-slate-900">
                                {fmt(dish.variants[0]?.price ?? dish.base_price)}
                                {dish.variants[0] &&
                                  dish.variants[0].name_en.toLowerCase() !==
                                    "regular" && (
                                    <span className="ml-1 text-xs font-semibold text-slate-500">
                                      (
                                      {tField(
                                        dish.variants[0].name_en,
                                        dish.variants[0].name_gu,
                                        dish.variants[0].name_hi
                                      )}
                                      )
                                    </span>
                                  )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex w-28 shrink-0 flex-col items-center justify-between gap-2">
                        {dish.image_url ? (
                          <img
                            src={dish.image_url}
                            alt={displayName}
                            className={`h-24 w-28 rounded-xl border border-slate-200 object-cover ${
                              dish.is_available ? "" : "grayscale"
                            }`}
                          />
                        ) : (
                          <div className="flex h-20 w-28 items-center justify-center rounded-xl bg-slate-100 text-slate-300">
                            <UtensilsCrossed className="h-7 w-7" />
                          </div>
                        )}

                        {!dish.is_available ? (
                          <span className="w-full rounded-xl bg-slate-200 py-1.5 text-center text-[11px] font-bold text-slate-600">
                            {tUi("outOfStock")}
                          </span>
                        ) : (
                          <div className="w-full text-center">
                            <button
                              type="button"
                              onClick={() => handleDishAddClick(dish)}
                              className="w-full rounded-xl border-2 border-orange-600 bg-orange-50 py-1.5 text-xs font-extrabold text-orange-700 shadow-2xs transition hover:bg-orange-600 hover:text-white active:scale-95"
                            >
                              {inCartCount > 0
                                ? `${tUi("add")} (${inCartCount})`
                                : `+ ${tUi("add")}`}
                            </button>
                            {isCustomizable && (
                              <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                                {tUi("customizable")}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}

        <footer className="pt-4 text-center text-xs font-semibold text-slate-400">
          Powered by Misti Agency
        </footer>
      </main>

      {/* FLOATING BOTTOM BAR (CART OR LIVE ORDERS) */}
      {(totalCartItems > 0 || liveOrders.length > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            {totalCartItems > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCartError(null);
                  setShowCartDrawer(true);
                }}
                className="flex flex-1 items-center justify-between rounded-2xl px-5 py-3.5 text-white shadow-md transition active:scale-[0.99]"
                style={{ backgroundColor: restaurant.primaryColor || "#ea580c" }}
              >
                <div className="flex items-center gap-2.5 text-left">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-sm font-extrabold">
                    {totalCartItems}
                  </span>
                  <div>
                    <p className="text-sm font-extrabold leading-tight">
                      {fmtDec(estimatedGrandTotal)}
                    </p>
                    <p className="text-[11px] text-white/90">{tUi("yourCart")}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-sm font-extrabold">
                  {tUi("viewCart")}
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  fetchLiveOrders(sessionToken, false);
                  setShowOrdersDrawer(true);
                }}
                className="flex flex-1 items-center justify-between rounded-2xl bg-slate-900 px-5 py-3.5 text-white shadow-md"
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="h-5 w-5 text-emerald-400" />
                  <span className="text-sm font-extrabold">
                    {tUi("myOrders")} ({liveOrders.length})
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                  {hasPendingOtpOrder
                    ? tUi("statusPendingOtp")
                    : statusLabel(liveOrders[0]?.status || "pending_approval").label}
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* WORLDWIDE LANGUAGE PICKER MODAL */}
      {showLangModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div
              className="px-5 py-5 text-white"
              style={{ backgroundColor: restaurant.primaryColor || "#ea580c" }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  <h2 className="text-lg font-extrabold">{restaurant.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLangModal(false)}
                  className="rounded-full bg-white/20 p-1 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-white/95">
                {CUSTOMER_UI_TEXT_EN.chooseLanguageTitle} &bull;{" "}
                {WORLD_LANGUAGES.length}+ Worldwide Languages
              </p>
            </div>

            <div className="border-b border-slate-100 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder={CUSTOMER_UI_TEXT_EN.searchLanguagePlaceholder}
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-orange-500"
                />
              </div>

              {!langSearch.trim() && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {WORLD_LANGUAGES.filter((l) => l.popular).map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => chooseLanguage(lang.code)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        selectedLang === lang.code
                          ? "border-orange-600 bg-orange-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-800 hover:border-orange-400"
                      }`}
                    >
                      {lang.nativeName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-2 gap-2">
                {filteredLanguages.map((lang) => {
                  const active = selectedLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => chooseLanguage(lang.code)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-orange-600 bg-orange-50 text-orange-900"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {lang.nativeName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {lang.name}
                        </p>
                      </div>
                      {active && (
                        <Check className="h-4 w-4 shrink-0 text-orange-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center text-[11px] font-semibold text-slate-500">
              Powered by Misti Agency
            </div>
          </div>
        </div>
      )}

      {/* DISH CUSTOMIZATION MODAL */}
      {activeDish && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
              <div className="flex items-center gap-2.5">
                <DietaryDot type={activeDish.dietary_type} />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {tField(
                      activeDish.name_en,
                      activeDish.name_gu,
                      activeDish.name_hi
                    )}
                  </h3>
                  {activeDish.description_en && (
                    <p className="text-xs text-slate-500">
                      {tField(
                        activeDish.description_en,
                        activeDish.description_gu,
                        activeDish.description_hi
                      )}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveDish(null)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {activeDish.variants.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {tUi("selectSize")}
                  </p>
                  <div className="mt-2 space-y-2">
                    {activeDish.variants.map((v) => {
                      const checked = pickedVariantId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setPickedVariantId(v.id)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                            checked
                              ? "border-orange-600 bg-orange-50 font-bold text-orange-900"
                              : "border-slate-200 bg-white text-slate-800"
                          }`}
                        >
                          <span>{tField(v.name_en, v.name_gu, v.name_hi)}</span>
                          <span>{fmt(v.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDish.allow_addons && activeDish.addOnIds.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <Sparkles className="h-3.5 w-3.5 text-orange-600" />
                    {tUi("addExtras")}
                  </p>
                  <div className="mt-2 space-y-2">
                    {activeDish.addOnIds
                      .map((id) => addOnMap.get(id))
                      .filter((a): a is CustomerAddOn => Boolean(a))
                      .map((addon) => {
                        const checked = pickedAddOnIds.includes(addon.id);
                        return (
                          <button
                            key={addon.id}
                            type="button"
                            onClick={() =>
                              setPickedAddOnIds((prev) =>
                                prev.includes(addon.id)
                                  ? prev.filter((x) => x !== addon.id)
                                  : [...prev, addon.id]
                              )
                            }
                            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                              checked
                                ? "border-orange-600 bg-orange-50 font-bold text-orange-900"
                                : "border-slate-200 bg-white text-slate-800"
                            }`}
                          >
                            <span>
                              {checked ? "✓ " : "+ "}
                              {tField(addon.name_en, addon.name_gu, addon.name_hi)}
                              {addon.portion_label ? ` (${addon.portion_label})` : ""}
                            </span>
                            <span>+{fmt(addon.price)}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {activeDish.allow_instructions && restaurant.orderNotesEnabled && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <MessageSquareText className="h-3.5 w-3.5 text-orange-600" />
                    {tUi("cookingNoteLabel")}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={180}
                    value={cookingNote}
                    onChange={(e) => setCookingNote(e.target.value)}
                    placeholder={tUi("cookingNotePlaceholder")}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-orange-500"
                  />
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={handleConfirmCustomization}
                className="flex w-full items-center justify-between rounded-2xl px-5 py-3.5 text-sm font-extrabold text-white shadow-sm"
                style={{ backgroundColor: restaurant.primaryColor || "#ea580c" }}
              >
                <span>{tUi("addToCart")}</span>
                <span>{fmt(modalTotalPrice)}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CART & LIVE ORDER SUBMISSION DRAWER */}
      {showCartDrawer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-orange-600" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {tUi("yourCart")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {restaurant.name} &bull; {tUi("tableLabel")} {table.tableNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCartDrawer(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {cartError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {cartError}
                </div>
              )}

              {cart.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  {tUi("emptyCart")}
                </p>
              ) : (
                cart.map((item) => {
                  const dishObj = dishes.find((d) => d.id === item.dishId);
                  const localizedDishName = dishObj
                    ? tField(dishObj.name_en, dishObj.name_gu, dishObj.name_hi)
                    : item.dishNameEn;
                  const lineTotal =
                    (item.unitPrice + item.addOnsTotal) * item.quantity;

                  return (
                    <div
                      key={item.key}
                      className="rounded-xl border border-slate-200 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">
                            {localizedDishName}
                          </p>
                          {item.variantNameEn && (
                            <p className="text-xs font-semibold text-orange-700">
                              {item.variantNameEn}
                            </p>
                          )}
                          {item.addOnNamesEn.length > 0 && (
                            <p className="text-xs text-slate-500">
                              + {item.addOnNamesEn.join(", ")}
                            </p>
                          )}
                          {item.instructions && (
                            <p className="mt-0.5 text-xs italic text-slate-500">
                              &ldquo;{item.instructions}&rdquo;
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 text-sm font-extrabold text-slate-900">
                          {fmtDec(lineTotal)}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, -item.quantity)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <div className="inline-flex items-center gap-3 rounded-xl border border-slate-300 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, -1)}
                            className="p-0.5 text-slate-700"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-extrabold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.key, 1)}
                            className="p-0.5 text-orange-600"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {cart.length > 0 && restaurant.orderNotesEnabled && (
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {tUi("orderNoteLabel")}
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder={tUi("orderNotePlaceholder")}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  />
                </div>
              )}

              {cart.length > 0 && (
                <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{tUi("itemsSubtotal")}</span>
                    <span>{fmtDec(subtotal)}</span>
                  </div>
                  {serviceChargeAmt > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>
                        {tUi("serviceCharge")} ({restaurant.serviceChargePercent}%)
                      </span>
                      <span>{fmtDec(serviceChargeAmt)}</span>
                    </div>
                  )}
                  {taxAmt > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>
                        {tUi("gstTax")} ({restaurant.taxPercent}%)
                      </span>
                      <span>{fmtDec(taxAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                    <span>{tUi("estimatedTotal")}</span>
                    <span>{fmtDec(estimatedGrandTotal)}</span>
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && restaurant.payFirstEnabled && restaurant.upiId && (
              <div className="px-4 pb-2">
                <UpiPayFirstBox
                  upiId={restaurant.upiId}
                  payeeName={restaurant.upiPayeeName || restaurant.name}
                  tableNumber={table.tableNumber}
                  amount={estimatedGrandTotal}
                  currencySymbol={restaurant.currencySymbol}
                  paymentRef={upiPaymentRef}
                  onPaymentRefChange={setUpiPaymentRef}
                  title={tUi("payFirstTitle")}
                  subtitle={tUi("payFirstSubtitle")}
                  openAppLabel={tUi("openUpiAppBtn")}
                  refPlaceholder={tUi("upiRefPlaceholder")}
                />
              </div>
            )}

            {cart.length > 0 && (
              <div className="border-t border-slate-100 p-4">
                <button
                  type="button"
                  disabled={placingOrder}
                  onClick={handlePlaceOrder}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-sm disabled:opacity-60"
                  style={{ backgroundColor: restaurant.primaryColor || "#ea580c" }}
                >
                  {placingOrder && <Loader2 className="h-4 w-4 animate-spin" />}
                  {placingOrder
                    ? tUi("placingOrder")
                    : `${restaurant.payFirstEnabled && restaurant.upiId ? tUi("paidPlaceOrderBtn") : tUi("placeOrderBtn")} • ${fmtDec(estimatedGrandTotal)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE ORDERS TRACKER & MODE 1 OTP DRAWER */}
      {showOrdersDrawer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
          <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-emerald-600" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {tUi("myOrders")}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {restaurant.name} &bull; {tUi("tableLabel")} {table.tableNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fetchLiveOrders(sessionToken, false)}
                  className="rounded-full bg-slate-100 p-1.5 text-slate-600"
                  title={tUi("refreshStatus")}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshingOrders ? "animate-spin" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setShowOrdersDrawer(false)}
                  className="rounded-full bg-slate-100 p-1.5 text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {orderBanner && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{orderBanner}</span>
                </div>
              )}

              {/* MODE 1: STAFF OTP VERIFICATION BOX */}
              {hasPendingOtpOrder && (
                <form
                  onSubmit={handleVerifyOtp}
                  className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4"
                >
                  <div className="flex items-center gap-2 text-amber-900">
                    <KeyRound className="h-5 w-5 text-amber-700" />
                    <h4 className="text-sm font-extrabold">
                      {tUi("enterOtpTitle")}
                    </h4>
                  </div>
                  <p className="text-xs text-amber-800">{tUi("enterOtpDesc")}</p>

                  {otpError && (
                    <p className="rounded-lg bg-red-100 px-3 py-2 text-xs font-semibold text-red-700">
                      {otpError}
                    </p>
                  )}

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={otpInput}
                    onChange={(e) =>
                      setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="• • • •"
                    className="w-full rounded-xl border-2 border-amber-300 bg-white py-3 text-center font-mono text-2xl font-extrabold tracking-[0.6em] text-slate-900 outline-none focus:border-orange-500"
                  />

                  <button
                    type="submit"
                    disabled={verifyingOtp || otpInput.length !== 4}
                    className="w-full rounded-xl bg-slate-900 py-3 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {verifyingOtp ? tUi("verifyingOtp") : tUi("verifyOtpBtn")}
                  </button>
                </form>
              )}

              {/* LIVE ORDER CARDS */}
              {liveOrders.map((ord) => {
                const st = statusLabel(ord.status);
                return (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-extrabold text-slate-900">
                        Order #{ord.order_number}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                      {(ord.order_items || []).map((it) => (
                        <div key={it.id} className="flex justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800">
                              {it.quantity}× {it.item_name_snapshot}
                            </span>
                            {it.variant_name_snapshot && (
                              <span className="ml-1 text-orange-700">
                                ({it.variant_name_snapshot})
                              </span>
                            )}
                            {Array.isArray(it.addons_snapshot) &&
                              it.addons_snapshot.length > 0 && (
                                <p className="text-[11px] text-slate-500">
                                  +{" "}
                                  {it.addons_snapshot
                                    .map((a) => a.name)
                                    .join(", ")}
                                </p>
                              )}
                            {it.item_notes && (
                              <p className="text-[11px] italic text-slate-500">
                                &ldquo;{it.item_notes}&rdquo;
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-bold text-slate-900">
                            {fmtDec(Number(it.line_total) || 0)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {ord.rejection_reason && (
                      <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700">
                        {ord.rejection_reason}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <span className="text-slate-400">
                        {new Date(ord.created_at).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {tUi("itemsSubtotal")}: {fmtDec(Number(ord.subtotal) || 0)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CALL WAITER MODAL */}
      {showWaiterModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-orange-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  {tUi("callWaiter")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWaiterModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {waiterNotice && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  waiterNotice.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {waiterNotice.text}
              </div>
            )}

            <div className="mt-4 space-y-2">
              {[
                { label: tUi("needAssistance"), reason: "Call Waiter to Table" },
                { label: tUi("needWater"), reason: "Need Water" },
                { label: tUi("requestBill"), reason: "Request Bill" },
              ].map((opt) => (
                <button
                  key={opt.reason}
                  type="button"
                  disabled={callingWaiter}
                  onClick={() => handleCallWaiter(opt.reason)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-bold text-slate-900 hover:border-orange-400 hover:bg-orange-50 disabled:opacity-50"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
