"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import {
  Wallet,
  Lock,
  Unlock,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  TrendingUp,
  ArrowDownCircle,
} from "lucide-react";

type CashSession = {
  id: string;
  session_date: string;
  opening_cash: number;
  expected_closing_cash: number;
  closing_cash_actual: number | null;
  cash_difference: number | null;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
  note: string | null;
};

type PaymentMethod = "cash" | "transfer" | "qris";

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

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

function formatDate(date: string) {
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

export default function CashDrawerPage() {
  const [supabase] = useState(() => createClient());

  const [session, setSession] = useState<CashSession | null>(null);

  const [openingAmount, setOpeningAmount] = useState("");
  const [closingAmount, setClosingAmount] = useState("");
  const [note, setNote] = useState("");

  // Ringkasan kas
  const [cashSales, setCashSales] = useState(0);
  const [cashPurchases, setCashPurchases] = useState(0);
  const [cashExpenses, setCashExpenses] = useState(0);
  const [cashOtherIncome, setCashOtherIncome] = useState(0);

  // Form pengeluaran
  const [expenseCategory, setExpenseCategory] =
    useState("Sosial / Amal");
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expensePaymentMethod, setExpensePaymentMethod] =
    useState<PaymentMethod>("cash");

  // Form pemasukan lain
  const [incomeCategory, setIncomeCategory] =
    useState("Pemasukan Lain");
  const [incomeDescription, setIncomeDescription] = useState("");
  const [incomeAmount, setIncomeAmount] = useState("");
  const [incomePaymentMethod, setIncomePaymentMethod] =
    useState<PaymentMethod>("cash");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const today = getTodayWIB();
  const [selectedDate, setSelectedDate] = useState(today);

  // Perhitungan saldo fisik yang seharusnya
  const expectedCash =
    Number(session?.opening_cash || 0) +
    cashSales +
    cashOtherIncome -
    cashPurchases -
    cashExpenses;

  const actualCash = Number(closingAmount || 0);
  const difference = actualCash - expectedCash;

  // ============================================
  // LOAD DATA KAS HARIAN
  // ============================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: rpcError } = await supabase.rpc(
  "get_cash_drawer_summary",
  {
    p_session_date: selectedDate,
  }
);

      if (rpcError) throw rpcError;

      if (!data) {
        throw new Error("Data rekap kas tidak ditemukan.");
      }

      const currentSession = data.session as CashSession | null;

      setSession(currentSession);
      setCashSales(Number(data.cash_sales || 0));
      setCashPurchases(Number(data.cash_purchases || 0));
      setCashExpenses(Number(data.cash_expenses || 0));
      setCashOtherIncome(Number(data.cash_other_income || 0));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data kas."
      );
    } finally {
      setLoading(false);
    }
    }, [supabase, selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ============================================
  // BUKA SESI KAS
  // ============================================

  async function openSession() {
    const amount = Number(openingAmount);

    setError("");
    setMessage("");

    if (
      openingAmount.trim() === "" ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      setError("Masukkan modal awal yang valid.");
      return;
    }

    if (session?.status === "open") {
  setError("Sesi kas untuk tanggal ini sudah dibuka.");
  return;
}

    setBusy(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Silakan login terlebih dahulu.");
      }

      const { error: insertError } = await supabase
        .from("cash_drawer_sessions")
        .insert({
          session_date: selectedDate,
          opening_cash: amount,
          expected_closing_cash: amount,
          status: "open",
          opened_by: user.id,
          note: note.trim() || null,
        });

      if (insertError) {
        if (insertError.code === "23505") {
          throw new Error(
  "Sesi kas untuk tanggal tersebut sudah pernah dibuat."
);
        }

        throw insertError;
      }

      setOpeningAmount("");
      setNote("");
      setMessage("Sesi kas berhasil dibuka.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuka sesi kas."
      );
    } finally {
      setBusy(false);
    }
  }

  // ============================================
  // TAMBAH PENGELUARAN
  // ============================================

  async function addExpense() {
    const amount = Number(expenseAmount);

    setError("");
    setMessage("");

    if (!expenseDescription.trim()) {
      setError("Masukkan keterangan pengeluaran.");
      return;
    }

    if (
      expenseAmount.trim() === "" ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError("Masukkan nominal pengeluaran yang valid.");
      return;
    }

    if (!session || session.status !== "open") {
      setError(
        "Sesi kas harus terbuka untuk mencatat pengeluaran."
      );
      return;
    }

    const confirmed = window.confirm(
      `Catat pengeluaran ${expenseDescription.trim()} sebesar ${rupiah(amount)}?`
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Silakan login terlebih dahulu.");
      }

      const { error: insertError } = await supabase
        .from("financial_expenses")
        .insert({
          expense_date: selectedDate,
          category: expenseCategory,
          description: expenseDescription.trim(),
          amount,
          payment_method: expensePaymentMethod,
          created_by: user.id,
        });

      if (insertError) throw insertError;

      setExpenseDescription("");
      setExpenseAmount("");
      setExpenseCategory("Sosial / Amal");
      setExpensePaymentMethod("cash");

      setMessage("Pengeluaran berhasil dicatat.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pengeluaran."
      );
    } finally {
      setBusy(false);
    }
  }

  // ============================================
  // TAMBAH PEMASUKAN LAIN
  // ============================================

  async function addIncome() {
    const amount = Number(incomeAmount);

    setError("");
    setMessage("");

    if (!incomeDescription.trim()) {
      setError("Masukkan keterangan pemasukan.");
      return;
    }

    if (
      incomeAmount.trim() === "" ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError("Masukkan nominal pemasukan yang valid.");
      return;
    }

    if (!session || session.status !== "open") {
      setError(
        "Sesi kas harus terbuka untuk mencatat pemasukan."
      );
      return;
    }

    const confirmed = window.confirm(
      `Catat pemasukan ${incomeDescription.trim()} sebesar ${rupiah(amount)}?`
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Silakan login terlebih dahulu.");
      }

      const { error: insertError } = await supabase
        .from("financial_incomes")
        .insert({
         income_date: selectedDate,
          category: incomeCategory,
          description: incomeDescription.trim(),
          amount,
          payment_method: incomePaymentMethod,
          created_by: user.id,
        });

      if (insertError) throw insertError;

      setIncomeDescription("");
      setIncomeAmount("");
      setIncomeCategory("Pemasukan Lain");
      setIncomePaymentMethod("cash");

      setMessage("Pemasukan lain berhasil dicatat.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pemasukan."
      );
    } finally {
      setBusy(false);
    }
  }

  // ============================================
  // TUTUP SESI KAS
  // ============================================

  async function closeSession() {
    if (!session || session.status !== "open") return;

    const amount = Number(closingAmount);

    setError("");
    setMessage("");

    if (
      closingAmount.trim() === "" ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      setError("Masukkan jumlah uang fisik saat tutup kas.");
      return;
    }

    const confirmed = window.confirm(
  `Yakin ingin menutup sesi kas tanggal ${formatDate(selectedDate)}? Setelah ditutup, sesi ini tidak dapat dibuka atau digunakan kembali.`
);

    if (!confirmed) return;

    setBusy(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "close_cash_drawer",
        {
          p_session_id: session.id,
          p_closing_cash: amount,
        }
      );

      if (rpcError) throw rpcError;

      if (!data?.success) {
        throw new Error("Penutupan kas tidak berhasil.");
      }

      setMessage("Sesi kas berhasil ditutup.");
      setClosingAmount("");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menutup sesi kas."
      );
    } finally {
      setBusy(false);
    }
  }

  // ============================================
  // LOADING
  // ============================================

  if (loading) {
    return (
      <div className="cash-loading">
        <RefreshCw className="spin" size={24} />
        <p>Memuat data kas harian...</p>

        <style jsx>{`
          .cash-loading {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 40px;
            color: #45614d;
          }

          .spin {
            animation: spin 1s linear infinite;
          }

          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }
        `}</style>
      </div>
    );
  }

  // ============================================
  // HALAMAN UTAMA
  // ============================================

  return (
    <main className="cash-page">
      <section className="cash-hero">
        <div>
          
          <h1>Buka & Tutup Kas</h1>
          
        </div>

        <div className="date-chip">
  <Clock size={16} />
  <input
    type="date"
    value={selectedDate}
    min="2026-11-02"
    max={today}
    onChange={(e) => {
      setSelectedDate(e.target.value);
      setClosingAmount("");
      setError("");
      setMessage("");
    }}
    aria-label="Pilih tanggal kas"
  />
</div>
      </section>

      {error && (
        <div className="alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {message && (
        <div className="alert success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {!session ? (
        <section className="cash-panel opening-panel">
          <div className="panel-icon">
            <Unlock size={24} />
          </div>

          <h2>Buka Sesi Kas {formatDate(selectedDate)}</h2>
          <p>
            Masukkan jumlah uang modal yang tersedia secara
            fisik di dalam laci kas sebelum transaksi dimulai.
          </p>

          <label>Modal Awal Kas</label>
          <div className="money-input">
            <span>Rp</span>
            <input
              type="number"
              min="0"
              value={openingAmount}
              onChange={(e) => setOpeningAmount(e.target.value)}
              placeholder="Contoh: 500000"
            />
          </div>

          <label>Catatan (opsional)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan pembukaan kas..."
            rows={3}
          />

          <button
            className="primary-button"
            onClick={openSession}
            disabled={busy}
          >
            <Unlock size={17} />
            {busy ? "Membuka sesi..." : "Buka Sesi Kas"}
          </button>
        </section>
      ) : (
        <>
          {/* STATUS SESI */}

          <section className="session-banner">
            <div className="session-status">
              {session.status === "open" ? (
                <Unlock size={20} />
              ) : (
                <Lock size={20} />
              )}

              <div>
                <strong>
                  {session.status === "open"
                    ? "Sesi Kas Sedang Berjalan"
                    : "Sesi Kas Sudah Ditutup"}
                </strong>

                <span>
                  Dibuka pada{" "}
                  {new Date(session.opened_at).toLocaleTimeString(
                    "id-ID",
                    {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Asia/Jakarta",
                    }
                  )}
                </span>
              </div>
            </div>

            <span
              className={
                session.status === "open"
                  ? "status-open"
                  : "status-closed"
              }
            >
              {session.status === "open" ? "OPEN" : "CLOSED"}
            </span>
          </section>

          {/* RINGKASAN KAS */}

          <section className="summary-grid">
            <div className="summary-card">
              <span>Modal Awal</span>
              <strong>{rupiah(session.opening_cash)}</strong>
            </div>

            <div className="summary-card">
              <span>Penjualan Tunai</span>
              <strong>{rupiah(cashSales)}</strong>
            </div>

            <div className="summary-card">
              <span>Pemasukan Lain Tunai</span>
              <strong className="positive">
                + {rupiah(cashOtherIncome)}
              </strong>
            </div>

            <div className="summary-card">
              <span>Pembayaran Kulakan Tunai</span>
              <strong className="negative">
                - {rupiah(cashPurchases)}
              </strong>
            </div>

            <div className="summary-card">
              <span>Pengeluaran Tunai</span>
              <strong className="negative">
                - {rupiah(cashExpenses)}
              </strong>
            </div>
          </section>

          {/* FORM PEMASUKAN DAN PENGELUARAN */}

          {session.status === "open" && (
            <section className="cash-forms-grid">
              {/* FORM PENGELUARAN */}

              <div className="cash-panel expense-panel">
                <div className="panel-icon expense-icon">
                  <ArrowDownCircle size={24} />
                </div>

                <h2>Catat Pengeluaran Lain</h2>

                <p>
                  Catat pengeluaran toko selain pembayaran
                  kulakan. Pembayaran kulakan tetap dicatat
                  melalui fitur kulakan.
                </p>

                <label>Kategori Pengeluaran</label>

                <select
                  className="form-select"
                  value={expenseCategory}
                  onChange={(e) =>
                    setExpenseCategory(e.target.value)
                  }
                >
                  <option value="Operasional">Operasional</option>
                  <option value="Sosial / Amal">
                    Sosial / Amal
                  </option>
                  <option value="Transportasi">
                    Transportasi
                  </option>
                  <option value="Listrik dan Air">
                    Listrik dan Air
                  </option>
                  <option value="Lain-lain">Lain-lain</option>
                </select>

                <label>Keterangan</label>

                <textarea
                  value={expenseDescription}
                  onChange={(e) =>
                    setExpenseDescription(e.target.value)
                  }
                  placeholder="Contoh: Amal, listrik, transportasi..."
                  rows={2}
                />

                <label>Nominal Pengeluaran</label>

                <div className="money-input">
                  <span>Rp</span>
                  <input
                    type="number"
                    min="1"
                    value={expenseAmount}
                    onChange={(e) =>
                      setExpenseAmount(e.target.value)
                    }
                    placeholder="Masukkan nominal"
                  />
                </div>

                <label>Metode Pembayaran</label>

                <select
                  className="form-select"
                  value={expensePaymentMethod}
                  onChange={(e) =>
                    setExpensePaymentMethod(
                      e.target.value as PaymentMethod
                    )
                  }
                >
                  <option value="cash">
                    Tunai dari laci kasir
                  </option>
                  <option value="transfer">Transfer</option>
                  <option value="qris">QRIS</option>
                </select>

                <p className="date-info">
                  Tanggal pencatatan: {formatDate(selectedDate)}
                </p>

                <button
                  className="primary-button expense-button"
                  onClick={addExpense}
                  disabled={busy}
                >
                  <Wallet size={17} />
                  {busy
                    ? "Menyimpan..."
                    : "Simpan Pengeluaran"}
                </button>
              </div>

              {/* FORM PEMASUKAN LAIN */}

              <div className="cash-panel income-panel">
                <div className="panel-icon income-icon">
                  <TrendingUp size={24} />
                </div>

                <h2>Catat Pemasukan Lain</h2>

                <p>
                  Catat pemasukan di luar transaksi penjualan
                  kasir, misalnya setoran tambahan atau
                  pendapatan lainnya.
                </p>

                <label>Kategori Pemasukan</label>

                <select
                  className="form-select"
                  value={incomeCategory}
                  onChange={(e) =>
                    setIncomeCategory(e.target.value)
                  }
                >
                  <option value="Pemasukan Lain">
                    Pemasukan Lain
                  </option>
                  <option value="Setoran Tambahan">
                    Setoran Tambahan
                  </option>
                  <option value="Penjualan Non-Kasir">
                    Penjualan Non-Kasir
                  </option>
                  <option value="Pengembalian Dana">
                    Pengembalian Dana
                  </option>
                  <option value="Lain-lain">Lain-lain</option>
                </select>

                <label>Keterangan</label>

                <textarea
                  value={incomeDescription}
                  onChange={(e) =>
                    setIncomeDescription(e.target.value)
                  }
                  placeholder="Contoh: Setoran tambahan pemilik..."
                  rows={2}
                />

                <label>Nominal Pemasukan</label>

                <div className="money-input">
                  <span>Rp</span>
                  <input
                    type="number"
                    min="1"
                    value={incomeAmount}
                    onChange={(e) =>
                      setIncomeAmount(e.target.value)
                    }
                    placeholder="Masukkan nominal"
                  />
                </div>

                <label>Metode Penerimaan</label>

                <select
                  className="form-select"
                  value={incomePaymentMethod}
                  onChange={(e) =>
                    setIncomePaymentMethod(
                      e.target.value as PaymentMethod
                    )
                  }
                >
                  <option value="cash">
                    Tunai masuk ke laci kasir
                  </option>
                  <option value="transfer">Transfer</option>
                  <option value="qris">QRIS</option>
                </select>

                <div className="income-info">
                  <strong>Perhatian:</strong>
                  <span>
                    Hanya pemasukan tunai yang menambah saldo
                    fisik laci kasir. Transfer dan QRIS tetap
                    tercatat, tetapi tidak menambah saldo laci.
                  </span>
                </div>

                <p className="date-info">
                  Tanggal pencatatan: {formatDate(selectedDate)}
                </p>

                <button
                  className="primary-button income-button"
                  onClick={addIncome}
                  disabled={busy}
                >
                  <TrendingUp size={17} />
                  {busy
                    ? "Menyimpan..."
                    : "Simpan Pemasukan"}
                </button>
              </div>
            </section>
          )}

          {/* SALDO YANG SEHARUSNYA */}

          <section className="cash-panel expected-panel">
            <span>Saldo Kas yang Seharusnya</span>

            <strong>{rupiah(expectedCash)}</strong>

            <p>
              Modal awal + penjualan tunai + pemasukan lain
              tunai - pembayaran kulakan tunai - pengeluaran
              tunai.
            </p>
          </section>

          {/* TUTUP KAS */}

          {session.status === "open" ? (
            <section className="cash-panel closing-panel">
              <div className="panel-icon">
                <Lock size={24} />
              </div>

              <h2>Tutup Sesi Kas</h2>

              <p>
                Hitung seluruh uang fisik di laci kas, lalu
                masukkan jumlah akhirnya.
              </p>

              <label>Jumlah Uang Fisik</label>

              <div className="money-input">
                <span>Rp</span>
                <input
                  type="number"
                  min="0"
                  value={closingAmount}
                  onChange={(e) =>
                    setClosingAmount(e.target.value)
                  }
                  placeholder="Masukkan hasil penghitungan"
                />
              </div>

              {closingAmount !== "" && (
                <div className="difference-box">
                  <span>Selisih Kas</span>

                  <strong
                    className={
                      difference === 0
                        ? "neutral"
                        : difference > 0
                        ? "positive"
                        : "negative"
                    }
                  >
                    {difference > 0 ? "+ " : ""}
                    {rupiah(difference)}
                  </strong>

                  <small>
                    {difference === 0
                      ? "Kas sesuai dengan perhitungan sistem."
                      : difference > 0
                      ? "Uang fisik lebih besar dari saldo sistem."
                      : "Terdapat kekurangan uang fisik."}
                  </small>
                </div>
              )}

              <button
                className="primary-button"
                onClick={closeSession}
                disabled={
                  busy || closingAmount.trim() === ""
                }
              >
                <Lock size={17} />
                {busy ? "Menutup sesi..." : "Tutup Sesi Kas"}
              </button>
            </section>
          ) : (
            <section className="cash-panel closed-panel">
              <CheckCircle2 size={28} />

              <h2>Rekap Penutupan Kas</h2>

              <div className="closed-row">
                <span>Saldo seharusnya</span>
                <strong>
                  {rupiah(session.expected_closing_cash)}
                </strong>
              </div>

              <div className="closed-row">
                <span>Uang fisik</span>
                <strong>
                  {rupiah(
                    Number(session.closing_cash_actual || 0)
                  )}
                </strong>
              </div>

              <div className="closed-row final-row">
                <span>Selisih kas</span>
                <strong>
                  {rupiah(
                    Number(session.cash_difference || 0)
                  )}
                </strong>
              </div>

              <p>
                Sesi kas hari ini telah ditutup. Transaksi kasir
                tidak dapat dilanjutkan menggunakan sesi ini.
              </p>
            </section>
          )}
        </>
      )}

     

      <style jsx>{`
        
.cash-page {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 24px;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 20px 40px;
  box-sizing: border-box;
  color: #26352c;
  font-family: var(--font-dm-sans), sans-serif;
}

.cash-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  width: 100%;
  min-height: 165px;
  padding: 32px 36px;
  box-sizing: border-box;
  border: 1px solid #e5e9e1;
  border-radius: 18px;
  background: linear-gradient(120deg, #fff, #f3f7f1);
}


        .eyebrow {
          color: #b99a62;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        h1 {
          margin: 9px 0;
          color: #103a2a;
          font-size: 30px;
          font-weight: 800;
        }

        .cash-hero p,
        .cash-panel p {
          color: #849087;
          font-size: 12px;
          line-height: 1.8;
        }

        .date-chip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-width: 205px;
  height: 48px;
  padding: 0 14px;
  box-sizing: border-box;
  border: 1px solid #e2e9df;
  border-radius: 12px;
  background: white;
  color: #45614d;
}

.date-chip input {
  width: 145px;
  border: none;
  outline: none;
  background: transparent;
  color: #174b36;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
}

.date-chip input {
  width: 145px;
  border: none;
  outline: none;
  background: transparent;
  color: #174b36;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

        .cash-panel {
          padding: 27px;
          border: 1px solid #e7ece5;
          border-radius: 17px;
          background: white;
          box-shadow: 0 5px 20px rgba(24, 55, 37, 0.035);
        }

     .opening-panel,
.closing-panel {
  width: 100%;
  max-width: none;
  margin: 0;
  box-sizing: border-box;
}

        .panel-icon {
          display: grid;
          place-items: center;
          width: 48px;
          height: 48px;
          margin-bottom: 17px;
          border-radius: 13px;
          background: #edf4ef;
          color: #174b36;
        }

        .income-icon {
          background: #eaf5ed;
          color: #28784a;
        }

        .expense-icon {
          background: #f8eeee;
          color: #a64d4d;
        }

        .cash-panel h2 {
          margin: 0 0 7px;
          color: #103a2a;
          font-size: 19px;
        }

        label {
          display: block;
          margin: 20px 0 8px;
          color: #526157;
          font-size: 11px;
          font-weight: 800;
        }

        .money-input {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 54px;
  padding: 0 18px;
  box-sizing: border-box;
  border: 1px solid #dfe8df;
  border-radius: 10px;
  background: #fafcf9;
}

.money-input span {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  width: auto;
  white-space: nowrap;
  color: #78917e;
  font-size: 16px;
  font-weight: 800;
  line-height: 1;
}

.money-input input {
  flex: 1;
  min-width: 0;
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: #174b36;
  font-size: 16px;
  font-weight: 700;
}

        textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 12px;
          border: 1px solid #dfe8df;
          border-radius: 10px;
          outline: 0;
          font: inherit;
          font-size: 12px;
          resize: vertical;
        }

        .form-select {
          display: block;
          width: 100%;
          min-height: 46px;
          padding: 0 13px;
          border: 1px solid #dfe8df;
          border-radius: 10px;
          outline: none;
          background: #fafcf9;
          color: #174b36;
          font-family: inherit;
          font-size: 12px;
        }

        .form-select:focus,
        textarea:focus {
          border-color: #8ba995;
        }

        .date-info {
          margin-top: 15px;
          font-size: 11px;
          color: #849087;
        }

        .income-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: 17px;
          padding: 12px 14px;
          border: 1px solid #e1eee3;
          border-radius: 10px;
          background: #f5faf5;
          color: #58715e;
          font-size: 11px;
          line-height: 1.7;
        }

        .income-info strong {
          color: #28784a;
        }

        .primary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          min-height: 46px;
          margin-top: 20px;
          padding: 0 20px;
          border: 0;
          border-radius: 10px;
          background: #174b36;
          color: white;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
        }

        .primary-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .income-button {
          background: #28784a;
        }

        .expense-button {
          background: #8f4949;
        }

        .session-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 19px 22px;
          border: 1px solid #dce8de;
          border-radius: 14px;
          background: #f7faf6;
        }

        .session-status {
          display: flex;
          align-items: center;
          gap: 13px;
          color: #174b36;
        }

        .session-status strong,
        .session-status span {
          display: block;
        }

        .session-status strong {
          font-size: 13px;
        }

        .session-status span {
          margin-top: 5px;
          color: #849087;
          font-size: 10px;
        }

        .status-open,
        .status-closed {
          padding: 7px 11px;
          border-radius: 8px;
          background: #e5f2e7;
          color: #35764a;
          font-size: 10px;
          font-weight: 900;
        }

        .status-closed {
          background: #f0f1ef;
          color: #69736b;
        }

        .summary-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 13px;
        }

        .summary-card {
          padding: 19px;
          border: 1px solid #e7ece5;
          border-radius: 13px;
          background: white;
        }

        .summary-card span,
        .summary-card strong {
          display: block;
        }

        .summary-card span {
          color: #849087;
          font-size: 10px;
        }

        .summary-card strong {
          margin-top: 10px;
          color: #174b36;
          font-size: 17px;
        }

        .negative {
          color: #b34e4e !important;
        }

        .positive {
          color: #28784a !important;
        }

        .cash-forms-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
          align-items: start;
        }

        .cash-forms-grid .cash-panel {
          height: 100%;
          box-sizing: border-box;
        }

        .expected-panel {
          background: #f4f8f3;
        }

        .expected-panel > span {
          color: #718176;
          font-size: 12px;
          font-weight: 700;
        }

        .expected-panel > strong {
          display: block;
          margin-top: 8px;
          color: #174b36;
          font-size: 32px;
          font-weight: 900;
        }

        .difference-box {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: 17px;
          padding: 17px;
          border: 1px solid #e7ece5;
          border-radius: 11px;
          background: #fafcf9;
        }

        .difference-box span,
        .difference-box small {
          color: #849087;
          font-size: 10px;
        }

        .difference-box strong {
          font-size: 21px;
        }

        .neutral {
          color: #174b36;
        }

        .closed-panel > svg {
          color: #368052;
        }

        .closed-row {
          display: flex;
          justify-content: space-between;
          gap: 15px;
          padding: 13px 0;
          border-bottom: 1px solid #edf0eb;
          font-size: 12px;
        }

        .closed-row span {
          color: #849087;
        }

        .final-row strong {
          color: #174b36;
        }

        .alert {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 13px 15px;
          border-radius: 10px;
          font-size: 12px;
        }

        .error {
          background: #fff0ef;
          color: #a33c35;
        }

        .success {
          background: #edf7ee;
          color: #347548;
        }

        .refresh-row {
          display: flex;
          justify-content: flex-end;
        }

        .refresh-row button {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          border: 1px solid #e1e9df;
          border-radius: 9px;
          background: white;
          color: #45614d;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .cash-loading {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 40px;
          color: #45614d;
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
          .summary-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }

        @media (max-width: 850px) {
          .summary-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .cash-forms-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 600px) {
          .cash-hero {
            align-items: flex-start;
            flex-direction: column;
            padding: 22px;
          }

          h1 {
            font-size: 25px;
          }

          .summary-grid {
            grid-template-columns: 1fr 1fr;
          }

          .summary-card {
            padding: 14px;
          }

          .summary-card strong {
            font-size: 14px;
          }

          .cash-panel {
            padding: 20px;
          }

          .expected-panel > strong {
            font-size: 25px;
          }
            @media (max-width: 600px) {
  .cash-page {
    padding-left: 12px;
    padding-right: 12px;
  }

  .cash-hero {
    align-items: flex-start;
    flex-direction: column;
    padding: 22px;
  }

  .date-chip {
    width: 100%;
    justify-content: flex-start;
  }

  .opening-panel,
  .closing-panel {
    max-width: 100%;
  }
}
        }
      `}</style>
    </main>
  );
}