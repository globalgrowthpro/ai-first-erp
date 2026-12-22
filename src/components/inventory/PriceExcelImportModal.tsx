import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  DollarSign,
  Star,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  formatVipClientEntry,
  parseVipClientEntry,
  type InventoryProduct,
} from "@/lib/inventory-store";
import { toast } from "sonner";

export type PriceImportMode = "price" | "vip";

interface ClientOption {
  id: string;
  name: string;
  nameEn: string;
  phone: string;
}

interface Props {
  open: boolean;
  initialMode: PriceImportMode;
  products: InventoryProduct[];
  clients: ClientOption[];
  onClose: () => void;
  onUpdateProduct: (id: string, updates: Partial<InventoryProduct>) => Promise<void> | void;
}

interface ParsedPreviewRow {
  rowNum: number;
  sku: string;
  product?: InventoryProduct;
  oldPrice?: number;
  newPrice?: number;
  vipPrice?: number;
  rawClient?: string;
  matchedClient?: ClientOption | { id: "ALL_VIP"; name: string; nameEn: string };
  status: "ready" | "sku_not_found" | "client_not_found" | "invalid_price" | "no_change";
  errorMsg?: string;
}

function norm(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");
}

function parsePositiveNum(v: unknown): number | undefined {
  if (v === undefined || v === null || String(v).trim() === "") return undefined;
  const cleaned = String(v).replace(/,/g, "").trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num * 100) / 100;
}

function findColumnValue(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const cNorm = norm(cand);
    const exact = keys.find((k) => norm(k) === cNorm);
    if (exact !== undefined) return row[exact];
  }
  for (const cand of candidates) {
    const cNorm = norm(cand);
    const partial = keys.find((k) => norm(k).includes(cNorm));
    if (partial !== undefined) return row[partial];
  }
  return undefined;
}

export function PriceExcelImportModal({
  open,
  initialMode,
  products,
  clients,
  onClose,
  onUpdateProduct,
}: Props) {
  const { pick, money, n } = useI18n();
  const [mode, setMode] = useState<PriceImportMode>(initialMode);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedPreviewRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync mode when modal re-opens with a different initialMode
  const lastInitialRef = useRef(initialMode);
  if (open && lastInitialRef.current !== initialMode) {
    lastInitialRef.current = initialMode;
    setMode(initialMode);
    setRows([]);
    setFileName("");
  }

  const productBySku = useMemo(() => {
    const m = new Map<string, InventoryProduct>();
    for (const p of products) {
      const k = String(p.sku || "").trim().toUpperCase();
      if (k) m.set(k, p);
    }
    return m;
  }, [products]);

  const matchClient = (
    raw: string
  ): ClientOption | { id: "ALL_VIP"; name: string; nameEn: string } | undefined => {
    const q = norm(raw);
    if (!q) return undefined;
    if (q === "all" || q === "all_vip" || q === "all vip" || q === "الكل" || q === "جميع العملاء") {
      return { id: "ALL_VIP", name: "جميع عملاء VIP", nameEn: "All VIP Clients" };
    }
    return clients.find((c) => {
      if (c.id.toLowerCase() === raw.trim().toLowerCase()) return true;
      if (norm(c.name) === q || norm(c.nameEn) === q) return true;
      if (c.phone && c.phone.replace(/\s+/g, "") === raw.replace(/\s+/g, "")) return true;
      return false;
    });
  };

  const handleDownloadTemplate = (targetMode: PriceImportMode) => {
    const sampleSku = products[0]?.sku || "SHA-115";
    const samplePrice = products[0]?.sellingPrice || 50;
    const sampleClient = clients[0]?.name || "ALL_VIP";

    const data =
      targetMode === "price"
        ? [
            { SKU: sampleSku, Price: samplePrice },
            { SKU: products[1]?.sku || "CAK-001", Price: products[1]?.sellingPrice || 65 },
          ]
        : [
            { SKU: sampleSku, Price: samplePrice, "VIP Price": Math.max(1, samplePrice - 5), Client: sampleClient },
            { SKU: products[1]?.sku || "CAK-001", Price: "", "VIP Price": 55, Client: "ALL_VIP" },
          ];

    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] =
      targetMode === "price"
        ? [{ wch: 18 }, { wch: 14 }]
        : [{ wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 28 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, targetMode === "price" ? "Prices" : "VIP_Prices");
    XLSX.writeFile(
      wb,
      targetMode === "price" ? "update-prices-template.xlsx" : "update-vip-prices-template.xlsx"
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });

      const parsed: ParsedPreviewRow[] = [];
      rawRows.forEach((r, idx) => {
        const rawSku = String(
          findColumnValue(r, ["sku", "كود", "الكود", "كود الصنف", "code"]) ?? ""
        ).trim();
        if (!rawSku) return;

        const product = productBySku.get(rawSku.toUpperCase());
        const rawPriceVal = findColumnValue(r, ["price", "sale_price", "السعر", "سعر البيع", "سعر"]);
        const newPrice = parsePositiveNum(rawPriceVal);
        const hasRawPrice = String(rawPriceVal ?? "").trim() !== "";

        if (mode === "price") {
          if (!product) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              newPrice,
              status: "sku_not_found",
              errorMsg: pick("كود الصنف غير موجود", "SKU not found"),
            });
            return;
          }
          if (newPrice === undefined) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              product,
              oldPrice: product.sellingPrice,
              status: "invalid_price",
              errorMsg: pick("سعر غير صالح", "Invalid price"),
            });
            return;
          }
          parsed.push({
            rowNum: idx + 2,
            sku: rawSku,
            product,
            oldPrice: product.sellingPrice,
            newPrice,
            status: product.sellingPrice === newPrice ? "no_change" : "ready",
          });
        } else {
          const rawVipVal = findColumnValue(r, ["vip price", "vip_price", "سعر vip", "سعر خاص", "vip"]);
          const vipPrice = parsePositiveNum(rawVipVal);
          const rawClient = String(
            findColumnValue(r, ["client", "customer", "العميل", "اسم العميل", "عميل"]) ?? ""
          ).trim();
          const matchedClient = rawClient ? matchClient(rawClient) : undefined;

          if (!product) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              newPrice,
              vipPrice,
              rawClient,
              status: "sku_not_found",
              errorMsg: pick("كود الصنف غير موجود", "SKU not found"),
            });
            return;
          }
          if (hasRawPrice && newPrice === undefined) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              product,
              oldPrice: product.sellingPrice,
              vipPrice,
              rawClient,
              status: "invalid_price",
              errorMsg: pick("سعر البيع غير صالح", "Invalid sale price"),
            });
            return;
          }
          if (vipPrice === undefined && newPrice === undefined) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              product,
              oldPrice: product.sellingPrice,
              rawClient,
              status: "invalid_price",
              errorMsg: pick("أدخل السعر أو سعر VIP", "Provide Price or VIP Price"),
            });
            return;
          }
          if (vipPrice !== undefined && rawClient && !matchedClient) {
            parsed.push({
              rowNum: idx + 2,
              sku: rawSku,
              product,
              oldPrice: product.sellingPrice,
              newPrice,
              vipPrice,
              rawClient,
              status: "client_not_found",
              errorMsg: pick("العميل غير موجود", "Client not found"),
            });
            return;
          }
          parsed.push({
            rowNum: idx + 2,
            sku: rawSku,
            product,
            oldPrice: product.sellingPrice,
            newPrice,
            vipPrice,
            rawClient,
            matchedClient: matchedClient || (vipPrice !== undefined ? { id: "ALL_VIP", name: "جميع عملاء VIP", nameEn: "All VIP Clients" } : undefined),
            status: "ready",
          });
        }
      });

      setRows(parsed);
    } catch (err) {
      console.error("Price excel parse error:", err);
      toast.error(pick("تعذر قراءة ملف Excel", "Failed to read Excel file"));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const readyRows = rows.filter((r) => r.status === "ready");
  const errorRows = rows.filter(
    (r) => r.status === "sku_not_found" || r.status === "client_not_found" || r.status === "invalid_price"
  );

  const handleApply = async () => {
    if (readyRows.length === 0) return;
    setSaving(true);
    setProgress({ done: 0, total: readyRows.length });

    try {
      if (mode === "price") {
        let done = 0;
        for (const r of readyRows) {
          if (!r.product || r.newPrice === undefined) continue;
          await onUpdateProduct(r.product.id, { sellingPrice: r.newPrice });
          done += 1;
          setProgress({ done, total: readyRows.length });
        }
        toast.success(
          pick(
            `تم تحديث أسعار ${done} صنف بنجاح دون المساس بالفروع أو المخزون`,
            `Updated prices for ${done} products without touching branches or stock`
          )
        );
      } else {
        // Group VIP rows by product.id so multiple clients for the same SKU merge cleanly!
        const grouped = new Map<
          string,
          { product: InventoryProduct; sellingPrice?: number; vipEntries: Map<string, number>; hasAllVipPrice?: number }
        >();
        for (const r of readyRows) {
          if (!r.product) continue;
          if (!grouped.has(r.product.id)) {
            const existingMap = new Map<string, number>();
            for (const raw of r.product.vipClientIds || []) {
              const p = parseVipClientEntry(raw);
              if (p.clientKey) {
                existingMap.set(p.clientKey, p.customPrice ?? r.product.vipPrice ?? 0);
              }
            }
            grouped.set(r.product.id, { product: r.product, vipEntries: existingMap });
          }
          const g = grouped.get(r.product.id)!;
          if (r.newPrice !== undefined) g.sellingPrice = r.newPrice;
          if (r.vipPrice !== undefined) {
            const targetKey = r.matchedClient?.id || "ALL_VIP";
            if (targetKey === "ALL_VIP") {
              g.hasAllVipPrice = r.vipPrice;
            }
            g.vipEntries.set(targetKey, r.vipPrice);
          }
        }

        let done = 0;
        const totalProds = grouped.size;
        setProgress({ done: 0, total: totalProds });
        for (const g of grouped.values()) {
          const formattedEntries: string[] = [];
          for (const [clientKey, priceVal] of g.vipEntries.entries()) {
            if (priceVal > 0) {
              formattedEntries.push(formatVipClientEntry(clientKey, priceVal));
            } else {
              formattedEntries.push(clientKey);
            }
          }
          const patch: Partial<InventoryProduct> = {};
          if (g.sellingPrice !== undefined) patch.sellingPrice = g.sellingPrice;
          if (formattedEntries.length > 0) patch.vipClientIds = formattedEntries;
          if (g.hasAllVipPrice !== undefined) patch.vipPrice = g.hasAllVipPrice;

          await onUpdateProduct(g.product.id, patch);
          done += 1;
          setProgress({ done, total: totalProds });
        }
        toast.success(
          pick(
            `تم تحديث الأسعار وأسعار VIP لـ ${done} صنف بنجاح`,
            `Updated prices & VIP pricing for ${done} products`
          )
        );
      }

      setRows([]);
      setFileName("");
      onClose();
    } catch (err) {
      console.error("Apply price Excel updates failed:", err);
      toast.error(pick("حدث خطأ أثناء حفظ بعض التحديثات", "Error saving updates"));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border bg-muted/30 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileSpreadsheet className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-foreground">
                {pick("تحديث الأسعار من Excel (آمن ومحدد)", "Safe Excel Price Updater")}
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {pick(
                  "يحدّث فقط الأسعار (أو أسعار VIP للعملاء) دون لمس الفروع أو المخزون أو الأسماء",
                  "Updates ONLY prices (or client VIP prices) — never touches branches, stock, or names"
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-border/70 shrink-0">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setMode("price");
                setRows([]);
                setFileName("");
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                mode === "price"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <DollarSign className="size-3.5" />
              <span>{pick("تحديث السعر فقط (SKU + Price)", "Price Only (SKU + Price)")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("vip");
                setRows([]);
                setFileName("");
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                mode === "vip"
                  ? "bg-amber-500 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Star className="size-3.5" />
              <span>{pick("أسعار VIP (SKU + Price + VIP + Client)", "VIP Prices (SKU + Price + VIP + Client)")}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate(mode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-bold cursor-pointer"
            >
              <Download className="size-3.5" />
              <span>{pick("تحميل النموذج (.xlsx)", "Download Template (.xlsx)")}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 text-xs font-bold cursor-pointer"
            >
              <Upload className="size-3.5" />
              <span>{pick("رفع ملف Excel", "Upload Excel")}</span>
            </button>
          </div>
        </div>

        {/* Body / Preview */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {rows.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border p-10 text-center space-y-2">
              <FileSpreadsheet className="size-10 text-muted-foreground/50 mx-auto" />
              <p className="text-sm font-bold text-foreground">
                {mode === "price"
                  ? pick("ارفع ملف Excel يحتوي على الأعمدة: SKU و Price", "Upload an Excel file with columns: SKU, Price")
                  : pick(
                      "ارفع ملف Excel يحتوي على الأعمدة: SKU و Price و VIP Price و Client",
                      "Upload an Excel file with columns: SKU, Price, VIP Price, Client"
                    )}
              </p>
              <p className="text-xs text-muted-foreground">
                {pick(
                  "سيتم عرض معاينة قبل الحفظ وتخطي أي صفوف بها أخطاء تلقائياً",
                  "A preview will be shown before saving; invalid or unknown rows are skipped automatically"
                )}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-foreground">
                  {fileName && <span className="font-mono text-muted-foreground me-2">{fileName}</span>}
                  <span>{pick(`إجمالي الصفوف: ${n(rows.length)}`, `Total rows: ${n(rows.length)}`)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                    <CheckCircle2 className="size-3.5" />
                    {pick(`جاهز: ${n(readyRows.length)}`, `Ready: ${n(readyRows.length)}`)}
                  </span>
                  {errorRows.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold">
                      <AlertTriangle className="size-3.5" />
                      {pick(`سيتم تخطي: ${n(errorRows.length)}`, `Skipped: ${n(errorRows.length)}`)}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-start font-bold">#</th>
                      <th className="p-2.5 text-start font-bold">SKU</th>
                      <th className="p-2.5 text-start font-bold">{pick("الصنف", "Product")}</th>
                      <th className="p-2.5 text-end font-bold">{pick("السعر القديم → الجديد", "Old → New Price")}</th>
                      {mode === "vip" && (
                        <>
                          <th className="p-2.5 text-end font-bold">{pick("سعر VIP", "VIP Price")}</th>
                          <th className="p-2.5 text-start font-bold">{pick("العميل", "Client")}</th>
                        </>
                      )}
                      <th className="p-2.5 text-center font-bold">{pick("الحالة", "Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {rows.map((r) => (
                      <tr key={`${r.rowNum}-${r.sku}`} className={r.status === "ready" ? "" : "bg-muted/20 opacity-80"}>
                        <td className="p-2 font-mono text-muted-foreground">{r.rowNum}</td>
                        <td className="p-2 font-mono font-bold">{r.sku}</td>
                        <td className="p-2 font-semibold">
                          {r.product ? pick(r.product.name.ar, r.product.name.en) : "—"}
                        </td>
                        <td className="p-2 text-end font-mono">
                          {r.oldPrice !== undefined ? money(r.oldPrice) : "—"}
                          {r.newPrice !== undefined && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {" → "}
                              {money(r.newPrice)}
                            </span>
                          )}
                        </td>
                        {mode === "vip" && (
                          <>
                            <td className="p-2 text-end font-mono font-bold text-amber-600 dark:text-amber-400">
                              {r.vipPrice !== undefined ? money(r.vipPrice) : "—"}
                            </td>
                            <td className="p-2 font-semibold">
                              {r.matchedClient
                                ? pick(r.matchedClient.name, r.matchedClient.nameEn)
                                : r.rawClient || "—"}
                            </td>
                          </>
                        )}
                        <td className="p-2 text-center">
                          {r.status === "ready" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                              <CheckCircle2 className="size-3" />
                              {pick("جاهز", "Ready")}
                            </span>
                          ) : r.status === "no_change" ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-bold text-[10px]">
                              {pick("بدون تغيير", "No change")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                              <XCircle className="size-3" />
                              {r.errorMsg}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-border bg-muted/30 shrink-0">
          <div className="text-xs text-muted-foreground font-semibold">
            {saving
              ? pick(
                  `جاري التحديث ${n(progress.done)} / ${n(progress.total)}...`,
                  `Updating ${n(progress.done)} / ${n(progress.total)}...`
                )
              : pick("لن يتم إنشاء أصناف جديدة أو تعديل الفروع", "No new products created; branches remain untouched")}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3.5 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {pick("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={saving || readyRows.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              <span>
                {pick(`تطبيق التحديث (${n(readyRows.length)})`, `Apply Updates (${n(readyRows.length)})`)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
