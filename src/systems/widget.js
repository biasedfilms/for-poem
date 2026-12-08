import { createGarden, growth } from '../games/shared-model.js';
import { remainingTime } from '../apps/local-model.js';

export async function widgetText(db, widget, locale, pose, now = new Date()) {
  const t = (en, id) => locale === 'id' ? id : en;
  if(widget==='notes'){const notes=await db.entries('privateNotes');return notes.length+' '+t(notes.length===1?'note':'notes','catatan');}
  if(widget==='garden'){const garden=createGarden(await db.get('garden','main'));const beds=garden.beds.flatMap(bed=>Object.values(bed));const ready=beds.filter(bed=>bed.flower&&growth(bed,now.getTime())>=1).length;return ready?t(ready+' ready to cut',ready+' siap dipanen'):t('Visit the garden','Kunjungi kebun');}
  if (widget === 'pet') {
    if (pose === 'sleep') return t('Resting', 'Beristirahat');
    if (['eat','bath','dance','play','held'].includes(pose)) {
      return { eat:t('Having a snack','Menikmati camilan'), bath:t('Bath time','Sedang mandi'), dance:t('Dancing','Menari'), play:t('Playing','Bermain'), held:t('Being carried','Digendong') }[pose];
    }
    if(['happy','celebrate','dress'].includes(pose))return t('Feeling happy','Sedang senang');
    if(['walk','run','climb','curious','peek','sniff','stretch'].includes(pose))return t('Exploring','Menjelajah');
    const pet = await db.get('pet','main');
    return pet?.trait === 'curious' ? t('Feeling curious','Sedang penasaran')
      : pet?.trait === 'playful' ? t('Ready to play','Siap bermain') : t('Keeping you company','Menemanimu');
  }
  if (widget === 'focus') {
    const saved = await db.get('focusSessions','active');
    const timer = saved?.timer;
    if (!Number.isFinite(timer?.remaining) || timer.remaining < 0 || timer.remaining > 180 * 60000
      || (timer.endsAt !== null && (!Number.isFinite(timer.endsAt) || !Number.isFinite(timer.startedAt)))) return t('Start a focus session','Mulai sesi fokus');
    const seconds = Math.ceil(remainingTime(timer, now.getTime()) / 1000);
    const digits = Math.floor(seconds / 60).toString().padStart(2,'0') + ':' + (seconds % 60).toString().padStart(2,'0');
    return (timer.mode === 'break' ? t('Break','Istirahat') : t('Focus','Fokus')) + ' · ' + digits;
  }
  if (widget === 'calendar') {
    const date = [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const entries = await db.entries('privateCalendar');
    const count = entries.filter(([,item]) => item?.date === date).length;
    return t('Today','Hari ini') + ' · ' + count + (locale === 'id' ? ' acara' : count === 1 ? ' event' : ' events');
  }
  if (widget === 'weather') {
    const preferences = await db.get('publicContent','weather-local-preferences');
    if (!preferences?.enabled) return t('Weather is off','Cuaca nonaktif');
    if (typeof preferences.city !== 'string') return t('Choose a city','Pilih kota');
    const forecast = await db.get('publicContent','weather:'+preferences.city);
    if (!Number.isFinite(forecast?.current?.temperature) || !Number.isFinite(forecast.fetchedAt)) return t('Update weather','Perbarui cuaca');
    const temperature = preferences.unit === 'f' ? forecast.current.temperature * 9/5 + 32 : forecast.current.temperature;
    return t('Saved weather','Cuaca tersimpan') + ' · ' + Math.round(temperature) + (preferences.unit === 'f' ? '°F' : '°C');
  }
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en',{weekday:'short',month:'short',day:'numeric'}).format(now);
}
