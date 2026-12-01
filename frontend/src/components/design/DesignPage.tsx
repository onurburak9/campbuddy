import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { LandingNav } from "../landing/LandingNav";
import { LandingFooter } from "../landing/LandingFooter";
import { Button, buttonClasses } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Toggle } from "../ui/Toggle";
import { Tabs } from "../ui/Tabs";
import { Segmented, type SegmentedOption } from "../ui/Segmented";
import { MoonIcon, SunIcon, TentGlyph } from "../ui/icons";
import { MODES, TOKEN_GROUPS, type Mode } from "../../styles/tokens";

/**
 * The design rules page at /design. Everything here is the real component or
 * the real token, so the page can't drift from the app.
 */

type ModeChoice = "system" | Mode;

const MODE_CHOICES: SegmentedOption<ModeChoice>[] = [
  { value: "system", label: "Match my device" },
  { value: "day", label: "Day" },
  { value: "night", label: "Night" },
];

const DAY_NIGHT: SegmentedOption<Mode>[] = [
  { value: "day", label: "Day", icon: SunIcon },
  { value: "night", label: "Night", icon: MoonIcon },
];

const MODE_NAME: Record<Mode, string> = { day: "Day", night: "Night" };

function useDeviceMode(): Mode {
  const query = "(prefers-color-scheme: dark)";
  const [night, setNight] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setNight(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return night ? "night" : "day";
}

export function DesignPage() {
  const device = useDeviceMode();
  // This page's own preview mode. The site-wide setting arrives with #112.
  const [choice, setChoice] = useState<ModeChoice>("system");
  const mode = choice === "system" ? device : choice;

  return (
    <div data-mode={mode} className="min-h-screen bg-page font-display text-ink transition-colors duration-[900ms]">
      <LandingNav />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6 md:px-10">
        <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">campbuddy design rules</p>
        <h1 className="mt-2 text-4xl font-[780] tracking-[-0.035em] md:text-[40px]">A quiet evening at camp.</h1>
        <p className="mt-2 max-w-[620px] leading-normal text-soft">
          One living picture, then quiet. Day and night are two moods of the same place. Nature colors, one campfire
          accent. Say it in one line.
        </p>

        <Section title="Mode">
          <Help>
            Day and night are one setting for the whole site. It follows the device (
            <span className="font-code">prefers-color-scheme</span>) until someone picks. Try it here: this switch changes
            only this page.
          </Help>
          <Segmented label="Mode" options={MODE_CHOICES} value={choice} onChange={setChoice} />
        </Section>

        <Section title="Top bar on public pages">
          <Help>
            The logo and the name always go home: the landing page when you're logged out, your dashboard when you're logged
            in. Logged in, Dashboard takes the place of How it works and Log in.
          </Help>
          <div className="space-y-2">
            <TopBarSample state="logged out" pageMode={mode} />
            <TopBarSample state="logged in" pageMode={mode} />
          </div>
        </Section>

        <Section title="Colors">
          <Help>Every color comes from one set of tokens, with a value for day and one for night. Values are read from the live stylesheet.</Help>
          <BothModes>{(m) => <TokenSwatches mode={m} />}</BothModes>
        </Section>

        <Section title="Type">
          <div className="space-y-2">
            <p className="text-[44px] font-[780] leading-none tracking-[-0.035em]">Close the tab.</p>
            <p className="text-2xl font-[750] tracking-[-0.02em]">Section title · Bricolage 750</p>
            <p className="leading-normal text-soft">Body · Bricolage 400, 16/1.5</p>
            <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">
              system voice · jetbrains mono · next check in 3m 12s
            </p>
          </div>
        </Section>

        <Section title="Primitives">
          <BothModes>{(m) => <PrimitiveSamples idPrefix={m} />}</BothModes>
        </Section>

        <Section title="Icons and illustrations">
          <Help>
            Icons are stroked lines: 2px, round ends, in the color of the text around them. Illustrations are low-poly
            pictures rendered once and shipped as images. Live 3D is only for the landing hero.
          </Help>
          <ul className="flex flex-wrap gap-3">
            {[
              { name: "TentGlyph", Icon: TentGlyph },
              { name: "SunIcon", Icon: SunIcon },
              { name: "MoonIcon", Icon: MoonIcon },
            ].map(({ name, Icon }) => (
              <li key={name} className="flex w-28 flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-4">
                <Icon className="h-7 w-7" />
                <span className="font-code text-[11px] text-soft">{name}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Rules">
          <ul className="grid gap-3 md:grid-cols-2">
            <Rule kind="do">
              give each screen <b>one orange button</b>: the main thing to do there, like "Book on Recreation.gov".
              Every other button is quieter (outlined or plain text).
            </Rule>
            <Rule kind="do">
              make every button, tab and toggle <b>rounded at the ends</b> (a pill shape), so anything you can press
              looks the same.
            </Rule>
            <Rule kind="do">use mono only for what CampBuddy is doing: times, ids, run logs.</Rule>
            <Rule kind="dont">use emoji, exclamation marks, or stats as decoration.</Rule>
            <Rule kind="dont">show cart or hold states to regular users (rule 2: we find it, you book it).</Rule>
          </ul>
        </Section>
      </main>
      <LandingFooter />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`design-${slug(title)}`} className="border-t border-line py-6 first-of-type:border-t-0">
      <h2 id={`design-${slug(title)}`} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Help({ children }: { children: ReactNode }) {
  return <p className="mb-3 max-w-[620px] text-[13px] leading-snug text-soft">{children}</p>;
}

/** Renders the same content twice, once in each mode, side by side. */
function BothModes({ children }: { children: (mode: Mode) => ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {MODES.map((m) => (
        <div
          key={m}
          data-mode={m}
          data-testid={`design-${m}`}
          className="min-w-0 rounded-[18px] border border-line bg-page p-5 text-ink"
        >
          <h3 className="mb-4 font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">{MODE_NAME[m]}</h3>
          {children(m)}
        </div>
      ))}
    </div>
  );
}

function TokenSwatches({ mode }: { mode: Mode }) {
  return (
    <div className="space-y-5">
      {TOKEN_GROUPS.map((g) => (
        <div key={g.title}>
          <p className="text-sm font-bold">{g.title}</p>
          <p className="mb-2 text-[12.5px] text-soft">{g.note}</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.tokens.map((t) => (
              <Swatch key={t.name} {...t} mode={mode} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Swatch({ name, use, on, mode }: { name: string; use: string; on?: string; mode: Mode }) {
  const ref = useRef<HTMLLIElement>(null);
  const [value, setValue] = useState("");
  useLayoutEffect(() => {
    if (ref.current) setValue(getComputedStyle(ref.current).getPropertyValue(name).replace(/\s+/g, "").trim());
  }, [name, mode]);
  return (
    <li ref={ref} className="min-w-0">
      {on ? (
        <div aria-hidden className="h-12 rounded-xl border border-line p-2" style={{ background: `var(${on})` }}>
          <div className="h-full rounded-lg" style={{ background: `var(${name})` }} />
        </div>
      ) : (
        <div aria-hidden className="h-12 rounded-xl border border-line" style={{ background: `var(${name})` }} />
      )}
      <p className="mt-1 truncate font-code text-[11px] text-ink">{name}</p>
      <p className="break-all font-code text-[11px] leading-snug text-soft" data-testid={`value${name}`}>
        {value}
      </p>
      <p className="text-[11.5px] leading-snug text-soft">
        {use}
        {on && <span className="block">shown on {on}</span>}
      </p>
    </li>
  );
}

function PrimitiveSamples({ idPrefix }: { idPrefix: string }) {
  const [tab, setTab] = useState("overview");
  const [alerts, setAlerts] = useState(true);
  const [equipment, setEquipment] = useState<"tent" | "rv" | "trailer">("tent");
  const [nights, setNights] = useState("2");

  return (
    <div className="space-y-5">
      <Sample label="Buttons">
        <Button>Start watching</Button>
        <Button variant="chip">Edit scan</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger" size="sm">
          Delete
        </Button>
        <Button variant="chip" size="sm" disabled>
          Disabled
        </Button>
      </Sample>
      <Sample label="Badges">
        <Badge tone="good" live>
          Watching
        </Badge>
        <Badge tone="info">Notified</Badge>
        <Badge tone="muted">Paused</Badge>
        <Badge tone="warn">Check failed</Badge>
      </Sample>
      <Sample label="Tabs">
        <Tabs
          label={`Sample tabs, ${idPrefix}`}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "results", label: "Results" },
            { id: "settings", label: "Settings" },
          ]}
          active={tab}
          onChange={setTab}
        />
      </Sample>
      <Sample label="Toggle and segmented">
        <Toggle checked={alerts} onChange={setAlerts} label="Email alerts" />
        <Segmented
          label={`Equipment, ${idPrefix}`}
          options={[
            { value: "tent", label: "Tent" },
            { value: "rv", label: "RV" },
            { value: "trailer", label: "Trailer" },
          ]}
          value={equipment}
          onChange={setEquipment}
        />
      </Sample>
      <Sample label="Icons">
        {[
          { name: "TentGlyph", Icon: TentGlyph },
          { name: "SunIcon", Icon: SunIcon },
          { name: "MoonIcon", Icon: MoonIcon },
        ].map(({ name, Icon }) => (
          <span key={name} className="inline-flex items-center gap-1.5 text-[13px] text-soft">
            <Icon className="h-5 w-5 text-ink" />
            <span className="font-code text-[11px]">{name}</span>
          </span>
        ))}
      </Sample>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Email" defaultValue="camper@example.com" />
        <Select
          label="Nights"
          value={nights}
          onChange={setNights}
          options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} night${n > 1 ? "s" : ""}` }))}
        />
        <Input label="Telegram chat id" defaultValue="12ab" error="A chat id is only digits." />
      </div>
    </div>
  );
}

function Sample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[13px] font-[650] text-soft">{label}</p>
      <div className="flex flex-wrap items-center gap-2.5">{children}</div>
    </div>
  );
}

function TopBarSample({ state, pageMode }: { state: "logged out" | "logged in"; pageMode: Mode }) {
  // Follows the page until someone uses this sample's own toggle.
  const [picked, setPicked] = useState<Mode | null>(null);
  const mode = picked ?? pageMode;
  return (
    <div
      data-mode={mode}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] border border-line bg-surface px-4 py-3 text-ink transition-colors duration-[900ms]"
    >
      <span className="w-24 font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">{state}</span>
      <Link to="/" className="flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em]">
        <TentGlyph className="h-[18px] w-[18px]" />
        CampBuddy
      </Link>
      <div className="ml-auto flex items-center gap-4 text-sm">
        {state === "logged in" ? (
          <Link to="/" className={buttonClasses({ variant: "chip", size: "sm" })}>
            Dashboard
          </Link>
        ) : (
          <>
            <a href="/#how-it-works" className="hidden text-soft hover:text-ink sm:inline">
              How it works
            </a>
            <Link to="/login">Log in</Link>
          </>
        )}
        <Segmented label={`Day or night, ${state} sample`} options={DAY_NIGHT} value={mode} onChange={setPicked} iconsOnPhone />
      </div>
    </div>
  );
}

function Rule({ kind, children }: { kind: "do" | "dont"; children: ReactNode }) {
  return (
    <li className={kind === "do" ? "rounded-2xl bg-good-bg px-4 py-3.5 text-[13.5px] leading-snug" : "rounded-2xl bg-warn-bg px-4 py-3.5 text-[13.5px] leading-snug"}>
      <b className={kind === "do" ? "text-good" : "text-warn"}>{kind === "do" ? "Do" : "Don't"}</b> {children}
    </li>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z]+/g, "-");
}
