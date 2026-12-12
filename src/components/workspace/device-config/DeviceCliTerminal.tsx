import { HelpCircle, RotateCcw, Terminal } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  completeCliInput,
  executeCliCommand,
  formatCliPrompt,
  getModeLabel,
} from '../../../features/cli';
import { getDeviceModelById } from '../../../features/devices';
import {
  createInitialCliSession,
  useCliStore,
  useProjectsStore,
  useSimulationStore,
} from '../../../store';
import type { Device } from '../../../types';
import { cn } from '../../../utilities';

interface DeviceCliTerminalProps {
  device: Device;
  compact?: boolean;
  className?: string;
  autoFocus?: boolean;
}

export function DeviceCliTerminal({
  device,
  compact = false,
  className,
  autoFocus = false,
}: DeviceCliTerminalProps) {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const applyDeviceSnapshotUpdate = useProjectsStore(
    (state) => state.applyDeviceSnapshotUpdate,
  );
  const simulationNetworkState = useSimulationStore((state) => state.networkState);
  const ingestSimulationResult = useSimulationStore(
    (state) => state.ingestSimulationResult,
  );

  const storedSession = useCliStore((state) => state.sessionsByDeviceId[device.id]);
  const appendExecution = useCliStore((state) => state.appendExecution);
  const clearSession = useCliStore((state) => state.clearSession);

  const session = storedSession ?? createInitialCliSession(device.hostname);

  const [inputValue, setInputValue] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [completionHints, setCompletionHints] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const allDevices = activeProject?.devices ?? [device];
  const allConnections = activeProject?.connections ?? [];
  const model = getDeviceModelById(device.modelId);
  const activeInterface = device.interfaces.find(
    (iface) => iface.id === session.activeInterfaceId,
  );
  const prompt = formatCliPrompt(device.hostname, session.mode, activeInterface);

  useEffect(() => {
    setInputValue('');
    setHistoryIndex(-1);
    setCompletionHints([]);
  }, [device.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [session.lines.length, device.id]);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus, device.id]);

  const runCommand = (rawCommand: string) => {
    const result = executeCliCommand(rawCommand, {
      device,
      allDevices,
      connections: allConnections,
      simulationNetworkState,
      model,
      mode: session.mode,
      activeInterfaceId: session.activeInterfaceId,
    });

    if (result.updatedDevice) {
      applyDeviceSnapshotUpdate(device.id, result.updatedDevice);
    }

    if (result.simulationResult) {
      ingestSimulationResult(result.simulationResult);
    }

    appendExecution(device.id, prompt, rawCommand, {
      nextMode: result.nextMode,
      nextInterfaceId: result.nextInterfaceId,
      outputLines: result.outputLines,
      clearTerminal: result.clearTerminal,
    });

    setInputValue('');
    setHistoryIndex(-1);
    setCompletionHints([]);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runCommand(inputValue);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (session.history.length === 0) return;
      const nextIdx =
        historyIndex === -1
          ? session.history.length - 1
          : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setInputValue(session.history[nextIdx] ?? '');
      setCompletionHints([]);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyIndex === -1) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx >= session.history.length) {
        setHistoryIndex(-1);
        setInputValue('');
      } else {
        setHistoryIndex(nextIdx);
        setInputValue(session.history[nextIdx] ?? '');
      }
      setCompletionHints([]);
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const completion = completeCliInput(inputValue, session.mode, device);
      setInputValue(completion.completed);
      setCompletionHints(completion.suggestions);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-[#0B1120] text-slate-100 dark:border-slate-700',
        compact ? 'h-[360px]' : 'h-full min-h-[260px]',
        className,
      )}
    >
      {/* Console Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2 text-[11px]">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="truncate font-mono font-semibold text-white">
            {device.hostname}
          </span>
          <span className="text-slate-500">·</span>
          <span className="truncate font-mono text-sky-300">
            {getModeLabel(session.mode)}
          </span>
          {device.powerState !== 'on' && (
            <>
              <span className="text-slate-500">·</span>
              <span className="font-mono text-red-400">Powered Off</span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => runCommand('?')}
            title="Show available commands for current mode"
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <HelpCircle className="h-3 w-3" />
            <span>Help</span>
          </button>
          <button
            type="button"
            onClick={() => clearSession(device.id, device.hostname)}
            title="Clear console output"
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Scrollback Buffer */}
      <div
        ref={scrollRef}
        onClick={() => inputRef.current?.focus()}
        className="flex-1 cursor-text overflow-y-auto px-3 py-2.5 font-mono text-xs leading-relaxed"
      >
        {session.lines.map((line) => {
          if (line.kind === 'command') {
            return (
              <div key={line.id} className="whitespace-pre-wrap break-words text-white">
                <span className="text-sky-400">{line.prompt} </span>
                <span>{line.text}</span>
              </div>
            );
          }

          return (
            <div
              key={line.id}
              className={cn(
                'whitespace-pre-wrap break-words',
                line.kind === 'error'
                  ? 'text-red-400'
                  : line.kind === 'info'
                    ? 'text-emerald-400'
                    : 'text-slate-300',
              )}
            >
              {line.text || '\u00A0'}
            </div>
          );
        })}

        {completionHints.length > 0 && (
          <div className="mt-1.5 border-t border-slate-800 pt-1 text-[11px] text-amber-300">
            Suggestions: {completionHints.join('  ')}
          </div>
        )}
      </div>

      {/* Prompt Input Line */}
      <div className="flex items-center gap-2 border-t border-slate-800 bg-slate-950/90 px-3 py-2 font-mono text-xs">
        <span className="shrink-0 font-semibold text-sky-400">{prompt}</span>
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          data-cli-input="true"
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          onChange={(e) => {
            setInputValue(e.target.value);
            if (completionHints.length > 0) setCompletionHints([]);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Type command (Tab completes, ? for help)..."
          aria-label={`CLI input for ${device.hostname}`}
          className="min-w-0 flex-1 bg-transparent text-white placeholder:text-slate-600 focus:outline-none"
        />
      </div>
    </div>
  );
}
