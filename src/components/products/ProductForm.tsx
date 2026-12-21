"use client";

import type { ChangeEvent, FormEvent } from "react";
import type { ProductFormValues } from "@/lib/stock";

type ProductFormProps = {
  form: ProductFormValues;
  canEdit: boolean;
  editingId: string | null;
  effectiveEuroRate: number;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function ProductForm({ form, canEdit, editingId, effectiveEuroRate, onChange, onSubmit }: ProductFormProps) {
  const currentBuyPrice = Number(form.buyCurrency === "MAD" ? form.buyPriceMAD || 0 : form.buyPriceEUR || 0);
  const selectedEuroRate = effectiveEuroRate || Number(form.euroRate || 0);
  const estimatedBuyCostMAD = form.buyCurrency === "MAD" ? currentBuyPrice : currentBuyPrice * selectedEuroRate;

  return (
    <article className="rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.35em] text-cyan-200">New entry</p>
          <h2 className="mt-2 text-xl font-semibold text-white">{editingId ? "Update product" : "Add a product"}</h2>
        </div>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100">Uses euro history</span>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block text-sm text-slate-100">
          {form.category === "Perfume" ? "Fragrance name and size" : "Product name"}
          <input
            name="productName"
            value={form.productName}
            onChange={onChange}
            placeholder={form.category === "Perfume" ? "Libre Eau de Parfum 90 ml" : "iPhone 14 / jacket / shoes"}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none ring-0 transition placeholder:text-slate-400 focus:border-cyan-400"
          />
        </label>

        {form.category === "Perfume" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-slate-100">
              Brand
              <input name="brand" value={form.brand} onChange={onChange} placeholder="Yves Saint Laurent" className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
            </label>
            <label className="block text-sm text-slate-100">
              Photo URL (optional)
              <input type="url" name="imageUrl" value={form.imageUrl} onChange={onChange} placeholder="https://..." className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
            </label>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-slate-100">
            Category
            <select name="category" value={form.category} onChange={onChange} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400">
              <option>Phone</option>
              <option>Clothes</option>
              <option>Accessories</option>
              <option>Perfume</option>
              <option>Other</option>
            </select>
          </label>

          <label className="block text-sm text-slate-100">
            Source country
            <select name="sourceCountry" value={form.sourceCountry} onChange={onChange} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400">
              <option>Spain</option>
              <option>France</option>
              <option>Morocco</option>
              <option>Other</option>
            </select>
          </label>
        </div>

        {!editingId ? (
          <label className="block text-sm text-slate-100">
            Quantity
            <input type="number" min="1" step="1" name="quantity" value={form.quantity} onChange={onChange} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
            <span className="mt-1 block text-xs text-slate-400">Buy price is entered per item.</span>
          </label>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm text-slate-100">
            Purchase date
            <input type="date" name="purchaseDate" value={form.purchaseDate} onChange={onChange} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
          </label>

          <label className="block text-sm text-slate-100">
            Sale date
            <input type="date" name="saleDate" value={form.saleDate} onChange={onChange} required={form.isGift} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm text-slate-100">
            Purchase currency
            <select name="buyCurrency" value={form.buyCurrency} onChange={onChange} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400">
              <option value="MAD">MAD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>

          <label className="block text-sm text-slate-100">
            Buy price ({form.buyCurrency})
            <input type="number" min="0" step="0.01" name={form.buyCurrency === "MAD" ? "buyPriceMAD" : "buyPriceEUR"} value={form.buyCurrency === "MAD" ? form.buyPriceMAD : form.buyPriceEUR} onChange={onChange} placeholder={form.buyCurrency === "MAD" ? "3500" : "350"} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
            {currentBuyPrice > 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                {form.buyCurrency === "MAD"
                  ? `Purchase cost: ${estimatedBuyCostMAD.toFixed(2)} MAD.`
                  : selectedEuroRate > 0
                    ? `Using the current weighted average of ${selectedEuroRate.toFixed(2)} MAD / EUR. Estimated cost: ${estimatedBuyCostMAD.toFixed(2)} MAD.`
                    : "Add euro purchase history to calculate EUR → MAD automatically."}
              </p>
            ) : null}
          </label>

          {form.buyCurrency === "EUR" ? (
            <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-sm text-cyan-50">
              {editingId && Number(form.euroRate || 0) > 0 ? (
                <p>Rate recorded at purchase: {Number(form.euroRate).toFixed(2)} MAD / EUR.</p>
              ) : (
                <p>Current weighted average: {effectiveEuroRate > 0 ? `${effectiveEuroRate.toFixed(2)} MAD / EUR` : "not available"}.</p>
              )}
              <p className="mt-1 text-xs text-cyan-100/80">This rate is kept as a purchase reference. Cost and profit are recalculated with the current weighted average whenever euro purchase history changes.</p>
            </div>
          ) : null}

          <label className="block text-sm text-slate-100">
            IMEI (optional)
            <input name="imei" value={form.imei} onChange={onChange} placeholder="For iPhone / device serial" className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
          </label>
        </div>

        <p className="rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-sm text-cyan-50">
          Enter a sale date and price to record a sale, or mark the item as a gift to record a 0 MAD sale. Leave sale details empty to keep it in stock.
        </p>

        <div className="block text-sm text-slate-100">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="isGift" checked={form.isGift} onChange={onChange} className="h-4 w-4 accent-cyan-400" />
            This product was given as a gift (0 MAD)
          </label>
          <label className="mt-2 block">
            Sale price (MAD)
            <input type="number" min="0" step="0.01" name="salePriceMAD" value={form.salePriceMAD} onChange={onChange} placeholder="4200" disabled={form.isGift} className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-60" />
          </label>
          {form.isGift ? <span className="mt-1 block text-xs text-cyan-100">Gift products are recorded as sold for 0 MAD and their purchase cost counts as a loss.</span> : null}
        </div>

        <label className="block text-sm text-slate-100">
          Notes
          <textarea name="notes" value={form.notes} onChange={onChange} rows={3} placeholder="Color, size, serial number, condition, seller..." className="mt-1 w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-cyan-400" />
        </label>

        {!canEdit ? <p className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-50">Read-only view is active. Sign in as the owner to add or edit records.</p> : null}

        <button type="submit" disabled={!canEdit} className="w-full rounded-2xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-200">
          {editingId ? "Update record" : "Add record"}
        </button>
      </form>
    </article>
  );
}