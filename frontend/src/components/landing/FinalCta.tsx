import { CLOSING } from "./content";
import { PrimaryCta } from "./PrimaryCta";

export function FinalCta() {
  return (
    <section aria-label="Get started" className="mx-auto max-w-2xl px-[18px] py-20 text-center md:py-28">
      <p className="font-display text-3xl font-[780] leading-[1.05] tracking-[-0.03em] md:text-5xl">{CLOSING.line}</p>
      <PrimaryCta label={CLOSING.cta} className="mt-9 inline-block" />
    </section>
  );
}
