import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isArenaUUID, type MatchScore } from "../../src/lib/zihin-arenasi/platform";

export type Result = { match: string; outcome: "completed" | "cancelled"; scores: MatchScore[] };
type RecordOnDisk = { match: string; outcome: "active" } | Result;
type Job = { result: Result; failures: number; after: number };

export class ResultsOutbox {
  private records = new Map<string, RecordOnDisk>();
  private jobs = new Map<string, Job>();
  private running?: Promise<void>;
  private timer?: ReturnType<typeof setInterval>;
  private blockedUntil = 0;
  private storageFailures = new Set<string>();

  private directory: string;
  private deliver: (result: Result) => Promise<void>;
  private failedBegin = false;
  private nextProbe = 0;

  constructor(directory: string, deliver: (result: Result) => Promise<void>) {
    this.directory = directory;
    this.deliver = deliver;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    // Verify the actual mounted directory is writable before accepting rooms.
    this.probeStorage();
    for (const file of readdirSync(directory)) {
      if (file.endsWith(".tmp")) { unlinkSync(join(directory, file)); continue; }
      if (!file.endsWith(".json")) continue;
      const record = JSON.parse(readFileSync(join(directory, file), "utf8")) as RecordOnDisk;
      if (!record || !isArenaUUID(record.match) || file !== record.match + ".json"
        || (record.outcome !== "active" && (!["completed", "cancelled"].includes(record.outcome) || !Array.isArray(record.scores)))) {
        throw new Error("Invalid Arena outbox record");
      }
      this.records.set(record.match, record);
      // The simulation is process-local. Only a fsynced terminal result can report success.
      if (record.outcome === "active") this.finish({ match: record.match, outcome: "cancelled", scores: [] });
      else this.jobs.set(record.match, { result: record, failures: 0, after: 0 });
    }
  }

  get writable() { return !this.failedBegin && this.storageFailures.size === 0; }
  get size() { return this.jobs.size; }
  has(match: string) { return this.records.has(match); }

  begin(match: string) {
    if (this.has(match)) throw new Error("Arena match already recorded");
    try { this.commit({ match, outcome: "active" }); }
    catch (error) {
      this.storageFailures.delete(match);
      this.failedBegin = true;
      this.nextProbe = Date.now() + 5000;
      console.error(JSON.stringify({ event: "arena_result_disk_unavailable", match }));
      throw error;
    }
  }

  finish(result: Result) {
    if (this.jobs.has(result.match)) return;
    this.commit(result);
    this.jobs.set(result.match, { result, failures: 0, after: 0 });
  }

  start() {
    this.timer ??= setInterval(() => {
      if (this.failedBegin && Date.now() >= this.nextProbe) {
        try { this.probeStorage(); this.failedBegin = false; }
        catch { this.nextProbe = Date.now() + 5000; }
      }
      void this.flush();
    }, 500);
    void this.flush();
  }

  stop() { clearInterval(this.timer); this.timer = undefined; }

  flush(now = Date.now()) {
    if (this.running) return this.running;
    this.running = this.deliverDue(now).finally(() => { this.running = undefined; });
    return this.running;
  }

  private async deliverDue(now: number) {
    if (now < this.blockedUntil) return;
    for (const [match, job] of this.jobs) {
      if (job.after > now) continue;
      try {
        await this.deliver(job.result);
        try {
          try { unlinkSync(this.filename(match)); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
          this.syncDirectory();
          this.storageFailures.delete(match);
        } catch (error) {
          this.storageFailures.add(match);
          throw error;
        }
        this.jobs.delete(match);
        this.records.delete(match);
      } catch (error) {
        job.failures++;
        job.after = Date.now() + Math.min(1000 * 2 ** Math.min(job.failures - 1, 9), 300_000);
        if (job.failures <= 3 || job.failures % 10 === 0) {
          console.warn(JSON.stringify({ event: "arena_result_retry", match, attempt: job.failures,
            error: error instanceof DeliveryError ? error.message : "outbox_io_or_ack_error" }));
        }
        // A shared upstream outage should not cause one HTTP timeout per pending match.
        if (error instanceof DeliveryError && error.temporary) {
          this.blockedUntil = Date.now() + 1000;
          break;
        }
      }
    }
  }

  private probeStorage() {
    const probe = join(this.directory, ".probe");
    this.write(probe, "arena");
    unlinkSync(probe);
    this.syncDirectory();
  }

  private filename(match: string) { return join(this.directory, match + ".json"); }

  private commit(record: RecordOnDisk) {
    try {
      this.write(this.filename(record.match), JSON.stringify(record));
      this.records.set(record.match, record);
      this.storageFailures.delete(record.match);
    } catch (error) {
      this.storageFailures.add(record.match);
      throw error;
    }
  }

  private write(file: string, content: string) {
    const temp = file + ".tmp";
    const fd = openSync(temp, "w", 0o600);
    try { writeFileSync(fd, content); fsyncSync(fd); }
    finally { closeSync(fd); }
    renameSync(temp, file);
    this.syncDirectory();
  }

  private syncDirectory() {
    if (process.platform === "win32") return;
    const fd = openSync(this.directory, "r");
    try { fsyncSync(fd); }
    finally { closeSync(fd); }
  }
}

export class DeliveryError extends Error {
  readonly temporary: boolean;
  constructor(message: string, temporary: boolean) {
    super(message);
    this.temporary = temporary;
  }
}
