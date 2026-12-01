import { HOW_WE_CAMP } from "./content";

export function HowWeCamp() {
  return (
    <section id="how-we-camp" aria-labelledby="how-we-camp-title" className="mx-auto max-w-2xl px-[18px] py-20 md:py-28">
      <h2 id="how-we-camp-title" className="font-display text-3xl font-[780] tracking-[-0.03em] md:text-4xl">
        {HOW_WE_CAMP.title}
      </h2>
      <ul className="mt-8 space-y-7">
        {HOW_WE_CAMP.rules.map((rule) => (
          <li key={rule.title}>
            <h3 className="lp-dot font-display text-lg font-bold">{rule.title}</h3>
            <p className="lp-soft mt-1.5 pl-[14px] text-lg leading-[1.45]">{rule.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
