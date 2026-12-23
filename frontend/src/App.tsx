import { useState, useEffect, useRef } from 'react';
import { AlertCircle, Settings, LoaderCircle } from 'lucide-react';
import { formatChunk } from './core/engine';
import { importRepo, type Snapshot } from './core/github';
import { ImportReview, CoverageCard } from './components/ImportReview';
import type { FilePayload, ProcessedOutput } from './core/types';
import { SettingsModal } from './components/SettingsModal';
import { IdleScreen } from './components/IdleScreen';
import { SuccessScreen } from './components/SuccessScreen';
import { IgnoreWizardModal } from './components/IgnoreWizardModal';

// --- Main App Component ---
export default function App({ exampleUrl = '' }: { exampleUrl?: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error' | 'review'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [progressMessage, setProgressMessage] = useState('Processing project...');
  const [inputType, setInputType] = useState<'drop' | 'github'>('github');
  const [githubUrl, setGithubUrl] = useState(exampleUrl);
  const [isSmartMode, setIsSmartMode] = useState(!exampleUrl);
  const [isDragging, setIsDragging] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [customIgnorePatterns, setCustomIgnorePatterns] = useState('');
  const [processedData, setProcessedData] = useState<ProcessedOutput | null>(null);
  const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});
  const [copiedChunks, setCopiedChunks] = useState<boolean[]>([]);
  const [isRewindMode, setIsRewindMode] = useState(false);
  const [isIgnoreWizardOpen, setIsIgnoreWizardOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<FilePayload[]>([]);
  const [pendingProjectName, setPendingProjectName] = useState('');
  const nextChunkToCopyIndex = processedData ? copiedChunks.findIndex((copied) => !copied) : -1;
  const lastCopiedIndex =
    (nextChunkToCopyIndex === -1 ? copiedChunks.length : nextChunkToCopyIndex) - 1;

  const [review, setReview] = useState<Snapshot | null>(null);
  const [repeated, setRepeated] = useState(false);
  const request = useRef<AbortController | null>(null);
  const origin = useRef<{ revision: string; missing: string[] } | null>(null);
  const generation = useRef(0);
  const storage = globalThis.chrome?.storage?.session;

  const workerRef = useRef<Worker | null>(null);

  // Restore approved output only within this browser session.
  useEffect(() => {
    if (storage) {
      storage.get(['sessionData'], (result) => {
        if (result.sessionData && generation.current === 0) {
          setProcessedData(result.sessionData.processedData);
          setCopiedChunks(result.sessionData.copiedChunks);
          setStatus('success');
        }
      });
    }
  }, [storage]);

  useEffect(() => {
    workerRef.current = new Worker('/worker.js');

    workerRef.current.onerror = () => {
      setStatus('error');
      setErrorMessage('The file processor stopped. Reopen the extension and try again.');
    };
    workerRef.current.onmessage = (event) => {
      if (event.data.generation !== generation.current) return;
      const { type, payload } = event.data;
      if (type === 'SUCCESS') {
        const newCopiedChunks = new Array(payload.chunks.length).fill(false);
        setProcessedData(payload);
        setCopiedChunks(newCopiedChunks);
        setStatus('success');
        if (storage) {
          storage
            .set({ sessionData: { processedData: payload, copiedChunks: newCopiedChunks } })
            .catch(() => setErrorMessage('Session too large to save. Keep this panel open.'));
        }
      } else if (type === 'ERROR') {
        handleApiError(new Error(payload.message));
      } else if (type === 'PROGRESS') {
        setProgressMessage(payload);
      }
    };

    return () => {
      request.current?.abort();
      workerRef.current?.terminate();
    };
  }, [storage]);

  const copyToClipboard = (text: string) => {
    const ta = document.createElement('textarea');
    ta.style.position = 'absolute';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.value = text;
    ta.select();
    try {
      if (!document.execCommand('copy')) throw new Error('Copy unavailable');
    } catch {
      setErrorMessage('Copy failed. Select the text and copy it manually.');
      return false;
    } finally {
      ta.remove();
    }
    setErrorMessage('');
    return true;
  };

  const handleApiError = (error: unknown) => {
    setStatus('error');
    if (error instanceof Error && error.name === 'TimeoutError') {
      setErrorMessage('GitHub took too long to respond. Try again or use a local folder.');
    } else {
      setErrorMessage(
        error instanceof Error ? error.message : 'Check your connection and try again.',
      );
    }
  };

  const runProjectProcessing = (files: FilePayload[], projectName: string) => {
    if (files.length === 0) {
      handleApiError(
        new Error('The selected folder is empty or no readable files were found after filtering.'),
      );
      return;
    }

    // If smart mode is enabled, show the ignore wizard first
    if (isSmartMode) {
      setPendingFiles(files);
      setPendingProjectName(projectName);
      // Keep loading state active while wizard is open
      setProgressMessage('Analyzing project structure...');
      setIsIgnoreWizardOpen(true);
      return;
    }

    // Otherwise, proceed with the original workflow
    setStatus('loading');
    setProgressMessage('Processing project...');
    processWithIgnorePatterns(files, projectName, customIgnorePatterns);
  };

  const processWithIgnorePatterns = (
    files: FilePayload[],
    projectName: string,
    ignorePatterns: string,
  ) => {
    const gitignoreFile = files.find((file) => file.path === '.gitignore');
    const gitignoreContent = gitignoreFile ? gitignoreFile.content : '';

    // Parse ignore patterns properly - filter out comments and empty lines
    const parsedIgnorePatterns = ignorePatterns
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#'));

    // Post the job to the worker
    workerRef.current?.postMessage({
      files,
      projectName,
      customIgnorePatterns: parsedIgnorePatterns,
      gitignoreContent,
      generation: generation.current,
      origin: origin.current,
    });
  };

  const handleApplyIgnoreList = (ignoreList: string) => {
    if (pendingFiles.length > 0 && pendingProjectName) {
      setStatus('loading');
      setProgressMessage('Processing project with custom ignore list...');
      setIsIgnoreWizardOpen(false);
      processWithIgnorePatterns(
        pendingFiles,
        pendingProjectName,
        [customIgnorePatterns, ignoreList].join('\n'),
      );
      setPendingFiles([]);
    }
  };

  const handleCancelIgnoreWizard = () => {
    origin.current = null;
    // Reset the app state when wizard is cancelled
    setStatus('idle');
    setPendingFiles([]);
    setPendingProjectName('');
    setIsIgnoreWizardOpen(false);
    setErrorMessage('');
    setProgressMessage('Processing project...');
  };

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const dropId = ++generation.current;
    origin.current = null;
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setStatus('loading');
    setProgressMessage('Reading dropped folder...');
    setErrorMessage('');
    setProcessedData(null);

    try {
      const items = e.dataTransfer.items;
      if (!items || items.length !== 1) throw new Error('No folder was dropped.');

      const rootEntry = items[0].webkitGetAsEntry();
      if (!rootEntry || !rootEntry.isDirectory)
        throw new Error('Please drop a single folder, not files.');

      const projectName = rootEntry.name;

      const getAllFileEntries = async (dataTransferItemList: DataTransferItemList) => {
        const fileEntries: FileSystemFileEntry[] = [];
        const queue: FileSystemEntry[] = [];

        for (let i = 0; i < dataTransferItemList.length; i++) {
          const entry = dataTransferItemList[i].webkitGetAsEntry();
          if (entry) queue.push(entry);
        }

        let filesProcessed = 0;
        while (queue.length > 0) {
          const entry = queue.shift();
          if (entry?.isFile) {
            fileEntries.push(entry as FileSystemFileEntry);
          } else if (entry?.isDirectory) {
            const reader = (entry as FileSystemDirectoryEntry).createReader();
            if (
              ['.git', 'node_modules', '.venv', 'dist', 'build'].includes(entry.name) &&
              entry !== rootEntry
            )
              continue;
            while (true) {
              if (dropId !== generation.current) return [];
              const entries = await new Promise<FileSystemEntry[]>((resolve, reject) =>
                reader.readEntries(resolve, reject),
              );
              if (!entries.length) break;
              queue.push(...entries);
              if (fileEntries.length + queue.length > 5000)
                throw new Error('Choose a smaller folder (up to 5,000 entries).');
            }
          }
          filesProcessed++;
          if (filesProcessed % 20 === 0) {
            setProgressMessage(`Finding files... (${filesProcessed})`);
          }
        }
        return fileEntries;
      };

      const fileEntries = await getAllFileEntries(items);
      if (dropId !== generation.current) return;
      let bytes = 0;

      setProgressMessage(`Found ${fileEntries.length} files. Reading contents...`);

      const filePromises = fileEntries.map(
        (entry) =>
          new Promise<FilePayload>((resolve, reject) => {
            entry.file(
              (file) => {
                const reader = new FileReader();
                reader.onload = () => {
                  const path = entry.fullPath.slice(projectName.length + 2);
                  if (typeof reader.result === 'string') {
                    resolve({ path, content: reader.result });
                  } else {
                    // Resolve with empty content for non-text files to avoid errors
                    resolve({ path, content: '' });
                  }
                };
                reader.onerror = () => reject(new Error(`Failed to read file: ${entry.fullPath}`));
                bytes += file.size;
                if (file.size <= 2 * 1024 * 1024 && bytes <= 16 * 1024 * 1024) {
                  reader.readAsText(file);
                } else {
                  reject(new Error('Choose a smaller folder (2 MiB per file, 16 MiB total).'));
                }
              },
              (err) => reject(err),
            );
          }),
      );

      const results = await Promise.allSettled(filePromises);

      if (dropId !== generation.current) return;
      const successfulFiles: FilePayload[] = [];
      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          successfulFiles.push(result.value);
        } else if (result.status === 'rejected') {
          throw new Error(
            result.reason?.message || 'A local file could not be read. Check the folder and retry.',
          );
        }
      });

      if (successfulFiles.length > 0) {
        runProjectProcessing(successfulFiles, projectName);
      } else {
        throw new Error('No readable text files were found in the dropped folder.');
      }
    } catch (error) {
      if (dropId === generation.current) handleApiError(error);
    }
  };

  const acceptSnapshot = (snapshot: Snapshot) => {
    origin.current = { revision: snapshot.revision, missing: snapshot.missing };
    setReview(null);
    runProjectProcessing(snapshot.files, snapshot.repo.split('/')[1]);
  };

  const handleProcessGithub = async (previous?: Snapshot) => {
    generation.current++;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!previous) origin.current = null;
    setProgressMessage(previous ? 'Retrying missing files…' : 'Loading a snapshot from GitHub…');
    setStatus('loading');
    setErrorMessage('');
    setProcessedData(null);
    try {
      const snapshot = await importRepo(githubUrl, controller.signal, previous);
      if (controller.signal.aborted) return;
      if (snapshot.missing.length) {
        setReview(snapshot);
        setRepeated(Boolean(previous));
        setStatus('review');
      } else acceptSnapshot(snapshot);
    } catch (error) {
      if (!controller.signal.aborted) handleApiError(error);
    }
  };

  const handleReset = () => {
    generation.current++;
    request.current?.abort();
    origin.current = null;
    setIsIgnoreWizardOpen(false);
    setPendingFiles([]);
    setReview(null);
    setRepeated(false);
    setIsRewindMode(false);
    setStatus('idle');
    setProcessedData(null);
    setErrorMessage('');
    setGithubUrl(exampleUrl);
    setCopiedChunks([]);
    setCopiedStates({});
    if (storage) {
      storage.remove('sessionData');
    }
  };

  const handleCopy = (textToCopy: string, key: string) => {
    if (!textToCopy) return;
    if (!copyToClipboard(textToCopy)) return;
    setCopiedStates((prev) => ({ ...prev, [key]: true }));
    setTimeout(() => setCopiedStates((prev) => ({ ...prev, [key]: false })), 2000);
  };

  const handleCopyFullPrompt = () => {
    if (!processedData || processedData.isChunked) return;
    handleCopy(getChunkContent(0), 'fullPrompt');
  };

  const getChunkContent = (index: number): string => {
    if (!processedData || !processedData.chunks[index]) return '';
    return formatChunk(processedData.chunks[index]);
  };

  const handleCopyNextChunk = () => {
    if (nextChunkToCopyIndex === -1) return;
    if (!copyToClipboard(getChunkContent(nextChunkToCopyIndex))) return;
    const newCopied = [...copiedChunks];
    newCopied[nextChunkToCopyIndex] = true;
    setCopiedChunks(newCopied);
    setIsRewindMode(false);
    if (storage) {
      storage
        .set({ sessionData: { processedData, copiedChunks: newCopied } })
        .catch(() => setErrorMessage('Progress could not be saved. Keep this panel open.'));
    }
  };

  const handleCopyPreviousChunk = () => {
    if (lastCopiedIndex < 0) return;
    if (!copyToClipboard(getChunkContent(lastCopiedIndex))) return;
    setIsRewindMode(false);
  };

  const handleResetCopy = () => {
    if (!processedData) return;
    const newCopied = new Array(processedData.chunks.length).fill(false);
    setCopiedChunks(newCopied);
    setIsRewindMode(false);
    if (storage) {
      storage
        .set({ sessionData: { processedData, copiedChunks: newCopied } })
        .catch(() => setErrorMessage('Progress could not be saved. Keep this panel open.'));
    }
  };

  const renderContent = () => {
    switch (status) {
      case 'review':
        return (
          review && (
            <ImportReview
              snapshot={review}
              repeated={repeated}
              retry={() => handleProcessGithub(review)}
              proceed={() => acceptSnapshot(review)}
            />
          )
        );
      case 'loading':
        return (
          <div className="flex-grow flex flex-col items-center justify-center p-4 text-center">
            <LoaderCircle size={40} className="text-purple-400 animate-spin mb-4" />
            <p className="font-semibold text-slate-300">{progressMessage}</p>
            <p className="text-sm text-slate-400">Choose Start Over to cancel.</p>
          </div>
        );
      case 'error':
        return (
          <div className="flex-grow flex flex-col items-center justify-center p-4 text-center">
            <AlertCircle size={40} className="text-red-500 mb-4" />
            <p className="font-semibold text-red-400">Import stopped</p>
            <p className="text-sm text-slate-400 mb-4">{errorMessage}</p>
            <button
              onClick={() => (inputType === 'github' ? handleProcessGithub() : handleReset())}
              className="bg-purple-600 hover:bg-purple-500 text-white font-semibold py-2 px-5 rounded-lg transition-all"
            >
              {inputType === 'github' ? 'Try Again' : 'Choose another folder'}
            </button>
          </div>
        );
      case 'success':
        if (processedData) {
          return (
            <>
              {processedData.coverage && <CoverageCard report={processedData.coverage} />}
              {errorMessage && (
                <p role="alert" className="text-sm text-amber-200">
                  {errorMessage}
                </p>
              )}
              <SuccessScreen
                processedData={processedData}
                copiedStates={copiedStates}
                copiedChunks={copiedChunks}
                isRewindMode={isRewindMode}
                nextChunkToCopyIndex={nextChunkToCopyIndex}
                lastCopiedIndex={lastCopiedIndex}
                handleCopy={handleCopy}
                handleCopyFullPrompt={handleCopyFullPrompt}
                handleCopyNextChunk={handleCopyNextChunk}
                handleCopyPreviousChunk={handleCopyPreviousChunk}
                handleResetCopy={handleResetCopy}
                setIsRewindMode={setIsRewindMode}
                getChunkContent={getChunkContent}
              />
            </>
          );
        }
        return null;
      case 'idle':
      default:
        return (
          <IdleScreen
            inputType={inputType}
            setInputType={setInputType}
            githubUrl={githubUrl}
            setGithubUrl={setGithubUrl}
            handleProcessGithub={() => handleProcessGithub()}
            handleFileDrop={handleFileDrop}
            isDragging={isDragging}
            setIsDragging={setIsDragging}
            isSmartMode={isSmartMode}
          />
        );
    }
  };

  return (
    <div className="w-full h-screen bg-[#0d1221] text-slate-200 font-sans flex flex-col p-4 relative overflow-hidden">
      <div
        inert={isIgnoreWizardOpen || isSettingsOpen}
        className="z-10 w-full min-h-0 h-full mx-auto flex flex-col"
      >
        <header className="brand">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="30"
            height="30"
            aria-hidden="true"
            viewBox="0 0 128 128"
          >
            <rect
              x="2"
              y="2"
              width="124"
              height="124"
              rx="32"
              fill="#6842cf"
              stroke="#967afa"
              strokeWidth="3"
            />
            <path
              d="M92 36H51a14 14 0 0 0 0 28h26a14 14 0 0 1 0 28H36"
              fill="none"
              stroke="white"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <circle cx="92" cy="36" r="10" fill="#86f4ce" />
            <circle cx="36" cy="92" r="10" fill="#86f4ce" />
          </svg>
          <h1>SourceFlow</h1>
          <span className="version">v2.0</span>
        </header>
        <div
          key={status}
          className="flex-grow flex flex-col space-y-4 overflow-y-auto pr-1 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-700"
        >
          {renderContent()}
        </div>
        <footer className="flex-shrink-0 mt-2 pt-2 border-t border-slate-800 flex justify-between items-center">
          <button
            aria-label="Settings"
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center p-2 text-slate-300 hover:text-white transition-colors"
          >
            <Settings size={17} />
            <span className="ml-2 text-sm">Settings</span>
          </button>
          {status !== 'idle' && (
            <button
              onClick={handleReset}
              className="text-slate-300 hover:text-white font-semibold text-sm transition-colors"
            >
              Start Over
            </button>
          )}
        </footer>
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        customIgnorePatterns={customIgnorePatterns}
        setCustomIgnorePatterns={setCustomIgnorePatterns}
        isSmartMode={isSmartMode}
        setIsSmartMode={setIsSmartMode}
      />

      <IgnoreWizardModal
        key={generation.current}
        isOpen={isIgnoreWizardOpen}
        onClose={handleCancelIgnoreWizard}
        files={pendingFiles}
        projectName={pendingProjectName}
        onApplyIgnoreList={handleApplyIgnoreList}
      />
    </div>
  );
}
