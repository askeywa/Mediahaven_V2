import React, { useState, useEffect } from 'react';
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
} from '@mui/material';
import { Close } from '@mui/icons-material';
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { folderService } from '../services/folder.service';
import { FolderAnalytics } from '../types/folder.types';

interface AnalyticsPanelProps {
  open: boolean;
  folderId: string;
  onClose: () => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ open, folderId, onClose }) => {
  const [analytics, setAnalytics] = useState<FolderAnalytics | null>(null);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && folderId) {
      loadAnalytics();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, folderId, period]);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await folderService.getFolderAnalytics(folderId, period);
      setAnalytics(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Drawer anchor="right" open={open} onClose={onClose} PaperProps={{ sx: { width: '80%', maxWidth: 800 } }}>
      <Box sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h5">Folder Analytics</Typography>
          <IconButton onClick={onClose}>
            <Close />
          </IconButton>
        </Box>

        <FormControl fullWidth sx={{ mb: 3 }}>
          <InputLabel>Period</InputLabel>
          <Select value={period} onChange={(e) => setPeriod(e.target.value as any)} label="Period">
            <MenuItem value="7d">Last 7 Days</MenuItem>
            <MenuItem value="30d">Last 30 Days</MenuItem>
            <MenuItem value="90d">Last 90 Days</MenuItem>
          </Select>
        </FormControl>

        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {analytics && !loading && (
          <>
            {/* Overview Stats */}
            <Grid container spacing={2} sx={{ mb: 4 }}>
              <Grid item xs={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      Total Views
                    </Typography>
                    <Typography variant="h4">{analytics.totalViews.toLocaleString()}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      Unique Visitors
                    </Typography>
                    <Typography variant="h4">{analytics.uniqueVisitors.toLocaleString()}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      Downloads
                    </Typography>
                    <Typography variant="h4">{analytics.totalDownloads.toLocaleString()}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="text.secondary" gutterBottom>
                      Avg Time Spent
                    </Typography>
                    <Typography variant="h4">
                      {Math.round(analytics.avgTimeSpent / 60)}m
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Views Over Time */}
            {analytics.viewsByDay.length > 0 && (
              <Box sx={{ mb: 4 }}>
                <Typography variant="h6" gutterBottom>
                  Views Over Time
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={analytics.viewsByDay}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="views" stroke="#8884d8" name="Views" />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            )}

            {/* Top Media */}
            {analytics.topMedia.length > 0 && (
              <Box sx={{ mb: 4 }}>
                <Typography variant="h6" gutterBottom>
                  Most Viewed Media
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {analytics.topMedia.map((media, index) => (
                    <Box
                      key={media.id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 2,
                        p: 1,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                      }}
                    >
                      <Typography variant="h6" color="primary">
                        #{index + 1}
                      </Typography>
                      <Typography variant="body1" sx={{ flex: 1 }}>
                        {media.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {media.views.toLocaleString()} views
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            )}

            {/* User Tier Breakdown */}
            {analytics.userTierBreakdown.length > 0 && (
              <Box>
                <Typography variant="h6" gutterBottom>
                  User Engagement by Tier
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={analytics.userTierBreakdown}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(entry: any) => `${entry.tier}: ${entry.views}`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="views"
                    >
                      {analytics.userTierBreakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
            )}
          </>
        )}
      </Box>
    </Drawer>
  );
};

export default AnalyticsPanel;

