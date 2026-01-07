import React, { useEffect, useState } from 'react';
import {
  Container,
  Grid,
  Paper,
  Typography,
  Box,
  Card,
  CardContent,
} from '@mui/material';
import {
  VideoLibrary,
  People,
  Visibility,
  ThumbUp,
} from '@mui/icons-material';
import { dashboardService } from '../services/dashboard.service';
import { DashboardStats } from '../types';

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const response = await dashboardService.getStats();
        if (response.success) {
          setStats(response.data);
        }
      } catch (error) {
        console.error('Failed to load stats:', error);
      } finally {
        setLoading(false);
      }
    };

    loadStats();
  }, []);

  const statCards = [
    {
      title: 'Total Media',
      value: stats?.totalMedia || 0,
      icon: <VideoLibrary fontSize="large" />,
      color: '#1976d2',
    },
    {
      title: 'Total Users',
      value: stats?.totalUsers || 0,
      icon: <People fontSize="large" />,
      color: '#2e7d32',
    },
    {
      title: 'Total Views',
      value: stats?.totalViews || 0,
      icon: <Visibility fontSize="large" />,
      color: '#ed6c02',
    },
    {
      title: 'Total Likes',
      value: stats?.totalLikes || 0,
      icon: <ThumbUp fontSize="large" />,
      color: '#d32f2f',
    },
  ];

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Dashboard
      </Typography>

      <Grid container spacing={3} sx={{ mt: 2 }}>
        {statCards.map((card, index) => (
          <Grid item xs={12} sm={6} md={3} key={index}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ color: card.color, mr: 2 }}>{card.icon}</Box>
                  <Typography variant="h6" component="div">
                    {card.title}
                  </Typography>
                </Box>
                <Typography variant="h3" component="div" sx={{ fontWeight: 'bold' }}>
                  {loading ? '...' : card.value.toLocaleString()}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Paper sx={{ p: 3, mt: 4 }}>
        <Typography variant="h6" gutterBottom>
          Welcome to Media Haven Admin Panel
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Use the navigation menu to manage media, users, categories, and more.
        </Typography>
      </Paper>
    </Container>
  );
};

export default Dashboard;

