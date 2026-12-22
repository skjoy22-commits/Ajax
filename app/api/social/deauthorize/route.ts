import { handleMetaSignedCallback } from "@/lib/social-callbacks";
export async function POST(request: Request) { return handleMetaSignedCallback(request); }
