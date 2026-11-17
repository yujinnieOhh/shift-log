import type { LogEntry, Status } from "@/lib/db/types";
import { EntryRow } from "./EntryRow";

/** 하루치 일지 목록. 비어 있으면 안내 문구. */
export function EntryList({
  entries,
  onSaveContent,
  onSaveStatus,
}: {
  entries: LogEntry[];
  onSaveContent?: (id: string, content: string) => Promise<void>;
  onSaveStatus?: (id: string, status: Status | null) => Promise<void>;
}) {
  if (entries.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-text-3">
        아직 작성된 항목이 없습니다.
      </p>
    );
  }
  return (
    <ul className="overflow-hidden rounded-md border border-border">
      {entries.map((e) => (
        <EntryRow key={e.id} entry={e} onSaveContent={onSaveContent} onSaveStatus={onSaveStatus} />
      ))}
    </ul>
  );
}
