import { AlertTriangle, CheckCircle2, RotateCw, ArrowRight } from 'lucide-react';
import type { Snapshot } from '../core/github';
import type { Coverage } from '../core/types';

function Paths({ paths, title }: { paths: string[]; title: string }) {
  if (!paths.length) return null;
  return (
    <details className="mt-3 text-sm" open={title === 'Missing files'}>
      <summary className="cursor-pointer font-medium">
        {title} ({paths.length})
      </summary>
      <ul className="file-list">
        {paths.map((path) => (
          <li key={path} className="break-all">
            {path}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function ImportReview({
  snapshot,
  retry,
  proceed,
  repeated,
}: {
  snapshot: Snapshot;
  retry: () => void;
  proceed: () => void;
  repeated: boolean;
}) {
  const n = snapshot.missing.length;
  const loaded = snapshot.files.length;
  const missingRules = snapshot.missing.includes('.gitignore');
  return (
    <section className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-300">
        <span className="truncate">{snapshot.repo}</span>
        <code className="ml-auto">{snapshot.revision.slice(0, 7)}</code>
      </div>
      <div role="alert" className="rounded-xl bg-amber-400/10 p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-amber-200">
          <AlertTriangle size={19} />
          {n} {n === 1 ? 'file' : 'files'} {repeated ? 'still missing' : 'failed to load'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          Loaded {loaded} of {loaded + n} files.{' '}
          {missingRules
            ? 'Retry to load .gitignore before sharing code. Your exclusion rules are unavailable.'
            : 'Retry to include the missing code, or continue if it’s unrelated to your question.'}
        </p>
      </div>
      <div className="space-y-2">
        <div className="h-1.5 rounded-full bg-amber-300/60 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-emerald-300"
            style={{ width: (100 * loaded) / (loaded + n) + '%' }}
          />
        </div>
        <div className="flex justify-between text-xs font-medium tabular-nums">
          <span className="text-emerald-200">{loaded} loaded</span>
          <span className="text-amber-200">{n} missing</span>
        </div>
        <Paths title="Missing files" paths={snapshot.missing} />
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium">Loaded files ({loaded})</summary>
          <ul className="file-list">
            {snapshot.files.map((file) => (
              <li key={file.path}>{file.path}</li>
            ))}
          </ul>
        </details>
      </div>
      <div className="grid gap-2">
        <button
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 text-sm font-semibold text-white hover:bg-violet-700"
          onClick={retry}
        >
          <RotateCw size={16} />
          Retry missing files
        </button>
        {!missingRules && (
          <button
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-600 px-3 text-sm text-slate-100 hover:bg-slate-800"
            onClick={proceed}
          >
            Continue with partial context
            <ArrowRight size={16} />
          </button>
        )}
      </div>
      <p className="text-xs leading-5 text-slate-400">
        Retry keeps the files already loaded and checks the same commit.
      </p>
    </section>
  );
}

export function CoverageCard({ report }: { report: Coverage }) {
  const partial = report.missing.length > 0;
  return (
    <section className="rounded-xl border border-slate-700 bg-slate-900/90 p-3 text-sm">
      <div role="status" className="flex items-center gap-2 font-semibold">
        {partial ? (
          <>
            <AlertTriangle size={17} className="text-amber-300" />
            Partial context
          </>
        ) : (
          <>
            <CheckCircle2 size={17} className="text-emerald-300" />
            Import reviewed
          </>
        )}
        {report.revision && (
          <code className="ml-auto text-xs font-normal text-slate-400">
            {report.revision.slice(0, 7)}
          </code>
        )}
      </div>
      <p className="mt-2 text-slate-300">
        {report.included} included · {report.excluded.length} excluded · {report.missing.length}{' '}
        missing
      </p>
      <Paths title="Missing files" paths={report.missing} />
      <Paths title="Excluded by filters" paths={report.excluded} />
    </section>
  );
}
