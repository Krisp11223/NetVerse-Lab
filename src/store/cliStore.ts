import { create } from 'zustand';

export type CliMode =
  | 'user-exec'
  | 'priv-exec'
  | 'global-config'
  | 'interface-config';

export interface CliOutputLine {
  id: string;
  kind: 'command' | 'output' | 'error' | 'info';
  prompt?: string;
  text: string;
}

export interface CliSessionState {
  mode: CliMode;
  activeInterfaceId: string | null;
  history: string[];
  lines: CliOutputLine[];
}

export interface CliExecutionRecord {
  nextMode: CliMode;
  nextInterfaceId: string | null;
  outputLines: Array<{ kind: CliOutputLine['kind']; text: string }>;
  clearTerminal?: boolean;
}

interface CliStoreState {
  sessionsByDeviceId: Record<string, CliSessionState>;
  getSession: (deviceId: string, deviceHostname?: string) => CliSessionState;
  appendExecution: (
    deviceId: string,
    prompt: string,
    command: string,
    record: CliExecutionRecord,
  ) => void;
  clearSession: (deviceId: string, deviceHostname?: string) => void;
  resetCliSessions: () => void;
}

let lineCounter = 0;
function nextLineId(): string {
  lineCounter += 1;
  return `cli-line-${lineCounter}`;
}

export function createInitialCliSession(deviceHostname = 'Device'): CliSessionState {
  return {
    mode: 'user-exec',
    activeInterfaceId: null,
    history: [],
    lines: [
      {
        id: nextLineId(),
        kind: 'info',
        text: `NetVerse OS Console attached to ${deviceHostname}. Type '?' or 'help' for supported commands.`,
      },
    ],
  };
}

export const useCliStore = create<CliStoreState>()((set, get) => ({
  sessionsByDeviceId: {},

  getSession: (deviceId, deviceHostname) => {
    const existing = get().sessionsByDeviceId[deviceId];
    if (existing) return existing;
    return createInitialCliSession(deviceHostname);
  },

  appendExecution: (deviceId, prompt, command, record) => {
    set((state) => {
      const prev = state.sessionsByDeviceId[deviceId] ?? createInitialCliSession();
      const trimmed = command.trim();
      const nextHistory =
        trimmed && trimmed !== '?' && !trimmed.endsWith('?')
          ? prev.history[prev.history.length - 1] === trimmed
            ? prev.history
            : [...prev.history, trimmed].slice(-100)
          : prev.history;

      if (record.clearTerminal) {
        return {
          sessionsByDeviceId: {
            ...state.sessionsByDeviceId,
            [deviceId]: {
              mode: record.nextMode,
              activeInterfaceId: record.nextInterfaceId,
              history: nextHistory,
              lines: [],
            },
          },
        };
      }

      const nextLines: CliOutputLine[] = [
        ...prev.lines,
        {
          id: nextLineId(),
          kind: 'command' as const,
          prompt,
          text: command,
        },
        ...record.outputLines.map((line) => ({
          id: nextLineId(),
          kind: line.kind,
          text: line.text,
        })),
      ].slice(-400);

      return {
        sessionsByDeviceId: {
          ...state.sessionsByDeviceId,
          [deviceId]: {
            mode: record.nextMode,
            activeInterfaceId: record.nextInterfaceId,
            history: nextHistory,
            lines: nextLines,
          },
        },
      };
    });
  },

  clearSession: (deviceId, deviceHostname) => {
    set((state) => {
      const prev = state.sessionsByDeviceId[deviceId] ?? createInitialCliSession(deviceHostname);
      return {
        sessionsByDeviceId: {
          ...state.sessionsByDeviceId,
          [deviceId]: {
            ...prev,
            lines: [],
          },
        },
      };
    });
  },

  resetCliSessions: () => set({ sessionsByDeviceId: {} }),
}));
