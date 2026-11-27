import { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet, Printer, ReceiptText } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { safeDownloadWorkbook } from "@/lib/excel-utils";
import { Btn, DataTable, KpiCard, Panel, Td } from "@/components/kit";
import { usePosOrdersStore } from "@/lib/pos-orders-store";
import { useSalesStore, usePurchasesStore } from "@/lib/documents-store";
import { useReturnsStore } from "@/lib/returns-store";
import { useJournalStore } from "@/lib/accounting-store";

export function VatReturnReportView() {
  const { pick, money } = useI18n();
  const { orders: posOrders } = usePosOrdersStore();
  const { documents: salesDocs } = useSalesStore();
  const { documents: purchaseDocs } = usePurchasesStore();
  const { creditNotes, debitNotes } = useReturnsStore();
  const { entries: journalEntries } = useJournalStore();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [dateFrom, setDateFrom] = useState(`${currentMonth}-01`);
  const [dateTo, setDateTo] = useState(new Date().toISOString().slice(0, 10));

  const inRange = (d?: string) => {
    if (!d) return false;
    const day = d.slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  };

  const summary = useMemo(() => {
    // 1. POS Retail Orders
    const filteredPos = posOrders.filter((o) => inRange(o.createdAt));
    const posVat = filteredPos.reduce((s, o) => s + (Number(o.vatAmount) || 0), 0);
    const posNetBase = filteredPos.reduce((s, o) => s + (Number(o.subtotal) || 0), 0);

    // 2. B2B Sales Invoices
    const filteredSales = salesDocs.filter((d) => inRange(d.date));
    const salesVat = filteredSales.reduce((s, d) => {
      const explicitTax = Number(d.taxAmount);
      if (!Number.isNaN(explicitTax) && explicitTax > 0) return s + explicitTax;
      if (d.taxRate && d.taxRate > 0) {
        const base = Number(d.subtotal) || d.amount / (1 + d.taxRate / 100);
        return s + (d.amount - base);
      }
      return s;
    }, 0);
    const salesBase = filteredSales.reduce((s, d) => s + (Number(d.subtotal) || d.amount), 0);

    // 3. Sales Returns (Credit Notes)
    const filteredCN = creditNotes.filter((c) => inRange(c.returnDate));
    const cnVat = filteredCN.reduce((s, c) => s + (Number(c.taxAmount) || 0), 0);
    const cnBase = filteredCN.reduce((s, c) => s + (Number(c.subtotal) || 0), 0);

    // 4. Purchases & Input VAT
    const filteredPurchases = purchaseDocs.filter((p) => inRange(p.date));
    const purchaseVat = filteredPurchases.reduce((s, p) => {
      const explicitTax = Number(p.taxAmount);
      if (!Number.isNaN(explicitTax) && explicitTax > 0) return s + explicitTax;
      if (p.taxRate && p.taxRate > 0) {
        const base = Number(p.subtotal) || p.amount / (1 + p.taxRate / 100);
        return s + (p.amount - base);
      }
      return s;
    }, 0);
    const purchaseBase = filteredPurchases.reduce((s, p) => s + (Number(p.subtotal) || p.amount), 0);

    // 5. Purchase Returns (Debit Notes)
    const filteredDN = debitNotes.filter((d) => inRange(d.returnDate));
    const dnVat = filteredDN.reduce((s, d) => s + (Number(d.taxAmount) || 0), 0);
    const dnBase = filteredDN.reduce((s, d) => s + (Number(d.subtotal) || 0), 0);

    // 6. GL Cross-check (2120 Output VAT, 1145 Input VAT)
    const glFiltered = journalEntries.filter((e) => inRange(e.date));
    const glOutputVat = glFiltered
      .filter((e) => e.accountCode === "2120")
      .reduce((s, e) => s + (Number(e.credit) || 0) - (Number(e.debit) || 0), 0);
    const glInputVat = glFiltered
      .filter((e) => e.accountCode === "1145")
      .reduce((s, e) => s + (Number(e.debit) || 0) - (Number(e.credit) || 0), 0);

    const netOutputVat = Math.round((posVat + salesVat - cnVat) * 100) / 100;
    const netInputVat = Math.round((purchaseVat - dnVat) * 100) / 100;
    const netVatDue = Math.round((netOutputVat - netInputVat) * 100) / 100;

    return {
      posCount: filteredPos.length,
      posBase: Math.round(posNetBase * 100) / 100,
      posVat: Math.round(posVat * 100) / 100,
      salesCount: filteredSales.length,
      salesBase: Math.round(salesBase * 100) / 100,
      salesVat: Math.round(salesVat * 100) / 100,
      cnCount: filteredCN.length,
      cnBase: Math.round(cnBase * 100) / 100,
      cnVat: Math.round(cnVat * 100) / 100,
      purchaseCount: filteredPurchases.length,
      purchaseBase: Math.round(purchaseBase * 100) / 100,
      purchaseVat: Math.round(purchaseVat * 100) / 100,
      dnCount: filteredDN.length,
      dnBase: Math.round(dnBase * 100) / 100,
      dnVat: Math.round(dnVat * 100) / 100,
      netOutputVat,
      netInputVat,
      netVatDue,
      glOutputVat: Math.round(glOutputVat * 100) / 100,
      glInputVat: Math.round(glInputVat * 100) / 100,
    };
  }, [posOrders, salesDocs, purchaseDocs, creditNotes, debitNotes, journalEntries, dateFrom, dateTo]);

  const rows = [
    {
      section: pick("ضريبة المخرجات — مبيعات نقاط البيع (POS)", "Output VAT — POS Retail Sales"),
      count: summary.posCount,
      base: summary.posBase,
      vat: summary.posVat,
      sign: "+",
    },
    {
      section: pick("ضريبة المخرجات — فواتير المبيعات التجارية (B2B)", "Output VAT — B2B Commercial Invoices"),
      count: summary.salesCount,
      base: summary.salesBase,
      vat: summary.salesVat,
      sign: "+",
    },
    {
      section: pick("خصم: مرتجعات المبيعات (إشعارات الدائن)", "Less: Sales Returns (Credit Notes)"),
      count: summary.cnCount,
      base: -summary.cnBase,
      vat: -summary.cnVat,
      sign: "-",
    },
    {
      section: pick("ضريبة المدخلات — المشتريات وفواتير الموردين", "Input VAT — Purchases & Supplier Bills"),
      count: summary.purchaseCount,
      base: summary.purchaseBase,
      vat: summary.purchaseVat,
      sign: "+",
    },
    {
      section: pick("خصم: مرتجعات المشتريات (إشعارات المدين)", "Less: Purchase Returns (Debit Notes)"),
      count: summary.dnCount,
      base: -summary.dnBase,
      vat: -summary.dnVat,
      sign: "-",
    },
  ];

  const handleExportExcel = () => {
    const data = [
      ...rows.map((r) => ({
        [pick("البند الضريبي (نموذج 10)", "Tax Line (Form 10)")]: r.section,
        [pick("عدد المستندات", "Docs Count")]: r.count,
        [pick("الوعاء الخاضع للضريبة (ج.م)", "Taxable Base (EGP)")]: r.base,
        [pick("قيمة الضريبة 14% (ج.م)", "VAT 14% (EGP)")]: r.vat,
      })),
      {
        [pick("البند الضريبي (نموذج 10)", "Tax Line (Form 10)")]: pick("صافي ضريبة المخرجات", "Net Output VAT"),
        [pick("عدد المستندات", "Docs Count")]: "",
        [pick("الوعاء الخاضع للضريبة (ج.م)", "Taxable Base (EGP)")]: "",
        [pick("قيمة الضريبة 14% (ج.م)", "VAT 14% (EGP)")]: summary.netOutputVat,
      },
      {
        [pick("البند الضريبي (نموذج 10)", "Tax Line (Form 10)")]: pick("صافي ضريبة المدخلات", "Net Input VAT"),
        [pick("عدد المستندات", "Docs Count")]: "",
        [pick("الوعاء الخاضع للضريبة (ج.م)", "Taxable Base (EGP)")]: "",
        [pick("قيمة الضريبة 14% (ج.م)", "VAT 14% (EGP)")]: summary.netInputVat,
      },
      {
        [pick("البند الضريبي (نموذج 10)", "Tax Line (Form 10)")]: pick("صافي الضريبة المستحقة للسداد", "Net VAT Payable"),
        [pick("عدد المستندات", "Docs Count")]: "",
        [pick("الوعاء الخاضع للضريبة (ج.م)", "Taxable Base (EGP)")]: "",
        [pick("قيمة الضريبة 14% (ج.م)", "VAT 14% (EGP)")]: summary.netVatDue,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "VAT_Return");
    safeDownloadWorkbook(wb, `VAT_Return_${dateFrom}_to_${dateTo}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={pick("صافي ضريبة المخرجات (2120)", "Net Output VAT (2120)")} value={money(summary.netOutputVat)} accent="primary" />
        <KpiCard label={pick("صافي ضريبة المدخلات (1145)", "Net Input VAT (1145)")} value={money(summary.netInputVat)} accent="gold" />
        <KpiCard
          label={summary.netVatDue >= 0 ? pick("صافي الضريبة المستحقة للسداد", "Net VAT Payable") : pick("رصيد دائن ضريبي (مسترد)", "VAT Credit / Refundable")}
          value={money(Math.abs(summary.netVatDue))}
          accent="brand"
        />
        <KpiCard label={pick("مطابقة الأستاذ العام (2120)", "GL Account 2120 Balance")} value={money(summary.glOutputVat)} accent="ink" />
      </div>

      <Panel
        title={pick("تقرير إقرار ضريبة القيمة المضافة (نموذج 10)", "Monthly VAT Return Summary (ETA Form 10)")}
        subtitle={pick("ملخص ضريبة المخرجات (14%) مقابل ضريبة المدخلات والمرتجعات خلال الفترة", "Output VAT (14%) vs. Input VAT and Credit/Debit Note adjustments for the selected period")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
            />
            <span className="text-xs text-muted-foreground">→</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
            />
            <Btn variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" />
              <span>{pick("طباعة", "Print")}</span>
            </Btn>
            <Btn onClick={handleExportExcel}>
              <FileSpreadsheet className="size-4" />
              <span>{pick("تصدير Excel", "Export Excel")}</span>
            </Btn>
          </div>
        }
      >
        <DataTable
          headers={[
            pick("البند الضريبي", "Tax Line Item"),
            pick("عدد المستندات", "Documents"),
            pick("الوعاء الخاضع للضريبة", "Taxable Base"),
            pick("قيمة الضريبة (14%)", "VAT Amount (14%)"),
          ]}
        >
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-muted/30">
              <Td className="text-xs font-bold flex items-center gap-2">
                <ReceiptText className="size-3.5 text-primary shrink-0" />
                <span>{r.section}</span>
              </Td>
              <Td className="font-mono text-xs">{r.count}</Td>
              <Td className="font-mono text-xs">{money(r.base)}</Td>
              <Td className={`font-mono text-xs font-bold ${r.sign === "-" ? "text-rose-600" : "text-emerald-600"}`}>
                {money(r.vat)}
              </Td>
            </tr>
          ))}
          <tr className="bg-primary/5 font-black border-t-2 border-primary/30">
            <Td className="text-xs">{pick("صافي ضريبة القيمة المضافة المستحقة (المخرجات − المدخلات)", "Net VAT Payable (Output − Input)")}</Td>
            <Td className="font-mono text-xs">—</Td>
            <Td className="font-mono text-xs">—</Td>
            <Td className="font-mono text-sm text-primary">{money(summary.netVatDue)}</Td>
          </tr>
        </DataTable>
      </Panel>
    </div>
  );
}
