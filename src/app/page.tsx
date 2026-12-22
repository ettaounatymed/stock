"use client";

import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase, SUPABASE_TABLES } from "@/lib/supabase";
import { emptyEuroForm, emptyExpenseForm, emptyProductForm, getProductBuyCostMAD, getProductStatus, isProductGift, normalizeDateForInput, normalizeProductCategory, type ExpenseAllocation, type ExpenseFormValues, type ExpenseRecord, type EuroFormValues, type EuroPurchaseRecord, type ProductFormValues, type ProductRecord, type StockSummary, type TabId } from "@/lib/stock";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { Menu, X } from "lucide-react";
import { UserProfile } from "@/components/layout/UserProfile";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { ProductForm } from "@/components/products/ProductForm";
import { ProductFilters } from "@/components/products/ProductFilters";
import { ProductList } from "@/components/products/ProductList";
import { ProductCard } from "@/components/products/ProductCard";
import { InStockProducts } from "@/components/stock/InStockProducts";
import { SoldProducts } from "@/components/sold/SoldProducts";
import { StatisticsPage } from "@/components/statistics/StatisticsPage";
import { ExchangePage } from "@/components/exchange/ExchangePage";
import { ProductFlowChart } from "@/components/statistics/ProductFlowChart";
import { ExportPanel } from "@/components/export/ExportPanel";
import { AddEuroPurchase } from "@/components/euro/AddEuroPurchase";
import { EuroPurchaseHistory } from "@/components/euro/EuroPurchaseHistory";
import { EuroPurchases } from "@/components/euro/EuroPurchases";
import { ExpensesPage } from "@/components/expenses/ExpensesPage";
import Swal from "sweetalert2";
import type { Session } from "@supabase/supabase-js";

export default function Home() {
  const [records, setRecords] = useState<ProductRecord[]>([]);
  const [euroPurchases, setEuroPurchases] = useState<EuroPurchaseRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormValues>(emptyProductForm);
  const [euroForm, setEuroForm] = useState<EuroFormValues>(emptyEuroForm);
  const [expenseForm, setExpenseForm] = useState<ExpenseFormValues>(emptyExpenseForm);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authStatus, setAuthStatus] = useState("");
  const [ownerLoggedIn, setOwnerLoggedIn] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const canEdit = isOwner;
  const showOwnerGate = !ownerLoggedIn;
  const viewerTabs: TabId[] = ["products", "in-stock", "sold", "statistics", "euro-history", "exchange", "expenses"];

  const isOwnerSession = (session: Session | null) => {
    const user = session?.user;
    const configuredOwnerEmail = process.env.NEXT_PUBLIC_OWNER_EMAIL?.trim().toLowerCase();
    const role = typeof user?.app_metadata?.role === "string" ? user.app_metadata.role : undefined;

    return role === "owner" || Boolean(configuredOwnerEmail && user?.email?.toLowerCase() === configuredOwnerEmail);
  };

  const getSyncErrorMessage = (...errors: Array<{ code?: string; message?: string } | null>) => {
    const message = errors.map((error) => error?.message).filter(Boolean).join(" \n");
    const isRlsError = errors.map((error) => error?.code).filter(Boolean).includes("42501");

    return isRlsError
      ? "Supabase is blocking writes because Row Level Security is not allowing your owner account to save records. Enable RLS policies for stock_records and euro_purchases in Supabase, then try again."
      : `Supabase sync failed: ${message || "Unknown error"}`;
  };

  const syncToSupabase = async (nextRecords: ProductRecord[], nextEuroPurchases: EuroPurchaseRecord[], nextExpenses: ExpenseRecord[]) => {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: false, message: "Supabase is not configured yet. Add your project URL and anon key first." };
    }

    if (!isOwner) {
      return { ok: false, message: "Sign in as the Supabase owner before saving records." };
    }

    const expenseRows = nextExpenses.map((expense) => ({
      id: expense.id,
      description: expense.description,
      category: expense.category,
      amount: expense.amount,
      currency: expense.currency,
      date: expense.date,
      notes: expense.notes,
      created_at: expense.created_at,
      allocation_method: expense.allocationMethod,
    }));
    const allocationRows = nextExpenses.flatMap((expense) => expense.allocations.map((allocation) => ({
      id: allocation.id,
      expense_id: allocation.expenseId,
      product_id: allocation.productId,
      amount: allocation.amount,
    })));
    const [productsResult, euroPurchasesResult, expensesResult, allocationsResult] = await Promise.all([
      supabase.from(SUPABASE_TABLES.products).upsert(nextRecords, { onConflict: "id" }),
      supabase.from(SUPABASE_TABLES.euroPurchases).upsert(nextEuroPurchases, { onConflict: "id" }),
      supabase.from(SUPABASE_TABLES.expenses).upsert(expenseRows, { onConflict: "id" }),
      supabase.from(SUPABASE_TABLES.expenseAllocations).upsert(allocationRows, { onConflict: "id" }),
    ]);

    if (productsResult.error || euroPurchasesResult.error || expensesResult.error || allocationsResult.error) {
      return {
        ok: false,
        message: getSyncErrorMessage(productsResult.error, euroPurchasesResult.error, expensesResult.error, allocationsResult.error),
      };
    }

    return { ok: true, message: "" };
  };

  useEffect(() => {
    const loadFromStorage = () => {
      const saved = window.localStorage.getItem("stock-tracker-records");
      if (saved) {
        try {
          setRecords(JSON.parse(saved) as ProductRecord[]);
        } catch {
          window.localStorage.removeItem("stock-tracker-records");
        }
      }

      const savedEuroPurchases = window.localStorage.getItem("stock-tracker-euro-purchases");
      if (savedEuroPurchases) {
        try {
          setEuroPurchases(JSON.parse(savedEuroPurchases) as EuroPurchaseRecord[]);
        } catch {
          window.localStorage.removeItem("stock-tracker-euro-purchases");
        }
      }

      const savedExpenses = window.localStorage.getItem("stock-tracker-expenses");
      if (savedExpenses) {
        try {
          setExpenses(JSON.parse(savedExpenses) as ExpenseRecord[]);
        } catch {
          window.localStorage.removeItem("stock-tracker-expenses");
        }
      }
    };

    const loadFromSupabase = async () => {
      if (!supabase) {
        loadFromStorage();
        setLoadingData(false);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      setOwnerLoggedIn(Boolean(session));
      const sessionIsOwner = isOwnerSession(session);
      setIsOwner(sessionIsOwner);
      if (session && !sessionIsOwner) {
        setActiveTab("products");
      }

      const [recordsResult, euroPurchasesResult, expensesResult, allocationsResult] = await Promise.all([
        supabase.from(SUPABASE_TABLES.products).select("*").order("purchaseDate", { ascending: false }),
        supabase.from(SUPABASE_TABLES.euroPurchases).select("*").order("purchaseDate", { ascending: false }),
        supabase.from(SUPABASE_TABLES.expenses).select("*").order("date", { ascending: false }),
        supabase.from(SUPABASE_TABLES.expenseAllocations).select("*"),
      ]);

      if (recordsResult.error) {
        console.error("Unable to load products from Supabase", recordsResult.error);
      } else if (recordsResult.data) {
        setRecords(recordsResult.data as ProductRecord[]);
      }

      if (euroPurchasesResult.error) {
        console.error("Unable to load euro purchases from Supabase", euroPurchasesResult.error);
      } else if (euroPurchasesResult.data) {
        setEuroPurchases(euroPurchasesResult.data as EuroPurchaseRecord[]);
      }

      if (expensesResult.error) {
        console.error("Unable to load expenses from Supabase", expensesResult.error);
      } else if (expensesResult.data) {
        const allocationData = allocationsResult.data ?? [];
        setExpenses((expensesResult.data as Array<Record<string, unknown>>).map((expense) => ({
          ...expense,
          amount: String(expense.amount ?? 0),
          allocationMethod: expense.allocation_method === "manual" ? "manual" : "equal",
          allocations: allocationData.filter((allocation) => allocation.expense_id === expense.id).map((allocation) => ({ id: allocation.id, expenseId: allocation.expense_id, productId: allocation.product_id, amount: String(allocation.amount ?? 0) })),
        })) as ExpenseRecord[]);
      }

      setLoadingData(false);
    };

    void loadFromSupabase();

    if (supabase) {
      const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
        setOwnerLoggedIn(Boolean(session));
        const sessionIsOwner = isOwnerSession(session);
        setIsOwner(sessionIsOwner);
        if (session && !sessionIsOwner) {
          setActiveTab("products");
        }
      });

      return () => {
        authListener.subscription.unsubscribe();
      };
    }
  }, []);

  useEffect(() => {
    if (loadingData) {
      return;
    }

    if (isSupabaseConfigured && supabase && ownerLoggedIn) {
      void syncToSupabase(records, euroPurchases, expenses).catch((error) => {
        console.error("Supabase save failed", error);
      });
    }

    window.localStorage.setItem("stock-tracker-records", JSON.stringify(records));
    window.localStorage.setItem("stock-tracker-euro-purchases", JSON.stringify(euroPurchases));
    window.localStorage.setItem("stock-tracker-expenses", JSON.stringify(expenses));
  }, [records, euroPurchases, expenses, loadingData, ownerLoggedIn]);

  const averageEuroRate = useMemo(() => {
    const totalEUR = euroPurchases.reduce((sum, item) => sum + Number(item.euroAmount || 0), 0);
    const totalMAD = euroPurchases.reduce((sum, item) => sum + Number(item.euroPriceMAD || 0), 0);

    return totalEUR > 0 ? totalMAD / totalEUR : 0;
  }, [euroPurchases]);

  const expenseCostByProduct = useMemo(() => expenses.reduce<Record<string, number>>((costs, expense) => {
    const conversionRate = expense.currency === "EUR" ? averageEuroRate : 1;
    expense.allocations.forEach((allocation) => {
      costs[allocation.productId] = (costs[allocation.productId] || 0) + Number(allocation.amount || 0) * conversionRate;
    });
    return costs;
  }, {}), [averageEuroRate, expenses]);

  const generalExpenseCostMAD = useMemo(() => expenses
    .filter((expense) => expense.allocations.length === 0)
    .reduce((total, expense) => {
      const conversionRate = expense.currency === "EUR" ? averageEuroRate : 1;
      return total + Number(expense.amount || 0) * conversionRate;
    }, 0), [averageEuroRate, expenses]);

  const summary: StockSummary = useMemo(() => {
    const totalBuyMAD = records.reduce((sum, item) => {
      return sum + getProductBuyCostMAD(item, averageEuroRate) + (expenseCostByProduct[item.id] || 0);
    }, 0);

    const totalPurchasedEUR = euroPurchases.reduce((sum, item) => sum + Number(item.euroAmount || 0), 0);
    const totalPurchasedEURMAD = euroPurchases.reduce((sum, item) => sum + Number(item.euroPriceMAD || 0), 0);

    const inStockItems = records.filter((item) => getProductStatus(item) === "in-stock");
    const soldItems = records.filter((item) => getProductStatus(item) === "sold");

    const stockValue = inStockItems.reduce((sum, item) => {
      const buyCostMAD = getProductBuyCostMAD(item, averageEuroRate);
      const sellPriceMAD = Number(item.salePriceMAD || 0);

      return sum + (sellPriceMAD > 0 ? sellPriceMAD : buyCostMAD + (expenseCostByProduct[item.id] || 0));
    }, 0);

    const soldProfit = soldItems.reduce((sum, item) => {
      const buyCostMAD = getProductBuyCostMAD(item, averageEuroRate);

      return sum + (Number(item.salePriceMAD || 0) - buyCostMAD - (expenseCostByProduct[item.id] || 0));
    }, 0) - generalExpenseCostMAD;

    const soldBuyCostMAD = soldItems.reduce((sum, item) => {
      return sum + getProductBuyCostMAD(item, averageEuroRate) + (expenseCostByProduct[item.id] || 0);
    }, 0);

    const categoryNames = new Set(["Mobile", "Clothes", "Perfume"]);
    records.forEach((item) => {
      categoryNames.add(normalizeProductCategory(item.category));
    });

    const totalSoldRevenueMAD = soldItems.reduce((sum, item) => sum + Number(item.salePriceMAD || 0), 0);
    const categoryProfits = Array.from(categoryNames, (category) => {
      const categoryRecords = records.filter((item) => normalizeProductCategory(item.category) === category);
      const categorySoldItems = categoryRecords.filter((item) => getProductStatus(item) === "sold");
      const categoryRevenueMAD = categorySoldItems.reduce((sum, item) => sum + Number(item.salePriceMAD || 0), 0);
      const categoryProductCostMAD = categorySoldItems.reduce((sum, item) => {
        return sum + getProductBuyCostMAD(item, averageEuroRate) + (expenseCostByProduct[item.id] || 0);
      }, 0);
      const generalExpenseShare = totalSoldRevenueMAD > 0
        ? categoryRevenueMAD / totalSoldRevenueMAD
        : soldItems.length > 0
          ? categorySoldItems.length / soldItems.length
          : 0;
      const categoryCostMAD = categoryProductCostMAD + generalExpenseCostMAD * generalExpenseShare;
      const categoryProfitMAD = categoryRevenueMAD - categoryCostMAD;
      const inventoryCostMAD = categoryRecords
        .filter((item) => getProductStatus(item) === "in-stock")
        .reduce((sum, item) => {
          return sum + getProductBuyCostMAD(item, averageEuroRate) + (expenseCostByProduct[item.id] || 0);
        }, 0);

      return {
        category,
        soldCount: categorySoldItems.length,
        inStockCount: categoryRecords.filter((item) => getProductStatus(item) === "in-stock").length,
        revenueMAD: categoryRevenueMAD,
        costMAD: categoryCostMAD,
        profitMAD: categoryProfitMAD,
        profitMargin: categoryCostMAD > 0 ? (categoryProfitMAD / categoryCostMAD) * 100 : 0,
        inventoryCostMAD,
      };
    });

    const totalSellMAD = records.reduce((sum, item) => sum + Number(item.salePriceMAD || 0), 0);
    const averageProfitPerSoldItem = soldItems.length > 0 ? soldProfit / soldItems.length : 0;
    const profitMargin = soldBuyCostMAD > 0 ? (soldProfit / soldBuyCostMAD) * 100 : 0;
    const sellThroughRate = records.length > 0 ? (soldItems.length / records.length) * 100 : 0;
    const lowStockThreshold = 4;
    const lowStockCount = inStockItems.length;
    const lowStockAlert = lowStockCount > 0 && lowStockCount <= lowStockThreshold;

    return {
      totalItems: records.length,
      inStockCount: inStockItems.length,
      soldCount: soldItems.length,
      totalProductBuyEUR: records.reduce((sum, item) => {
        return sum + (item.buyCurrency === "MAD" ? 0 : Number(item.buyPriceEUR || 0));
      }, 0),
      totalBuyMAD,
      totalSellMAD,
      stockValue,
      euroRemaining: Math.max(totalPurchasedEUR - records.reduce((sum, item) => sum + (item.buyCurrency === "MAD" ? 0 : Number(item.buyPriceEUR || 0)), 0), 0),
      totalProfit: soldProfit,
      averageEuroRate,
      totalEuroBought: totalPurchasedEUR,
      totalEuroBoughtMAD: totalPurchasedEURMAD,
      averageProfitPerSoldItem,
      profitMargin,
      sellThroughRate,
      lowStockCount,
      lowStockThreshold,
      lowStockAlert,
      categoryProfits,
    };
  }, [records, euroPurchases, averageEuroRate, expenseCostByProduct, generalExpenseCostMAD]);

  const effectiveEuroRate = averageEuroRate > 0 ? averageEuroRate : 0;
  const filteredRecords = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    if (!keyword) {
      return records;
    }

    return records.filter((item) => {
      const haystack = [item.productName, item.brand || "", item.category, item.sourceCountry, item.notes, item.imei || "", item.purchaseDate, item.saleDate]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [records, searchTerm]);

  const inStockRecords = filteredRecords.filter((item) => getProductStatus(item) === "in-stock");
  const soldRecords = filteredRecords.filter((item) => getProductStatus(item) === "sold");

  const handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    if (event.target instanceof HTMLInputElement && event.target.type === "checkbox") {
      const { checked } = event.target;
      setForm((prev) => ({
        ...prev,
        isGift: checked,
        salePriceMAD: checked ? "0" : Number(prev.salePriceMAD) === 0 ? "" : prev.salePriceMAD,
      }));
      return;
    }

    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit records.");
      return;
    }

    if (!form.productName || !form.purchaseDate) {
      return;
    }

    const quantityCount = Number(form.quantity);
    if (!Number.isInteger(quantityCount) || quantityCount < 1) {
      return;
    }

    const buyCurrency = form.buyCurrency;
    const buyPriceEUR = buyCurrency === "EUR" ? Number(form.buyPriceEUR || 0) : 0;
    const buyPriceMAD = buyCurrency === "MAD" ? Number(form.buyPriceMAD || 0) : 0;
    const existingProduct = editingId ? records.find((item) => item.id === editingId) : undefined;
    const purchaseTimeEuroRate = buyCurrency === "EUR"
      ? existingProduct?.buyCurrency === "EUR" && Number(existingProduct.euroRate || 0) > 0
        ? Number(existingProduct.euroRate)
        : averageEuroRate
      : 0;
    const euroRateForCost = buyCurrency === "EUR" ? averageEuroRate || purchaseTimeEuroRate : 0;
    const saleDate = form.saleDate.trim();
    if (form.isGift && !saleDate) {
      setAuthStatus("A sale date is required when marking a product as a gift.");
      return;
    }
    const salePriceMAD = form.isGift ? 0 : Number(form.salePriceMAD || 0);
    const shouldBeSold = Boolean(saleDate && (form.isGift || salePriceMAD > 0));

    const purchaseCostMAD = buyCurrency === "MAD" ? buyPriceMAD : buyPriceEUR * euroRateForCost;
    const profitMAD = buyCurrency === "MAD" || euroRateForCost > 0 ? salePriceMAD - purchaseCostMAD : 0;

    const nextItem: ProductRecord = {
      id: editingId || crypto.randomUUID(),
      productName: form.productName,
      brand: form.category === "Perfume" ? form.brand.trim() : "",
      imageUrl: form.category === "Perfume" ? form.imageUrl.trim() : "",
      category: form.category,
      sourceCountry: form.sourceCountry,
      purchaseDate: form.purchaseDate.trim(),
      saleDate,
      buyPriceEUR: String(buyPriceEUR),
      buyCurrency,
      buyPriceMAD: String(buyPriceMAD),
      euroRate: String(purchaseTimeEuroRate),
      salePriceMAD: String(salePriceMAD),
      notes: form.notes.trim(),
      imei: form.imei.trim(),
      status: shouldBeSold ? "sold" : "in-stock",
    };

    const nextItems = editingId
      ? [nextItem]
      : Array.from({ length: quantityCount }, () => ({ ...nextItem, id: crypto.randomUUID() }));
    const nextRecords = editingId
      ? records.map((item) => (item.id === editingId ? nextItem : item))
      : [...nextItems, ...records];

    setRecords(nextRecords);

    const syncResult = await syncToSupabase(nextRecords, euroPurchases, expenses);
    if (!syncResult.ok) {
      setAuthStatus(syncResult.message);
    } else {
      setAuthStatus("Saved to Supabase successfully.");
    }

    setEditingId(null);
    setForm(emptyProductForm);
    setActiveTab("products");
    const recordLabel = editingId || quantityCount === 1 ? form.productName : `${quantityCount} × ${form.productName}`;
    window.alert(
      !shouldBeSold
        ? `${recordLabel} ${editingId ? "updated" : "added"} to stock. Profit will be calculated after sale.`
        : buyCurrency === "MAD" || euroRateForCost > 0
          ? `${recordLabel} ${editingId ? "updated" : "added"}. Profit: ${profitMAD.toFixed(2)} MAD.`
          : `${recordLabel} ${editingId ? "updated" : "added"}. Profit will be calculated when euro purchase history is available.`,
    );
  };

  const handleEuroChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setEuroForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleEuroSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit records.");
      return;
    }

    if (!euroForm.purchaseDate || !euroForm.euroAmount || !euroForm.euroPriceMAD) {
      return;
    }

    const nextEuroPurchases = [
      {
        id: crypto.randomUUID(),
        purchaseDate: euroForm.purchaseDate,
        euroAmount: String(Number(euroForm.euroAmount || 0)),
        euroPriceMAD: String(Number(euroForm.euroPriceMAD || 0)),
        notes: euroForm.notes.trim(),
      },
      ...euroPurchases,
    ];

    setEuroPurchases(nextEuroPurchases);

    const syncResult = await syncToSupabase(records, nextEuroPurchases, expenses);
    if (!syncResult.ok) {
      setAuthStatus(syncResult.message);
    } else {
      setAuthStatus("Euro purchase saved to Supabase successfully.");
    }

    setEuroForm(emptyEuroForm);
    setActiveTab("euro");
  };

  const handleExpenseChange = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setExpenseForm((previous) => ({
      ...previous,
      [name]: name === "allocationMethod" ? value as ExpenseFormValues["allocationMethod"] : value,
    }));
  };

  const handleExpenseProductToggle = (productId: string) => {
    setExpenseForm((previous) => {
      const selected = previous.productIds.includes(productId);
      const productIds = selected ? previous.productIds.filter((id) => id !== productId) : [...previous.productIds, productId];
      const manualAllocations = { ...previous.manualAllocations };
      if (selected) {
        delete manualAllocations[productId];
      }
      return { ...previous, productIds, manualAllocations };
    });
  };

  const handleManualAllocationChange = (productId: string, value: string) => {
    setExpenseForm((previous) => ({ ...previous, manualAllocations: { ...previous.manualAllocations, [productId]: value } }));
  };

  const handleExpenseSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit expenses.");
      return;
    }

    const amount = Number(expenseForm.amount || 0);
    if (!expenseForm.description.trim() || !expenseForm.date || amount <= 0) {
      setAuthStatus("Description, date, and a positive amount are required.");
      return;
    }

    const allocationAmount = expenseForm.allocationMethod === "manual"
      ? expenseForm.productIds.reduce((sum, productId) => sum + Number(expenseForm.manualAllocations[productId] || 0), 0)
      : amount;
    if (expenseForm.productIds.length > 0 && expenseForm.allocationMethod === "manual" && Math.abs(allocationAmount - amount) > 0.01) {
      setAuthStatus("Manual allocations must add up to the expense amount.");
      return;
    }

    const existing = expenses.find((expense) => expense.id === editingExpenseId);
    const allocations: ExpenseAllocation[] = expenseForm.productIds.map((productId) => ({
      id: existing?.allocations.find((allocation) => allocation.productId === productId)?.id || crypto.randomUUID(),
      expenseId: editingExpenseId || crypto.randomUUID(),
      productId,
      amount: String(expenseForm.allocationMethod === "manual" ? Number(expenseForm.manualAllocations[productId] || 0) : amount / expenseForm.productIds.length),
    }));
    const expenseId = editingExpenseId || crypto.randomUUID();
    const nextExpense: ExpenseRecord = {
      id: expenseId,
      description: expenseForm.description.trim(),
      category: expenseForm.category,
      amount: String(amount),
      currency: expenseForm.currency,
      date: expenseForm.date,
      notes: expenseForm.notes.trim(),
      created_at: existing?.created_at || new Date().toISOString(),
      allocationMethod: expenseForm.allocationMethod,
      allocations: allocations.map((allocation) => ({ ...allocation, expenseId })),
    };
    const nextExpenses = editingExpenseId ? expenses.map((expense) => expense.id === editingExpenseId ? nextExpense : expense) : [nextExpense, ...expenses];
    setExpenses(nextExpenses);
    if (editingExpenseId && supabase && isSupabaseConfigured) {
      const clearAllocationsResult = await supabase.from(SUPABASE_TABLES.expenseAllocations).delete().eq("expense_id", editingExpenseId);
      if (clearAllocationsResult.error) {
        setAuthStatus(`Failed to update expense allocations: ${clearAllocationsResult.error.message}`);
        return;
      }
    }
    const syncResult = await syncToSupabase(records, euroPurchases, nextExpenses);
    setAuthStatus(syncResult.ok ? "Expense saved successfully." : syncResult.message);
    setExpenseForm(emptyExpenseForm);
    setEditingExpenseId(null);
  };

  const handleExpenseEdit = (expense: ExpenseRecord) => {
    setEditingExpenseId(expense.id);
    setExpenseForm({
      description: expense.description,
      category: expense.category,
      amount: expense.amount,
      currency: expense.currency,
      date: normalizeDateForInput(expense.date),
      notes: expense.notes,
      allocationMethod: expense.allocationMethod,
      productIds: expense.allocations.map((allocation) => allocation.productId),
      manualAllocations: Object.fromEntries(expense.allocations.map((allocation) => [allocation.productId, allocation.amount])),
    });
  };

  const handleExpenseDelete = async (id: string) => {
    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit expenses.");
      return;
    }
    const result = await Swal.fire({ title: "Delete this expense?", showCancelButton: true, confirmButtonText: "Delete", cancelButtonText: "Cancel" });
    if (!result.isConfirmed) return;
    if (supabase && isSupabaseConfigured) {
      const allocationDelete = await supabase.from(SUPABASE_TABLES.expenseAllocations).delete().eq("expense_id", id);
      const expenseDelete = await supabase.from(SUPABASE_TABLES.expenses).delete().eq("id", id);
      if (allocationDelete.error || expenseDelete.error) {
        setAuthStatus(`Failed to delete expense: ${allocationDelete.error?.message || expenseDelete.error?.message}`);
        return;
      }
    }
    setExpenses((previous) => previous.filter((expense) => expense.id !== id));
    setAuthStatus("Expense deleted successfully.");
  };

  const handleDelete = async (id: string) => {
    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit records.");
      return;
    }

    const result = await Swal.fire({
      title: "Do you want to delete this product?",
      text: "This will permanently remove the product from stock.",
      showCancelButton: true,
      confirmButtonText: "Delete",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) {
      return;
    }

    if (supabase && isSupabaseConfigured) {
      try {
        const deleteResult = await supabase
          .from(SUPABASE_TABLES.products)
          .delete()
          .eq("id", id)
          .select("id");

        if (deleteResult.error) {
          setAuthStatus(`Failed to delete product from Supabase: ${deleteResult.error.message}`);
          return;
        }

        if (!deleteResult.data?.some((item) => item.id === id)) {
          setAuthStatus("Product was not deleted from Supabase. Check the owner account permissions and try again.");
          return;
        }
      } catch (error) {
        setAuthStatus(`Failed to delete product from Supabase: ${error instanceof Error ? error.message : "Unknown error"}`);
        return;
      }
    }

    setRecords((previous) => previous.filter((item) => item.id !== id));
    setExpenses((previous) => previous.map((expense) => ({
      ...expense,
      allocations: expense.allocations.filter((allocation) => allocation.productId !== id),
    })));
    setAuthStatus(isSupabaseConfigured ? "Product permanently deleted from Supabase and stock." : "Product permanently deleted from local stock.");
  };

  const handleEdit = (item: ProductRecord) => {
    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit records.");
      return;
    }

    setEditingId(item.id);
    setForm({
      productName: item.productName,
      brand: item.brand || "",
      imageUrl: item.imageUrl || "",
      category: item.category,
      sourceCountry: item.sourceCountry,
      purchaseDate: normalizeDateForInput(item.purchaseDate),
      saleDate: normalizeDateForInput(item.saleDate),
      buyCurrency: item.buyCurrency || "EUR",
      buyPriceEUR: item.buyPriceEUR,
      buyPriceMAD: item.buyPriceMAD || "",
      euroRate: Number(item.euroRate || 0) > 0 ? item.euroRate : "",
      salePriceMAD: item.salePriceMAD,
      isGift: isProductGift(item),
      notes: item.notes,
      imei: item.imei || "",
      quantity: "1",
    });
    setActiveTab("add-product");
  };

  const handleDeleteEuro = async (id: string) => {
    if (!canEdit) {
      setAuthStatus("Owner sign-in is required to edit records.");
      return;
    }

    const result = await Swal.fire({
      title: "Delete this euro purchase?",
      text: "This will remove it from the purchase history.",
      showCancelButton: true,
      confirmButtonText: "Delete",
      cancelButtonText: "Cancel",
    });

    if (!result.isConfirmed) {
      return;
    }

    if (supabase && isSupabaseConfigured) {
      const deleteResult = await supabase.from(SUPABASE_TABLES.euroPurchases).delete().eq("id", id);
      if (deleteResult.error) {
        setAuthStatus(`Failed to delete euro purchase from Supabase: ${deleteResult.error.message}`);
        return;
      }
    }

    setEuroPurchases((prev) => prev.filter((item) => item.id !== id));
    setAuthStatus("Euro purchase deleted successfully.");
  };

  const handleOwnerSignIn = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!isSupabaseConfigured || !supabase) {
      setAuthStatus("Supabase is not configured yet. Add your project URL and anon key to enable owner-only access.");
      return;
    }

    setAuthStatus("Signing in as owner...");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: authEmail.trim(),
      password: authPassword,
    });

    if (error) {
      setAuthStatus(error.message);
      setOwnerLoggedIn(false);
      return;
    }

    const sessionIsOwner = isOwnerSession(data.session);
    setOwnerLoggedIn(Boolean(data.session));
    setIsOwner(sessionIsOwner);
    setActiveTab(sessionIsOwner ? "overview" : "products");
    setAuthEmail("");
    setAuthPassword("");
    setAuthStatus("Owner access enabled. You can now open the dashboard.");
  };

  const handleOwnerSignOut = async () => {
    if (!supabase) {
      setOwnerLoggedIn(false);
      setAuthStatus("Supabase is not configured yet. Add your project URL and anon key to enable owner-only access.");
      return;
    }

    await supabase.auth.signOut();
    setOwnerLoggedIn(false);
    setIsOwner(false);
    setAuthStatus("Signed out. Sign in again to reopen the dashboard.");
  };

  const exportCsv = () => {
    const header = ["Product", "Category", "Country", "Buy Date", "Sell Date", "Buy Currency", "Buy Price", "EUR Rate at Purchase", "Buy Cost MAD", "Sell Price MAD", "Status", "IMEI", "Profit MAD", "Notes"];

    const rows = records.map((item) => {
      const purchaseTimeEuroRate = Number(item.euroRate || 0);
      const euroRateForCost = averageEuroRate || purchaseTimeEuroRate;
      const buyCostMAD = getProductBuyCostMAD(item, averageEuroRate);
      const status = getProductStatus(item);
      const profitMAD = status === "sold" && (item.buyCurrency === "MAD" || euroRateForCost > 0)
        ? (Number(item.salePriceMAD || 0) - buyCostMAD).toFixed(2)
        : "";

      return [
        item.productName,
        item.category,
        item.sourceCountry,
        item.purchaseDate,
        item.saleDate,
        item.buyCurrency || "EUR",
        item.buyCurrency === "MAD" ? item.buyPriceMAD || "0" : item.buyPriceEUR,
        purchaseTimeEuroRate > 0 ? purchaseTimeEuroRate.toFixed(2) : "",
        buyCostMAD.toFixed(2),
        item.salePriceMAD,
        isProductGift(item) ? "Gift" : status === "sold" ? "Sold" : "In stock",
        item.imei || "",
        profitMAD,
        item.notes,
      ];
    });

    const csv = [header, ...rows].map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stock-tracker.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (showOwnerGate) {
    return (
      <main className="app-shell min-h-screen text-white">
        <section className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
          <UserProfile
            isSupabaseConfigured={isSupabaseConfigured}
            authEmail={authEmail}
            authPassword={authPassword}
            authStatus={authStatus}
            onEmailChange={setAuthEmail}
            onPasswordChange={setAuthPassword}
            onSubmit={handleOwnerSignIn}
          />
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell min-h-screen text-white">
      <section className="flex min-h-screen w-full flex-col gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:px-8">
        <div className="xl:ml-[280px]">
          <Header signOut={handleOwnerSignOut} />
        </div>

        <div className="flex items-center justify-between gap-3 sm:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-2xl border border-blue-400/20 bg-[#081831]/90 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/20"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            Menu
          </button>
          <span className="rounded-full border border-blue-400/20 bg-blue-500/10 px-3 py-2 text-sm text-blue-100">
            {activeTab === "overview" ? "Dashboard" : activeTab}
          </span>
        </div>

        <div className="sm:hidden">
          <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} visibleTabs={isOwner ? undefined : viewerTabs} isMobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />
        </div>

   

        <section className="grid min-w-0 gap-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-5 xl:grid-cols-1 xl:pl-[280px]">
          <div className="hidden sm:block xl:fixed xl:inset-y-0 xl:left-0 xl:z-30 xl:w-[280px] xl:p-4">
            <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} visibleTabs={isOwner ? undefined : viewerTabs} />
          </div>

          <div className="min-w-0 space-y-6">
            {activeTab === "overview" && (
              <article className="rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6">
                <div className="flex items-center justify-between gap-3 sm:hidden">
                  <div>
                    <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">Mobile dashboard</p>
                    <h2 className="mt-1 text-xl font-semibold text-white">Quick actions</h2>
                  </div>
                </div>

                <div className="mt-5 hidden gap-4 sm:grid md:grid-cols-2 xl:grid-cols-3">
                  {[
                    { id: "products", title: "🔎 Products", text: "Search all records and switch to the dedicated stock views.", tone: "cyan" },
                    { id: "in-stock", title: "🟢 In Stock", text: "See only current available products.", tone: "amber" },
                    { id: "sold", title: "✅ Sold", text: "See only products that have already been sold.", tone: "emerald" },
                    { id: "add-product", title: "➕ Add Product", text: "Enter a new item, add IMEI when needed, and mark it sold automatically.", tone: "cyan" },
                    { id: "euro", title: "💶 Euro Purchases", text: "Track every euro buy and keep the average exchange rate used for profit.", tone: "cyan" },
                    { id: "statistics", title: "📊 Statistics", text: "Review stock value, sold items, profit, and euro remaining at a glance.", tone: "cyan" },
                  ].map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setActiveTab(card.id as TabId)}
                      className={`rounded-3xl border p-5 text-left transition ${
                        card.tone === "emerald"
                          ? "border-emerald-400/30 bg-emerald-400/10 hover:bg-emerald-400/15"
                          : card.tone === "amber"
                            ? "border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/15"
                            : "border-cyan-400/30 bg-cyan-400/10 hover:bg-emerald-400/15"
                      }`}
                    >
                      <p className="text-sm uppercase tracking-[0.25em] text-cyan-100">{card.title}</p>
                      <p className="mt-2 text-base text-white">{card.text}</p>
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid gap-3 sm:hidden">
                  {[
                    { id: "products", label: "Products", hint: `${records.length} total` },
                    { id: "in-stock", label: "In Stock", hint: `${summary.inStockCount} active` },
                    { id: "sold", label: "Sold", hint: `${summary.soldCount} sold` },
                    { id: "add-product", label: "Add product", hint: "New entry" },
                    { id: "add-euro", label: "Add euro purchase", hint: "New entry" },
                    { id: "euro-history", label: "Purchase history", hint: "Filtered list" },
                    { id: "statistics", label: "Statistics", hint: "Overview" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id as TabId)}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-4 text-left text-sm font-semibold text-white"
                    >
                      <span>
                        <span className="block">{item.label}</span>
                        <span className="mt-1 block text-xs font-normal text-slate-300">{item.hint}</span>
                      </span>
                      <span className="text-cyan-200">→</span>
                    </button>
                  ))}
                </div>

                <ProductFlowChart records={records} />
              </article>
            )}

            {activeTab === "add-product" && (
              <ProductForm
                form={form}
                canEdit={canEdit}
                editingId={editingId}
                effectiveEuroRate={effectiveEuroRate}
                onChange={handleChange}
                onSubmit={handleSubmit}
              />
            )}

            {activeTab === "add-euro" && (
              <AddEuroPurchase form={euroForm} canEdit={canEdit} onChange={handleEuroChange} onSubmit={handleEuroSubmit} />
            )}

            {activeTab === "euro-history" && <EuroPurchaseHistory purchases={euroPurchases} canEdit={canEdit} onDelete={handleDeleteEuro} />}

            {activeTab === "euro" && (
              <EuroPurchases form={euroForm} canEdit={canEdit} purchases={euroPurchases} averageEuroRate={averageEuroRate} onChange={handleEuroChange} onSubmit={handleEuroSubmit} onDelete={handleDeleteEuro} />
            )}

            {activeTab === "products" && (
              <article className="rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6">
                <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                  <div>
                    <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">Products</p>
                    <h2 className="mt-2 text-xl font-semibold text-white">Search all products</h2>
                  </div>
                </div>

                <ProductFilters searchTerm={searchTerm} onSearchChange={setSearchTerm} visibleCount={filteredRecords.length} totalCount={records.length} />

                <div className="mt-5">
                  <ProductList
                    items={filteredRecords}
                    emptyMessage="No products found."
                    layout="stack"
                    pageSize={4}
                    renderItem={(item) => (
                      <ProductCard key={item.id} item={item} averageEuroRate={averageEuroRate} allocatedExpenseMAD={expenseCostByProduct[item.id] || 0} canEdit={canEdit} onEdit={handleEdit} onDelete={handleDelete} />
                    )}
                  />
                </div>
              </article>
            )}

            {activeTab === "in-stock" && (
              <article className="rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6">
                <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">In Stock</p>
                <h2 className="mt-2 text-xl font-semibold text-white">Available products</h2>
                <ProductFilters searchTerm={searchTerm} onSearchChange={setSearchTerm} visibleCount={inStockRecords.length} totalCount={records.length} />
                <div className="mt-5 space-y-3">
                  <InStockProducts items={inStockRecords} averageEuroRate={averageEuroRate} expenseCostByProduct={expenseCostByProduct} canEdit={canEdit} onEdit={handleEdit} onDelete={handleDelete} pageSize={4} />
                </div>
              </article>
            )}

            {activeTab === "sold" && (
              <article className="rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6">
                <h2 className="mt-2 text-xl font-semibold text-white">Sold products</h2>
                <ProductFilters searchTerm={searchTerm} onSearchChange={setSearchTerm} visibleCount={soldRecords.length} totalCount={records.length} />
                <div className="mt-5 space-y-3">
                  <SoldProducts items={soldRecords} averageEuroRate={averageEuroRate} expenseCostByProduct={expenseCostByProduct} canEdit={canEdit} onEdit={handleEdit} onDelete={handleDelete} pageSize={4} />
                </div>
              </article>
            )}

            {activeTab === "statistics" && <StatisticsPage summary={summary} records={records} onSelectTab={setActiveTab} />}

            {activeTab === "exchange" && <ExchangePage />}

            {activeTab === "export" && <ExportPanel onExport={exportCsv} disabled={records.length === 0} totalCount={records.length} />}

            {activeTab === "expenses" && (
              <ExpensesPage
                expenses={expenses}
                products={records}
                expenseCostByProduct={expenseCostByProduct}
                form={expenseForm}
                canEdit={canEdit}
                editingId={editingExpenseId}
                onChange={handleExpenseChange}
                onProductToggle={handleExpenseProductToggle}
                onManualAllocationChange={handleManualAllocationChange}
                onSubmit={handleExpenseSubmit}
                onEdit={handleExpenseEdit}
                onDelete={handleExpenseDelete}
              />
            )}
          </div>
        </section>

        <footer className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/10 px-4 py-4 text-sm text-slate-200/90 shadow-2xl shadow-black/20 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-6 xl:ml-[280px]">
          <p>{authStatus || "Ready."}</p>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1">{isOwner ? "Owner mode" : "Read only"}</span>
            <button type="button" onClick={handleOwnerSignOut} className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1 transition hover:border-cyan-400/40 hover:bg-cyan-400/10">
              Sign out
            </button>
          </div>
        </footer>
      </section>
    </main>
  );
}