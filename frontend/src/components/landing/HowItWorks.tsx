import { HOW_IT_WORKS } from "./content";

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="mx-auto max-w-2xl scroll-mt-6 px-[18px] py-20 md:py-28">
      <h2 id="how-it-works-title" className="font-display text-3xl font-[780] tracking-[-0.03em] md:text-4xl">
        {HOW_IT_WORKS.title}
      </h2>
      <ol className="mt-8 space-y-6">
        {HOW_IT_WORKS.steps.map((step, i) => (
          <li key={step} className="flex gap-5 text-lg leading-[1.45]">
            <span className="lp-soft pt-1 font-code text-xs tracking-[0.07em]">{String(i + 1).padStart(2, "0")}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
