import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormControl,
  FormLabel,
  List,
  ListItem,
  ListItemText,
  Divider,
} from '@mui/material';
import { MediaContent } from '../types/folder.types';

interface BulkRenameDialogProps {
  open: boolean;
  items: MediaContent[];
  onClose: () => void;
  onRename: (mediaIds: string[], pattern: string, config: any) => Promise<void>;
}

type RenamePattern = 'prefix' | 'suffix' | 'replace' | 'sequential';

const BulkRenameDialog: React.FC<BulkRenameDialogProps> = ({
  open,
  items,
  onClose,
  onRename,
}) => {
  const [pattern, setPattern] = useState<RenamePattern>('prefix');
  const [prefixText, setPrefixText] = useState('');
  const [suffixText, setSuffixText] = useState('');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [startNumber, setStartNumber] = useState(1);
  const [padLength, setPadLength] = useState(3);
  const [loading, setLoading] = useState(false);

  const generatePreview = (): Array<{ old: string; new: string }> => {
    return items.slice(0, 5).map((item, index) => {
      let newName = item.title;
      switch (pattern) {
        case 'prefix':
          newName = `${prefixText}${item.title}`;
          break;
        case 'suffix':
          newName = `${item.title}${suffixText}`;
          break;
        case 'replace':
          newName = item.title.replace(new RegExp(findText, 'g'), replaceText);
          break;
        case 'sequential':
          newName = `${prefixText}${String(startNumber + index).padStart(padLength, '0')}`;
          break;
      }
      return { old: item.title, new: newName };
    });
  };

  const handleApply = async () => {
    setLoading(true);
    try {
      const config: any = {};
      if (pattern === 'prefix') config.prefix = prefixText;
      if (pattern === 'suffix') config.suffix = suffixText;
      if (pattern === 'replace') {
        config.find = findText;
        config.replace = replaceText;
      }
      if (pattern === 'sequential') {
        config.prefix = prefixText;
        config.startNumber = startNumber;
        config.padLength = padLength;
      }

      await onRename(
        items.map((i) => i.id),
        pattern,
        config
      );
      onClose();
    } catch (error) {
      console.error('Error renaming:', error);
    } finally {
      setLoading(false);
    }
  };

  const preview = generatePreview();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Bulk Rename {items.length} Items</DialogTitle>

      <DialogContent>
        <FormControl component="fieldset" sx={{ mb: 3 }}>
          <FormLabel component="legend">Rename Pattern</FormLabel>
          <RadioGroup value={pattern} onChange={(e) => setPattern(e.target.value as RenamePattern)}>
            <FormControlLabel value="prefix" control={<Radio />} label="⬅️ Add Prefix" />
            <FormControlLabel value="suffix" control={<Radio />} label="➡️ Add Suffix" />
            <FormControlLabel value="replace" control={<Radio />} label="🔄 Find & Replace" />
            <FormControlLabel
              value="sequential"
              control={<Radio />}
              label="🔢 Sequential Numbers"
            />
          </RadioGroup>
        </FormControl>

        {pattern === 'prefix' && (
          <TextField
            label="Prefix Text"
            value={prefixText}
            onChange={(e) => setPrefixText(e.target.value)}
            fullWidth
            sx={{ mb: 2 }}
            placeholder="Enter prefix..."
          />
        )}

        {pattern === 'suffix' && (
          <TextField
            label="Suffix Text"
            value={suffixText}
            onChange={(e) => setSuffixText(e.target.value)}
            fullWidth
            sx={{ mb: 2 }}
            placeholder="Enter suffix..."
          />
        )}

        {pattern === 'replace' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
            <TextField
              label="Find"
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              fullWidth
              placeholder="Text to find..."
            />
            <TextField
              label="Replace With"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              fullWidth
              placeholder="Replacement text..."
            />
          </Box>
        )}

        {pattern === 'sequential' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
            <TextField
              label="Base Name"
              value={prefixText}
              onChange={(e) => setPrefixText(e.target.value)}
              fullWidth
              placeholder="Photo_"
            />
            <TextField
              label="Start Number"
              type="number"
              value={startNumber}
              onChange={(e) => setStartNumber(parseInt(e.target.value) || 1)}
              fullWidth
            />
            <TextField
              label="Padding Length"
              type="number"
              value={padLength}
              onChange={(e) => setPadLength(parseInt(e.target.value) || 3)}
              fullWidth
              inputProps={{ min: 1, max: 10 }}
              helperText="Number of digits (e.g., 3 = 001, 002)"
            />
          </Box>
        )}

        <Divider sx={{ my: 2 }} />

        <Typography variant="subtitle2" gutterBottom>
          Preview (First 5 items)
        </Typography>
        <List dense>
          {preview.map((p, i) => (
            <ListItem key={i}>
              <ListItemText
                primary={
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" sx={{ textDecoration: 'line-through', color: 'text.secondary' }}>
                      {p.old}
                    </Typography>
                    <Typography variant="body2">→</Typography>
                    <Typography variant="body2" color="primary.main" fontWeight="bold">
                      {p.new}
                    </Typography>
                  </Box>
                }
              />
            </ListItem>
          ))}
          {items.length > 5 && (
            <ListItem>
              <ListItemText
                primary={
                  <Typography variant="caption" color="text.secondary">
                    ...and {items.length - 5} more
                  </Typography>
                }
              />
            </ListItem>
          )}
        </List>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleApply} variant="contained" disabled={loading}>
          Apply to {items.length} items
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BulkRenameDialog;

