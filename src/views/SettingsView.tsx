import { useRef, useState } from 'react';
import { addDemoTeams, importJson } from '../lib/store';
import { setLang, useLang, useT } from '../lib/i18n';
import { exportBackup } from '../lib/backup';

export default function SettingsView() {
  const t = useT();
  const lang = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [msg, setMsg] = useState('');

  const pick = (m: 'merge' | 'replace') => {
    if (m === 'replace' && !confirm(t.confirmReplace)) return;
    setMode(m);
    fileRef.current?.click();
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      importJson(await f.text(), mode);
      setMsg(t.importDone);
    } catch (e) {
      setMsg(t.importFailed + (e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <>
      <h1>{t.settings}</h1>
      <div className="card">
        <h2>{t.language}</h2>
        <div className="seg">
          <button className={lang === 'fi' ? 'on' : ''} onClick={() => setLang('fi')}>Suomi</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        </div>
      </div>
      <div className="card">
        <h2>{t.backup}</h2>
        <p className="muted small">{t.storageNote}</p>
        <div className="row wrap">
          <button className="primary" onClick={exportBackup}>⬇ {t.exportData}</button>
          <button onClick={() => pick('merge')}>⬆ {t.importMerge}</button>
          <button className="danger" onClick={() => pick('replace')}>{t.importReplace}</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => onFile(e.target.files?.[0])} />
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <h2>{t.addDemoTeams}</h2>
        <p className="muted small">{t.demoTeamsInfo}</p>
        <button onClick={() => { addDemoTeams(); setMsg(t.demoTeamsAdded); }}>👕 {t.addDemoTeams}</button>
      </div>
      <p className="muted small center"><a href="#/about">Stats PRKL v{__APP_VERSION__}</a></p>
    </>
  );
}
