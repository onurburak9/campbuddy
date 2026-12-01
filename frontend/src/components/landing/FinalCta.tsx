import { Link } from "react-router-dom";
import { CLOSING } from "./content";

export function FinalCta() {
  return (
    <section aria-label="Get started" className="mx-auto max-w-2xl px-[18px] py-20 text-center md:py-28">
      <p className="font-display text-3xl font-[780] leading-[1.05] tracking-[-0.03em] md:text-5xl">{CLOSING.line}</p>
      <Link to="/register" className="lp-btn-primary mt-9 inline-block rounded-full px-[22px] py-[13px] text-[15px] font-bold">
        {CLOSING.cta}
      </Link>
    </section>
  );
}
