import { getLang, setLang, t } from '../lib/i18n';

// Botón para cambiar entre catalán y castellano.
export function LangSwitch() {
  const lang = getLang();
  return (
    <button class="link" aria-label={t('Cambiar idioma')} onClick={() => setLang(lang === 'ca' ? 'es' : 'ca')}>
      {lang === 'ca' ? 'Castellano' : 'Català'}
    </button>
  );
}
