import { useT } from "../../../i18n/useT";
import "./Team.css";

export default function TeamSummary({ team }) {
  const { t } = useT();
  if (!team) return null;
  return (
    <div className="tm-chips">
      {team.team_roles.map((r) => {
        const left = r.spots - r.filled;
        return (
          <span key={r.role} className={"tm-chip" + (left ? "" : " is-full")}>
            {t(r.role)} {r.filled}/{r.spots}
          </span>
        );
      })}
    </div>
  );
}
