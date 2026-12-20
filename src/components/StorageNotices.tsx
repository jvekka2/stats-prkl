import { go } from '../lib/router';
import { useT } from '../lib/i18n';
import { exportBackup } from '../lib/backup';
import { continueWithoutSaving, isMemoryOnly, retrySave, useUnsaved } from '../lib/store';

/** Shown instead of the app when saved data can't be read, so nothing gets overwritten. */
export function LoadError() {
  const t = useT();
  return (
    <main className="load-error">
      <div className="card" role="alert">
        <h1>{t.loadErrorTitle}</h1>
        <p>{t.loadErrorText}</p>
        <button className="primary big" onClick={() => location.reload()}>{t.tryAgain}</button>
        <p className="muted small">{t.continueUnsavedHint}</p>
        <button onClick={() => { go('games'); continueWithoutSaving(); }}>{t.continueUnsaved}</button>
      </div>
    </main>
  );
}

export function UnsavedBanner() {
  const t = useT();
  if (!useUnsaved()) return null;
  return (
    <div className="unsaved" role="alert">
      <span>⚠ {t.unsavedWarning}</span>
      {!isMemoryOnly() && <button onClick={retrySave}>{t.tryAgain}</button>}
      <button onClick={exportBackup}>{t.backupNow}</button>
    </div>
  );
}
