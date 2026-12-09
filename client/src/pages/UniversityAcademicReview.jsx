import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Loader2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../components/Toast';

export default function UniversityAcademicReview() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [notes, setNotes] = useState({});

  const loadQueue = useCallback(async () => {
    try {
      const response = await api.get('/api/universities/academic-passport/review-queue');
      setRecords(response.data.data || []);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Review queue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  const review = async (record, decision) => {
    setBusy(record.id);
    try {
      await api.post(`/api/universities/academic-passport/${record.id}/review`, {
        decision,
        reviewNotes: notes[record.id] || '',
      });
      setRecords((current) => current.filter((item) => item.id !== record.id));
      toast.success(decision === 'ACCEPTED' ? 'Institution accepted the record.' : 'Institution declined the record.');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Review action failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f6f6] px-5 pb-16 pt-24 text-[#202020]">
      <main className="mx-auto max-w-5xl space-y-8">
        <button onClick={() => navigate('/university-node')} className="inline-flex items-center gap-2 text-sm font-bold text-[#646464] hover:text-[#ea2804]">
          <ArrowLeft size={16} /> University dashboard
        </button>
        <header>
          <h1 className="text-4xl font-black tracking-tight">Academic Passport review queue</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#646464]">
            Only credentials matched to your approved university are shown. Accepting a record records your institution’s decision; issuer evidence remains unverified unless reviewed through a separate official process.
          </p>
        </header>
        {loading ? (
          <div className="flex items-center gap-3 rounded-2xl bg-white p-8 text-sm text-[#646464]"><Loader2 className="animate-spin" /> Loading queue…</div>
        ) : records.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#ccc] bg-white p-8 text-sm text-[#646464]">No credentials are waiting for your institution.</div>
        ) : records.map((record) => (
          <article key={record.id} className="space-y-4 rounded-2xl border border-[#e0e0e0] bg-white p-6">
            <div>
              <h2 className="text-xl font-black">{record.courseName}</h2>
              <p className="mt-1 text-sm text-[#646464]">{record.institutionName}{record.completionDate ? ` · ${record.completionDate}` : ''}</p>
            </div>
            <div className="grid gap-2 border-y border-[#eee] py-4 text-xs text-[#646464] sm:grid-cols-2">
              <p><strong className="text-[#202020]">Issuer evidence:</strong> {record.issuerEvidenceStatus.replaceAll('_', ' ')}</p>
              <p><strong className="text-[#202020]">Student identity:</strong> {record.identityMatchStatus.replaceAll('_', ' ')}</p>
              <p><strong className="text-[#202020]">Submission:</strong> {record.evidenceType.replaceAll('_', ' ')}</p>
              <p><strong className="text-[#202020]">PDF extraction:</strong> {record.extractionStatus.replaceAll('_', ' ')}</p>
            </div>
            {record.issuerUrl && (
              <p className="break-all text-xs text-[#646464]">Submitted issuer link (not independently verified): {record.issuerUrl}</p>
            )}
            {record.evidenceHash && <p className="break-all font-mono text-[10px] text-[#777]">Evidence file SHA-256: {record.evidenceHash}</p>}
            <label className="block text-xs font-bold text-[#646464]">
              Review note (optional)
              <textarea
                maxLength={500}
                value={notes[record.id] || ''}
                onChange={(event) => setNotes((current) => ({ ...current, [record.id]: event.target.value }))}
                className="mt-2 min-h-20 w-full rounded-xl border border-[#e0e0e0] bg-[#f6f6f6] p-3 text-sm text-[#202020] outline-none focus:border-[#ea2804]"
              />
            </label>
            <div className="flex gap-3">
              <button disabled={busy === record.id} onClick={() => review(record, 'ACCEPTED')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-xs font-bold text-white disabled:opacity-60">
                {busy === record.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Accept
              </button>
              <button disabled={busy === record.id} onClick={() => review(record, 'REJECTED')} className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-xs font-bold text-red-700 disabled:opacity-60">
                <X size={15} /> Decline
              </button>
            </div>
          </article>
        ))}
      </main>
    </div>
  );
}
