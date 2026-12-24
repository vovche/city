// How long the GPU works on a frame: by its own clock where the browser lends it, otherwise by the
// moment a fence behind the frame is passed. One frame in a few is measured, nothing is waited for.

/** One frame of this many is measured. */
const EVERY = 6;
const POLL_MS = 1;
/** A fence that is not passed by then says "very slow", ms. */
const LONGEST_MS = 120;

interface TimerQueries {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export interface GpuClock {
  /** Around all GL calls of a frame. */
  begin(): void;
  end(): void;
  readonly exact: boolean;
  dispose(): void;
}

export function createGpuClock(gl: WebGL2RenderingContext, onTime: (ms: number) => void): GpuClock {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueries | null;
  let count = 0;
  let query: WebGLQuery | null = null;
  let running = false;
  let fence: WebGLSync | null = null;
  let fenceFrom = 0;
  let poll: ReturnType<typeof setTimeout> | null = null;

  function readQuery(): void {
    if (!timer || !query || running) return;
    if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
    if (!gl.getParameter(timer.GPU_DISJOINT_EXT))
      onTime((gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6);
    gl.deleteQuery(query);
    query = null;
  }
  function readFence(): void {
    poll = null;
    if (!fence) return;
    const passed = gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED;
    const ms = performance.now() - fenceFrom;
    if (!passed && ms < LONGEST_MS) {
      poll = setTimeout(readFence, POLL_MS);
      return;
    }
    gl.deleteSync(fence);
    fence = null;
    onTime(ms);
  }

  return {
    exact: timer !== null,
    begin() {
      readQuery();
      const due = count++ % EVERY === 0;
      // Somebody else (a benchmark) may be timing this frame: only one query can run.
      if (!due || !timer || query || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
      query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      running = true;
    },
    end() {
      if (running && timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        running = false;
      } else if (!timer && !fence && (count - 1) % EVERY === 0) {
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        fenceFrom = performance.now();
        poll = setTimeout(readFence, POLL_MS);
      }
    },
    dispose() {
      if (poll) clearTimeout(poll);
      if (fence) gl.deleteSync(fence);
      if (query) gl.deleteQuery(query);
      fence = query = null;
    },
  };
}
