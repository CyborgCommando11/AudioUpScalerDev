type BrowserMemory = Performance & {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
};

export function agentMemory(): Record<string, number | null> {
  const memory = (performance as BrowserMemory).memory;
  return {
    usedJSHeapSize: memory?.usedJSHeapSize ?? null,
    totalJSHeapSize: memory?.totalJSHeapSize ?? null,
    jsHeapSizeLimit: memory?.jsHeapSizeLimit ?? null,
  };
}

export function agentLog(payload: {
  hypothesisId: string;
  location: string;
  message: string;
  data: Record<string, unknown>;
}): void {
  const body = JSON.stringify({ ...payload, timestamp: Date.now() });
  void fetch('/__agent-debug-log', {
    method: 'POST',
    headers: { 'content-type': 'application/x-ndjson' },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
