import { useT } from "../../../i18n/useT";
import { MAX_PER_ROLE, MAX_TEAM_PEOPLE, TEAM_ROLE_GROUPS } from "./teamData";
import "./Team.css";

function RoleOptions({ taken = {} }) {
  const { t } = useT();
  return TEAM_ROLE_GROUPS.map((group) => (
    <optgroup key={group.label} label={t(group.label)}>
      {group.roles
        .filter((role) => !taken[role])
        .map((role) => (
          <option key={role} value={role}>
            {t(role)}
          </option>
        ))}
    </optgroup>
  ));
}

export function TeamRoleFields({ team, onChange }) {
  const { t } = useT();
  const chosen = Object.keys(team.roles);
  const total = Object.values(team.roles).reduce((sum, n) => sum + n, 0);

  function add(role) {
    if (!role || total >= MAX_TEAM_PEOPLE) return;
    onChange({ ...team, roles: { ...team.roles, [role]: 1 } });
  }

  function remove(role) {
    const roles = { ...team.roles };
    delete roles[role];
    onChange({ ...team, roles });
  }

  function step(role, by) {
    onChange({ ...team, roles: { ...team.roles, [role]: team.roles[role] + by } });
  }

  return (
    <>
      <label htmlFor="team-add-role">{t("Who are you looking for?")}</label>
      <select
        id="team-add-role"
        value=""
        disabled={total >= MAX_TEAM_PEOPLE}
        onChange={(e) => add(e.target.value)}
      >
        <option value="">
          {total >= MAX_TEAM_PEOPLE
            ? t("A team can look for up to 8 people")
            : t("Choose a role to add…")}
        </option>
        <RoleOptions taken={team.roles} />
      </select>

      {chosen.length > 0 && (
        <div className="tm-roles">
          {chosen.map((role) => (
            <div key={role} className="tm-role">
              <span className="tm-role-name">{t(role)}</span>
              <span className="tm-step">
                <button
                  type="button"
                  aria-label={t("Fewer") + " " + role}
                  disabled={team.roles[role] <= 1}
                  onClick={() => step(role, -1)}
                >
                  −
                </button>
                <strong>{team.roles[role]}</strong>
                <button
                  type="button"
                  aria-label={t("More") + " " + role}
                  disabled={team.roles[role] >= MAX_PER_ROLE || total >= MAX_TEAM_PEOPLE}
                  onClick={() => step(role, 1)}
                >
                  +
                </button>
              </span>
              <button
                type="button"
                className="tm-remove"
                aria-label={t("Remove") + " " + role}
                onClick={() => remove(role)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <label htmlFor="team-own-role">{t("Your role in the team")}</label>
      <select
        id="team-own-role"
        value={team.ownerRole}
        onChange={(e) => onChange({ ...team, ownerRole: e.target.value })}
      >
        <RoleOptions />
      </select>
    </>
  );
}
