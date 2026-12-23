# TripReady

Live site: https://final-project-377-phi.vercel.app

TripReady is a simple travel planner I made for INST 377. You type in a city and it shows you the weather, the exchange rate and the holidays, so you don't need a bunch of tabs open. You can save trips too.

## Target browsers

It's made for Chrome, Safari, Firefox and Edge on a computer. It should fit on phones too (Safari on iPhone and Chrome on Android).

## Link to Developer Manual

[Developer Manual](#developer-manual) (also in [docs/developer-manual.md](docs/developer-manual.md))

---

# Developer Manual

If you're working on TripReady after me, start here.

## Install

You need Node.js 22 or newer and a free Supabase account.

1. Download the project and run `npm install`
2. Make a Supabase project and run the SQL below in the SQL Editor
3. Make a file named `.env` with your Supabase URL and publishable key:

```
SUPABASE_URL=your-url
SUPABASE_KEY=your-key
```

SQL for the database:

```sql
-- paste this into the Supabase SQL Editor and run it once

create table public.trips (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 100),
  country text not null check (char_length(country) <= 100),
  country_code text not null check (char_length(country_code) = 2),
  latitude double precision not null,
  longitude double precision not null,
  timezone text not null check (char_length(timezone) <= 100),
  population integer,
  start_date date not null
);

-- let the app read and add trips (new tables are blocked without this)
grant select, insert on public.trips to anon, service_role;

-- people can see and add trips, but not change or delete them
alter table public.trips enable row level security;

create policy "Anyone can read trips" on public.trips
  for select to anon using (true);

create policy "Anyone can add trips" on public.trips
  for insert to anon with check (true);
```

## Run

Run `npm start` and go to http://localhost:3000.

To put it online, import the GitHub repo into Vercel and add `SUPABASE_URL` and `SUPABASE_KEY` as environment variables.

## Test

I didn't write any automated tests. To check that it works, search for a city, click through the pages and save a trip.

## API

| Endpoint | What it does |
| --- | --- |
| `GET /api/city?name=Lisbon` | Finds a city (Open-Meteo) |
| `GET /api/weather?latitude=38.72&longitude=-9.14` | Gets the 7 day forecast (Open-Meteo) |
| `GET /api/rate?country=PT` | Gets the exchange rate from US dollars (Frankfurter) |
| `GET /api/holidays?country=PT&year=2027` | Gets the public holidays (Nager.Date) |
| `GET /api/trips` | Gets the 12 newest saved trips (Supabase) |
| `POST /api/trips` | Saves a trip (Supabase) |

To save a trip, send `name`, `country`, `country_code`, `latitude`, `longitude`, `timezone`, `population` and `start_date` as JSON.

## Known bugs

- If a few cities have the same name, you only get the top one
- Some countries don't have an exchange rate or holiday list
- Everyone sees the same saved trips, and you can't delete them on the site

## Road map

- Add automated tests
- Let people pick from a list of matching cities
- Add accounts so trips are private
- Add a delete button for trips
