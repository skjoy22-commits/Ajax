"use client";

import { useState, useRef } from "react";

interface MediaItem {
  id: string;
  title: string;
  category: "Uploads" | "Products" | "Ads & creatives" | "Posts" | "Website & logo" | "Videos" | "Collections" | "Trash";
  shape: "Square (1:1)" | "Story (9:16)" | "Landscape (16:9)" | "Banner";
  size: string;
  sizeKb: number;
  date: string;
  thumbnailUrl?: string;
}

export function MediaClient({ initialMedia }: { initialMedia: any[] }) {
  const [activeCategory, setActiveCategory] = useState<string>("All media");
  const [shapeFilter, setShapeFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dakio Screenshot 65 media library items
  const [mediaList, setMediaList] = useState<MediaItem[]>([
    {
      id: "med-1",
      title: "bridal-makeover-cover.jpg",
      category: "Products",
      shape: "Square (1:1)",
      size: "1.4 MB",
      sizeKb: 1400,
      date: "24 Nov 2026",
    },
    {
      id: "med-2",
      title: "story-promo-20-off.png",
      category: "Ads & creatives",
      shape: "Story (9:16)",
      size: "820 KB",
      sizeKb: 820,
      date: "23 Nov 2026",
    },
    {
      id: "med-3",
      title: "salon-interior-atmosphere.jpg",
      category: "Uploads",
      shape: "Landscape (16:9)",
      size: "2.1 MB",
      sizeKb: 2100,
      date: "22 Nov 2026",
    },
    {
      id: "med-4",
      title: "brand-logo-gold-symbol.svg",
      category: "Website & logo",
      shape: "Square (1:1)",
      size: "45 KB",
      sizeKb: 45,
      date: "20 Nov 2026",
    },
    {
      id: "med-5",
      title: "facebook-feed-routine.png",
      category: "Posts",
      shape: "Landscape (16:9)",
      size: "1.1 MB",
      sizeKb: 1100,
      date: "19 Nov 2026",
    },
    {
      id: "med-6",
      title: "hair-treatment-reel.mp4",
      category: "Videos",
      shape: "Story (9:16)",
      size: "8.5 MB",
      sizeKb: 8500,
      date: "18 Nov 2026",
    },
  ]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sizeKb = Math.round(file.size / 1024);
    const newItem: MediaItem = {
      id: "med-" + Date.now(),
      title: file.name,
      category: (activeCategory === "All media" || activeCategory === "Trash" ? "Uploads" : activeCategory) as any,
      shape: file.type.startsWith("video") ? "Story (9:16)" : "Square (1:1)",
      size: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      sizeKb,
      date: "Just now",
    };

    setMediaList((prev) => [newItem, ...prev]);
    showToast(`Uploaded "${file.name}" to ${newItem.category}!`);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDelete = (id: string, title: string) => {
    setMediaList((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category: "Trash" } : item))
    );
    showToast(`Moved "${title}" to Trash`);
  };

  const categories = [
    { name: "All media", icon: "📁", count: mediaList.filter((m) => m.category !== "Trash").length },
    { name: "Uploads", icon: "☁️", count: mediaList.filter((m) => m.category === "Uploads").length },
    { name: "Products", icon: "🛎️", count: mediaList.filter((m) => m.category === "Products").length },
    { name: "Ads & creatives", icon: "📢", count: mediaList.filter((m) => m.category === "Ads & creatives").length },
    { name: "Posts", icon: "✍️", count: mediaList.filter((m) => m.category === "Posts").length },
    { name: "Website & logo", icon: "🎨", count: mediaList.filter((m) => m.category === "Website & logo").length },
    { name: "Videos", icon: "🎬", count: mediaList.filter((m) => m.category === "Videos").length },
    { name: "Collections", icon: "🗂️", count: mediaList.filter((m) => m.category === "Collections").length },
    { name: "Trash", icon: "🗑️", count: mediaList.filter((m) => m.category === "Trash").length },
  ];

  // Storage computation (Dakio Screenshot 65: "0 KB of 500.0 MB used")
  const totalUsedKb = mediaList.reduce((acc, curr) => acc + curr.sizeKb, 0);
  const totalUsedMb = (totalUsedKb / 1024).toFixed(1);
  const maxStorageMb = 500.0;
  const storagePercent = Math.min(100, Math.round((parseFloat(totalUsedMb) / maxStorageMb) * 100));

  const filteredMedia = mediaList
    .filter((item) => {
      if (activeCategory === "All media") return item.category !== "Trash";
      return item.category === activeCategory;
    })
    .filter((item) => {
      if (shapeFilter === "All") return true;
      return item.shape === shapeFilter;
    })
    .filter((item) => item.title.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-[#141D18] border border-brass-500/60 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="text-brass-400">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hidden File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Storage & Digital Assets</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Media Library</h1>
            <p className="text-xs text-zinc-400">Organize creative assets, promotional banners, product photos, and videos.</p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer self-start sm:self-auto"
          >
            <span>+ Upload Media</span>
          </button>
        </div>
      </div>

      {/* 2-Column Dakio Screenshot 65 Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* Left Category Sidebar */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md p-4 shadow-xl space-y-4">
          <div className="space-y-1">
            {categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveCategory(cat.name)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeCategory === cat.name
                    ? "bg-brass-500 text-ink-950 font-bold shadow-xs"
                    : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-sm">{cat.icon}</span>
                  <span>{cat.name}</span>
                </div>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                    activeCategory === cat.name ? "bg-ink-950/20 text-ink-950" : "bg-white/[0.05] text-zinc-400"
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            ))}
          </div>

          {/* Storage Meter (Dakio Screenshot 65 style) */}
          <div className="border-t border-white/[0.08] pt-4 px-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-zinc-300">Storage Used</span>
              <span className="font-mono text-brass-400 font-semibold">{totalUsedMb} MB</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brass-500 to-amber-300 transition-all duration-300"
                style={{ width: `${Math.max(4, storagePercent)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
              <span>{totalUsedMb} MB of 500.0 MB</span>
              <span>{storagePercent}%</span>
            </div>
          </div>
        </div>

        {/* Right Main Grid Area */}
        <div className="md:col-span-3 space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {["All", "Square (1:1)", "Story (9:16)", "Landscape (16:9)"].map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => setShapeFilter(shape)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    shapeFilter === shape
                      ? "bg-white/10 text-brass-400 border border-brass-500/40"
                      : "text-zinc-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {shape}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assets..."
              className="rounded-xl border border-white/[0.1] bg-[#0E1512] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brass-500 w-full sm:w-48"
            />
          </div>

          {/* Media Grid */}
          {filteredMedia.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMedia.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md overflow-hidden group hover:border-brass-500/40 transition shadow-lg flex flex-col"
                >
                  {/* Aspect Ratio Preview Container */}
                  <div className="h-36 bg-gradient-to-br from-black/60 to-white/[0.04] border-b border-white/[0.06] flex items-center justify-center relative p-3">
                    <span className="text-3xl opacity-40 group-hover:scale-110 transition-transform">
                      {m.category === "Videos" ? "🎬" : "🖼️"}
                    </span>
                    <span className="absolute top-2.5 right-2.5 text-[9px] font-mono uppercase bg-black/60 text-brass-300 border border-white/[0.08] px-2 py-0.5 rounded-full">
                      {m.shape}
                    </span>
                  </div>

                  {/* Card Details */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h4 className="text-xs font-bold text-white truncate max-w-[200px]" title={m.title}>
                        {m.title}
                      </h4>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono mt-1">
                        <span>{m.size}</span>
                        <span>{m.date}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.04] text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`https://ajax.bio/cdn/${m.id}`);
                          showToast(`URL for ${m.title} copied!`);
                        }}
                        className="text-[11px] font-semibold text-brass-400 hover:underline cursor-pointer"
                      >
                        Copy URL ↗
                      </button>

                      {m.category !== "Trash" && (
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id, m.title)}
                          className="text-[11px] font-medium text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-12 text-center text-zinc-400 space-y-3">
              <span className="text-3xl">📁</span>
              <p className="text-sm font-bold text-white">No media assets in this category</p>
              <p className="text-xs text-zinc-400">Click "+ Upload Media" to add images, videos, or brand assets.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
