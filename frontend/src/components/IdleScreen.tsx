import { UploadCloud, Github } from 'lucide-react';
import { useCallback } from 'react';

interface IdleScreenProps {
  inputType: 'drop' | 'github';
  setInputType: (type: 'drop' | 'github') => void;
  githubUrl: string;
  setGithubUrl: (url: string) => void;
  handleProcessGithub: () => void;
  handleFileDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  isDragging: boolean;
  setIsDragging: (isDragging: boolean) => void;
  isSmartMode: boolean;
}

export function IdleScreen({
  inputType,
  setInputType,
  githubUrl,
  setGithubUrl,
  handleProcessGithub,
  handleFileDrop,
  isDragging,
  setIsDragging,
  isSmartMode,
}: IdleScreenProps) {
  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    },
    [setIsDragging],
  );

  const handleDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
    },
    [setIsDragging],
  );

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-white">Prepare a code prompt</h2>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          Choose a project, check the files and copy the code you want to share.
        </p>
      </div>
      <div
        className="grid grid-cols-2 rounded-lg border border-slate-700 p-1 gap-1"
        aria-label="Import source"
        role="group"
      >
        <button
          className="source-tab"
          aria-pressed={inputType === 'github'}
          onClick={() => setInputType('github')}
        >
          GitHub Repo
        </button>
        <button
          className="source-tab"
          aria-pressed={inputType === 'drop'}
          onClick={() => setInputType('drop')}
        >
          Local folder
        </button>
      </div>

      {inputType === 'drop' ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleFileDrop}
          className={
            'flex flex-col items-center justify-center p-8 border border-dashed rounded-xl gap-4 ' +
            (isDragging ? 'border-purple-400 bg-purple-900/30' : 'border-slate-600')
          }
        >
          <UploadCloud size={28} className="text-purple-300" />
          <p className="text-slate-200 text-center text-sm font-semibold">
            Drop one project folder here
          </p>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (githubUrl.trim()) handleProcessGithub();
          }}
        >
          <label htmlFor="repo" className="block text-sm font-semibold">
            Public repository URL
          </label>
          <input
            id="repo"
            aria-label="GitHub repository"
            type="text"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="https://github.com/owner/repo"
            className="w-full text-sm bg-slate-950/60 text-white placeholder-slate-400 rounded-lg px-3 py-3 border border-slate-600"
          />
          <button
            disabled={!githubUrl.trim()}
            className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold py-3 rounded-lg text-sm disabled:bg-slate-800 disabled:text-slate-400"
          >
            <Github size={17} /> Process Repository
          </button>
        </form>
      )}
      <div className="border-t border-slate-700 pt-4 text-sm leading-6 text-slate-300">
        <div className="flex justify-between items-center text-white font-medium">
          Smart Mode{' '}
          <span className="font-mono text-xs text-purple-300">{isSmartMode ? 'ON' : 'OFF'}</span>
        </div>
        <p className="mt-1">
          {isSmartMode
            ? 'Review file exclusions before you copy. You can ask your own AI assistant for suggestions.'
            : 'Default filters and your custom exclusions apply automatically.'}
        </p>
      </div>
      <p className="text-xs leading-5 text-slate-400">
        {inputType === 'github'
          ? 'Public files come from GitHub. '
          : 'Folder contents stay in this browser. '}
        SourceFlow never sends code to an AI service. Check for secrets before sharing.
      </p>
    </section>
  );
}
