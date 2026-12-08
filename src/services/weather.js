function weatherData(payload) {
  const now = payload?.current;
  const daily = payload?.daily;
  if (!Number.isFinite(now?.temperature_2m) || !Number.isInteger(now.weather_code)
    || !Array.isArray(daily?.time) || !Array.isArray(daily.temperature_2m_max)
    || !Array.isArray(daily.temperature_2m_min) || !Array.isArray(daily.weather_code)) return null;
  const days = daily.time.slice(0, 5).map((date, index) => ({
    date, max: daily.temperature_2m_max[index], min: daily.temperature_2m_min[index], code: daily.weather_code[index],
  })).filter((day) => typeof day.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.date) && !Number.isNaN(Date.parse(day.date))
    && Number.isFinite(day.max) && Number.isFinite(day.min) && Number.isInteger(day.code));
  return days.length ? { current: { temperature: now.temperature_2m, code: now.weather_code }, days } : null;
}

export async function forecastCity({ latitude, longitude, signal }) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new RangeError('Invalid city coordinates');
  }
  const parameters = new URLSearchParams({
    latitude: latitude.toFixed(1), longitude: longitude.toFixed(1), timezone: 'auto', forecast_days: '5',
    current: 'temperature_2m,weather_code', daily: 'weather_code,temperature_2m_max,temperature_2m_min',
  });
  const result = await fetch(`https://api.open-meteo.com/v1/forecast?${parameters}`, {
    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal,
  });
  if (!result.ok) throw new Error('Weather unavailable');
  const weather = weatherData(await result.json());
  if (!weather) throw new Error('Invalid forecast');
  return weather;
}
