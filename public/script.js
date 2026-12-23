// all the code for the pages

// the city is saved in the browser so the other pages know it too
const city = JSON.parse(localStorage.getItem('city'));

function setCity(city) {
  localStorage.setItem('city', JSON.stringify(city));
}

// get data from our backend
async function getData(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error);
  }
  return data;
}

// put text on the page
function showText(id, text) {
  document.getElementById(id).textContent = text;
}

// turns 2027-06-10 into Thu, Jun 10, 2027
function formatDate(date) {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// search for a city, save it, then reload the page to show it
document.getElementById('city-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('city-input').value;
  showText('search-message', 'Searching...');

  try {
    setCity(await getData(`/api/city?name=${encodeURIComponent(name)}`));
    location.reload();
  } catch (error) {
    showText('search-message', error.message);
  }
});

// home page
function showCity() {
  document.getElementById('city-section').hidden = false;
  showText('city-name', city.name);
  showText('city-country', city.country);
  showText('city-timezone', city.timezone);
  showText('city-time', new Date().toLocaleTimeString('en-US', { timeZone: city.timezone }));

  // some small places don't have a population
  if (city.population) {
    showText('city-population', city.population.toLocaleString());
  } else {
    showText('city-population', 'Not sure');
  }

  // make the map with Leaflet
  const map = L.map('map').setView([city.latitude, city.longitude], 11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  L.marker([city.latitude, city.longitude]).addTo(map);
}

async function showTrips() {
  try {
    const trips = await getData('/api/trips');
    const list = document.getElementById('trip-list');
    list.innerHTML = '';

    if (trips.length === 0) {
      showText('trips-message', 'No trips saved yet.');
    } else {
      showText('trips-message', '');
    }

    trips.forEach((trip) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.textContent = `${trip.name}, ${trip.country}: ${formatDate(trip.start_date)}`;

      // click a trip to go back to that city
      button.addEventListener('click', () => {
        setCity(trip);
        location.reload();
      });

      item.appendChild(button);
      list.appendChild(item);
    });
  } catch (error) {
    showText('trips-message', error.message);
  }
}

async function saveTrip(event) {
  event.preventDefault();
  const trip = { ...city, start_date: document.getElementById('start-date').value };

  const response = await fetch('/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
  });

  if (response.ok) {
    showText('trip-message', 'Trip saved!');
    showTrips();
  } else {
    showText('trip-message', "Couldn't save the trip. Try again.");
  }
}

function startHome() {
  if (city) {
    showCity();
    document.getElementById('trip-form').addEventListener('submit', saveTrip);
  }
  showTrips();
}

// weather page
// the API gives Celsius, so change it to Fahrenheit
function toFahrenheit(celsius) {
  return Math.round((celsius * 9) / 5 + 32);
}

function drawCharts(days, highs, lows, rain) {
  new Chart('temperature-chart', {
    type: 'line',
    data: {
      labels: days,
      datasets: [
        { label: 'High (°F)', data: highs, borderColor: '#c2410c', backgroundColor: '#c2410c' },
        { label: 'Low (°F)', data: lows, borderColor: '#1d6fa5', backgroundColor: '#1d6fa5' },
      ],
    },
    options: { maintainAspectRatio: false },
  });

  new Chart('rain-chart', {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{ label: 'Chance of rain (%)', data: rain, backgroundColor: '#1d6fa5' }],
    },
    options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } },
  });
}

async function showWeather() {
  showText('page-title', `Weather in ${city.name}`);
  showText('page-message', 'Loading...');

  try {
    const weather = await getData(
      `/api/weather?latitude=${city.latitude}&longitude=${city.longitude}`
    );
    const days = weather.time.map(formatDate);
    const highs = weather.temperature_2m_max.map(toFahrenheit);
    const lows = weather.temperature_2m_min.map(toFahrenheit);
    const rain = weather.precipitation_probability_max;

    showText('page-message', '');
    document.getElementById('page-content').hidden = false;
    drawCharts(days, highs, lows, rain);

    // fill in the table
    days.forEach((day, i) => {
      document.getElementById('weather-rows').innerHTML += `
        <tr>
          <td>${day}</td>
          <td class="number">${highs[i]}°F</td>
          <td class="number">${lows[i]}°F</td>
          <td class="number">${rain[i]}%</td>
        </tr>`;
    });
  } catch (error) {
    showText('page-message', error.message);
  }
}

// budget page
// makes a number look like money, like €42.50
function formatMoney(amount, currency) {
  return amount.toLocaleString('en-US', { style: 'currency', currency: currency });
}

async function showBudget() {
  showText('page-title', `Budget for ${city.name}`);
  showText('page-message', 'Loading...');

  try {
    const { currency, rate, date } = await getData(`/api/rate?country=${city.country_code}`);

    showText('page-message', '');
    document.getElementById('page-content').hidden = false;

    if (currency === 'USD') {
      showText('rate-note', "They use US dollars here, so you're all set.");
    } else {
      showText('rate-note', `$1 = ${rate} ${currency} (rate from ${formatDate(date)})`);
    }

    const amountInput = document.getElementById('amount');

    // update the total every time the amount changes
    function showTotal() {
      const total = amountInput.value * rate;
      showText('converted', formatMoney(total, currency));
    }
    amountInput.addEventListener('input', showTotal);
    showTotal();

    // fill in the cheat sheet
    [1, 5, 20, 50, 100].forEach((dollars) => {
      document.getElementById('budget-rows').innerHTML += `
        <tr>
          <td>$${dollars}</td>
          <td class="number">${formatMoney(dollars * rate, currency)}</td>
        </tr>`;
    });
  } catch (error) {
    showText('page-message', error.message);
  }
}

// holidays page
async function showHolidays() {
  showText('page-title', `Holidays in ${city.country}`);
  showText('page-message', 'Loading...');

  try {
    // today's date in that city, like 2026-12-23
    const today = new Date().toLocaleDateString('en-CA', { timeZone: city.timezone });
    const year = Number(today.slice(0, 4));

    // get this year and next year, then skip the ones that already happened
    const thisYear = await getData(`/api/holidays?country=${city.country_code}&year=${year}`);
    const nextYear = await getData(`/api/holidays?country=${city.country_code}&year=${year + 1}`);
    const holidays = thisYear.concat(nextYear).filter((holiday) => holiday.date >= today);

    showText('page-message', '');
    document.getElementById('page-content').hidden = false;

    holidays.forEach((holiday) => {
      // some holidays are only in part of the country
      const note = holiday.global ? '' : ' (only in some areas)';
      document.getElementById('holiday-list').innerHTML += `
        <li>
          <div>${formatDate(holiday.date)}</div>
          <div>
            <strong>${holiday.name}</strong>
            <span>${holiday.localName}${note}</span>
          </div>
        </li>`;
    });
  } catch (error) {
    showText('page-message', error.message);
  }
}

// used by the weather, budget and holidays pages
function startPage(showPage) {
  if (city) {
    showPage();
  } else {
    showText('page-message', 'Search for a city first!');
  }
}
