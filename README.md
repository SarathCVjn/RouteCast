<div align="center">

<img height="120" src="https://api.iconify.design/material-symbols:route.svg?color=%234285F4" />
<img height="120" src="https://api.iconify.design/material-symbols:thunderstorm.svg?color=%23FFC107" />

# RouteCast

**See the rain before you drive through it.**

An intelligent navigation app that overlays real-time, time-accurate weather forecasts<br/>
directly onto your driving route, for the time you'd actually pass each point.

**[Try it live](https://sarathcvjn.github.io/RouteCast/)**

[![Angular][angular-shield]][angular-url]
[![Taiga UI][taiga-shield]][taiga-url]
[![Mapbox][mapbox-shield]][mapbox-url]
[![License][license-shield]][license-url]
[![Node][node-shield]][node-url]

</div>

---

<details>
<summary><kbd>Table of Contents</kbd></summary>

- [The Problem](#the-problem)
- [The Solution](#the-solution)
- [Features](#features)
- [Weather Colour Scale](#weather-colour-scale)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Costs and Limits](#costs-and-limits)
- [Roadmap](#roadmap)

</details>

## The Problem

You're planning a 3-hour drive. It's sunny now, but will it be raining when you're halfway there? Will the pass be icy?

Map apps show traffic, and weather apps show forecasts for towns rather than roads.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## The Solution

RouteCast fetches the forecast **for points along your route, at the time you'd actually be there**.

> Leave at **2:00 PM** on a two-hour drive and the weather halfway is read for **3:00 PM**, not for your departure time.

The route is coloured from **pale to deep blue** as the chance of rain or snow rises, and grey where there is no forecast.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Features

### Forecasts for when you pass

- The selected route is cut into slices of equal driving time, one per 10 minutes (between 8 and 48 per route). The same slices make up the timeline bar on each route card.
- Each point carries the chance of rain or snow, temperature, amount (mm of rain or cm of new snow per hour) and type: drizzle, rain, snow, freezing rain or thunderstorm.
- The summary leads with the most serious of these, so heavy rain reads differently from drizzle at the same chance.
- A point inside a tunnel is read at the nearer tunnel mouth, so the mountain above is not mistaken for the road.

### Snow and ice on the road

The app warns of what may already be on the road, even when nothing is falling:

- **Ice possible:** the ground is at or below 0 °C and there was rain or snow in the 12 hours before.
- **Snow may be lying:** at least 1 cm of snow is forecast on ground no warmer than 3 °C.

> These are estimates from forecast data, not road reports. They cannot know whether a road has been ploughed or salted, and short stretches between sampled points can be missed. No warning does not mean the road is safe.

### Comparing routes

Up to three driving routes, each with its own forecast, marked **Fastest**, **Shortest** or **Alternative**. Tap a card or a grey line on the map to switch. A route with clearly milder weather, or the same kind at a lower chance, is tagged **Best weather**.

### When to leave

Leave now, in 1 or 3 hours, or pick a date and time within the next 7 days. **Best time to leave** compares the following 12 hours and suggests a clearly better departure: milder weather first, then a lower chance. Tap an hour to search for it.

### On the map

Labels mark the start, the finish and the points where conditions change. Tap or hover the route for the chance, conditions, temperature and arrival time anywhere else.

### Search and sharing

- Search for towns, addresses and places, powered by the Mapbox Search Box API. Matching towns are listed first, also when you add the region or country.
- **Use my location** and **Swap** fill the fields faster.
- **Share trip** sends a link with the start, destination and departure time. A trip that starts at your location includes your exact coordinates.
- On phones the panel is a bottom sheet that can be collapsed.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Weather Colour Scale

| Hex | Chance of rain or snow | Verdict |
|:---:|:---:|:---|
| `#E3F2FD` | 0–20% | Mostly dry |
| `#90CAF9` | 21–45% | Some chance of rain |
| `#3D9BF0` | 46–70% | Rain likely |
| `#2155D9` | 71%+ | High chance of rain |
| `#757575` | — | No forecast available |

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## How It Works

```
  Start, destination, departure time
                  │
                  ▼
  Mapbox Directions ── up to 3 routes with step timings
                  │
                  ▼
  Cut each route into equal-time slices
                  │
                  ▼
  Open-Meteo ── one request per route, all points at once
                  │
                  ▼
  Match each point to the hour you pass it
                  │
                  ▼
  Coloured route, warnings, route cards, best time to leave
```

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Tech Stack

| Technology | Purpose |
|:---|:---|
| **Angular 21** | Standalone components and signals |
| **Taiga UI 5** | UI components and dark theme |
| **Mapbox GL JS v3** | Map rendering |
| **Mapbox Directions and Search Box** | Routes and place search |
| **Open-Meteo** | Forecasts, no API key |
| **Vitest** | Unit tests |

There is no backend: the browser calls these services directly.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Getting Started

**Prerequisites:** Node.js 20.19+, 22.12+ or 24+, npm, and a free Mapbox account.

```bash
git clone https://github.com/SarathCVjn/RouteCast.git
cd RouteCast
npm install
npx ng serve --port 4300
```

The committed Mapbox token only works on the live site, so search and directions are refused locally until you add your own. In Mapbox, create a public token restricted to `http://localhost:4300`. Then open **http://localhost:4300**, run this once in the browser console and reload:

```js
localStorage.setItem('mapboxToken', 'pk.your-token')
```

Keep your token out of the repository.

| Command | Does |
|:---|:---|
| `npm test -- --watch=false` | Runs the unit tests once |
| `npm run build` | Production build |

Pull requests are tested and built by GitHub Actions. A push to `main` also deploys to GitHub Pages.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Project Structure

```
src/app/
├── components/
│   ├── search-panel/        Search, departure time, route cards, sharing
│   ├── departure-outlook/   Best time to leave
│   └── weather-legend/      Colour legend
├── services/
│   ├── map.service.ts       Map, place search, directions, labels, popups
│   └── weather.service.ts   Forecasts for each point at its arrival time
├── utils/
│   ├── route-timeline.ts    Equal-time slices and where each is sampled
│   ├── precipitation.ts     Rain and snow types, amounts, severity
│   ├── road-condition.ts    Ice and lying snow, trip ranking
│   ├── departure-outlook.ts Better departure and best route
│   ├── place-search.ts      Search result ordering
│   ├── trip-link.ts         Shareable links
│   └── mapbox-token.ts      Local developer token
└── models/                  Rain colour bands and shared types
```

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Costs and Limits

| Service | Free allowance | Then |
|:---|:---|:---|
| Mapbox Search Box | 500 sessions a month (a two-place trip uses about 2) | $3 per 1,000 |
| Mapbox Directions | 100,000 requests a month | $2 per 1,000 |
| Mapbox map loads | 50,000 a month | $5 per 1,000 |
| Open-Meteo | 600 calls a minute, 10,000 a day, for non-commercial use | — |

Prices as of December 2026; check [Mapbox pricing](https://www.mapbox.com/pricing).

- **Mapbox has no spending cap.** Set usage notifications in your account; they email you but do not stop the service.
- **The token in the site is public.** Restrict it to your site's address. That stops other websites reusing it, not a script that fakes the address.

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

## Roadmap

| Idea | Why |
|:---|:---|
| Small backend | Keep tokens private and limit usage |
| Mobile apps | Capacitor packaging for iOS and Android |
| More layers | Wind and temperature |
| Saved trips | Come back to regular journeys |

<div align="right">

[![Back to Top][back-to-top]](#routecast)

</div>

---

<div align="center">

MIT License · Copyright © 2025

</div>

<!-- Shield Links -->
[angular-shield]: https://img.shields.io/badge/Angular-21-DD0031?style=flat-square&logo=angular&logoColor=white
[angular-url]: https://angular.dev
[taiga-shield]: https://img.shields.io/badge/Taiga_UI-5-FF7043?style=flat-square
[taiga-url]: https://taiga-ui.dev
[mapbox-shield]: https://img.shields.io/badge/Mapbox_GL-v3-000000?style=flat-square&logo=mapbox&logoColor=white
[mapbox-url]: https://docs.mapbox.com/mapbox-gl-js/
[license-shield]: https://img.shields.io/badge/License-MIT-yellow?style=flat-square
[license-url]: #
[node-shield]: https://img.shields.io/badge/Node.js-20.19+-339933?style=flat-square&logo=node.js&logoColor=white
[node-url]: https://nodejs.org
[back-to-top]: https://img.shields.io/badge/-Back_to_Top-151515?style=flat-square
