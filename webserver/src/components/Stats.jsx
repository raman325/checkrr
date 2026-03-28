import * as React from 'react';
import { useState, useEffect } from 'react';
import Typography from '@mui/material/Typography';
import { Paper, Box, ToggleButton, ToggleButtonGroup, TextField, Tooltip as MuiTooltip } from "@mui/material";
import http from '../http';
import Grid from '@mui/material/Grid';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, LogarithmicScale, PointElement, LineElement, Title } from 'chart.js';
import { Pie, Line } from 'react-chartjs-2';

export default function Stats() {
  const [piedata, setpiedata] = useState({labels: [],datasets: []})
  const [linedata, setlinedata] = useState({labels: [],datasets: []})
  const [colors] = useState(["rgba(150, 11, 143, 0.5)","rgba(80, 137, 25, 0.5)","rgba(139, 43, 254, 0.5)","rgba(250, 39, 49, 0.5)","rgba(37, 99, 151, 0.5)",
  "rgba(188, 33, 3, 0.5)","rgba(38, 46, 252, 0.5)","rgba(248, 185, 75, 0.5)","rgba(251, 133, 55, 0.5)","rgba(139, 227, 251, 0.5)","rgba(94, 166, 191, 0.5)"])
  const [borderColors] = useState(["rgb(150, 11, 143)","rgb(80, 137, 25)","rgb(139, 43, 254)","rgb(250, 39, 49)","rgb(37, 99, 151)",
  "rgb(188, 33, 3)","rgb(38, 46, 252)","rgb(248, 185, 75)","rgb(251, 133, 55)","rgb(139, 227, 251)","rgb(94, 166, 191)"])
  const [graphConfig, setGraphConfig] = useState(null)
  const [scale, setScale] = useState('linear')
  const [refreshInterval, setRefreshInterval] = useState(10)
  const [hiddenDatasets, setHiddenDatasets] = useState(new Set()) // Set of stat name strings

  ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, LogarithmicScale, PointElement, LineElement, Title);

  function fetchData() {
    http.get('./api/stats/current')
    .then(stats => {
        let labels = []
        let data = []

        for (var k in stats) {
            if (k === "running") {
                continue
            }else if (k === "timeDiff") {
              continue
            } else {
                labels.push(k)
                data.push(stats[k])
            }
        }
        const piedata = {
            labels: labels,
            datasets: [
                {
                    label: "# of files",
                    data: data,
                    borderWidth: 1,
                    backgroundColor: colors,
                    borderColor: borderColors
                }
            ],
        }
        setpiedata(piedata)
    })
    http.get('./api/stats/historical')
    .then(data => {
      // Fix the data so it's ready for chart.js
      let sortedData = { sonarrSubmissions: [], radarrSubmissions: [], lidarrSubmissions: [], filesChecked: [], hashMatches: [],
          hashMismatches: [], videoFiles: [], audioFiles: [], unknownFileCount: [], nonVideo: [] }
      let label = []
      for (var obj in data) {
          let d = data[obj].Data
          label.push(data[obj].Timestamp)
          for (var k in d) {
              switch(k) {
                  case "sonarrSubmission":
                      sortedData.sonarrSubmissions.push(d[k])
                      break;
                  case "radarrSubmissions":
                      sortedData.radarrSubmissions.push(d[k])
                      break;
                  case "lidarSubmissions":
                      sortedData.lidarrSubmissions.push(d[k])
                      break;
                  case "filesChecked":
                      sortedData.filesChecked.push(d[k])
                      break;
                  case "hashMatches":
                      sortedData.hashMatches.push(d[k])
                      break;
                  case "hashMismatches":
                      sortedData.hashMismatches.push(d[k])
                      break;
                  case "videoFiles":
                      sortedData.videoFiles.push(d[k])
                      break;
                  case "audioFiles":
                      sortedData.audioFiles.push(d[k])
                      break;
                  case "unknownFileCount":
                      sortedData.unknownFileCount.push(d[k])
                      break;
                  case "nonVideo":
                      sortedData.nonVideo.push(d[k])
                      break;
                  default:
                      break;
              }
          }
      }
      // loop over the data to inject it into chart.js
      let datasets = []
      let i = 0
      // eslint-disable-next-line
      for (var k in sortedData) {
          let dataset = {label: k, data: sortedData[k], backgroundColor: colors[i], borderColor: borderColors[i] }
          datasets.push(dataset)
          i++
      }
      let linedata = { labels: label, datasets: datasets }
      setlinedata(linedata)
    })
  }
  
  useEffect(() => {
    http.get('./api/config/graphs')
      .then(config => {
        setGraphConfig(config)
        setScale(config.scale || 'linear')
        setRefreshInterval(config.refreshInterval || 10)
      })
      .catch(() => {
        setGraphConfig({scale: 'linear', refreshInterval: 10, historyLimit: 30})
      })
  }, [])

  useEffect(() => {
    if (!graphConfig) return;
    fetchData();
    const interval = setInterval(fetchData, refreshInterval * 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line
  }, [graphConfig, refreshInterval])

  const handleLegendClick = (e, legendItem) => {
    const name = legendItem.text;
    setHiddenDatasets(prev => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  const pieOptions = {
    plugins: {
      title: {
        display: true,
        text: 'Last Run',
      },
      legend: {
        onClick: handleLegendClick,
        labels: {
          generateLabels: () => {
            return piedata.labels.map((label, i) => ({
              text: label,
              fillStyle: piedata.datasets[0]?.backgroundColor[i],
              strokeStyle: piedata.datasets[0]?.borderColor[i],
              hidden: hiddenDatasets.has(label),
              index: i,
            }));
          },
        },
      },
    },
  };
  const lineOptions = {
    plugins: {
      title: {
        display: true,
        text: 'Historical Stats',
      },
      legend: {
        onClick: handleLegendClick,
        labels: {
          generateLabels: () => {
            return linedata.datasets.map((ds, i) => ({
              text: ds.label,
              fillStyle: ds.backgroundColor,
              strokeStyle: ds.borderColor,
              hidden: hiddenDatasets.has(ds.label),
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

  const filteredPieData = {
    labels: piedata.labels.filter(label => !hiddenDatasets.has(label)),
    datasets: piedata.datasets.map(ds => ({
      ...ds,
      data: ds.data.filter((_, i) => !hiddenDatasets.has(piedata.labels[i])),
      backgroundColor: ds.backgroundColor.filter((_, i) => !hiddenDatasets.has(piedata.labels[i])),
      borderColor: ds.borderColor.filter((_, i) => !hiddenDatasets.has(piedata.labels[i])),
    })),
  };

  const filteredLineData = {
    labels: linedata.labels,
    datasets: linedata.datasets.filter(ds => !hiddenDatasets.has(ds.label)),
  };

  return (
    <Paper elevation={3}>
      <Typography
        variant="h6"
        noWrap
        component="a"
        href="/"
        style={{paddingTop: 20, paddingBottom: 5, paddingLeft: 20}}
        sx={{
          mr: 2,
          display: { xs: 'none', md: 'flex' },
          fontFamily: 'monospace',
          fontWeight: 700,
          letterSpacing: '.05rem',
          color: 'inherit',
          textDecoration: 'none',
        }}
      >
        Stats
      </Typography>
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
            {refreshInterval !== graphConfig.refreshInterval && (
              <span style={{ fontSize: '0.7rem', fontStyle: 'italic', opacity: 0.7 }}>override</span>
            )}
          </Box>
        </Box>
      )}
      <Grid container spacing={2}>
        <Grid item xs={4}>
            <Pie data={filteredPieData} options={pieOptions}/>
        </Grid>
        <Grid item xs={8}>
            <Line data={filteredLineData} options={lineOptions}/>
        </Grid>
      </Grid>
      <br/>
    </Paper>
  );
}
