import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "এজাক্স — আপনার ব্যবসার AI প্ল্যাটফর্ম",
    short_name: "এজাক্স",
    description:
      "সার্ভিস-ব্যবসার জন্য অ্যাপয়েন্টমেন্ট, বুকিং ও ব্যবসা-চালানোর প্ল্যাটফর্ম।",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f2",
    theme_color: "#0b1f1a",
    lang: "bn",
    // আইকন: লোগো পাওয়ার পরে যোগ হবে
    icons: [],
  };
}
