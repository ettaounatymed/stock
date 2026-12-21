import { BadgeEuro, TableOfContents, PackageSearch, PackageCheck, ShoppingCart, PlusCircle, BarChart3, Download, ReceiptText, TrendingUp } from 'lucide-react';

export type ProductRecord = {
  id: string;
  productName: string;
  brand?: string;
  imageUrl?: string;
  category: string;
  sourceCountry: string;
  purchaseDate: string;
  saleDate: string;
  buyPriceEUR: string;
  buyCurrency?: "EUR" | "MAD";
  buyPriceMAD?: string;
  euroRate: string;
  salePriceMAD: string;
  notes: string;
  imei?: string;
  status: "in-stock" | "sold";
};

export type EuroPurchaseRecord = {
  id: string;
  purchaseDate: string;
  euroAmount: string;
  euroPriceMAD: string;
  notes: string;
};

export type ProductFormValues = {
  productName: string;
  brand: string;
  imageUrl: string;
  category: string;
  quantity: string;
  sourceCountry: string;
  purchaseDate: string;
  saleDate: string;
  buyCurrency: "EUR" | "MAD";
  buyPriceEUR: string;
  buyPriceMAD: string;
  euroRate: string;
  salePriceMAD: string;
  isGift: boolean;
  notes: string;
  imei: string;
};

export type EuroFormValues = {
  purchaseDate: string;
  euroAmount: string;
  euroPriceMAD: string;
  notes: string;
};

export type ExpenseCategory = "Import" | "Transport" | "Delivery" | "Packaging" | "Customs" | "Other";
export type ExpenseAllocationMethod = "equal" | "manual";

export type ExpenseAllocation = {
  id: string;
  expenseId: string;
  productId: string;
  amount: string;
};

export type ExpenseRecord = {
  id: string;
  description: string;
  category: ExpenseCategory;
  amount: string;
  currency: "EUR" | "MAD";
  date: string;
  notes: string;
  created_at: string;
  allocationMethod: ExpenseAllocationMethod;
  allocations: ExpenseAllocation[];
};

export type ExpenseFormValues = {
  description: string;
  category: ExpenseCategory;
  amount: string;
  currency: "EUR" | "MAD";
  date: string;
  notes: string;
  allocationMethod: ExpenseAllocationMethod;
  productIds: string[];
  manualAllocations: Record<string, string>;
};

export type ProductCategoryProfit = {
  category: string;
  soldCount: number;
  inStockCount: number;
  revenueMAD: number;
  costMAD: number;
  profitMAD: number;
  profitMargin: number;
  inventoryCostMAD: number;
};

export type StockSummary = {
  totalItems: number;
  inStockCount: number;
  soldCount: number;
  totalProductBuyEUR: number;
  totalBuyMAD: number;
  totalSellMAD: number;
  stockValue: number;
  euroRemaining: number;
  totalProfit: number;
  averageEuroRate: number;
  totalEuroBought: number;
  totalEuroBoughtMAD: number;
  averageProfitPerSoldItem: number;
  profitMargin: number;
  sellThroughRate: number;
  lowStockCount: number;
  lowStockThreshold: number;
  lowStockAlert: boolean;
  categoryProfits: ProductCategoryProfit[];
};

export type TabId =
  | "overview"
  | "products"
  | "in-stock"
  | "sold"
  | "add-product"
  | "euro"
  | "add-euro"
  | "euro-history"
  | "exchange"
  | "statistics"
  | "export"
  | "expenses";

export const emptyProductForm: ProductFormValues = {
  productName: "",
  brand: "",
  imageUrl: "",
  category: "Phone",
  quantity: "1",
  sourceCountry: "Spain",
  purchaseDate: "",
  saleDate: "",
  buyCurrency: "EUR",
  buyPriceEUR: "",
  buyPriceMAD: "",
  euroRate: "",
  salePriceMAD: "",
  isGift: false,
  notes: "",
  imei: "",
};

export const emptyEuroForm: EuroFormValues = {
  purchaseDate: "",
  euroAmount: "",
  euroPriceMAD: "",
  notes: "",
};

export const emptyExpenseForm: ExpenseFormValues = {
  description: "",
  category: "Import",
  amount: "",
  currency: "EUR",
  date: "",
  notes: "",
  allocationMethod: "equal",
  productIds: [],
  manualAllocations: {},
};

export const normalizeDateForInput = (value: string | null | undefined) => {
  const date = value?.trim() ?? "";
  const isoDate = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) {
    return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
  }

  const europeanDate = date.match(/^(\d{2})[-/]([0-1]\d)[-/](\d{4})/);
  return europeanDate ? `${europeanDate[3]}-${europeanDate[2]}-${europeanDate[1]}` : "";
};

export const STOCK_TABS: Array<{ id: TabId; label: string; icon: React.ReactNode | React.ElementType }> = [
  { id: "overview", label: "Overview", icon: TableOfContents },
  { id: "products", label: "Products", icon: PackageSearch  },
  { id: "in-stock", label: "In Stock", icon: PackageCheck },
  { id: "sold", label: "Sold", icon: ShoppingCart },
  { id: "add-product", label: "Add Product", icon: PlusCircle },
  { id: "add-euro", label: "Add Euro Purchase", icon: BadgeEuro },
  { id: "euro-history", label: "Purchase History", icon: BadgeEuro },
  { id: "exchange", label: "EUR/MAD Exchange", icon: TrendingUp },
  { id: "statistics", label: "Statistics", icon: BarChart3  },
  { id: "export", label: "Export", icon: Download  },
  { id: "expenses", label: "Expenses", icon: ReceiptText },
];

export const getProductStatus = (item: Pick<ProductRecord, "status" | "saleDate" | "salePriceMAD">) => {
  if (item.saleDate && Number(item.salePriceMAD || 0) > 0) {
    return "sold";
  }

  return item.status === "sold" ? "sold" : "in-stock";
};

export const isProductGift = (item: Pick<ProductRecord, "status" | "salePriceMAD">) => {
  return item.status === "sold" && Number(item.salePriceMAD || 0) === 0;
};

export const getProductBuyCostMAD = (item: Pick<ProductRecord, "buyCurrency" | "buyPriceEUR" | "buyPriceMAD" | "euroRate">, averageEuroRate = 0) => {
  if (item.buyCurrency === "MAD") {
    return Number(item.buyPriceMAD || 0);
  }

  const euroRate = averageEuroRate || Number(item.euroRate || 0);
  return Number(item.buyPriceEUR || 0) * euroRate;
};

export const normalizeProductCategory = (category: string) => {
  const normalizedCategory = category.trim().toLowerCase();

  if (["phone", "phones", "mobile", "mobiles", "smartphone", "smartphones"].includes(normalizedCategory)) {
    return "Mobile";
  }
  if (["clothes", "clothing"].includes(normalizedCategory)) {
    return "Clothes";
  }
  if (["perfume", "perfumes"].includes(normalizedCategory)) {
    return "Perfume";
  }

  return category.trim() || "Other";
};