// A fake Open-Meteo answer: 48 hours starting at midnight today (New York).
module.exports = function weatherFixture() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const d0 = new Date(today + 'T12:00:00Z'); const d1 = new Date(d0); d1.setUTCDate(d1.getUTCDate() + 1);
  const days = [today, d1.toISOString().slice(0, 10)], time = [], temp = [], code = [], pop = [], day = [];
  days.forEach(dd => { for (let h = 0; h < 24; h++) { time.push(dd + 'T' + String(h).padStart(2, '0') + ':00'); temp.push(30 + Math.round(10 * Math.sin((h - 6) / 24 * Math.PI))); code.push(h < 12 ? 2 : h < 18 ? 61 : 0); pop.push(h >= 12 && h < 18 ? 40 : 0); day.push(h >= 7 && h < 17 ? 1 : 0); } });
  return { current: { temperature_2m: 38.4, apparent_temperature: 33.2, weather_code: 2, wind_speed_10m: 9.1, is_day: 1 },
           hourly: { time, temperature_2m: temp, weather_code: code, precipitation_probability: pop, is_day: day },
           daily: { time: days, temperature_2m_max: [44.2, 47], temperature_2m_min: [30.6, 33], precipitation_probability_max: [40, 10] } };
};
