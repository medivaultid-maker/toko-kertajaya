
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  CalendarDays,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  CircleDollarSign,
  AlertCircle,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Banknote,
} from "lucide-react";

type Sale = {
  id: string;
  receipt_number: string;
  subtotal: number;
  discount: number;
  total: number;
  status: string;
  created_at: string;
};

type FinancialIncome = {
  id: string;
  category: string;
  description: string;
  amount: number;
  income_date: string;
};

type FinancialExpense = {
  id: string;
  category: string;
  description: string;
  amount: number;
  expense_date: string;
};

type Payroll = {
  id: string;
  gross_salary: number;
  absence_deduction: number;
  debt_deduction: number;
  net_salary: number;
  paid_at: string;
  payment_status: string;
};

type ReportData = {
  sales: Sale[];
  incomes: FinancialIncome[];
  expenses: FinancialExpense[];
  payrolls: Payroll[];
};

type BreakdownItem = {
  category: string;
  amount: number;
};

const rupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

function getTodayWIB() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

function getDateBoundsWIB(dateFrom: string, dateTo: string) {
  const start = new Date(`${dateFrom}T00:00:00+07:00`);
  const end = new Date(`${dateTo}T00:00:00+07:00`);

  end.setTime(end.getTime() + 24 * 60 * 60 * 1000);

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function localDateLabel(date: string) {
  if (!date) return "—";

  return new Date(`${date}T12:00:00+07:00`).toLocaleDateString(
    "id-ID",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }
  );
}

function normalizeCategory(value: string | null | undefined) {
  return String(value || "").trim().toLowerCase();
}

function groupByCategory<T extends { category: string; amount: number }>(
  rows: T[]
): BreakdownItem[] {
  const grouped = new Map<string, number>();

  rows.forEach((row) => {
    const category = row.category || "Tanpa kategori";

    grouped.set(
      category,
      (grouped.get(category) || 0) + Number(row.amount || 0)
    );
  });

  return Array.from(grouped.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

function MetricCard({
  label,
  value,
  note,
  icon,
  tone = "green",
}: {
  label: string;
  value: number;
  note: string;
  icon: React.ReactNode;
  tone?: "green" | "red" | "gold" | "blue";
}) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <div className="metric-heading">
        <div className="metric-icon">{icon}</div>
        <span>{label}</span>
      </div>

      <strong className="metric-value">{rupiah(value)}</strong>
      <p>{note}</p>

      <style jsx>{`
        .metric-card {
          min-width: 0;
          padding: 19px;
          border: 1px solid #e9eee8;
          border-radius: 15px;
          background: #fff;
          box-shadow: 0 4px 15px rgba(22, 55, 37, 0.035);
          text-align: left;
        }

        .metric-heading {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 17px;
        }

        .metric-heading > span {
          color: #78857a;
          font-size: 11px;
          font-weight: 700;
        }

        .metric-icon {
          display: grid;
          place-items: center;
          width: 35px;
          height: 35px;
          flex-shrink: 0;
          border-radius: 10px;
          background: #edf4ef;
          color: #286044;
        }

        .metric-value {
          display: block;
          color: #193e2d;
          font-family: var(--font-manrope), sans-serif;
          font-size: clamp(16px, 1.4vw, 21px);
          font-weight: 800;
          letter-spacing: -0.5px;
          overflow-wrap: anywhere;
        }

        p {
          margin: 8px 0 0;
          color: #9aa39b;
          font-size: 10px;
          line-height: 1.6;
        }

        .metric-red .metric-icon {
          background: #fbefed;
          color: #b34e4e;
        }

        .metric-gold .metric-icon {
          background: #fbf5e9;
          color: #a17b35;
        }

        .metric-blue .metric-icon {
          background: #edf3f8;
          color: #52758e;
        }

        @media (max-width: 600px) {
          .metric-card {
            padding: 14px;
          }

          .metric-heading {
            align-items: flex-start;
            flex-direction: column;
            gap: 8px;
            margin-bottom: 12px;
          }

          .metric-heading > span {
            font-size: 10px;
          }

          .metric-value {
            font-size: 15px;
          }
        }
      `}</style>
    </article>
  );
}

function BreakdownCard({
  title,
  description,
  items,
  total,
  type,
}: {
  title: string;
  description: string;
  items: BreakdownItem[];
  total: number;
  type: "income" | "expense";
}) {
  const isIncome = type === "income";

  return (
    <section className="report-card">
      <div className="section-heading">
        <div className={`section-icon ${isIncome ? "income-icon" : "expense-icon"}`}>
          {isIncome ? (
            <TrendingUp size={19} />
          ) : (
            <TrendingDown size={19} />
          )}
        </div>

        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mini-empty">
          Belum ada data pada periode ini.
        </div>
      ) : (
        <div className="breakdown-list">
          {items.map((item) => (
            <div className="breakdown-row" key={item.category}>
              <span>{item.category}</span>
              <strong>{rupiah(item.amount)}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="breakdown-total">
        <span>{isIncome ? "Total pendapatan lain" : "Total pengeluaran"}</span>
        <strong>{rupiah(total)}</strong>
      </div>

      <style jsx>{`
        .report-card {
          min-width: 0;
          padding: 23px;
          border: 1px solid #e8ece6;
          border-radius: 16px;
          background: #fff;
          box-shadow: 0 4px 16px rgba(24, 55, 37, 0.035);
          text-align: left;
        }

       .section-heading {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  text-align: left;
  gap: 12px;
  margin-bottom: 19px;
}

.section-heading > div:last-child {
  flex: 1;
  min-width: 0;
  margin: 0;
  text-align: left;
}

.section-heading h2,
.section-heading p {
  width: 100%;
  margin-left: 0;
  text-align: left;
}

        .section-icon {
          display: grid;
          place-items: center;
          width: 40px;
          height: 40px;
          flex-shrink: 0;
          border-radius: 11px;
          background: #edf4ef;
          color: #174b36;
        }

        .income-icon {
          background: #edf6ef;
          color: #28784a;
        }

        .expense-icon {
          background: #fbefed;
          color: #a64d4d;
        }

        h2 {
          margin: 0 0 5px;
          color: #173e2c;
          font-family: var(--font-manrope), sans-serif;
          font-size: 15px;
          font-weight: 800;
        }

        p {
          margin: 0;
          color: #89938a;
          font-size: 10px;
          line-height: 1.6;
        }

        .breakdown-list {
          display: flex;
          flex-direction: column;
        }

        .breakdown-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 0;
          border-bottom: 1px solid #eff2ee;
          color: #68766b;
          font-size: 11px;
        }

        .breakdown-row span {
          min-width: 0;
          overflow-wrap: anywhere;
        }

        .breakdown-row strong {
          flex-shrink: 0;
          color: #405346;
          font-size: 11px;
        }

        .breakdown-total {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 15px;
          padding-top: 15px;
          border-top: 1px solid #e6ece5;
          color: #173e2c;
          font-size: 11px;
          font-weight: 800;
        }

        .breakdown-total strong {
          color: ${isIncome ? "#28784a" : "#b34e4e"};
          white-space: nowrap;
        }

        .mini-empty {
          padding: 24px 5px;
          color: #9aa39b;
          font-size: 11px;
        }
      `}</style>
    </section>
  );
}

export default function LabaRugiPage() {
  const [supabase] = useState(() => createClient());

  const today = getTodayWIB();

  const [dateFrom, setDateFrom] = useState(`${today.slice(0, 7)}-01`);
  const [dateTo, setDateTo] = useState(today);

  const [report, setReport] = useState<ReportData>({
    sales: [],
    incomes: [],
    expenses: [],
    payrolls: [],
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    if (!dateFrom || !dateTo) {
      setError("Tanggal awal dan akhir harus diisi.");
      return;
    }

    if (dateFrom > dateTo) {
      setError("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        window.location.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,is_active")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      const allowed =
        profile?.is_active === true &&
        ["owner", "admin"].includes(
          String(profile?.role || "").toLowerCase()
        );

      if (!allowed) {
        throw new Error(
          "Laporan laba rugi hanya dapat diakses Owner atau Admin aktif."
        );
      }

      const { start, end } = getDateBoundsWIB(dateFrom, dateTo);

      const [
        salesResult,
        incomesResult,
        expensesResult,
        payrollsResult,
      ] = await Promise.all([
        supabase
          .from("sales")
          .select(
            "id,receipt_number,subtotal,discount,total,status,created_at"
          )
          .eq("status", "completed")
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false }),

        supabase
          .from("financial_incomes")
          .select("id,category,description,amount,income_date")
          .gte("income_date", dateFrom)
          .lte("income_date", dateTo),

        supabase
          .from("financial_expenses")
          .select("id,category,description,amount,expense_date")
          .gte("expense_date", dateFrom)
          .lte("expense_date", dateTo),

        supabase
          .from("employee_payrolls")
          .select(
            "id,gross_salary,absence_deduction,debt_deduction,net_salary,paid_at,payment_status"
          )
          .eq("payment_status", "paid")
          .gte("paid_at", start)
          .lt("paid_at", end),
      ]);

      if (salesResult.error) throw salesResult.error;
      if (incomesResult.error) throw incomesResult.error;
      if (expensesResult.error) throw expensesResult.error;
      if (payrollsResult.error) throw payrollsResult.error;

      setReport({
        sales: (salesResult.data || []) as Sale[],
        incomes: (incomesResult.data || []) as FinancialIncome[],
        expenses: (expensesResult.data || []) as FinancialExpense[],
        payrolls: (payrollsResult.data || []) as Payroll[],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat laporan laba rugi."
      );

      setReport({
        sales: [],
        incomes: [],
        expenses: [],
        payrolls: [],
      });
    } finally {
      setLoading(false);
    }
  }, [supabase, dateFrom, dateTo]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  // PENJUALAN

  const grossSales = report.sales.reduce(
    (sum, sale) => sum + Number(sale.subtotal || 0),
    0
  );

  const totalDiscount = report.sales.reduce(
    (sum, sale) => sum + Number(sale.discount || 0),
    0
  );

  const netSales = report.sales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0
  );

  // PEMASUKAN

  const operatingIncomeRows = report.incomes.filter((item) =>
    ["pemasukan lain", "pendapatan lain"].includes(
      normalizeCategory(item.category)
    )
  );

  const nonCashSalesRows = report.incomes.filter(
    (item) =>
      normalizeCategory(item.category) === "penjualan non-kasir"
  );

  const capitalContributionRows = report.incomes.filter(
    (item) =>
      normalizeCategory(item.category) === "setoran tambahan"
  );

  const sumAmounts = (rows: { amount: number }[]) =>
    rows.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const otherOperatingIncome = sumAmounts(operatingIncomeRows);
  const nonCashSales = sumAmounts(nonCashSalesRows);
  const capitalContribution = sumAmounts(capitalContributionRows);

  const totalOtherIncome = otherOperatingIncome + nonCashSales;
  const totalRevenue = netSales + totalOtherIncome;

  // BEBAN

  const totalExpenses = sumAmounts(report.expenses);

  const totalPayroll = report.payrolls.reduce(
    (sum, item) =>
      sum +
      Math.max(
        0,
        Number(item.gross_salary || 0) -
          Number(item.absence_deduction || 0)
      ),
    0
  );

  const totalPayrollDebtDeduction = report.payrolls.reduce(
    (sum, item) => sum + Number(item.debt_deduction || 0),
    0
  );

  const totalPayrollPaid = report.payrolls.reduce(
    (sum, item) => sum + Number(item.net_salary || 0),
    0
  );

  const totalOperatingExpenses = totalExpenses + totalPayroll;

  // HPP BELUM DIMASUKKAN DALAM PERHITUNGAN

  const netProfit = totalRevenue - totalOperatingExpenses;

  const profitMargin =
    totalRevenue > 0
      ? (netProfit / totalRevenue) * 100
      : 0;

  const expenseBreakdown = groupByCategory(report.expenses);

  const incomeBreakdown = groupByCategory([
    ...operatingIncomeRows,
    ...nonCashSalesRows,
  ]);

  function handleQuickPeriod(period: "today" | "month") {
    const currentDate = getTodayWIB();

    setDateTo(currentDate);
    setDateFrom(
      period === "today"
        ? currentDate
        : `${currentDate.slice(0, 7)}-01`
    );
  }

  return (
    <main className="profit-page">
      {/* HEADER */}

      <header className="page-header">
        <div className="header-content">
          <div className="header-eyebrow">
            <span />
            KEUANGAN TOKO
          </div>

          <h1>Laporan Laba Rugi</h1>

          <p>
            Pantau pendapatan, pengeluaran, dan hasil usaha
            dalam satu periode.
          </p>
        </div>

        <div className="header-icon">
          <CircleDollarSign size={31} />
        </div>
      </header>

      {/* FILTER PERIODE */}

      <section className="filter-card">
        <div className="section-heading">
          <div className="section-icon">
            <CalendarDays size={18} />
          </div>

          <div>
            <h2>Periode Laporan</h2>
            <p>Tentukan tanggal laporan yang ingin ditampilkan.</p>
          </div>
        </div>

        <div className="filter-content">
          <label className="date-field">
            <span>Tanggal awal</span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo}
              onChange={(event) => setDateFrom(event.target.value)}
            />
          </label>

          <label className="date-field">
            <span>Tanggal akhir</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom}
              max={today}
              onChange={(event) => setDateTo(event.target.value)}
            />
          </label>

          <div className="quick-period">
            <button
              type="button"
              className="quick-button"
              onClick={() => handleQuickPeriod("today")}
            >
              Hari ini
            </button>

            <button
              type="button"
              className="quick-button"
              onClick={() => handleQuickPeriod("month")}
            >
              Bulan ini
            </button>
          </div>

          <button
            type="button"
            className="refresh-button"
            onClick={() => void loadReport()}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? "spin" : ""}
            />
            {loading ? "Memuat..." : "Muat laporan"}
          </button>
        </div>

        <div className="period-caption">
          <CalendarDays size={13} />
          <span>
            Menampilkan {localDateLabel(dateFrom)} –{" "}
            {localDateLabel(dateTo)}
          </span>
        </div>
      </section>

      {error && (
        <div className="report-alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* HASIL UTAMA */}

      <section
        className={`result-card ${netProfit < 0 ? "result-loss" : ""}`}
      >
        <div className="result-top">
          <div>
            <h2>
              {netProfit >= 0
                ? "Estimasi laba sebelum HPP"
                : "Estimasi rugi sebelum HPP"}
            </h2>

          </div>

          <div className="result-icon">
            {netProfit >= 0 ? (
              <TrendingUp size={25} />
            ) : (
              <TrendingDown size={25} />
            )}
          </div>
        </div>

        <div className="result-amount">
          {loading ? "Menghitung..." : rupiah(netProfit)}
        </div>

        <div className="result-bottom">
          <div className="result-stat">
            <span>Margin sementara</span>
            <strong>{profitMargin.toFixed(2)}%</strong>
          </div>

          <div className="result-divider" />

          <div className="result-stat">
            <span>Total pendapatan</span>
            <strong>{rupiah(totalRevenue)}</strong>
          </div>

          <div className="result-divider" />

          <div className="result-stat">
            <span>Total beban usaha</span>
            <strong>{rupiah(totalOperatingExpenses)}</strong>
          </div>
        </div>

      </section>

      {/* RINCIAN LABA RUGI */}

      <section className="report-card statement-card">
        <div className="section-heading">
          <div className="section-icon">
            <Receipt size={18} />
          </div>

          <div>
            <h2>Rincian Laba Rugi</h2>
            <p>
              Rincian perhitungan pendapatan dan beban usaha.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">
            <RefreshCw size={20} className="spin" />
            Menghitung laporan...
          </div>
        ) : (
          <div className="statement">
            {/* PENDAPATAN */}

            <div className="statement-group">
              <div className="statement-title">
                <span className="statement-dot income-dot" />
                PENDAPATAN USAHA
              </div>

              <div className="statement-row">
                <span>Penjualan kotor</span>
                <strong>{rupiah(grossSales)}</strong>
              </div>

              <div className="statement-row deduction-row">
                <span>Diskon penjualan</span>
                <strong>− {rupiah(totalDiscount)}</strong>
              </div>

              <div className="statement-row subtotal-row">
                <span>Penjualan bersih dari Kasir</span>
                <strong>{rupiah(netSales)}</strong>
              </div>

              <div className="statement-row">
                <span>Penjualan non-kasir</span>
                <strong>{rupiah(nonCashSales)}</strong>
              </div>

              <div className="statement-row">
                <span>Pendapatan lain</span>
                <strong>{rupiah(otherOperatingIncome)}</strong>
              </div>

              <div className="statement-total income-total">
                <span>Total pendapatan usaha</span>
                <strong>{rupiah(totalRevenue)}</strong>
              </div>
            </div>

            {/* BEBAN */}

            <div className="statement-group">
              <div className="statement-title">
                <span className="statement-dot expense-dot" />
                BEBAN USAHA
              </div>

              <div className="statement-row">
                <span>Beban operasional</span>
                <strong className="negative">
                  − {rupiah(totalExpenses)}
                </strong>
              </div>

              <div className="statement-row">
                <span>Beban gaji pegawai</span>
                <strong className="negative">
                  − {rupiah(totalPayroll)}
                </strong>
              </div>

              <div className="statement-total">
                <span>Total beban usaha</span>
                <strong>{rupiah(totalOperatingExpenses)}</strong>
              </div>
            </div>

            {/* PEMBAYARAN GAJI */}

            <div className="payroll-detail">
              <div className="statement-title">
                <span className="statement-dot gold-dot" />
                RINCIAN PEMBAYARAN GAJI
              </div>

              <div className="statement-row">
                <span>Beban gaji sebelum potongan piutang</span>
                <strong>{rupiah(totalPayroll)}</strong>
              </div>

              <div className="statement-row deduction-row">
                <span>Potongan piutang pegawai</span>
                <strong>
                  − {rupiah(totalPayrollDebtDeduction)}
                </strong>
              </div>

              <div className="statement-total">
                <span>Gaji bersih dibayarkan</span>
                <strong>{rupiah(totalPayrollPaid)}</strong>
              </div>

              <p className="payroll-note">
                Potongan piutang merupakan pelunasan piutang pegawai,
                bukan pengurang beban gaji usaha.
              </p>
            </div>

            {/* HASIL */}

            <div className={`final-result ${netProfit < 0 ? "final-loss" : ""}`}>
              <div>
                <span>HASIL PERHITUNGAN</span>
                <strong>
                  {netProfit >= 0
                    ? "ESTIMASI LABA SEBELUM HPP"
                    : "ESTIMASI RUGI SEBELUM HPP"}
                </strong>
              </div>

              <strong className="final-amount">
                {rupiah(netProfit)}
              </strong>
            </div>

            <div className="margin-row">
              <span>Margin sementara sebelum HPP</span>
              <strong>{profitMargin.toFixed(2)}%</strong>
            </div>
          </div>
        )}
      </section>

      {/* RINCIAN KATEGORI */}

      <section className="breakdown-grid">
        <BreakdownCard
          title="Pendapatan Lain"
          description="Pemasukan usaha dari Buka/Tutup Kas."
          items={incomeBreakdown}
          total={totalOtherIncome}
          type="income"
        />

        <BreakdownCard
          title="Beban Operasional"
          description="Pengeluaran usaha dari Buka/Tutup Kas."
          items={expenseBreakdown}
          total={totalExpenses}
          type="expense"
        />
      </section>

      {/* DI LUAR PERHITUNGAN LABA */}

      <section className="report-card excluded-card">
        <div className="section-heading">
          <div className="section-icon excluded-icon">
            <Banknote size={18} />
          </div>

          <div>
            <h2>Pemasukan di Luar Perhitungan Laba</h2>
            <p>
              Ditampilkan untuk transparansi, tetapi tidak dihitung
              sebagai pendapatan usaha.
            </p>
          </div>
        </div>

        <div className="excluded-item">
          <div className="excluded-item-icon">
            <Wallet size={18} />
          </div>

          <div className="excluded-item-info">
            <strong>Setoran tambahan pemilik</strong>
            <span>Bukan pendapatan usaha.</span>
          </div>

          <strong className="excluded-amount">
            {rupiah(capitalContribution)}
          </strong>
        </div>
      </section>

    

      <style jsx>{`
        .profit-page {
          --green: #174b36;
          --dark: #103a2a;
          --gold: #b99a62;
          --ink: #26352c;
          --muted: #879288;
          --line: #e8ece6;

          display: flex;
          flex-direction: column;
          gap: 19px;
          width: 100%;
          min-width: 0;
          padding-bottom: 35px;
          color: var(--ink);
          font-family: var(--font-dm-sans), sans-serif;
          text-align: left;
        }

        .page-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          padding: 27px 30px;
          border: 1px solid #e5eae3;
          border-radius: 17px;
          background: linear-gradient(115deg, #fff 0%, #f2f7f1 100%);
        }

        .header-eyebrow {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 9px;
          color: #9a8251;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.7px;
        }

        .header-eyebrow span {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--gold);
        }

        .page-header h1 {
          margin: 0;
          color: var(--dark);
          font-family: var(--font-manrope), sans-serif;
          font-size: 27px;
          font-weight: 800;
          letter-spacing: -0.8px;
        }

        .page-header p {
          margin: 7px 0 0;
          color: var(--muted);
          font-size: 11px;
          line-height: 1.7;
        }

        .header-icon {
          display: grid;
          place-items: center;
          width: 57px;
          height: 57px;
          flex-shrink: 0;
          border: 1px solid #dce8de;
          border-radius: 16px;
          background: #eaf2eb;
          color: var(--green);
        }

        .filter-card,
        .report-card {
          min-width: 0;
          padding: 23px;
          border: 1px solid var(--line);
          border-radius: 15px;
          background: #fff;
          box-shadow: 0 4px 16px rgba(24, 55, 37, 0.035);
        }

        .section-heading {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  text-align: left;
  gap: 12px;
  margin-bottom: 19px;
}

.section-heading > div:last-child {
  flex: 1;
  min-width: 0;
  text-align: left;
}

.section-heading h2,
.section-heading p {
  text-align: left;
}

        .section-icon {
          display: grid;
          place-items: center;
          width: 39px;
          height: 39px;
          flex-shrink: 0;
          border-radius: 11px;
          background: #edf4ef;
          color: var(--green);
        }

        .section-heading h2 {
          margin: 0 0 5px;
          color: var(--dark);
          font-family: var(--font-manrope), sans-serif;
          font-size: 15px;
          font-weight: 800;
        }

        .section-heading p {
          margin: 0;
          color: var(--muted);
          font-size: 10px;
          line-height: 1.6;
        }

        .filter-content {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto auto;
          align-items: end;
          gap: 11px;
        }

        .date-field {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 7px;
          color: #58665b;
          font-size: 10px;
          font-weight: 800;
        }

        .date-field input {
          width: 100%;
          min-height: 42px;
          box-sizing: border-box;
          padding: 0 10px;
          border: 1px solid #dfe7de;
          border-radius: 9px;
          background: #fafcf9;
          color: #304136;
          font-family: inherit;
          font-size: 11px;
          outline: none;
        }

        .date-field input:focus {
          border-color: #789b83;
          box-shadow: 0 0 0 3px rgba(40, 120, 74, 0.08);
        }

        .quick-period {
          display: flex;
          gap: 6px;
        }

        .quick-button,
        .refresh-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 42px;
          padding: 0 12px;
          border: 1px solid #dce7dd;
          border-radius: 9px;
          background: #fff;
          color: var(--green);
          font-family: inherit;
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.2s;
        }

        .quick-button:hover {
          background: #edf4ef;
        }

        .refresh-button {
          gap: 7px;
          border-color: var(--green);
          background: var(--green);
          color: #fff;
        }

        .refresh-button:hover {
          background: #103a2a;
        }

        .refresh-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .period-caption {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 15px;
          color: #879288;
          font-size: 10px;
        }

        .report-alert {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 14px 16px;
          border: 1px solid #f0d9d5;
          border-radius: 11px;
          background: #fff5f3;
          color: #a64d45;
          font-size: 11px;
          line-height: 1.7;
        }

        .report-alert svg {
          flex-shrink: 0;
        }

        .result-card {
          padding: 25px 27px 20px;
          border: 1px solid #dce8de;
          border-radius: 17px;
          background: linear-gradient(120deg, #f0f7f1 0%, #fbfdf9 100%);
          box-shadow: 0 5px 18px rgba(24, 55, 37, 0.035);
        }

        .result-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
        }

        .result-eyebrow {
          color: #9a8251;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.5px;
        }

        .result-top h2 {
          margin: 7px 0 5px;
          color: var(--dark);
          font-family: var(--font-manrope), sans-serif;
          font-size: 17px;
          font-weight: 800;
        }

        .result-top p {
          margin: 0;
          color: #879288;
          font-size: 10px;
          line-height: 1.6;
        }

        .result-icon {
          display: grid;
          place-items: center;
          width: 46px;
          height: 46px;
          flex-shrink: 0;
          border-radius: 13px;
          background: #dfeee2;
          color: #28784a;
        }

        .result-amount {
          margin: 20px 0;
          color: #174b36;
          font-family: var(--font-manrope), sans-serif;
          font-size: clamp(25px, 3vw, 35px);
          font-weight: 900;
          letter-spacing: -1px;
          overflow-wrap: anywhere;
        }

        .result-bottom {
          display: flex;
          align-items: center;
          gap: 23px;
          padding: 15px 0;
          border-top: 1px solid #dfe9df;
          border-bottom: 1px solid #dfe9df;
        }

        .result-stat {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 6px;
        }

        .result-stat span {
          color: #879288;
          font-size: 9px;
        }

        .result-stat strong {
          color: #294b36;
          font-size: 11px;
          font-weight: 800;
          overflow-wrap: anywhere;
        }

        .result-divider {
          width: 1px;
          height: 27px;
          flex-shrink: 0;
          background: #dfe9df;
        }

        .result-warning {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          margin-top: 14px;
          color: #8b774f;
          font-size: 10px;
          line-height: 1.7;
        }

        .result-warning svg {
          flex-shrink: 0;
          margin-top: 1px;
        }

        .result-loss {
          border-color: #efd9d5;
          background: linear-gradient(120deg, #fff3f1 0%, #fffdfc 100%);
        }

        .result-loss .result-icon {
          background: #f9e3df;
          color: #b34e4e;
        }

        .result-loss .result-amount {
          color: #b34e4e;
        }

        .metric-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
        }

        .statement {
          display: flex;
          flex-direction: column;
          gap: 23px;
        }

        .statement-group {
          display: flex;
          flex-direction: column;
        }

        .statement-title {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-bottom: 9px;
          padding-bottom: 11px;
          border-bottom: 1px solid #edf0eb;
          color: #8e805e;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.2px;
        }

        .statement-dot {
          width: 7px;
          height: 7px;
          flex-shrink: 0;
          border-radius: 50%;
        }

        .income-dot {
          background: #39835a;
        }

        .expense-dot {
          background: #bd6660;
        }

        .gold-dot {
          background: #b99a62;
        }

        .statement-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 10px 0;
          color: #657368;
          font-size: 11px;
        }

        .statement-row span {
          min-width: 0;
        }

        .statement-row strong {
          flex-shrink: 0;
          color: #405346;
          font-size: 11px;
          font-weight: 800;
          text-align: right;
        }

        .deduction-row strong,
        .negative {
          color: #b34e4e !important;
        }

        .subtotal-row {
          margin-top: 4px;
          padding-top: 13px;
          border-top: 1px dashed #e1e8df;
          color: #294b36;
          font-weight: 800;
        }

        .subtotal-row strong {
          color: var(--green);
        }

        .statement-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 8px;
          padding: 13px 14px;
          border: 1px solid #e5ebe3;
          border-radius: 9px;
          background: #f8faf7;
          color: #294b36;
          font-size: 11px;
          font-weight: 800;
        }

        .statement-total strong {
          color: var(--green);
          text-align: right;
        }

        .income-total {
          border-color: #dce8de;
          background: #f1f7f1;
        }

        .payroll-detail {
          padding: 17px;
          border: 1px solid #eee9dc;
          border-radius: 11px;
          background: #fdfcf9;
        }

        .payroll-note {
          margin: 11px 0 0;
          color: #968b74;
          font-size: 9px;
          line-height: 1.7;
        }

        .final-result {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 20px;
          border: 1px solid #cfe1d2;
          border-radius: 12px;
          background: #edf6ef;
          color: var(--green);
        }

        .final-result > div {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 6px;
        }

        .final-result > div span {
          color: #829187;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .final-result > div strong {
          color: var(--dark);
          font-size: 11px;
          font-weight: 900;
        }

        .final-amount {
          font-family: var(--font-manrope), sans-serif;
          font-size: clamp(18px, 2vw, 25px);
          font-weight: 900;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .final-loss {
          border-color: #efd9d5;
          background: #fff3f1;
          color: #b34e4e;
        }

        .final-loss > div strong,
        .final-loss .final-amount {
          color: #b34e4e;
        }

        .margin-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 0 3px;
          color: #879288;
          font-size: 10px;
        }

        .margin-row strong {
          color: var(--green);
          font-weight: 900;
        }

        .breakdown-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }

        .excluded-icon {
          background: #f8f3e9;
          color: #9a8251;
        }

        .excluded-item {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 15px;
          border: 1px solid #edf0eb;
          border-radius: 11px;
          background: #fafbf9;
        }

        .excluded-item-icon {
          display: grid;
          place-items: center;
          width: 38px;
          height: 38px;
          flex-shrink: 0;
          border-radius: 10px;
          background: #f3f0e8;
          color: #9a8251;
        }

        .excluded-item-info {
          display: flex;
          min-width: 0;
          flex: 1;
          flex-direction: column;
          gap: 5px;
        }

        .excluded-item-info strong {
          color: #405346;
          font-size: 11px;
        }

        .excluded-item-info span {
          color: #9aa39b;
          font-size: 9px;
        }

        .excluded-amount {
          color: #526157;
          font-size: 13px;
          font-weight: 900;
          text-align: right;
        }

        .note-card {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 17px 19px;
          border: 1px solid #e9e4d8;
          border-radius: 12px;
          background: #fcfbf7;
        }

        .note-icon {
          display: grid;
          place-items: center;
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          border-radius: 9px;
          background: #f4f0e6;
          color: #9a8251;
        }

        .note-card strong {
          color: #77633c;
          font-size: 11px;
        }

        .note-card p {
          margin: 6px 0 0;
          color: #897f6d;
          font-size: 10px;
          line-height: 1.8;
        }

        .empty-state {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 35px 10px;
          color: #89938a;
          font-size: 11px;
        }

        .report-footer {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 12px;
          color: #a0aaa1;
          font-size: 10px;
        }

        .report-footer strong {
          color: #607564;
          font-weight: 900;
          letter-spacing: 0.7px;
        }

        .report-footer span {
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: var(--gold);
        }

        .spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 1100px) {
          .metric-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .filter-content {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 700px) {
          .profit-page {
            gap: 14px;
          }

          .page-header {
            padding: 21px;
          }

          .page-header h1 {
            font-size: 22px;
          }

          .header-icon {
            width: 45px;
            height: 45px;
          }

          .filter-card,
          .report-card {
            padding: 17px;
          }

          .filter-content {
            grid-template-columns: 1fr;
          }

          .quick-period {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }

          .refresh-button {
            width: 100%;
          }

          .result-card {
            padding: 19px;
          }

          .result-bottom {
            align-items: flex-start;
            flex-wrap: wrap;
            gap: 13px;
          }

          .result-divider {
            display: none;
          }

          .result-stat {
            width: calc(50% - 8px);
          }

          .metric-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
          }

          .breakdown-grid {
            grid-template-columns: 1fr;
          }

          .statement-row {
            font-size: 10px;
          }

          .statement-row strong {
            font-size: 10px;
          }

          .final-result {
            align-items: flex-start;
            flex-direction: column;
          }

          .final-amount {
            text-align: left;
          }

          .excluded-item {
            flex-wrap: wrap;
          }

          .excluded-amount {
            width: 100%;
            padding-left: 51px;
            text-align: left;
          }
        }

        @media (max-width: 380px) {
          .metric-grid {
            grid-template-columns: 1fr;
          }

          .result-amount {
            font-size: 24px;
          }
        }
      `}</style>
    </main>
  );
}
