export const metadata = { title: "Privacy Policy — Ajax" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-zinc-200">
      <h1 className="text-3xl font-black text-white">Ajax Privacy Policy</h1>
      <p className="mt-2 text-sm text-zinc-400">Last updated: 22 December 2026</p>
      <div className="mt-8 space-y-5 text-sm leading-relaxed">
        <p>Ajax (socialpark.site) helps service businesses manage bookings, customers and social media content. This policy explains what data we process when a business connects Facebook, Instagram or LinkedIn.</p>
        <h2 className="text-lg font-bold text-white">Social account data</h2>
        <p>When you connect a social account, we store the account name, username, profile image, granted permissions and an encrypted access token. Tokens are encrypted at rest, are never shown in the browser, and are used only to publish content you create or schedule in Ajax and to check connection status.</p>
        <h2 className="text-lg font-bold text-white">Content and media</h2>
        <p>Drafts, captions, scheduled posts and uploaded media are stored so Ajax can publish them at the time you choose. Published post IDs and links are kept as history. We do not sell personal data and we do not post anything without your explicit action or schedule.</p>
        <h2 className="text-lg font-bold text-white">Disconnect and deletion</h2>
        <p>You can disconnect a social account at any time inside Ajax; the stored token is deleted locally and queued posts for that account are cancelled. Disconnecting in Ajax does not revoke the platform permission itself; remove Ajax from your Facebook, Instagram or LinkedIn settings to revoke that permission. For data deletion requests, see our <a className="text-brass-300 underline" href="/data-deletion">data deletion page</a>.</p>
        <h2 className="text-lg font-bold text-white">Contact</h2>
        <p>Questions about privacy: email <a className="text-brass-300 underline" href="mailto:mdjoynul@younkerit.com">mdjoynul@younkerit.com</a> or use the Support section inside your Ajax merchant account.</p>
      </div>
    </main>
  );
}
