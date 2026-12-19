export type ScanProgress = { phase: 'reading' | 'measuring' | 'comparing'; done: number; total: number };

/** What Home is allowed to show while a scan is running or after it is cancelled. */
export type ScanUi = {
  generation: number;
  scanning: boolean;
  progress: ScanProgress | null;
};

export type ScanEvent =
  | { type: 'start' }
  | { type: 'progress'; generation: number; progress: ScanProgress }
  | { type: 'cancel' }
  | { type: 'finish'; generation: number; cancelled: boolean };

export const idleScanUi = (): ScanUi => ({ generation: 0, scanning: false, progress: null });

/**
 * Scan state machine.
 * Cancel bumps the generation and clears `scanning` immediately, so a library walk
 * that is still in a native call cannot paint progress or results back onto Home.
 */
export function reduceScanUi(ui: ScanUi, event: ScanEvent): ScanUi {
  switch (event.type) {
    case 'start':
      return { generation: ui.generation + 1, scanning: true, progress: { phase: 'reading', done: 0, total: 0 } };
    case 'progress':
      if (event.generation !== ui.generation || !ui.scanning) return ui;
      return { ...ui, progress: event.progress };
    case 'cancel':
      return { generation: ui.generation + 1, scanning: false, progress: null };
    case 'finish':
      if (event.generation !== ui.generation) return ui;
      return { ...ui, scanning: false, progress: null };
    default:
      return ui;
  }
}

/** Keep paging only while the person has not cancelled and there is more library left. */
export function shouldContinueLibraryPage(
  signal: { cancelled: boolean },
  hasNextPage: boolean,
  read: number,
  max: number,
): boolean {
  return hasNextPage && !signal.cancelled && read < max;
}

/** True only for the scan the person is still waiting on. */
export function shouldKeepScanResult(ui: ScanUi, generation: number, cancelled: boolean): boolean {
  return !cancelled && ui.generation === generation && ui.scanning;
}
