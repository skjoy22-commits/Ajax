import { updateAdminTeam } from "@/app/admin/actions";
import { Card, Notice, PageHeader, SetupRequired, StatusPill, buttonClass, inputClass, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { getAdminSnapshot } from "@/lib/admin-data";
import { formatDateTime, maskEmail } from "@/lib/admin";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Protect" title="Admin Team & Security" description="RBAC ও admin access।" /><SetupRequired message={setupError!} /></>;
  const isOwner = snapshot.actor.role === "owner";
  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader eyebrow="Protect" title="Admin Team & Security" description="Atomic role permission server ও database দুই জায়গাতেই enforced। নিজেকে demote/deactivate বা last owner remove করা যায় না।" />
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th className={thClass}>Admin</th><th className={thClass}>Role</th><th className={thClass}>Status</th><th className={thClass}>Created</th></tr></thead>
          <tbody className="divide-y divide-white/[0.06]">{snapshot.admins.map((admin) => <tr key={admin.email}><td data-label="Admin" className={tdClass}>{maskEmail(admin.email)}{admin.email === snapshot.actor.email ? <span className="ml-2 text-xs text-brass-300">You</span> : null}</td><td data-label="Role" className={`${tdClass} capitalize`}>{admin.role}</td><td data-label="Status" className={tdClass}><StatusPill value={admin.active ? "active" : "pending"} /></td><td data-label="Created" className={tdClass}>{formatDateTime(admin.created_at)}</td></tr>)}</tbody></table></div>
          <div className="border-t border-white/[0.07] p-5 text-sm leading-6 text-zinc-500">
            <p><strong className="text-zinc-200">Owner:</strong> সব action, plan/team edit।</p>
            <p><strong className="text-zinc-200">Ops:</strong> order decision, merchant/support/flag manage।</p>
            <p><strong className="text-zinc-200">Support:</strong> শুধু support manage।</p>
            <p><strong className="text-zinc-200">Viewer:</strong> read-only।</p>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-bold text-white">Add / update admin</h2>
            <form action={updateAdminTeam} className="mt-4 space-y-3">
              <input type="hidden" name="return_to" value="/admin/team" />
              <input name="email" type="email" required placeholder="admin@example.com" className={inputClass} aria-label="Admin email" />
              <select name="role" defaultValue="viewer" className={inputClass} aria-label="Admin role"><option value="owner">Owner</option><option value="ops">Ops</option><option value="support">Support</option><option value="viewer">Viewer</option></select>
              <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" name="active" value="1" defaultChecked className="h-5 w-5 accent-[#c9a227]" /> Active</label>
              <input name="confirm" placeholder="Confirm করতে UPDATE ADMIN TEAM লিখুন" className={inputClass} aria-label="Admin team confirmation" />
              <button disabled={!isOwner} className={`${buttonClass} w-full`}>Save admin access</button>
              {!isOwner ? <p className="text-xs text-zinc-500">শুধু Owner admin team বদলাতে পারবেন।</p> : null}
            </form>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-white">Security checklist</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-zinc-400">
              <li>• MFA status Supabase Auth থেকে এই RPC-তে পাওয়া যায় না — <strong className="text-amber-300">unknown, যাচাই বাকি</strong>।</li>
              <li>• Session/device list ও revoke এখনো wired নয়।</li>
              <li>• PII masked by default; order PII reveal Owner/Ops-only ও audited।</li>
              <li>• Dangerous plan/team action-এ typed confirmation ও audit আছে।</li>
              <li>• Demo password ও integration key rotation owner QA-তে যাচাই করতে হবে।</li>
              <li>• Leaked-password protection Supabase setting থেকে যাচাই করতে হবে।</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
