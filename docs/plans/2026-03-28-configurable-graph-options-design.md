# Configurable Graph Options

## Problem

The historical stats line chart uses a linear Y-axis scale. When large-value series (e.g., `filesChecked` at tens of thousands) coexist with small-value series (e.g., `lidarrSubmissions` at single digits), the small series are crushed to the X-axis and become unreadable. Additionally, all graph behavior (scale, refresh rate, history depth) is hardcoded with no user control.

## Solution

Add a `webserver.graphs` config block with server-side defaults, a new API endpoint to serve those defaults, and frontend controls that allow per-session overrides. Add synced dataset filtering across both Pie and Line charts.

## Config Schema

```yaml
webserver:
  graphs:
    scale: "linear"          # "linear" or "logarithmic"
    refreshInterval: 10      # seconds between data fetches
    historyLimit: 30         # number of historical runs to display
```

All fields have defaults matching current behavior. Existing configs without this block are unaffected.

## Backend Changes

### New struct

```go
type GraphConfig struct {
    Scale           string `koanf:"scale" json:"scale"`
    RefreshInterval int    `koanf:"refreshInterval" json:"refreshInterval"`
    HistoryLimit    int    `koanf:"historyLimit" json:"historyLimit"`
}
```

Defaults applied at startup if values are missing/zero: `"linear"`, `10`, `30`.

### API changes

- **New route:** `GET /api/config/graphs` — returns `GraphConfig` as JSON.
- **Existing route:** `GET /api/stats/historical` — uses `historyLimit` from config instead of hardcoded `30`.

## Frontend Changes

### Chart.js

- Register `LogarithmicScale` alongside existing `LinearScale`.
- Set `scales.y.type` dynamically based on current scale state.
- Pie chart has no axes; scale toggle only affects the line chart.

### Synced dataset filtering

- Track `hiddenDatasets` set in React state (by series index).
- Override default legend click handler in both charts.
- Toggling a series in either chart's legend hides/shows it in both charts.

### UI controls

Control bar above the charts with:
- **Scale toggle:** button/switch showing "Linear" / "Log"
- **Refresh interval:** small input or dropdown
- Each control shows a visual indicator when the current value differs from the server default, making it clear the override is temporary.

No localStorage. Page refresh resets to server defaults.

## Out of Scope

- Persistence of UI overrides (localStorage or write-back to YAML)
- Begin-at-zero option
- Color customization
- Changes to data collection or stats struct
