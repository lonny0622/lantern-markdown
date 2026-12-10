import { useTranslation } from 'react-i18next';

import { version } from '../../../package.json';
import icon from '../../../src-tauri/icons/icon.png';

export function AboutPanel() {
  const { t } = useTranslation();

  return (
    <div className="about-panel">
      <div className="about-panel__identity">
        <img src={icon} alt="" />
        <div>
          <h2>{t('common.appName')}</h2>
          <p className="about-panel__version">{t('settings.aboutVersion', { version })}</p>
        </div>
      </div>
      <p>{t('settings.aboutDescription')}</p>
    </div>
  );
}
