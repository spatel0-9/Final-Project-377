const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ quiet: true });

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// connect to the database (skipped if the keys aren't set up yet)
let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
}

// which countries use which currency
// (these are the only currencies Frankfurter has)
const countriesByCurrency = {
  AUD: ['AU', 'KI', 'NR', 'TV'],
  BRL: ['BR'],
  CAD: ['CA'],
  CHF: ['CH', 'LI'],
  CNY: ['CN'],
  CZK: ['CZ'],
  DKK: ['DK', 'FO', 'GL'],
  EUR: [
    'AD', 'AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE',
    'IT', 'LV', 'LT', 'LU', 'MT', 'MC', 'ME', 'NL', 'PT', 'SM', 'SK', 'SI',
    'ES', 'VA', 'XK', 'GF', 'GP', 'MQ', 'RE', 'YT',
  ],
  GBP: ['GB', 'GG', 'IM', 'JE'],
  HKD: ['HK'],
  HUF: ['HU'],
  IDR: ['ID'],
  ILS: ['IL'],
  INR: ['IN'],
  ISK: ['IS'],
  JPY: ['JP'],
  KRW: ['KR'],
  MXN: ['MX'],
  MYR: ['MY'],
  NOK: ['NO', 'SJ'],
  NZD: ['NZ', 'CK', 'NU'],
  PHP: ['PH'],
  PLN: ['PL'],
  RON: ['RO'],
  SEK: ['SE'],
  SGD: ['SG'],
  THB: ['TH'],
  TRY: ['TR'],
  USD: ['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'EC', 'SV', 'FM', 'MH', 'PW', 'TL'],
  ZAR: ['ZA'],
};

// give it a country code like 'PT' and it gives back 'EUR'
function getCurrency(country) {
  for (const currency in countriesByCurrency) {
    if (countriesByCurrency[currency].includes(country)) {
      return currency;
    }
  }
  return null;
}

// look up a city
app.get('/api/city', async (req, res) => {
  const name = req.query.name;
  if (!name) {
    return res.status(400).json({ error: 'Type a city name first.' });
  }

  try {
    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1`
    );
    if (!response.ok) throw new Error('City search failed');
    const data = await response.json();

    // no results means the city doesn't exist (or there's a typo)
    if (!data.results) {
      return res.status(404).json({ error: `Couldn't find "${name}". Try just the city name.` });
    }
    res.json(data.results[0]);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "City search isn't working right now. Try again soon." });
  }
});

// get the 7 day forecast
app.get('/api/weather', async (req, res) => {
  const latitude = Number(req.query.latitude);
  const longitude = Number(req.query.longitude);
  // use isNaN here because 0 is a real latitude
  if (isNaN(latitude) || isNaN(longitude)) {
    return res.status(400).json({ error: 'Need a latitude and longitude.' });
  }

  try {
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`
    );
    if (!response.ok) throw new Error('Weather failed');
    const data = await response.json();
    res.json(data.daily);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "The weather isn't working right now. Try again soon." });
  }
});

// get the exchange rate from US dollars
app.get('/api/rate', async (req, res) => {
  const currency = getCurrency(req.query.country);
  if (!currency) {
    return res.status(404).json({ error: "Sorry, there's no exchange rate for this country." });
  }
  // no need to convert dollars to dollars
  if (currency === 'USD') {
    return res.json({ currency: 'USD', rate: 1 });
  }

  try {
    const response = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=USD&symbols=${currency}`
    );
    if (!response.ok) throw new Error('Exchange rate failed');
    const data = await response.json();
    res.json({ currency: currency, rate: data.rates[currency], date: data.date });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "Exchange rates aren't working right now. Try again soon." });
  }
});

// get the public holidays for one country and year
app.get('/api/holidays', async (req, res) => {
  const { country, year } = req.query;
  if (!country || !year) {
    return res.status(400).json({ error: 'Need a country and a year.' });
  }

  try {
    const response = await fetch(
      `https://date.nager.at/api/v3/PublicHolidays/${encodeURIComponent(year)}/${encodeURIComponent(country)}`
    );
    // this API sends 404 or 204 (empty) when it doesn't have the country
    if (response.status === 404 || response.status === 204) {
      return res.status(404).json({ error: "Sorry, there's no holiday list for this country." });
    }
    if (!response.ok) throw new Error('Holidays failed');
    res.json(await response.json());
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "Holidays aren't working right now. Try again soon." });
  }
});

// get the 12 newest saved trips from the database
app.get('/api/trips', async (req, res) => {
  if (!supabase) {
    return res.status(500).json({ error: "The database isn't set up yet." });
  }

  const { data, error } = await supabase
    .from('trips')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(12);

  if (error) {
    console.log(error);
    return res.status(500).json({ error: "Couldn't load the saved trips." });
  }
  res.json(data);
});

// save a trip to the database
app.post('/api/trips', async (req, res) => {
  if (!supabase) {
    return res.status(500).json({ error: "The database isn't set up yet." });
  }

  const trip = req.body;
  if (!trip || !trip.name || !trip.start_date) {
    return res.status(400).json({ error: 'Need a city and a start date.' });
  }

  const { data, error } = await supabase
    .from('trips')
    .insert({
      name: trip.name,
      country: trip.country,
      country_code: trip.country_code,
      latitude: trip.latitude,
      longitude: trip.longitude,
      timezone: trip.timezone,
      population: trip.population,
      start_date: trip.start_date,
    })
    .select();

  if (error) {
    console.log(error);
    return res.status(500).json({ error: "Couldn't save the trip." });
  }
  res.status(201).json(data[0]);
});

// only start the server with "npm start" (Vercel starts it by itself)
if (require.main === module) {
  app.listen(3000, () => {
    console.log('TripReady is running at http://localhost:3000');
  });
}

module.exports = app;
