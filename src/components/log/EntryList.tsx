import type { LogEntry, Status } from "@/lib/db/types";
import { EntryRow } from "./EntryRow";

type Props = {
  entries: LogEntry[];
  /** 목록을 통째로 새로 읽었을 때 올라가는 번호. 바뀌면 줄을 새로 만든다. */
  generation?: number;
  onSaveContent?: (id: string, content: string) => Promise<void>;
  onSaveStatus?: (id: string, status: Status | null) => Promise<void>;
  onRequestDelete?: (entry: LogEntry) => void;
};

/** 하루치 일지 목록. 비어 있으면 안내 문구. */
export function EntryList({ entries, generation = 0, onSaveContent, onSaveStatus, onRequestDelete }: Props) {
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
        <EntryRow
          key={`${e.id}:${generation}`}
          entry={e}
          onSaveContent={onSaveContent}
          onSaveStatus={onSaveStatus}
          onRequestDelete={onRequestDelete}
        />
      ))}
    </ul>
  );
}
