/** Settings > Voice. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card, ErrorNotice, Input, Switch } from "../../components/ui";
import { api } from "../../lib/api";
import { readVoiceLog, readyAfter } from "../talk/log";

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

interface General {
  enabled: boolean;
  limit: number;
  used: number;
}
const KEY = ["butler", "general"];

/** Questions that are not about tasks: on or off, how many a day, and how many today. */
function GeneralSection() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: () => api<General>("/butler/general"), staleTime: 0 });
  const save = useMutation({
    mutationFn: ({ enabled, limit }: Pick<General, "enabled" | "limit">) => api<General>("/butler/general", { method: "PUT", body: { enabled, limit } }),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
  const data = query.data;
  if (query.error) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  if (!data) return null;
  const setLimit = (text: string) => {
    const limit = Math.round(Number(text));
    if (limit >= 1 && limit <= 500 && limit !== data.limit) save.mutate({ enabled: data.enabled, limit });
  };
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-fg-subtle">General questions</h2>
      <Card>
        <div className="divide-y divide-border">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">Answer general questions</p>
              <p className="mt-0.5 text-xs leading-5 text-fg-subtle">Questions about your tasks and reminders work either way.</p>
            </div>
            <Switch checked={data.enabled} onChange={(enabled) => save.mutate({ enabled, limit: data.limit })} label="Answer general questions" />
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">Daily limit</p>
              <p className="mt-0.5 text-xs leading-5 text-fg-subtle">
                {data.used} of {data.limit} used today
              </p>
            </div>
            <div className="w-24 shrink-0">
              <Input
                key={data.limit}
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                defaultValue={data.limit}
                onBlur={(event) => setLimit(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && setLimit(event.currentTarget.value)}
                aria-label="Daily limit for general questions"
              />
            </div>
          </div>
        </div>
      </Card>
      {save.error && <ErrorNotice error={save.error} />}
    </section>
  );
}

function VoiceLogSection() {
  const [turns] = useState(() => readVoiceLog(localStorage).reverse());
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-fg-subtle">Last 5 turns</h2>
      <p className="px-1 text-xs leading-5 text-fg-subtle">
        What the microphone and the voice did, to see why one went deaf. Steps and times only, no sound and no words. It stays on this device.
      </p>
      <Card>
        <div className="divide-y divide-border">
          {!turns.length && <p className="px-5 py-4 text-sm text-fg-muted">No turns yet. Tap the star and talk.</p>}
          {turns.map((turn) => {
            const ready = readyAfter(turn);
            return (
              <div key={turn.at} className="px-5 py-4">
                <p className="text-sm font-medium">
                  {clock(turn.at)}
                  {ready !== null && <span className="font-normal text-fg-muted"> · heard sound after {(ready / 1000).toFixed(1)} s</span>}
                </p>
                <p className="mt-1 text-xs leading-5 text-fg-subtle">
                  {turn.events.map(([name, ms]) => `${name} ${(ms / 1000).toFixed(1)}s`).join(" · ") || "nothing happened"}
                </p>
              </div>
            );
          })}
        </div>
      </Card>
    </section>
  );
}

export default function VoiceSettings() {
  return (
    <>
      <GeneralSection />
      <VoiceLogSection />
    </>
  );
}
