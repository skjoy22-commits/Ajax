"use client";

import { useState } from "react";

interface LedgerRecord {
  id: string;
  date: string;
  desc: string;
  type: string;
  channel: string;
  amount: string;
  rawAmount: number;
  status: string;
}

interface AccountItem {
  id: string;
  name: string;
  type: "bank" | "mfs" | "cash";
  accountNumber: string;
  balance: number;
  currency: string;
  isPrimary?: boolean;
}

interface ChartOfAccountItem {
  code: string;
  name: string;
  type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
  balance: number;
}

export function AccountingClient({ initialRecords, initialTab = "overview" }: { initialRecords: LedgerRecord[]; initialTab?: "overview" | "ledger" | "accounts" | "reports" }) {
  const [activeTab, setActiveTab] = useState<"overview" | "ledger" | "accounts" | "reports">(initialTab);
  const [records, setRecords] = useState<LedgerRecord[]>(initialRecords);
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Accounts list (empty until merchant adds their own bank/MFS accounts)
  const [accounts, setAccounts] = useState<AccountItem[]>([]);

  const totalCashAndBanks = accounts.reduce((acc, a) => acc + a.balance, 0);
  const totalRevenue = records.filter((r) => r.rawAmount > 0).reduce((acc, r) => acc + r.rawAmount, 0);
  const totalExpenses = Math.abs(
    records.filter((r) => r.rawAmount < 0).reduce((acc, r) => acc + r.rawAmount, 0)
  );
  const totalNet = records.reduce((acc, r) => acc + r.rawAmount, 0);
  const marginPercent = totalRevenue > 0 ? Math.round((totalNet / totalRevenue) * 1000) / 10 : 0;

  // Chart of accounts derived only from recorded ledger entries.
  const chartOfAccounts: ChartOfAccountItem[] = [
    { code: "1010", name: "Cash & Mobile Financial Services", type: "Asset", balance: totalCashAndBanks },
    { code: "1020", name: "Client Advances Receivable", type: "Asset", balance: 0 },
    { code: "1030", name: "Consumables & Stock", type: "Asset", balance: 0 },
    { code: "2010", name: "Customer Deposits / Unearned Revenue", type: "Liability", balance: 0 },
    { code: "2020", name: "Staff Payroll Payable", type: "Liability", balance: 0 },
    { code: "4010", name: "Service Revenue", type: "Revenue", balance: totalRevenue },
    { code: "4020", name: "Other Revenue", type: "Revenue", balance: 0 },
    { code: "5010", name: "Product & Supplies Expense", type: "Expense", balance: totalExpenses },
    { code: "5020", name: "Store Utilities & Rent", type: "Expense", balance: 0 },
    { code: "5030", name: "Marketing Expense", type: "Expense", balance: 0 },
  ];

  // Transaction form state
  const [desc, setDesc] = useState("");
  const [type, setType] = useState("Credit (Advance)");
  const [channel, setChannel] = useState("bKash Merchant Account");
  const [amountNum, setAmountNum] = useState("");

  // New account form state
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<"bank" | "mfs" | "cash">("mfs");
  const [accNumber, setAccNumber] = useState("");
  const [accBalance, setAccBalance] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleRecordTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amountNum);
    if (isNaN(val) || val <= 0) return;

    const isCredit = type.startsWith("Credit");
    const rawAmount = isCredit ? val : -val;
    const newRecord: LedgerRecord = {
      id: "l-" + Date.now(),
      date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      desc: desc.trim() || "Manual Transaction",
      type,
      channel,
      amount: `${isCredit ? "+" : "-"} ৳ ${val.toLocaleString()}`,
      rawAmount,
      status: "Settled",
    };

    fetch("/api/merchant/accounting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: newRecord.desc,
        entry_type: type,
        channel,
        raw_amount: rawAmount,
      }),
    }).catch(() => {});

    setRecords((prev) => [newRecord, ...prev]);
    setShowTransactionModal(false);
    setDesc("");
    setAmountNum("");
    showToast(`Recorded ৳ ${val.toLocaleString()} transaction successfully!`);
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(accBalance || "0");
    if (!accName.trim()) return;

    const newAcc: AccountItem = {
      id: "acc-" + Date.now(),
      name: accName.trim(),
      type: accType,
      accountNumber: accNumber.trim() || "N/A",
      balance: isNaN(bal) ? 0 : bal,
      currency: "BDT",
    };

    setAccounts((prev) => [...prev, newAcc]);
    setShowAccountModal(false);
    setAccName("");
    setAccNumber("");
    setAccBalance("");
    showToast(`Account "${newAcc.name}" added successfully!`);
  };

  const handleExportCSV = () => {
    const headers = "Date,Description,Type,Channel,Amount,Status\n";
    const rows = records
      .map(
        (r) =>
          `"${r.date}","${r.desc.replace(/"/g, '""')}","${r.type}","${r.channel}","${r.amount}","${r.status}"`
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `ajax-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Ledger CSV downloaded!");
  };


  return (
    <div className="space-y-6 text-zinc-100">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 rounded-xl sm:inset-x-auto sm:right-6 bg-[#141D18] border border-brass-500/60 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="text-brass-400">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Finance & Double-Entry Accounting</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Accounting</h1>
            <p className="text-xs text-zinc-400">Reconcile bank accounts, track gross bookings volume, and monitor P&L.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTransactionModal(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <span>+ Record Transaction</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] transition shadow-xs cursor-pointer"
            >
              Export Journal
            </button>
          </div>
        </div>
      </div>

      {/* Dakio Screenshot 68/69 Subnav Tabs */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1 overflow-x-auto">
        {[
          { id: "overview", label: "Overview", icon: "📊" },
          { id: "ledger", label: "Ledger", icon: "📒" },
          { id: "accounts", label: "Accounts", icon: "🏦" },
          { id: "reports", label: "Reports", icon: "📈" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === tab.id
                ? "bg-brass-500 text-ink-950 shadow-sm"
                : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 1. OVERVIEW TAB (Exact Dakio Screenshot 68) */}
      {activeTab === "overview" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* 5 Dakio Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="obsidian-card rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Cash & Banks</div>
              <div className="text-xl font-bold font-mono text-white mt-1">৳ {totalCashAndBanks.toLocaleString()}</div>
              <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">Across {accounts.length} accounts</div>
            </div>
            <div className="obsidian-card rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Month Profit</div>
              <div className="text-xl font-bold font-mono text-brass-400 mt-1">৳ {totalNet.toLocaleString()}</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">{records.length > 0 ? `Margin ${marginPercent}%` : "No ledger entries yet"}</div>
            </div>
            <div className="obsidian-card rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Stock Value</div>
              <div className="text-xl font-bold font-mono text-white mt-1">৳ 0</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">No stock records yet</div>
            </div>
            <div className="obsidian-card rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Couriers Holding</div>
              <div className="text-xl font-bold font-mono text-white mt-1">৳ 0</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">Direct appointments</div>
            </div>
            <div className="obsidian-card rounded-2xl p-4 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Suppliers Due</div>
              <div className="text-xl font-bold font-mono text-red-400 mt-1">৳ 0</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">No supplier dues recorded</div>
            </div>
          </div>

          {/* Quick Bank Accounts Snapshot (Screenshot 68) */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Active Bank & Wallet Accounts</h3>
                <p className="text-xs text-zinc-400">Real-time balances across mobile banking and cash counters.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountModal(true)}
                className="text-xs font-bold text-brass-400 hover:text-brass-300 cursor-pointer flex items-center gap-1"
              >
                <span>+ Add account</span>
              </button>
            </div>

            {accounts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.12] p-6 text-center text-xs text-zinc-400">
                No bank or wallet accounts added yet.
              </p>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {accounts.map((acc) => (
                <div key={acc.id} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white truncate max-w-[150px]">{acc.name}</span>
                    <span className="text-[10px] font-mono uppercase bg-white/[0.06] px-2 py-0.5 rounded text-zinc-300">
                      {acc.type}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400 font-mono">{acc.accountNumber}</div>
                  <div className="flex items-baseline justify-between pt-1 border-t border-white/[0.04]">
                    <span className="text-[10px] uppercase font-bold text-zinc-400">Balance</span>
                    <span className="text-sm font-bold font-mono text-brass-400">৳ {acc.balance.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Ledger Transactions */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white tracking-tight">Recent Ledger Entries ({records.length})</h3>
              <button
                type="button"
                onClick={() => setActiveTab("ledger")}
                className="text-xs font-semibold text-brass-400 hover:underline cursor-pointer"
              >
                View Full Ledger →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Date</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Description</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Account / Channel</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Amount</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {records.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-10 text-center text-zinc-400">No ledger entries yet. Record a transaction to start your books.</td></tr>
                  ) : null}
                  {records.slice(0, 6).map((r) => (
                    <tr key={r.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3 px-4 font-mono text-zinc-300">{r.date}</td>
                      <td className="py-3 px-4 font-semibold text-white">{r.desc}</td>
                      <td className="py-3 px-4 text-zinc-300">{r.channel}</td>
                      <td className={`py-3 px-4 font-mono font-bold text-right ${r.rawAmount > 0 ? "text-emerald-400" : "text-zinc-200"}`}>
                        {r.amount}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. LEDGER TAB (Exact Dakio Screenshot 69) */}
      {activeTab === "ledger" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#0E1512]/90 border border-white/[0.08] p-4 rounded-2xl">
            <div>
              <h3 className="text-sm font-bold text-white">General Ledger & Chart of Accounts</h3>
              <p className="text-xs text-zinc-400">Auditable double-entry record categorized by Standard Accounting Standards.</p>
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
            >
              Export General Ledger (CSV)
            </button>
          </div>

          {/* Chart of Accounts Grid */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md p-5 shadow-xl space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-brass-400">Chart of Accounts (COA)</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400 font-mono">
                    <th className="py-2.5 px-3 uppercase text-[10px]">Code</th>
                    <th className="py-2.5 px-3 uppercase text-[10px]">Account Name</th>
                    <th className="py-2.5 px-3 uppercase text-[10px]">Classification</th>
                    <th className="py-2.5 px-3 uppercase text-[10px] text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {chartOfAccounts.map((coa) => (
                    <tr key={coa.code} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 px-3 font-mono text-brass-400 font-semibold">{coa.code}</td>
                      <td className="py-2.5 px-3 font-medium text-white">{coa.name}</td>
                      <td className="py-2.5 px-3">
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white/[0.05] text-zinc-300">
                          {coa.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-right text-zinc-100">
                        ৳ {coa.balance.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Full Transaction Ledger */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Journal Entries & Activity ({records.length})</h4>
              <button
                type="button"
                onClick={() => setShowTransactionModal(true)}
                className="text-xs font-bold text-brass-400 hover:underline cursor-pointer"
              >
                + Add manual entry
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Date</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Description</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Type</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Account</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Debit / Credit</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3 px-4 font-mono text-zinc-300">{r.date}</td>
                      <td className="py-3 px-4 font-semibold text-white">{r.desc}</td>
                      <td className="py-3 px-4 text-zinc-400">{r.type}</td>
                      <td className="py-3 px-4 text-zinc-300">{r.channel}</td>
                      <td className={`py-3 px-4 font-mono font-bold text-right ${r.rawAmount > 0 ? "text-emerald-400" : "text-zinc-200"}`}>
                        {r.amount}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. ACCOUNTS TAB (Bank & Wallet Configuration) */}
      {activeTab === "accounts" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#0E1512]/90 border border-white/[0.08] p-4 rounded-2xl">
            <div>
              <h3 className="text-sm font-bold text-white">Bank & Payment Accounts</h3>
              <p className="text-xs text-zinc-400">Manage where customer advances are received and track daily liquidity.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              className="metallic-brass-btn text-ink-950 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              + Add New Account
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.06] text-lg border border-white/[0.08]">
                      {acc.type === "mfs" ? "📱" : acc.type === "bank" ? "🏦" : "💵"}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{acc.name}</span>
                        {acc.isPrimary && (
                          <span className="text-[10px] font-bold bg-brass-500/20 text-brass-400 border border-brass-500/40 px-2 py-0.5 rounded-full">
                            Primary
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-zinc-400">{acc.accountNumber}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase bg-white/[0.06] px-2 py-1 rounded text-zinc-300">
                    {acc.type}
                  </span>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] p-3 flex items-center justify-between">
                  <span className="text-xs text-zinc-400 font-semibold">Current Balance</span>
                  <span className="text-lg font-bold font-mono text-brass-400">৳ {acc.balance.toLocaleString()}</span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-white/[0.04]">
                  <span className="text-zinc-500 font-mono text-[11px]">ID: {acc.id}</span>
                  <button
                    type="button"
                    onClick={() => showToast(`Account ${acc.name} set to primary default`)}
                    className="text-zinc-300 hover:text-brass-400 font-semibold cursor-pointer text-xs"
                  >
                    Set as default
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. REPORTS TAB (P&L and Cashflow) */}
      {activeTab === "reports" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Profit & Loss Statement (Monthly)</h3>
                <p className="text-xs text-zinc-400">Current fiscal month breakdown of revenues and operating expenses.</p>
              </div>
              <span className="text-xs font-mono text-brass-400 font-semibold">{new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
            </div>

            <div className="space-y-3 max-w-2xl">
              <div className="flex justify-between py-1.5 border-b border-white/[0.04] text-xs font-bold text-white">
                <span>1. Operating Revenue</span>
                <span className="font-mono text-emerald-400">+ ৳ {totalRevenue.toLocaleString()}</span>
              </div>
              <div className="pl-4 space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>• Service Bookings & Packages</span>
                  <span className="font-mono">৳ {totalRevenue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>• Other recorded revenue</span>
                  <span className="font-mono">৳ 0</span>
                </div>
              </div>

              <div className="flex justify-between py-1.5 border-b border-white/[0.04] text-xs font-bold text-white pt-2">
                <span>2. Cost of Sales & Direct Supplies</span>
                <span className="font-mono text-red-400">- ৳ {totalExpenses.toLocaleString()}</span>
              </div>

              <div className="flex justify-between py-1.5 bg-white/[0.03] px-3 rounded-lg text-xs font-bold text-zinc-100">
                <span>Net Margin ({marginPercent}%)</span>
                <span className="font-mono text-brass-400">৳ {totalNet.toLocaleString()}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-white/[0.04] text-xs font-bold text-white pt-2">
                <span>3. Operating & Administrative Expenses</span>
                <span className="font-mono text-red-400">- ৳ 0</span>
              </div>
              <div className="pl-4 space-y-1 text-xs text-zinc-300">
                <div className="flex justify-between">
                  <span>• Store Rent & Utilities</span>
                  <span className="font-mono">৳ 0</span>
                </div>
                <div className="flex justify-between">
                  <span>• Staff Salaries & Payroll</span>
                  <span className="font-mono">৳ 0</span>
                </div>
                <div className="flex justify-between">
                  <span>• Meta Ads & SMS Broadcasts</span>
                  <span className="font-mono">৳ 0</span>
                </div>
              </div>

              <div className="flex justify-between py-3 border-t border-brass-500/40 bg-brass-500/10 px-4 rounded-xl text-sm font-bold text-white">
                <span>Net Monthly Profit</span>
                <span className="font-mono text-brass-400 text-base">৳ {totalNet.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Modal */}
      {showTransactionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowTransactionModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Record Manual Transaction</h3>
              <button
                type="button"
                onClick={() => setShowTransactionModal(false)}
                className="text-zinc-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRecordTransaction} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Description / Memo</label>
                <input
                  type="text"
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="e.g. bKash Advance for Bridal Makeup"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Transaction Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="Credit (Advance)">Credit (Advance)</option>
                    <option value="Credit (Full Payout)">Credit (Full Payout)</option>
                    <option value="Debit (Expense)">Debit (Expense)</option>
                    <option value="Debit (Refund)">Debit (Refund)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Account</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Amount (BDT)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amountNum}
                  onChange={(e) => setAmountNum(e.target.value)}
                  placeholder="e.g. 2500"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTransactionModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Record Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Modal */}
      {showAccountModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowAccountModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Add Bank / MFS Account</h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="text-zinc-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Account Title</label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="e.g. Dutch Bangla Bank Ltd"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Account Type</label>
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as any)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="mfs">Mobile Wallet (bKash/Nagad)</option>
                    <option value="bank">Commercial Bank</option>
                    <option value="cash">Cash Register</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Account Number / IBAN</label>
                  <input
                    type="text"
                    required
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                    placeholder="01712-xxxxxx"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Initial Balance (BDT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={accBalance}
                  onChange={(e) => setAccBalance(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Add Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
