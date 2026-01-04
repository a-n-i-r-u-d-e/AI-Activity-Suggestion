// === CONFIG KEYS === 
const weatherKey = "617d06192f870ef620427239e1dc10d3";
const pexelsKey = "NUuEWDB01ZpwueLNptH8BHAaFRkE4qEElAsoa64v2wQY3r1bwK6jh8sf";
const foursquareKey = "fsq3hMF5ZKB9zz4eAi6MnyWhLxcGxue/scIn1qeIInGDLcs=";

// === ELEMENTS ===
const detectBtn = document.getElementById("detect-btn");
const coordsP = document.getElementById("location-coords");
const nameP = document.getElementById("location-name");
const weatherP = document.getElementById("weather");
const recommendationP = document.getElementById("recommendation");

const indoorSection = document.getElementById("indoor-section");
const outdoorSection = document.getElementById("outdoor-section");
const placesSection = document.getElementById("places-section");

const indoorContainer = document.getElementById("indoor-activities");
const outdoorContainer = document.getElementById("outdoor-activities");
const placesContainer = document.getElementById("places");

const reshuffleIndoorBtn = document.getElementById("reshuffle-indoor-btn");
const reshuffleOutdoorBtn = document.getElementById("reshuffle-outdoor-btn");

const manualInput = document.getElementById("manual-location-input");
const manualBtn = document.getElementById("manual-location-btn");
const themeToggle = document.getElementById("theme-toggle-btn");
const datetimeInput = document.getElementById("datetime-input");
datetimeInput.value = new Date().toISOString().slice(0, 16);

let allIndoorActivities = [];
let allOutdoorActivities = [];

// === EVENT LISTENERS ===
detectBtn.addEventListener("click", () => {
  clearAll();
  detectLocationAndSuggest();
});

manualBtn.addEventListener("click", () => {
  clearAll();
  const val = manualInput.value.trim();
  if (!val) {
    alert("Please enter a location or coordinates");
    return;
  }
  if (val.includes(",")) {
    const parts = val.split(",");
    const lat = parseFloat(parts[0]);
    const lon = parseFloat(parts[1]);
    if (isNaN(lat) || isNaN(lon)) {
      alert("Invalid coordinates. Format: lat,lon (e.g. 40.7128,-74.0060)");
      return;
    }
    suggestForCoords(lat, lon);
  } else {
    geocodeLocation(val);
  }
});

reshuffleIndoorBtn.addEventListener("click", () => {
  const randomSubset = pickRandomSubset(allIndoorActivities, 6);
  populateActivities(randomSubset, indoorContainer);
});

reshuffleOutdoorBtn.addEventListener("click", () => {
  const randomSubset = pickRandomSubset(allOutdoorActivities, 6);
  populateActivities(randomSubset, outdoorContainer);
});

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  themeToggle.textContent = document.body.classList.contains("dark") ? "☀️ Light Mode" : "🌙 Dark Mode";
});

function clearAll() {
  coordsP.textContent = "";
  nameP.textContent = "";
  weatherP.textContent = "";
  recommendationP.textContent = "";
  indoorContainer.innerHTML = "";
  outdoorContainer.innerHTML = "";
  placesContainer.innerHTML = "";
  indoorSection.classList.add("hidden");
  outdoorSection.classList.add("hidden");
  placesSection.classList.add("hidden");
}

async function detectLocationAndSuggest() {
  detectBtn.disabled = true;
  detectBtn.textContent = "Detecting...";
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej));
    const { latitude: lat, longitude: lon } = pos.coords;
    await suggestForCoords(lat, lon);
  } catch (e) {
    alert("Could not detect location. Please enter manually.");
  } finally {
    detectBtn.disabled = false;
    detectBtn.textContent = "📍 Detect & Suggest";
  }
}

async function suggestForCoords(lat, lon) {
  coordsP.textContent = `📍 ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const forecastData = await fetchWeatherForecast(lat, lon);
  const selectedDate = new Date(datetimeInput.value);
  nameP.textContent = `📌 ${forecastData.name}`;

  const closest = forecastData.forecasts.reduce((a, b) =>
    Math.abs(b.time - selectedDate) < Math.abs(a.time - selectedDate) ? b : a
  );

  weatherP.textContent = `🌡 ${closest.temp}°C – ${closest.desc}`;
  const goodWeather = ["Clear", "Clouds"].includes(closest.main) && closest.temp >= 15 && closest.temp <= 30;

  const hour = selectedDate.getHours();
  let timeOfDay = hour >= 5 && hour < 12 ? 'morning' :
                  hour >= 12 && hour < 17 ? 'afternoon' :
                  hour >= 17 && hour < 21 ? 'evening' : 'night';

  let baseRecommendation = goodWeather 
    ? "Great for outdoor activities today!" 
    : "Better to stay indoors today.";

  const timeComments = {
    morning: " Mornings are often good for fresh air and gentle activities.",
    afternoon: " Afternoons are usually vibrant for various outings.",
    evening: " Evenings are great for relaxation or social gatherings.",
    night: " Nights are perfect for quiet indoor activities or specific nightlife."
  };

  recommendationP.textContent = baseRecommendation + timeComments[timeOfDay];

  if (allIndoorActivities.length === 0 || allOutdoorActivities.length === 0) {
    const activityData = await fetch("activities.json").then(r => r.json());
    allIndoorActivities = activityData.indoor;
    allOutdoorActivities = activityData.outdoor;
  }

  // Filter by time of day
  const filteredIndoor = allIndoorActivities.filter(a => !a.time_of_day || a.time_of_day.includes(timeOfDay));
  let filteredOutdoor = allOutdoorActivities.filter(a => !a.time_of_day || a.time_of_day.includes(timeOfDay));

  // If it's night, limit outdoor to only valid categories
  const isNightTime = hour >= 22 || hour < 7;
  if (isNightTime) {
  const isWinter = [11, 0, 1].includes(selectedDate.getMonth()); // Dec, Jan, Feb
  filteredOutdoor = allOutdoorActivities.filter(act => {
    const title = act.title.toLowerCase();
    return (
      title.includes("walk") ||
      title.includes("jog") ||
      title.includes("star") ||
      (isWinter && title.includes("bonfire"))
    );
  });
} else {
  // Filter out surfing in city environments
  const isUrban = true; // optionally make this dynamic later
  filteredOutdoor = filteredOutdoor.filter(act => {
    const title = act.title.toLowerCase();
    return !(isUrban && title.includes("surf"));
  });
}

  const indoorSubset = pickRandomSubset(filteredIndoor, 6);
  const outdoorSubset = pickRandomSubset(filteredOutdoor, 6);

  await populateActivities(indoorSubset, indoorContainer);
  indoorSection.classList.remove("hidden");

  await populateActivities(outdoorSubset, outdoorContainer);
  outdoorSection.classList.remove("hidden");

  const places = await fetchPlaces(lat, lon);
  const validLateNightPlaces = ["Ferry Terminal", "Playground", "Bar", "Nightclub"];

  const filteredPlaces = places.filter(place =>
    !isNightTime || validLateNightPlaces.includes(place.category)
  );

  placesContainer.innerHTML = "";
  if (filteredPlaces.length === 0) {
  placesContainer.innerHTML = `<p class="no-places-msg">🚫 No places to show at this time.</p>`;
} else {
  filteredPlaces.slice(0, 20).forEach((place) => {
    const rating = (Math.random() * 2 + 3).toFixed(1);
    const card = createPlaceCard(place.name, place.category, place.img, place.url, rating);
    placesContainer.appendChild(card);
  });
}
placesSection.classList.remove("hidden");

}


function pickRandomSubset(array, count) {
  return [...array].sort(() => 0.5 - Math.random()).slice(0, count);
}

async function geocodeLocation(query) {
  manualBtn.disabled = true;
  manualBtn.textContent = "Searching...";
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.length) return alert("Location not found.");

    const { lat, lon, display_name } = data[0];
    coordsP.textContent = `📍 ${parseFloat(lat).toFixed(4)}, ${parseFloat(lon).toFixed(4)}`;
    nameP.textContent = `📌 ${display_name}`;
    await suggestForCoords(parseFloat(lat), parseFloat(lon));
  } catch (e) {
    alert("Error during location search.");
  } finally {
    manualBtn.disabled = false;
    manualBtn.textContent = "Search";
  }
}

async function fetchWeatherForecast(lat, lon) {
  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${weatherKey}&units=metric`;
  const res = await fetch(url);
  const data = await res.json();

  return {
    name: data.city.name,
    forecasts: data.list.map(item => ({
      time: new Date(item.dt * 1000),
      temp: item.main.temp,
      desc: item.weather[0].description,
      main: item.weather[0].main
    }))
  };
}

async function populateActivities(list, container) {
  container.innerHTML = "";
  if (!Array.isArray(list) || list.length === 0) {
    container.innerHTML = "<p>No activities available.</p>";
    return;
  }

  for (const act of list) {
    try {
      const img = await fetchPexels(act.title);
      const card = document.createElement("div");
      card.className = "activity-card";
      card.innerHTML = `
        <h3>${act.title}</h3>
        <p>${act.desc}</p>
        ${img ? `<img src="${img}" alt="${act.title}">` : ""}
      `;
      container.appendChild(card);
    } catch (err) {
      console.error("Error rendering activity:", act.title, err);
    }
  }
}

async function fetchPlaces(lat, lon) {
  const categoryIds = [
    "16014", "16032", "18069", "10027", "10031", "10032",
    "12039", "13099", "10018", "10022", "19046", "16000", "10000"
  ];

  const res = await fetch(
    `https://api.foursquare.com/v3/places/search?ll=${lat},${lon}&radius=2000&categories=${categoryIds.join(",")}&limit=20`,
    {
      headers: {
        Authorization: foursquareKey,
        Accept: "application/json"
      }
    }
  );

  const data = await res.json();

  return Promise.all(
    data.results.map(async (place) => {
      const name = place.name;
      const category = place.categories[0]?.name || "Place";
      const latPos = place.geocodes.main.latitude;
      const lonPos = place.geocodes.main.longitude;
      const placeId = place.fsq_id;
      const img = await fetchFoursquarePhoto(placeId);

      return {
        name,
        category,
        lat: latPos,
        lon: lonPos,
        img,
        url: `https://www.google.com/maps/dir/?api=1&destination=${latPos},${lonPos}`
      };
    })
  ).then(places => places.sort((a, b) => (b.img ? 1 : 0) - (a.img ? 1 : 0)));
}

async function fetchFoursquarePhoto(fsqId) {
  try {
    const res = await fetch(`https://api.foursquare.com/v3/places/${fsqId}/photos?limit=1`, {
      headers: {
        Authorization: foursquareKey,
        Accept: "application/json"
      }
    });
    const data = await res.json();
    if (data.length > 0) {
      const photo = data[0];
      return `${photo.prefix}original${photo.suffix}`;
    }
  } catch (e) {
    console.warn("Foursquare photo error", e);
  }
  return null;
}

function createPlaceCard(name, category, imgUrl, url, rating) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div class="place-card">
      <h3>${name}</h3>
      <p><strong>Type:</strong> ${category} • ⭐ ${rating}</p>
      ${imgUrl ? `<img src="${imgUrl}" alt="${name}">` : ""}
      <button class="direction-btn" onclick="window.open('${url}', '_blank')">Get Directions</button>
    </div>
  `.trim();
  return wrapper.firstChild;
}

async function fetchPexels(query) {
  try {
    const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=1`, {
      headers: { Authorization: pexelsKey }
    });
    const j = await r.json();
    if (j.photos && j.photos.length) {
      return j.photos[0].src.medium;
    }
  } catch (e) {
    console.warn("Pexels image error", e);
  }
  return null;
}
