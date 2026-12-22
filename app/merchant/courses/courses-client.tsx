"use client";

import { useState } from "react";

interface ProgramItem {
  id: string;
  title: string;
  category: string;
  format: "Self-Paced" | "Live Cohort" | "1:1 Coaching";
  price: number;
  lessons: number;
  duration: string;
  enrolledCount: number;
  status: "Active" | "Draft" | "Archived";
}

interface StudentItem {
  id: string;
  name: string;
  phone: string;
  program: string;
  enrolledDate: string;
  progressPercent: number;
  status: "Active" | "Completed" | "Dropped";
}

export function CoursesClient({ initialModules }: { initialModules?: any[] }) {
  const [activeTab, setActiveTab] = useState<"programs" | "students">("programs");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Programs state (Dakio Screenshot 66)
  const [programs, setPrograms] = useState<ProgramItem[]>([
    {
      id: "prog-1",
      title: "Professional Bridal Makeup Masterclass",
      category: "Beauty & Artistry",
      format: "Live Cohort",
      price: 15000,
      lessons: 8,
      duration: "4 Weeks",
      enrolledCount: 12,
      status: "Active",
    },
    {
      id: "prog-2",
      title: "Salon Hygiene, Sterilization & Skin Safety",
      category: "Clinical & Hygiene",
      format: "Self-Paced",
      price: 3500,
      lessons: 5,
      duration: "3 Hours",
      enrolledCount: 28,
      status: "Active",
    },
    {
      id: "prog-3",
      title: "1:1 Advanced Hair Sculpting Mentorship",
      category: "Hair Styling",
      format: "1:1 Coaching",
      price: 25000,
      lessons: 6,
      duration: "2 Weeks",
      enrolledCount: 4,
      status: "Active",
    },
  ]);

  // Students roster (Dakio Screenshot 66)
  const [students, setStudents] = useState<StudentItem[]>([
    {
      id: "stu-1",
      name: "Sabrina Sultana",
      phone: "+880 1711-998822",
      program: "Professional Bridal Makeup Masterclass",
      enrolledDate: "15 Nov 2026",
      progressPercent: 75,
      status: "Active",
    },
    {
      id: "stu-2",
      name: "Tania Akter",
      phone: "+880 1822-445566",
      program: "Professional Bridal Makeup Masterclass",
      enrolledDate: "15 Nov 2026",
      progressPercent: 100,
      status: "Completed",
    },
    {
      id: "stu-3",
      name: "Mst. Rina Begum",
      phone: "+880 1933-556677",
      program: "Salon Hygiene, Sterilization & Skin Safety",
      enrolledDate: "20 Nov 2026",
      progressPercent: 40,
      status: "Active",
    },
    {
      id: "stu-4",
      name: "Kamrul Islam",
      phone: "+880 1644-667788",
      program: "1:1 Advanced Hair Sculpting Mentorship",
      enrolledDate: "10 Nov 2026",
      progressPercent: 100,
      status: "Completed",
    },
  ]);

  const [showProgramModal, setShowProgramModal] = useState(false);
  const [pTitle, setPTitle] = useState("");
  const [pCategory, setPCategory] = useState("Beauty & Artistry");
  const [pFormat, setPFormat] = useState<ProgramItem["format"]>("Live Cohort");
  const [pPrice, setPPrice] = useState("12000");
  const [pLessons, setPLessons] = useState("6");
  const [pDuration, setPDuration] = useState("3 Weeks");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = parseFloat(pPrice);
    if (!pTitle.trim() || isNaN(priceNum)) return;

    const newProg: ProgramItem = {
      id: "prog-" + Date.now(),
      title: pTitle.trim(),
      category: pCategory,
      format: pFormat,
      price: priceNum,
      lessons: parseInt(pLessons, 10) || 5,
      duration: pDuration.trim() || "Self-Paced",
      enrolledCount: 0,
      status: "Active",
    };

    setPrograms((prev) => [newProg, ...prev]);
    setShowProgramModal(false);
    setPTitle("");
    setPPrice("12000");
    showToast(`Program "${newProg.title}" created successfully!`);
  };

  const totalAcademyRevenue = programs.reduce((acc, p) => acc + p.price * p.enrolledCount, 0);
  const totalStudentsCount = students.length;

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
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Academy & Training Monetization</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Courses & Academy</h1>
            <p className="text-xs text-zinc-400">Offer paid masterclasses, apprentice workshops, and 1:1 coaching packages.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowProgramModal(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer self-start sm:self-auto"
          >
            <span>+ Create Program</span>
          </button>
        </div>
      </div>

      {/* 4 Metric Cards (Dakio Screenshot 66) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Active Programs</div>
          <div className="text-xl font-bold font-mono text-white mt-1">{programs.length}</div>
          <div className="text-[10px] text-zinc-400 mt-0.5">Published & Enrolling</div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Enrolled Students</div>
          <div className="text-xl font-bold font-mono text-white mt-1">{totalStudentsCount}</div>
          <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">Active cohort members</div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Academy Revenue</div>
          <div className="text-xl font-bold font-mono text-brass-400 mt-1">৳ {totalAcademyRevenue.toLocaleString()}</div>
          <div className="text-[10px] text-zinc-400 mt-0.5">Gross lifetime payouts</div>
        </div>
        <div className="obsidian-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Avg. Completion</div>
          <div className="text-xl font-bold font-mono text-white mt-1">78.5%</div>
          <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">High certification rate</div>
        </div>
      </div>

      {/* Subnav Tabs (Dakio Screenshot 66: Programs / Students) */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1">
        <button
          type="button"
          onClick={() => setActiveTab("programs")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "programs"
              ? "bg-brass-500 text-ink-950 shadow-sm"
              : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
          }`}
        >
          <span>🎓</span>
          <span>Programs ({programs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("students")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "students"
              ? "bg-brass-500 text-ink-950 shadow-sm"
              : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
          }`}
        >
          <span>👥</span>
          <span>Students Roster ({students.length})</span>
        </button>
      </div>

      {/* 1. PROGRAMS TAB (Screenshot 66) */}
      {activeTab === "programs" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {programs.map((p) => (
              <div key={p.id} className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase bg-white/[0.06] text-brass-400 px-2 py-0.5 rounded-full border border-white/[0.08]">
                      {p.format}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">{p.category}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white leading-snug">{p.title}</h3>
                  <div className="text-xs text-zinc-400">{p.lessons} Lessons · {p.duration}</div>
                </div>

                <div className="pt-3 border-t border-white/[0.04] space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] text-zinc-400">{p.enrolledCount} Students Enrolled</span>
                    <span className="text-base font-bold font-mono text-brass-400">৳ {p.price.toLocaleString()}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`https://ajax.bio/academy/${p.id}`);
                      showToast(`Enrollment link for "${p.title}" copied!`);
                    }}
                    className="w-full text-center py-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
                  >
                    Copy Enrollment Link ↗
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. STUDENTS TAB */}
      {activeTab === "students" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Student Name</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Enrolled Program</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Date</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Progress</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {students.map((s) => (
                    <tr key={s.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{s.name}</div>
                        <div className="text-[10px] text-zinc-400 font-mono">{s.phone}</div>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-200">{s.program}</td>
                      <td className="py-3.5 px-4 text-zinc-400 font-mono">{s.enrolledDate}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                            <div className="h-full bg-brass-400" style={{ width: `${s.progressPercent}%` }} />
                          </div>
                          <span className="font-mono text-zinc-300 text-[11px]">{s.progressPercent}%</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            s.status === "Completed"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : "bg-blue-500/10 text-blue-400 border border-blue-500/30"
                          }`}
                        >
                          {s.status}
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

      {/* Program Creator Modal */}
      {showProgramModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowProgramModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create Academy Program</h3>
              <button type="button" onClick={() => setShowProgramModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProgram} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Program Title</label>
                <input
                  type="text"
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="e.g. Master Facial & Skin Aesthetics"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Format</label>
                  <select
                    value={pFormat}
                    onChange={(e) => setPFormat(e.target.value as any)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="Live Cohort">Live Cohort</option>
                    <option value="Self-Paced">Self-Paced</option>
                    <option value="1:1 Coaching">1:1 Coaching</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Tuition / Fee (BDT)</label>
                  <input
                    type="number"
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    placeholder="15000"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Lessons Count</label>
                  <input
                    type="number"
                    value={pLessons}
                    onChange={(e) => setPLessons(e.target.value)}
                    placeholder="8"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Duration</label>
                  <input
                    type="text"
                    value={pDuration}
                    onChange={(e) => setPDuration(e.target.value)}
                    placeholder="e.g. 4 Weeks"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowProgramModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Publish Program
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
