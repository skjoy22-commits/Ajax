"use client";

import { useEffect, useState } from "react";

interface StaffMember {
  id: string;
  email: string;
  name: string;
  role: "owner" | "manager" | "receptionist" | "accountant";
  active: boolean;
}

export function StaffPanel() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffMember["role"]>("receptionist");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/merchant/staff")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.staff) setStaff(d.staff);
      })
      .catch(() => {});
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/merchant/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.member) {
          setStaff((prev) => [json.member, ...prev.filter((m) => m.email !== json.member.email)]);
          setName("");
          setEmail("");
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold text-ink-900">Team &amp; Role-Based Access (RBAC)</h2>
          <p className="mt-0.5 text-xs text-ink-700">
            Assign staff permissions: Receptionist (Bookings/Inbox), Accountant (Invoices/Billing), Manager.
          </p>
        </div>
        <span className="rounded-full bg-paper-100 px-2.5 py-0.5 text-[10px] font-semibold text-ink-700 border border-line-200">
          {staff.length} Staff
        </span>
      </div>

      <form onSubmit={handleInvite} className="grid gap-2 sm:grid-cols-4 mb-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Staff Name"
          className="rounded-xl border border-line-200 px-3 py-2 text-xs text-ink-900 focus:outline-none"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="staff@email.com"
          className="rounded-xl border border-line-200 px-3 py-2 text-xs text-ink-900 focus:outline-none"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as StaffMember["role"])}
          className="rounded-xl border border-line-200 px-3 py-2 text-xs text-ink-900 focus:outline-none"
        >
          <option value="receptionist">Receptionist</option>
          <option value="manager">Manager</option>
          <option value="accountant">Accountant</option>
        </select>
        <button
          type="submit"
          disabled={saving}
          className="cursor-pointer rounded-xl bg-ink-900 px-3 py-2 text-xs font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50"
        >
          {saving ? "Saving..." : "+ Add Staff"}
        </button>
      </form>

      {staff.length > 0 && (
        <div className="divide-y divide-line-200 border-t border-line-200">
          {staff.map((m) => (
            <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <span className="font-semibold text-ink-900">{m.name}</span>
                <span className="ml-2 font-mono text-ink-500">{m.email}</span>
              </div>
              <span className="rounded-full bg-brass-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-brass-900">
                {m.role}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
