/** Settings > Voice. */
import { useState } from "react";
import { Card } from "../../components/ui";
import { readVoiceLog, readyAfter } from "../talk/log";

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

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
  return <VoiceLogSection />;
}
