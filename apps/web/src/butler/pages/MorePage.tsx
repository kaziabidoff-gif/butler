/** Everything beyond the three main pages. On a phone this is the fourth tab. */
import { Link } from "react-router";
import { LogOut } from "lucide-react";
import { useSession } from "../../hooks/session";
import { usePageTitle } from "../../hooks/pageTitle";
import { useI18n } from "../../lib/i18n";
import { FlatStar } from "../sky/Sky";
import { useVoice } from "../talk/Conversation";
import { WORDS } from "../words";

const LINKS = [
  ["/projects", "nav.projects", "Work in groups"],
  ["/notes", "nav.notes", "What you wrote"],
  ["/memory", "nav.memory", "What Butler knows"],
  ["/automations", "nav.automations", "What runs alone"],
  ["/events", "nav.events", "What came in"],
  ["/settings", "nav.settings", "Your rules"],
] as const;

export default function MorePage() {
  const { t } = useI18n();
  const { logout } = useSession();
  const { end } = useVoice();
  usePageTitle(t("nav.more"));

  return (
    <div className="mx-auto w-full max-w-3xl px-7 pb-6">
      <h1 data-in className="butler-line pt-3">{WORDS.more}</h1>
      <div data-star-seat aria-hidden className="butler-more-seat">
        <FlatStar size={150} />
      </div>
      <div className="grid grid-cols-2 gap-x-5 md:grid-cols-3">
        {LINKS.map(([to, label, sub]) => (
          <Link key={to} to={to} data-in className="flex min-h-[92px] flex-col justify-center gap-0.5">
            <span className="text-[21px] font-medium tracking-tight">{t(label)}</span>
            <span className="text-sm text-fg-muted">{sub}</span>
          </Link>
        ))}
      </div>
      <button
        type="button"
        data-in
        onClick={() => {
          end();
          void logout();
        }}
        className="mt-4 flex cursor-pointer items-center gap-2 py-2 text-sm font-medium text-fg-muted"
      >
        <LogOut className="h-4 w-4" />
        {t("nav.lock")}
      </button>
    </div>
  );
}
