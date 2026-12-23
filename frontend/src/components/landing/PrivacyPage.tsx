import { LandingNav } from "./LandingNav";
import { LandingFooter } from "./LandingFooter";
import { COMPANY } from "./content";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "What we collect",
    body: [
      "Your account email and a hashed password.",
      "The scans you create: parks, campgrounds, dates, equipment and notification preferences.",
      "Optionally, your Telegram chat ID if you connect Telegram, and your Recreation.gov login if you save it in Settings. The Recreation.gov login is only used where auto-hold is enabled for an account, which today is limited to admins.",
      "Scan history: when we checked and what we found, plus, where auto-hold is enabled, what was added to the cart.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To run your scans and send your alerts. You book campsites yourself on Recreation.gov.",
      "Where auto-hold is enabled for an account (today, admins only), we sign in to Recreation.gov with that account’s saved login to add a found site to its cart. The password is encrypted at rest and used for nothing else. We never complete a purchase.",
      "Operational logs and metrics help us keep the service running; they’re retained for a limited time.",
    ],
  },
  {
    title: "Who we share it with",
    body: [
      "We don’t sell your data. We share only what’s needed to run the service: Recreation.gov (to check availability, and to hold sites where auto-hold is enabled), our email and Telegram delivery providers, and our hosting and monitoring providers.",
      "Maps are drawn with tiles from OpenFreeMap. Your browser fetches them directly, so OpenFreeMap sees your IP address and the area you're looking at, but not your account or your scans.",
      "Feedback you submit in the app is filed as an issue in our public GitHub issue tracker. It includes the page you were on and an internal user number, but not your email address.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can remove your Recreation.gov credentials, disconnect Telegram, or pause and delete scans at any time from Settings.",
      `To delete your account and all associated data, email ${COMPANY.email} and we’ll take care of it.`,
    ],
  },
];

export function PrivacyPage() {
  return (
    <div className="landing min-h-screen font-display text-stone-900" data-mode="day" data-surface="paper">
      <LandingNav />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <p className="font-code text-xs font-semibold uppercase tracking-[0.2em] text-campfire-500">Privacy</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-forest-900">Privacy policy</h1>
        <p className="mt-3 text-sm text-stone-500">Last updated December 22, 2026</p>
        <p className="mt-6 leading-relaxed text-stone-700">
          CampBuddy is built and operated by {COMPANY.name}. We collect as little as we can to find you a campsite, and
          we treat the credentials you trust us with seriously.
        </p>
        {SECTIONS.map((s) => (
          <section key={s.title} className="mt-10">
            <h2 className="font-display text-2xl font-bold text-forest-900">{s.title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-stone-700">
              {s.body.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-12 text-stone-700">
          Questions? Reach us at{" "}
          <a href={`mailto:${COMPANY.email}`} className="font-semibold text-forest-700 underline">
            {COMPANY.email}
          </a>
          .
        </p>
      </main>
      <LandingFooter />
    </div>
  );
}
