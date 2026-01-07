import React from 'react';
import {
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Box,
} from '@mui/material';
// Icons are imported where needed in FileExplorer

export interface ContextMenuOption {
  label?: string;
  icon?: React.ReactNode;
  action?: () => void;
  shortcut?: string;
  danger?: boolean;
  divider?: boolean;
}

interface ContextMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  options: ContextMenuOption[];
  onClose: () => void;
}

const ContextMenu: React.FC<ContextMenuProps> = ({ open, anchorEl, options, onClose }) => {

  const handleClick = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <Menu
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{
        vertical: 'bottom',
        horizontal: 'right',
      }}
      transformOrigin={{
        vertical: 'top',
        horizontal: 'right',
      }}
      PaperProps={{
        sx: {
          minWidth: 220,
          maxWidth: 320,
          maxHeight: '70vh',
          overflow: 'auto',
          boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.15)',
          borderRadius: 2,
          mt: 0.5,
          '&::-webkit-scrollbar': {
            width: '8px',
          },
          '&::-webkit-scrollbar-track': {
            background: '#f1f1f1',
            borderRadius: '4px',
          },
          '&::-webkit-scrollbar-thumb': {
            background: '#888',
            borderRadius: '4px',
            '&:hover': {
              background: '#555',
            },
          },
        },
      }}
      MenuListProps={{
        sx: {
          py: 0.5,
        },
      }}
      disableAutoFocusItem
      disableScrollLock={false}
      transitionDuration={0}
      keepMounted={false}
      disableRestoreFocus
    >
      {options.map((option, index) => {
        if (option.divider) {
          return <Divider key={`divider-${index}`} sx={{ my: 0.5 }} />;
        }

        if (!option.label || !option.action) {
          return null;
        }

        return (
          <MenuItem
            key={index}
            onClick={() => handleClick(option.action!)}
            sx={{
              py: 1.25,
              px: 2,
              color: option.danger ? 'error.main' : 'text.primary',
              '&:hover': {
                backgroundColor: option.danger
                  ? 'error.light'
                  : 'action.hover',
                color: option.danger ? 'error.dark' : 'text.primary',
              },
              '&:focus': {
                backgroundColor: option.danger
                  ? 'error.light'
                  : 'action.selected',
              },
              transition: 'all 0.2s ease-in-out',
            }}
          >
            <ListItemIcon
              sx={{
                color: option.danger ? 'error.main' : 'inherit',
                minWidth: 40,
              }}
            >
              {option.icon}
            </ListItemIcon>
            <ListItemText
              primary={option.label}
              primaryTypographyProps={{
                fontSize: '0.9375rem',
                fontWeight: 500,
              }}
            />
            {option.shortcut && (
              <Box
                component="span"
                sx={{
                  ml: 2,
                  color: 'text.secondary',
                  fontSize: '0.75rem',
                  fontFamily: 'monospace',
                  backgroundColor: 'action.selected',
                  px: 1,
                  py: 0.25,
                  borderRadius: 1,
                  fontWeight: 500,
                }}
              >
                {option.shortcut}
              </Box>
            )}
          </MenuItem>
        );
      })}
    </Menu>
  );
};

export default ContextMenu;

