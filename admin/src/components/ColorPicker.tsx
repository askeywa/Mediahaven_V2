import React from 'react';
import { Box, Tooltip } from '@mui/material';

export interface ColorPickerProps {
  value?: string;
  onChange: (color: string) => void;
  colors?: string[];
}

// Predefined flat colors (Material Design inspired)
const DEFAULT_COLORS = [
  '#1976d2', // Blue
  '#388e3c', // Green
  '#f57c00', // Orange
  '#d32f2f', // Red
  '#7b1fa2', // Purple
  '#0288d1', // Light Blue
  '#c2185b', // Pink
  '#5d4037', // Brown
  '#455a64', // Blue Grey
  '#616161', // Grey
];

const ColorPicker: React.FC<ColorPickerProps> = ({
  value,
  onChange,
  colors = DEFAULT_COLORS,
}) => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1,
        p: 1,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        bgcolor: 'background.paper',
      }}
    >
      {colors.map((color) => (
        <Tooltip key={color} title={color} arrow>
          <Box
            onClick={() => onChange(color)}
            sx={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              bgcolor: color,
              cursor: 'pointer',
              border: value === color ? '3px solid' : '2px solid',
              borderColor: value === color ? 'primary.main' : 'divider',
              transition: 'all 0.2s',
              '&:hover': {
                transform: 'scale(1.1)',
                boxShadow: 2,
              },
            }}
          />
        </Tooltip>
      ))}
      {/* Clear/None option */}
      <Tooltip title="No color" arrow>
        <Box
          onClick={() => onChange('')}
          sx={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: '2px dashed',
            borderColor: value === '' ? 'primary.main' : 'divider',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
            '&:hover': {
              transform: 'scale(1.1)',
              borderColor: 'primary.main',
            },
          }}
        >
          <Box
            sx={{
              width: 20,
              height: 2,
              bgcolor: 'text.secondary',
              transform: 'rotate(45deg)',
            }}
          />
        </Box>
      </Tooltip>
    </Box>
  );
};

export default ColorPicker;
