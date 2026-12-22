export const metadata = { title: "Data Deletion — Ajax" };

export default async function DataDeletionPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-zinc-200">
      <h1 className="text-3xl font-black text-white">Ajax Data Deletion</h1>
      <div className="mt-8 space-y-5 text-sm leading-relaxed">
        {code ? (
          <p className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4">
            Your social account data deletion request has been received and the stored connection tokens have been removed.
            Confirmation code: <span className="font-mono">{code}</span>
          </p>
        ) : null}
        <p>To delete social data stored by Ajax:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Open Ajax → Social &amp; Content Calendar and disconnect Facebook, Instagram or LinkedIn. Stored tokens are deleted immediately and queued posts are cancelled.</li>
          <li>Remove Ajax from your Facebook/Instagram or LinkedIn app settings if you also want to revoke platform permission.</li>
          <li>For full account data deletion, email <a className="text-brass-300 underline" href="mailto:mdjoynul@younkerit.com">mdjoynul@younkerit.com</a> or contact us from the Support section inside your Ajax merchant account.</li>
        </ol>
        <p>Draft and scheduled content can be deleted inside the Content Calendar. Published posts remain on the social platform until you delete them there.</p>
      </div>
    </main>
  );
}
