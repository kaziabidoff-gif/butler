import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, ErrorNotice, Input, Switch } from "../components/ui";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { formatDateTime } from "../lib/utils";

interface HeadsUp {
  enabled: boolean;
  time: string;
  timezone: string;
  next_run: string | null;
}

const KEY = ["butler", "heads-up"];

/** The evening push about tomorrow: its time, and whether it is on. */
export function HeadsUpCard() {
  const { locale } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: () => api<HeadsUp>("/butler/heads-up") });
  const save = useMutation({
    mutationFn: (next: { enabled: boolean; time: string }) => api<HeadsUp>("/butler/heads-up", { method: "PUT", body: next }),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
  const data = query.data;
  if (query.error) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  if (!data) return null;

  return (
    <Card className="mb-8 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-medium">Evening heads-up</h2>
          <p className="mt-0.5 text-sm text-fg-muted">One notification about tonight's and tomorrow's tasks, and anything overdue. Nothing if there are none.</p>
        </div>
        <Switch checked={data.enabled} onChange={() => save.mutate({ enabled: !data.enabled, time: data.time })} label="Evening heads-up" />
      </div>
      <label className="mt-3 flex items-center gap-3 text-sm">
        <span>Time</span>
        <Input
          type="time"
          className="w-auto"
          defaultValue={data.time}
          key={data.time}
          disabled={!data.enabled}
          onBlur={(e) => {
            if (e.target.value && e.target.value !== data.time) save.mutate({ enabled: data.enabled, time: e.target.value });
          }}
        />
        <span className="text-fg-subtle">{data.timezone}</span>
      </label>
      <p role="status" className="mt-2 text-xs text-fg-subtle">
        {data.enabled ? (data.next_run ? `Next: ${formatDateTime(data.next_run, data.timezone, locale)}` : "Not scheduled yet.") : "Off."}
      </p>
      {save.error && <ErrorNotice error={save.error} />}
    </Card>
  );
}
