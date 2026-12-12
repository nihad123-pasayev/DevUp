import { useT } from "../../../i18n/useT";
import { MAX_TEAM_PEOPLE, TEAM_IDEAS, TEAM_ROLES } from "./teamData";
import "./Team.css";

export function TeamIdeas({ onPick }) {
  const { t } = useT();
  return (
    <>
      <span className="community-label">{t("Start from a ready idea (optional)")}</span>
      <div className="tm-ideas">
        {TEAM_IDEAS.map((idea) => (
          <button key={idea.title} type="button" className="tm-idea" onClick={() => onPick(idea)}>
            {t(idea.title)}
          </button>
        ))}
      </div>
    </>
  );
}

export function TeamRoleFields({ team, onChange }) {
  const { t } = useT();
  const total = Object.values(team.roles).reduce((sum, n) => sum + n, 0);

  function toggle(role) {
    const roles = { ...team.roles };
    if (roles[role]) delete roles[role];
    else if (total < MAX_TEAM_PEOPLE) roles[role] = 1;
    onChange({ ...team, roles });
  }

  function step(role, by) {
    const next = team.roles[role] + by;
    if (next < 1 || next > 3 || total + by > MAX_TEAM_PEOPLE) return;
    onChange({ ...team, roles: { ...team.roles, [role]: next } });
  }

  return (
    <>
      <span className="community-label">{t("Who are you looking for?")}</span>
      <div className="tm-roles">
        {TEAM_ROLES.map((role) => {
          const spots = team.roles[role];
          return (
            <div key={role} className={"tm-role" + (spots ? " is-on" : "")}>
              <button type="button" className="tm-role-name" aria-pressed={!!spots} onClick={() => toggle(role)}>
                {t(role)}
              </button>
              {spots && (
                <span className="tm-step">
                  <button type="button" aria-label={t("Fewer") + " " + role} onClick={() => step(role, -1)}>
                    −
                  </button>
                  <strong>{spots}</strong>
                  <button type="button" aria-label={t("More") + " " + role} onClick={() => step(role, 1)}>
                    +
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      <label htmlFor="team-own-role">{t("Your role in the team")}</label>
      <select
        id="team-own-role"
        value={team.ownerRole}
        onChange={(e) => onChange({ ...team, ownerRole: e.target.value })}
      >
        {TEAM_ROLES.map((role) => (
          <option key={role} value={role}>
            {t(role)}
          </option>
        ))}
      </select>
    </>
  );
}
