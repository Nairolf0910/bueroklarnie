import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, UserPlus, UserRoundMinus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
}

export function AdminTeam() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState<TeamMember[]>([]);
  const [candidates, setCandidates] = useState<TeamMember[]>([]);
  const [ownerIds, setOwnerIds] = useState<string[]>([]);
  const [workspaceName, setWorkspaceName] = useState('BüroKlarNie');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadTeam = useCallback(async () => {
    setLoading(true);
    const [{ data: workspace }, { data: adminData, error: adminError }, { data: candidateData, error: candidateError }] = await Promise.all([
      supabase.from('workspaces').select('id, name').eq('slug', 'bueroklarnie').maybeSingle(),
      supabase.from('profiles').select('id, full_name, email, role, created_at').eq('role', 'admin').order('created_at'),
      supabase.from('profiles').select('id, full_name, email, role, created_at').in('role', ['client', 'user']).order('full_name'),
    ]);
    const { data: memberships } = workspace
      ? await supabase.from('workspace_members').select('user_id, role').eq('workspace_id', workspace.id)
      : { data: [] };
    setWorkspaceName(workspace?.name || 'BüroKlarNie');
    setAdmins(adminData || []);
    setCandidates(candidateData || []);
    setOwnerIds((memberships || []).filter((membership) => membership.role === 'owner').map((membership) => membership.user_id));
    setMessage(adminError?.message || candidateError?.message || '');
    setLoading(false);
  }, []);

  useEffect(() => { void loadTeam(); }, [loadTeam]);

  const changeRole = async (member: TeamMember, role: 'admin' | 'user') => {
    if (member.id === user?.id) {
      setMessage('Das eigene Konto kann hier nicht verändert werden.');
      return;
    }
    if (role === 'user' && ownerIds.includes(member.id)) {
      setMessage('Das Owner-Konto kann nicht entfernt werden. Übertrage zuerst die Owner-Rolle.');
      return;
    }
    if (role === 'user' && admins.length <= 1) {
      setMessage('Mindestens ein Administrator muss im Büro verbleiben.');
      return;
    }
    const action = role === 'admin'
      ? `${member.full_name || member.email} als Admin zum Büro hinzufügen?`
      : `${member.full_name || member.email} den Adminzugang entziehen? Das Konto bleibt als Kunde bestehen.`;
    if (!window.confirm(action)) return;

    setSavingId(member.id);
    setMessage('');
    const { error } = await supabase.from('profiles').update({ role }).eq('id', member.id);
    if (error) setMessage(`Änderung fehlgeschlagen: ${error.message}`);
    else {
      setMessage(role === 'admin' ? 'Admin wurde zum gemeinsamen Büro hinzugefügt.' : 'Adminzugang wurde entzogen.');
      await loadTeam();
    }
    setSavingId(null);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-petrol-700">Gemeinsamer Mandant</p>
        <h1 className="text-2xl font-bold text-dark-blue-900 mt-1">Büro-Team</h1>
        <p className="text-anthracite-600 mt-2">{workspaceName} – alle Team-Admins arbeiten mit denselben Kunden, Aufträgen und Dateien.</p>
      </header>
      {message && <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{message}</div>}
      {loading ? (
        <div className="flex items-center justify-center p-12"><Loader2 className="w-7 h-7 animate-spin text-petrol-600" /></div>
      ) : (
        <>
          <section className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
            <div className="p-5 border-b border-anthracite-100 flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-petrol-600" />
              <div><h2 className="font-semibold text-dark-blue-900">Administratoren ({admins.length})</h2><p className="text-sm text-anthracite-500">Gemeinsamer Zugriff im selben Büro-Mandanten.</p></div>
            </div>
            <div className="divide-y divide-anthracite-100">
              {admins.map((admin) => (
                <div key={admin.id} className="p-4 flex items-center justify-between gap-4">
                  <div><p className="font-medium text-dark-blue-900">{admin.full_name || 'Ohne Namen'} {admin.id === user?.id && <span className="text-xs text-petrol-700">(Sie)</span>}</p><p className="text-sm text-anthracite-500">{admin.email}</p></div>
                  {admin.id !== user?.id && !ownerIds.includes(admin.id) && admins.length > 1 && <button type="button" disabled={savingId === admin.id} onClick={() => void changeRole(admin, 'user')} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"><UserRoundMinus className="w-4 h-4" />Adminzugang entfernen</button>}
                </div>
              ))}
            </div>
          </section>
          <section className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
            <div className="p-5 border-b border-anthracite-100 flex items-center gap-3">
              <UserPlus className="w-5 h-5 text-petrol-600" />
              <div><h2 className="font-semibold text-dark-blue-900">Bestehendes Konto zum Team hinzufügen</h2><p className="text-sm text-anthracite-500">Das Teammitglied muss sich zuvor registriert haben.</p></div>
            </div>
            {candidates.length === 0 ? <p className="p-5 text-sm text-anthracite-500">Keine weiteren Konten verfügbar.</p> : (
              <div className="divide-y divide-anthracite-100">
                {candidates.map((candidate) => (
                  <div key={candidate.id} className="p-4 flex items-center justify-between gap-4">
                    <div><p className="font-medium text-dark-blue-900">{candidate.full_name || 'Ohne Namen'}</p><p className="text-sm text-anthracite-500">{candidate.email}</p></div>
                    <button type="button" disabled={savingId === candidate.id} onClick={() => void changeRole(candidate, 'admin')} className="inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-3 py-2 text-sm text-white hover:bg-petrol-700 disabled:opacity-50"><UserPlus className="w-4 h-4" />Als Admin hinzufügen</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
