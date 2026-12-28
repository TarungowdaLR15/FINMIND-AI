import { useEffect, useState } from 'react';
import { FileUp, MessageSquare, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { UploadedDocItem } from '../shared/types.ts';
import { EmptyState, ErrorBanner, formatTimestamp, Panel, SectionHeader } from './UiPrimitives.tsx';

export function DocumentsView({
  onAskAboutDoc,
}: {
  onAskAboutDoc: (docId: number) => void;
}) {
  const [docs, setDocs] = useState<UploadedDocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('quarterly_result');
  const [fileName, setFileName] = useState('filing-excerpt.txt');
  const [extractedText, setExtractedText] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/documents');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load documents.');
      setDocs(json.documents || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError('Please select a text-based file under 1 MB.');
      return;
    }
    setFileName(file.name);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setExtractedText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || extractedText.trim().length < 20) {
      setError('Please provide a title and at least 20 characters of document text.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await authFetch('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          docType,
          fileName: fileName.trim() || 'document.txt',
          extractedText: extractedText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Document analysis failed.');
      setTitle('');
      setExtractedText('');
      setDocs((prev) => [json.document, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/documents/${id}`, { method: 'DELETE' });
    setDocs((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Financial Document Intelligence"
        subtitle="Upload text-based financial reports, factsheets, or quarterly result excerpts (.txt, .md, .csv) to extract cited metrics stored privately in your account."
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <Panel className="p-6">
        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Report title (e.g. TCS Q4 FY26 Release)"
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF] sm:col-span-2"
            />
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-2 text-sm text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
            >
              <option value="quarterly_result">Quarterly Result</option>
              <option value="annual_report">Annual Report</option>
              <option value="investor_presentation">Investor Presentation</option>
              <option value="financial_statement">Financial Statement</option>
              <option value="factsheet">Mutual Fund Factsheet</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#26364C] bg-[#162338] px-3.5 py-2 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] cursor-pointer">
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load .txt / .md / .csv file</span>
              <input
                type="file"
                accept=".txt,.md,.csv,.json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <span className="text-xs text-[#91A2B9]">
              Selected: {fileName} ({extractedText.length} chars)
            </span>
          </div>

          <textarea
            required
            rows={6}
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            placeholder="Or paste an excerpt from an earnings release, balance sheet note, or mutual fund factsheet..."
            className="w-full rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={analyzing}
              className="rounded-lg bg-[#35BFFF] px-5 py-2.5 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer"
            >
              {analyzing ? 'Extracting & Summarizing...' : 'Analyze & Store Document'}
            </button>
          </div>
        </form>
      </Panel>

      {loading ? (
        <div className="h-36 animate-pulse rounded-xl border border-[#26364C] bg-[#101A2A]" />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No documents analyzed yet"
          description="Uploaded reports are scoped strictly to your user account and can be queried inside the AI Research Assistant."
        />
      ) : (
        <div className="space-y-4">
          {docs.map((doc) => (
            <Panel key={doc.id} className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#26364C]/70 pb-4">
                <div>
                  <p className="text-xs text-[#91A2B9]">
                    {doc.docType.replace('_', ' ')} · {doc.fileName} · {formatTimestamp(doc.createdAt)}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#EDF4FF]">
                    {doc.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAskAboutDoc(doc.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#26364C] bg-[#162338] px-3 py-1.5 text-xs font-medium text-[#EDF4FF] hover:bg-[#1E2F49] cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ask AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.id)}
                    aria-label={`Delete ${doc.title}`}
                    className="rounded-lg border border-[#26364C] p-1.5 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#CBD7E6]">{doc.summary}</p>

              {doc.keyMetrics?.length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#26364C] text-[#91A2B9]">
                        <th className="py-2 pr-4 font-medium">Metric / Finding</th>
                        <th className="py-2 pr-4 font-medium">Reported Value</th>
                        <th className="py-2 font-medium">Source Excerpt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#26364C]/50">
                      {doc.keyMetrics.map((m, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 pr-4 font-medium text-[#EDF4FF]">{m.label}</td>
                          <td className="py-2.5 pr-4 font-num text-[#35BFFF]">{m.value}</td>
                          <td className="py-2.5 text-[#91A2B9]">{m.citation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
