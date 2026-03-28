# Configurable Graph Options — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add configurable graph options (scale type, refresh interval, history limit) with YAML defaults + UI session overrides, plus synced dataset filtering across Pie and Line charts.

**Architecture:** New `GraphConfig` struct + package-level var in webserver, new `/api/config/graphs` endpoint, `historyLimit` replaces hardcoded 30. Frontend fetches config on mount, seeds React state, provides controls with override indicators. Synced `hiddenDatasets` state drives both charts.

**Tech Stack:** Go (Gin, Koanf, BoltDB), React 18, Chart.js 4.5.1, react-chartjs-2 5.3.1, MUI 5

---

### Task 1: Add GraphConfig struct and parse from config

**Files:**
- Modify: `webserver/webserver.go:37-48` (Webserver struct)
- Modify: `webserver/webserver.go:65-86` (FromConfig)

**Step 1: Add GraphConfig struct and field to Webserver**

Add after the `Stats` struct (line 394) in `webserver/webserver.go`:

```go
type GraphConfig struct {
	Scale           string `koanf:"scale" json:"scale"`
	RefreshInterval int    `koanf:"refreshinterval" json:"refreshInterval"`
	HistoryLimit    int    `koanf:"historylimit" json:"historyLimit"`
}
```

Add a package-level variable (alongside the other package vars near line 28):

```go
var graphConfig GraphConfig
```

**Step 2: Parse config in FromConfig**

In `FromConfig` (line 65), after the existing config parsing, add:

```go
// Graph config with defaults
graphConfig = GraphConfig{
	Scale:           "linear",
	RefreshInterval: 10,
	HistoryLimit:    30,
}
if conf.Exists("graphs.scale") {
	graphConfig.Scale = conf.String("graphs.scale")
}
if conf.Exists("graphs.refreshinterval") {
	graphConfig.RefreshInterval = conf.Int("graphs.refreshinterval")
}
if conf.Exists("graphs.historylimit") {
	graphConfig.HistoryLimit = conf.Int("graphs.historylimit")
}
```

**Step 3: Verify it compiles**

Run: `cd /Users/raman/projects/checkrr && go build ./...`
Expected: compiles with no errors

**Step 4: Commit**

```bash
git add webserver/webserver.go
git commit -m "feat: add GraphConfig struct and parse from webserver config"
```

---

### Task 2: Add /api/config/graphs endpoint and use historyLimit

**Files:**
- Modify: `webserver/webserver.go:131` (router group)
- Modify: `webserver/webserver.go:285-313` (getHistoricalStats)

**Step 1: Add the config endpoint handler**

Add after `runCheckrr` (line 328) in `webserver/webserver.go`:

```go
func getGraphConfig(ctx *gin.Context) {
	ctx.JSON(200, graphConfig)
}
```

**Step 2: Register the route**

In `createServer`, after line 137 (`api.POST("/run", runCheckrr)`), add:

```go
api.GET("/config/graphs", getGraphConfig)
```

**Step 3: Replace hardcoded 30 in getHistoricalStats**

Change line 301 from:

```go
for len(stats) > 30 {
```

to:

```go
limit := graphConfig.HistoryLimit
if limit <= 0 {
	limit = 30
}
for len(stats) > limit {
```

**Step 4: Verify it compiles**

Run: `cd /Users/raman/projects/checkrr && go build ./...`
Expected: compiles with no errors

**Step 5: Commit**

```bash
git add webserver/webserver.go
git commit -m "feat: add /api/config/graphs endpoint, use historyLimit for historical stats"
```

---

### Task 3: Update config example

**Files:**
- Modify: `checkrr.yaml.example:206-214` (webserver block)

**Step 1: Add graphs config to example**

After the `trustedproxies` block (line 214), add:

```yaml
  graphs:
    scale: "linear"              # "linear" or "logarithmic" - Y-axis scale for historical chart
    refreshinterval: 10          # seconds between frontend data fetches
    historylimit: 30             # number of historical runs to display
```

**Step 2: Commit**

```bash
git add checkrr.yaml.example
git commit -m "docs: add graphs config options to example config"
```

---

### Task 4: Frontend — fetch config and add scale toggle

**Files:**
- Modify: `webserver/src/components/Stats.jsx`

**Step 1: Register LogarithmicScale and add config state**

Replace the Chart.js import (line 7) with:

```jsx
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, LogarithmicScale, PointElement, LineElement, Title } from 'chart.js';
```

Replace the register call (line 18) with:

```jsx
ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, LogarithmicScale, PointElement, LineElement, Title);
```

Add new state after the existing `useState` calls (after line 16):

```jsx
const [graphConfig, setGraphConfig] = useState(null)
const [scale, setScale] = useState('linear')
const [refreshInterval, setRefreshInterval] = useState(10)
```

**Step 2: Fetch config on mount**

Add a new `useEffect` after the existing one (after line 115):

```jsx
useEffect(() => {
  http.get('./api/config/graphs')
    .then(config => {
      setGraphConfig(config)
      setScale(config.scale || 'linear')
      setRefreshInterval(config.refreshInterval || 10)
    })
    .catch(() => {})
}, [])
```

**Step 3: Use refreshInterval from state**

Change the existing `useEffect` interval (line 112) from:

```jsx
const interval = setInterval(fetchData, 10000);
```

to use the state value. Replace the entire `useEffect` (lines 110-115) with:

```jsx
useEffect(() => {
  fetchData();
  const interval = setInterval(fetchData, refreshInterval * 1000);
  return () => clearInterval(interval);
  // eslint-disable-next-line
}, [refreshInterval])
```

**Step 4: Make lineOptions dynamic with scale type**

Replace the `lineOptions` block (lines 125-132) with:

```jsx
const lineOptions = {
  plugins: {
    title: {
      display: true,
      text: 'Historical Stats',
    },
  },
  scales: {
    y: {
      type: scale,
    },
  },
};
```

**Step 5: Verify frontend builds**

Run: `cd /Users/raman/projects/checkrr/webserver && npm run build`
Expected: builds with no errors

**Step 6: Commit**

```bash
git add webserver/src/components/Stats.jsx
git commit -m "feat: fetch graph config, support logarithmic scale, configurable refresh interval"
```

---

### Task 5: Frontend — synced dataset filtering

**Files:**
- Modify: `webserver/src/components/Stats.jsx`

**Step 1: Add hiddenDatasets state**

Add after the other new state variables:

```jsx
const [hiddenDatasets, setHiddenDatasets] = useState(new Set())
```

**Step 2: Create shared legend click handler**

Add before the `pieOptions` definition:

```jsx
const handleLegendClick = (e, legendItem, legend) => {
  const index = legendItem.index !== undefined ? legendItem.index : legendItem.datasetIndex;
  setHiddenDatasets(prev => {
    const next = new Set(prev);
    if (next.has(index)) {
      next.delete(index);
    } else {
      next.add(index);
    }
    return next;
  });
};
```

**Step 3: Apply hidden state to pie chart data**

The Pie chart uses a single dataset with multiple data points. We need to filter by data index. Replace the `<Pie>` component (line 156) to use filtered data:

Create a computed value before the return statement:

```jsx
const filteredPieData = {
  labels: piedata.labels.filter((_, i) => !hiddenDatasets.has(i)),
  datasets: piedata.datasets.map(ds => ({
    ...ds,
    data: ds.data.filter((_, i) => !hiddenDatasets.has(i)),
    backgroundColor: ds.backgroundColor.filter((_, i) => !hiddenDatasets.has(i)),
    borderColor: ds.borderColor.filter((_, i) => !hiddenDatasets.has(i)),
  })),
};
```

**Step 4: Apply hidden state to line chart data**

The Line chart uses multiple datasets (one per series). The series correspond to the same indices as the pie chart data points. Create a computed value:

```jsx
const filteredLineData = {
  labels: linedata.labels,
  datasets: linedata.datasets.filter((_, i) => !hiddenDatasets.has(i)),
};
```

**Step 5: Update pieOptions with legend click handler**

Replace `pieOptions` (lines 117-124) with:

```jsx
const pieOptions = {
  plugins: {
    title: {
      display: true,
      text: 'Last Run',
    },
    legend: {
      onClick: handleLegendClick,
      labels: {
        generateLabels: (chart) => {
          const original = ChartJS.defaults.plugins.legend.labels.generateLabels(chart);
          return piedata.labels.map((label, i) => ({
            text: label,
            fillStyle: piedata.datasets[0]?.backgroundColor[i],
            strokeStyle: piedata.datasets[0]?.borderColor[i],
            hidden: hiddenDatasets.has(i),
            index: i,
          }));
        },
      },
    },
  },
};
```

**Step 6: Update lineOptions with legend click handler**

Update the `lineOptions` to include the legend override:

```jsx
const lineOptions = {
  plugins: {
    title: {
      display: true,
      text: 'Historical Stats',
    },
    legend: {
      onClick: handleLegendClick,
      labels: {
        generateLabels: (chart) => {
          return linedata.datasets.map((ds, i) => ({
            text: ds.label,
            fillStyle: ds.backgroundColor,
            strokeStyle: ds.borderColor,
            hidden: hiddenDatasets.has(i),
            datasetIndex: i,
          }));
        },
      },
    },
  },
  scales: {
    y: {
      type: scale,
    },
  },
};
```

**Step 7: Use filtered data in JSX**

Replace the `<Pie>` and `<Line>` components (lines 156, 159) with:

```jsx
<Pie data={filteredPieData} options={pieOptions}/>
```

```jsx
<Line data={filteredLineData} options={lineOptions}/>
```

**Step 8: Verify frontend builds**

Run: `cd /Users/raman/projects/checkrr/webserver && npm run build`
Expected: builds with no errors

**Step 9: Commit**

```bash
git add webserver/src/components/Stats.jsx
git commit -m "feat: synced dataset filtering across pie and line charts"
```

---

### Task 6: Frontend — control bar with override indicators

**Files:**
- Modify: `webserver/src/components/Stats.jsx`

**Step 1: Add MUI imports for controls**

Add to the existing MUI imports at the top of the file:

```jsx
import { Paper, Box, ToggleButton, ToggleButtonGroup, TextField, Tooltip as MuiTooltip } from "@mui/material";
```

Remove the standalone `Paper` import (line 4) since it's now included above.

**Step 2: Build the control bar JSX**

Add a control bar inside the `<Paper>` component, after the `<Typography>` and `<br/>` (before the Grid container). The controls show the current value and indicate when it differs from the server default:

```jsx
{graphConfig && (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, pb: 1, flexWrap: 'wrap' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <MuiTooltip title={scale !== graphConfig.scale ? `Server default: ${graphConfig.scale}` : ''}>
        <ToggleButtonGroup
          value={scale}
          exclusive
          onChange={(e, val) => { if (val) setScale(val); }}
          size="small"
        >
          <ToggleButton value="linear" sx={{ textTransform: 'none', fontSize: '0.75rem' }}>Linear</ToggleButton>
          <ToggleButton value="logarithmic" sx={{ textTransform: 'none', fontSize: '0.75rem' }}>Log</ToggleButton>
        </ToggleButtonGroup>
      </MuiTooltip>
      {scale !== graphConfig.scale && (
        <span style={{ fontSize: '0.7rem', fontStyle: 'italic', opacity: 0.7 }}>override</span>
      )}
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <TextField
        label="Refresh (s)"
        type="number"
        size="small"
        value={refreshInterval}
        onChange={(e) => {
          const val = parseInt(e.target.value, 10);
          if (val > 0) setRefreshInterval(val);
        }}
        inputProps={{ min: 1, style: { width: '60px', fontSize: '0.8rem' } }}
        sx={{ '& .MuiInputLabel-root': { fontSize: '0.75rem' } }}
      />
      {graphConfig && refreshInterval !== graphConfig.refreshInterval && (
        <span style={{ fontSize: '0.7rem', fontStyle: 'italic', opacity: 0.7 }}>override</span>
      )}
    </Box>
  </Box>
)}
```

**Step 3: Verify frontend builds**

Run: `cd /Users/raman/projects/checkrr/webserver && npm run build`
Expected: builds with no errors

**Step 4: Commit**

```bash
git add webserver/src/components/Stats.jsx
git commit -m "feat: add graph control bar with scale toggle, refresh input, and override indicators"
```

---

### Task 7: Build embedded frontend and verify full build

**Files:**
- Modify: none (build verification)

**Step 1: Build the frontend**

Run: `cd /Users/raman/projects/checkrr/webserver && npm install && npm run build`
Expected: builds with no errors, `build/` directory updated

**Step 2: Build the Go binary**

Run: `cd /Users/raman/projects/checkrr && go build ./...`
Expected: compiles with no errors

**Step 3: Commit the build output**

```bash
git add webserver/build/
git commit -m "chore: rebuild embedded frontend with graph config support"
```
