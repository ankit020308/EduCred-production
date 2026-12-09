import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, FileText, GraduationCap, Loader2, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../components/Toast';

const INPUT = 'w-full rounded-xl border border-[#e0e0e0] bg-[#f6f6f6] px-4 py-3 text-sm text-[#202020] outline-none focus:border-[#ea2804]';

function Status({ label, value }) {
  const text = value === 'ACCEPTED'
    ? 'Accepted by institution'
    : value === 'REJECTED'
      ? 'Not accepted by institution'
      : value === 'PENDING'
        ? 'Awaiting institution review'
        : value === 'NOT_REQUESTED'
          ? 'No institution review requested'
          : value === 'LINK_SUBMITTED_UNVERIFIED'
            ? 'Issuer link submitted — unverified'
            : value === 'DOCUMENT_SUBMITTED_UNVERIFIED'
              ? 'Document submitted — unverified'
              : 'No issuer evidence submitted';
  return (
    <p className="text-xs text-[#646464]">
      <span className="font-bold text-[#202020]">{label}:</span> {text}
    </p>
  );
}

export default function AcademicPassport() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [records, setRecords] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ courseName: '', institutionName: '', completionDate: '', issuerUrl: '' });
  const [evidence, setEvidence] = useState(null);

  const loadPassport = useCallback(async () => {
    try {
      const [passport, schools] = await Promise.all([
        api.get('/api/student/academic-passport'),
        api.get('/api/universities/public'),
      ]);
      setRecords(passport.data.data || []);
      setInstitutions(schools.data || []);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Academic Passport could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadPassport(); }, [loadPassport]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value));
    if (evidence) data.append('evidence', evidence);

    try {
      await api.post('/api/student/academic-passport', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm({ courseName: '', institutionName: '', completionDate: '', issuerUrl: '' });
      setEvidence(null);
      event.target.reset();
      toast.success('Credential added to your Academic Passport.');
      await loadPassport();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Credential submission failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f6f6] px-5 pb-16 pt-24 text-[#202020]">
      <main className="mx-auto max-w-5xl space-y-8">
        <button onClick={() => navigate('/student-portal')} className="inline-flex items-center gap-2 text-sm font-bold text-[#646464] hover:text-[#ea2804]">
          <ArrowLeft size={16} /> Student portal
        </button>
        <header>
          <div className="mb-3 inline-flex items-center gap-2 text-[#ea2804]">
            <GraduationCap size={22} />
            <span className="text-xs font-black uppercase tracking-widest">Academic Passport</span>
          </div>
          <h1 className="text-4xl font-black tracking-tight">Your learning credentials</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#646464]">
            Add course and school credentials using a text-based PDF or manual details. Uploaded files are processed for labeled fields and a file hash, then deleted; file contents are not retained.
          </p>
        </header>

        <form onSubmit={submit} className="grid gap-4 rounded-3xl border border-[#e0e0e0] bg-white p-6 md:grid-cols-2">
          <label className="space-y-2 text-xs font-bold">
            Course or credential name *
            <input className={INPUT} required maxLength={200} value={form.courseName} onChange={(e) => setForm({ ...form, courseName: e.target.value })} />
          </label>
          <label className="space-y-2 text-xs font-bold">
            School or institution *
            <input className={INPUT} required maxLength={200} list="approved-institutions" value={form.institutionName} onChange={(e) => setForm({ ...form, institutionName: e.target.value })} />
            <datalist id="approved-institutions">
              {institutions.map((institution) => <option key={institution.id} value={institution.name} />)}
            </datalist>
          </label>
          <label className="space-y-2 text-xs font-bold">
            Completion date
            <input className={INPUT} type="date" value={form.completionDate} onChange={(e) => setForm({ ...form, completionDate: e.target.value })} />
          </label>
          <label className="space-y-2 text-xs font-bold">
            Official issuer credential link (optional)
            <input className={INPUT} type="url" maxLength={2048} placeholder="https://www.coursera.org/..." value={form.issuerUrl} onChange={(e) => setForm({ ...form, issuerUrl: e.target.value })} />
            <span className="block font-normal text-[#777]">Accepted domains are configurable. Links are not visited or independently verified.</span>
          </label>
          <label className="space-y-2 text-xs font-bold md:col-span-2">
            PDF evidence (optional, max 10 MB)
            <input className={INPUT} type="file" accept="application/pdf,.pdf" onChange={(e) => setEvidence(e.target.files?.[0] || null)} />
            <span className="block font-normal text-[#777]">PDF text extraction is best-effort. Scanned PDFs require manual entry; images and raw document text are not retained.</span>
          </label>
          <button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ea2804] px-5 py-3 text-xs font-black uppercase tracking-widest text-white disabled:opacity-60 md:col-span-2">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            Add credential
          </button>
        </form>

        <section className="space-y-4">
          <h2 className="text-2xl font-black">Passport records</h2>
          {loading ? (
            <div className="flex items-center gap-3 rounded-2xl bg-white p-8 text-sm text-[#646464]"><Loader2 className="animate-spin" /> Loading records…</div>
          ) : records.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#ccc] bg-white p-8 text-sm text-[#646464]">No academic credentials submitted yet.</div>
          ) : records.map((record) => (
            <article key={record.id} className="space-y-4 rounded-2xl border border-[#e0e0e0] bg-white p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row">
                <div>
                  <h3 className="text-lg font-black">{record.courseName}</h3>
                  <p className="mt-1 text-sm text-[#646464]">{record.institutionName}{record.completionDate ? ` · ${record.completionDate}` : ''}</p>
                </div>
                <span className="inline-flex h-fit items-center gap-2 rounded-full bg-[#f6f6f6] px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#646464]">
                  <FileText size={13} /> {record.evidenceType.replaceAll('_', ' ')}
                </span>
              </div>
              <div className="grid gap-2 border-t border-[#eee] pt-4 sm:grid-cols-2">
                <Status label="Issuer evidence" value={record.issuerEvidenceStatus} />
                <Status label="University acceptance" value={record.universityAcceptanceStatus} />
              </div>
              {record.issuerUrl && (
                <p className="break-all text-xs text-[#646464]">Submitted link: {record.issuerUrl}</p>
              )}
              {record.reviewNotes && (
                <p className="rounded-xl bg-[#f6f6f6] p-3 text-xs text-[#646464]">Institution review note: {record.reviewNotes}</p>
              )}
            </article>
          ))}
        </section>
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
          An accepted record means the listed institution accepted it for its review queue. It does not certify that an external issuer link or document was independently verified. These records are not published on-chain.
        </p>
      </main>
    </div>
  );
}
