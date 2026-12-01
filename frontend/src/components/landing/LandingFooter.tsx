import { Link } from "react-router-dom";
import { COMPANY, FOOTER } from "./content";
import { TentGlyph } from "../ui/icons";
import { useVisitor } from "./visitor";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function LandingFooter() {
  const visitor = useVisitor();
  return (
    <footer className="border-t" style={{ borderColor: "var(--chipline)" }}>
      <div className="lp-soft mx-auto flex max-w-5xl flex-col gap-5 px-[18px] py-10 text-sm md:flex-row md:items-center md:px-7">
        <div className="flex items-center gap-2.5">
          <TentGlyph className="h-5 w-5" />
          <span>
            <span className="font-display font-bold" style={{ color: "var(--ink)" }}>CampBuddy</span> is built by {COMPANY.name}.
            {" "}{FOOTER.notAffiliated}
          </span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 md:ml-auto">
          <a href={`mailto:${COMPANY.email}`} className="hover:underline">{COMPANY.email}</a>
          <Link to="/privacy" className="hover:underline">Privacy</Link>
          <Link to="/design" className="hover:underline">Design</Link>
          {visitor === "signed-out" && <Link to="/login" className="hover:underline">Log in</Link>}
          {visitor === "signed-in" && <Link to={DASHBOARD_PATH} className="hover:underline">Dashboard</Link>}
          <span>© {new Date().getFullYear()} {COMPANY.name}</span>
        </nav>
      </div>
    </footer>
  );
}
