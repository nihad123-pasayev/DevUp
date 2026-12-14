import { DOWNLOAD_URL, canDownload } from "../desktop.js";
import { useT } from "../i18n/useT";

export default function DownloadApp() {
  const { t } = useT();
  if (!canDownload) return null;
  return (
    <div className="settings-card">
      <div className="settings-row">
        <div className="settings-row-text">
          <h4>{t("Desktop app")}</h4>
          <p>{t("Use DevUp as a Windows program with its own window and icon.")}</p>
        </div>
        <a className="dl-app" href={DOWNLOAD_URL}>{t("Download for Windows")}</a>
      </div>
    </div>
  );
}
